// O que o Painel junta: tarefas, retornos e a "próxima ação" dos clientes, numa agenda só.
// Regras puras (testadas em tests/painel.mjs).
import { quandoFalta } from './datas.js'
import { emAberto } from './funil.js'
import { abertas, prazo } from './tarefas.js'

// A próxima ação do cliente vira um lembrete enquanto ele está em negociação
// (em Contrato fechado e Negócio perdido ela sai dos lembretes).
export const acoesDeClientes = (clientes) =>
  clientes.filter((c) => emAberto(c) && c.proxima_data && c.proxima_acao?.trim())
    .map((c) => ({ id: c.id, data: c.proxima_data, titulo: c.proxima_acao, cliente: c }))

// Cartão "Retornos de clientes": retornos + próximas ações, atrasados e de hoje.
export function contarRetornos(retornos, clientes, hoje) {
  const todos = [...abertas(retornos), ...acoesDeClientes(clientes)]
  const conta = (p) => todos.filter((x) => prazo(x, hoje) === p).length
  return { atrasados: conta('atrasada'), hoje: conta('hoje') }
}

// "atrasada", "hoje", "amanhã", "em 2 dias".
export const quanto = (item, hoje) => (prazo(item, hoje) === 'atrasada' ? 'atrasada' : quandoFalta(item.data, hoje))

// Lista "Próximas tarefas e retornos": tudo o que está aberto, por data (as atrasadas
// ficam no topo por serem as mais antigas); no mesmo dia, a que tem hora vem antes.
export function agenda({ tarefas, retornos, clientes, obras, hoje }) {
  const nomeObra = (id) => obras.find((o) => o.id === id)?.nome ?? 'Geral / Escritório'
  const nomeCliente = (id) => clientes.find((c) => c.id === id)?.nome ?? 'Cliente excluído'
  const itens = [
    ...abertas(tarefas).map((t) => ({ tipo: 'tarefa', id: t.id, data: t.data, hora: t.hora, titulo: t.titulo, onde: nomeObra(t.obra_id), item: t })),
    ...abertas(retornos).map((r) => ({ tipo: 'retorno', id: r.id, data: r.data, hora: null, titulo: r.titulo, onde: nomeCliente(r.cliente_id), item: r })),
    ...acoesDeClientes(clientes).map((a) => ({ tipo: 'acao', id: a.id, data: a.data, hora: null, titulo: a.titulo, onde: a.cliente.nome, item: a.cliente })),
  ]
  return itens
    .map((x) => ({ ...x, prazo: prazo(x, hoje), quanto: quanto(x, hoje) }))
    .sort((a, b) => a.data.localeCompare(b.data) || (a.hora ?? '99').localeCompare(b.hora ?? '99'))
}
