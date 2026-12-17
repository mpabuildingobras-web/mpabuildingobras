// FINANCEIRO (vindo do Gestão MPA antigo em 16/12/2026): a única porta do banco para estas telas.
// Toda função devolve { data, erro }, com o erro já em português.
// Quem pode ler e gravar quem decide é o banco (RLS: só os sócios). Aqui é só o caminho.
// Com USAR_MOCK (pré-visualização e testes), fala com um banco de mentira na memória (bancoDeTeste.js).
import { supabase as supabaseReal } from '../../lib/supabase.js'
import { USAR_MOCK } from '../../lib/dados.js'
import { bancoDeTeste } from './bancoDeTeste.js'
import { hojeISO } from './datas.js'
import { ajusteDaContaFixa, centroParaGravar, contasFixasQueFaltam, faltaNaConta, faltaNaContaFixa, marcasDeContasFixas } from './financeiro.js'
import { camposParaGravar, lerEmPedacos, traduzirErro } from './banco.js'
import { formatarDocumento } from './recibo.js'
import { mesJaCriado, planoDeExclusao } from './parcelas.js'

const supabase = USAR_MOCK || !supabaseReal ? bancoDeTeste() : supabaseReal

const ok = (data) => ({ data, erro: null })
const falha = (erro) => ({ data: null, erro })
const obrigatorio = (valor, mensagem) => (String(valor ?? '').trim() ? null : mensagem)

async function gravar(tabela, linha) {
  const campos = camposParaGravar(tabela, linha)
  const consulta = linha.id
    ? supabase.from(tabela).update(campos).eq('id', linha.id)
    : supabase.from(tabela).insert(campos)
  const { data, error } = await consulta.select().single()
  return error ? falha(traduzirErro(error)) : ok(data)
}

async function apagar(tabela, id) {
  const { error } = await supabase.from(tabela).delete().eq('id', id)
  return error ? falha(traduzirErro(error, 'excluir')) : ok(true)
}

// ---------- Leitura ----------

const TABELAS = ['contas_bancarias', 'categorias', 'centros_custo', 'contatos', 'recorrencias', 'lancamentos']

const lerTabela = (tabela) => lerEmPedacos((de, ate) =>
  supabase.from(tabela).select('*').order('created_at').order('id').range(de, ate))

async function lerTabelas(tabelas) {
  const respostas = await Promise.all(tabelas.map(lerTabela))
  const comErro = respostas.find((r) => r.error)
  if (comErro) return falha(traduzirErro(comErro.error, 'carregar'))
  return ok(Object.fromEntries(tabelas.map((t, i) => [t, respostas[i].data])))
}

// As obras do app de obras, para ligar o centro de custo a uma obra.
async function lerObras() {
  const { data, error } = await supabase.from('obras').select('id, codigo, nome, situacao, demonstracao').order('codigo')
  return error ? { error } : { data: (data ?? []).filter((o) => !o.demonstracao) }
}

// Carrega tudo e, no caminho, cria as contas fixas do mês (e do mês que vem) que ainda não existem.
export async function carregarTudo() {
  const [r, o] = await Promise.all([lerTabelas(TABELAS), lerObras()])
  if (r.erro) return r
  if (o.error) return falha(traduzirErro(o.error, 'carregar'))
  const base = { ...r.data, obras: o.data }
  const criou = await criarContasFixas(base.recorrencias, base.lancamentos)
  if (!criou) return ok(base)
  const fin = await lerTabelas(['recorrencias', 'lancamentos'])
  return fin.erro ? ok(base) : ok({ ...base, ...fin.data })
}

async function criarContasFixas(recorrencias, lancamentos) {
  const hoje = hojeISO()
  const novas = contasFixasQueFaltam(recorrencias, lancamentos, hoje)
  if (novas.length) {
    const { error } = await supabase.from('lancamentos')
      .upsert(novas, { onConflict: 'recorrencia_id,vencimento', ignoreDuplicates: true })
    if (error) return false
  }
  const marcas = marcasDeContasFixas(recorrencias, hoje)
  await Promise.all(marcas.map(({ id, gerada_ate }) => supabase.from('recorrencias').update({ gerada_ate })
    .eq('id', id).or(`gerada_ate.is.null,gerada_ate.lt.${gerada_ate}`)))
  return novas.length > 0 || marcas.length > 0
}

// ---------- Contas a pagar e a receber ----------

export async function salvarConta(conta) {
  const erro = faltaNaConta(conta)
  if (erro) return falha(erro)
  return gravar('lancamentos', { ...conta, descricao: conta.descricao.trim() })
}

// `data` vazio desfaz o pagamento.
export const marcarPaga = (id, data) => gravar('lancamentos', { id, pago_em: data || null })
export const excluirConta = (id) => apagar('lancamentos', id)

export async function excluirParcelas(conta, modo) {
  if (modo === 'esta' || !conta.recorrencia_id) return apagar('lancamentos', conta.id)
  const [fixa, irmas] = await Promise.all([
    supabase.from('recorrencias').select('*').eq('id', conta.recorrencia_id).maybeSingle(),
    supabase.from('lancamentos').select('id, recorrencia_id, vencimento, pago_em').eq('recorrencia_id', conta.recorrencia_id),
  ])
  const erroLer = fixa.error || irmas.error
  if (erroLer) return falha(traduzirErro(erroLer, 'excluir'))
  const plano = planoDeExclusao(conta, irmas.data, fixa.data, modo)
  if (plano.recorrencia) {
    const r = plano.recorrencia.apagar ? await apagar('recorrencias', plano.recorrencia.id) : await gravar('recorrencias', plano.recorrencia)
    if (r.erro) return r
  }
  const { error } = await supabase.from('lancamentos').delete().in('id', plano.apagar)
  return error ? falha(traduzirErro(error, 'excluir')) : ok(true)
}

// ---------- Contas fixas ----------

export async function salvarContaFixa(fixa) {
  const erro = faltaNaContaFixa(fixa)
  if (erro) return falha(erro)
  const r = await gravar('recorrencias', { ativa: true, ...fixa, dia: Number(fixa.dia), fim: fixa.fim || null, descricao: fixa.descricao.trim() })
  if (r.erro || !fixa.id) return r
  const { data: abertas, error } = await supabase.from('lancamentos').select('id, vencimento')
    .eq('recorrencia_id', fixa.id).is('pago_em', null).gte('vencimento', hojeISO())
  if (error) return falha(traduzirErro(error))
  const { apagar: sair, mudar } = ajusteDaContaFixa(r.data, abertas)
  const { descricao, valor, categoria_id, centro_id, contato_id, conta_id } = r.data
  const pedidos = mudar.map(({ id, vencimento }) => supabase.from('lancamentos')
    .update({ descricao, valor, categoria_id, centro_id, contato_id, conta_id, vencimento }).eq('id', id))
  if (sair.length) pedidos.push(supabase.from('lancamentos').delete().in('id', sair))
  const comErro = (await Promise.all(pedidos)).find((x) => x.error)
  return comErro ? falha(traduzirErro(comErro.error)) : r
}

export async function salvarContaRepetida(fixa, pagoEm) {
  const r = await salvarContaFixa(fixa)
  if (r.erro || !pagoEm) return r
  const { id: recorrencia_id, ...daFixa } = r.data
  const primeira = { ...camposParaGravar('lancamentos', daFixa), vencimento: fixa.inicio, recorrencia_id, pago_em: pagoEm }
  const { error } = await supabase.from('lancamentos').upsert(primeira, { onConflict: 'recorrencia_id,vencimento' })
  if (error) return falha(`A conta fixa foi criada, mas a primeira parcela não ficou paga: ${traduzirErro(error)}`)
  const marca = mesJaCriado(fixa.inicio)
  await supabase.from('recorrencias').update({ gerada_ate: marca }).eq('id', recorrencia_id).or(`gerada_ate.is.null,gerada_ate.lt.${marca}`)
  return r
}

export async function tornarContaRepetida(conta, fixa) {
  const erro = faltaNaConta(conta) || faltaNaContaFixa(fixa)
  if (erro) return falha(erro)
  const { data: nova, error } = await supabase.from('recorrencias')
    .insert({ ativa: true, ...camposParaGravar('recorrencias', fixa), descricao: fixa.descricao.trim(), gerada_ate: mesJaCriado(conta.vencimento) })
    .select().single()
  if (error) return falha(traduzirErro(error))
  const r = await gravar('lancamentos', { ...conta, descricao: conta.descricao.trim(), recorrencia_id: nova.id })
  if (r.erro) await apagar('recorrencias', nova.id)
  return r
}

export async function excluirContaFixa(id) {
  const { error } = await supabase.from('lancamentos').delete()
    .eq('recorrencia_id', id).is('pago_em', null).gte('vencimento', hojeISO())
  if (error) return falha(traduzirErro(error, 'excluir'))
  return apagar('recorrencias', id)
}

// ---------- Cadastros ----------

export async function salvarCategoria(c) {
  const erro = obrigatorio(c.nome, 'Escreva o nome da categoria.')
  if (erro) return falha(erro)
  return gravar('categorias', { ativa: true, ...c, nome: c.nome.trim() })
}
export const excluirCategoria = (id) => apagar('categorias', id)

export async function salvarCentro(c) {
  const erro = obrigatorio(c.nome, 'Escreva o nome do centro de custo.')
  if (erro) return falha(erro)
  return gravar('centros_custo', centroParaGravar({ ativo: true, ...c, nome: c.nome.trim() }))
}
export const excluirCentro = (id) => apagar('centros_custo', id)

export async function salvarContato(c) {
  const erro = obrigatorio(c.nome, 'Escreva o nome.')
  if (erro) return falha(erro)
  return gravar('contatos', { ...c, nome: c.nome.trim(), documento: formatarDocumento(c.documento) || null })
}
export const excluirContato = (id) => apagar('contatos', id)

export async function salvarContaBancaria(c) {
  const erro = obrigatorio(c.nome, 'Escreva o nome da conta.') || (c.saldo_em ? null : 'Escolha a data do saldo.')
  if (erro) return falha(erro)
  return gravar('contas_bancarias', { ...c, nome: c.nome.trim(), saldo_inicial: Number(c.saldo_inicial) || 0 })
}
export const excluirContaBancaria = (id) => apagar('contas_bancarias', id)

// Assinatura da MPA para o recibo (imagem JPEG em base64 na tabela `empresa`, só os sócios leem).
export async function lerAssinatura() {
  const { data, error } = await supabase.from('empresa').select('assinatura_jpg').maybeSingle()
  if (error) return falha(traduzirErro(error, 'carregar'))
  if (!data) return ok(null)
  return ok(Uint8Array.from(atob(data.assinatura_jpg), (c) => c.charCodeAt(0)))
}
