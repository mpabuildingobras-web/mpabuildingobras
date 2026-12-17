-- Teste no BANCO do Financeiro e do Comercial (17/12/2026): regras de acesso e a copia do app antigo.
-- Roda pelo agente (execute_sql do Supabase). NADA FICA NO BANCO: termina com um erro de proposito
-- ("RESULTADO ...") que desfaz tudo. Os dados da copia aqui sao de mentira, montados no proprio teste.
do $teste$
declare
  socia uuid := gen_random_uuid();
  cli uuid := gen_random_uuid();
  obra1 uuid; med1 uuid;
  crm_obra uuid := gen_random_uuid();
  cat_d uuid := gen_random_uuid(); cat_r uuid := gen_random_uuid();
  cen_o uuid := gen_random_uuid(); cen_a uuid := gen_random_uuid();
  con uuid := gen_random_uuid(); banco uuid := gen_random_uuid(); fixa uuid := gen_random_uuid();
  l1 uuid := gen_random_uuid(); l2 uuid := gen_random_uuid(); l3 uuid := gen_random_uuid();
  c1 uuid := gen_random_uuid();
  d jsonb; msg text; n int;
  falhas text[] := '{}'; passou int := 0;
begin
  select id into obra1 from public.obras where not demonstracao order by codigo limit 1;
  select id into med1 from public.medicoes where obra_id = obra1 limit 1;

  d := jsonb_build_object(
    'origem', 'gestao_mpa_antigo',
    'contas_bancarias', jsonb_build_array(jsonb_build_object('id', banco, 'nome', 'Conta teste', 'saldo_inicial', 1000, 'saldo_em', '2026-12-01', 'created_at', now())),
    'categorias', jsonb_build_array(
      jsonb_build_object('id', cat_d, 'nome', 'Teste despesa', 'tipo', 'despesa', 'ativa', true, 'created_at', now()),
      jsonb_build_object('id', cat_r, 'nome', 'Teste receita', 'tipo', 'receita', 'ativa', true, 'created_at', now())),
    'centros_custo', jsonb_build_array(
      jsonb_build_object('id', cen_o, 'nome', 'Centro obra teste', 'tipo', 'obra', 'obra_id', null, 'obra_gestao_id', obra1, 'ativo', true, 'created_at', now()),
      jsonb_build_object('id', cen_a, 'nome', 'Centro adm teste', 'tipo', 'administrativo', 'obra_id', null, 'obra_gestao_id', null, 'ativo', true, 'created_at', now())),
    'contatos', jsonb_build_array(jsonb_build_object('id', con, 'nome', 'Contato teste', 'telefone', null, 'observacao', null, 'documento', null, 'created_at', now())),
    'recorrencias', jsonb_build_array(jsonb_build_object('id', fixa, 'tipo', 'despesa', 'descricao', 'Fixa teste', 'valor', 100, 'dia', 10,
      'inicio', '2026-12-10', 'fim', null, 'categoria_id', cat_d, 'centro_id', cen_a, 'contato_id', null, 'ativa', true, 'created_at', now(),
      'gerada_ate', '2027-01-01', 'parcelas', null, 'conta_id', banco)),
    'lancamentos', jsonb_build_array(
      jsonb_build_object('id', l1, 'tipo', 'receita', 'descricao', 'Medicao teste', 'valor', 500, 'vencimento', '2026-12-20', 'pago_em', null,
        'categoria_id', cat_r, 'centro_id', cen_o, 'contato_id', con, 'recorrencia_id', null, 'observacao', null, 'created_at', now(),
        'conta_id', null, 'medicao_id', med1, 'custo_obra_id', null),
      jsonb_build_object('id', l2, 'tipo', 'despesa', 'descricao', 'Fixa teste', 'valor', 100, 'vencimento', '2026-12-10', 'pago_em', '2026-12-10',
        'categoria_id', cat_d, 'centro_id', cen_a, 'contato_id', null, 'recorrencia_id', fixa, 'observacao', null, 'created_at', now(),
        'conta_id', null, 'medicao_id', null, 'custo_obra_id', null),
      jsonb_build_object('id', l3, 'tipo', 'despesa', 'descricao', 'Ligada a custo que nao existe', 'valor', 50, 'vencimento', '2026-12-15', 'pago_em', null,
        'categoria_id', cat_d, 'centro_id', cen_o, 'contato_id', con, 'recorrencia_id', null, 'observacao', 'obs', 'created_at', now(),
        'conta_id', banco, 'medicao_id', gen_random_uuid(), 'custo_obra_id', gen_random_uuid())),
    'empresa', jsonb_build_array(jsonb_build_object('id', 1, 'assinatura_jpg', 'QUJD', 'created_at', now())),
    'parceiros', '[]'::jsonb,
    'clientes', jsonb_build_array(jsonb_build_object('id', c1, 'nome', 'Cliente teste', 'telefone', null, 'email', null, 'condominio', null,
      'bairro', null, 'cidade', null, 'tipo', 'reforma', 'valor_estimado', 1000, 'origem', 'bni', 'parceiro_id', null, 'etapa', 'contrato',
      'motivo_perda', null, 'fechado_em', '2026-11-30', 'proxima_acao', null, 'proxima_data', null, 'observacoes', null, 'responsavel', 'manu',
      'created_at', now(), 'cep', null, 'endereco', null, 'complemento', null, 'indicado_por', null)),
    'historico', jsonb_build_array(
      jsonb_build_object('id', gen_random_uuid(), 'cliente_id', c1, 'de', null, 'para', 'proposta', 'data', '2026-11-01', 'motivo_perda', null, 'created_at', now()),
      jsonb_build_object('id', gen_random_uuid(), 'cliente_id', c1, 'de', 'proposta', 'para', 'contrato', 'data', '2026-11-30', 'motivo_perda', null, 'created_at', now())),
    'retornos', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'cliente_id', c1, 'titulo', 'Ligar', 'data', '2026-12-20', 'responsavel', 'henrique', 'feito', false, 'created_at', now())),
    'obras', jsonb_build_array(jsonb_build_object('id', crm_obra, 'nome', (select nome from public.obras where id = obra1), 'endereco', null, 'situacao', 'andamento', 'created_at', now())),
    'tarefas', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'titulo', 'Tarefa teste', 'obra_id', crm_obra, 'responsavel', 'ambos',
      'data', '2026-12-18', 'hora', '09:30', 'prioridade', 'alta', 'situacao', 'a_fazer', 'observacao', null, 'created_at', now()))
  );
  insert into net._http_response (id, status_code, content, created) values (-999001, 200, d::text, now() + interval '1 day');

  msg := privado.importar_dados_gestao_mpa();
  msg := privado.importar_dados_gestao_mpa(); -- de novo: troca tudo, nao duplica
  if (select count(*) from public.lancamentos) = 3 then passou := passou + 1; else falhas := falhas || 'Copia: 3 lancamentos (sem duplicar)'; end if;
  if (select obra_id from public.centros_custo where id = cen_o) = obra1 then passou := passou + 1; else falhas := falhas || 'Centro ligado a obra deste app'; end if;
  if (select medicao_id from public.lancamentos where id = l1) = med1 or med1 is null then passou := passou + 1; else falhas := falhas || 'Liga a medicao que existe'; end if;
  if (select medicao_id is null and custo_obra_id is null from public.lancamentos where id = l3) then passou := passou + 1; else falhas := falhas || 'Ligacao que nao existe fica vazia'; end if;
  if (select conta_id from public.lancamentos where id = l2) = banco then passou := passou + 1; else falhas := falhas || 'Conta da fixa vem da conta fixa'; end if;
  if (select count(*) from public.com_historico where cliente_id = c1) = 2 then passou := passou + 1; else falhas := falhas || 'Historico de verdade (sem o automatico)'; end if;
  if (select fechado_em from public.com_clientes where id = c1) = '2026-11-30' then passou := passou + 1; else falhas := falhas || 'Data de fechamento mantida'; end if;
  if (select obra_id from public.agenda where titulo = 'Tarefa teste') = obra1 then passou := passou + 1; else falhas := falhas || 'Tarefa ligada a obra pelo nome'; end if;
  if (select count(*) from public.empresa) = 1 then passou := passou + 1; else falhas := falhas || 'Assinatura copiada'; end if;

  -- Regras: socio ve e grava; cliente e sem login nao veem nada
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (socia, 'socia-fin@teste.invalid', '{}', 'authenticated', 'authenticated'),
         (cli, 'cli-fin@teste.invalid', '{}', 'authenticated', 'authenticated');
  update public.profiles set perfil = 'socio', situacao = 'ativo' where id = socia;
  update public.profiles set perfil = 'cliente', situacao = 'ativo' where id = cli;
  insert into public.membros (obra_id, profile_id) values (obra1, cli);

  perform set_config('request.jwt.claims', json_build_object('sub', socia, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.lancamentos;
  if n = 3 then passou := passou + 1; else falhas := falhas || 'Socio ve os lancamentos'; end if;
  insert into public.lancamentos (tipo, descricao, valor, vencimento, categoria_id) values ('despesa', 'Nova', 10, '2026-12-30', cat_d);
  passou := passou + 1;
  select count(*) into n from public.empresa;
  if n = 1 then passou := passou + 1; else falhas := falhas || 'Socio le a assinatura'; end if;
  begin
    perform privado.importar_dados_gestao_mpa();
    falhas := falhas || 'Socio pelo app NAO roda a copia';
  exception when others then passou := passou + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', cli, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  select (select count(*) from public.lancamentos) + (select count(*) from public.com_clientes) + (select count(*) from public.contatos)
       + (select count(*) from public.agenda) + (select count(*) from public.empresa) into n;
  if n = 0 then passou := passou + 1; else falhas := falhas || 'Cliente NAO ve financeiro nem comercial'; end if;
  begin
    insert into public.lancamentos (tipo, descricao, valor, vencimento) values ('despesa', 'Cliente', 10, '2026-12-30');
    falhas := falhas || 'Cliente NAO grava lancamento';
  exception when others then passou := passou + 1;
  end;

  perform set_config('role', 'postgres', true);
  if not has_table_privilege('anon', 'public.lancamentos', 'select') and not has_table_privilege('anon', 'public.com_clientes', 'select')
     and not has_function_privilege('authenticated', 'privado.importar_dados_gestao_mpa()', 'execute')
     and not has_function_privilege('anon', 'privado.pedir_dados_gestao_mpa()', 'execute') then passou := passou + 1;
  else falhas := falhas || 'Sem login NAO ve nada e ninguem do app roda a copia'; end if;

  raise exception 'RESULTADO % falha(s), % ok. % | %', coalesce(array_length(falhas, 1), 0), passou,
    case when array_length(falhas, 1) > 0 then 'FALHOU: ' || array_to_string(falhas, ' | ') else '' end, msg;
end
$teste$;
