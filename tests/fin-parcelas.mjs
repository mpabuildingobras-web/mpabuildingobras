// Excluir conta de conta fixa: as três escolhas (só esta, esta e as próximas, todas em aberto).
import {
  nomeDeQuem,
  MODOS_EXCLUSAO, REPETICOES, contaFixaDoLancamento, escolhasDeExclusao, faltaNaRepeticao, fixaDaConta, mensagemDoLancamento, mesJaCriado,
  numeroDaParcela, repeticoesPara, tipoDaContaFixa, perguntaDeExclusao, planoDeExclusao, podeEscolherRepeticao, repeteNoLancamento, resumoDaConversao, rotuloRepeticao, temParcelas, totalDasParcelas, vencimentoDaParcela,
} from '../src/fin/lib/parcelas.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const fixa = { id: 'r1', inicio: '2026-10-10', fim: null }
const p = (id, vencimento, pago_em = null) => ({ id, recorrencia_id: 'r1', vencimento, pago_em })
// Outubro e novembro pagos; dezembro, janeiro e fevereiro em aberto; março pago adiantado.
const lista = [
  p('out', '2026-10-10', '2026-10-10'), p('nov', '2026-11-10', '2026-11-10'),
  p('dez', '2026-12-10'), p('jan', '2027-01-10'), p('fev', '2027-02-10'), p('mar', '2027-03-10', '2026-12-08'),
  { id: 'outra', recorrencia_id: 'r2', vencimento: '2026-12-10', pago_em: null },
  { id: 'avulsa', recorrencia_id: null, vencimento: '2026-12-10', pago_em: null },
]
const dez = lista[2]
const jan = lista[3]

conferir('três escolhas, na ordem do Falcon', MODOS_EXCLUSAO.map((m) => m.chave), ['esta', 'proximas', 'todas'])
conferir('pergunta só em conta de conta fixa', [temParcelas(dez), temParcelas(lista[7]), temParcelas(null)], [true, false, false])

conferir('só esta: não mexe na conta fixa', planoDeExclusao(jan, lista, fixa, 'esta'), { apagar: ['jan'], recorrencia: null })
conferir('avulsa: só ela, qualquer escolha', planoDeExclusao(lista[7], lista, null, 'todas'), { apagar: ['avulsa'], recorrencia: null })

conferir('esta e as próximas: sai jan e fev, março pago fica, para na véspera',
  planoDeExclusao(jan, lista, fixa, 'proximas'), { apagar: ['jan', 'fev'], recorrencia: { id: 'r1', fim: '2027-01-09' } })
conferir('todas em aberto: sai dez, jan e fev, para depois da última paga',
  planoDeExclusao(jan, lista, fixa, 'todas'), { apagar: ['dez', 'jan', 'fev'], recorrencia: { id: 'r1', fim: '2027-03-10' } })
conferir('não mexe em parcela de outra conta fixa',
  planoDeExclusao(dez, lista, fixa, 'todas').apagar.includes('outra'), false)

const pagaJan = { ...jan, pago_em: '2027-01-10' }
conferir('conta já paga sai junto quando é ela a escolhida',
  planoDeExclusao(pagaJan, lista.map((l) => (l.id === 'jan' ? pagaJan : l)), fixa, 'proximas').apagar, ['jan', 'fev'])

const soAbertas = [p('a', '2026-12-10'), p('b', '2027-01-10')]
conferir('não sobrou nenhuma: a conta fixa sai junto',
  planoDeExclusao(soAbertas[0], soAbertas, { id: 'r1', inicio: '2026-12-10', fim: null }, 'proximas'),
  { apagar: ['a', 'b'], recorrencia: { id: 'r1', apagar: true } })
conferir('primeira parcela com uma paga depois: desativa (fim não pode ficar antes do início)',
  planoDeExclusao(soAbertas[0], [...soAbertas, p('c', '2027-02-10', '2027-01-05')], { id: 'r1', inicio: '2026-12-10', fim: null }, 'proximas'),
  { apagar: ['a', 'b'], recorrencia: { id: 'r1', ativa: false } })
conferir('fim que já era antes não muda',
  planoDeExclusao(jan, lista, { ...fixa, fim: '2026-12-31' }, 'proximas').recorrencia, null)

// ---------- Repetição no lançamento novo ----------
conferir('quatro repetições: única, despesa fixa, recorrente, parcelada', REPETICOES.map((r) => r.chave), ['unica', 'fixa', 'recorrente', 'parcelada'])
conferir('receita não tem despesa fixa', repeticoesPara('receita').map((r) => r.chave), ['unica', 'recorrente', 'parcelada'])
conferir('tipo da conta fixa', [tipoDaContaFixa({ parcelas: 3 }), tipoDaContaFixa({ custo_fixo: true }), tipoDaContaFixa({ custo_fixo: false })], ['Parcelada', 'Despesa fixa', 'Recorrente'])
conferir('parcela 1 é o próprio vencimento', vencimentoDaParcela('2026-12-10', 1), '2026-12-10')
conferir('parcela 10 de dezembro cai em setembro do ano que vem', vencimentoDaParcela('2026-12-10', 10), '2027-09-10')
conferir('dia 31 em fevereiro cai no último dia', vencimentoDaParcela('2027-01-31', 2), '2027-02-28')
conferir('única e recorrente não pedem parcelas', [faltaNaRepeticao('unica', ''), faltaNaRepeticao('recorrente', '')], [null, null])
conferir('parcelada pede de 2 a 120', [faltaNaRepeticao('parcelada', '1'), faltaNaRepeticao('parcelada', '2.5'), faltaNaRepeticao('parcelada', '10')],
  ['Escolha de 2 a 120 parcelas.', 'Escolha de 2 a 120 parcelas.', null])
const novo = { tipo: 'despesa', descricao: 'Saveiro TESTE', valor: 1000, vencimento: '2026-12-10', categoria_id: 'c', centro_id: null, contato_id: 'f', conta_id: 'b', pago_em: null }
conferir('recorrente vira conta fixa sem fim', contaFixaDoLancamento(novo, 'recorrente', ''),
  { tipo: 'despesa', descricao: 'Saveiro TESTE', valor: 1000, dia: 10, inicio: '2026-12-10', fim: null, parcelas: null, categoria_id: 'c', centro_id: null, contato_id: 'f', conta_id: 'b', custo_fixo: false })
conferir('despesa fixa vira conta fixa marcada como custo fixo', [contaFixaDoLancamento(novo, 'fixa', '').custo_fixo, contaFixaDoLancamento(novo, 'fixa', '').fim, contaFixaDoLancamento({ ...novo, tipo: 'receita' }, 'fixa', '').custo_fixo], [true, null, false])
conferir('rótulo da despesa fixa', rotuloRepeticao({ recorrencia_id: 'r1', vencimento: '2026-12-10' }, { id: 'r1', inicio: '2026-12-10', fim: null, parcelas: null, custo_fixo: true }), 'Despesa fixa')
conferir('parcelada em 10 termina na 10ª', contaFixaDoLancamento(novo, 'parcelada', '10').fim, '2027-09-10')
conferir('parcelada guarda quantas são', contaFixaDoLancamento(novo, 'parcelada', '10').parcelas, 10)
const r10 = { id: 'r1', inicio: '2026-12-10', fim: '2027-09-10', parcelas: 10 }
conferir('número da parcela', [numeroDaParcela({ recorrencia_id: 'r1', vencimento: '2026-12-10' }, r10), numeroDaParcela({ recorrencia_id: 'r1', vencimento: '2027-09-10' }, r10)],
  [{ n: 1, total: 10 }, { n: 10, total: 10 }])
conferir('recorrente (sem fim) não tem número', numeroDaParcela({ recorrencia_id: 'r1', vencimento: '2026-12-10' }, { id: 'r1', inicio: '2026-12-10', fim: null }), null)
conferir('rótulo na lista', [rotuloRepeticao({ recorrencia_id: 'r1', vencimento: '2027-02-10' }, r10), rotuloRepeticao({ recorrencia_id: 'r1', vencimento: '2027-02-10' }, { id: 'r1', inicio: '2026-12-10', fim: null }), rotuloRepeticao({ recorrencia_id: null }, null)],
  ['Parcela 3/10', 'Recorrente', ''])

// A numeração não muda quando o fim muda numa exclusão ("esta e as próximas" a partir da 4ª).
const r10Cortada = { ...r10, fim: '2027-02-09' }
conferir('depois de excluir as próximas, a 3ª continua 3/10', rotuloRepeticao({ recorrencia_id: 'r1', vencimento: '2027-02-10' }, r10Cortada), 'Parcela 3/10')
conferir('parcela paga depois do novo fim continua numerada', rotuloRepeticao({ recorrencia_id: 'r1', vencimento: '2027-05-10' }, r10Cortada), 'Parcela 6/10')
conferir('recorrente com fim (parou de repetir) continua "Recorrente"', rotuloRepeticao({ recorrencia_id: 'r1', vencimento: '2026-12-10' }, { id: 'r1', inicio: '2026-12-10', fim: '2027-01-09', parcelas: null }), 'Recorrente')

// ---------- Pergunta e escolhas de exclusão ----------
const conta = { id: 'x', descricao: 'Saveiro', recorrencia_id: 'r1', vencimento: '2027-02-10' }
conferir('parcelada: escolhas falam em parcela', escolhasDeExclusao(conta, r10)[0].nome, 'Excluir apenas esta parcela')
conferir('recorrente: escolhas falam em mês', escolhasDeExclusao(conta, { id: 'r1', inicio: '2026-12-10', parcelas: null })[0].nome, 'Excluir apenas este mês')
conferir('avulsa ou sem a conta fixa: sem escolhas', [escolhasDeExclusao({ ...conta, recorrencia_id: null }, r10), escolhasDeExclusao(conta, null)], [null, null])
conferir('pergunta da parcelada', perguntaDeExclusao(conta, r10), '"Saveiro" é a parcela 3 de 10. O que você gostaria de fazer?')
conferir('pergunta da recorrente', perguntaDeExclusao(conta, { id: 'r1', inicio: '2026-12-10', parcelas: null }), '"Saveiro" se repete todo mês (conta fixa). O que você gostaria de fazer?')
conferir('pergunta da avulsa', perguntaDeExclusao({ ...conta, recorrencia_id: null }, null), 'Excluir "Saveiro"? Não dá para desfazer.')
conferir('acha a conta fixa da conta', [fixaDaConta(conta, [r10])?.id, fixaDaConta({ recorrencia_id: null }, [r10]), fixaDaConta(conta, [])], ['r1', null, null])

// ---------- Lançamento novo ----------
conferir('só o lançamento novo repete', [repeteNoLancamento(null, 'parcelada'), repeteNoLancamento(null, 'unica'), repeteNoLancamento(conta, 'parcelada')], [true, false, false])
conferir('total em centavos inteiros', [totalDasParcelas('0.1', 3), totalDasParcelas('33.33', 3)], [0.3, 99.99])
conferir('mês marcado como já criado', mesJaCriado('2027-03-31'), '2027-03-01')
conferir('mensagens honestas', [
  mensagemDoLancamento({ conta: null, repeticao: 'parcelada', parcelas: '4', receita: false }),
  mensagemDoLancamento({ conta: null, repeticao: 'recorrente', receita: true }),
  mensagemDoLancamento({ conta: null, repeticao: 'unica', receita: false }),
  mensagemDoLancamento({ conta, repeticao: 'unica', receita: false }),
], ['Despesa em 4 parcelas criada. As próximas parcelas aparecem mês a mês.', 'Receita recorrente criada.', 'Despesa criada.', 'Despesa salva.'])

// ---------- Conta que já existe vira recorrente ou parcelada ----------
const avulsa = { id: 'x', tipo: 'despesa', descricao: 'Saveiro TESTE', valor: 1000, vencimento: '2026-12-10', categoria_id: 'c', centro_id: null, contato_id: 'f', recorrencia_id: null }
conferir('avulsa que já existe pode escolher a repetição; a de conta fixa não',
  [podeEscolherRepeticao(avulsa), podeEscolherRepeticao(conta), podeEscolherRepeticao(null), repeteNoLancamento(avulsa, 'recorrente'), repeteNoLancamento(avulsa, 'unica')],
  [true, false, true, true, false])
const p3 = contaFixaDoLancamento(avulsa, 'parcelada', '10', '3')
conferir('3ª de 10: começa dois meses antes e termina na 10ª', [p3.inicio, p3.fim, p3.parcelas, p3.dia], ['2026-10-10', '2027-07-10', 10, 10])
conferir('e ela aparece como "Parcela 3/10"', rotuloRepeticao({ recorrencia_id: 'r9', vencimento: '2026-12-10' }, { id: 'r9', ...p3 }), 'Parcela 3/10')
conferir('a próxima, "Parcela 4/10"', rotuloRepeticao({ recorrencia_id: 'r9', vencimento: '2027-01-10' }, { id: 'r9', ...p3 }), 'Parcela 4/10')
conferir('dia 31 em março, 2ª de 3: começa no último dia de fevereiro',
  contaFixaDoLancamento({ ...avulsa, vencimento: '2027-03-31' }, 'parcelada', '3', '2').inicio, '2027-02-28')
conferir('dia 31: a 3ª parcela (abril) não fica de fora', contaFixaDoLancamento({ ...avulsa, vencimento: '2027-03-31' }, 'parcelada', '3', '2').fim, '2027-04-30')
conferir('recorrente começa nela mesma', contaFixaDoLancamento(avulsa, 'recorrente', '', '1').inicio, '2026-12-10')
conferir('parcela fora do total é recusada', [faltaNaRepeticao('parcelada', '10', '11'), faltaNaRepeticao('parcelada', '10', '0'), faltaNaRepeticao('parcelada', '10', '10')],
  ['Esta parcela tem que ser um número de 1 a 10.', 'Esta parcela tem que ser um número de 1 a 10.', null])
conferir('resumo da conversão', [
  resumoDaConversao(avulsa, 'parcelada', '10', '3'),
  resumoDaConversao(avulsa, 'parcelada', '10', '9'),
  resumoDaConversao(avulsa, 'parcelada', '10', '10'),
  resumoDaConversao(avulsa, 'recorrente'),
], [
  'Faltam 7 parcelas: de 10/01/2027 a 10/07/2027. As anteriores não são criadas.',
  'Falta 1 parcela, em 10/01/2027. As anteriores não são criadas.',
  'Esta é a última parcela (10 de 10). Nenhuma outra será criada.',
  'A partir desta conta, ela se repete todo dia 10. Os próximos meses aparecem sozinhos.',
])
conferir('mensagem da conversão', [
  mensagemDoLancamento({ conta: avulsa, repeticao: 'parcelada', parcelas: '10', numero: '3', receita: false }),
  mensagemDoLancamento({ conta: avulsa, repeticao: 'recorrente', receita: false }),
], ['Despesa salva como parcela 3 de 10.', 'Despesa agora é recorrente.'])

const base = { contas_bancarias: [{ id: 'b1', nome: 'SICOOB' }], contatos: [{ id: 'c1', nome: 'Teresa' }] }
conferir('quem aparece: despesa mostra a conta bancária; receita, o cliente', [
  nomeDeQuem({ tipo: 'despesa', conta_id: 'b1', contato_id: 'c1' }, base),
  nomeDeQuem({ tipo: 'receita', conta_id: 'b1', contato_id: 'c1' }, base),
  nomeDeQuem({ tipo: 'despesa', conta_id: null }, base) ?? null,
], ['SICOOB', 'Teresa', null])

console.log(`${ok === tot ? '✓' : '✗'} parcelas: ${ok}/${tot}`)
process.exit(ok === tot ? 0 : 1)

