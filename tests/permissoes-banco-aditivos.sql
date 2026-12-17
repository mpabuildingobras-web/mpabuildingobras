-- Teste de permissoes no BANCO dos aditivos (16/12/2026).
-- Roda pelo agente (execute_sql do Supabase). NADA FICA NO BANCO: termina sempre com um erro de
-- proposito ("RESULTADO ...") que desfaz tudo. "RESULTADO 0 falha(s)" -> passou.
do $teste$
declare
  socia uuid := gen_random_uuid();
  cli   uuid := gen_random_uuid();
  equipe uuid := gen_random_uuid();
  obra1 uuid;
  ad uuid;
  ad2 uuid;
  serv uuid;
  n int;
  falhas text[] := '{}';
  passou int := 0;
begin
  select id into obra1 from public.obras order by codigo limit 1;

  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (socia, 'socia-ad@teste.invalid', '{}', 'authenticated', 'authenticated'),
         (cli, 'cli-ad@teste.invalid', '{}', 'authenticated', 'authenticated'),
         (equipe, 'eq-ad@teste.invalid', '{}', 'authenticated', 'authenticated');
  update public.profiles set perfil = 'socio', situacao = 'ativo' where id = socia;
  update public.profiles set perfil = 'cliente', situacao = 'ativo' where id = cli;
  update public.profiles set perfil = 'auxiliar', situacao = 'ativo', modulos = '{medicoes,custos,compras}' where id = equipe;
  insert into public.membros (obra_id, profile_id) values (obra1, cli), (obra1, equipe);

  -- Socia lanca dois aditivos pendentes
  perform set_config('request.jwt.claims', json_build_object('sub', socia, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.aditivos (obra_id, numero, descricao, valor) values (obra1, 901, 'Teste aditivo', 1500) returning id into ad;
  insert into public.aditivos (obra_id, numero, descricao, valor) values (obra1, 902, 'Teste aditivo 2', 200) returning id into ad2;
  passou := passou + 1;
  begin
    insert into public.aditivos (obra_id, numero, descricao, valor, situacao) values (obra1, 903, 'Direto aprovado', 10, 'Aprovado');
    falhas := falhas || 'Nao cria aditivo ja Aprovado sem a funcao';
  exception when others then passou := passou + 1;
  end;

  -- Cliente nao ve pendente
  perform set_config('request.jwt.claims', json_build_object('sub', cli, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.aditivos where numero in (901, 902);
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Cliente NAO ve pendente'; end if;
  begin
    insert into public.aditivos (obra_id, numero, descricao, valor) values (obra1, 904, 'Cliente', 10);
    falhas := falhas || 'Cliente NAO lanca aditivo';
  exception when others then passou := passou + 1;
  end;
  begin
    perform public.aprovar_aditivo(ad);
    falhas := falhas || 'Cliente NAO aprova aditivo';
  exception when others then passou := passou + 1;
  end;

  -- Equipe (com todos os modulos) nao ve nem aprova
  perform set_config('request.jwt.claims', json_build_object('sub', equipe, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.aditivos where numero in (901, 902);
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Equipe NAO ve aditivo'; end if;
  begin
    perform public.aprovar_aditivo(ad);
    falhas := falhas || 'Equipe NAO aprova aditivo';
  exception when others then passou := passou + 1;
  end;

  -- Socia aprova: vira item na etapa Aditivos com o valor ao cliente
  perform set_config('request.jwt.claims', json_build_object('sub', socia, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  serv := public.aprovar_aditivo(ad);
  select count(*) into n from public.servicos s join public.frentes f on f.id = s.frente_id
   where s.id = serv and s.aditivo and f.nome = 'Aditivos' and s.forma_medicao = 'Percentual';
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Aprovado vira item na etapa Aditivos'; end if;
  select count(*) into n from public.servicos_valores where servico_id = serv and valor_cliente = 1500;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Item tem o valor ao cliente'; end if;
  update public.aditivos set valor = 1 where id = ad;
  get diagnostics n = row_count;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Aprovado NAO muda pelo app'; end if;
  delete from public.aditivos where id = ad;
  get diagnostics n = row_count;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Aprovado NAO e apagado'; end if;
  begin
    perform public.aprovar_aditivo(ad);
    falhas := falhas || 'Nao aprova duas vezes';
  exception when others then passou := passou + 1;
  end;

  -- Cliente ve o aprovado, e ve o item no orcamento
  perform set_config('request.jwt.claims', json_build_object('sub', cli, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.aditivos where numero in (901, 902);
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Cliente ve so o aprovado'; end if;
  select count(*) into n from public.servicos_valores where servico_id = serv;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Cliente ve o valor do item aditivo'; end if;

  -- Socia desfaz a aprovacao (sem medicao): item some
  perform set_config('request.jwt.claims', json_build_object('sub', socia, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.desfazer_aprovacao_aditivo(ad);
  select count(*) into n from public.servicos where id = serv;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Desfazer tira o item'; end if;
  select count(*) into n from public.aditivos where id = ad and situacao = 'Pendente' and servico_id is null;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Desfazer volta para Pendente'; end if;

  -- Aprovado com medicao nao volta
  serv := public.aprovar_aditivo(ad);
  insert into public.medicoes (obra_id, numero, data) values (obra1, 9901, current_date);
  insert into public.medicoes_itens (obra_id, medicao_id, servico_id, percentual, valor)
    select obra1, m.id, serv, 10, 150 from public.medicoes m where m.obra_id = obra1 and m.numero = 9901;
  begin
    perform public.desfazer_aprovacao_aditivo(ad);
    falhas := falhas || 'Aprovado com medicao NAO volta para pendente';
  exception when others then passou := passou + 1;
  end;

  -- Recusar e apagar o pendente
  update public.aditivos set situacao = 'Recusado' where id = ad2;
  get diagnostics n = row_count;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Socia recusa pendente'; end if;
  delete from public.aditivos where id = ad2;
  get diagnostics n = row_count;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Socia apaga recusado'; end if;

  -- Sem login nao chama a funcao
  perform set_config('role', 'postgres', true);
  if not has_function_privilege('anon', 'public.aprovar_aditivo(uuid)', 'execute')
     and not has_function_privilege('anon', 'public.desfazer_aprovacao_aditivo(uuid)', 'execute')
     and not has_table_privilege('anon', 'public.aditivos', 'select') then passou := passou + 1;
  else falhas := falhas || 'Sem login NAO usa aditivos'; end if;

  raise exception 'RESULTADO % falha(s), % ok. %', coalesce(array_length(falhas, 1), 0), passou,
    case when array_length(falhas, 1) > 0 then 'FALHOU: ' || array_to_string(falhas, ' | ') else '' end;
end
$teste$;
