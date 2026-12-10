-- Excluir medição (pedido dela em 10/12/2026): o sócio pode apagar a ÚLTIMA medição da obra, mesmo
-- fechada ou paga (antes, só rascunho). Só a última, para não abrir buraco na numeração. Os itens saem
-- em cascata e a porcentagem volta para os serviços. O Gestão MPA é avisado e tira a conta a receber.
begin;

-- A última da obra. security definer: a regra de quem vê não pode esconder medição e mudar a conta.
create or replace function public.medicao_e_a_ultima(p_medicao uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select m.numero = (select max(x.numero) from public.medicoes x where x.obra_id = m.obra_id)
  from public.medicoes m where m.id = p_medicao
$$;
revoke execute on function public.medicao_e_a_ultima(uuid) from public, anon;
grant execute on function public.medicao_e_a_ultima(uuid) to authenticated;

drop policy medicoes_apagar on public.medicoes;
create policy medicoes_apagar on public.medicoes for delete to authenticated
  using ((select public.sou_socio()) and (status = 'Rascunho' or public.medicao_e_a_ultima(id)));

-- Avisa o Gestão MPA também quando a medição é apagada (status 'Apagada').
create or replace function privado.avisar_mpa_medicao()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o public.obras;
  linha public.medicoes := case when tg_op = 'DELETE' then old else new end;
  situacao text := case when tg_op = 'DELETE' then 'Apagada' else new.status end;
begin
  if tg_op = 'DELETE' and old.status = 'Rascunho' then return old; end if;
  if tg_op <> 'DELETE' and new.status = 'Rascunho' and (tg_op = 'INSERT' or old.status = 'Rascunho') then return new; end if;
  if tg_op = 'UPDATE' and (old.status, old.vencimento, old.data_pagamento) is not distinct from (new.status, new.vencimento, new.data_pagamento) then
    return new;
  end if;
  select * into o from public.obras where id = linha.obra_id;
  if o.demonstracao then return linha; end if;
  perform net.http_post(
    url := 'https://zbetyxrjxblhullxorye.supabase.co/rest/v1/rpc/receber_medicao',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_DYlR-LDC4t0o1TjX2XUfFQ_71ycLMJ6'),
    body := jsonb_build_object('segredo', privado.segredo_mpa(), 'm', jsonb_build_object(
      'id', linha.id, 'obra_id', linha.obra_id, 'obra_nome', o.nome, 'cliente_nome', o.cliente_nome, 'numero', linha.numero,
      'valor', (select coalesce(sum(i.valor), 0) from public.medicoes_itens i where i.medicao_id = linha.id),
      'vencimento', linha.vencimento, 'status', situacao, 'data_pagamento', linha.data_pagamento)));
  return linha;
end;
$$;
revoke execute on function privado.avisar_mpa_medicao() from public, anon, authenticated;

-- O gatilho de antes só olhava inserir e mudar. O de apagar roda ANTES, enquanto os itens ainda existem.
create trigger medicoes_avisar_mpa_apagar
  before delete on public.medicoes
  for each row execute function privado.avisar_mpa_medicao();

commit;
