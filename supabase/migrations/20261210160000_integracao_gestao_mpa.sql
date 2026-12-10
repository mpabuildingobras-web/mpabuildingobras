-- Integração com o Gestão MPA (financeiro, projeto zbetyxrjxblhullxorye), pedida em 10/12/2026.
--
-- Daqui -> Gestão MPA: medição que fecha, é paga ou volta a "a receber" chama public.receber_medicao()
--   lá, e lá nasce (ou muda) a conta a receber dela. Obra de demonstração não vai.
-- Gestão MPA -> aqui: marcar a conta como recebida lá (ou desfazer) chama public.medicao_paga_no_crm().
--
-- Os dois lados conferem o mesmo segredo, guardado no Vault de cada banco com o nome
-- 'integracao_obras_segredo' (criado à mão, fora do Git). Cada lado só grava se algo mudou de fato:
-- é isso que impede o vai e volta sem fim entre os dois bancos.
begin;

create extension if not exists pg_net;

create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create or replace function privado.segredo_mpa()
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'integracao_obras_segredo'
$$;
revoke execute on function privado.segredo_mpa() from public, anon, authenticated;

-- Chamada pelo Gestão MPA: pago_em preenchido = Paga nessa data; vazio = volta a "a receber" (Fechada).
create or replace function public.medicao_paga_no_crm(segredo text, medicao uuid, pago_em date)
returns text language plpgsql security definer set search_path = '' as $$
declare
  certo text := privado.segredo_mpa();
begin
  if certo is null or segredo is distinct from certo then
    raise exception 'Segredo errado.' using errcode = '42501';
  end if;
  update public.medicoes
     set status = case when pago_em is null then 'Fechada' else 'Paga' end, data_pagamento = pago_em
   where id = medicao and status in ('Fechada', 'Paga')
     and (status, data_pagamento) is distinct from (case when pago_em is null then 'Fechada' else 'Paga' end, pago_em);
  return 'ok';
end;
$$;
revoke execute on function public.medicao_paga_no_crm(text, uuid, date) from public, authenticated;
-- O Gestão MPA chama com a chave publicável (papel anon); quem barra é o segredo. publico-de-proposito (só esta função, nenhuma tabela)
grant execute on function public.medicao_paga_no_crm(text, uuid, date) to anon;

-- Medição mudou de situação: manda para o Gestão MPA.
create or replace function privado.avisar_mpa_medicao()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o public.obras;
begin
  if new.status = 'Rascunho' and (tg_op = 'INSERT' or old.status = 'Rascunho') then return new; end if;
  if tg_op = 'UPDATE' and (old.status, old.vencimento, old.data_pagamento) is not distinct from (new.status, new.vencimento, new.data_pagamento) then
    return new;
  end if;
  select * into o from public.obras where id = new.obra_id;
  if o.demonstracao then return new; end if;
  perform net.http_post(
    url := 'https://zbetyxrjxblhullxorye.supabase.co/rest/v1/rpc/receber_medicao',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_DYlR-LDC4t0o1TjX2XUfFQ_71ycLMJ6'),
    body := jsonb_build_object('segredo', privado.segredo_mpa(), 'm', jsonb_build_object(
      'id', new.id, 'obra_id', new.obra_id, 'obra_nome', o.nome, 'cliente_nome', o.cliente_nome, 'numero', new.numero,
      'valor', (select coalesce(sum(i.valor), 0) from public.medicoes_itens i where i.medicao_id = new.id),
      'vencimento', new.vencimento, 'status', new.status, 'data_pagamento', new.data_pagamento)));
  return new;
end;
$$;
revoke execute on function privado.avisar_mpa_medicao() from public, anon, authenticated;

create trigger medicoes_avisar_mpa
  after insert or update on public.medicoes
  for each row execute function privado.avisar_mpa_medicao();

commit;
