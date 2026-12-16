-- Integração com o Gestão MPA, parte 2: pagamento de prestador (pedida em 16/12/2026).
--
-- Daqui -> Gestão MPA: custo da obra lançado com um contratado ("De quem") em Custos da obra vira conta
--   a pagar lá (descrição, valor, data como vencimento, contratado, centro de custo da obra). Mudou aqui
--   (valor, data, descrição, pago ou não) = muda lá. Excluído aqui, ou sem contratado = sai de lá.
--   Obra de demonstração e equipe de demonstração não vão. Custo sem contratado (material etc.) não vai.
-- Gestão MPA -> aqui: marcar a conta como paga lá (ou desfazer) chama public.custo_pago_no_crm(), que
--   marca o custo como pago aqui, com a mesma data.
--
-- Mesmo segredo das medições ('integracao_obras_segredo', no Vault dos dois bancos). Cada lado só grava
-- se algo mudou de fato: é isso que impede o vai e volta sem fim entre os dois bancos.
--
-- DESFAZER:
--   drop trigger if exists custos_avisar_mpa on public.custos;
--   drop trigger if exists custos_avisar_mpa_apagar on public.custos;
--   drop trigger if exists custos_data_pagamento on public.custos;
--   drop function if exists privado.avisar_mpa_custo();
--   drop function if exists privado.custo_data_pagamento();
--   drop function if exists public.custo_pago_no_crm(text, uuid, date);
--   alter table public.custos drop column if exists data_pagamento;
begin;

-- Dia em que foi pago (a conta lá precisa da data). Lançado já pago = a data do custo;
-- marcado como pago depois = hoje; marcado como a pagar = vazio.
alter table public.custos add column data_pagamento date;
update public.custos set data_pagamento = data where pago and data_pagamento is null;

create or replace function privado.custo_data_pagamento()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.pago then
    new.data_pagamento := null;
  elsif new.data_pagamento is null then
    new.data_pagamento := case when tg_op = 'INSERT' then new.data else current_date end;
  end if;
  return new;
end;
$$;
revoke execute on function privado.custo_data_pagamento() from public, anon, authenticated;

create trigger custos_data_pagamento
  before insert or update on public.custos
  for each row execute function privado.custo_data_pagamento();

-- Chamada pelo Gestão MPA: pago_em preenchido = pago nessa data; vazio = volta a "a pagar".
create or replace function public.custo_pago_no_crm(segredo text, custo uuid, pago_em date)
returns text language plpgsql security definer set search_path = '' as $$
declare
  certo text := privado.segredo_mpa();
begin
  if certo is null or segredo is distinct from certo then
    raise exception 'Segredo errado.' using errcode = '42501';
  end if;
  update public.custos
     set pago = pago_em is not null, data_pagamento = pago_em
   where id = custo
     and (pago, data_pagamento) is distinct from (pago_em is not null, pago_em);
  return 'ok';
end;
$$;
revoke execute on function public.custo_pago_no_crm(text, uuid, date) from public, authenticated;
-- O Gestão MPA chama com a chave publicável (papel anon); quem barra é o segredo. publico-de-proposito (só esta função, nenhuma tabela)
grant execute on function public.custo_pago_no_crm(text, uuid, date) to anon;

-- Custo mudou: manda para o Gestão MPA (ou manda tirar de lá).
create or replace function privado.avisar_mpa_custo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  linha public.custos := case when tg_op = 'DELETE' then old else new end;
  ia boolean := tg_op <> 'INSERT' and old.contratado_id is not null;   -- ja estava la
  vai boolean := tg_op <> 'DELETE' and new.contratado_id is not null;  -- deve estar la
  o public.obras;
  p public.contratados;
begin
  if not ia and not vai then return linha; end if;
  if tg_op = 'UPDATE' and (old.data, old.descricao, old.valor, old.pago, old.data_pagamento, old.contratado_id)
     is not distinct from (new.data, new.descricao, new.valor, new.pago, new.data_pagamento, new.contratado_id) then
    return linha;
  end if;
  select * into o from public.obras where id = linha.obra_id;
  select * into p from public.contratados where id = linha.contratado_id;
  if coalesce(o.demonstracao, false) or coalesce(p.demonstracao, false) then return linha; end if;
  perform net.http_post(
    url := 'https://zbetyxrjxblhullxorye.supabase.co/rest/v1/rpc/receber_pagamento_prestador',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_DYlR-LDC4t0o1TjX2XUfFQ_71ycLMJ6'),
    body := jsonb_build_object('segredo', privado.segredo_mpa(), 'p', jsonb_build_object(
      'id', linha.id, 'obra_id', linha.obra_id, 'obra_nome', o.nome,
      'contratado_nome', p.nome, 'contratado_tipo', p.tipo,
      'descricao', linha.descricao, 'valor', linha.valor, 'vencimento', linha.data,
      'pago_em', case when linha.pago then coalesce(linha.data_pagamento, linha.data) end,
      'status', case when vai then 'Ativo' else 'Apagado' end)));
  return linha;
end;
$$;
revoke execute on function privado.avisar_mpa_custo() from public, anon, authenticated;

create trigger custos_avisar_mpa
  after insert or update on public.custos
  for each row execute function privado.avisar_mpa_custo();
-- O de apagar roda ANTES, enquanto a obra e o contratado ainda existem (obra apagada leva os custos junto).
create trigger custos_avisar_mpa_apagar
  before delete on public.custos
  for each row execute function privado.avisar_mpa_custo();

commit;
