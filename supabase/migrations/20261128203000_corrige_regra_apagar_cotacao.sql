-- (28/11/2026, noite) Faltou uma regra no conserto dos acentos (20261128200000): a de apagar
-- cotacao ainda comparava com "Em cotacao" escrito errado, e o socio nao conseguia apagar.
-- DESFAZER: nao se desfaz (o estado anterior estava errado).
drop policy cotacoes_apagar on public.cotacoes;
create policy cotacoes_apagar on public.cotacoes for delete to authenticated
  using ((select public.sou_socio()) and status = U&'Em cota\00E7\00E3o');
