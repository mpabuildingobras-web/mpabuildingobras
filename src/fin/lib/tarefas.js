// Regras de tarefas das obras e de retornos de clientes. As listas aqui são idênticas aos CHECK do banco.
import { diasEntre } from './datas.js'

export const SOCIOS = [
  { chave: 'manu', nome: 'Manu' },
  { chave: 'henrique', nome: 'Henrique' },
]

export const RESPONSAVEIS = [...SOCIOS, { chave: 'ambos', nome: 'Os dois' }]

export const PRIORIDADES = [
  { chave: 'alta', nome: 'Alta' },
  { chave: 'media', nome: 'Média' },
  { chave: 'baixa', nome: 'Baixa' },
]

export const SITUACOES = [
  { chave: 'a_fazer', nome: 'A fazer' },
  { chave: 'fazendo', nome: 'Fazendo' },
  { chave: 'feita', nome: 'Feita' },
]

const nomeDe = (lista) => (chave) => lista.find((i) => i.chave === chave)?.nome ?? '—'
export const nomeResponsavel = nomeDe(RESPONSAVEIS)
export const nomePrioridade = nomeDe(PRIORIDADES)
export const nomeSituacao = nomeDe(SITUACOES)

// Funciona para tarefa (situacao) e para retorno (feito).
export const estaFeita = (item) => item.situacao === 'feita' || item.feito === true

// É da pessoa? Tarefa de "os dois" é dos dois.
export function ehDe(item, pessoa) {
  return item.responsavel === pessoa || item.responsavel === 'ambos'
}

// Em que gaveta o item cai: atrasada, hoje, proximos (1 a 3 dias), semana (4 a 7), depois, sem_data ou feita.
export function prazo(item, hoje) {
  if (estaFeita(item)) return 'feita'
  if (!item.data) return 'sem_data'
  const n = diasEntre(hoje, item.data)
  if (n < 0) return 'atrasada'
  if (n === 0) return 'hoje'
  if (n <= 3) return 'proximos'
  if (n <= 7) return 'semana'
  return 'depois'
}

export const ROTULO_PRAZO = {
  atrasada: 'Atrasadas', hoje: 'Hoje', proximos: 'Próximos 3 dias', semana: 'Ainda esta semana',
  depois: 'Mais adiante', sem_data: 'Sem data', feita: 'Feitas',
}
const ORDEM_PRAZO = ['atrasada', 'hoje', 'proximos', 'semana', 'depois', 'sem_data', 'feita']

// Separa a lista em gavetas de prazo, na ordem de ORDEM_PRAZO, só as que têm itens.
export function agruparPorPrazo(lista, hoje) {
  return ORDEM_PRAZO
    .map((chave) => ({ chave, nome: ROTULO_PRAZO[chave], itens: ordenarPorData(lista.filter((i) => prazo(i, hoje) === chave)) }))
    .filter((g) => g.itens.length > 0)
}

const ORDEM_PRIORIDADE = { alta: 0, media: 1, baixa: 2 }

// Ordem de "Próximas tarefas": atrasadas primeiro, depois por data, hora e prioridade. Sem data no fim.
export function ordenarPorData(lista) {
  return [...lista].sort((a, b) => {
    if (!a.data !== !b.data) return a.data ? -1 : 1
    return (a.data ?? '').localeCompare(b.data ?? '')
      || (a.hora ?? '99:99').localeCompare(b.hora ?? '99:99')
      || (ORDEM_PRIORIDADE[a.prioridade] ?? 3) - (ORDEM_PRIORIDADE[b.prioridade] ?? 3)
  })
}

export function abertas(lista) {
  return lista.filter((i) => !estaFeita(i))
}

// Os números dos cartões do Dashboard.
export function contarPrazos(lista, hoje) {
  const c = { atrasada: 0, hoje: 0, proximos: 0 }
  for (const item of lista) {
    const p = prazo(item, hoje)
    if (p in c) c[p]++
  }
  return c
}

// Tarefas por obra: abertas e atrasadas de cada obra em andamento, mais o grupo Geral / Escritório.
export function resumoPorObra(tarefas, obras, hoje) {
  const grupos = [
    ...obras.filter((o) => o.situacao === 'andamento').map((o) => ({ id: o.id, nome: o.nome })),
    { id: null, nome: 'Geral / Escritório' },
  ]
  return grupos.map((g) => {
    const delas = abertas(tarefas.filter((t) => (t.obra_id ?? null) === g.id))
    return { ...g, abertas: delas.length, atrasadas: delas.filter((t) => prazo(t, hoje) === 'atrasada').length }
  })
}

// O que falta para a tarefa poder ser salva (null = pode). Conferido antes de criar
// uma obra nova junto com a tarefa, para não sobrar obra repetida se a tarefa for recusada.
export function faltaNaTarefa(tarefa) {
  if (!String(tarefa.titulo ?? '').trim()) return 'Escreva o título da tarefa.'
  if (!tarefa.data) return 'Escolha a data.'
  return null
}

// A obra da tarefa é só o nome digitado. Se já existe uma obra com esse nome (sem ligar para
// maiúscula, acento ou espaço sobrando), a tarefa vai para ela; a em andamento tem preferência.
const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
export function acharObra(nome, obras) {
  const alvo = normalizar(nome)
  if (!alvo) return null
  const iguais = obras.filter((o) => normalizar(o.nome) === alvo)
  return iguais.find((o) => o.situacao === 'andamento') ?? iguais[0] ?? null
}
