-- (28/11/2026, noite) "Etapa concluida" no diario: ao lancar um servico no diario, quem lanca
-- pode marcar que a etapa terminou naquele dia. O dia do diario vira o termino real da etapa
-- (vale quando o diario e enviado; para o cliente, quando aprovado), e o cronograma compara com
-- o termino planejado: no prazo, atrasado ou antecipado.
-- Fica no lancamento do diario (e nao no servico) para seguir as mesmas regras do diario:
-- o auxiliar marca no diario dele, e diario aprovado trava.
-- Este arquivo nao tem letra com acento nos comandos (acentos vao como U&'\00E9').
--
-- DESFAZER:
--   alter table public.diarios_execucoes drop column if exists concluiu;
--   e recriar salvar_diario como em 20261110235500_salvar_diario_sem_atropelar.sql

begin;

alter table public.diarios_execucoes add column concluiu boolean not null default false;

create or replace function public.salvar_diario(p_obra_id uuid, p_id uuid, p_status_lido text, p_data date, p_clima_manha text, p_clima_tarde text, p_ocorrencias text, p_qtd_pessoas integer, p_equipe jsonb, p_execucoes jsonb)
 returns public.diarios
 language plpgsql
 set search_path to ''
as $function$
declare
  d public.diarios;
begin
  if p_id is null then
    insert into public.diarios (obra_id, data, clima_manha, clima_tarde, ocorrencias, qtd_pessoas)
    values (p_obra_id, p_data, p_clima_manha, p_clima_tarde, nullif(btrim(p_ocorrencias), ''), p_qtd_pessoas)
    on conflict (obra_id, data) do nothing
    returning * into d;
    if not found then
      raise exception '%', U&'Algu\00E9m acabou de criar o di\00E1rio deste dia. Recarregue a tela.';
    end if;
  else
    update public.diarios
       set clima_manha = p_clima_manha, clima_tarde = p_clima_tarde,
           ocorrencias = nullif(btrim(p_ocorrencias), ''), qtd_pessoas = p_qtd_pessoas
     where id = p_id and obra_id = p_obra_id and status = p_status_lido
    returning * into d;
    if not found then
      raise exception '%', U&'O di\00E1rio mudou enquanto voc\00EA olhava. Recarregue a tela.';
    end if;
  end if;

  delete from public.diarios_equipe where diario_id = d.id;
  insert into public.diarios_equipe (obra_id, diario_id, contratado_id, atividade, ordem)
  select d.obra_id, d.id, e.item ->> 'contratado_id', nullif(btrim(e.item ->> 'atividade'), ''), (e.n - 1)::integer
    from jsonb_array_elements(coalesce(p_equipe, '[]'::jsonb)) with ordinality as e(item, n);

  delete from public.diarios_execucoes where diario_id = d.id;
  insert into public.diarios_execucoes (obra_id, diario_id, servico_id, quantidade, qtd_pessoas, descricao, concluiu)
  select d.obra_id, d.id, x ->> 'servico_id', (x ->> 'quantidade')::numeric, (x ->> 'qtd_pessoas')::integer,
         nullif(btrim(x ->> 'descricao'), ''), coalesce((x ->> 'concluiu')::boolean, false)
    from jsonb_array_elements(coalesce(p_execucoes, '[]'::jsonb)) as x;

  return d;
end;
$function$;

commit;
