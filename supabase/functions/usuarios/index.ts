// Função "usuarios" (28/11/2026): cria o login de uma pessoa (CPF + senha provisória) e troca a
// senha de alguém que esqueceu. Só sócio ATIVO usa. A chave de administrador do Supabase existe
// só aqui no servidor; o app nunca a vê. Perfil, obras e telas o app grava direto (a RLS deixa
// o sócio), então esta função faz só o que precisa da chave.
//
// Pedido (POST, com o login de quem pede no cabeçalho Authorization):
//   { acao: 'criar', nome, cpf, senha }  →  { id }
//   { acao: 'senha', id, senha }         →  { id }
// Erro: { erro: 'frase para a pessoa' }.
import { createClient } from 'npm:@supabase/supabase-js@2'

// Igual a src/lib/cpf.js: mudou lá, muda aqui.
const DOMINIO_CPF = 'cpf.mpabuilding.com.br'
const SENHA_MINIMA = 8
const ORIGENS = ['https://mpa-gestao-de-obra.vercel.app', 'http://localhost:5173', 'http://localhost:4173']

function cpfValido(c: string) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false
  const dv = (n: number) => {
    let soma = 0
    for (let i = 0; i < n; i++) soma += Number(c[i]) * (n + 1 - i)
    const r = (soma * 10) % 11
    return r === 10 ? 0 : r
  }
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10])
}

function cabecalhos(req: Request) {
  const origem = req.headers.get('origin') ?? ''
  return {
    'Access-Control-Allow-Origin': ORIGENS.includes(origem) ? origem : ORIGENS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}
const responder = (req: Request, status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cabecalhos(req), 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cabecalhos(req) })
  if (req.method !== 'POST') return responder(req, 405, { erro: 'Pedido não aceito.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // 1. Quem está pedindo? Tem que ser um sócio ativo.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return responder(req, 401, { erro: 'Entre no app de novo para continuar.' })
  const { data: quem, error: erroQuem } = await admin.auth.getUser(token)
  if (erroQuem || !quem?.user) return responder(req, 401, { erro: 'Entre no app de novo para continuar.' })
  const { data: eu } = await admin.from('profiles').select('perfil, situacao').eq('id', quem.user.id).maybeSingle()
  if (eu?.perfil !== 'socio' || eu?.situacao !== 'ativo') {
    return responder(req, 403, { erro: 'Só um sócio cria e muda acessos.' })
  }

  let corpo: Record<string, unknown>
  try { corpo = await req.json() } catch { return responder(req, 400, { erro: 'Pedido sem dados.' }) }
  const senha = String(corpo.senha ?? '')
  if (senha.length < SENHA_MINIMA || senha.length > 72) {
    return responder(req, 400, { erro: `A senha precisa ter de ${SENHA_MINIMA} a 72 caracteres.` })
  }

  // 2a. Criar o login. O gatilho do banco cria a linha em profiles (pendente), com o nome.
  if (corpo.acao === 'criar') {
    const nome = String(corpo.nome ?? '').trim()
    const cpf = String(corpo.cpf ?? '').replace(/\D/g, '')
    if (nome.length < 3) return responder(req, 400, { erro: 'Digite o nome.' })
    if (!cpfValido(cpf)) return responder(req, 400, { erro: 'Confira o CPF: os números não batem.' })
    const { data, error } = await admin.auth.admin.createUser({
      email: `${cpf}@${DOMINIO_CPF}`,
      password: senha,
      email_confirm: true, // nenhum e-mail é enviado: este endereço não recebe mensagem
      user_metadata: { nome },
    })
    if (error) {
      if (error.code === 'email_exists' || /already|registered|exists/i.test(error.message)) {
        return responder(req, 409, { erro: 'Já existe um acesso com este CPF.' })
      }
      if (error.code === 'weak_password') return responder(req, 400, { erro: 'Senha fraca: misture letras e números.' })
      return responder(req, 400, { erro: `O servidor não criou o acesso (${error.message}).` })
    }
    return responder(req, 200, { id: data.user.id })
  }

  // 2b. Trocar a senha de outra pessoa (a própria se troca em Meu perfil).
  if (corpo.acao === 'senha') {
    const id = String(corpo.id ?? '')
    if (!/^[0-9a-f-]{36}$/i.test(id)) return responder(req, 400, { erro: 'Pessoa não encontrada.' })
    if (id === quem.user.id) return responder(req, 400, { erro: 'A sua própria senha você troca em "Meu perfil".' })
    const { data: alvo } = await admin.from('profiles').select('id').eq('id', id).maybeSingle()
    if (!alvo) return responder(req, 404, { erro: 'Pessoa não encontrada.' })
    const { error } = await admin.auth.admin.updateUserById(id, { password: senha })
    if (error) {
      if (error.code === 'weak_password') return responder(req, 400, { erro: 'Senha fraca: misture letras e números.' })
      return responder(req, 400, { erro: `O servidor não trocou a senha (${error.message}).` })
    }
    return responder(req, 200, { id })
  }

  return responder(req, 400, { erro: 'Pedido desconhecido.' })
})
