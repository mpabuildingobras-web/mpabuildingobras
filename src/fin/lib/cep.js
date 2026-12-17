// CEP do cliente: regras puras (testadas em tests/cep.mjs). A busca no ViaCEP fica em dados.js.

// Só os 8 números ("06700-000" -> "06700000"). Fora disso, null.
export function limparCep(texto) {
  const numeros = String(texto ?? '').replace(/\D/g, '')
  return numeros.length === 8 ? numeros : null
}

// "06700000" -> "06700-000" (enquanto digita, mostra do jeito que der).
export function mostrarCep(texto) {
  const n = String(texto ?? '').replace(/\D/g, '').slice(0, 8)
  return n.length > 5 ? `${n.slice(0, 5)}-${n.slice(5)}` : n
}

// O que o CEP preenche no cadastro. A rua vem com ", " no fim para ela digitar o número.
// O bairro não aparece na tela, mas fica guardado: é o que o cartão do funil mostra.
export function camposDoCep(resposta) {
  if (!resposta || resposta.erro) return null
  return {
    endereco: resposta.logradouro ? `${resposta.logradouro}, ` : '',
    bairro: resposta.bairro || '',
    cidade: resposta.localidade || '',
  }
}

// Erro de CEP antes de ir para o banco (o banco também recusa, mas com mensagem genérica).
export const faltaNoCep = (texto) => (String(texto ?? '').trim() && !limparCep(texto) ? 'O CEP precisa ter 8 números.' : null)
