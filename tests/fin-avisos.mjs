// Quem recebe qual aviso, e quando (horário de São Paulo, em minutos do dia).
import { planejarAvisos, somarDia } from '../src/fin/lib/avisos.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const hoje = '2026-12-03'
const H = (h, m = 0) => h * 60 + m
const obras = [{ id: 'o1', nome: 'Casa Teste' }]
const t = (id, campos) => ({ id, titulo: `Tarefa ${id}`, obra_id: null, hora: null, situacao: 'a_fazer', responsavel: 'manu', data: hoje, ...campos })
const tarefas = [
  t('a', { hora: '15:00', obra_id: 'o1' }),                       // hoje com hora (manu)
  t('b', { responsavel: 'ambos', data: '2026-12-04' }),           // amanhã sem hora (os dois)
  t('c', { responsavel: 'henrique', data: '2026-12-02' }),        // atrasou ontem (henrique)
  t('d', { data: '2026-12-02', situacao: 'feita' }),              // feita: nunca avisa
]
const retornos = [{ id: 'r1', responsavel: 'manu', data: hoje, feito: false }, { id: 'r2', responsavel: 'manu', data: '2026-11-30', feito: true }]
const base = { hoje, tarefas, retornos, obras, enviados: new Set() }
const quem = (avisos) => avisos.map((a) => `${a.tag}>${a.socio}`)

conferir('somarDia vira o mês', somarDia('2026-11-30', 1), '2026-12-01')
conferir('somarDia vira o ano', somarDia('2026-12-31', 1), '2027-01-01')

// 7h: resumo para os dois (henrique tem 1 atrasada; manu tem 1 tarefa e 1 retorno hoje)
const as7 = planejarAvisos({ ...base, minutos: H(7) })
conferir('às 7h sai o resumo dos dois', quem(as7), ['resumo>manu', 'resumo>henrique'])
conferir('texto do resumo', as7[0].corpo, 'Hoje: 1 tarefa e 1 retorno.')
conferir('resumo conta atrasados', as7[1].corpo, 'Hoje: 0 tarefas e 0 retornos. Atrasados: 1.')
conferir('às 6h59 não sai nada', planejarAvisos({ ...base, minutos: H(6, 59) }), [])
conferir('resumo já enviado não repete', quem(planejarAvisos({ ...base, minutos: H(7, 5), enviados: new Set(['resumo:manu:2026-12-03', 'resumo:henrique:2026-12-03']) })), [])
conferir('dia vazio não manda resumo', planejarAvisos({ ...base, tarefas: [], retornos: [], minutos: H(7) }), [])

// 1 hora antes
const as14 = planejarAvisos({ ...base, minutos: H(14), enviados: new Set(['resumo:manu:2026-12-03', 'resumo:henrique:2026-12-03']) })
conferir('às 14h avisa a tarefa das 15h', as14.map((a) => [a.titulo, a.corpo]), [['Às 15:00: Tarefa a', 'Casa Teste']])
conferir('às 13h59 ainda não', planejarAvisos({ ...base, minutos: H(13, 59), enviados: new Set(['resumo:manu:2026-12-03', 'resumo:henrique:2026-12-03']) }), [])
conferir('às 15h já passou: não avisa', planejarAvisos({ ...base, minutos: H(15), tarefas: [tarefas[0]], retornos: [] }), [])

// Véspera às 18h, tarefa de "os dois" vai para os dois
const as18 = planejarAvisos({ ...base, minutos: H(18), retornos: [] })
conferir('às 18h avisa a de amanhã para os dois', quem(as18), ['vespera>manu', 'vespera>henrique'])
conferir('chave da véspera', as18[0].chaves, ['vespera:manu:b:2026-12-04'])

// Atrasou às 8h, só para quem é a tarefa
const as8 = planejarAvisos({ ...base, minutos: H(8), enviados: new Set(['resumo:manu:2026-12-03', 'resumo:henrique:2026-12-03']) })
conferir('às 8h avisa a atrasada do henrique', as8.map((a) => [a.socio, a.titulo, a.corpo]), [['henrique', 'Tarefa atrasada', 'Tarefa c']])
conferir('atrasada já avisada não repete', planejarAvisos({ ...base, minutos: H(9), enviados: new Set(['resumo:manu:2026-12-03', 'resumo:henrique:2026-12-03', 'atrasou:henrique:c:2026-12-02']) }), [])
const varias = planejarAvisos({ ...base, retornos: [], minutos: H(8), tarefas: [t('x', { data: '2026-12-02' }), t('y', { data: '2026-12-02' })], enviados: new Set(['resumo:manu:2026-12-03']) })
conferir('várias atrasadas num aviso só', varias.map((a) => [a.titulo, a.corpo]), [['2 tarefas atrasadas', 'Tarefa x e mais 1']])

// Atrasou só avisa as de ontem; as mais antigas ficam no resumo da manhã.
conferir('atrasada de anteontem não reavisa às 8h', planejarAvisos({ ...base, retornos: [], minutos: H(8), tarefas: [t('z', { data: '2026-12-01' })], enviados: new Set(['resumo:manu:2026-12-03']) }), [])
// Tarefa da meia-noite: aviso às 23h da véspera.
conferir('tarefa 00:30 de amanhã avisa às 23:40', planejarAvisos({ ...base, retornos: [], minutos: H(23, 40), tarefas: [t('m', { data: '2026-12-04', hora: '00:30' })] }).map((a) => a.chaves[0]), ['antes:manu:m:2026-12-04T00:30'])
// Resumo só até as 9h.
conferir('resumo não sai às 10h', planejarAvisos({ ...base, minutos: H(10), tarefas: [], retornos: [{ id: 'r9', responsavel: 'manu', data: hoje, feito: false }] }), [])

// ---------- Contas a pagar e a receber (os dois sócios) ----------
const nb = (txt) => txt.replace(/ /g, ' ')
const k = (id, campos) => ({ id, tipo: 'despesa', descricao: `Conta TESTE ${id}`, valor: '100.00', vencimento: '2026-12-04', pago_em: null, ...campos })
const contas = [
  k('p1', { valor: '0.10' }),
  k('p2', { valor: '0.20' }),
  k('r1', { tipo: 'receita', valor: '50.00' }),
  k('v1', { vencimento: '2026-12-02', valor: '30.00' }), // venceu ontem
  k('v2', { vencimento: '2026-11-20' }),                 // vencida há tempo: só no resumo
  k('h1', { vencimento: hoje }),                         // vence hoje: só no resumo
  k('pg', { vencimento: '2026-12-02', pago_em: '2026-12-02' }), // paga: nunca avisa
]
const semTarefas = { hoje, tarefas: [], retornos: [], obras, enviados: new Set(), contas }
const c18 = planejarAvisos({ ...semTarefas, minutos: H(18) })
conferir('às 18h: contas de amanhã para os dois', quem(c18), ['conta-vespera>manu', 'conta-vespera>henrique'])
conferir('título com várias', c18[0].titulo, 'Amanhã vencem 3 contas')
conferir('corpo soma em centavos, separa pagar e receber', nb(c18[0].corpo), 'A pagar R$ 0,30 · a receber R$ 50,00 · Conta TESTE p1 e mais 2')
conferir('cada conta tem chave própria por sócio', c18[1].chaves, ['conta-vespera:henrique:p1:2026-12-04', 'conta-vespera:henrique:p2:2026-12-04', 'conta-vespera:henrique:r1:2026-12-04'])
const uma = planejarAvisos({ ...semTarefas, contas: [k('u')], minutos: H(18, 30) })
conferir('uma conta: título e corpo', uma.map((a) => [a.titulo, nb(a.corpo)])[0], ['Conta vence amanhã', 'A pagar · R$ 100,00 · Conta TESTE u'])
conferir('véspera já avisada não repete', planejarAvisos({ ...semTarefas, minutos: H(19), enviados: new Set(c18.flatMap((a) => a.chaves)) }), [])
const c8 = planejarAvisos({ ...semTarefas, minutos: H(8), enviados: new Set(['resumo:manu:2026-12-03', 'resumo:henrique:2026-12-03']) })
conferir('às 8h: a que venceu ontem, para os dois', c8.map((a) => [a.tag, a.socio, a.titulo, nb(a.corpo)]), [
  ['conta-venceu', 'manu', 'Conta vencida ontem', 'A pagar · R$ 30,00 · Conta TESTE v1'],
  ['conta-venceu', 'henrique', 'Conta vencida ontem', 'A pagar · R$ 30,00 · Conta TESTE v1'],
])
const resumoFin = planejarAvisos({ ...semTarefas, minutos: H(7) })
conferir('resumo sai só por causa das contas e conta as de hoje e as vencidas', resumoFin.map((a) => a.corpo), [
  'Contas: 1 vence hoje, 2 vencidas.', 'Contas: 1 vence hoje, 2 vencidas.',
])
conferir('resumo com tarefa e conta junta as duas partes', planejarAvisos({ ...base, contas, minutos: H(7) })[0].corpo, 'Hoje: 1 tarefa e 1 retorno. Contas: 1 vence hoje, 2 vencidas.')
conferir('conta paga não entra em nada', planejarAvisos({ ...semTarefas, contas: [contas[6]], minutos: H(8) }), [])

console.log(`${ok}/${tot} — avisos`)
process.exit(ok === tot ? 0 : 1)
