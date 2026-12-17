// Fluxo de caixa: saldo dia a dia, alerta de negativo, realizado x previsto e por categoria.
import {
  alertaAte, diaNoCaixa, emAbertoAte, faseDoMes, fluxoDiario, semContasFixas, somarFluxo, fluxoDoMes, fluxoMensal, porCategoria, precisaAtencao, resumoVencidas, comPorcentagem, tituloAtencao, primeiroNegativo, realizadoPrevisto,
} from '../src/fin/lib/fluxo.js'
import { ultimoDiaDoMes as ultimoDiaDatas } from '../src/fin/lib/datas.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const hoje = '2026-12-08'
const conta = { saldo_inicial: '100.00', saldo_em: '2026-12-05' }
const c = (tipo, valor, vencimento, pago_em = null, extra = {}) => ({ tipo, valor, vencimento, pago_em, descricao: `TESTE ${vencimento}`, ...extra })

// ---------- dia no caixa ----------
conferir('paga: dia do pagamento', diaNoCaixa(c('despesa', 1, '2026-12-01', '2026-12-03'), hoje), '2026-12-03')
conferir('em aberto: vencimento', diaNoCaixa(c('despesa', 1, '2026-12-20'), hoje), '2026-12-20')
conferir('vencida sem pagar: conta hoje', diaNoCaixa(c('despesa', 1, '2026-12-01'), hoje), hoje)

// ---------- fluxo diário ----------
const lista = [
  c('despesa', '30.00', '2026-12-06', '2026-12-06'), // paga depois do saldo de partida
  c('despesa', '999.00', '2026-12-01', '2026-12-02'), // paga antes: já está no saldo de partida
  c('receita', '50.00', '2026-12-07', '2026-12-07'),
  c('despesa', '40.00', '2026-12-03'), // vencida, ainda devendo: sai hoje
  c('despesa', '0.10', '2026-12-10'),
  c('despesa', '0.20', '2026-12-10'),
  c('receita', '25.50', '2026-12-10'),
]
const dias = fluxoDiario(conta, lista, '2026-12-04', '2026-12-10', hoje)
conferir('uma linha por dia', dias.length, 7)
conferir('antes do saldo de partida: saldo desconhecido', dias[0].saldo, null)
conferir('no dia do saldo de partida: o saldo de partida', dias[1].saldo, 100)
conferir('pagamento depois da partida desconta', dias[2], { dia: '2026-12-06', entradas: 0, saidas: 30, fase: 'realizado', saldo: 70, realizado: 70 })
conferir('recebimento soma', dias[3].saldo, 120)
conferir('vencida entra hoje no saldo previsto; o realizado de hoje é o saldo do cartão', dias[4], { dia: hoje, entradas: 0, saidas: 40, fase: 'hoje', saldo: 80, realizado: 120 })
conferir('dia sem nada repete o saldo', dias[5].saldo, 80)
conferir('soma em centavos, sem 0,30000000000000004; futuro não tem realizado', dias[6], { dia: '2026-12-10', entradas: 25.5, saidas: 0.3, fase: 'previsto', saldo: 105.2, realizado: null })
conferir('somar várias linhas', somarFluxo(dias), { entradas: 75.5, saidas: 70.3 })
const futura = fluxoDiario({ saldo_inicial: '10.00', saldo_em: '2026-12-20' }, [c('despesa', '4.00', '2026-12-01')], '2026-12-20', '2026-12-20', hoje)
conferir('saldo de partida no futuro: vencida em aberto cai no dia da partida', futura[0].saldo, 6)
conferir('mês inteiro: 31 linhas em dezembro', fluxoDoMes(conta, lista, '2026-12', hoje).length, 31)
conferir('fevereiro: 28 linhas', fluxoDoMes(conta, lista, '2027-02', hoje).length, 28)

// ---------- mensal ----------
const meses = fluxoMensal(conta, [...lista, c('despesa', '10.00', '2027-01-15')], '2026-12', '2027-01', hoje)
conferir('um resumo por mês', meses.map((m) => m.mes), ['2026-12', '2027-01'])
conferir('dezembro: entradas e saídas a partir da partida', [meses[0].entradas, meses[0].saidas, meses[0].saldo], [75.5, 70.3, 105.2])
conferir('janeiro: saldo continua de dezembro', meses[1].saldo, 95.2)
conferir('fase de cada mês', meses.map((m) => m.fase), ['andamento', 'previsto'])
conferir('fase de mês passado', faseDoMes('2026-11', hoje), 'realizado')
conferir('contas fixas existem até o mês que vem', [semContasFixas('2027-01', hoje), semContasFixas('2027-02', hoje)], [false, true])
conferir('janeiro ainda tem as fixas', meses[1].semFixas, false)

// ---------- alerta de negativo ----------
conferir('alerta olha até o fim do mês que vem', alertaAte(hoje), '2027-01-31')
conferir('sem negativo: null', primeiroNegativo(conta, lista, hoje), null)
const comBuraco = [...lista, c('despesa', '200.00', '2026-12-20'), c('receita', '500.00', '2026-12-28'), c('despesa', '50.00', '2026-12-22')]
conferir('primeiro dia negativo e o menor saldo', primeiroNegativo(conta, comBuraco, hoje), { dia: '2026-12-20', saldo: -94.8, menor: -144.8 })
conferir('negativo depois do mês que vem não alerta', primeiroNegativo(conta, [c('despesa', '500.00', '2027-02-01')], hoje), null)

// ---------- realizado x previsto ----------
const rp = realizadoPrevisto([
  c('despesa', '30.00', '2026-12-06', '2026-12-06'),
  c('despesa', '20.00', '2026-12-20'),
  c('despesa', '5.00', '2026-11-28', '2026-12-01'), // venceu em novembro, paga em dezembro
  c('receita', '100.00', '2026-12-15'),
], '2026-12')
conferir('previsto: o que vence no mês', [rp.despesa.previsto, rp.receita.previsto], [50, 100])
conferir('realizado: o que foi pago no mês', [rp.despesa.realizado, rp.receita.realizado], [35, 0])

// ---------- por categoria ----------
const cats = [{ id: 'a', nome: 'Aluguel' }, { id: 'b', nome: 'Bancos' }, { id: 'm', nome: 'Material' }]
const pc = porCategoria([
  c('despesa', '10.00', '2026-12-01', null, { categoria_id: 'a' }),
  c('despesa', '30.00', '2026-12-02', '2026-12-02', { categoria_id: 'm' }),
  c('despesa', '5.00', '2026-12-03', null, { categoria_id: 'm' }),
  c('despesa', '7.00', '2026-12-03', null, { categoria_id: null }),
  c('despesa', '99.00', '2027-01-03', null, { categoria_id: 'a' }),
  c('receita', '99.00', '2026-12-03', null, { categoria_id: 'b' }),
], cats, 'despesa', '2026-12')
conferir('soma por categoria, maior primeiro, só do tipo e do mês', pc.map((l) => [l.nome, l.valor]), [['Material', 35], ['Aluguel', 10], ['Sem categoria', 7]])
const pc2 = porCategoria(['a', 'b', 'm'].map((id, i) => c('despesa', String(10 - i), '2026-12-01', null, { categoria_id: id })), cats, 'despesa', '2026-12', 2)
conferir('passou do máximo: o resto vira Outras', pc2.map((l) => [l.nome, l.valor]), [['Aluguel', 10], ['Outras (2)', 17]])

const pcPago = porCategoria([
  c('despesa', '30.00', '2026-11-20', '2026-12-02', { categoria_id: 'm' }), // venceu em novembro, paga em dezembro: entra
  c('despesa', '10.00', '2026-12-01', null, { categoria_id: 'a' }), // em aberto: fora
], cats, 'despesa', '2026-12', 6, 'pago_em')
conferir('por data de pagamento: só o pago no mês', pcPago.map((l) => [l.nome, l.valor]), [['Material', 30]])

// ---------- precisa de atenção ----------
const pa = precisaAtencao([
  c('despesa', 1, '2026-12-11'),
  c('despesa', 1, '2026-12-12'), // daqui a 4 dias: fora
  c('receita', 1, '2026-12-01'),
  c('despesa', 1, '2026-12-02', '2026-12-02'), // paga: fora
  c('despesa', 1, hoje),
], hoje)
conferir('vencidas e as que vencem em até 3 dias, em ordem', pa.map((l) => [l.vencimento, l.situacao]), [['2026-12-01', 'vencido'], [hoje, 'aberto'], ['2026-12-11', 'aberto']])

conferir('resumo das vencidas por tipo', resumoVencidas([
  c('despesa', '10.10', '2026-12-01'), c('despesa', '0.20', '2026-12-02'), c('despesa', 5, hoje), // a de hoje ainda não venceu
  c('despesa', 9, '2026-12-01', '2026-12-05'), c('receita', '2.50', '2026-12-04'),
], hoje), { despesa: { quantas: 2, valor: 10.3 }, receita: { quantas: 1, valor: 2.5 } })

conferir('título conta o que a tabela mostra', tituloAtencao(pa, hoje), '1 vencida · 2 vencendo')
conferir('título só com vencendo', tituloAtencao([c('despesa', 1, hoje)], hoje), '1 vencendo')
conferir('porcentagem por categoria', comPorcentagem([{ chave: 'a', valor: 75 }, { chave: 'b', valor: 25 }]),
  { total: 100, linhas: [{ chave: 'a', valor: 75, pct: 75 }, { chave: 'b', valor: 25, pct: 25 }] })
conferir('total zero não vira NaN', comPorcentagem([{ chave: 'a', valor: 0 }]).linhas[0].pct, 0)

// ---------- em aberto até ----------
conferir('em aberto até o fim do mês, com as vencidas de antes', emAbertoAte(lista, 'despesa', '2026-12-31'), 40.3)
conferir('só o tipo pedido', emAbertoAte(lista, 'receita', '2026-12-31'), 25.5)
conferir('último dia do mês', [ultimoDiaDatas('2026-12'), ultimoDiaDatas('2028-02')], ['2026-12-31', '2028-02-29'])

console.log(`${ok === tot ? '✓' : '✗'} fluxo: ${ok}/${tot}`)
process.exit(ok === tot ? 0 : 1)
