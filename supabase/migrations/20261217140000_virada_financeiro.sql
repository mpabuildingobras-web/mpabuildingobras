-- Gestao MPA (17/12/2026): A VIRADA. Pedido da Manuela: "agora e somente esse" app.
-- Ate aqui, medicao e pagamento de prestador iam para o Gestao MPA antigo pela internet (pg_net),
-- e o pago la voltava para ca. Agora tudo fica neste banco:
--   * medicao Fechada/Paga  -> conta a receber em public.lancamentos (medicao_id)
--   * custo com contratado  -> conta a pagar em public.lancamentos (custo_obra_id)
--   * pagar/mudar a conta no Financeiro -> marca a medicao/o custo (como era com o app antigo)
-- Mesmas regras de antes (descricao, categoria, centro da obra, contato), so que sem internet.
-- Sai: os gatilhos que chamavam o app antigo, as funcoes que ele chamava aqui e a copia.
-- Conferido antes: o Financeiro deste app e o do antigo estavam iguais (mesmo conteudo).
--
-- DESFAZER (volta a mandar para o app antigo):
--   rodar de novo as migrations 20261210160000_integracao_gestao_mpa, 20261210190000_excluir_medicao,
--   20261216120000_pagamento_prestador_gestao_mpa, 20261216140000_custo_muda_pelo_gestao_mpa e
--   20261217100000_financeiro_e_comercial (so a parte da copia), e depois:
--   drop trigger if exists medicoes_para_financeiro on public.medicoes;
--   drop trigger if exists medicoes_para_financeiro_apagar on public.medicoes;
--   drop trigger if exists custos_para_financeiro on public.custos;
--   drop trigger if exists lancamentos_para_obra on public.lancamentos;
--   drop function if exists privado.medicao_para_financeiro(); drop function if exists privado.custo_para_financeiro();
--   drop function if exists privado.financeiro_para_obra(); drop function if exists privado.centro_da_obra(uuid);
--   drop function if exists privado.contato_pelo_nome(text); drop function if exists privado.categoria_pelo_nome(text, text);
begin;

-- ---------- 1. Sai a ponte com o app antigo ----------
drop trigger if exists medicoes_avisar_mpa on public.medicoes;
drop trigger if exists medicoes_avisar_mpa_apagar on public.medicoes;
drop trigger if exists custos_avisar_mpa on public.custos;
drop trigger if exists custos_avisar_mpa_apagar on public.custos;
drop function if exists privado.avisar_mpa_medicao();
drop function if exists privado.avisar_mpa_custo();
drop function if exists public.medicao_paga_no_crm(text, uuid, date);
drop function if exists public.custo_pago_no_crm(text, uuid, date);
drop function if exists public.custo_mudou_no_crm(text, uuid, jsonb);
drop function if exists privado.pedir_dados_gestao_mpa();
drop function if exists privado.importar_dados_gestao_mpa();

-- ---------- 2. Ajudantes ----------
-- Centro de custo da obra: o ligado a ela; senao um de obra com o mesmo nome (e liga); senao um novo.
create or replace function privado.centro_da_obra(p_obra uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  o public.obras;
begin
  select id into v from public.centros_custo where obra_id = p_obra;
  if v is not null then return v; end if;
  select * into o from public.obras where id = p_obra;
  select id into v from public.centros_custo
    where tipo = 'obra' and obra_id is null and lower(btrim(nome)) = lower(btrim(o.nome))
    order by created_at limit 1;
  if v is not null then
    update public.centros_custo set obra_id = p_obra where id = v;
  else
    insert into public.centros_custo (nome, tipo, obra_id) values (btrim(o.nome), 'obra', p_obra) returning id into v;
  end if;
  return v;
end;
$$;

-- Contato (cliente ou prestador) pelo nome; cria se nao existir.
create or replace function privado.contato_pelo_nome(p_nome text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if nullif(btrim(p_nome), '') is null then return null; end if;
  select id into v from public.contatos where lower(btrim(nome)) = lower(btrim(p_nome)) order by created_at limit 1;
  if v is null then insert into public.contatos (nome) values (btrim(p_nome)) returning id into v; end if;
  return v;
end;
$$;

-- Categoria pelo nome e tipo; cria se nao existir.
create or replace function privado.categoria_pelo_nome(p_nome text, p_tipo text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from public.categorias where tipo = p_tipo and nome = p_nome;
  if v is null then insert into public.categorias (nome, tipo) values (p_nome, p_tipo) returning id into v; end if;
  return v;
end;
$$;

-- ---------- 3. Medicao -> conta a receber ----------
-- Fechada ou Paga: cria/atualiza a conta. Voltou a Rascunho: sai a conta ainda nao paga.
-- Apagada: sai a conta. Obra de demonstracao nao vai.
create or replace function privado.medicao_para_financeiro()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  linha public.medicoes := case when tg_op = 'DELETE' then old else new end;
  o public.obras;
  v_pago date;
  v_valor numeric;
begin
  select * into o from public.obras where id = linha.obra_id;
  if coalesce(o.demonstracao, false) then return linha; end if;
  if tg_op = 'DELETE' then
    delete from public.lancamentos where medicao_id = old.id;
    return old;
  end if;
  if tg_op = 'UPDATE' and (old.status, old.vencimento, old.data_pagamento) is not distinct from (new.status, new.vencimento, new.data_pagamento) then
    return new;
  end if;
  if new.status not in ('Fechada', 'Paga') then
    delete from public.lancamentos where medicao_id = new.id and pago_em is null;
    return new;
  end if;
  v_pago := case when new.status = 'Paga' then new.data_pagamento end;
  v_valor := (select coalesce(sum(i.valor), 0) from public.medicoes_itens i where i.medicao_id = new.id);
  if v_valor <= 0 then  -- medicao sem valor nao vira conta (a conta exige valor maior que zero)
    delete from public.lancamentos where medicao_id = new.id and pago_em is null;
    return new;
  end if;
  insert into public.lancamentos (tipo, descricao, valor, vencimento, pago_em, categoria_id, centro_id, contato_id, medicao_id, observacao)
  values ('receita', U&'Medi\00E7\00E3o ' || new.numero || U&' \2013 ' || o.nome,
          v_valor, new.vencimento, v_pago, privado.categoria_pelo_nome(U&'Medi\00E7\00E3o de obra', 'receita'),
          privado.centro_da_obra(new.obra_id), privado.contato_pelo_nome(o.cliente_nome), new.id, 'Vem da obra')
  on conflict (medicao_id) do update
    set valor = excluded.valor, vencimento = excluded.vencimento, pago_em = excluded.pago_em, descricao = excluded.descricao
    where (public.lancamentos.valor, public.lancamentos.vencimento, public.lancamentos.pago_em, public.lancamentos.descricao)
      is distinct from (excluded.valor, excluded.vencimento, excluded.pago_em, excluded.descricao);
  return new;
end;
$$;

create trigger medicoes_para_financeiro after insert or update on public.medicoes
  for each row execute function privado.medicao_para_financeiro();
create trigger medicoes_para_financeiro_apagar before delete on public.medicoes
  for each row execute function privado.medicao_para_financeiro();

-- ---------- 4. Pagamento de prestador -> conta a pagar ----------
-- Custo com contratado ("De quem"): descricao = quem recebe; observacao = o que e (ex.: "Adiantamento 30%").
-- Categoria so na primeira vez (se a socia trocar no Financeiro, fica). Tirou o contratado ou
-- apagou o custo: sai a conta. Obra ou contratado de demonstracao nao vao.
create or replace function privado.custo_para_financeiro()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  linha public.custos := case when tg_op = 'DELETE' then old else new end;
  o public.obras;
  p public.contratados;
begin
  if tg_op = 'DELETE' or new.contratado_id is null then
    delete from public.lancamentos where custo_obra_id = linha.id;
    return linha;
  end if;
  if tg_op = 'UPDATE' and (old.data, old.descricao, old.valor, old.pago, old.data_pagamento, old.contratado_id)
     is not distinct from (new.data, new.descricao, new.valor, new.pago, new.data_pagamento, new.contratado_id) then
    return new;
  end if;
  select * into o from public.obras where id = new.obra_id;
  select * into p from public.contratados where id = new.contratado_id;
  if coalesce(o.demonstracao, false) or coalesce(p.demonstracao, false) then return new; end if;
  insert into public.lancamentos (tipo, descricao, valor, vencimento, pago_em, categoria_id, centro_id, contato_id, custo_obra_id, observacao)
  values ('despesa', coalesce(nullif(btrim(p.nome), ''), btrim(new.descricao)), new.valor, new.data,
          case when new.pago then coalesce(new.data_pagamento, new.data) end,
          privado.categoria_pelo_nome(case when p.tipo = U&'Funcion\00E1rio' then U&'Di\00E1rias de Ajudantes / Diaristas'
                                           else 'Empreiteiros / Subcontratados' end, 'despesa'),
          privado.centro_da_obra(new.obra_id), privado.contato_pelo_nome(p.nome), new.id, btrim(new.descricao))
  on conflict (custo_obra_id) do update
    set valor = excluded.valor, vencimento = excluded.vencimento, pago_em = excluded.pago_em,
        descricao = excluded.descricao, contato_id = excluded.contato_id, observacao = excluded.observacao
    where (public.lancamentos.valor, public.lancamentos.vencimento, public.lancamentos.pago_em,
           public.lancamentos.descricao, public.lancamentos.contato_id, public.lancamentos.observacao)
      is distinct from (excluded.valor, excluded.vencimento, excluded.pago_em, excluded.descricao, excluded.contato_id, excluded.observacao);
  return new;
end;
$$;

create trigger custos_para_financeiro after insert or update on public.custos
  for each row execute function privado.custo_para_financeiro();
create trigger custos_para_financeiro_apagar before delete on public.custos
  for each row execute function privado.custo_para_financeiro();

-- ---------- 5. Financeiro -> obra (pagou ou mudou a conta no Financeiro) ----------
-- Conta da medicao paga/desfeita: a medicao vira Paga/Fechada. Conta do prestador mudou
-- (vencimento, valor, observacao, pago): o custo acompanha. Igual ao que o app antigo fazia.
create or replace function privado.financeiro_para_obra()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.medicao_id is not null and old.pago_em is distinct from new.pago_em then
    update public.medicoes
       set status = case when new.pago_em is null then 'Fechada' else 'Paga' end, data_pagamento = new.pago_em
     where id = new.medicao_id and status in ('Fechada', 'Paga')
       and (status, data_pagamento) is distinct from (case when new.pago_em is null then 'Fechada' else 'Paga' end, new.pago_em);
  end if;
  if new.custo_obra_id is not null
     and (old.pago_em, old.vencimento, old.valor, old.observacao) is distinct from (new.pago_em, new.vencimento, new.valor, new.observacao) then
    update public.custos k
       set data = new.vencimento, valor = new.valor,
           descricao = coalesce(nullif(btrim(new.observacao), ''), k.descricao),
           pago = new.pago_em is not null, data_pagamento = new.pago_em
     where k.id = new.custo_obra_id
       and (k.data, k.valor, k.descricao, k.pago, k.data_pagamento) is distinct from
           (new.vencimento, new.valor, coalesce(nullif(btrim(new.observacao), ''), k.descricao), new.pago_em is not null, new.pago_em);
  end if;
  return new;
end;
$$;

create trigger lancamentos_para_obra after update of pago_em, vencimento, valor, observacao on public.lancamentos
  for each row when (new.medicao_id is not null or new.custo_obra_id is not null)
  execute function privado.financeiro_para_obra();

-- Ninguem chama estas funcoes direto: so os gatilhos.
revoke all on function privado.centro_da_obra(uuid), privado.contato_pelo_nome(text), privado.categoria_pelo_nome(text, text),
  privado.medicao_para_financeiro(), privado.custo_para_financeiro(), privado.financeiro_para_obra() from public, anon, authenticated;

commit;
