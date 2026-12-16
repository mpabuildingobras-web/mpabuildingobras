-- Gestao MPA, etapa 1 (16/12/2026): acesso da EQUIPE por modulo, decidido pela Manuela.
-- O perfil 'auxiliar' passa a se chamar "Equipe" na tela (o valor gravado continua 'auxiliar').
-- Cada pessoa da equipe recebe os modulos que o socio marcar (profiles.modulos) e so nas obras
-- liberadas para ela (membros). Socio continua vendo tudo; cliente e arquiteta nao mudam.
--
-- Modulos desta etapa:
--   diario      Diario de hoje e Meus diarios (como o auxiliar ja fazia)
--   cronograma  ver o cronograma (sem valores)
--   medicoes    ver, gerar, fechar e marcar paga (apagar continua so socio)
--   custos      Custos da obra: ver, lancar, editar e apagar
--   compras     quadro de concorrencia: ver, montar, enviar ao cliente
-- Financeiro, Comercial, Tarefas e o painel Obras entram nas proximas etapas (a lista do CHECK cresce).
--
-- DESFAZER:
--   rodar de novo as politicas antigas (20261128120000, 20261128150000, 20261128220000) e:
--   drop function if exists public.tenho_modulo(text);
--   alter table public.profiles drop column if exists modulos;
begin;

alter table public.profiles add column modulos text[] not null default '{}';
alter table public.profiles add constraint profiles_modulos_check
  check (modulos <@ array['diario','cronograma','medicoes','custos','compras']::text[]);
-- Quem ja era auxiliar continua fazendo o diario.
update public.profiles set modulos = array['diario'] where perfil = 'auxiliar' and modulos = '{}';

-- Ninguem muda os proprios modulos; so socio muda os de outra pessoa.
create or replace function public.proteger_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  eu uuid := (select auth.uid());
begin
  if new.id <> old.id or lower(new.email) <> lower(old.email) or new.created_at <> old.created_at then
    raise exception '%', U&'O login, o e-mail e a data de cria\00E7\00E3o de uma pessoa n\00E3o mudam por aqui.';
  end if;

  if eu is not null and (new.perfil is distinct from old.perfil
      or new.situacao is distinct from old.situacao
      or new.telas_bloqueadas is distinct from old.telas_bloqueadas
      or new.modulos is distinct from old.modulos) then
    if eu = old.id then
      raise exception '%', U&'Ningu\00E9m muda o pr\00F3prio perfil, a pr\00F3pria situa\00E7\00E3o, as pr\00F3prias telas nem os pr\00F3prios m\00F3dulos.';
    end if;
    if not (select public.sou_socio()) then
      raise exception '%', U&'S\00F3 um s\00F3cio muda o perfil, a situa\00E7\00E3o, as telas e os m\00F3dulos de outra pessoa.';
    end if;
  end if;

  if eu is not null and new.ultima_obra_id is distinct from old.ultima_obra_id
     and new.ultima_obra_id is not null
     and new.ultima_obra_id not in (select public.minhas_obras()) then
    raise exception '%', U&'Esta obra n\00E3o est\00E1 liberada para voc\00EA.';
  end if;

  if old.perfil = 'socio' and old.situacao = 'ativo'
     and (new.perfil is distinct from 'socio' or new.situacao <> 'ativo') then
    perform 1 from public.profiles p
     where p.perfil = 'socio' and p.situacao = 'ativo' order by p.id for update;
    if not exists (select 1 from public.profiles p
                   where p.id <> old.id and p.perfil = 'socio' and p.situacao = 'ativo') then
      raise exception '%', U&'O app precisa de pelo menos um s\00F3cio ativo.';
    end if;
  end if;

  return new;
end;
$$;

-- Socio: sempre. Equipe (auxiliar ativo): so com o modulo marcado. Os outros: nunca.
-- A obra continua sendo conferida em cada politica (obra_id in minhas_obras()).
create or replace function public.tenho_modulo(p_modulo text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select public.sou_socio()), false)
      or exists (select 1 from public.profiles p
                  where p.id = (select auth.uid()) and p.perfil = 'auxiliar'
                    and p.situacao = 'ativo' and p_modulo = any (p.modulos))
$$;
revoke execute on function public.tenho_modulo(text) from public, anon;
grant execute on function public.tenho_modulo(text) to authenticated;

-- ---------- Medicoes ----------
drop policy if exists medicoes_ver on public.medicoes;
create policy medicoes_ver on public.medicoes for select to authenticated using (
  (select public.sou_socio())
  or ((select public.meu_perfil()) = 'cliente' and status <> 'Rascunho' and obra_id in (select public.minhas_obras()))
  or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())));
drop policy if exists medicoes_gravar on public.medicoes;
create policy medicoes_gravar on public.medicoes for insert to authenticated with check (
  (select public.sou_socio()) or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())));
drop policy if exists medicoes_mudar on public.medicoes;
create policy medicoes_mudar on public.medicoes for update to authenticated
  using ((select public.sou_socio()) or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())))
  with check ((select public.sou_socio()) or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())));

drop policy if exists medicoes_itens_ver on public.medicoes_itens;
create policy medicoes_itens_ver on public.medicoes_itens for select to authenticated using (
  (select public.sou_socio())
  or ((select public.meu_perfil()) = 'cliente' and obra_id in (select public.minhas_obras())
      and exists (select 1 from public.medicoes m where m.id = medicoes_itens.medicao_id and m.status <> 'Rascunho'))
  or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())));
drop policy if exists medicoes_itens_gravar on public.medicoes_itens;
create policy medicoes_itens_gravar on public.medicoes_itens for insert to authenticated with check (
  (select public.sou_socio()) or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())));
drop policy if exists medicoes_itens_mudar on public.medicoes_itens;
create policy medicoes_itens_mudar on public.medicoes_itens for update to authenticated
  using ((select public.sou_socio()) or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())))
  with check ((select public.sou_socio()) or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())));
-- Os itens de um rascunho sao trocados inteiros ao salvar (o gatilho barra se a medicao ja fechou).
drop policy if exists medicoes_itens_apagar on public.medicoes_itens;
create policy medicoes_itens_apagar on public.medicoes_itens for delete to authenticated using (
  (select public.sou_socio()) or ((select public.tenho_modulo('medicoes')) and obra_id in (select public.minhas_obras())));

-- Valor ao cliente (sem o custo MO): a medicao e os custos precisam dele.
drop policy if exists orcamentos_ver on public.orcamentos;
create policy orcamentos_ver on public.orcamentos for select to authenticated using (
  (select public.sou_socio())
  or ((select public.meu_perfil()) = 'cliente' and obra_id in (select public.minhas_obras()))
  or (((select public.tenho_modulo('medicoes')) or (select public.tenho_modulo('custos'))) and obra_id in (select public.minhas_obras())));
drop policy if exists valores_ver on public.servicos_valores;
create policy valores_ver on public.servicos_valores for select to authenticated using (
  (select public.sou_socio())
  or ((select public.meu_perfil()) = 'cliente' and obra_id in (select public.minhas_obras()))
  or (((select public.tenho_modulo('medicoes')) or (select public.tenho_modulo('custos'))) and obra_id in (select public.minhas_obras())));

-- ---------- Custos da obra ----------
drop policy if exists custos_ver on public.custos;
create policy custos_ver on public.custos for select to authenticated using (
  (select public.sou_socio()) or ((select public.tenho_modulo('custos')) and obra_id in (select public.minhas_obras())));
drop policy if exists custos_gravar on public.custos;
create policy custos_gravar on public.custos for insert to authenticated with check (
  (select public.sou_socio()) or ((select public.tenho_modulo('custos')) and obra_id in (select public.minhas_obras())));
drop policy if exists custos_mudar on public.custos;
create policy custos_mudar on public.custos for update to authenticated
  using ((select public.sou_socio()) or ((select public.tenho_modulo('custos')) and obra_id in (select public.minhas_obras())))
  with check ((select public.sou_socio()) or ((select public.tenho_modulo('custos')) and obra_id in (select public.minhas_obras())));
drop policy if exists custos_apagar on public.custos;
create policy custos_apagar on public.custos for delete to authenticated using (
  (select public.sou_socio()) or ((select public.tenho_modulo('custos')) and obra_id in (select public.minhas_obras())));

-- ---------- Compras (quadro de concorrencia) ----------
drop policy if exists cotacoes_ver on public.cotacoes;
create policy cotacoes_ver on public.cotacoes for select to authenticated using (
  (select public.sou_socio())
  or ((select public.meu_perfil()) = 'cliente' and status <> U&'Em cota\00E7\00E3o' and obra_id in (select public.minhas_obras()))
  or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists cotacoes_gravar on public.cotacoes;
create policy cotacoes_gravar on public.cotacoes for insert to authenticated with check (
  (select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists cotacoes_mudar on public.cotacoes;
create policy cotacoes_mudar on public.cotacoes for update to authenticated
  using ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())))
  with check ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists cotacoes_apagar on public.cotacoes;
create policy cotacoes_apagar on public.cotacoes for delete to authenticated using (
  status = U&'Em cota\00E7\00E3o'
  and ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras()))));

drop policy if exists itens_gravar on public.cotacoes_itens;
create policy itens_gravar on public.cotacoes_itens for insert to authenticated with check (
  (select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists itens_mudar on public.cotacoes_itens;
create policy itens_mudar on public.cotacoes_itens for update to authenticated
  using ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())))
  with check ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists itens_apagar on public.cotacoes_itens;
create policy itens_apagar on public.cotacoes_itens for delete to authenticated using (
  (select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));

drop policy if exists precos_gravar on public.cotacoes_precos;
create policy precos_gravar on public.cotacoes_precos for insert to authenticated with check (
  (select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists precos_mudar on public.cotacoes_precos;
create policy precos_mudar on public.cotacoes_precos for update to authenticated
  using ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())))
  with check ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists precos_apagar on public.cotacoes_precos;
create policy precos_apagar on public.cotacoes_precos for delete to authenticated using (
  (select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));

drop policy if exists propostas_gravar on public.cotacoes_propostas;
create policy propostas_gravar on public.cotacoes_propostas for insert to authenticated with check (
  (select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists propostas_mudar on public.cotacoes_propostas;
create policy propostas_mudar on public.cotacoes_propostas for update to authenticated
  using ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())))
  with check ((select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));
drop policy if exists propostas_apagar on public.cotacoes_propostas;
create policy propostas_apagar on public.cotacoes_propostas for delete to authenticated using (
  (select public.sou_socio()) or ((select public.tenho_modulo('compras')) and obra_id in (select public.minhas_obras())));

-- PDF das propostas: pasta obra/cotacao/arquivo.
drop policy if exists propostas_arquivo_enviar on storage.objects;
create policy propostas_arquivo_enviar on storage.objects for insert to authenticated with check (
  bucket_id = 'propostas' and ((select public.sou_socio())
    or ((select public.tenho_modulo('compras')) and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o))));
drop policy if exists propostas_arquivo_apagar on storage.objects;
create policy propostas_arquivo_apagar on storage.objects for delete to authenticated using (
  bucket_id = 'propostas' and ((select public.sou_socio())
    or ((select public.tenho_modulo('compras')) and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o))));

commit;
