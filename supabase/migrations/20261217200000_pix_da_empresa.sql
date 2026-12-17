-- Gestao MPA (17/12/2026): PIX DA MEDICAO, gratuito (pedido da Manuela). O app monta o "Pix copia
-- e cola" e o QR Code com a chave da MPA e o valor da medicao (Pix estatico do Banco Central):
-- nao passa por banco nem servico de pagamento, entao nao tem taxa. A socia confirma o pagamento
-- como sempre ("Marcar como paga"); o app nao fica sabendo sozinho que o dinheiro caiu.
-- * public.pix_empresa: uma linha so (id 1) com a chave, o tipo, o nome e a cidade de quem recebe.
--   Todo mundo logado LE (o cliente precisa da chave para pagar; a chave e feita para ser
--   divulgada). So socio MUDA. Ninguem cria nem apaga.
--
-- DESFAZER:
--   drop table if exists public.pix_empresa;
begin;

create table public.pix_empresa (
  id smallint primary key default 1 check (id = 1),
  tipo text check (tipo is null or tipo in ('cnpj', 'cpf', 'celular', 'email', 'aleatoria')),
  chave text check (chave is null or length(btrim(chave)) between 1 and 77),
  nome text not null default 'MPA BUILDING' check (length(btrim(nome)) between 1 and 60),
  cidade text not null default 'CAMPINAS' check (length(btrim(cidade)) between 1 and 40),
  updated_at timestamptz not null default now()
);
insert into public.pix_empresa (id) values (1);

alter table public.pix_empresa enable row level security;
revoke all on public.pix_empresa from public, anon, authenticated;
grant select, update on public.pix_empresa to authenticated;
create policy pix_empresa_ver on public.pix_empresa for select to authenticated using (true);
create policy pix_empresa_mudar on public.pix_empresa for update to authenticated
  using ((select public.sou_socio())) with check ((select public.sou_socio()));

commit;
