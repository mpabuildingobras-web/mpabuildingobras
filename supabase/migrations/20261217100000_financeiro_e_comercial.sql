-- Gestao MPA, etapa 3 (17/12/2026): o FINANCEIRO e o COMERCIAL do Gestao MPA antigo passam a morar
-- neste banco, pedido da Manuela ("puxar tudo que esta cadastrado, inclusive os cadastros").
-- Tabelas com o mesmo formato do app antigo, para nada se perder na copia:
--   financeiro: contas_bancarias, categorias, centros_custo, contatos, recorrencias (contas fixas),
--               lancamentos (contas a pagar e a receber), empresa (assinatura do recibo)
--   comercial:  com_parceiros, com_clientes (funil), com_historico, com_retornos
--   agenda:     as tarefas dos socios (no app antigo, "tarefas"; aqui ja existe outra tabela tarefas)
-- So os socios leem e gravam (sou_socio()). Ninguem sem login ve nada.
-- centros_custo.obra_id liga o centro a uma obra DESTE app (no antigo era obra_gestao_id).
-- lancamentos.medicao_id e custo_obra_id ligam a conta a medicao e ao custo da obra.
--
-- A COPIA (privado.pedir_dados_gestao_mpa e privado.importar_dados_gestao_mpa) troca tudo pelo que
-- esta no app antigo. Serve enquanto o app antigo ainda e o que vale; na virada ela sera apagada.
--
-- DESFAZER:
--   drop function if exists privado.pedir_dados_gestao_mpa(); drop function if exists privado.importar_dados_gestao_mpa();
--   drop table if exists public.agenda, public.com_retornos, public.com_historico, public.com_clientes, public.com_parceiros,
--     public.lancamentos, public.recorrencias, public.contatos, public.centros_custo, public.categorias,
--     public.contas_bancarias, public.empresa cascade;
--   drop function if exists public.conta_bancaria_da_conta_fixa(); drop function if exists public.com_registrar_historico();
--   drop function if exists public.com_marcar_fechamento();
begin;

-- ---------- Financeiro ----------
create table public.contas_bancarias (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) > 0),
  saldo_inicial numeric not null default 0,
  saldo_em date not null,
  created_at timestamptz not null default now()
);

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) > 0),
  tipo text not null check (tipo in ('despesa', 'receita')),
  ativa boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tipo, nome)
);

create table public.centros_custo (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) > 0),
  tipo text not null default 'administrativo' check (tipo in ('obra', 'veiculo', 'administrativo')),
  obra_id uuid unique references public.obras(id) on delete set null,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tipo, nome)
);

create table public.contatos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) > 0),
  telefone text,
  observacao text,
  documento text,
  created_at timestamptz not null default now()
);

create table public.recorrencias (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('despesa', 'receita')),
  descricao text not null check (length(btrim(descricao)) > 0),
  valor numeric not null check (valor > 0),
  dia smallint not null check (dia >= 1 and dia <= 31),
  inicio date not null,
  fim date,
  categoria_id uuid references public.categorias(id) on delete set null,
  centro_id uuid references public.centros_custo(id) on delete set null,
  contato_id uuid references public.contatos(id) on delete set null,
  ativa boolean not null default true,
  created_at timestamptz not null default now(),
  gerada_ate date check (gerada_ate is null or extract(day from gerada_ate) = 1),
  parcelas smallint check (parcelas >= 2 and parcelas <= 120),
  conta_id uuid references public.contas_bancarias(id) on delete set null,
  check (fim is null or fim >= inicio)
);

create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('despesa', 'receita')),
  descricao text not null check (length(btrim(descricao)) > 0),
  valor numeric not null check (valor > 0),
  vencimento date not null,
  pago_em date,
  categoria_id uuid references public.categorias(id) on delete set null,
  centro_id uuid references public.centros_custo(id) on delete set null,
  contato_id uuid references public.contatos(id) on delete set null,
  recorrencia_id uuid references public.recorrencias(id) on delete set null,
  observacao text,
  created_at timestamptz not null default now(),
  conta_id uuid references public.contas_bancarias(id) on delete set null,
  medicao_id uuid unique references public.medicoes(id) on delete cascade,
  custo_obra_id uuid unique references public.custos(id) on delete cascade
);
create unique index lancamento_recorrencia_unica on public.lancamentos (recorrencia_id, vencimento);
create index lancamentos_vencimento_idx on public.lancamentos (vencimento);
create index lancamentos_pago_em_idx on public.lancamentos (pago_em);
create index lancamentos_categoria_idx on public.lancamentos (categoria_id);
create index lancamentos_centro_idx on public.lancamentos (centro_id);
create index lancamentos_contato_idx on public.lancamentos (contato_id);
create index lancamentos_conta_idx on public.lancamentos (conta_id);
create index recorrencias_categoria_idx on public.recorrencias (categoria_id);
create index recorrencias_centro_idx on public.recorrencias (centro_id);
create index recorrencias_contato_idx on public.recorrencias (contato_id);
create index recorrencias_conta_idx on public.recorrencias (conta_id);

-- Conta criada por uma conta fixa herda a conta bancaria dela.
create or replace function public.conta_bancaria_da_conta_fixa()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.conta_id is null and new.recorrencia_id is not null then
    select r.conta_id into new.conta_id from public.recorrencias r where r.id = new.recorrencia_id;
  end if;
  return new;
end;
$$;
create trigger lancamentos_conta_bancaria before insert on public.lancamentos
  for each row execute function public.conta_bancaria_da_conta_fixa();

create table public.empresa (
  id smallint primary key default 1 check (id = 1),
  assinatura_jpg text not null check (length(assinatura_jpg) > 0),
  created_at timestamptz not null default now()
);

-- ---------- Comercial ----------
create table public.com_parceiros (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) > 0),
  tipo text not null default 'arquiteta' check (tipo in ('arquiteta', 'bni', 'outro')),
  telefone text,
  escritorio text,
  created_at timestamptz not null default now()
);

create table public.com_clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) > 0),
  telefone text, email text, condominio text, bairro text, cidade text,
  tipo text not null default 'reforma' check (tipo in ('reforma', 'construcao', 'ampliacao')),
  valor_estimado numeric check (valor_estimado is null or valor_estimado >= 0),
  origem text not null default 'instagram' check (origem in ('instagram', 'bni', 'arquiteta', 'indicacao_cliente', 'google', 'site')),
  parceiro_id uuid references public.com_parceiros(id) on delete set null,
  etapa text not null default 'proposta' check (etapa in ('proposta', 'contrato', 'perdido')),
  motivo_perda text check (motivo_perda in ('preco', 'prazo', 'desistiu', 'outro_fornecedor', 'sem_retorno', 'outro')),
  fechado_em date, proxima_acao text, proxima_data date, observacoes text,
  responsavel text check (responsavel in ('manu', 'henrique')),
  created_at timestamptz not null default now(),
  cep text check (cep is null or cep ~ '^[0-9]{8}$'),
  endereco text, complemento text, indicado_por text,
  check (etapa <> 'perdido' or motivo_perda is not null)
);
create index com_clientes_etapa_idx on public.com_clientes (etapa);
create index com_clientes_parceiro_idx on public.com_clientes (parceiro_id);

create table public.com_historico (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.com_clientes(id) on delete cascade,
  de text check (de in ('contato', 'visita', 'viabilidade', 'proposta', 'contrato', 'perdido')),
  para text not null check (para in ('contato', 'visita', 'viabilidade', 'proposta', 'contrato', 'perdido')),
  data date not null default current_date,
  motivo_perda text check (motivo_perda in ('preco', 'prazo', 'desistiu', 'outro_fornecedor', 'sem_retorno', 'outro')),
  created_at timestamptz not null default now()
);
create index com_historico_cliente_idx on public.com_historico (cliente_id, data desc);

create table public.com_retornos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.com_clientes(id) on delete cascade,
  titulo text not null check (length(btrim(titulo)) > 0),
  data date not null,
  responsavel text not null check (responsavel in ('manu', 'henrique')),
  feito boolean not null default false,
  created_at timestamptz not null default now()
);
create index com_retornos_cliente_idx on public.com_retornos (cliente_id);
create index com_retornos_data_idx on public.com_retornos (data);

create or replace function public.com_registrar_historico()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.etapa is distinct from old.etapa then
    insert into public.com_historico (cliente_id, de, para, data, motivo_perda)
    values (new.id, case when tg_op = 'INSERT' then null else old.etapa end, new.etapa,
            (now() at time zone 'America/Sao_Paulo')::date,
            case when new.etapa = 'perdido' then new.motivo_perda else null end);
  end if;
  return new;
end;
$$;
create or replace function public.com_marcar_fechamento()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.etapa = 'contrato' then
    if tg_op = 'INSERT' or old.etapa is distinct from 'contrato' then
      new.fechado_em := coalesce(new.fechado_em, (now() at time zone 'America/Sao_Paulo')::date);
    end if;
  else
    new.fechado_em := null;
  end if;
  return new;
end;
$$;
create trigger com_clientes_marca_fechamento before insert or update of etapa on public.com_clientes
  for each row execute function public.com_marcar_fechamento();
create trigger com_clientes_registra_historico after insert or update of etapa on public.com_clientes
  for each row execute function public.com_registrar_historico();

-- ---------- Agenda dos socios (as "tarefas" do app antigo) ----------
create table public.agenda (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(btrim(titulo)) > 0),
  obra_id uuid references public.obras(id) on delete set null,
  responsavel text not null check (responsavel in ('manu', 'henrique', 'ambos')),
  data date not null,
  hora text check (hora is null or hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  prioridade text not null default 'media' check (prioridade in ('alta', 'media', 'baixa')),
  situacao text not null default 'a_fazer' check (situacao in ('a_fazer', 'fazendo', 'feita')),
  observacao text,
  created_at timestamptz not null default now()
);
create index agenda_data_idx on public.agenda (data);
create index agenda_obra_idx on public.agenda (obra_id);

-- ---------- Quem le e grava: so os socios ----------
alter table public.contas_bancarias enable row level security;
revoke all on public.contas_bancarias from public, anon;
grant select, insert, update, delete on public.contas_bancarias to authenticated;
create policy contas_bancarias_ver on public.contas_bancarias for select to authenticated using ((select public.sou_socio()));
create policy contas_bancarias_gravar on public.contas_bancarias for insert to authenticated with check ((select public.sou_socio()));
create policy contas_bancarias_mudar on public.contas_bancarias for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy contas_bancarias_apagar on public.contas_bancarias for delete to authenticated using ((select public.sou_socio()));

alter table public.categorias enable row level security;
revoke all on public.categorias from public, anon;
grant select, insert, update, delete on public.categorias to authenticated;
create policy categorias_ver on public.categorias for select to authenticated using ((select public.sou_socio()));
create policy categorias_gravar on public.categorias for insert to authenticated with check ((select public.sou_socio()));
create policy categorias_mudar on public.categorias for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy categorias_apagar on public.categorias for delete to authenticated using ((select public.sou_socio()));

alter table public.centros_custo enable row level security;
revoke all on public.centros_custo from public, anon;
grant select, insert, update, delete on public.centros_custo to authenticated;
create policy centros_custo_ver on public.centros_custo for select to authenticated using ((select public.sou_socio()));
create policy centros_custo_gravar on public.centros_custo for insert to authenticated with check ((select public.sou_socio()));
create policy centros_custo_mudar on public.centros_custo for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy centros_custo_apagar on public.centros_custo for delete to authenticated using ((select public.sou_socio()));

alter table public.contatos enable row level security;
revoke all on public.contatos from public, anon;
grant select, insert, update, delete on public.contatos to authenticated;
create policy contatos_ver on public.contatos for select to authenticated using ((select public.sou_socio()));
create policy contatos_gravar on public.contatos for insert to authenticated with check ((select public.sou_socio()));
create policy contatos_mudar on public.contatos for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy contatos_apagar on public.contatos for delete to authenticated using ((select public.sou_socio()));

alter table public.recorrencias enable row level security;
revoke all on public.recorrencias from public, anon;
grant select, insert, update, delete on public.recorrencias to authenticated;
create policy recorrencias_ver on public.recorrencias for select to authenticated using ((select public.sou_socio()));
create policy recorrencias_gravar on public.recorrencias for insert to authenticated with check ((select public.sou_socio()));
create policy recorrencias_mudar on public.recorrencias for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy recorrencias_apagar on public.recorrencias for delete to authenticated using ((select public.sou_socio()));

alter table public.lancamentos enable row level security;
revoke all on public.lancamentos from public, anon;
grant select, insert, update, delete on public.lancamentos to authenticated;
create policy lancamentos_ver on public.lancamentos for select to authenticated using ((select public.sou_socio()));
create policy lancamentos_gravar on public.lancamentos for insert to authenticated with check ((select public.sou_socio()));
create policy lancamentos_mudar on public.lancamentos for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy lancamentos_apagar on public.lancamentos for delete to authenticated using ((select public.sou_socio()));

alter table public.com_parceiros enable row level security;
revoke all on public.com_parceiros from public, anon;
grant select, insert, update, delete on public.com_parceiros to authenticated;
create policy com_parceiros_ver on public.com_parceiros for select to authenticated using ((select public.sou_socio()));
create policy com_parceiros_gravar on public.com_parceiros for insert to authenticated with check ((select public.sou_socio()));
create policy com_parceiros_mudar on public.com_parceiros for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy com_parceiros_apagar on public.com_parceiros for delete to authenticated using ((select public.sou_socio()));

alter table public.com_clientes enable row level security;
revoke all on public.com_clientes from public, anon;
grant select, insert, update, delete on public.com_clientes to authenticated;
create policy com_clientes_ver on public.com_clientes for select to authenticated using ((select public.sou_socio()));
create policy com_clientes_gravar on public.com_clientes for insert to authenticated with check ((select public.sou_socio()));
create policy com_clientes_mudar on public.com_clientes for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy com_clientes_apagar on public.com_clientes for delete to authenticated using ((select public.sou_socio()));

alter table public.com_historico enable row level security;
revoke all on public.com_historico from public, anon;
grant select, insert, update, delete on public.com_historico to authenticated;
create policy com_historico_ver on public.com_historico for select to authenticated using ((select public.sou_socio()));
create policy com_historico_gravar on public.com_historico for insert to authenticated with check ((select public.sou_socio()));
create policy com_historico_mudar on public.com_historico for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy com_historico_apagar on public.com_historico for delete to authenticated using ((select public.sou_socio()));

alter table public.com_retornos enable row level security;
revoke all on public.com_retornos from public, anon;
grant select, insert, update, delete on public.com_retornos to authenticated;
create policy com_retornos_ver on public.com_retornos for select to authenticated using ((select public.sou_socio()));
create policy com_retornos_gravar on public.com_retornos for insert to authenticated with check ((select public.sou_socio()));
create policy com_retornos_mudar on public.com_retornos for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy com_retornos_apagar on public.com_retornos for delete to authenticated using ((select public.sou_socio()));

alter table public.agenda enable row level security;
revoke all on public.agenda from public, anon;
grant select, insert, update, delete on public.agenda to authenticated;
create policy agenda_ver on public.agenda for select to authenticated using ((select public.sou_socio()));
create policy agenda_gravar on public.agenda for insert to authenticated with check ((select public.sou_socio()));
create policy agenda_mudar on public.agenda for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy agenda_apagar on public.agenda for delete to authenticated using ((select public.sou_socio()));
alter table public.empresa enable row level security;
revoke all on public.empresa from public, anon;
grant select on public.empresa to authenticated;
create policy empresa_ver on public.empresa for select to authenticated using ((select public.sou_socio()));

-- ---------- Copia do app antigo (rodar no SQL Editor, em duas linhas) ----------
-- 1) select privado.pedir_dados_gestao_mpa();   -- pede os dados ao Gestao MPA antigo
-- 2) select privado.importar_dados_gestao_mpa(); -- uns segundos depois: troca tudo pelo que chegou

create or replace function privado.pedir_dados_gestao_mpa()
returns text language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://zbetyxrjxblhullxorye.supabase.co/rest/v1/rpc/exportar_para_obras',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_DYlR-LDC4t0o1TjX2XUfFQ_71ycLMJ6'),
    body := jsonb_build_object('segredo', privado.segredo_mpa()),
    timeout_milliseconds := 20000);
  return 'Pedido enviado. Espere uns 10 segundos e rode: select privado.importar_dados_gestao_mpa();';
end;
$$;
revoke execute on function privado.pedir_dados_gestao_mpa() from public, anon, authenticated;

create or replace function privado.importar_dados_gestao_mpa()
returns text language plpgsql security definer set search_path = '' as $$
declare
  resp record;
  d jsonb;
begin
  -- A resposta mais nova do app antigo (ela traz "origem": "gestao_mpa_antigo").
  select status_code, content into resp from net._http_response
   where content like '%gestao_mpa_antigo%' order by created desc limit 1;
  if not found then return 'Os dados ainda nao chegaram. Rode antes: select privado.pedir_dados_gestao_mpa(); e espere uns segundos.'; end if;
  if resp.status_code <> 200 then
    raise exception 'O Gestao MPA antigo respondeu % : %', resp.status_code, left(resp.content, 300);
  end if;
  d := resp.content::jsonb;

  delete from public.lancamentos;
  delete from public.recorrencias;
  delete from public.contatos;
  delete from public.centros_custo;
  delete from public.categorias;
  delete from public.contas_bancarias;
  delete from public.empresa;
  delete from public.com_retornos;
  delete from public.com_historico;
  delete from public.com_clientes;
  delete from public.com_parceiros;
  delete from public.agenda;

  insert into public.contas_bancarias (id, nome, saldo_inicial, saldo_em, created_at)
    select id, nome, saldo_inicial, saldo_em, created_at
      from jsonb_to_recordset(d->'contas_bancarias') as x(id uuid, nome text, saldo_inicial numeric, saldo_em date, created_at timestamptz);
  insert into public.categorias (id, nome, tipo, ativa, created_at)
    select id, nome, tipo, ativa, created_at
      from jsonb_to_recordset(d->'categorias') as x(id uuid, nome text, tipo text, ativa boolean, created_at timestamptz);
  insert into public.centros_custo (id, nome, tipo, obra_id, ativo, created_at)
    select x.id, x.nome, x.tipo, o.id, x.ativo, x.created_at
      from jsonb_to_recordset(d->'centros_custo') as x(id uuid, nome text, tipo text, obra_gestao_id uuid, ativo boolean, created_at timestamptz)
      left join public.obras o on o.id = x.obra_gestao_id;
  insert into public.contatos (id, nome, telefone, observacao, documento, created_at)
    select id, nome, telefone, observacao, documento, created_at
      from jsonb_to_recordset(d->'contatos') as x(id uuid, nome text, telefone text, observacao text, documento text, created_at timestamptz);
  insert into public.recorrencias (id, tipo, descricao, valor, dia, inicio, fim, categoria_id, centro_id, contato_id, ativa, created_at, gerada_ate, parcelas, conta_id)
    select id, tipo, descricao, valor, dia, inicio, fim, categoria_id, centro_id, contato_id, ativa, created_at, gerada_ate, parcelas, conta_id
      from jsonb_to_recordset(d->'recorrencias') as x(id uuid, tipo text, descricao text, valor numeric, dia smallint, inicio date, fim date,
        categoria_id uuid, centro_id uuid, contato_id uuid, ativa boolean, created_at timestamptz, gerada_ate date, parcelas smallint, conta_id uuid);
  insert into public.lancamentos (id, tipo, descricao, valor, vencimento, pago_em, categoria_id, centro_id, contato_id, recorrencia_id,
                                  observacao, created_at, conta_id, medicao_id, custo_obra_id)
    select x.id, x.tipo, x.descricao, x.valor, x.vencimento, x.pago_em, x.categoria_id, x.centro_id, x.contato_id, x.recorrencia_id,
           x.observacao, x.created_at, x.conta_id, m.id, c.id
      from jsonb_to_recordset(d->'lancamentos') as x(id uuid, tipo text, descricao text, valor numeric, vencimento date, pago_em date,
        categoria_id uuid, centro_id uuid, contato_id uuid, recorrencia_id uuid, observacao text, created_at timestamptz, conta_id uuid,
        medicao_id uuid, custo_obra_id uuid)
      left join public.medicoes m on m.id = x.medicao_id
      left join public.custos c on c.id = x.custo_obra_id;
  insert into public.empresa (id, assinatura_jpg, created_at)
    select id, assinatura_jpg, created_at
      from jsonb_to_recordset(d->'empresa') as x(id smallint, assinatura_jpg text, created_at timestamptz);

  insert into public.com_parceiros (id, nome, tipo, telefone, escritorio, created_at)
    select id, nome, tipo, telefone, escritorio, created_at
      from jsonb_to_recordset(d->'parceiros') as x(id uuid, nome text, tipo text, telefone text, escritorio text, created_at timestamptz);
  insert into public.com_clientes (id, nome, telefone, email, condominio, bairro, cidade, tipo, valor_estimado, origem, parceiro_id, etapa,
                                   motivo_perda, fechado_em, proxima_acao, proxima_data, observacoes, responsavel, created_at, cep, endereco,
                                   complemento, indicado_por)
    select id, nome, telefone, email, condominio, bairro, cidade, tipo, valor_estimado, origem, parceiro_id, etapa, motivo_perda, fechado_em,
           proxima_acao, proxima_data, observacoes, responsavel, created_at, cep, endereco, complemento, indicado_por
      from jsonb_to_recordset(d->'clientes') as x(id uuid, nome text, telefone text, email text, condominio text, bairro text, cidade text,
        tipo text, valor_estimado numeric, origem text, parceiro_id uuid, etapa text, motivo_perda text, fechado_em date, proxima_acao text,
        proxima_data date, observacoes text, responsavel text, created_at timestamptz, cep text, endereco text, complemento text, indicado_por text);
  -- O gatilho criou um historico novo para cada cliente copiado: troca pelo historico de verdade.
  delete from public.com_historico;
  insert into public.com_historico (id, cliente_id, de, para, data, motivo_perda, created_at)
    select id, cliente_id, de, para, data, motivo_perda, created_at
      from jsonb_to_recordset(d->'historico') as x(id uuid, cliente_id uuid, de text, para text, data date, motivo_perda text, created_at timestamptz);
  insert into public.com_retornos (id, cliente_id, titulo, data, responsavel, feito, created_at)
    select id, cliente_id, titulo, data, responsavel, feito, created_at
      from jsonb_to_recordset(d->'retornos') as x(id uuid, cliente_id uuid, titulo text, data date, responsavel text, feito boolean, created_at timestamptz);
  -- A obra da tarefa: a obra deste app com o mesmo nome (sem diferenciar maiuscula); sem par, fica sem obra.
  insert into public.agenda (id, titulo, obra_id, responsavel, data, hora, prioridade, situacao, observacao, created_at)
    select x.id, x.titulo,
           (select o.id from public.obras o join jsonb_to_recordset(d->'obras') as v(id uuid, nome text) on v.id = x.obra_id
             where lower(btrim(o.nome)) = lower(btrim(v.nome)) limit 1),
           x.responsavel, x.data, x.hora, x.prioridade, x.situacao, x.observacao, x.created_at
      from jsonb_to_recordset(d->'tarefas') as x(id uuid, titulo text, obra_id uuid, responsavel text, data date, hora text,
        prioridade text, situacao text, observacao text, created_at timestamptz);

  return format('Copiado: %s contas a pagar/receber, %s contas fixas, %s categorias, %s centros de custo, %s contatos, %s contas bancarias, %s clientes, %s retornos, %s tarefas.',
    (select count(*) from public.lancamentos), (select count(*) from public.recorrencias), (select count(*) from public.categorias),
    (select count(*) from public.centros_custo), (select count(*) from public.contatos), (select count(*) from public.contas_bancarias),
    (select count(*) from public.com_clientes), (select count(*) from public.com_retornos), (select count(*) from public.agenda));
end;
$$;
revoke execute on function privado.importar_dados_gestao_mpa() from public, anon, authenticated;

commit;
