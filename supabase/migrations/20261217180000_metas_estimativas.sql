-- Gestao MPA (17/12/2026): ESTIMATIVAS de custo fixo, so para Metas e caixa. Pedido da Manuela:
-- custo que varia (ex.: combustivel) entra como uma media por mes, sem virar conta a pagar.
-- Entra no custo fixo do Equilibrio e no previsto do fluxo de caixa. O real continua vindo das
-- contas pagas no Financeiro (mes que ja fechou), entao nao conta em dobro. So os socios.
--
-- DESFAZER:
--   drop table if exists public.metas_estimativas;
begin;

create table public.metas_estimativas (
  id uuid primary key default gen_random_uuid(),
  descricao text not null check (length(btrim(descricao)) > 0 and length(descricao) <= 120),
  valor_mensal numeric(14,2) not null check (valor_mensal > 0),
  created_at timestamptz not null default now()
);

alter table public.metas_estimativas enable row level security;
revoke all on public.metas_estimativas from public, anon;
grant select, insert, update, delete on public.metas_estimativas to authenticated;
create policy metas_estimativas_ver on public.metas_estimativas for select to authenticated using ((select public.sou_socio()));
create policy metas_estimativas_gravar on public.metas_estimativas for insert to authenticated with check ((select public.sou_socio()));
create policy metas_estimativas_mudar on public.metas_estimativas for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy metas_estimativas_apagar on public.metas_estimativas for delete to authenticated using ((select public.sou_socio()));

commit;
