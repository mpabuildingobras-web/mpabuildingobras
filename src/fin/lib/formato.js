// Formatação para a tela.

// Dinheiro sempre do mesmo jeito, com centavos: R$ 40.994,45 (pedido dela em 06/12/2026).
const reaisFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const reais = (v) => reaisFmt.format(Number(v) || 0)

// Campo de valor: ela digita do jeito de sempre, com ponto e vírgula (pedido dela em 06/12/2026).
// "450.000" e "450000" -> 450000; "40.994,45" -> 40994.45; "R$ 1.200,5" -> 1200.5.
// Ponto seguido de 1 ou 2 números no fim, sem vírgula, é centavo ("40994.45").
// Sem nenhum número, fica vazio (''). Teto: R$ 9.999.999.999,99.
export function valorDigitado(texto) {
  let t = String(texto ?? '').replace(/[^\d.,]/g, '')
  if (!/\d/.test(t)) return ''
  if (!t.includes(',') && /\.\d{1,2}$/.test(t)) t = t.replace(/\.(?=\d{1,2}$)/, ',')
  const [inteiro, centavos = ''] = t.replace(/\./g, '').split(',')
  const n = Number(`${inteiro || '0'}.${centavos.replace(/,/g, '').slice(0, 2) || '0'}`)
  return Math.min(n, 9999999999.99)
}
export const mostrarValor = (valor) => (valor === '' || valor === null || valor === undefined ? '' : reais(valor))

export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

// Link de WhatsApp a partir de qualquer jeito de escrever o telefone.
export function linkWhatsApp(telefone) {
  let n = String(telefone ?? '').replace(/\D/g, '')
  if (!n) return null
  if (n.length <= 11) n = `55${n}`
  return `https://wa.me/${n}`
}
