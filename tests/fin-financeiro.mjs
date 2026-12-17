// Financeiro: situação de cada conta, saldo da conta e listas iguais ao banco.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  MESES_PARA_TRAS, TIPOS_CENTRO, TIPOS_LANCAMENTO, acharContato, ajusteDaContaFixa, centroParaGravar, contarVencidas, contasFixasQueFaltam,
  diaDoMes, faltaNaConta, faltaNaContaFixa, filtrarContas, gerarAte, marcasDeContasFixas, nomeCentro, nomeSituacao, saldoAtual, situacao,
  somarValores, vencimentoNoMes,
} from '../src/fin/lib/financeiro.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const hoje = '2026-12-08'

// ---------- situação ----------
conferir('paga é paga, mesmo vencida', situacao({ vencimento: '2026-12-01', pago_em: '2026-12-02' }, hoje), 'pago')
conferir('venceu ontem e não pagou: vencida', situacao({ vencimento: '2026-12-07', pago_em: null }, hoje), 'vencido')
conferir('vence hoje: ainda em aberto', situacao({ vencimento: hoje, pago_em: null }, hoje), 'aberto')
conferir('vence depois: em aberto', situacao({ vencimento: '2026-12-25', pago_em: null }, hoje), 'aberto')

// ---------- saldo ----------
const conta = { saldo_inicial: '264.05', saldo_em: '2026-12-08' }
const depois = '2026-12-10'
conferir('sem movimento, o saldo é o de partida', saldoAtual(conta, [], hoje), 264.05)
conferir('conta em aberto não mexe no saldo', saldoAtual(conta, [{ tipo: 'despesa', valor: 100, pago_em: null }], hoje), 264.05)
conferir('receita paga soma, despesa paga tira', saldoAtual(conta, [
  { tipo: 'receita', valor: '2169.62', pago_em: '2026-12-08' },
  { tipo: 'despesa', valor: '900', pago_em: '2026-12-09' },
], depois), 1533.67)
conferir('pagamento antes do dia da partida já está no saldo', saldoAtual(conta, [{ tipo: 'despesa', valor: 500, pago_em: '2026-12-07' }], hoje), 264.05)
conferir('pagamento com data futura ainda não saiu', saldoAtual(conta, [{ tipo: 'despesa', valor: 500, pago_em: '2026-12-20' }], depois), 264.05)
conferir('centavos sem erro de arredondamento', saldoAtual({ saldo_inicial: 0, saldo_em: hoje }, [
  { tipo: 'receita', valor: 0.1, pago_em: hoje }, { tipo: 'receita', valor: 0.2, pago_em: hoje },
], hoje), 0.3)
conferir('saldo pode ficar negativo', saldoAtual({ saldo_inicial: 10, saldo_em: hoje }, [{ tipo: 'despesa', valor: 25.5, pago_em: hoje }], hoje), -15.5)

// ---------- filtros e totais da lista ----------
const L = (o) => ({ tipo: 'despesa', descricao: 'TESTE', valor: 100, vencimento: '2026-12-10', pago_em: null, categoria_id: null, centro_id: null, ...o })
const contas = [
  L({ id: 'a', descricao: 'Aluguel TESTE', vencimento: '2026-11-20' }), // vencida de novembro
  L({ id: 'b', descricao: 'Diária TESTE', vencimento: '2026-12-05', valor: 250.5 }), // vencida de dezembro
  L({ id: 'c', descricao: 'Internet TESTE', vencimento: '2026-12-20', categoria_id: 'cat1' }),
  L({ id: 'd', descricao: 'Paga TESTE', vencimento: '2026-11-30', pago_em: '2026-12-02', centro_id: 'cen1' }),
  L({ id: 'e', tipo: 'receita', descricao: 'Medição TESTE', vencimento: '2026-12-15' }),
  L({ id: 'f', descricao: 'Janeiro TESTE', vencimento: '2027-01-10' }),
]
const ids = (xs) => xs.map((x) => x.id)
const f = (o) => ids(filtrarContas(contas, { tipo: 'despesa', ...o }, hoje))
conferir('mês olha o vencimento e traz as vencidas de antes, em ordem de data', f({ mes: '2026-12' }), ['a', 'b', 'c'])
conferir('vencida não aparece em mês anterior ao dela', f({ mes: '2026-10' }), [])
conferir('vencidas aparecem de qualquer mês', f({ mes: '2026-12', situacao: 'vencido' }), ['a', 'b'])
conferir('pagas olham o mês do pagamento', f({ mes: '2026-12', situacao: 'pago' }), ['d'])
conferir('em aberto do mês', f({ mes: '2026-12', situacao: 'aberto' }), ['c'])
conferir('por categoria', f({ categoria_id: 'cat1' }), ['c'])
conferir('por centro de custo', f({ centro_id: 'cen1' }), ['d'])
conferir('busca sem diferenciar maiúscula', f({ busca: 'internet' }), ['c'])
conferir('busca também no nome do fornecedor', f({ busca: 'pedreiro', nomeContato: (l) => (l.id === 'f' ? 'Pedreiro TESTE' : '') }), ['f'])
conferir('receita fica fora das contas a pagar', f({}).includes('e'), false)
conferir('soma dos valores com centavos certos', somarValores(contas.filter((l) => l.tipo === 'despesa' && l.id !== 'f')), 550.5)
conferir('soma em centavos, sem 0,30000000000000004', somarValores([{ valor: 0.1 }, { valor: '0.2' }]), 0.3)
conferir('soma de nada é zero', somarValores([]), 0)

conferir('fixa com dia 0', faltaNaContaFixa({ descricao: 'x', valor: 1, dia: 0, inicio: hoje }), 'Escolha o dia do vencimento (1 a 31).')
conferir('fixa com dia 32', faltaNaContaFixa({ descricao: 'x', valor: 1, dia: '32', inicio: hoje }), 'Escolha o dia do vencimento (1 a 31).')
conferir('fixa terminando antes de começar', faltaNaContaFixa({ descricao: 'x', valor: 1, dia: 5, inicio: hoje, fim: '2026-12-01' }), 'O fim não pode ser antes do começo.')
conferir('fixa sem valor', faltaNaContaFixa({ descricao: 'x', valor: '', dia: 5, inicio: hoje }), 'Escreva o valor.')
conferir('fixa completa', faltaNaContaFixa({ descricao: 'x', valor: 1, dia: 5, inicio: hoje, fim: null }), null)
conferir('dia do mês de uma data', diaDoMes('2026-12-08'), 8)
conferir('sem data, sem dia', diaDoMes(''), null)
const pessoas = [{ id: 'p1', nome: 'Pedreiro TESTE ' }]
conferir('acha contato sem ligar para maiúscula e espaço', acharContato('  pedreiro teste', pessoas)?.id, 'p1')
conferir('nome vazio não acha ninguém', acharContato(' ', pessoas), null)
conferir('centro de veículo não se liga a obra', centroParaGravar({ tipo: 'veiculo', obra_id: 'o1' }).obra_id, null)
conferir('centro de obra mantém a obra', centroParaGravar({ tipo: 'obra', obra_id: 'o1' }).obra_id, 'o1')

conferir('vencidas no menu, só do tipo pedido', contarVencidas(contas, 'despesa', hoje), 2)
conferir('conta sem descrição', faltaNaConta({ descricao: ' ', valor: 1, vencimento: hoje }), 'Escreva a descrição.')
conferir('conta sem valor', faltaNaConta({ descricao: 'x', valor: '', vencimento: hoje }), 'Escreva o valor.')
conferir('marcou paga sem data', faltaNaConta({ descricao: 'x', valor: 1, vencimento: hoje, pago_em: '' }), 'Escolha a data do pagamento.')
conferir('conta completa', faltaNaConta({ descricao: 'x', valor: 1, vencimento: hoje, pago_em: null }), null)
conferir('nome do centro de obra', nomeCentro({ tipo: 'obra', nome: 'TESTE' }), 'Obra · TESTE')
conferir('nome do administrativo', nomeCentro({ tipo: 'administrativo', nome: 'Administrativo' }), 'Administrativo')
conferir('receita paga se chama recebida', nomeSituacao('pago', 'receita'), 'Recebida')

// ---------- contas fixas ----------
conferir('dia 31 em novembro cai no 30', vencimentoNoMes(31, '2026-11'), '2026-11-30')
conferir('dia 30 em fevereiro cai no 28', vencimentoNoMes(30, '2027-02'), '2027-02-28')
conferir('gera até o mês que vem, virando o ano', gerarAte(hoje), '2027-01')
const R = (o) => ({ id: 'r1', ativa: true, tipo: 'despesa', descricao: 'Fixa TESTE', valor: 500, dia: 10, inicio: '2026-12-01', fim: null, gerada_ate: null, categoria_id: 'cat1', centro_id: null, contato_id: null, ...o })
const venc = (xs) => xs.map((x) => x.vencimento)
conferir('conta fixa nova: este mês e o que vem', venc(contasFixasQueFaltam([R()], [], hoje)), ['2026-12-10', '2027-01-10'])
conferir('a conta gerada leva tudo da fixa', contasFixasQueFaltam([R()], [], hoje)[0], {
  tipo: 'despesa', descricao: 'Fixa TESTE', valor: 500, vencimento: '2026-12-10', categoria_id: 'cat1', centro_id: null, contato_id: null, recorrencia_id: 'r1',
})
conferir('início depois do dia: começa no mês seguinte', venc(contasFixasQueFaltam([R({ inicio: '2026-12-15' })], [], hoje)), ['2027-01-10'])
conferir('mês que já tem a conta (mesmo com o dia mudado) não repete',
  venc(contasFixasQueFaltam([R()], [L({ recorrencia_id: 'r1', vencimento: '2026-12-12' })], hoje)), ['2027-01-10'])
conferir('conta apagada depois de gerada não renasce', venc(contasFixasQueFaltam([R({ gerada_ate: '2027-01-01' })], [], hoje)), [])
conferir('desativada não gera', contasFixasQueFaltam([R({ ativa: false })], [], hoje).length, 0)
conferir('respeita o fim', venc(contasFixasQueFaltam([R({ fim: '2026-12-31' })], [], hoje)), ['2026-12-10'])
conferir('início antigo completa no máximo 12 meses para trás',
  contasFixasQueFaltam([R({ inicio: '2020-01-01' })], [], hoje).length, MESES_PARA_TRAS + 2)

conferir('editar a fixa: dia novo vale para as abertas', ajusteDaContaFixa({ dia: 31, inicio: '2026-12-01', fim: null }, [{ id: 'x', vencimento: '2026-12-10' }, { id: 'y', vencimento: '2027-02-10' }]),
  { apagar: [], mudar: [{ id: 'x', vencimento: '2026-12-31' }, { id: 'y', vencimento: '2027-02-28' }] })
conferir('editar a fixa: fim antecipado tira as abertas depois dele', ajusteDaContaFixa({ dia: 10, inicio: '2026-12-01', fim: '2026-12-31' }, [{ id: 'x', vencimento: '2026-12-10' }, { id: 'y', vencimento: '2027-01-10' }]),
  { apagar: ['y'], mudar: [{ id: 'x', vencimento: '2026-12-10' }] })
conferir('editar a fixa: começo adiado tira as abertas antes dele', ajusteDaContaFixa({ dia: 10, inicio: '2027-01-01', fim: null }, [{ id: 'x', vencimento: '2026-12-10' }, { id: 'y', vencimento: '2027-01-10' }]),
  { apagar: ['x'], mudar: [{ id: 'y', vencimento: '2027-01-10' }] })

// marcar até que mês cada conta fixa já foi criada
conferir('fixa comum: marca até o mês que vem', marcasDeContasFixas([R()], hoje), [{ id: 'r1', gerada_ate: '2027-01-01' }])
conferir('já marcada até o mês que vem: nada a fazer', marcasDeContasFixas([R({ gerada_ate: '2027-01-01' })], hoje), [])
conferir('desativada não é marcada', marcasDeContasFixas([R({ ativa: false })], hoje), [])
conferir('que ainda não começou não é marcada', marcasDeContasFixas([R({ inicio: '2027-03-01' })], hoje), [])
conferir('encerrada: marca só até o fim dela', marcasDeContasFixas([R({ inicio: '2026-01-01', fim: '2026-06-30' })], hoje), [{ id: 'r1', gerada_ate: '2026-06-01' }])
conferir('encerrada e depois estendida: os meses do meio nascem',
  venc(contasFixasQueFaltam([R({ inicio: '2026-01-01', fim: '2027-12-31', gerada_ate: '2026-06-01' })], [], hoje)).slice(0, 2), ['2026-07-10', '2026-08-10'])

// ---------- listas iguais ao banco: cada CHECK de tipo, um por um ----------
const sql = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations', '20261217100000_financeiro_e_comercial.sql'), 'utf8')
const lista = (xs) => xs.map((x) => `'${x}'`).join(', ')
const vezes = (txt) => sql.split(txt).length - 1
conferir('tipo de lançamento igual nas 3 tabelas (categorias, recorrências, lançamentos)', vezes(`tipo in (${lista(TIPOS_LANCAMENTO)})`), 3)
conferir('nenhum outro CHECK de tipo com lista diferente (financeiro 4 + comercial 2)', (sql.match(/tipo\s+in\s*\(/g) ?? []).length, 6)
conferir('tipos de centro iguais ao CHECK do banco', vezes(`tipo in (${lista(TIPOS_CENTRO)})`), 1)

console.log(`${ok === tot ? '✓' : '✗'} financeiro: ${ok}/${tot}`)
process.exit(ok === tot ? 0 : 1)
