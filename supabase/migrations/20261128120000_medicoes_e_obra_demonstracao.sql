-- Medições ao cliente e obra de demonstração (28/11/2026).
--
-- MEDIÇÕES, pelo modelo da planilha de medição da sócia: cada medição tem número, data, vencimento
-- e situação; em cada item do orçamento se lança o % medido nesta medição (100%, 10%...). O valor
-- é o % sobre o valor ENG. do item (o que o cliente paga). O que sobra é o saldo a medir.
--   Rascunho .. só os sócios veem; os itens ainda mudam
--   Fechada ... vai para o cliente, com vencimento: vira "conta a pagar" dele e "a receber" dos sócios
--   Paga ...... com a data em que o cliente pagou
-- Regras no banco (gatilho): item só muda com a medição em Rascunho, e um item nunca passa de 100%
-- somando todas as medições da obra. Medição só se apaga em Rascunho.
--
-- Quem vê o quê (docs/permissoes/QUEM-PODE-O-QUE.md):
--   medicoes, medicoes_itens .. sócio tudo; cliente só as Fechadas e Pagas da obra dele; auxiliar nada
--   gravar, mudar e apagar .... só sócio
--
-- OBRA DE DEMONSTRAÇÃO: obras.demonstracao = true marca a obra que serve só para mostrar o app.
-- Ela não entra no Início, nas contas a receber nem em nenhuma soma dos sócios (o app filtra).
--
-- DESFAZER (apaga as medições lançadas):
--   drop table if exists public.medicoes_itens, public.medicoes cascade;
--   drop function if exists public.medicao_item_conferir();
--   alter table public.obras drop column if exists demonstracao;

begin;

alter table public.obras add column demonstracao boolean not null default false;

-- ---------- medicoes ----------
create table public.medicoes (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete restrict,
  numero integer not null check (numero >= 1),
  data date not null,
  vencimento date,
  status text not null default 'Rascunho' check (status in ('Rascunho', 'Fechada', 'Paga')),
  data_pagamento date,
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medicoes_numero_unico unique (obra_id, numero),
  constraint medicoes_id_obra unique (id, obra_id),
  constraint medicoes_fechada_tem_vencimento check (status = 'Rascunho' or vencimento is not null),
  constraint medicoes_paga_tem_data check (status <> 'Paga' or data_pagamento is not null)
);
create index medicoes_obra_idx on public.medicoes (obra_id);
create trigger medicoes_updated_at before update on public.medicoes
  for each row execute function public.atualizar_updated_at();

-- ---------- medicoes_itens ----------
create table public.medicoes_itens (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  medicao_id uuid not null,
  servico_id uuid not null,
  percentual numeric(7,4) not null check (percentual > 0 and percentual <= 100),
  valor numeric(14,2) not null check (valor >= 0),
  created_at timestamptz not null default now(),
  constraint medicoes_itens_medicao foreign key (medicao_id, obra_id) references public.medicoes(id, obra_id) on delete cascade,
  constraint medicoes_itens_servico foreign key (servico_id, obra_id) references public.servicos(id, obra_id) on delete restrict,
  constraint medicoes_itens_um_por_servico unique (medicao_id, servico_id)
);
create index medicoes_itens_obra_idx on public.medicoes_itens (obra_id);
create index medicoes_itens_servico_idx on public.medicoes_itens (servico_id);

-- Item só muda em medição Rascunho; um serviço nunca passa de 100% somando todas as medições.
create function public.medicao_item_conferir()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  linha public.medicoes_itens := coalesce(new, old);
  situacao text;
  total numeric;
begin
  select m.status into situacao from public.medicoes m where m.id = linha.medicao_id;
  -- Medição apagada (o item sai junto, em cascata): nada a conferir.
  if situacao is not null and situacao <> 'Rascunho' then
    raise exception 'Medição fechada não muda. Para corrigir, crie a próxima medição.';
  end if;
  if tg_op <> 'DELETE' then
    select coalesce(sum(i.percentual), 0) into total from public.medicoes_itens i
     where i.servico_id = new.servico_id and i.id <> new.id;
    if total + new.percentual > 100.0001 then
      raise exception 'Este item passaria de 100%% medido (já tem % por cento em outras medições).', round(total, 2);
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger medicoes_itens_conferir before insert or update or delete on public.medicoes_itens
  for each row execute function public.medicao_item_conferir();

-- ---------- quem vê o quê ----------
alter table public.medicoes enable row level security;
alter table public.medicoes_itens enable row level security;

revoke all on public.medicoes, public.medicoes_itens from anon;
grant select, insert, update, delete on public.medicoes to authenticated;
grant select, insert, update, delete on public.medicoes_itens to authenticated;

create policy medicoes_ver on public.medicoes for select to authenticated
  using ((select public.sou_socio())
    or ((select public.meu_perfil()) = 'cliente' and status <> 'Rascunho' and obra_id in (select public.minhas_obras())));
create policy medicoes_gravar on public.medicoes for insert to authenticated with check ((select public.sou_socio()));
create policy medicoes_mudar on public.medicoes for update to authenticated
  using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy medicoes_apagar on public.medicoes for delete to authenticated
  using ((select public.sou_socio()) and status = 'Rascunho');

create policy medicoes_itens_ver on public.medicoes_itens for select to authenticated
  using ((select public.sou_socio())
    or ((select public.meu_perfil()) = 'cliente' and obra_id in (select public.minhas_obras())
        and exists (select 1 from public.medicoes m where m.id = medicao_id and m.status <> 'Rascunho')));
create policy medicoes_itens_gravar on public.medicoes_itens for insert to authenticated with check ((select public.sou_socio()));
create policy medicoes_itens_mudar on public.medicoes_itens for update to authenticated
  using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy medicoes_itens_apagar on public.medicoes_itens for delete to authenticated using ((select public.sou_socio()));

revoke execute on function public.medicao_item_conferir() from public, anon;

commit;
