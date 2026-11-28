// Função "usuarios" (28/11/2026): cria o login de uma pessoa (CPF + senha provisória), troca a
// senha de alguém que esqueceu, exclui um acesso e exclui uma obra. Só sócio ATIVO usa.
// A chave de administrador do Supabase existe só aqui no servidor; o app nunca a vê. Perfil, obras e telas o app grava direto (a RLS deixa
// o sócio), então esta função faz só o que precisa da chave.
//
// Pedido (POST, com o login de quem pede no cabeçalho Authorization):
//   { acao: 'criar', nome, cpf, senha }  →  { id }
//   { acao: 'senha', id, senha }         →  { id }
//   { acao: 'excluir', id }              →  { id }   (só quem não lançou nada; o resto se bloqueia)
//   { acao: 'excluir_obra', id }         →  { id }   (só obra sem diário)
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
    return responder(req, 403, { erro: 'Só um sócio pode fazer isso.' })
  }

  let corpo: Record<string, unknown>
  try { corpo = await req.json() } catch { return responder(req, 400, { erro: 'Pedido sem dados.' }) }
  const senha = String(corpo.senha ?? '')
  const senhaRuim = senha.length < SENHA_MINIMA || senha.length > 72
  const ERRO_SENHA = { erro: `A senha precisa ter de ${SENHA_MINIMA} a 72 caracteres.` }
  const idValido = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v ?? ''))

  // 2a. Criar o login. O gatilho do banco cria a linha em profiles (pendente), com o nome.
  if (corpo.acao === 'criar') {
    if (senhaRuim) return responder(req, 400, ERRO_SENHA)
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
    if (senhaRuim) return responder(req, 400, ERRO_SENHA)
    const id = String(corpo.id ?? '')
    if (!idValido(id)) return responder(req, 400, { erro: 'Pessoa não encontrada.' })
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

  // 2c. Excluir um acesso. Quem já lançou algo (foto, orçamento importado) não se exclui: o
  // histórico aponta para a pessoa. Nesse caso, Bloquear faz o mesmo efeito sem perder nada.
  if (corpo.acao === 'excluir') {
    const id = String(corpo.id ?? '')
    if (!idValido(id)) return responder(req, 400, { erro: 'Pessoa não encontrada.' })
    if (id === quem.user.id) return responder(req, 400, { erro: 'Você não pode excluir o seu próprio acesso.' })
    const { data: alvo } = await admin.from('profiles').select('id, perfil, situacao').eq('id', id).maybeSingle()
    if (!alvo) return responder(req, 404, { erro: 'Pessoa não encontrada.' })
    if (alvo.perfil === 'socio' && alvo.situacao === 'ativo') {
      const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true })
        .eq('perfil', 'socio').eq('situacao', 'ativo').neq('id', id)
      if (!count) return responder(req, 400, { erro: 'O app precisa de pelo menos um sócio ativo.' })
    }
    const [fotos, orcs] = await Promise.all([
      admin.from('fotos').select('id', { count: 'exact', head: true }).eq('created_by', id),
      admin.from('orcamentos').select('id', { count: 'exact', head: true }).eq('importado_por', id),
    ])
    if ((fotos.count ?? 0) + (orcs.count ?? 0) > 0) {
      return responder(req, 409, { erro: 'Esta pessoa já lançou coisas no app (fotos ou orçamento): o acesso não pode ser excluído. Use "Bloqueado" na situação: ela não entra mais e o histórico fica.' })
    }
    const passos = [
      () => admin.from('membros').delete().eq('profile_id', id),
      () => admin.from('profiles').delete().eq('id', id),
    ]
    for (const passo of passos) {
      const { error } = await passo()
      if (error) return responder(req, 400, { erro: `O acesso não foi excluído (${error.message}).` })
    }
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) return responder(req, 400, { erro: `O acesso ficou sem perfil, mas o login não foi apagado (${error.message}). A pessoa já não entra; tente excluir de novo.` })
    return responder(req, 200, { id })
  }

  // 2d. Excluir uma obra. Só sem diário: diário é o registro do que aconteceu na obra.
  // Sai tudo o que é da obra (cronograma, orçamento, quantitativo, quem pode ver, contatos).
  if (corpo.acao === 'excluir_obra') {
    const id = String(corpo.id ?? '')
    if (!idValido(id)) return responder(req, 400, { erro: 'Obra não encontrada.' })
    const { data: obra } = await admin.from('obras').select('id').eq('id', id).maybeSingle()
    if (!obra) return responder(req, 404, { erro: 'Obra não encontrada.' })
    const { count } = await admin.from('diarios').select('id', { count: 'exact', head: true }).eq('obra_id', id)
    if (count) return responder(req, 409, { erro: 'Esta obra já tem diário lançado: não pode ser excluída. Para tirar da lista do dia a dia, mude a situação para Concluída.' })
    const tabelas = ['servicos_dependencias', 'servicos_valores', 'servicos_custos', 'servicos', 'frentes', 'quantitativos', 'orcamentos', 'membros', 'obras_clientes', 'obras']
    for (const t of tabelas) {
      const { error } = await admin.from(t).delete().eq(t === 'obras' ? 'id' : 'obra_id', id)
      if (error) return responder(req, 400, { erro: `A obra não foi excluída por inteiro (${error.message}). Tente de novo.` })
    }
    return responder(req, 200, { id })
  }

  return responder(req, 400, { erro: 'Pedido desconhecido.' })
})
