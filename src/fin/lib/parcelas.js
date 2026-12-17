// Excluir uma conta que vem de uma conta fixa: as três escolhas do Falcon (pedido dela em 08/12/2026).
// Fica fora de financeiro.js de propósito: aquele arquivo tem cópia na função de avisos, e isto só serve ao app.
import { dataBR, mudarMes, somarDias } from './datas.js'
import { centavos, diaDoMes, vencimentoNoMes } from './financeiro.js'

export const MODOS_EXCLUSAO = [
  { chave: 'esta', nome: 'Excluir apenas esta parcela', dica: 'As demais parcelas não são alteradas.' },
  { chave: 'proximas', nome: 'Excluir esta e as próximas parcelas ainda não pagas', dica: 'As parcelas anteriores e as já pagas continuam.' },
  { chave: 'todas', nome: 'Excluir todas as parcelas ainda não pagas', dica: 'As parcelas já pagas continuam.' },
]
// Na recorrente (sem número de parcelas) as mesmas escolhas falam em "meses".
const MODOS_EXCLUSAO_RECORRENTE = [
  { chave: 'esta', nome: 'Excluir apenas este mês', dica: 'Os outros meses não são alterados.' },
  { chave: 'proximas', nome: 'Excluir este e os próximos meses ainda não pagos', dica: 'A conta para de se repetir. Os meses anteriores e os já pagos continuam.' },
  { chave: 'todas', nome: 'Excluir todos os meses ainda não pagos', dica: 'A conta para de se repetir. Os meses já pagos continuam.' },
]

// A pergunta de escolha só aparece para conta que vem de conta fixa.
export const temParcelas = (conta) => Boolean(conta?.recorrencia_id)

// A conta fixa de onde a conta veio (null se avulsa ou se a conta fixa não está na lista).
export const fixaDaConta = (conta, recorrencias) => (conta?.recorrencia_id ? recorrencias.find((r) => r.id === conta.recorrencia_id) ?? null : null)

// As escolhas de exclusão: parcelada fala em parcelas, recorrente em meses; sem a conta fixa, não há escolha.
export const escolhasDeExclusao = (conta, recorrencia) =>
  (!temParcelas(conta) || !recorrencia ? null : recorrencia.parcelas ? MODOS_EXCLUSAO : MODOS_EXCLUSAO_RECORRENTE)

// A pergunta no rodapé, antes de excluir.
export function perguntaDeExclusao(conta, recorrencia) {
  if (!escolhasDeExclusao(conta, recorrencia)) return `Excluir "${conta.descricao}"? Não dá para desfazer.`
  const p = numeroDaParcela(conta, recorrencia)
  return p
    ? `"${conta.descricao}" é a parcela ${p.n} de ${p.total}. O que você gostaria de fazer?`
    : `"${conta.descricao}" se repete todo mês (conta fixa). O que você gostaria de fazer?`
}

// O que fazer no banco para cada escolha. Devolve:
//   apagar: ids dos lançamentos que saem (sempre inclui a própria conta);
//   recorrencia: null (não mexe), { id, fim } (para de criar depois do fim), { id, ativa: false } (para de vez)
//                ou { id, apagar: true } (não sobrou nenhuma parcela: a conta fixa sai junto).
// Mexer na conta fixa é o que impede o app de recriar os próximos meses sozinho.
export function planoDeExclusao(conta, lancamentos, recorrencia, modo) {
  if (modo === 'esta' || !conta.recorrencia_id || !recorrencia) return { apagar: [conta.id], recorrencia: null }

  const irmas = lancamentos.filter((l) => l.recorrencia_id === conta.recorrencia_id)
  const sai = (l) => l.id === conta.id || (!l.pago_em && (modo === 'todas' || l.vencimento >= conta.vencimento))
  const apagar = irmas.filter(sai).map((l) => l.id)
  if (!apagar.includes(conta.id)) apagar.push(conta.id)
  const ficam = irmas.filter((l) => !apagar.includes(l.id))

  if (!ficam.length) return { apagar, recorrencia: { id: recorrencia.id, apagar: true } }

  // "Todas": para depois da última que ficou (uma paga). "Próximas": para na véspera desta.
  const fim = modo === 'todas' ? ficam.map((l) => l.vencimento).sort().at(-1) : somarDias(conta.vencimento, -1)
  if (fim < recorrencia.inicio) return { apagar, recorrencia: { id: recorrencia.id, ativa: false } }
  if (recorrencia.fim && recorrencia.fim <= fim) return { apagar, recorrencia: null }
  return { apagar, recorrencia: { id: recorrencia.id, fim } }
}

// ---------- Repetição no lançamento novo: Única, Recorrente ou Parcelada (como no Falcon) ----------
// Recorrente e parcelada viram uma conta fixa; a parcelada é a conta fixa com fim na última parcela.
// O app cria cada mês sozinho (até o mês que vem), então as parcelas aparecem conforme os meses chegam.

export const REPETICOES = [
  { chave: 'unica', nome: 'Única' },
  { chave: 'fixa', nome: 'Despesa fixa' },
  { chave: 'recorrente', nome: 'Recorrente' },
  { chave: 'parcelada', nome: 'Parcelada' },
]
// Despesa fixa (17/12/2026, pedido da Manuela): é a recorrente que é custo fixo da empresa e entra em
// Metas e caixa. Recorrente que não é custo fixo (ex.: parcela de carro sem fim) não entra. Receita não tem.
export const repeticoesPara = (tipo) => (tipo === 'despesa' ? REPETICOES : REPETICOES.filter((r) => r.chave !== 'fixa'))
export const tipoDaContaFixa = (r) => (r?.parcelas ? 'Parcelada' : r?.custo_fixo ? 'Despesa fixa' : 'Recorrente')
export const MAX_PARCELAS = 120

// Vencimento da parcela `n` (a 1ª é o próprio vencimento); dia 31 em mês de 30 cai no dia 30.
export const vencimentoDaParcela = (primeiro, n) => vencimentoNoMes(diaDoMes(primeiro), mudarMes(primeiro.slice(0, 7), n - 1))

// `numero`: qual parcela é esta conta (1 no lançamento novo; na conta que já existe, ela diz "esta é a 3 de 10").
export function faltaNaRepeticao(repeticao, parcelas, numero = 1) {
  if (repeticao !== 'parcelada') return null
  const total = Number(parcelas)
  if (!(Number.isInteger(total) && total >= 2 && total <= MAX_PARCELAS)) return `Escolha de 2 a ${MAX_PARCELAS} parcelas.`
  const n = Number(numero)
  return Number.isInteger(n) && n >= 1 && n <= total ? null : `Esta parcela tem que ser um número de 1 a ${total}.`
}

// Pode escolher a repetição o lançamento novo e a conta avulsa que já existe (ela vira recorrente ou parcelada);
// a conta que já vem de uma conta fixa fica como está.
export const repeteNoLancamento = (conta, repeticao) => repeticao !== 'unica' && !conta?.recorrencia_id
export const podeEscolherRepeticao = (conta) => !conta?.recorrencia_id

// A conta fixa que nasce do lançamento. `contato_id` já resolvido (o novo já cadastrado).
// `parcelas` guarda quantas são: a numeração "3/10" não muda quando o `fim` muda numa exclusão.
// `numero`: qual parcela é esta conta. Na conta que já existe e é a 3ª de 10, a conta fixa começa dois meses
// antes (assim ela fica "Parcela 3/10") e termina na 10ª.
export function contaFixaDoLancamento(c, repeticao, parcelas, numero = 1) {
  const parcelada = repeticao === 'parcelada'
  const inicio = parcelada ? vencimentoDaParcela(c.vencimento, 2 - Number(numero)) : c.vencimento
  return {
    tipo: c.tipo, descricao: c.descricao, valor: c.valor, dia: diaDoMes(c.vencimento), inicio,
    // O fim sai da própria conta (e não do início): no dia 31, o início pode ter caído no dia 28 de fevereiro.
    fim: parcelada ? vencimentoDaParcela(c.vencimento, Number(parcelas) - Number(numero) + 1) : null,
    parcelas: parcelada ? Number(parcelas) : null,
    categoria_id: c.categoria_id, centro_id: c.centro_id, contato_id: c.contato_id, conta_id: c.conta_id ?? null,
    custo_fixo: repeticao === 'fixa' && c.tipo === 'despesa',
  }
}

// Dica embaixo da Repetição quando a conta já existe: o que vai acontecer com os próximos meses.
export function resumoDaConversao(c, repeticao, parcelas, numero) {
  if (repeticao === 'recorrente' || repeticao === 'fixa') return `A partir desta conta, ela se repete todo dia ${diaDoMes(c.vencimento) ?? '—'}. Os próximos meses aparecem sozinhos.`
  if (repeticao !== 'parcelada' || faltaNaRepeticao('parcelada', parcelas, numero)) return 'Diga qual parcela é esta e quantas são no total.'
  const faltam = Number(parcelas) - Number(numero)
  if (faltam === 0) return `Esta é a última parcela (${numero} de ${parcelas}). Nenhuma outra será criada.`
  if (faltam === 1) return `Falta 1 parcela, em ${dataBR(vencimentoDaParcela(c.vencimento, 2))}. As anteriores não são criadas.`
  return `Faltam ${faltam} parcelas: de ${dataBR(vencimentoDaParcela(c.vencimento, 2))} a ${dataBR(vencimentoDaParcela(c.vencimento, faltam + 1))}. As anteriores não são criadas.`
}

// A marca `gerada_ate` ('AAAA-MM-01') do mês da primeira parcela, gravada quando ela já nasce paga.
export const mesJaCriado = (inicio) => `${inicio.slice(0, 7)}-01`

// Total da parcelada, somado em centavos inteiros.
export const totalDasParcelas = (valor, parcelas) => (centavos(valor) * Number(parcelas)) / 100

// Aviso depois de salvar o lançamento novo. A parcelada não nasce inteira: o app cria cada mês até o mês que vem.
export function mensagemDoLancamento({ conta, repeticao, parcelas, numero, receita }) {
  const nome = receita ? 'Receita' : 'Despesa'
  if (conta && repeteNoLancamento(conta, repeticao)) {
    if (repeticao === 'fixa') return `${nome} agora é despesa fixa e entra em Metas e caixa.`
    return repeticao === 'parcelada' ? `${nome} salva como parcela ${numero} de ${parcelas}.` : `${nome} agora é recorrente.`
  }
  if (conta) return `${nome} salva.`
  if (repeticao === 'parcelada') return `${nome} em ${parcelas} parcelas criada. As próximas parcelas aparecem mês a mês.`
  if (repeticao === 'recorrente') return `${nome} recorrente criada.`
  if (repeticao === 'fixa') return 'Despesa fixa criada. Ela já entra em Metas e caixa.'
  return `${nome} criada.`
}

const meses = (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7))

// Número da parcela de uma conta que vem de conta parcelada ({ n, total }); recorrente (sem `parcelas`) é null.
// Conta pelo mês, a partir do início, até o total de parcelas de quando foi criada.
export function numeroDaParcela(lancamento, recorrencia) {
  if (!recorrencia?.parcelas || lancamento?.recorrencia_id !== recorrencia.id) return null
  const total = recorrencia.parcelas
  const n = meses(lancamento.vencimento) - meses(recorrencia.inicio) + 1
  return n >= 1 && n <= total ? { n, total } : null
}

// O que aparece embaixo do nome na lista: "Parcela 3/10", "Recorrente" ou nada.
export function rotuloRepeticao(lancamento, recorrencia) {
  if (!lancamento?.recorrencia_id) return ''
  const p = numeroDaParcela(lancamento, recorrencia)
  return p ? `Parcela ${p.n}/${p.total}` : recorrencia?.custo_fixo ? 'Despesa fixa' : 'Recorrente'
}

// O nome que aparece embaixo da conta: na despesa, a conta bancária de onde sai; na receita, o cliente que pagou.
export function nomeDeQuem(l, { contas_bancarias, contatos }) {
  return l.tipo === 'despesa'
    ? contas_bancarias.find((b) => b.id === l.conta_id)?.nome
    : contatos.find((c) => c.id === l.contato_id)?.nome
}
