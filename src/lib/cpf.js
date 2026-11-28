// Login por CPF (28/11/2026). O Supabase Auth só entra com e-mail ou telefone, então cada CPF vira
// um "e-mail de login" que nunca recebe mensagem: 12345678909@cpf.mpabuilding.com.br.
// A pessoa só digita o CPF; quem converte é o app. A mesma regra está copiada na função do
// servidor (supabase/functions/usuarios/index.ts): mudou aqui, muda lá.
export const DOMINIO_CPF = 'cpf.mpabuilding.com.br'

export const soDigitos = (v) => String(v ?? '').replace(/\D/g, '')

// Os dois dígitos verificadores, como a Receita calcula. Sequências repetidas não valem.
export function cpfValido(v) {
  const c = soDigitos(v)
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false
  const dv = (n) => {
    let soma = 0
    for (let i = 0; i < n; i++) soma += Number(c[i]) * (n + 1 - i)
    const r = (soma * 10) % 11
    return r === 10 ? 0 : r
  }
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10])
}

export const formatarCpf = (v) => {
  const c = soDigitos(v)
  return c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : String(v ?? '')
}

export const emailDoCpf = (v) => `${soDigitos(v)}@${DOMINIO_CPF}`

// O contrário: do e-mail de login volta o CPF; e-mail comum volta null.
export function cpfDoEmail(email) {
  const [antes, depois] = String(email ?? '').toLowerCase().split('@')
  return depois === DOMINIO_CPF && /^\d{11}$/.test(antes) ? antes : null
}

// O que a pessoa digitou no campo "CPF ou e-mail" vira o e-mail que vai ao Supabase.
// Tem @: é e-mail. Senão, se for um CPF válido, vira o e-mail de login. Senão, null.
export function loginParaEmail(digitado) {
  const t = String(digitado ?? '').trim()
  if (t.includes('@')) return t
  return cpfValido(t) ? emailDoCpf(t) : null
}

// Como mostrar o login de alguém na lista: o CPF formatado, ou o e-mail.
export const loginVisivel = (email) => {
  const c = cpfDoEmail(email)
  return c ? `CPF ${formatarCpf(c)}` : email
}
