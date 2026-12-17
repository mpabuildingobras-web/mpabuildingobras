// Recibo de pagamento do prestador: um por conta paga, em PDF, para ela mandar para assinatura online.
import { dataBR, nomeSoDoMes } from './datas.js'
import { reais } from './formato.js'
import { centavos } from './financeiro.js'
import { A4, infoJpeg, larguraTexto, montarPdf, quebrarLinhas } from './pdf.js'

// Quem paga: sai em todo recibo (dados passados por ela em 08/12/2026).
// A imagem da assinatura não fica aqui: está na tabela `empresa` do banco (veja lerAssinatura() em dados.js).
export const EMPRESA = {
  nome: 'MPA BUILDING GESTÃO DE OBRAS',
  documento: '61.776.826/0001-31',
  cidade: 'Campinas/SP',
}

// ---------- Valor por extenso ----------

const UNIDADES = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze',
  'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

// 0 a 999 por extenso ("cento e vinte e três"; 100 é "cem").
function ate999(n) {
  if (n === 100) return 'cem'
  const partes = []
  const c = Math.floor(n / 100)
  const resto = n % 100
  if (c) partes.push(CENTENAS[c])
  if (resto < 20) { if (resto) partes.push(UNIDADES[resto]) } else {
    partes.push(DEZENAS[Math.floor(resto / 10)])
    if (resto % 10) partes.push(UNIDADES[resto % 10])
  }
  return partes.join(' e ')
}

// Inteiro por extenso, até bilhões: 1.234.567 → "um milhão duzentos e trinta e quatro mil quinhentos e sessenta e sete".
// Um grupo menor que 100 ou de centena redonda entra com "e": "mil e cem", "dois mil e cinco", "um milhão e quinhentos mil".
function inteiroPorExtenso(n) {
  if (n === 0) return 'zero'
  const nomes = [['bilhão', 'bilhões'], ['milhão', 'milhões'], ['mil', 'mil'], null]
  const grupos = [Math.floor(n / 1e9) % 1000, Math.floor(n / 1e6) % 1000, Math.floor(n / 1e3) % 1000, n % 1000]
  let txt = ''
  grupos.forEach((v, i) => {
    if (!v) return
    const nome = nomes[i]
    const parte = !nome ? ate999(v) : i === 2 && v === 1 ? 'mil' : `${ate999(v)} ${v === 1 ? nome[0] : nome[1]}`
    if (txt) txt += v < 100 || v % 100 === 0 ? ' e ' : ' '
    txt += parte
  })
  return txt
}

// R$ por extenso: 1234.5 → "mil duzentos e trinta e quatro reais e cinquenta centavos".
// "um milhão de reais" (com "de" quando termina em milhão/bilhão redondo).
export function reaisPorExtenso(valor) {
  const total = centavos(valor)
  const inteiro = Math.floor(total / 100)
  const cent = total % 100
  const partes = []
  if (inteiro) {
    const txt = inteiroPorExtenso(inteiro)
    const de = inteiro >= 1e6 && inteiro % 1e6 === 0 ? ' de' : ''
    partes.push(`${txt}${de} ${inteiro === 1 ? 'real' : 'reais'}`)
  }
  if (cent) partes.push(`${ate999(cent)} ${cent === 1 ? 'centavo' : 'centavos'}`)
  return partes.length ? partes.join(' e ') : 'zero reais'
}

// ---------- CPF / CNPJ ----------

const numeros = (doc) => String(doc ?? '').replace(/\D/g, '')

// Mostra formatado: 11 números viram CPF (000.000.000-00), 14 viram CNPJ (00.000.000/0000-00).
// Qualquer outra coisa fica como foi digitada.
export function formatarDocumento(doc) {
  const n = numeros(doc)
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return String(doc ?? '').trim()
}

// "CPF", "CNPJ" ou null (quando não tem 11 nem 14 números).
export function tipoDocumento(doc) {
  const n = numeros(doc).length
  return n === 11 ? 'CPF' : n === 14 ? 'CNPJ' : null
}

// ---------- O recibo ----------

// O botão "Recibo" só aparece em conta a pagar já paga.
export const temRecibo = (conta) => conta.tipo === 'despesa' && !!conta.pago_em

// O que falta para gerar o recibo (null = pode gerar).
export function faltaNoRecibo({ conta, nome, documento, referente }) {
  if (conta.tipo !== 'despesa') return 'Recibo só para conta a pagar.'
  if (!conta.pago_em) return 'Marque a conta como paga antes de gerar o recibo.'
  if (!(Number(conta.valor) > 0)) return 'A conta está sem valor.'
  if (!String(nome ?? '').trim()) return 'Escreva o nome de quem recebeu.'
  if (!String(documento ?? '').trim()) return 'Escreva o CPF ou CNPJ de quem recebeu.'
  if (!tipoDocumento(documento)) return 'O CPF tem 11 números e o CNPJ tem 14. Confira o que foi digitado.'
  if (!String(referente ?? '').trim()) return 'Escreva a que se refere o pagamento.'
  return null
}

// O CPF/CNPJ do recibo vai para o cadastro do fornecedor quando mudou (null = nada a salvar).
export function documentoParaSalvar(contato, documento) {
  if (!contato) return null
  const doc = formatarDocumento(documento)
  return (contato.documento ?? '') === doc ? null : { ...contato, documento: doc }
}

const dataPorExtenso = (iso) => `${Number(iso.slice(8, 10))} de ${nomeSoDoMes(iso)} de ${iso.slice(0, 4)}`

// Os pedaços do recibo, prontos para o PDF. `referente` é o texto "referente a ..." (ela pode ajustar).
export function textoDoRecibo({ conta, nome, documento, referente, empresa = EMPRESA }) {
  const valor = reais(conta.valor).replace(/\s/g, ' ')
  const pagador = tipoDocumento(empresa.documento) ? `${empresa.nome}, CNPJ ${formatarDocumento(empresa.documento)}` : empresa.nome
  const quem = `${String(nome).trim()}, ${tipoDocumento(documento)} ${formatarDocumento(documento)}`
  return {
    titulo: 'RECIBO DE PAGAMENTO',
    valor,
    paragrafos: [
      `Eu, ${quem}, declaro que recebi de ${pagador} a importância de ${valor} (${reaisPorExtenso(conta.valor)}), em ${dataBR(conta.pago_em)}, referente a ${String(referente).trim()}.`,
      'Para clareza, firmo o presente recibo, dando plena e geral quitação do valor acima.',
    ],
    local: `${empresa.cidade ? `${empresa.cidade}, ` : ''}${dataPorExtenso(conta.pago_em)}.`,
    assinatura: [String(nome).trim(), `${tipoDocumento(documento)}: ${formatarDocumento(documento)}`],
    pagador: [empresa.nome, ...(tipoDocumento(empresa.documento) ? [`CNPJ: ${formatarDocumento(empresa.documento)}`] : [])],
  }
}

// Nome do arquivo: "Recibo - Fulano - 2026-12-08.pdf" (sem caracteres que o Windows recusa).
export const nomeDoArquivo = (nome, data) => `Recibo - ${String(nome).trim().replace(/[\\/:*?"<>|]/g, '')} - ${data}.pdf`

// ---------- Desenho na folha (A4) ----------

const MARGEM = 72
const CORPO = 12
const ENTRELINHA = 19

const LARGURA_ASSINATURA = 200
const ALTURA_IMAGEM = 95

// Texto embaixo de uma linha de assinatura: a primeira linha em negrito; diminui a letra se não couber.
function legenda(itens, linhas, x, y) {
  for (const [i, texto] of linhas.entries()) {
    let tamanho = i ? 10 : 11
    while (tamanho > 7 && larguraTexto(texto, tamanho, !i) > LARGURA_ASSINATURA + 30) tamanho -= 0.5
    itens.push({ tipo: 'texto', x, y: y - i * 14, texto, tamanho, negrito: !i, alinhar: 'centro' })
  }
}

// Os itens do PDF a partir de textoDoRecibo(): título e valor no alto, o texto, o local e a data, e embaixo
// duas assinaturas lado a lado: a da MPA (com a imagem, quando vier) e a de quem recebeu, em branco para assinar online.
// `jpeg`: bytes da imagem da assinatura da MPA (ou null: fica só a linha).
export function itensDoRecibo(t, { jpeg = null, largura = A4.largura, altura = A4.altura } = {}) {
  const util = largura - 2 * MARGEM
  const itens = []
  let y = altura - MARGEM - 18
  itens.push({ tipo: 'texto', x: MARGEM, y, texto: t.titulo, tamanho: 18, negrito: true })
  itens.push({ tipo: 'texto', x: largura - MARGEM, y, texto: t.valor, tamanho: 16, negrito: true, alinhar: 'dir' })
  y -= 14
  itens.push({ tipo: 'linha', x1: MARGEM, y1: y, x2: largura - MARGEM, y2: y, espessura: 1 })
  y -= 40
  for (const p of t.paragrafos) {
    for (const linha of quebrarLinhas(p, util, CORPO)) {
      itens.push({ tipo: 'texto', x: MARGEM, y, texto: linha, tamanho: CORPO })
      y -= ENTRELINHA
    }
    y -= 10
  }
  y -= 20
  itens.push({ tipo: 'texto', x: largura - MARGEM, y, texto: t.local, tamanho: CORPO, alinhar: 'dir' })
  y -= ALTURA_IMAGEM + 30
  const esquerda = MARGEM + util / 4
  const direita = largura - MARGEM - util / 4
  const info = jpeg && infoJpeg(jpeg)
  if (info) {
    const w = (ALTURA_IMAGEM * info.larguraPx) / info.alturaPx
    itens.push({ tipo: 'imagem', x: esquerda - w / 2, y: y + 2, largura: w, altura: ALTURA_IMAGEM, jpeg })
  }
  for (const x of [esquerda, direita]) {
    itens.push({ tipo: 'linha', x1: x - LARGURA_ASSINATURA / 2, y1: y, x2: x + LARGURA_ASSINATURA / 2, y2: y })
  }
  legenda(itens, t.pagador, esquerda, y - 16)
  legenda(itens, t.assinatura, direita, y - 16)
  return itens
}

// O PDF pronto (bytes) de uma conta paga. `assinatura`: bytes JPEG da assinatura da MPA (opcional).
export const pdfDoRecibo = ({ assinatura = null, ...dados }) => {
  const t = textoDoRecibo(dados)
  return montarPdf(itensDoRecibo(t, { jpeg: assinatura }), { titulo: `Recibo - ${t.assinatura[0]}` })
}
