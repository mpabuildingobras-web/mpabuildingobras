-- Pagamento de prestador (ajuste pedido em 16/12/2026): o que se muda na conta a pagar do Gestao MPA
-- volta para o custo daqui. Vencimento -> data do custo; valor -> valor; observacao -> descricao do
-- custo; pago/a pagar -> pago (e a data do pagamento). Antes so o "pago" voltava.
-- Substitui o uso de custo_pago_no_crm() (que continua existindo, sem uso, para nao quebrar nada).
--
-- DESFAZER:
--   drop function if exists public.custo_mudou_no_crm(text, uuid, jsonb);
begin;

-- Chamada pelo Gestao MPA. c = { vencimento, valor, observacao, pago_em }.
create or replace function public.custo_mudou_no_crm(segredo text, custo uuid, c jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  certo text := privado.segredo_mpa();
  v_pago date := (c->>'pago_em')::date;
begin
  if certo is null or segredo is distinct from certo then
    raise exception 'Segredo errado.' using errcode = '42501';
  end if;
  update public.custos k
     set data = coalesce((c->>'vencimento')::date, k.data),
         valor = coalesce((c->>'valor')::numeric, k.valor),
         descricao = coalesce(nullif(trim(c->>'observacao'), ''), k.descricao),
         pago = v_pago is not null,
         data_pagamento = v_pago
   where k.id = custo
     and (k.data, k.valor, k.descricao, k.pago, k.data_pagamento) is distinct from
         (coalesce((c->>'vencimento')::date, k.data), coalesce((c->>'valor')::numeric, k.valor),
          coalesce(nullif(trim(c->>'observacao'), ''), k.descricao), v_pago is not null, v_pago);
  return 'ok';
end;
$$;
revoke execute on function public.custo_mudou_no_crm(text, uuid, jsonb) from public, authenticated;
-- O Gestao MPA chama com a chave publicavel (papel anon); quem barra e o segredo. publico-de-proposito (so esta funcao, nenhuma tabela)
grant execute on function public.custo_mudou_no_crm(text, uuid, jsonb) to anon;

commit;
