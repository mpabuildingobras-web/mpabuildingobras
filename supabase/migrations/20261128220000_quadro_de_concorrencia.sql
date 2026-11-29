-- (28/11/2026, noite) Compras virou o quadro de concorrencia da socia:
--   * a cotacao tem uma LISTA DE ITENS (material, unidade, quantidade);
--   * cada fornecedor (proposta) tem o PDF da proposta da loja anexado, o valor unitario de cada
--     item, frete, prazo de entrega, pagamento e observacao (digitados pela socia, olhando o PDF);
--   * o app monta o quadro item x fornecedor e gera o PDF do quadro para o cliente;
--   * o cliente escolhe UMA loja para a cotacao toda ("Escolho esta loja"), com comentario.
-- A escolha do cliente passa pela funcao escolher_fornecedor (ele nao altera a cotacao direto).
-- Pasta privada "propostas" no Storage para os PDFs: caminho obra/cotacao/arquivo.
-- Sem letra com acento nos comandos (acentos vao como U&'\00E7').
--
-- DESFAZER:
--   drop function if exists public.escolher_fornecedor(uuid, uuid, text);
--   drop table if exists public.cotacoes_precos, public.cotacoes_itens;
--   alter table public.cotacoes_propostas drop constraint if exists cotacoes_propostas_id_cotacao,
--     drop column if exists frete, drop column if exists observacao, drop column if exists arquivo;
--   alter table public.cotacoes drop column if exists escolhida_por, drop column if exists escolhida_em;
--   drop policy if exists propostas_arquivo_ver on storage.objects;
--   drop policy if exists propostas_arquivo_enviar on storage.objects;
--   drop policy if exists propostas_arquivo_apagar on storage.objects;
--   delete from storage.objects where bucket_id = 'propostas'; delete from storage.buckets where id = 'propostas';

begin;

-- ---------- itens da cotacao ----------
create table public.cotacoes_itens (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  cotacao_id uuid not null,
  descricao text not null check (btrim(descricao) <> ''),
  unidade text,
  quantidade numeric(14,3) not null check (quantidade > 0),
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  constraint cotacoes_itens_cotacao foreign key (cotacao_id, obra_id) references public.cotacoes(id, obra_id) on delete cascade,
  constraint cotacoes_itens_id_cotacao unique (id, cotacao_id)
);
create index cotacoes_itens_cotacao_idx on public.cotacoes_itens (cotacao_id);

-- ---------- fornecedor: PDF, frete, observacao ----------
alter table public.cotacoes_propostas
  add column frete numeric(14,2) not null default 0 check (frete >= 0),
  add column observacao text,
  add column arquivo text,
  add constraint cotacoes_propostas_id_cotacao unique (id, cotacao_id);

-- ---------- preco de cada item em cada fornecedor ----------
create table public.cotacoes_precos (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  cotacao_id uuid not null,
  proposta_id uuid not null,
  item_id uuid not null,
  valor_unitario numeric(14,2) not null check (valor_unitario >= 0),
  constraint cotacoes_precos_um_por_item unique (proposta_id, item_id),
  constraint cotacoes_precos_proposta foreign key (proposta_id, cotacao_id) references public.cotacoes_propostas(id, cotacao_id) on delete cascade,
  constraint cotacoes_precos_item foreign key (item_id, cotacao_id) references public.cotacoes_itens(id, cotacao_id) on delete cascade
);
create index cotacoes_precos_cotacao_idx on public.cotacoes_precos (cotacao_id);

-- ---------- quem e quando escolheu ----------
alter table public.cotacoes add column escolhida_por uuid references public.profiles(id) on delete set null,
  add column escolhida_em timestamptz;

-- ---------- quem ve o que ----------
alter table public.cotacoes_itens enable row level security;
alter table public.cotacoes_precos enable row level security;
revoke all on public.cotacoes_itens, public.cotacoes_precos from anon;
grant select, insert, update, delete on public.cotacoes_itens to authenticated;
grant select, insert, update, delete on public.cotacoes_precos to authenticated;

-- Seguem a cotacao: quem ve a cotacao ve itens e precos; so o socio grava.
create policy itens_ver on public.cotacoes_itens for select to authenticated
  using (exists (select 1 from public.cotacoes q where q.id = cotacao_id));
create policy itens_gravar on public.cotacoes_itens for insert to authenticated with check ((select public.sou_socio()));
create policy itens_mudar on public.cotacoes_itens for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy itens_apagar on public.cotacoes_itens for delete to authenticated using ((select public.sou_socio()));

create policy precos_ver on public.cotacoes_precos for select to authenticated
  using (exists (select 1 from public.cotacoes q where q.id = cotacao_id));
create policy precos_gravar on public.cotacoes_precos for insert to authenticated with check ((select public.sou_socio()));
create policy precos_mudar on public.cotacoes_precos for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy precos_apagar on public.cotacoes_precos for delete to authenticated using ((select public.sou_socio()));

-- ---------- a escolha do cliente ----------
-- Cliente (da obra) ou socio escolhe UMA loja enquanto a cotacao esta "Aguardando cliente" ou
-- "Escolhido" (da para trocar ate virar "Comprado"). Grava a loja, quem e quando, e deixa
-- o registro num comentario.
create or replace function public.escolher_fornecedor(p_cotacao uuid, p_proposta uuid, p_comentario text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_perfil text := (select public.meu_perfil());
  v_obra uuid;
  v_status text;
  v_fornecedor text;
  v_nome text;
begin
  if v_perfil not in ('cliente', 'socio') then
    raise exception '%', U&'Sem permiss\00E3o para escolher o fornecedor.';
  end if;
  select q.obra_id, q.status into v_obra, v_status
    from public.cotacoes q
   where q.id = p_cotacao and q.obra_id in (select public.minhas_obras());
  if not found then
    raise exception '%', U&'Cota\00E7\00E3o n\00E3o encontrada.';
  end if;
  if v_status not in ('Aguardando cliente', 'Escolhido') then
    raise exception '%', U&'Esta cota\00E7\00E3o n\00E3o est\00E1 aberta para escolha.';
  end if;
  select p.fornecedor into v_fornecedor from public.cotacoes_propostas p where p.id = p_proposta and p.cotacao_id = p_cotacao;
  if not found then
    raise exception '%', U&'Fornecedor n\00E3o encontrado nesta cota\00E7\00E3o.';
  end if;
  select coalesce(nullif(btrim(pr.nome), ''), 'Sem nome') into v_nome from public.profiles pr where pr.id = (select auth.uid());

  update public.cotacoes
     set status = 'Escolhido', escolhida = v_fornecedor, escolhida_por = (select auth.uid()), escolhida_em = now()
   where id = p_cotacao;

  insert into public.cotacoes_comentarios (obra_id, cotacao_id, autor, profile_id, texto)
  values (v_obra, p_cotacao, coalesce(v_nome, 'Sem nome'), (select auth.uid()),
          'Escolhi: ' || v_fornecedor || coalesce('. ' || nullif(btrim(p_comentario), ''), ''));
end;
$function$;
revoke execute on function public.escolher_fornecedor(uuid, uuid, text) from public, anon;
grant execute on function public.escolher_fornecedor(uuid, uuid, text) to authenticated;

-- ---------- PDFs das propostas (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('propostas', 'propostas', false, 26214400, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Abre o socio, e quem pode ver a proposta (as regras de cotacoes_propostas valem aqui dentro:
-- o cliente so depois de a cotacao ir para ele).
create policy propostas_arquivo_ver on storage.objects for select to authenticated
  using (bucket_id = 'propostas' and ((select public.sou_socio())
    or exists (select 1 from public.cotacoes_propostas p where p.arquivo = storage.objects.name)));
create policy propostas_arquivo_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'propostas' and (select public.sou_socio()));
create policy propostas_arquivo_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'propostas' and (select public.sou_socio()));

commit;
