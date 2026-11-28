// Compras: o quadro de concorrência. O sócio monta a cotação com as propostas dos fornecedores,
// envia ao cliente, o cliente aprova num comentário e o sócio marca o escolhido e depois comprado.
import { lerNumero } from './lancamentos.js'

export const STATUS_COTACAO = ['Em cotação', 'Aguardando cliente', 'Escolhido', 'Comprado']

// O próximo passo de cada situação, para o botão do sócio.
export const PROXIMO_PASSO = {
  'Em cotação': { status: 'Aguardando cliente', rotulo: 'Enviar ao cliente' },
  'Aguardando cliente': { status: 'Escolhido', rotulo: 'Marcar o escolhido' },
  Escolhido: { status: 'Comprado', rotulo: 'Marcar como comprado' },
}

// Confere o título e as propostas preenchidas (linha toda vazia é ignorada).
// Devolve { erro } ou { propostas } prontas para gravar: { fornecedor, valor, prazo, condicoes }.
export function conferirCotacao({ titulo, propostas = [] }) {
  if (!titulo || titulo.trim().length < 3) return { erro: 'Diga o que está sendo cotado (ex.: Porcelanato piso, 70 m²).' }
  const preenchidas = propostas.filter((p) => [p.fornecedor, p.valor, p.prazo, p.condicoes].some((x) => String(x ?? '').trim()))
  if (preenchidas.length === 0) return { erro: 'Coloque pelo menos uma proposta.' }
  const prontas = []
  for (const [i, p] of preenchidas.entries()) {
    const n = i + 1
    if (!p.fornecedor || !p.fornecedor.trim()) return { erro: `Proposta ${n}: falta o fornecedor.` }
    const valor = typeof p.valor === 'number' ? p.valor : lerNumero(p.valor)
    if (valor === null || Number.isNaN(valor) || valor < 0) return { erro: `Proposta ${n}: valor inválido.` }
    prontas.push({ fornecedor: p.fornecedor.trim(), valor: Math.round(valor * 100) / 100, prazo: p.prazo?.trim() || null, condicoes: p.condicoes?.trim() || null })
  }
  const nomes = prontas.map((p) => p.fornecedor.toLowerCase())
  if (new Set(nomes).size !== nomes.length) return { erro: 'Há dois fornecedores com o mesmo nome.' }
  return { propostas: prontas }
}
