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
import { moverEtapa } from './funil.js'
import { faltaNaTarefa } from './tarefas.js'
import { camposDoCep, limparCep } from './cep.js'
import { faltaNaDivida, faltaNaEstimativa, faltaNaMeta } from './metas.js'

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

const TABELAS = ['contas_bancarias', 'categorias', 'centros_custo', 'contatos', 'recorrencias', 'lancamentos',
  'com_clientes', 'com_historico', 'com_retornos', 'com_parceiros', 'agenda']
// As telas vieram do app antigo e leem os nomes de lá: clientes, historico, retornos, parceiros, tarefas.
const NOME_NA_TELA = { com_clientes: 'clientes', com_historico: 'historico', com_retornos: 'retornos', com_parceiros: 'parceiros', agenda: 'tarefas' }

const lerTabela = (tabela) => lerEmPedacos((de, ate) =>
  supabase.from(tabela).select('*').order('created_at').order('id').range(de, ate))

async function lerTabelas(tabelas) {
  const respostas = await Promise.all(tabelas.map(lerTabela))
  const comErro = respostas.find((r) => r.error)
  if (comErro) return falha(traduzirErro(comErro.error, 'carregar'))
  return ok(Object.fromEntries(tabelas.map((t, i) => [NOME_NA_TELA[t] ?? t, respostas[i].data])))
}

// As obras do app de obras, para ligar o centro de custo a uma obra.
async function lerObras() {
  const { data, error } = await supabase.from('obras').select('id, codigo, nome, situacao, demonstracao').order('codigo')
  // A situação vai no formato do app antigo ('andamento' ou 'concluida'), que é o que as telas leem.
  return error ? { error } : {
    data: (data ?? []).filter((o) => !o.demonstracao)
      .map((o) => ({ ...o, situacao: o.situacao === 'Concluída' ? 'concluida' : 'andamento' })),
  }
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

// ---------- Comercial: clientes do funil (17/12/2026, vindo do app antigo) ----------
// O histórico (entrada no funil e cada troca de etapa) é gravado pelo próprio banco, junto com o cliente.
export async function salvarCliente(cliente) {
  const erro = obrigatorio(cliente.nome, 'Escreva o nome do cliente.')
  if (erro) return falha(erro)
  return gravar('com_clientes', { ...cliente, nome: cliente.nome.trim() })
}

// Mudar de etapa grava só a etapa e o que vem com ela, para não passar por cima do outro sócio.
export async function moverCliente(cliente, para, motivo = null) {
  const m = moverEtapa(cliente, para, hojeISO(), motivo)
  if (m.erro) return falha(m.erro)
  const { etapa, motivo_perda, fechado_em } = m.cliente
  return gravar('com_clientes', { id: cliente.id, etapa, motivo_perda, fechado_em })
}
export const excluirCliente = (id) => apagar('com_clientes', id)
export const concluirAcaoCliente = (id) => gravar('com_clientes', { id, proxima_acao: null, proxima_data: null })

export async function salvarRetorno(retorno) {
  const erro = obrigatorio(retorno.titulo, 'Escreva o que precisa ser feito.')
    || obrigatorio(retorno.cliente_id, 'Escolha o cliente.')
    || obrigatorio(retorno.data, 'Escolha a data.')
  if (erro) return falha(erro)
  return gravar('com_retornos', { feito: false, ...retorno, titulo: retorno.titulo.trim() })
}
export const marcarRetorno = (id, feito) => gravar('com_retornos', { id, feito })
export const excluirRetorno = (id) => apagar('com_retornos', id)

// ---------- Tarefas dos sócios (tabela agenda) ----------
export async function salvarTarefa(tarefa) {
  const erro = faltaNaTarefa(tarefa)
  if (erro) return falha(erro)
  return gravar('agenda', { ...tarefa, titulo: tarefa.titulo.trim() })
}
export const mudarSituacaoTarefa = (id, situacao) => gravar('agenda', { id, situacao })
export const excluirTarefa = (id) => apagar('agenda', id)

// As obras são as do app: cadastra-se na tela Obras, não aqui.
export const salvarObra = async () => falha('As obras se cadastram na tela Obras do app.')

// ---------- Endereço pelo CEP (ViaCEP, serviço gratuito dos Correios) ----------
export async function buscarCep(texto) {
  const cep = limparCep(texto)
  if (!cep) return falha('O CEP precisa ter 8 números.')
  try {
    const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`)
    const campos = resposta.ok ? camposDoCep(await resposta.json()) : null
    return campos ? ok(campos) : falha('CEP não encontrado. Confira os números ou preencha o endereço à mão.')
  } catch {
    return falha('Não foi possível buscar o CEP agora. Preencha o endereço à mão.')
  }
}

// ---------- Metas e caixa (17/12/2026: a planilha de metas da Manuela) ----------
// Lê à parte (só a tela de Metas precisa). As obras vêm com as datas, para contar as ativas de cada mês.
export async function carregarMetas() {
  const [m, d, p, ms, o, es] = await Promise.all([
    supabase.from('metas').select('*').order('ordem').order('created_at'),
    supabase.from('metas_dividas').select('*').order('created_at'),
    supabase.from('metas_parametros').select('*').eq('id', 1).maybeSingle(),
    supabase.from('metas_meses').select('*').order('mes'),
    supabase.from('obras').select('id, nome, data_inicio, data_entrega, situacao, demonstracao').order('codigo'),
    supabase.from('metas_estimativas').select('*').order('created_at'),
  ])
  // Para a média real das obras (sugestão do Equilíbrio): mão de obra paga e quem foi a cada dia.
  const [cu, di, eq] = await Promise.all([
    lerEmPedacos((de, ate) => supabase.from('custos').select('id, obra_id, categoria, valor').eq('categoria', 'Mão de obra').order('id').range(de, ate)),
    lerEmPedacos((de, ate) => supabase.from('diarios').select('id, obra_id').order('id').range(de, ate)),
    lerEmPedacos((de, ate) => supabase.from('diarios_equipe').select('id, obra_id').order('id').range(de, ate)),
  ])
  const erro = [m, d, p, ms, o, es, cu, di, eq].find((r) => r.error)
  if (erro) return falha(traduzirErro(erro.error, 'carregar'))
  if (!p.data) return falha('Faltam os números do Equilíbrio no banco. Fale com quem cuida do app.')
  return ok({ metas: m.data, dividas: d.data, parametros: p.data, meses: ms.data, obras: (o.data ?? []).filter((x) => !x.demonstracao),
    estimativas: es.data ?? [], custosMO: cu.data ?? [], diarios: di.data ?? [], equipe: eq.data ?? [] })
}

export async function salvarMeta(meta) {
  const erro = faltaNaMeta(meta)
  if (erro) return falha(erro)
  return gravar('metas', { ...meta, descricao: meta.descricao.trim(), ate: String(meta.ate ?? '').trim() || null })
}
export const excluirMeta = (id) => apagar('metas', id)

export async function salvarEstimativa(x) {
  const erro = faltaNaEstimativa(x)
  if (erro) return falha(erro)
  return gravar('metas_estimativas', { ...x, descricao: x.descricao.trim() })
}
export const excluirEstimativa = (id) => apagar('metas_estimativas', id)

export async function salvarDivida(divida) {
  const erro = faltaNaDivida(divida)
  if (erro) return falha(erro)
  return gravar('metas_dividas', { ...divida, credor: divida.credor.trim(), pago_antes: Number(divida.pago_antes) || 0 })
}
export const excluirDivida = (id) => apagar('metas_dividas', id)

// Os números do Equilíbrio: uma linha só (id 1), sempre muda, nunca cria.
export async function salvarParametros(parametros) {
  const campos = camposParaGravar('metas_parametros', parametros)
  if (Object.values(campos).some((v) => v === '' || v == null || !Number.isFinite(Number(v)))) return falha('Preencha todos os números (use 0 quando não houver).')
  const { data, error } = await supabase.from('metas_parametros').update(campos).eq('id', 1).select().single()
  return error ? falha(traduzirErro(error)) : ok(data)
}

// Ajuste de obras ativas de um mês. Vazio volta para a conta automática (pelas datas das obras).
export async function ajustarMes(mes, obrasAtivas) {
  const dia = `${mes}-01`
  if (obrasAtivas === '' || obrasAtivas == null) {
    const { error } = await supabase.from('metas_meses').delete().eq('mes', dia)
    return error ? falha(traduzirErro(error)) : ok(true)
  }
  const n = Number(obrasAtivas)
  if (!Number.isFinite(n) || n < 0) return falha('Obras ativas precisa ser um número (0 ou mais).')
  const { error } = await supabase.from('metas_meses').upsert({ mes: dia, obras_ativas: n }, { onConflict: 'mes' })
  return error ? falha(traduzirErro(error)) : ok(true)
}
