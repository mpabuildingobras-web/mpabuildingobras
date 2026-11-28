// Medições ao cliente, pelo modelo da planilha: % por item, acumulado, saldo, contas a pagar e a receber.
// Errar aqui é cobrar a mais (passar de 100%), cobrar a menos, ou somar a obra de demonstração.
import { conferirLancamentos, contasAReceber, montarPlanilha, resumoDaObra, situacaoDoItem, valorDoPercentual } from '../src/lib/medicoes.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else {
    console.log(`  ✗ ${descricao}`)
    console.log(`     esperado: ${JSON.stringify(esperado)}`)
    console.log(`     veio:     ${JSON.stringify(real)}`)
  }
}

const itens = [
  { id: 'a', numero_item: '1.1', nome: 'Demolição', frente: 'Demolição', valor: 1000 },
  { id: 'b', numero_item: '2.1', nome: 'Hidráulica', frente: 'Hidráulica', valor: 3000 },
  { id: 'c', numero_item: '3.1', nome: 'Sem valor', frente: 'Outros', valor: 0 },
]
const m1 = { id: 'm1', numero: 1, status: 'Paga', vencimento: '2026-11-10', data_pagamento: '2026-11-09',
  itens: [{ servico_id: 'a', percentual: 100, valor: 1000 }, { servico_id: 'b', percentual: 10, valor: 300 }] }
const m2 = { id: 'm2', numero: 2, status: 'Fechada', vencimento: '2026-11-30',
  itens: [{ servico_id: 'b', percentual: 40, valor: 1200 }] }

conferir('valor = % × valor do item', valorDoPercentual(3000, 10), 300)
conferir('centavos arredondados', valorDoPercentual(1000, 33.3333), 333.33)
conferir('situação 100%', situacaoDoItem(100), '100% medido')
conferir('situação parcial', situacaoDoItem(40), '40% medido')
conferir('situação sem medir', situacaoDoItem(0), 'A medir')

// Medição 3 (nova), com o que já foi medido nas anteriores.
const p = montarPlanilha(itens, [m1, m2], { id: null, numero: 3 }, { b: 50 })
const linhaB = p.linhas.find((l) => l.id === 'b')
conferir('item sem valor não entra na planilha', p.linhas.map((l) => l.id), ['a', 'b'])
conferir('acumulado anterior soma as medições anteriores', [linhaB.anteriorPct, linhaB.anteriorValor], [50, 1500])
conferir('esta medição', [linhaB.estaPct, linhaB.estaValor], [50, 1500])
conferir('saldo depois desta', [linhaB.saldoPct, linhaB.saldoValor, linhaB.situacao], [0, 0, '100% medido'])
conferir('item já 100% não tem o que medir', p.linhas.find((l) => l.id === 'a').disponivelPct, 0)
conferir('totais da planilha', p.totais, { contrato: 4000, anterior: 2500, esta: 1500, acumulado: 4000, saldo: 0, fracaoMedida: 1 })

// Olhando a medição 2 já fechada: o anterior é só a 1.
const ver2 = montarPlanilha(itens, [m1, m2], m2)
conferir('na medição 2, o anterior é só a 1', ver2.linhas.find((l) => l.id === 'b').anteriorPct, 10)

conferir('passar de 100% não deixa', conferirLancamentos(montarPlanilha(itens, [m1, m2], { numero: 3 }, { b: 60 })).erros.b, 'Este item só tem 50% para medir.')
conferir('medição vazia não deixa', conferirLancamentos(montarPlanilha(itens, [m1, m2], { numero: 3 }, {})).vazia, true)
conferir('lançamento certo passa', conferirLancamentos(p).ok, true)

// Resumo da obra (como a aba Resumo): rascunho não conta.
const rasc = { id: 'm3', numero: 3, status: 'Rascunho', itens: [{ servico_id: 'b', percentual: 50, valor: 1500 }] }
const r = resumoDaObra(itens, [m1, m2, rasc], '2026-11-28')
conferir('pago, a receber, medido e falta medir', [r.pago, r.solicitado, r.medido, r.faltaMedir, r.vencido], [1300, 1200, 2500, 1500, 0])
conferir('vencido depois do vencimento', resumoDaObra(itens, [m1, m2], '2026-12-01').vencido, 1200)

// Contas a receber: todas as obras, menos a de demonstração.
const base = [
  { obra: { id: 'o1', codigo: 'O1', demonstracao: false }, itens, medicoes: [m1, m2] },
  { obra: { id: 'o2', codigo: 'DEMO', demonstracao: true }, itens, medicoes: [{ ...m2, id: 'x' }] },
]
const c = contasAReceber(base, '2026-11-28')
conferir('obra de demonstração não entra', c.obras.map((o) => o.obra.codigo), ['O1'])
conferir('a receber só da obra real', c.totais.aReceber, 1200)
conferir('recebido no mês', c.totais.recebidoNoMes, 1300)
conferir('lista em aberto por vencimento', c.abertas.map((m) => [m.obra.codigo, m.numero, m.vencida]), [['O1', 2, false]])

console.log(`${ok}/${tot} — medições`)
process.exit(ok === tot ? 0 : 1)
