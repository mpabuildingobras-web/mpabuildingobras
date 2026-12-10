-- Medição que leva um serviço a 100% conclui o serviço no Cronograma (pedido dela em 10/12/2026).
--
-- Ao FECHAR uma medição, cada serviço dela que somar 100% medido (todas as medições fechadas ou pagas)
-- ganha "Terminou em" = data da medição, se ainda não tinha uma data marcada à mão.
-- Ao EXCLUIR a medição, desfaz só as conclusões que ela mesma fez (concluido_por_medicao).
begin;

alter table public.servicos add column concluido_por_medicao uuid references public.medicoes (id) on delete set null;
comment on column public.servicos.concluido_por_medicao is 'Medição que levou o serviço a 100% e marcou concluido_em. Vazio = marcado à mão ou pelo diário.';
create index servicos_concluido_por_medicao_idx on public.servicos (concluido_por_medicao);

create or replace function privado.medicao_conclui_servicos()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'Rascunho' then
      update public.servicos set concluido_em = null, concluido_por_medicao = null where concluido_por_medicao = old.id;
    end if;
    return old;
  end if;
  if old.status = 'Rascunho' and new.status = 'Fechada' then
    update public.servicos s set concluido_em = new.data, concluido_por_medicao = new.id
     where s.concluido_em is null
       and s.id in (select i.servico_id from public.medicoes_itens i where i.medicao_id = new.id)
       and (select coalesce(sum(i.percentual), 0) from public.medicoes_itens i
              join public.medicoes m on m.id = i.medicao_id
             where i.servico_id = s.id and m.status <> 'Rascunho') >= 99.9999;
  end if;
  return new;
end;
$$;
revoke execute on function privado.medicao_conclui_servicos() from public, anon, authenticated;

create trigger medicoes_conclui_servicos
  after update of status on public.medicoes
  for each row execute function privado.medicao_conclui_servicos();
-- Antes de apagar: a medição ainda existe e a ligação (on delete set null) ainda não foi limpa.
create trigger medicoes_desfaz_conclusao
  before delete on public.medicoes
  for each row execute function privado.medicao_conclui_servicos();

-- As medições que já estão fechadas ou pagas: conclui agora os serviços que já somam 100%.
update public.servicos s set concluido_em = ult.data, concluido_por_medicao = ult.id
  from (
    select distinct on (i.servico_id) i.servico_id, m.id, m.data
      from public.medicoes_itens i join public.medicoes m on m.id = i.medicao_id
     where m.status <> 'Rascunho'
     order by i.servico_id, m.numero desc
  ) ult
 where ult.servico_id = s.id and s.concluido_em is null
   and (select coalesce(sum(i.percentual), 0) from public.medicoes_itens i
          join public.medicoes m on m.id = i.medicao_id
         where i.servico_id = s.id and m.status <> 'Rascunho') >= 99.9999;

commit;
