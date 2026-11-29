// Compras: o quadro de concorrência da sócia (28/11/2026).
// A cotação tem uma lista de itens (material, unidade, quantidade). Cada fornecedor tem o PDF da
// proposta da loja anexado e, digitados pela sócia olhando o PDF: o valor unitário de cada item,
// frete, prazo de entrega, pagamento e observação. O app monta o quadro item × fornecedor, gera o
// PDF do quadro e o cliente escolhe UMA loja para a cotação toda.
import { lerNumero } from './lancamentos.js'

export const STATUS_COTACAO = ['Em cotação', 'Aguardando cliente', 'Escolhido', 'Comprado']

// O próximo passo de cada situação, para o botão do sócio.
export const PROXIMO_PASSO = {
  'Em cotação': { status: 'Aguardando cliente', rotulo: 'Enviar ao cliente' },
  'Aguardando cliente': { status: 'Escolhido', rotulo: 'Marcar o escolhido' },
  Escolhido: { status: 'Comprado', rotulo: 'Marcar como comprado' },
}

export const arred = (v) => Math.round((v ?? 0) * 100) / 100
const vazio = (x) => String(x ?? '').trim() === ''

// Itens da cotação. Linha toda vazia é ignorada. Devolve { erro } ou { itens }.
export function conferirItens(itens = []) {
  const preenchidos = itens.filter((i) => !vazio(i.descricao) || !vazio(i.quantidade) || !vazio(i.unidade))
  if (preenchidos.length === 0) return { erro: 'Coloque pelo menos um item (ex.: Porcelanato 60×60, m², 70).' }
  const prontos = []
  for (const [n, i] of preenchidos.entries()) {
    if (vazio(i.descricao)) return { erro: `Item ${n + 1}: falta a descrição.` }
    const q = typeof i.quantidade === 'number' ? i.quantidade : lerNumero(i.quantidade)
    if (q === null || Number.isNaN(q) || q <= 0) return { erro: `Item ${n + 1} (${i.descricao.trim()}): coloque a quantidade.` }
    prontos.push({ ...(i.id ? { id: i.id } : {}), descricao: i.descricao.trim(), unidade: vazio(i.unidade) ? null : i.unidade.trim(), quantidade: q, ordem: n })
  }
  return { itens: prontos }
}

// Título e itens de uma cotação nova.
export function conferirCotacao({ titulo, itens = [] }) {
  if (!titulo || titulo.trim().length < 3) return { erro: 'Diga o que está sendo cotado (ex.: Revestimentos dos banheiros).' }
  return conferirItens(itens)
}

// Um fornecedor. precos = { item_id: valor unitário digitado } (vazio = a loja não cotou o item).
// Devolve { erro } ou { fornecedor, prazo, condicoes, frete, observacao, precos: [{ item_id, valor_unitario }], valor }.
export function conferirFornecedor(dados, itens = []) {
  if (vazio(dados.fornecedor)) return { erro: 'Digite o nome da loja.' }
  const frete = vazio(dados.frete) ? 0 : lerNumero(dados.frete)
  if (frete === null || Number.isNaN(frete) || frete < 0) return { erro: 'Frete inválido. Deixe vazio se não tiver.' }
  const precos = []
  for (const i of itens) {
    const texto = dados.precos?.[i.id]
    if (vazio(texto)) continue
    const v = typeof texto === 'number' ? texto : lerNumero(texto)
    if (v === null || Number.isNaN(v) || v < 0) return { erro: `${i.descricao}: valor unitário inválido.` }
    precos.push({ item_id: i.id, valor_unitario: arred(v) })
  }
  if (itens.length > 0 && precos.length === 0) return { erro: 'Coloque o valor unitário de pelo menos um item.' }
  const subtotal = arred(precos.reduce((s, p) => s + p.valor_unitario * Number(itens.find((i) => i.id === p.item_id).quantidade), 0))
  return {
    fornecedor: dados.fornecedor.trim(), prazo: vazio(dados.prazo) ? null : dados.prazo.trim(),
    condicoes: vazio(dados.condicoes) ? null : dados.condicoes.trim(), observacao: vazio(dados.observacao) ? null : dados.observacao.trim(),
    frete: arred(frete), precos, valor: arred(subtotal + frete),
  }
}

// O quadro: uma linha por item, uma coluna por fornecedor, e o rodapé com subtotal, frete e total.
// cotacao = { itens: [{ id, descricao, unidade, quantidade }], propostas: [{ id, fornecedor, valor, frete, precos: { item_id: unit } }] }
export function montarQuadro(cotacao) {
  const itens = cotacao.itens ?? []
  const propostas = cotacao.propostas ?? []
  const linhas = itens.map((i) => {
    const celulas = propostas.map((p) => {
      const unit = p.precos?.[i.id]
      return unit === undefined || unit === null ? { propostaId: p.id, unit: null, total: null } : { propostaId: p.id, unit, total: arred(unit * i.quantidade) }
    })
    const cotados = celulas.filter((c) => c.total !== null)
    const menor = cotados.length > 1 ? Math.min(...cotados.map((c) => c.total)) : null
    return { item: i, celulas: celulas.map((c) => ({ ...c, menor: menor !== null && c.total === menor })) }
  })
  const fornecedores = propostas.map((p, k) => {
    const faltam = itens.length ? linhas.filter((l) => l.celulas[k].total === null).length : 0
    const subtotal = itens.length ? arred(linhas.reduce((s, l) => s + (l.celulas[k].total ?? 0), 0)) : arred(Number(p.valor) - Number(p.frete ?? 0))
    return { ...p, subtotal, frete: arred(p.frete ?? 0), total: arred(subtotal + Number(p.frete ?? 0)), faltam }
  })
  const completos = fornecedores.filter((f) => f.faltam === 0)
  const menorTotal = completos.length > 1 ? Math.min(...completos.map((f) => f.total)) : null
  return {
    linhas,
    fornecedores: fornecedores.map((f) => ({ ...f, menor: menorTotal !== null && f.faltam === 0 && f.total === menorTotal })),
    semItens: itens.length === 0,
  }
}
