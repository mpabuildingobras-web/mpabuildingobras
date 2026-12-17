-- Gestao MPA (17/12/2026): METAS E CAIXA, a planilha "Metas e fluxo financeiro" da Manuela dentro
-- do app, tudo ligado ao Financeiro (decidido por ela):
--   * metas: a lista de metas (prazo, ate quando, situacao). Meta ligada a uma divida muda de
--     situacao sozinha conforme a divida e paga.
--   * metas_dividas: dividas a quitar. "Ja pago" = soma das contas pagas no Financeiro para o
--     contato do credor + o que foi pago antes do app (pago_antes).
--   * metas_parametros: os numeros da aba Equilibrio (diaria, diaristas, duracao, multiplicador,
--     honorario, impostos, lucro desejado, reserva, capacidade) e o saldo inicial do fluxo. Uma linha.
--   * metas_meses: ajuste manual de obras ativas num mes (meses futuros); sem ajuste, o app conta
--     as obras pelas datas de inicio e entrega.
-- Custos fixos = contas a pagar do mes que vem de conta fixa marcada como DESPESA FIXA
--   (recorrencias.custo_fixo; recorrente e parcelada nao entram), fora dos centros de obra.
--   As contas fixas que ja existem sem parcelas nascem como despesa fixa (era assim que contavam);
--   a socia troca para "Recorrente" em Cadastros > Contas fixas o que nao for custo fixo.
-- Fluxo real = contas pagas no Financeiro. So os socios leem e gravam.
-- Os dados reais da planilha NAO ficam aqui (o repositorio e publico): vao por fora, uma vez.
--
-- DESFAZER:
--   drop table if exists public.metas, public.metas_dividas, public.metas_parametros, public.metas_meses;
--   alter table public.recorrencias drop column if exists custo_fixo;
begin;

alter table public.recorrencias add column custo_fixo boolean not null default false;
update public.recorrencias set custo_fixo = true where tipo = 'despesa' and parcelas is null;

create table public.metas_dividas (
  id uuid primary key default gen_random_uuid(),
  credor text not null check (length(btrim(credor)) > 0),
  valor_total numeric(14,2) not null check (valor_total > 0),
  pago_antes numeric(14,2) not null default 0 check (pago_antes >= 0),
  contato_id uuid references public.contatos(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.metas (
  id uuid primary key default gen_random_uuid(),
  descricao text not null check (length(btrim(descricao)) > 0 and length(descricao) <= 300),
  prazo text not null default 'Curto prazo' check (prazo in ('Curto prazo', U&'M\00E9dio prazo', 'Longo prazo')),
  ate text check (ate is null or length(ate) <= 60),
  situacao text not null default U&'N\00E3o iniciada' check (situacao in (U&'N\00E3o iniciada', 'Em andamento', U&'Conclu\00EDda')),
  divida_id uuid references public.metas_dividas(id) on delete set null,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.metas_parametros (
  id smallint primary key default 1 check (id = 1),
  diaria numeric(10,2) not null default 0 check (diaria >= 0),
  dias_semana numeric(4,2) not null default 5 check (dias_semana > 0 and dias_semana <= 7),
  semanas_mes numeric(5,2) not null default 4.33 check (semanas_mes > 0),
  diaristas numeric(5,2) not null default 1 check (diaristas >= 0),
  duracao_meses numeric(5,2) not null default 3 check (duracao_meses > 0),
  empreitadas numeric(14,2) not null default 0 check (empreitadas >= 0),
  multiplicador numeric(5,2) not null default 1.5 check (multiplicador > 0),
  materiais numeric(14,2) not null default 0 check (materiais >= 0),
  honorario numeric(5,4) not null default 0.10 check (honorario >= 0 and honorario < 1),
  outros_custos numeric(14,2) not null default 0 check (outros_custos >= 0),
  imposto numeric(5,4) not null default 0 check (imposto >= 0 and imposto < 1),
  lucro_desejado numeric(14,2) not null default 0 check (lucro_desejado >= 0),
  reserva_meses numeric(5,2) not null default 3 check (reserva_meses >= 0),
  capacidade numeric(5,2) not null default 1 check (capacidade >= 0),
  saldo_inicial numeric(14,2) not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.metas_parametros (id) values (1);

create table public.metas_meses (
  mes date primary key check (extract(day from mes) = 1),
  obras_ativas numeric(5,2) check (obras_ativas is null or obras_ativas >= 0)
);

alter table public.metas_dividas enable row level security;
revoke all on public.metas_dividas from public, anon;
grant select, insert, update, delete on public.metas_dividas to authenticated;
create policy metas_dividas_ver on public.metas_dividas for select to authenticated using ((select public.sou_socio()));
create policy metas_dividas_gravar on public.metas_dividas for insert to authenticated with check ((select public.sou_socio()));
create policy metas_dividas_mudar on public.metas_dividas for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy metas_dividas_apagar on public.metas_dividas for delete to authenticated using ((select public.sou_socio()));

alter table public.metas enable row level security;
revoke all on public.metas from public, anon;
grant select, insert, update, delete on public.metas to authenticated;
create policy metas_ver on public.metas for select to authenticated using ((select public.sou_socio()));
create policy metas_gravar on public.metas for insert to authenticated with check ((select public.sou_socio()));
create policy metas_mudar on public.metas for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy metas_apagar on public.metas for delete to authenticated using ((select public.sou_socio()));

-- Os parametros sao uma linha so: le e muda, nunca cria nem apaga.
alter table public.metas_parametros enable row level security;
revoke all on public.metas_parametros from public, anon, authenticated;
grant select, update on public.metas_parametros to authenticated;
create policy metas_parametros_ver on public.metas_parametros for select to authenticated using ((select public.sou_socio()));
create policy metas_parametros_mudar on public.metas_parametros for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));

alter table public.metas_meses enable row level security;
revoke all on public.metas_meses from public, anon;
grant select, insert, update, delete on public.metas_meses to authenticated;
create policy metas_meses_ver on public.metas_meses for select to authenticated using ((select public.sou_socio()));
create policy metas_meses_gravar on public.metas_meses for insert to authenticated with check ((select public.sou_socio()));
create policy metas_meses_mudar on public.metas_meses for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy metas_meses_apagar on public.metas_meses for delete to authenticated using ((select public.sou_socio()));

commit;
