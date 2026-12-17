-- Gestao MPA (17/12/2026): AVISOS NO CELULAR, iguais aos do Gestao MPA antigo (pedido da Manuela:
-- "crie os avisos do mesmo jeito"). So os socios recebem:
--   resumo da manha (7h), 1 hora antes da tarefa com hora, vespera as 18h da tarefa sem hora,
--   o que atrasou (8h do dia seguinte), retornos a clientes e contas a pagar/receber
--   (vence amanha, as 18h; venceu, as 8h). Regras em src/fin/lib/avisos.js.
-- * public.inscricoes_push: os celulares que recebem aviso. Cada conta ve e mexe so nos seus;
--   so socio inscreve.
-- * privado.chaves_push e privado.avisos_enviados: so o "carteiro" (supabase/functions/avisos) usa.
--   O schema privado nao aparece na API do app.
-- * O relogio (pg_cron) chama o carteiro a cada 5 minutos com uma senha do Vault
--   ('obras_avisos_segredo'), sorteada aqui dentro do banco: ela nao fica no Git nem na tela.
--
-- DESFAZER:
--   select cron.unschedule('obras-avisos');
--   drop function if exists public.chave_publica_push();
--   drop table if exists public.inscricoes_push, privado.chaves_push, privado.avisos_enviados;
--   delete from vault.secrets where name = 'obras_avisos_segredo';
begin;

-- ---------- Celulares inscritos ----------
create table public.inscricoes_push (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index inscricoes_push_user_idx on public.inscricoes_push (user_id);

alter table public.inscricoes_push enable row level security;
revoke all on public.inscricoes_push from public, anon;
grant select, insert, update, delete on public.inscricoes_push to authenticated;
create policy inscricoes_push_ver on public.inscricoes_push for select to authenticated
  using ((select auth.uid()) = user_id);
create policy inscricoes_push_gravar on public.inscricoes_push for insert to authenticated
  with check ((select auth.uid()) = user_id and (select public.sou_socio()));
create policy inscricoes_push_mudar on public.inscricoes_push for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and (select public.sou_socio()));
create policy inscricoes_push_apagar on public.inscricoes_push for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------- So do carteiro ----------
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

-- Chaves do web push (VAPID). O carteiro gera na primeira vez que roda.
create table privado.chaves_push (
  id      smallint primary key default 1 check (id = 1),
  publica text not null,
  privada text not null
);

-- Cada aviso mandado deixa a sua chave aqui: e o que impede de chegar duas vezes.
create table privado.avisos_enviados (
  chave      text primary key,
  created_at timestamptz not null default now()
);

-- O app precisa da chave PUBLICA para inscrever o celular. So ela sai daqui, e so para socio.
create or replace function public.chave_publica_push()
returns text language sql stable security definer set search_path = '' as $$
  select publica from privado.chaves_push where id = 1 and (select public.sou_socio());
$$;
revoke all on function public.chave_publica_push() from public, anon;
grant execute on function public.chave_publica_push() to authenticated;

-- ---------- Senha do carteiro (sorteada aqui, guardada no Vault) ----------
do $senha$
begin
  if not exists (select 1 from vault.secrets where name = 'obras_avisos_segredo') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'obras_avisos_segredo',
      'Senha que o relogio (pg_cron) manda para a funcao avisos');
  end if;
end
$senha$;

-- ---------- Relogio: chama o carteiro a cada 5 minutos ----------
create extension if not exists pg_cron;
select cron.schedule(
  'obras-avisos',
  '*/5 * * * *',
  $cron$
  select net.http_post(
    url := 'https://pbhlrdvjeaqrctmkmouu.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'obras_avisos_segredo')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $cron$
);

commit;
