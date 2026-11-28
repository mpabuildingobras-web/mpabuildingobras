-- Contratados, tarefas, compras (cotações), custos da obra e o arquivo das fotos no banco (28/11/2026).
-- Até aqui estas partes viviam só nos dados de exemplo (dadosMock.js): nada ficava salvo.
--
-- Quem vê o quê (docs/permissoes/QUEM-PODE-O-QUE.md):
--   contratados ......... sócio tudo; auxiliar só vê (precisa da lista no diário); cliente vê só
--                          quem aparece num diário APROVADO da obra dele (o app mostra só o nome)
--   tarefas ............. só sócio
--   custos .............. só sócio (o gasto real da obra; pode dizer de qual contratado é)
--   cotacoes, propostas . sócio tudo; cliente só vê as da obra dele depois de enviadas
--                          (status diferente de "Em cotação"); apagar só "Em cotação"
--   comentários ......... sócio e cliente comentam (cliente só em "Aguardando cliente" ou
--                          "Escolhido"); editar ou apagar, só sócio
--   arquivo das fotos ... pasta "fotos" PRIVADA no Storage: quem pode ver a linha da foto (tabela
--                          fotos, que já tem as regras) pode abrir a imagem; envia quem pode lançar
--                          diário naquela obra; o caminho começa pelo id da obra.
--
-- contratados.id é uuid; diarios_equipe.contratado_id e servicos.responsavel_id continuam texto
-- (guardam o id do contratado), como já estava.
--
-- DESFAZER (volta os ids da equipe para f1..f8 e apaga o que foi cadastrado nestas tabelas e as fotos enviadas):
--   update public.diarios_equipe set contratado_id = right(contratado_id, 2) where contratado_id like '00000000-0000-4000-8000-0000000000f_';
--   update public.servicos set responsavel_id = right(responsavel_id, 2) where responsavel_id like '00000000-0000-4000-8000-0000000000f_';
--   drop table if exists public.custos, public.cotacoes_comentarios, public.cotacoes_propostas, public.cotacoes,
--     public.tarefas, public.contratados cascade;
--   drop policy if exists fotos_arquivo_ver on storage.objects;
--   drop policy if exists fotos_arquivo_enviar on storage.objects;
--   drop policy if exists fotos_arquivo_apagar on storage.objects;
--   delete from storage.objects where bucket_id = 'fotos'; delete from storage.buckets where id = 'fotos';

begin;

-- ---------- contratados (a equipe é da empresa, não de uma obra) ----------
create table public.contratados (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),
  funcao text,
  tipo text not null default 'Prestador' check (tipo in ('Prestador', 'Funcionário')),
  empresa text,
  ativo boolean not null default true,
  demonstracao boolean not null default false,
  created_at timestamptz not null default now()
);

-- A equipe da obra de demonstração (os diários dela já citam f1..f8): entra marcada como
-- demonstração, para não aparecer na lista de contratados nem ser escolhida nas obras de verdade.
insert into public.contratados (id, nome, funcao, tipo, empresa, demonstracao) values
  ('00000000-0000-4000-8000-0000000000f1', 'José', 'Servente', 'Funcionário', null, true),
  ('00000000-0000-4000-8000-0000000000f2', 'Carlos', 'Encanador', 'Prestador', 'Hidro Exemplo', true),
  ('00000000-0000-4000-8000-0000000000f3', 'Paulo', 'Eletricista', 'Prestador', 'Elétrica Exemplo', true),
  ('00000000-0000-4000-8000-0000000000f4', 'Marcos', 'Pedreiro', 'Funcionário', null, true),
  ('00000000-0000-4000-8000-0000000000f5', 'Antônio', 'Azulejista', 'Prestador', null, true),
  ('00000000-0000-4000-8000-0000000000f6', 'Rafael', 'Gesseiro', 'Prestador', 'Gesso Exemplo', true),
  ('00000000-0000-4000-8000-0000000000f7', 'Luiz', 'Pintor', 'Prestador', null, true),
  ('00000000-0000-4000-8000-0000000000f8', 'Edson', 'Servente', 'Funcionário', null, true);
update public.diarios_equipe set contratado_id = '00000000-0000-4000-8000-0000000000' || contratado_id
 where contratado_id in ('f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8');
update public.servicos set responsavel_id = '00000000-0000-4000-8000-0000000000' || responsavel_id
 where responsavel_id in ('f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8');

-- ---------- tarefas ----------
create table public.tarefas (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  titulo text not null check (btrim(titulo) <> ''),
  responsavel text,
  prazo date not null,
  prioridade text not null default 'Média' check (prioridade in ('Alta', 'Média', 'Baixa')),
  status text not null default 'Pendente' check (status in ('Pendente', 'Em andamento', 'Concluída')),
  created_at timestamptz not null default now()
);
create index tarefas_obra_idx on public.tarefas (obra_id);

-- ---------- custos da obra (o que a empresa gasta: diária, material, frete...) ----------
create table public.custos (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  data date not null,
  descricao text not null check (btrim(descricao) <> ''),
  categoria text not null check (categoria in ('Mão de obra', 'Material', 'Equipamento', 'Terceirizado', 'Outros')),
  valor numeric(14,2) not null check (valor > 0),
  pago boolean not null default false,
  contratado_id uuid references public.contratados(id) on delete set null,
  created_at timestamptz not null default now()
);
create index custos_obra_idx on public.custos (obra_id);
create index custos_contratado_idx on public.custos (contratado_id);

-- ---------- compras: cotações, propostas e comentários ----------
create table public.cotacoes (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  titulo text not null check (btrim(titulo) <> ''),
  status text not null default 'Em cotação' check (status in ('Em cotação', 'Aguardando cliente', 'Escolhido', 'Comprado')),
  escolhida text,
  created_at timestamptz not null default now(),
  constraint cotacoes_id_obra unique (id, obra_id)
);
create index cotacoes_obra_idx on public.cotacoes (obra_id);

create table public.cotacoes_propostas (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  cotacao_id uuid not null,
  fornecedor text not null check (btrim(fornecedor) <> ''),
  valor numeric(14,2) not null check (valor >= 0),
  prazo text,
  condicoes text,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  constraint cotacoes_propostas_cotacao foreign key (cotacao_id, obra_id) references public.cotacoes(id, obra_id) on delete cascade
);
create index cotacoes_propostas_cotacao_idx on public.cotacoes_propostas (cotacao_id);

create table public.cotacoes_comentarios (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null,
  cotacao_id uuid not null,
  autor text not null,
  profile_id uuid default auth.uid() references public.profiles(id) on delete set null,
  texto text not null check (btrim(texto) <> ''),
  created_at timestamptz not null default now(),
  constraint cotacoes_comentarios_cotacao foreign key (cotacao_id, obra_id) references public.cotacoes(id, obra_id) on delete cascade
);
create index cotacoes_comentarios_cotacao_idx on public.cotacoes_comentarios (cotacao_id);

-- ---------- quem vê o quê ----------
alter table public.contratados enable row level security;
alter table public.tarefas enable row level security;
alter table public.custos enable row level security;
alter table public.cotacoes enable row level security;
alter table public.cotacoes_propostas enable row level security;
alter table public.cotacoes_comentarios enable row level security;

revoke all on public.contratados, public.tarefas, public.custos, public.cotacoes, public.cotacoes_propostas, public.cotacoes_comentarios from anon;
grant select, insert, update, delete on public.contratados to authenticated;
grant select, insert, update, delete on public.tarefas to authenticated;
grant select, insert, update, delete on public.custos to authenticated;
grant select, insert, update, delete on public.cotacoes to authenticated;
grant select, insert, update, delete on public.cotacoes_propostas to authenticated;
grant select, insert, update, delete on public.cotacoes_comentarios to authenticated;

create policy contratados_ver on public.contratados for select to authenticated
  using ((select public.meu_perfil()) in ('socio', 'auxiliar')
    or ((select public.meu_perfil()) = 'cliente' and exists (
      select 1 from public.diarios_equipe e join public.diarios d on d.id = e.diario_id
       where e.contratado_id = contratados.id::text and d.status = 'Aprovado' and d.obra_id in (select public.minhas_obras()))));
create policy contratados_gravar on public.contratados for insert to authenticated with check ((select public.sou_socio()));
create policy contratados_mudar on public.contratados for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy contratados_apagar on public.contratados for delete to authenticated using ((select public.sou_socio()));

create policy tarefas_ver on public.tarefas for select to authenticated using ((select public.sou_socio()));
create policy tarefas_gravar on public.tarefas for insert to authenticated with check ((select public.sou_socio()));
create policy tarefas_mudar on public.tarefas for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy tarefas_apagar on public.tarefas for delete to authenticated using ((select public.sou_socio()));

create policy custos_ver on public.custos for select to authenticated using ((select public.sou_socio()));
create policy custos_gravar on public.custos for insert to authenticated with check ((select public.sou_socio()));
create policy custos_mudar on public.custos for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy custos_apagar on public.custos for delete to authenticated using ((select public.sou_socio()));

create policy cotacoes_ver on public.cotacoes for select to authenticated
  using ((select public.sou_socio())
    or ((select public.meu_perfil()) = 'cliente' and status <> 'Em cotação' and obra_id in (select public.minhas_obras())));
create policy cotacoes_gravar on public.cotacoes for insert to authenticated with check ((select public.sou_socio()));
create policy cotacoes_mudar on public.cotacoes for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy cotacoes_apagar on public.cotacoes for delete to authenticated using ((select public.sou_socio()) and status = 'Em cotação');

-- Propostas e comentários seguem a cotação: quem vê a cotação vê os dois.
create policy propostas_ver on public.cotacoes_propostas for select to authenticated
  using (exists (select 1 from public.cotacoes q where q.id = cotacao_id));
create policy propostas_gravar on public.cotacoes_propostas for insert to authenticated with check ((select public.sou_socio()));
create policy propostas_mudar on public.cotacoes_propostas for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy propostas_apagar on public.cotacoes_propostas for delete to authenticated using ((select public.sou_socio()));

create policy comentarios_ver on public.cotacoes_comentarios for select to authenticated
  using (exists (select 1 from public.cotacoes q where q.id = cotacao_id));
create policy comentarios_gravar on public.cotacoes_comentarios for insert to authenticated
  with check (profile_id = (select auth.uid()) and (
    (select public.sou_socio())
    or ((select public.meu_perfil()) = 'cliente' and obra_id in (select public.minhas_obras())
        and exists (select 1 from public.cotacoes q where q.id = cotacao_id and q.status in ('Aguardando cliente', 'Escolhido')))));
create policy comentarios_mudar on public.cotacoes_comentarios for update to authenticated using ((select public.sou_socio())) with check ((select public.sou_socio()));
create policy comentarios_apagar on public.cotacoes_comentarios for delete to authenticated using ((select public.sou_socio()));

-- Uma cotação de exemplo na obra de demonstração, para quem testa o app ver o quadro de concorrência.
with o as (select id from public.obras where demonstracao order by created_at limit 1),
     q as (insert into public.cotacoes (obra_id, titulo, status)
           select id, 'Porcelanato piso, 70 m² (exemplo)', 'Aguardando cliente' from o returning id, obra_id)
insert into public.cotacoes_propostas (cotacao_id, obra_id, fornecedor, valor, prazo, condicoes, ordem)
select q.id, q.obra_id, v.fornecedor, v.valor, v.prazo, v.condicoes, v.ordem from q,
  (values ('Fornecedor A', 6300.00, '15 dias', '30/60 dias', 0),
          ('Fornecedor B', 5880.00, '20 dias', 'À vista', 1),
          ('Fornecedor C', 6950.00, '7 dias', '3x sem juros', 2)) as v(fornecedor, valor, prazo, condicoes, ordem);

-- ---------- arquivo das fotos (Storage) ----------
-- Pasta privada; até 8 MB por arquivo (o app encolhe a foto antes de enviar, para uns 300 KB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 8388608, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Abre a imagem quem pode ver a linha da foto (as regras de public.fotos valem aqui dentro),
-- o sócio e quem enviou o arquivo (para conseguir apagá-lo depois de apagar a linha).
create policy fotos_arquivo_ver on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and ((select public.sou_socio()) or owner_id = (select auth.uid())::text
    or exists (select 1 from public.fotos f where f.url = storage.objects.name)));
-- Envia quem lança diário (sócio ou auxiliar), só na pasta de uma obra liberada a ele.
create policy fotos_arquivo_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos'
    and (select public.meu_perfil()) in ('socio', 'auxiliar')
    and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o));
-- Apaga o sócio, ou quem enviou (o app só oferece antes de aprovar o diário).
create policy fotos_arquivo_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and ((select public.sou_socio()) or owner_id = (select auth.uid())::text));

commit;
