-- (30/11/2026) Perfil novo: ARQUITETA do projeto. Acompanha as obras liberadas a ela:
-- cronograma (so ver), diarios APROVADOS e fotos deles. Nada de dinheiro.
--
-- Como fica garantido no banco (nao so na tela):
--   * as regras de medicoes, orcamentos, valores, cotacoes e contatos do contratante liberam
--     o "cliente" pelo nome; a arquiteta nao esta nelas, entao nao le nada disso;
--   * custos, tarefas e contas a receber sao so do socio;
--   * diario: igual ao cliente, so o aprovado (e, por tabela, a equipe, os lancamentos e as fotos);
--   * contratados: igual ao cliente, so o nome de quem aparece num diario aprovado da obra dela;
--   * escrever: nenhuma regra de gravacao inclui a arquiteta.
-- Sem letra com acento nos comandos (acentos vao como U&'\00E9').
--
-- DESFAZER (antes, mude para cliente ou apague quem estiver como arquiteta):
--   alter table public.profiles drop constraint profiles_perfil_check,
--     add constraint profiles_perfil_check check (perfil in ('socio', 'auxiliar', 'cliente'));
--   e recriar minhas_obras, proteger_membros, diarios_ver e contratados_ver sem 'arquiteta'.

begin;

alter table public.profiles drop constraint profiles_perfil_check;
alter table public.profiles add constraint profiles_perfil_check check (perfil in ('socio', 'auxiliar', 'cliente', 'arquiteta'));

-- Obras liberadas: a arquiteta entra junto com auxiliar e cliente (pela lista de membros).
create or replace function public.minhas_obras()
 returns setof uuid
 language sql
 stable security definer
 set search_path to ''
as $function$
  select o.id from public.obras o where (select public.sou_socio())
  union
  select m.obra_id from public.membros m
    join public.obras o on o.id = m.obra_id
  where m.profile_id = (select auth.uid())
    and (select public.meu_perfil()) in ('auxiliar', 'cliente', 'arquiteta')
    and o.situacao <> U&'Em prepara\00E7\00E3o'
$function$;

-- Liberar obra: tambem para a arquiteta.
create or replace function public.proteger_membros()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  eu uuid := (select auth.uid());
  linha public.membros := coalesce(new, old);
begin
  if eu is not null and linha.profile_id = eu then
    raise exception '%', U&'Ningu\00E9m muda as pr\00F3prias obras.';
  end if;
  if tg_op <> 'DELETE' and not exists (select 1 from public.profiles p
       where p.id = new.profile_id and p.perfil in ('auxiliar', 'cliente', 'arquiteta')) then
    raise exception '%', U&'Obra se libera s\00F3 para auxiliar, cliente ou arquiteta. S\00F3cio j\00E1 v\00EA todas.';
  end if;
  return coalesce(new, old);
end;
$function$;

-- Diario: quem so acompanha (cliente e arquiteta) ve so o aprovado.
drop policy diarios_ver on public.diarios;
create policy diarios_ver on public.diarios for select to authenticated
  using (obra_id in (select public.minhas_obras())
    and ((select public.meu_perfil()) not in ('cliente', 'arquiteta') or status = 'Aprovado'));

-- Contratados: a arquiteta ve, como o cliente, so o nome de quem esta num diario aprovado.
drop policy contratados_ver on public.contratados;
create policy contratados_ver on public.contratados for select to authenticated
  using ((select public.meu_perfil()) in ('socio', 'auxiliar')
    or ((select public.meu_perfil()) in ('cliente', 'arquiteta') and exists (
      select 1 from public.diarios_equipe e join public.diarios d on d.id = e.diario_id
       where e.contratado_id = contratados.id::text and d.status = 'Aprovado' and d.obra_id in (select public.minhas_obras()))));

commit;
