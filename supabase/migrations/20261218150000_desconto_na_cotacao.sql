-- Gestao MPA (18/12/2026): DESCONTO na proposta da loja (Compras). Pedido da Manuela: no orcamento
-- da loja ficam so Frete, Desconto e Condicoes de pagamento (varias linhas). O desconto pode ser
-- em reais ou em porcentagem (ela escolhe em cada proposta); a porcentagem vale sobre os itens,
-- nao sobre o frete. Total = itens + frete - desconto (o campo valor continua guardando o total).
-- Prazo e observacao das propostas antigas ficam guardados e aparecem no quadro se existirem.
--
-- DESFAZER:
--   alter table public.cotacoes_propostas drop column if exists desconto, drop column if exists desconto_tipo;
begin;

alter table public.cotacoes_propostas
  add column desconto numeric(14,2) not null default 0 check (desconto >= 0),
  add column desconto_tipo text not null default 'reais' check (desconto_tipo in ('reais', 'pct'));
alter table public.cotacoes_propostas
  add constraint cotacoes_propostas_desconto_pct check (desconto_tipo <> 'pct' or desconto <= 100);

commit;
