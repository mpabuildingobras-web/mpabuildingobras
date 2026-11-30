// Regras da porta de entrada. Duas portas: equipe (construtor) e cliente.
// O login de verdade é do Supabase Auth (lib/dados.js); aqui ficam só as regras puras.
// Não existe cadastro aberto: só os sócios criam login, na tela Usuários (docs/permissoes/QUEM-PODE-O-QUE.md).
// Desde 28/11/2026 a pessoa entra com CPF ou e-mail (lib/cpf.js).
import { cpfValido, loginParaEmail } from './cpf.js'

export const TIPOS_ACESSO = ['construtor', 'cliente']

// Quem entra por qual porta.
// A arquiteta do projeto entra pela porta do cliente (30/11/2026).
const PORTA_DO_PERFIL = { socio: 'construtor', auxiliar: 'construtor', cliente: 'cliente', arquiteta: 'cliente' }

const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e ?? '').trim())

// Antes de mandar ao banco: o que dá para conferir na tela. `email` é o campo "CPF ou e-mail".
export function conferirCamposLogin({ email, senha }) {
  const t = String(email ?? '').trim()
  if (!t) return 'Digite o seu CPF.'
  if (t.includes('@') && !emailValido(t)) return 'Digite um e-mail válido.'
  if (!t.includes('@') && !cpfValido(t)) return 'Confira o CPF: os números não batem.'
  if (!senha) return 'Digite a senha.'
  return null
}

// Porta errada: a frase que a pessoa lê. Conta sem perfil (pendente) entra por qualquer porta
// e cai na tela de aguardando.
export function erroDePorta(perfil, porta) {
  if (!perfil || PORTA_DO_PERFIL[perfil] === porta) return null
  return porta === 'construtor'
    ? 'Este acesso é da equipe da obra. Clientes entram em "Acessar como cliente".'
    : 'Este é o portal do cliente. A equipe entra em "Acessar como construtor".'
}

// O que o app faz com a conta: entra, espera a liberação ou mostra que foi bloqueada.
export function estadoDaConta(usuario) {
  if (!usuario) return 'fora'
  if (usuario.situacao === 'bloqueado') return 'bloqueado'
  if (usuario.situacao !== 'ativo' || !usuario.perfil) return 'aguardando'
  return 'dentro'
}

// Usuários de exemplo (só com USAR_MOCK): confere CPF ou e-mail, senha e porta.
export function conferirLogin({ email, senha, porta }, usuarios) {
  const campos = conferirCamposLogin({ email, senha })
  if (campos) return { ok: false, erro: campos }
  const login = loginParaEmail(email).toLowerCase()
  const u = usuarios.find((x) => x.email.toLowerCase() === login)
  if (!u || u.senha_teste !== senha) return { ok: false, erro: 'CPF ou senha não conferem.' }
  const portaErrada = erroDePorta(u.perfil, porta)
  if (portaErrada) return { ok: false, erro: portaErrada }
  return { ok: true, perfil: u.perfil, usuario: u }
}

// Trocar a senha em Meu perfil.
export function conferirNovaSenha({ senha, repetir }) {
  const erros = {}
  if (!senha || senha.length < 8) erros.senha = 'A senha precisa de pelo menos 8 caracteres.'
  else if (senha !== repetir) erros.repetir = 'As duas senhas não são iguais.'
  return { ok: Object.keys(erros).length === 0, erros }
}
