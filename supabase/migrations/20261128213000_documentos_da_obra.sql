-- (28/11/2026, noite) Documentos da obra com arquivo de verdade. Ate aqui a ficha so guardava
-- o NOME do documento; o arquivo nao ia para lugar nenhum.
-- Pasta privada "documentos" no Storage, caminho obra/arquivo, ate 25 MB por arquivo.
-- Envia e apaga: socio. Abre: socio, e o auxiliar das obras liberadas a ele (plantas na obra).
-- O cliente nao ve (a ficha da obra e so dos socios).
-- Sem letra com acento nos comandos.
--
-- DESFAZER:
--   drop policy if exists documentos_ver on storage.objects;
--   drop policy if exists documentos_enviar on storage.objects;
--   drop policy if exists documentos_apagar on storage.objects;
--   delete from storage.objects where bucket_id = 'documentos'; delete from storage.buckets where id = 'documentos';

begin;

insert into storage.buckets (id, name, public, file_size_limit)
values ('documentos', 'documentos', false, 26214400)
on conflict (id) do nothing;

create policy documentos_ver on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and ((select public.sou_socio())
    or ((select public.meu_perfil()) = 'auxiliar' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o))));
create policy documentos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (select public.sou_socio()));
create policy documentos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'documentos' and (select public.sou_socio()));

commit;
