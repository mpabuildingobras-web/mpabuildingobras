-- Gestao MPA, etapa 2 (16/12/2026): ADITIVOS da obra, decidido pela Manuela.
-- Um aditivo nasce Pendente (descricao e valor ao cliente). Quando o cliente aprova, o socio
-- marca Aprovado no app e o aditivo vira um ITEM COBRAVEL: entra no orcamento da obra (etapa
-- "Aditivos"), soma no contrato, aparece na medicao para cobrar por % e no cronograma para dar datas.
-- Quem ve: socio, tudo; cliente, so os aprovados da obra dele; Equipe e arquiteta, nada.
-- Quem mexe: so socio. Apagar so Pendente ou Recusado. Aprovado volta para Pendente so se o item
-- ainda nao entrou em nenhuma medicao.
--
-- DESFAZER:
--   drop function if exists public.aprovar_aditivo(uuid);
--   drop function if exists public.desfazer_aprovacao_aditivo(uuid);
--   drop table if exists public.aditivos;
--   (os itens ja criados continuam no orcamento, com servicos.aditivo = true)
begin;

create table public.aditivos (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete restrict,
  numero integer not null check (numero >= 1),
  descricao text not null check (btrim(descricao) <> '' and length(descricao) <= 300),
  valor numeric(14,2) not null check (valor > 0),
  data date not null default current_date,
  situacao text not null default 'Pendente' check (situacao in ('Pendente', 'Aprovado', 'Recusado')),
  observacao text check (observacao is null or length(observacao) <= 1000),
  aprovado_em date,
  servico_id uuid references public.servicos(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aditivos_numero_unico unique (obra_id, numero),
  constraint aditivos_aprovado_tem_item check (situacao <> 'Aprovado' or servico_id is not null)
);
create index aditivos_obra_idx on public.aditivos (obra_id);
create index aditivos_servico_idx on public.aditivos (servico_id);

alter table public.aditivos enable row level security;
revoke all on public.aditivos from public, anon;
grant select, insert, update, delete on public.aditivos to authenticated;

create policy aditivos_ver on public.aditivos for select to authenticated using (
  (select public.sou_socio())
  or ((select public.meu_perfil()) = 'cliente' and situacao = 'Aprovado' and obra_id in (select public.minhas_obras())));
-- Pelo app o socio so cria Pendente; Aprovado so pela funcao aprovar_aditivo.
create policy aditivos_gravar on public.aditivos for insert to authenticated with check (
  (select public.sou_socio()) and situacao in ('Pendente', 'Recusado') and servico_id is null);
create policy aditivos_mudar on public.aditivos for update to authenticated
  using ((select public.sou_socio()) and situacao <> 'Aprovado')
  with check ((select public.sou_socio()) and situacao in ('Pendente', 'Recusado') and servico_id is null);
create policy aditivos_apagar on public.aditivos for delete to authenticated using (
  (select public.sou_socio()) and situacao <> 'Aprovado');

-- Aprovar: cria a etapa "Aditivos" (se faltar), o item (vb, medido por %) e o valor ao cliente.
create or replace function public.aprovar_aditivo(p_aditivo uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  a public.aditivos;
  v_frente uuid;
  v_servico uuid;
begin
  if not coalesce((select public.sou_socio()), false) then
    raise exception '%', U&'S\00F3 s\00F3cio aprova aditivo.';
  end if;
  select * into a from public.aditivos where id = p_aditivo for update;
  if not found then raise exception '%', U&'Aditivo n\00E3o encontrado.'; end if;
  if a.situacao = 'Aprovado' then raise exception '%', U&'Este aditivo j\00E1 est\00E1 aprovado.'; end if;

  select id into v_frente from public.frentes where obra_id = a.obra_id and nome = 'Aditivos';
  if v_frente is null then
    insert into public.frentes (obra_id, nome, ordem)
    values (a.obra_id, 'Aditivos', coalesce((select max(ordem) from public.frentes where obra_id = a.obra_id), 0) + 1)
    returning id into v_frente;
  end if;

  insert into public.servicos (obra_id, frente_id, numero_item, nome, unidade, tipo, forma_medicao,
                               quantidade_prevista, aditivo, duracao_dias, observacao)
  values (a.obra_id, v_frente, 'AD-' || a.numero, 'Aditivo ' || a.numero || ': ' || a.descricao, 'vb', 'Normal',
          'Percentual', 100, true, 1, a.observacao)
  returning id into v_servico;
  insert into public.servicos_valores (obra_id, servico_id, valor_cliente) values (a.obra_id, v_servico, a.valor);

  update public.aditivos
     set situacao = 'Aprovado', aprovado_em = current_date, servico_id = v_servico, updated_at = now()
   where id = a.id;
  return v_servico;
end;
$$;
revoke execute on function public.aprovar_aditivo(uuid) from public, anon;
grant execute on function public.aprovar_aditivo(uuid) to authenticated;

-- Desfazer a aprovacao (aprovou por engano): so se o item ainda nao entrou em nenhuma medicao.
create or replace function public.desfazer_aprovacao_aditivo(p_aditivo uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.aditivos;
begin
  if not coalesce((select public.sou_socio()), false) then
    raise exception '%', U&'S\00F3 s\00F3cio mexe em aditivo.';
  end if;
  select * into a from public.aditivos where id = p_aditivo for update;
  if not found then raise exception '%', U&'Aditivo n\00E3o encontrado.'; end if;
  if a.situacao <> 'Aprovado' then raise exception '%', U&'Este aditivo n\00E3o est\00E1 aprovado.'; end if;
  if a.servico_id is not null and exists (select 1 from public.medicoes_itens where servico_id = a.servico_id) then
    raise exception '%', U&'Este aditivo j\00E1 entrou numa medi\00E7\00E3o e n\00E3o pode voltar para pendente.';
  end if;
  if a.servico_id is not null and exists (select 1 from public.diarios_execucoes where servico_id = a.servico_id::text) then
    raise exception '%', U&'Este aditivo j\00E1 tem execu\00E7\00E3o lan\00E7ada no di\00E1rio e n\00E3o pode voltar para pendente.';
  end if;
  update public.aditivos set situacao = 'Pendente', aprovado_em = null, servico_id = null, updated_at = now() where id = a.id;
  if a.servico_id is not null then
    delete from public.servicos_dependencias where servico_id = a.servico_id or depende_de_id = a.servico_id;
    delete from public.servicos where id = a.servico_id;
  end if;
end;
$$;
revoke execute on function public.desfazer_aprovacao_aditivo(uuid) from public, anon;
grant execute on function public.desfazer_aprovacao_aditivo(uuid) to authenticated;

commit;
