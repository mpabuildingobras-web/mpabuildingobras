-- (28/11/2026, noite) Duas coisas:
--
-- 1) CONSERTO DOS ACENTOS. A migration 20261128150000 foi colada pelo PowerShell sem dizer que o
--    arquivo era UTF-8, e as palavras com acento chegaram trocadas no banco (cada letra com
--    acento virou duas letras estranhas). Resultado: salvar contratado Funcionario, tarefa de
--    prioridade Media, custo de Mao de obra e cotacao nova dava "valor fora da lista permitida".
--    Aqui as regras e os dados de exemplo voltam ao certo. Este arquivo usa so letras sem acento
--    nos comandos (os acentos vao como U&'\00E1'), para nao quebrar de novo ao colar.
--
-- 2) DATAS DO CRONOGRAMA. Cada servico ganha "inicio planejado" e "termino planejado", que a
--    socia preenche (ou puxa do calculo automatico e ajusta). O "concluido em" ja existia.
--    Termino real x termino planejado diz se terminou no prazo, atrasado ou antecipado.
--
-- DESFAZER:
--   alter table public.servicos drop constraint if exists servicos_datas_planejadas,
--     drop column if exists inicio_planejado, drop column if exists termino_planejado;
--   (os acentos nao se desfazem: o estado anterior estava errado)

begin;

-- ---------- 1) acentos ----------
alter table public.contratados drop constraint contratados_tipo_check;
update public.contratados set tipo = U&'Funcion\00E1rio' where tipo <> 'Prestador';
alter table public.contratados add constraint contratados_tipo_check check (tipo in ('Prestador', U&'Funcion\00E1rio'));

alter table public.tarefas drop constraint tarefas_prioridade_check, drop constraint tarefas_status_check;
update public.tarefas set prioridade = U&'M\00E9dia' where prioridade not in ('Alta', 'Baixa');
update public.tarefas set status = U&'Conclu\00EDda' where status not in ('Pendente', 'Em andamento');
alter table public.tarefas alter column prioridade set default U&'M\00E9dia';
alter table public.tarefas add constraint tarefas_prioridade_check check (prioridade in ('Alta', U&'M\00E9dia', 'Baixa')),
  add constraint tarefas_status_check check (status in ('Pendente', 'Em andamento', U&'Conclu\00EDda'));

alter table public.custos drop constraint custos_categoria_check;
update public.custos set categoria = U&'M\00E3o de obra' where categoria not in ('Material', 'Equipamento', 'Terceirizado', 'Outros');
alter table public.custos add constraint custos_categoria_check
  check (categoria in (U&'M\00E3o de obra', 'Material', 'Equipamento', 'Terceirizado', 'Outros'));

alter table public.cotacoes drop constraint cotacoes_status_check;
update public.cotacoes set status = U&'Em cota\00E7\00E3o' where status not in ('Aguardando cliente', 'Escolhido', 'Comprado');
alter table public.cotacoes alter column status set default U&'Em cota\00E7\00E3o';
alter table public.cotacoes add constraint cotacoes_status_check
  check (status in (U&'Em cota\00E7\00E3o', 'Aguardando cliente', 'Escolhido', 'Comprado'));

-- Dados de exemplo da obra de demonstracao.
update public.contratados set nome = U&'Jos\00E9' where id = '00000000-0000-4000-8000-0000000000f1';
update public.contratados set nome = U&'Ant\00F4nio' where id = '00000000-0000-4000-8000-0000000000f5';
update public.contratados set empresa = U&'El\00E9trica Exemplo' where id = '00000000-0000-4000-8000-0000000000f3';
update public.cotacoes set titulo = U&'Porcelanato piso, 70 m\00B2 (exemplo)' where titulo like 'Porcelanato piso, 70 m%(exemplo)';
update public.cotacoes_propostas set condicoes = U&'\00C0 vista' where condicoes like '%vista' and condicoes <> U&'\00C0 vista';

-- As duas regras de leitura/escrita que citam "Em cotacao".
drop policy cotacoes_ver on public.cotacoes;
create policy cotacoes_ver on public.cotacoes for select to authenticated
  using ((select public.sou_socio())
    or ((select public.meu_perfil()) = 'cliente' and status <> U&'Em cota\00E7\00E3o' and obra_id in (select public.minhas_obras())));
-- (a de comentario nao cita texto com acento; recriada igual, so por garantia de que esta limpa)
drop policy comentarios_gravar on public.cotacoes_comentarios;
create policy comentarios_gravar on public.cotacoes_comentarios for insert to authenticated
  with check (profile_id = (select auth.uid()) and (
    (select public.sou_socio())
    or ((select public.meu_perfil()) = 'cliente' and obra_id in (select public.minhas_obras())
        and exists (select 1 from public.cotacoes q where q.id = cotacao_id and q.status in ('Aguardando cliente', 'Escolhido')))));

-- ---------- 2) datas planejadas do cronograma ----------
alter table public.servicos add column inicio_planejado date, add column termino_planejado date;
alter table public.servicos add constraint servicos_datas_planejadas
  check (inicio_planejado is null or termino_planejado is null or termino_planejado >= inicio_planejado);

commit;
