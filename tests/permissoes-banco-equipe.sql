-- Teste de permissões no BANCO da Equipe por módulo (16/12/2026).
-- Roda pelo agente (execute_sql do Supabase) depois de qualquer mudança nos módulos.
-- NADA FICA NO BANCO: termina sempre com um erro de propósito ("RESULTADO ...") que desfaz tudo.
--   "RESULTADO 0 falha(s)" -> passou; qualquer "FALHOU: ..." -> a regra não bate com o quadro.
-- Pessoas de teste (e-mails @teste.invalid): sócia, três da Equipe (só Medições, só Custos,
-- só Compras) liberadas na obra 1, uma da Equipe só com Diário, e um cliente na obra 1.

do $teste$
declare
  socia uuid := gen_random_uuid();
  med   uuid := gen_random_uuid();
  cus   uuid := gen_random_uuid();
  com   uuid := gen_random_uuid();
  dia   uuid := gen_random_uuid();
  cli   uuid := gen_random_uuid();
  obra1 uuid;
  obra2 uuid;
  n int;
  m int;
  falhas text[] := '{}';
  passou int := 0;
begin
  select id into obra1 from public.obras order by codigo limit 1;
  select id into obra2 from public.obras order by codigo offset 1 limit 1;
  if obra2 is null then raise exception 'O teste precisa de duas obras no banco.'; end if;

  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (socia, 'socia-eq@teste.invalid', '{}', 'authenticated', 'authenticated'),
         (med, 'med@teste.invalid', '{}', 'authenticated', 'authenticated'),
         (cus, 'cus@teste.invalid', '{}', 'authenticated', 'authenticated'),
         (com, 'com@teste.invalid', '{}', 'authenticated', 'authenticated'),
         (dia, 'dia@teste.invalid', '{}', 'authenticated', 'authenticated'),
         (cli, 'cli-eq@teste.invalid', '{}', 'authenticated', 'authenticated');
  update public.profiles set perfil = 'socio', situacao = 'ativo' where id = socia;
  update public.profiles set perfil = 'auxiliar', situacao = 'ativo', modulos = '{medicoes}' where id = med;
  update public.profiles set perfil = 'auxiliar', situacao = 'ativo', modulos = '{custos}' where id = cus;
  update public.profiles set perfil = 'auxiliar', situacao = 'ativo', modulos = '{compras}' where id = com;
  update public.profiles set perfil = 'auxiliar', situacao = 'ativo', modulos = '{diario}' where id = dia;
  update public.profiles set perfil = 'cliente', situacao = 'ativo', modulos = '{medicoes,custos,compras}' where id = cli;
  insert into public.membros (obra_id, profile_id) values (obra1, med), (obra1, cus), (obra1, com), (obra1, dia), (obra1, cli);

  -- Dados de teste nas duas obras (como administrador).
  insert into public.medicoes (obra_id, numero, data) values (obra1, 9001, current_date), (obra2, 9001, current_date);
  insert into public.custos (obra_id, data, descricao, categoria, valor) values
    (obra1, current_date, 'Teste equipe', 'Outros', 10), (obra2, current_date, 'Teste equipe', 'Outros', 10);
  insert into public.cotacoes (obra_id, titulo) values (obra1, 'Teste equipe'), (obra2, 'Teste equipe');

  -- ---------- MÓDULO MEDIÇÕES ----------
  perform set_config('request.jwt.claims', json_build_object('sub', med, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.medicoes where numero = 9001 and obra_id = obra1;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Medicoes: ve medicao da obra liberada'; end if;
  select count(*) into n from public.medicoes where numero = 9001 and obra_id = obra2;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Medicoes: NAO ve medicao de outra obra'; end if;
  insert into public.medicoes (obra_id, numero, data) values (obra1, 9002, current_date);
  passou := passou + 1;
  begin
    insert into public.medicoes (obra_id, numero, data) values (obra2, 9002, current_date);
    falhas := falhas || 'Medicoes: NAO lanca em outra obra';
  exception when others then passou := passou + 1;
  end;
  perform set_config('role', 'authenticated', true);
  delete from public.medicoes where numero = 9002 and obra_id = obra1;
  get diagnostics n = row_count;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Medicoes: NAO exclui medicao (so socio)'; end if;
  select count(*) into n from public.custos where descricao = 'Teste equipe';
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Medicoes: NAO ve custos'; end if;
  select count(*) into n from public.servicos_custos;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Medicoes: NAO ve o custo MO'; end if;
  select count(*) into n from public.servicos_valores where obra_id = obra1;
  perform set_config('role', 'postgres', true);
  select count(*) into m from public.servicos_valores where obra_id = obra1;
  if n = m then passou := passou + 1; else falhas := falhas || 'Medicoes: ve o valor ao cliente da obra'; end if;

  perform set_config('role', 'authenticated', true);
  begin
    update public.profiles set modulos = '{medicoes,custos}' where id = med;
    falhas := falhas || 'Equipe NAO muda os proprios modulos';
  exception when others then passou := passou + 1;
  end;

  -- ---------- MÓDULO CUSTOS ----------
  perform set_config('request.jwt.claims', json_build_object('sub', cus, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.custos where descricao = 'Teste equipe' and obra_id = obra1;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Custos: ve custo da obra liberada'; end if;
  select count(*) into n from public.custos where descricao = 'Teste equipe' and obra_id = obra2;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Custos: NAO ve custo de outra obra'; end if;
  insert into public.custos (obra_id, data, descricao, categoria, valor) values (obra1, current_date, 'Teste equipe 2', 'Outros', 5);
  passou := passou + 1;
  begin
    insert into public.custos (obra_id, data, descricao, categoria, valor) values (obra2, current_date, 'Teste equipe 2', 'Outros', 5);
    falhas := falhas || 'Custos: NAO lanca em outra obra';
  exception when others then passou := passou + 1;
  end;
  perform set_config('role', 'authenticated', true);
  delete from public.custos where descricao = 'Teste equipe 2' and obra_id = obra1;
  get diagnostics n = row_count;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Custos: apaga custo da obra liberada'; end if;
  select count(*) into n from public.medicoes where numero = 9001;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Custos: NAO ve medicoes'; end if;

  -- ---------- MÓDULO COMPRAS ----------
  perform set_config('request.jwt.claims', json_build_object('sub', com, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.cotacoes where titulo = 'Teste equipe' and obra_id = obra1;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Compras: ve cotacao (mesmo Em cotacao) da obra liberada'; end if;
  select count(*) into n from public.cotacoes where titulo = 'Teste equipe' and obra_id = obra2;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Compras: NAO ve cotacao de outra obra'; end if;
  insert into public.cotacoes (obra_id, titulo) values (obra1, 'Teste equipe 2');
  passou := passou + 1;
  begin
    insert into public.cotacoes (obra_id, titulo) values (obra2, 'Teste equipe 2');
    falhas := falhas || 'Compras: NAO cria cotacao em outra obra';
  exception when others then passou := passou + 1;
  end;
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.custos where descricao = 'Teste equipe';
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Compras: NAO ve custos'; end if;

  -- ---------- SÓ DIÁRIO ----------
  perform set_config('request.jwt.claims', json_build_object('sub', dia, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select (select count(*) from public.medicoes where numero = 9001)
       + (select count(*) from public.custos where descricao = 'Teste equipe')
       + (select count(*) from public.cotacoes where titulo = 'Teste equipe')
       + (select count(*) from public.servicos_valores)
       + (select count(*) from public.orcamentos) into n;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'So Diario: NAO ve medicao, custo, cotacao nem valores'; end if;

  -- ---------- CLIENTE com "modulos" na conta continua cliente ----------
  perform set_config('request.jwt.claims', json_build_object('sub', cli, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    insert into public.medicoes (obra_id, numero, data) values (obra1, 9003, current_date);
    falhas := falhas || 'Cliente NAO lanca medicao mesmo com modulo';
  exception when others then passou := passou + 1;
  end;
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.custos where descricao = 'Teste equipe';
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Cliente NAO ve custos mesmo com modulo'; end if;
  select count(*) into n from public.cotacoes where titulo = 'Teste equipe';
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Cliente NAO ve cotacao Em cotacao'; end if;

  -- ---------- SÓCIO ----------
  perform set_config('request.jwt.claims', json_build_object('sub', socia, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  update public.profiles set modulos = '{medicoes,custos}' where id = med;
  get diagnostics n = row_count;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Socio muda os modulos de outra pessoa'; end if;
  begin
    update public.profiles set modulos = '{inventado}' where id = med;
    falhas := falhas || 'Modulo que nao existe e recusado';
  exception when others then passou := passou + 1;
  end;
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.medicoes where numero = 9001;
  if n = 2 then passou := passou + 1; else falhas := falhas || 'Socio ve as medicoes das duas obras'; end if;

  perform set_config('role', 'postgres', true);
  raise exception 'RESULTADO % falha(s), % ok. %', coalesce(array_length(falhas, 1), 0), passou,
    case when array_length(falhas, 1) > 0 then 'FALHOU: ' || array_to_string(falhas, ' | ') else '' end;
end
$teste$;
