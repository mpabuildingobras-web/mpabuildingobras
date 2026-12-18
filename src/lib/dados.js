// CAMADA DE DADOS: única porta de entrada dos dados. As telas importam só daqui, e só este
// arquivo chama supabase.from(...).
//
// Hoje o banco (Supabase) cuida do LOGIN (auth + profiles + membros), de OBRAS, do DIÁRIO
// (diários, equipe do dia, lançamentos e fotos) e, desde 24/11/2026, dos SERVIÇOS e do ORÇAMENTO
// (frentes, serviços, dependências, valores ENG., custos MO e quantitativo do estudo importado).
// Desde 28/11/2026 a tela de Usuários também (criar acesso e trocar senha passam pela função
// "usuarios" do servidor), as MEDIÇÕES e, desde 28/11/2026 (tarde), CONTRATADOS, TAREFAS,
// COMPRAS (cotações), CUSTOS DA OBRA e o ARQUIVO DAS FOTOS (pasta privada "fotos" no Storage).
// Só o planejamento (fora do menu) ainda vem dos dados de exemplo em dadosMock.js.
//
// MULTI-OBRA: as telas não passam obra_id; toda consulta daqui filtra pela obra atual.
// Sem obra escolhida, as listas voltam vazias, nunca com tudo.
// RESPOSTA: sempre { data, erro } (erro em português). O Supabase devolve { data, error } e
// não estoura exceção: todo resultado é conferido aqui.
import { conferirCamposLogin, erroDePorta } from './acesso.js'
import { conferirAditivo, proximoNumero } from './aditivos.js'
import { loginParaEmail, soDigitos } from './cpf.js'
import { problemaNasDatas, servicosDaCadeia } from './cronograma.js'
import * as mockApi from './dadosMock.js'
import { STATUS_DIARIO, pessoaNoDiario, pessoasDoDia, podeEditarDiario, problemaParaEnviar } from './diario.js'
import { horaBR } from './formato.js'
import { conferirDiario, conferirServico, impedimentoParaExcluir, lerNumero, proximoNumeroItem } from './lancamentos.js'
import * as mock from './mockData.js'
import { caminhoDaFoto, encolherFoto, extensaoDe, problemaDaFoto, problemaDoPdf, VALIDADE_DO_LINK } from './fotos.js'
import { conferirCusto } from './lancamentos.js'
import { conferirObra } from './obras.js'
import { conferirCotacao, conferirFornecedor, conferirItens } from './compras.js'
import { conferirTarefa } from './tarefas.js'
import { SENHA_MINIMA, conferirUsuario } from './usuarios.js'
import { supabase } from './supabase.js'
import { chaveEmBytes, situacaoAviso } from '../fin/lib/notificacoes.js'
import { faltaNoPix } from './pix.js'

export * from './dadosMock.js'

// true = Obras e Diário voltam a ler os dados de exemplo (sem internet). false = banco.
export const USAR_MOCK = false
// Sem .env.local o cliente do banco não existe: cada função recusa com aviso claro, em vez de travar.
const semBanco = () => Promise.resolve({ data: null, erro: 'O app não achou o banco: falta o arquivo .env.local com o endereço e a chave do Supabase.' })
const escolher = (doMock, doBanco) => (USAR_MOCK ? doMock : supabase ? doBanco : semBanco)

// O dia de hoje, no horário de Brasília. Com o banco, é a data de verdade; nos dados de exemplo,
// continua a data fixa deles (03/11/2026), para as telas de exemplo fazerem sentido.
// (Até 28/11/2026 o app inteiro usava a data fixa, também com o banco: o "hoje" ficava parado.)
const hojeEmBrasilia = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
export const HOJE = USAR_MOCK ? mock.HOJE : hojeEmBrasilia()

let obraAtual = null
let perfilAtual = null
let modulosAtuais = []
let nomeAtual = null

// A metade de exemplo também precisa saber a obra e o perfil: avisamos as duas.
export function definirObraAtual(obraId) { obraAtual = obraId; mockApi.definirObraAtual(obraId) }
export function definirPerfil(perfil, nome = null, modulos = []) {
  perfilAtual = perfil; nomeAtual = nome; modulosAtuais = modulos; mockApi.definirPerfil(perfil, modulos)
}

const resposta = (data) => ({ data, erro: null })
const recusa = (erro) => ({ data: null, erro })
const ehSocio = () => perfilAtual === 'socio'
const ehCliente = () => perfilAtual === 'cliente'
// Sócio sempre; Equipe só com o módulo marcado (o banco confere o mesmo em tenho_modulo()).
const temModulo = (m) => ehSocio() || (perfilAtual === 'auxiliar' && modulosAtuais.includes(m))
const ehEquipeSem = (...mods) => perfilAtual === 'auxiliar' && !mods.some(temModulo)
const visivel = (d) => !ehCliente() || d?.status === STATUS_DIARIO.aprovado

// O erro do banco em português, dizendo sempre se gravou ou não.
function traduzirErro(error) {
  const msg = error?.message ?? ''
  if (/fetch|network|Load failed/i.test(msg)) return 'Sem conexão com o banco: nada foi salvo. Confira a internet e tente de novo.'
  if (error?.code === 'P0001') return msg
  if (error?.code === '23514') return 'O banco recusou um valor fora da lista permitida. Nada foi salvo.'
  if (error?.code === '23505') return 'Já existe um registro igual (mesmo dia ou mesmo código). Nada foi salvo.'
  if (error?.code === '42501') return 'Sem permissão no banco para isso. Nada foi salvo.'
  if (error?.code === '23503') return 'Isto já é usado em outro lugar (por exemplo, numa medição) e não pode ser excluído.'
  return `O banco não aceitou: ${msg}`
}
const falha = (error) => recusa(traduzirErro(error))

// ---------- Entrada (Supabase Auth + tabela profiles) ----------
// A conta do app = o login (auth) + a linha dela em profiles (perfil e situação).
// `role` repete o perfil porque as telas antigas ainda leem esse nome.
async function lerMinhaConta() {
  const { data: sessao } = await supabase.auth.getSession()
  const id = sessao?.session?.user?.id
  if (!id) return resposta(null)
  const { data, error } = await supabase.from('profiles').select('id, nome, email, perfil, situacao, telas_bloqueadas, modulos').eq('id', id).maybeSingle()
  if (error) return falha(error)
  if (!data) return recusa('Sua conta ainda não foi preparada. Fale com um dos sócios.')
  return resposta({ ...data, role: data.perfil })
}

// Ao abrir o app: se a sessão existe mas a conta não pôde ser lida, sai de vez,
// para a pessoa não ficar com um login vivo e a tela de entrada na frente.
export const minhaConta = escolher(mockApi.minhaConta, async () => {
  const r = await lerMinhaConta()
  if (r.erro) await supabase.auth.signOut({ scope: 'local' })
  return r
})

export const entrar = escolher(mockApi.entrar, async ({ email, senha, porta }) => {
  const campos = conferirCamposLogin({ email, senha })
  if (campos) return recusa(campos)
  // CPF vira o e-mail de login (lib/cpf.js); quem digitou e-mail segue com o e-mail.
  const { error } = await supabase.auth.signInWithPassword({ email: loginParaEmail(email), password: senha })
  if (error) {
    if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) return recusa('CPF ou senha não conferem.')
    return falha(error)
  }
  const r = await lerMinhaConta()
  const problema = r.erro ?? erroDePorta(r.data?.perfil, porta)
  if (problema) { await supabase.auth.signOut({ scope: 'local' }); return recusa(problema) }
  return r
})

export const sair = escolher(mockApi.sair, async () => {
  // Este aparelho para de receber os avisos desta conta (se der em 3 segundos; sem internet, sai assim mesmo).
  await Promise.race([desligarNotificacoes(), new Promise((r) => setTimeout(r, 3000))])
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  return error ? falha(error) : resposta(true)
})

export const trocarSenha = escolher(mockApi.trocarSenha, async (senha) => {
  const { error } = await supabase.auth.updateUser({ password: senha })
  if (error?.code === 'same_password') return recusa('A senha nova precisa ser diferente da atual.')
  if (error?.code === 'weak_password') return recusa('Senha fraca: use pelo menos 8 caracteres, misturando letras e números.')
  return error ? falha(error) : resposta(true)
})

// ---------- Obras ----------
// Dados pessoais do contratante (obras_clientes) só vão para sócio.
function consultaObras(perfil) {
  return perfil === 'socio'
    ? supabase.from('obras').select('id, codigo, nome, cliente_nome, endereco, data_inicio, data_entrega, situacao, descricao, informacoes, foto, documentos, demonstracao, obras_clientes(telefone, email, documento)')
    : supabase.from('obras').select('id, codigo, nome, cliente_nome, endereco, data_inicio, data_entrega, situacao, descricao, informacoes, foto, documentos, demonstracao')
}

function achatarObra({ obras_clientes: c, ...obra }) {
  const cli = Array.isArray(c) ? c[0] : c
  return { ...obra, cliente_telefone: cli?.telefone ?? '', cliente_email: cli?.email ?? '', cliente_documento: cli?.documento ?? '' }
}

export const listarObras = escolher(mockApi.listarObras, async (perfil) => {
  // Quais obras a pessoa vê é o banco que diz (minhas_obras: sócio, todas; os outros, as liberadas).
  const { data: ids, error: erroIds } = await supabase.rpc('minhas_obras')
  if (erroIds) return falha(erroIds)
  const { data, error } = await consultaObras(perfil).in('id', ids ?? []).order('codigo')
  if (error) return falha(error)
  return resposta(data.map(achatarObra))
})

export const buscarObraAtual = escolher(mockApi.buscarObraAtual, async () => {
  if (!obraAtual) return resposta(null)
  const { data, error } = await consultaObras(perfilAtual).eq('id', obraAtual).maybeSingle()
  if (error) return falha(error)
  return resposta(data ? achatarObra(data) : null)
})

export const salvarObra = escolher(mockApi.salvarObra, async (dados) => {
  if (!ehSocio()) return recusa('Só sócio edita obra.')
  const { data: existentes, erro } = await listarObras('socio')
  if (erro) return recusa(erro)
  const r = conferirObra(dados, existentes)
  if (!r.ok) return { data: null, erro: 'Confira os campos.', erros: r.erros }
  const vazio = (v) => (String(v ?? '').trim() || null)
  const linha = {
    codigo: dados.codigo.trim(), nome: dados.nome.trim(), cliente_nome: dados.cliente_nome.trim(), endereco: vazio(dados.endereco),
    data_inicio: dados.data_inicio, data_entrega: dados.data_entrega, situacao: dados.situacao,
    descricao: vazio(dados.descricao), informacoes: vazio(dados.informacoes), foto: dados.foto ?? null, documentos: dados.documentos ?? [],
    demonstracao: !!dados.demonstracao,
  }
  const jaExiste = existentes.some((o) => o.id === dados.id)
  // Obra nova: o id nasce aqui e o insert vai sem "devolver a linha". Pedir a linha de volta
  // (select) falhava com "sem permissão": a regra de leitura (minhas_obras) ainda não enxerga
  // a obra dentro do mesmo comando que a cria (corrigido em 28/11/2026).
  const id = jaExiste ? dados.id : crypto.randomUUID()
  const { error } = jaExiste
    ? await supabase.from('obras').update(linha).eq('id', id)
    : await supabase.from('obras').insert({ ...linha, id })
  if (error) return falha(error)
  const obra = { id }
  const { error: erroCliente } = await supabase.from('obras_clientes').upsert(
    { obra_id: obra.id, telefone: vazio(dados.cliente_telefone), email: vazio(dados.cliente_email), documento: vazio(dados.cliente_documento) },
    { onConflict: 'obra_id' },
  )
  // A obra já foi gravada: a mensagem não pode dizer "nada foi salvo".
  if (erroCliente) return recusa(`A obra foi salva, mas os contatos do cliente não (${traduzirErro(erroCliente)}). Abra a ficha e salve de novo.`)
  return resposta({ ...dados, ...linha, id: obra.id })
})

// ---------- Documentos da obra (pasta privada "documentos", desde 28/11/2026) ----------
// Caminho: obra/arquivo. A lista fica em obras.documentos: [{ id, nome, caminho, tamanho }].
// Envia e apaga o sócio; vê o sócio e o auxiliar da obra (regras no Storage).
const LIMITE_DOCUMENTO = 25 * 1024 * 1024
const nomeSeguro = (nome) => nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').slice(-80)

async function documentosDaObra(obraId) {
  const { data, error } = await supabase.from('obras').select('documentos').eq('id', obraId).single()
  return error ? falha(error) : resposta(data.documentos ?? [])
}

export const enviarDocumento = escolher(mockApi.enviarDocumento, async (obraId, arquivo) => {
  if (!ehSocio()) return recusa('Só sócio coloca documento.')
  if (!arquivo) return recusa('Escolha um arquivo.')
  if (arquivo.size > LIMITE_DOCUMENTO) return recusa('Arquivo grande demais (mais de 25 MB).')
  const id = crypto.randomUUID()
  const caminho = `${obraId}/${id}-${nomeSeguro(arquivo.name)}`
  const { error: erroArquivo } = await supabase.storage.from('documentos').upload(caminho, arquivo, { contentType: arquivo.type || undefined, upsert: false })
  if (erroArquivo) return recusa(`O documento não subiu: ${erroArquivo.message}. Nada foi salvo.`)
  const atual = await documentosDaObra(obraId)
  if (atual.erro) { await supabase.storage.from('documentos').remove([caminho]); return atual }
  const lista = [...atual.data, { id, nome: arquivo.name, caminho, tamanho: arquivo.size }]
  const { error } = await supabase.from('obras').update({ documentos: lista }).eq('id', obraId)
  if (error) { await supabase.storage.from('documentos').remove([caminho]); return falha(error) }
  return resposta(lista)
})

// Link que vale 5 minutos, só para abrir agora.
export const abrirDocumento = escolher(mockApi.abrirDocumento, async (doc) => {
  if (!doc?.caminho) return recusa('Este documento não tem arquivo guardado.')
  const { data, error } = await supabase.storage.from('documentos').createSignedUrl(doc.caminho, 300)
  return error ? recusa(`Não deu para abrir: ${error.message}`) : resposta(data.signedUrl)
})

export const excluirDocumento = escolher(mockApi.excluirDocumento, async (obraId, doc) => {
  if (!ehSocio()) return recusa('Só sócio apaga documento.')
  const atual = await documentosDaObra(obraId)
  if (atual.erro) return atual
  const { error } = await supabase.from('obras').update({ documentos: atual.data.filter((d) => d.id !== doc.id) }).eq('id', obraId)
  if (error) return falha(error)
  if (doc.caminho) await supabase.storage.from('documentos').remove([doc.caminho])
  return resposta(true)
})

// ---------- Diários ----------
export const listarDiarios = escolher(mockApi.listarDiarios, async () => {
  if (!obraAtual) return resposta([])
  let consulta = supabase.from('diarios')
    .select('id, obra_id, data, status, qtd_pessoas, comentario_devolucao, diarios_execucoes(count), fotos(count)')
    .eq('obra_id', obraAtual)
  if (ehCliente()) consulta = consulta.eq('status', STATUS_DIARIO.aprovado)
  const { data, error } = await consulta.order('data', { ascending: false })
  if (error) return falha(error)
  return resposta(data.map(({ diarios_execucoes: ex, fotos, ...d }) => ({
    ...d, qtd_servicos: ex?.[0]?.count ?? 0, qtd_fotos: fotos?.[0]?.count ?? 0,
  })))
})

// Lançamentos com a data e o status do diário. obraId null = todas as obras (só nas bases de sócio).
async function lerExecucoes(obraId) {
  let consulta = supabase.from('diarios_execucoes').select('obra_id, diario_id, servico_id, quantidade, qtd_pessoas, descricao, concluiu, diarios(data, status)')
  if (obraId) consulta = consulta.eq('obra_id', obraId)
  const { data, error } = await consulta
  if (error) return falha(error)
  return resposta(data.map(({ diarios: d, ...e }) => ({
    ...e, quantidade: Number(e.quantidade), descricao: e.descricao ?? '', data: d.data, status: d.status,
  })))
}

export const listarExecucoes = escolher(mockApi.listarExecucoes, async () => {
  if (!obraAtual) return resposta([])
  const r = await lerExecucoes(obraAtual)
  return r.erro ? r : resposta(r.data.filter(visivel))
})

export const carregarCronograma = escolher(mockApi.carregarCronograma, async () => {
  const [o, s, e] = await Promise.all([buscarObraAtual(), listarServicos(), listarExecucoes()])
  const erro = o.erro ?? s.erro ?? e.erro
  if (erro) return recusa(erro)
  return resposta({ obra: o.data, servicos: servicosDaCadeia(s.data), execucoes: e.data })
})

// Datas da aba "Datas das etapas" do cronograma: início e término planejados e o dia em que
// terminou. Só sócio; grava só as etapas que mudaram (uma por vez, todas juntas).
export const salvarDatasDoCronograma = escolher(mockApi.salvarDatasDoCronograma, async (etapas) => {
  if (!ehSocio()) return recusa('Só sócio muda o cronograma.')
  for (const e of etapas) {
    const problema = problemaNasDatas(e, HOJE)
    if (problema) return recusa(`${e.nome}: ${problema}`)
  }
  const r = await Promise.all(etapas.map((e) => supabase.from('servicos')
    .update({ inicio_planejado: e.inicio_planejado || null, termino_planejado: e.termino_planejado || null, concluido_em: e.concluido_em || null })
    .eq('id', e.id).eq('obra_id', obraAtual)))
  const erro = r.find((x) => x.error)?.error
  return erro ? falha(erro) : resposta(true)
})

// Junta o diário do banco com os nomes dos serviços e dos contratados (os dois do banco).
function montarDiario({ diarios_equipe: equipe = [], diarios_execucoes: execucoes = [], fotos = [], ...d }, servicos, contratados = []) {
  const pessoa = (cid) => contratados.find((c) => c.id === cid)
  return {
    ...d,
    enviado_as: horaBR(d.enviado_em),
    equipe: [...equipe].sort((a, b) => a.ordem - b.ordem)
      .map((p) => pessoaNoDiario(p.contratado_id, pessoa(p.contratado_id), p.atividade, perfilAtual)),
    execucoes: execucoes.map((e) => {
      const s = servicos.find((x) => x.id === e.servico_id)
      return {
        ...e, diario_id: d.id, quantidade: Number(e.quantidade), descricao: e.descricao ?? '',
        servico: s?.nome ?? e.servico_id, frente: s?.frente ?? '', unidade: s?.unidade ?? '', forma: s?.forma,
        prestador: pessoa(s?.responsavel_id)?.nome ?? '',
      }
    }),
    fotos: fotos.map((f) => ({ ...f, diario_id: d.id })),
  }
}

export const buscarDiario = escolher(mockApi.buscarDiario, async (id) => {
  if (!obraAtual) return resposta(null)
  const [servicos, pessoas] = await Promise.all([lerServicos(obraAtual), lerContratados()])
  if (servicos.erro || pessoas.erro) return recusa(servicos.erro ?? pessoas.erro)
  const { data, error } = await supabase.from('diarios')
    .select('id, obra_id, data, status, qtd_pessoas, clima_manha, clima_tarde, ocorrencias, comentario_devolucao, enviado_por, enviado_em, diarios_equipe(contratado_id, atividade, ordem), diarios_execucoes(servico_id, quantidade, qtd_pessoas, descricao, concluiu), fotos(id, servico_id, url, legenda, created_by)')
    .eq('id', id).eq('obra_id', obraAtual).maybeSingle()
  if (error) return falha(error)
  if (!data || !visivel(data)) return resposta(null)
  data.fotos = await comLink(data.fotos ?? [])
  return resposta(montarDiario(data, servicos.data, pessoas.data))
})

export const buscarDiarioDoDia = escolher(mockApi.buscarDiarioDoDia, async (data) => {
  if (!obraAtual) return resposta(null)
  const { data: achado, error } = await supabase.from('diarios').select('id').eq('obra_id', obraAtual).eq('data', data).maybeSingle()
  if (error) return falha(error)
  return achado ? buscarDiario(achado.id) : resposta(null)
})

async function lerCabecalho(id) {
  return supabase.from('diarios').select('id, status, qtd_pessoas').eq('id', id).eq('obra_id', obraAtual).maybeSingle()
}

// Só muda se o diário ainda estiver no status esperado: dois sócios aprovando juntos não se atropelam.
async function mudarStatus(id, statusEsperado, campos) {
  const { data, error } = await supabase.from('diarios').update(campos)
    .eq('id', id).eq('obra_id', obraAtual).eq('status', statusEsperado)
    .select('id, obra_id, data, status').maybeSingle()
  if (error) return falha(error)
  return data ? resposta(data) : recusa('O diário mudou enquanto você olhava. Recarregue a tela.')
}

export const enviarDiario = escolher(mockApi.enviarDiario, async (id) => {
  const { data: d, error } = await lerCabecalho(id)
  if (error) return falha(error)
  if (!d || !podeEditarDiario(perfilAtual, d.status)) return recusa('Sem permissão para enviar este diário.')
  const problema = problemaParaEnviar(d)
  if (problema) return recusa(problema)
  return mudarStatus(id, d.status, { status: STATUS_DIARIO.enviado, comentario_devolucao: null, enviado_em: new Date().toISOString(), enviado_por: nomeAtual })
})

export const aprovarDiario = escolher(mockApi.aprovarDiario, async (id) => {
  if (!ehSocio()) return recusa('Só sócio aprova.')
  const { data: d, error } = await lerCabecalho(id)
  if (error) return falha(error)
  if (d?.status !== STATUS_DIARIO.enviado) return recusa('Só dá para aprovar um diário enviado.')
  return mudarStatus(id, STATUS_DIARIO.enviado, { status: STATUS_DIARIO.aprovado, aprovado_em: new Date().toISOString() })
})

export const devolverDiario = escolher(mockApi.devolverDiario, async (id, comentario) => {
  if (!ehSocio()) return recusa('Só sócio devolve.')
  const { data: d, error } = await lerCabecalho(id)
  if (error) return falha(error)
  if (d?.status !== STATUS_DIARIO.enviado) return recusa('Só dá para devolver um diário enviado.')
  if (!comentario || !comentario.trim()) return recusa('Escreva o motivo da devolução.')
  return mudarStatus(id, STATUS_DIARIO.enviado, { status: STATUS_DIARIO.devolvido, comentario_devolucao: comentario.trim() })
})

// Grava o diário inteiro de uma vez (função salvar_diario no banco): cabeçalho, equipe e lançamentos.
// Cria o diário se ainda não existir nesse dia nesta obra. O status não muda aqui.
export const salvarDiario = escolher(mockApi.salvarDiario, async ({ id, data, clima_manha, clima_tarde, ocorrencias, equipe = [], atividades = {}, lancamentos = [] }) => {
  if (!ehSocio() && perfilAtual !== 'auxiliar') return recusa('Cliente só visualiza o diário.')
  if (!obraAtual) return recusa('Escolha uma obra antes de lançar o diário.')
  let consulta = supabase.from('diarios').select('id, status, qtd_pessoas, diarios_equipe(contratado_id)').eq('obra_id', obraAtual)
  consulta = id ? consulta.eq('id', id) : consulta.eq('data', data)
  const { data: antes, error } = await consulta.maybeSingle()
  if (error) return falha(error)
  if (id && !antes) return recusa('Este diário não é desta obra.')
  if (antes && !podeEditarDiario(perfilAtual, antes.status)) return recusa('Sem permissão para alterar este diário.')

  const [s, e] = await Promise.all([lerServicos(obraAtual), lerExecucoes(obraAtual)])
  if (s.erro || e.erro) return recusa(s.erro ?? e.erro)
  const r = conferirDiario({ data, lancamentos, diarioId: antes?.id ?? null }, servicosDaCadeia(s.data), e.data)
  if (!r.ok) return { data: null, erro: 'Confira os campos.', erros: r.erros }

  const comoEstava = antes ? { equipe: antes.diarios_equipe.map((p) => p.contratado_id), qtd_pessoas: antes.qtd_pessoas } : null
  const { data: salvo, error: erroSalvar } = await supabase.rpc('salvar_diario', {
    p_obra_id: obraAtual, p_id: antes?.id ?? null, p_status_lido: antes?.status ?? null, p_data: data,
    p_clima_manha: clima_manha, p_clima_tarde: clima_tarde, p_ocorrencias: ocorrencias ?? '',
    p_qtd_pessoas: pessoasDoDia(equipe, comoEstava),
    p_equipe: equipe.map((cid) => ({ contratado_id: cid, atividade: atividades[cid] ?? '' })),
    p_execucoes: r.lancamentos,
  })
  if (erroSalvar) return falha(erroSalvar)
  return resposta(salvo)
})

// ---------- Fotos ----------
export const listarFotos = escolher(mockApi.listarFotos, async () => {
  if (!obraAtual) return resposta([])
  const servicos = await lerServicos(obraAtual)
  if (servicos.erro) return servicos
  const { data, error } = await supabase.from('fotos').select('id, diario_id, servico_id, url, legenda, diarios(data, status)').eq('obra_id', obraAtual)
  if (error) return falha(error)
  const lista = data
    .filter((f) => visivel(f.diarios))
    .map(({ diarios: d, ...f }) => ({ ...f, data: d.data, servico: servicos.data.find((s) => s.id === f.servico_id)?.nome ?? '' }))
    .sort((a, b) => b.data.localeCompare(a.data))
  return resposta(await comLink(lista))
})

// A pasta é privada: cada foto ganha um link que vale 1 hora (um pedido só para a lista toda).
// Foto antiga, sem arquivo (url vazia), continua aparecendo só com a legenda.
async function comLink(fotos) {
  const caminhos = fotos.map((f) => f.url).filter(Boolean)
  if (!caminhos.length) return fotos
  const { data } = await supabase.storage.from('fotos').createSignedUrls(caminhos, VALIDADE_DO_LINK)
  const link = Object.fromEntries((data ?? []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]))
  return fotos.map((f) => ({ ...f, src: link[f.url] ?? null }))
}

// Encolhe a foto no aparelho, guarda o arquivo na pasta da obra e cria a linha em fotos.
// Se a linha não gravar, o arquivo enviado é apagado (não fica arquivo solto pagando espaço).
export const enviarFoto = escolher(mockApi.enviarFoto, async (diarioId, arquivo, legenda = '') => {
  if (!ehSocio() && perfilAtual !== 'auxiliar') return recusa('Cliente só vê as fotos.')
  if (!obraAtual || !diarioId) return recusa('Salve o diário antes de pôr fotos.')
  const problema = problemaDaFoto(arquivo)
  if (problema) return recusa(problema)
  let blob
  try { blob = await encolherFoto(arquivo) } catch (e) { return recusa(e.message) }
  const caminho = caminhoDaFoto(obraAtual, diarioId, crypto.randomUUID(), blob.type)
  const { error: erroArquivo } = await supabase.storage.from('fotos').upload(caminho, blob, { contentType: blob.type, upsert: false })
  if (erroArquivo) return recusa(`A foto não subiu: ${erroArquivo.message}. Nada foi salvo.`)
  const { data, error } = await supabase.from('fotos')
    .insert({ obra_id: obraAtual, diario_id: diarioId, url: caminho, legenda: legenda.trim() || null })
    .select('id').single()
  if (error) {
    await supabase.storage.from('fotos').remove([caminho])
    return falha(error)
  }
  return resposta(data)
})

// Sai o arquivo e a linha. As regras do banco dizem quem pode (sócio antes de aprovar; auxiliar
// só as dele, antes de enviar).
export const excluirFoto = escolher(mockApi.excluirFoto, async (id) => {
  if (!ehSocio() && perfilAtual !== 'auxiliar') return recusa('Cliente só vê as fotos.')
  const { data, error } = await supabase.from('fotos').delete().eq('id', id).eq('obra_id', obraAtual).select('url')
  if (error) return falha(error)
  if (!data.length) return recusa('Esta foto não pode mais ser apagada.')
  if (data[0].url) await supabase.storage.from('fotos').remove([data[0].url])
  return resposta(true)
})

// ---------- Serviços e orçamento (banco desde 24/11/2026) ----------
// No banco: frentes, servicos, servicos_dependencias, orcamentos, servicos_valores (ENG., sócio e
// cliente), servicos_custos (MO, só sócio) e quantitativos (só sócio). A RLS já recorta quem vê o quê;
// aqui o código só não pede o que a pessoa não pode ver.
const numero = (v) => (v === null || v === undefined ? null : Number(v))
const ordemDoItem = (n) => (n ?? '').split('.').map((p) => Number(p) || 0)
function porOrdem(a, b) {
  if (a.frente_ordem !== b.frente_ordem) return a.frente_ordem - b.frente_ordem
  const [x, y] = [ordemDoItem(a.numero_item), ordemDoItem(b.numero_item)]
  return x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0) || a.nome.localeCompare(b.nome)
}

// obraId null = todas as obras que a pessoa vê (só nas bases de sócio).
async function lerServicos(obraId) {
  let qs = supabase.from('servicos').select('id, obra_id, numero_item, nome, unidade, tipo, percentual, forma_medicao, quantidade_prevista, observacao, aditivo, duracao_dias, responsavel_id, concluido_em, inicio_planejado, termino_planejado, frentes(nome, ordem)')
  let qd = supabase.from('servicos_dependencias').select('servico_id, depende_de_id')
  if (obraId) { qs = qs.eq('obra_id', obraId); qd = qd.eq('obra_id', obraId) }
  const [s, d] = await Promise.all([qs, qd])
  if (s.error) return falha(s.error)
  if (d.error) return falha(d.error)
  return resposta(s.data.map(({ frentes: f, forma_medicao, quantidade_prevista, observacao, duracao_dias, percentual, ...x }) => ({
    ...x,
    frente: f?.nome ?? '',
    frente_ordem: f?.ordem ?? 0,
    forma: forma_medicao,
    prevista: numero(quantidade_prevista),
    duracao: duracao_dias,
    percentual: numero(percentual),
    obs: observacao ?? undefined,
    deps: d.data.filter((k) => k.servico_id === x.id).map((k) => k.depende_de_id),
  })).sort(porOrdem))
}

// Valores (ENG.) e, só para sócio, custos (MO). obraId null = todas as obras.
async function lerValores(obraId, comCusto) {
  let qv = supabase.from('servicos_valores').select('servico_id, valor_cliente')
  let qc = comCusto ? supabase.from('servicos_custos').select('servico_id, custo_mo') : null
  if (obraId) { qv = qv.eq('obra_id', obraId); if (qc) qc = qc.eq('obra_id', obraId) }
  const [v, c] = await Promise.all([qv, qc ?? Promise.resolve({ data: [], error: null })])
  if (v.error) return falha(v.error)
  if (c.error) return falha(c.error)
  return resposta({
    valor: new Map(v.data.map((x) => [x.servico_id, Number(x.valor_cliente)])),
    custo: new Map(c.data.map((x) => [x.servico_id, Number(x.custo_mo)])),
  })
}

// Os itens do orçamento = os serviços que têm valor ao cliente (o mesmo que itensDoOrcamento do mock).
function itensComValor(servicos, valores) {
  return servicos
    .filter((s) => valores.valor.has(s.id))
    .map((s) => ({ ...s, valor: valores.valor.get(s.id), custo_mo: valores.custo.has(s.id) ? valores.custo.get(s.id) : undefined }))
}

export const listarServicos = escolher(mockApi.listarServicos, async () => {
  if (!obraAtual) return resposta([])
  return lerServicos(obraAtual)
})

export const listarValoresDosServicos = escolher(mockApi.listarValoresDosServicos, async () => {
  if (!ehSocio() || !obraAtual) return resposta([])
  const [s, v] = await Promise.all([lerServicos(obraAtual), lerValores(obraAtual, true)])
  if (s.erro || v.erro) return recusa(s.erro ?? v.erro)
  return resposta(s.data.map((x) => ({ servico_id: x.id, valor: v.data.valor.get(x.id), custo_mo: v.data.custo.get(x.id) })))
})

// O orçamento existe quando a planilha foi importada ou quando algum serviço já tem valor ao cliente.
export const buscarOrcamento = escolher(mockApi.buscarOrcamento, async () => {
  if (ehEquipeSem('medicoes', 'custos') || !obraAtual) return resposta(null)
  const [o, s, v] = await Promise.all([
    supabase.from('orcamentos').select('titulo, created_at, qtd_etapas, qtd_itens').eq('obra_id', obraAtual).maybeSingle(),
    lerServicos(obraAtual),
    lerValores(obraAtual, ehSocio()),
  ])
  if (o.error) return falha(o.error)
  if (s.erro || v.erro) return recusa(s.erro ?? v.erro)
  const itens = itensComValor(s.data, v.data)
  if (!o.data && !itens.length) return resposta(null)
  return resposta({
    titulo: o.data?.titulo ?? 'Orçamento da obra',
    importado_em: o.data ? o.data.created_at.slice(0, 10) : null,
    qtd_etapas: o.data?.qtd_etapas ?? new Set(itens.map((i) => i.frente)).size,
    qtd_itens: o.data?.qtd_itens ?? itens.length,
    itens,
  })
})

// Estudo de viabilidade conferido na tela → banco, tudo ou nada (função importar_orcamento).
export const importarOrcamento = escolher(mockApi.importarOrcamento, async (estudo) => {
  if (!ehSocio()) return recusa('Só sócio importa o orçamento.')
  if (!obraAtual) return recusa('Escolha uma obra antes de importar.')
  if (!estudo?.ok) return recusa('A planilha tem problemas que impedem a importação. Corrija e tente de novo.')
  const { data, error } = await supabase.rpc('importar_orcamento', {
    p_obra: obraAtual,
    p_titulo: estudo.titulo,
    p_total: estudo.total_eng,
    p_etapas: estudo.etapas.map((e) => ({
      numero: e.numero, nome: e.nome,
      itens: e.itens.map((i) => ({
        numero_item: i.numero_item, nome: i.nome, unidade: i.unidade, tipo: i.tipo, percentual: i.percentual ?? null,
        total_mo: i.total_mo, total_eng: i.total_eng, obs: i.obs,
      })),
    })),
    p_quantitativo: estudo.quantitativo,
  })
  if (error) return falha(error)
  return resposta(data)
})

async function servicoTemLancamento(servicoId) {
  const r = await lerExecucoes(obraAtual)
  return r.erro ? r : resposta(r.data.some((e) => e.servico_id === servicoId))
}

// Frente pelo nome; se ainda não existe nesta obra, nasce no fim da lista.
async function idDaFrente(nome) {
  const { data: achada, error } = await supabase.from('frentes').select('id').eq('obra_id', obraAtual).eq('nome', nome).maybeSingle()
  if (error) return falha(error)
  if (achada) return resposta(achada.id)
  const { data: todas, error: erroTodas } = await supabase.from('frentes').select('ordem').eq('obra_id', obraAtual)
  if (erroTodas) return falha(erroTodas)
  const ordem = Math.max(0, ...todas.map((f) => f.ordem)) + 1
  const { data: nova, error: erroNova } = await supabase.from('frentes').insert({ obra_id: obraAtual, nome, ordem }).select('id').single()
  if (erroNova) return falha(erroNova)
  return resposta(nova.id)
}

// Valor (ENG.) e custo (MO) de um serviço: campo vazio tira, campo que nem veio deixa como está.
async function gravarValorCliente(servicoId, texto) {
  const valor = lerNumero(texto)
  const { error } = valor === null
    ? await supabase.from('servicos_valores').delete().eq('servico_id', servicoId)
    : await supabase.from('servicos_valores').upsert({ obra_id: obraAtual, servico_id: servicoId, valor_cliente: valor }, { onConflict: 'servico_id' })
  return error ? falha(error) : resposta(true)
}

async function gravarCustoMo(servicoId, texto) {
  const valor = lerNumero(texto)
  const { error } = valor === null
    ? await supabase.from('servicos_custos').delete().eq('servico_id', servicoId)
    : await supabase.from('servicos_custos').upsert({ obra_id: obraAtual, servico_id: servicoId, custo_mo: valor }, { onConflict: 'servico_id' })
  return error ? falha(error) : resposta(true)
}

export const salvarServico = escolher(mockApi.salvarServico, async (dados) => {
  if (!ehSocio()) return recusa('Só sócio cadastra serviços.')
  if (!obraAtual) return recusa('Escolha uma obra antes de cadastrar serviços.')
  const lidos = await lerServicos(obraAtual)
  if (lidos.erro) return lidos
  const daObraAtual = lidos.data
  const existente = dados.id ? daObraAtual.find((x) => x.id === dados.id) : null
  if (dados.id && !existente) return recusa('Este serviço não é desta obra.')
  const r = conferirServico(dados, servicosDaCadeia(daObraAtual))
  if (!r.ok) return { data: null, erro: 'Confira os campos.', erros: r.erros }
  if (existente && existente.forma !== r.forma) {
    const t = await servicoTemLancamento(existente.id)
    if (t.erro) return t
    if (t.data) return { data: null, erro: 'Confira os campos.', erros: { unidade: 'Este serviço já tem lançamentos: não dá para trocar entre verba (vb) e quantidade.' } }
  }
  const frente = dados.frente.trim()
  const f = await idDaFrente(frente)
  if (f.erro) return f
  const linha = {
    frente_id: f.data, nome: dados.nome.trim(), unidade: dados.unidade, forma_medicao: r.forma,
    quantidade_prevista: r.prevista, duracao_dias: r.duracao, responsavel_id: dados.responsavel_id || null,
    observacao: (dados.obs ?? '').trim() || null,
  }
  // O número do item vem da planilha e é o que a medição guarda: trocar de frente não renumera.
  const { data: salvo, error } = existente
    ? await supabase.from('servicos').update(linha).eq('id', existente.id).eq('obra_id', obraAtual).select('id').single()
    : await supabase.from('servicos').insert({ ...linha, obra_id: obraAtual, tipo: 'Normal', numero_item: proximoNumeroItem(daObraAtual, frente) }).select('id').single()
  if (error) return falha(error)

  // Dependências: tira as que saíram, põe as que entraram (o banco recusa ciclo).
  const antes = existente?.deps ?? []
  const depois = dados.deps ?? []
  const sair = antes.filter((d) => !depois.includes(d))
  const entrar = depois.filter((d) => !antes.includes(d))
  if (sair.length) {
    const { error: e1 } = await supabase.from('servicos_dependencias').delete().eq('servico_id', salvo.id).in('depende_de_id', sair)
    if (e1) return recusa(`O serviço foi salvo, mas as dependências não (${traduzirErro(e1)}). Abra e salve de novo.`)
  }
  if (entrar.length) {
    const { error: e2 } = await supabase.from('servicos_dependencias').insert(entrar.map((d) => ({ obra_id: obraAtual, servico_id: salvo.id, depende_de_id: d })))
    if (e2) return recusa(`O serviço foi salvo, mas as dependências não (${traduzirErro(e2)}). Abra e salve de novo.`)
  }
  if ('valor' in dados) {
    const g = await gravarValorCliente(salvo.id, dados.valor)
    if (g.erro) return recusa(`O serviço foi salvo, mas o valor ao cliente não (${g.erro}). Abra e salve de novo.`)
  }
  if ('custo_mo' in dados) {
    const g = await gravarCustoMo(salvo.id, dados.custo_mo)
    if (g.erro) return recusa(`O serviço foi salvo, mas o custo de mão de obra não (${g.erro}). Abra e salve de novo.`)
  }
  const atualizados = await lerServicos(obraAtual)
  if (atualizados.erro) return atualizados
  return resposta(atualizados.data.find((x) => x.id === salvo.id))
})

export const excluirServico = escolher(mockApi.excluirServico, async (id) => {
  if (!ehSocio()) return recusa('Só sócio exclui serviços.')
  if (!obraAtual) return recusa('Escolha uma obra.')
  const [s, e] = await Promise.all([lerServicos(obraAtual), lerExecucoes(obraAtual)])
  if (s.erro || e.erro) return recusa(s.erro ?? e.erro)
  const servico = s.data.find((x) => x.id === id)
  if (!servico) return recusa('Serviço não encontrado nesta obra.')
  const impedimento = impedimentoParaExcluir(servico, s.data, e.data)
  if (impedimento) return recusa(impedimento)
  // Valor, custo e dependências dele saem junto (on delete cascade no banco).
  const { error } = await supabase.from('servicos').delete().eq('id', id).eq('obra_id', obraAtual)
  return error ? falha(error) : resposta(true)
})

export const definirPrestadorDoServico = escolher(mockApi.definirPrestadorDoServico, async (servicoId, contratadoId) => {
  if (!ehSocio()) return recusa('Só sócio escolhe o prestador.')
  if (!contratadoId) return recusa('Todo serviço precisa de um prestador.')
  const { data, error } = await supabase.from('servicos').update({ responsavel_id: contratadoId })
    .eq('id', servicoId).eq('obra_id', obraAtual).select('id')
  if (error) return falha(error)
  if (!data.length) return recusa('Serviço não encontrado nesta obra.')
  return resposta(true)
})

// ---------- Consultas que juntam obras: só sócio, uma consulta por tabela (nunca obra a obra) ----------
export const buscarBaseFaturamento = escolher(mockApi.buscarBaseFaturamento, async () => {
  if (!ehSocio()) return resposta([])
  const [o, e, s, v, m, k] = await Promise.all([
    listarObras('socio'), lerExecucoes(null), lerServicos(null), lerValores(null, true),
    supabase.from('medicoes').select(COLUNAS_MEDICAO),
    supabase.from('custos').select('obra_id, valor'),
  ])
  if (m.error || k.error) return falha(m.error ?? k.error)
  const erro = o.erro ?? e.erro ?? s.erro ?? v.erro
  if (erro) return recusa(erro)
  const medicoes = m.data.map(lerMedicao)
  // A obra de demonstração não entra em nenhuma soma dos sócios.
  return resposta(o.data.filter((obra) => !obra.demonstracao).map((obra) => ({
    obra,
    itens: itensComValor(s.data.filter((x) => x.obra_id === obra.id), v.data),
    servicos: servicosDaCadeia(s.data.filter((x) => x.obra_id === obra.id)),
    execucoes: e.data.filter((x) => x.obra_id === obra.id),
    medicoes: medicoes.filter((x) => x.obra_id === obra.id),
    custos: k.data.filter((x) => x.obra_id === obra.id).map((x) => ({ ...x, valor: Number(x.valor) })),
  })))
})

export const buscarBaseGestao = escolher(mockApi.buscarBaseGestao, async () => {
  if (!ehSocio()) return resposta([])
  const [o, e, d, s, t, q] = await Promise.all([
    listarObras('socio'), lerExecucoes(null),
    supabase.from('diarios').select('id, obra_id, data, status, qtd_pessoas'),
    lerServicos(null),
    supabase.from('tarefas').select(COLUNAS_TAREFA),
    supabase.from('cotacoes').select('id, obra_id, titulo, status, escolhida'),
  ])
  if (d.error || t.error || q.error) return falha(d.error ?? t.error ?? q.error)
  if (o.erro || e.erro || s.erro) return recusa(o.erro ?? e.erro ?? s.erro)
  return resposta(o.data.map((obra) => ({
    obra,
    servicos: servicosDaCadeia(s.data.filter((x) => x.obra_id === obra.id)),
    execucoes: e.data.filter((x) => x.obra_id === obra.id),
    diarios: d.data.filter((x) => x.obra_id === obra.id),
    tarefas: t.data.filter((x) => x.obra_id === obra.id),
    cotacoes: q.data.filter((x) => x.obra_id === obra.id),
  })))
})

// ---------- Contratados (banco desde 28/11/2026) ----------
// A equipe é da empresa, sem obra_id. O cliente não recebe a lista (a RLS só deixa ele ler quem
// aparece num diário aprovado da obra dele, e o app usa isso só para pôr o nome no diário).
// Os contratados marcados como demonstração só aparecem na obra de demonstração.
const COLUNAS_CONTRATADO = 'id, nome, funcao, tipo, empresa, ativo, demonstracao'
async function lerContratados() {
  const { data, error } = await supabase.from('contratados').select(COLUNAS_CONTRATADO).order('nome')
  if (error) return falha(error)
  return resposta(data.map((c) => ({ ...c, funcao: c.funcao ?? '', empresa: c.empresa ?? '' })))
}

export const listarContratados = escolher(mockApi.listarContratados, async () => {
  if (ehCliente()) return resposta([])
  const [r, o] = await Promise.all([lerContratados(), buscarObraAtual()])
  if (r.erro) return r
  const naDemonstracao = !!o.data?.demonstracao
  return resposta(r.data.filter((c) => c.ativo !== false && (naDemonstracao || !c.demonstracao)))
})

export const salvarContratado = escolher(mockApi.salvarContratado, async (dados) => {
  if (!ehSocio()) return recusa('Só sócio cadastra contratados.')
  if (!dados.nome || dados.nome.trim().length < 2) return recusa('Digite o nome.')
  const campos = {
    nome: dados.nome.trim(), funcao: dados.funcao?.trim() || null, empresa: dados.empresa?.trim() || null,
    tipo: dados.tipo === 'Funcionário' ? 'Funcionário' : 'Prestador',
  }
  const consulta = dados.id
    ? supabase.from('contratados').update(campos).eq('id', dados.id)
    : supabase.from('contratados').insert(campos)
  const { data, error } = await consulta.select(COLUNAS_CONTRATADO).single()
  return error ? falha(error) : resposta(data)
})

// ---------- Custos da obra (banco desde 28/11/2026; só sócios) ----------
// O gasto real: diária, material, frete. Pode dizer de qual contratado é (pagamento da equipe),
// e é isso que desconta do líquido no Faturamento e vira a linha do gasto na Evolução.
const COLUNAS_CUSTO = 'id, obra_id, data, descricao, categoria, valor, pago, contratado_id, contratados(nome)'
const lerCusto = ({ contratados: c, ...k }) => ({ ...k, valor: Number(k.valor), contratado: c?.nome ?? '' })

export const listarCustos = escolher(mockApi.listarCustos, async () => {
  if (!temModulo('custos') || !obraAtual) return resposta([])
  const { data, error } = await supabase.from('custos').select(COLUNAS_CUSTO).eq('obra_id', obraAtual).order('data', { ascending: false })
  return error ? falha(error) : resposta(data.map(lerCusto))
})

export const salvarCusto = escolher(mockApi.salvarCusto, async (dados) => {
  if (!temModulo('custos')) return recusa('Você não tem o módulo Custos da obra.')
  if (!obraAtual) return recusa('Escolha uma obra antes de lançar custo.')
  const r = conferirCusto(dados)
  if (!r.ok) return { data: null, erro: 'Confira os campos.', erros: r.erros }
  const campos = {
    data: dados.data, descricao: dados.descricao.trim(), categoria: dados.categoria, valor: r.valor,
    pago: !!dados.pago, contratado_id: dados.contratado_id || null,
  }
  const consulta = dados.id
    ? supabase.from('custos').update(campos).eq('id', dados.id).eq('obra_id', obraAtual)
    : supabase.from('custos').insert({ ...campos, obra_id: obraAtual })
  const { data, error } = await consulta.select(COLUNAS_CUSTO)
  if (error) return falha(error)
  return data.length ? resposta(lerCusto(data[0])) : recusa('Este custo não é desta obra.')
})

export const excluirCusto = escolher(mockApi.excluirCusto, async (id) => {
  if (!temModulo('custos')) return recusa('Você não tem o módulo Custos da obra.')
  const { data, error } = await supabase.from('custos').delete().eq('id', id).eq('obra_id', obraAtual).select('id')
  if (error) return falha(error)
  return data.length ? resposta(true) : recusa('Custo não encontrado nesta obra.')
})

// ---------- Tarefas (banco desde 28/11/2026; só sócios) ----------
const COLUNAS_TAREFA = 'id, obra_id, titulo, responsavel, prazo, prioridade, status'

export const listarTarefas = escolher(mockApi.listarTarefas, async () => {
  if (!ehSocio() || !obraAtual) return resposta([])
  const { data, error } = await supabase.from('tarefas').select(COLUNAS_TAREFA).eq('obra_id', obraAtual)
  return error ? falha(error) : resposta(data)
})

// Comparativo explícito: a pessoa pediu para ver todas as obras, e cada tarefa diz de qual é.
export const listarTarefasDeTodasAsObras = escolher(mockApi.listarTarefasDeTodasAsObras, async () => {
  if (!ehSocio()) return resposta([])
  const { data, error } = await supabase.from('tarefas').select(`${COLUNAS_TAREFA}, obras(codigo)`)
  if (error) return falha(error)
  return resposta(data.map(({ obras: o, ...t }) => ({ ...t, obra_codigo: o?.codigo ?? '' })))
})

export const criarTarefa = escolher(mockApi.criarTarefa, async (dados) => {
  if (!ehSocio()) return recusa('Só sócio cria tarefa.')
  const r = conferirTarefa(dados)
  if (!r.ok) return { data: null, erro: 'Confira os campos.', erros: r.erros }
  const { data, error } = await supabase.from('tarefas').insert({
    obra_id: dados.obra_id, titulo: dados.titulo.trim(), responsavel: dados.responsavel, prazo: dados.prazo,
    prioridade: dados.prioridade ?? 'Média', status: 'Pendente',
  }).select(COLUNAS_TAREFA).single()
  return error ? falha(error) : resposta(data)
})

export const mudarStatusTarefa = escolher(mockApi.mudarStatusTarefa, async (id, status) => {
  if (!ehSocio()) return recusa('Só sócio altera tarefa.')
  const { data, error } = await supabase.from('tarefas').update({ status }).eq('id', id).select(COLUNAS_TAREFA)
  if (error) return falha(error)
  return data.length ? resposta(data[0]) : recusa('Tarefa não encontrada.')
})

export const excluirTarefa = escolher(mockApi.excluirTarefa, async (id) => {
  if (!ehSocio()) return recusa('Só sócio apaga tarefa.')
  const { data, error } = await supabase.from('tarefas').delete().eq('id', id).select('id')
  if (error) return falha(error)
  return data.length ? resposta(true) : recusa('Tarefa não encontrada.')
})

// ---------- Compras: o quadro de concorrência (banco desde 28/11/2026) ----------
// O sócio monta a cotação com a lista de itens e cadastra cada fornecedor: o PDF da proposta da
// loja (pasta privada "propostas") e, digitados olhando o PDF, o valor unitário de cada item,
// frete, prazo e pagamento. O cliente só vê depois de enviada (status diferente de "Em cotação",
// na RLS) e escolhe UMA loja pela função escolher_fornecedor. Regras do quadro: lib/compras.js.
const COLUNAS_COTACAO = 'id, obra_id, titulo, status, escolhida, escolhida_em, created_at, '
  + 'cotacoes_itens(id, descricao, unidade, quantidade, ordem), '
  + 'cotacoes_propostas(id, fornecedor, valor, prazo, condicoes, frete, desconto, desconto_tipo, observacao, arquivo, ordem, cotacoes_precos(item_id, valor_unitario)), '
  + 'cotacoes_comentarios(id, autor, texto, created_at)'
const ddmmDe = (quando) => new Date(quando).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
const lerCotacao = ({ cotacoes_itens: it = [], cotacoes_propostas: p = [], cotacoes_comentarios: c = [], ...q }) => ({
  ...q,
  itens: [...it].sort((a, b) => a.ordem - b.ordem).map((i) => ({ ...i, quantidade: Number(i.quantidade) })),
  propostas: [...p].sort((a, b) => a.ordem - b.ordem).map(({ cotacoes_precos: pr = [], ...x }) => ({
    ...x, valor: Number(x.valor), frete: Number(x.frete ?? 0), desconto: Number(x.desconto ?? 0),
    precos: Object.fromEntries(pr.map((y) => [y.item_id, Number(y.valor_unitario)])),
  })),
  comentarios: [...c].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((x) => [x.autor, ddmmDe(x.created_at), x.texto]),
})

export const listarCotacoes = escolher(mockApi.listarCotacoes, async () => {
  if (ehEquipeSem('compras') || !obraAtual) return resposta([])
  const { data, error } = await supabase.from('cotacoes').select(COLUNAS_COTACAO).eq('obra_id', obraAtual).order('created_at', { ascending: false })
  return error ? falha(error) : resposta(data.map(lerCotacao))
})

// Cria a cotação com a lista de itens (ela nasce "Em cotação": o cliente ainda não vê).
export const criarCotacao = escolher(mockApi.criarCotacao, async ({ titulo, itens = [] }) => {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  if (!obraAtual) return recusa('Escolha uma obra antes.')
  const r = conferirCotacao({ titulo, itens })
  if (r.erro) return recusa(r.erro)
  const id = crypto.randomUUID()
  const { error } = await supabase.from('cotacoes').insert({ id, obra_id: obraAtual, titulo: titulo.trim() })
  if (error) return falha(error)
  const { error: erroI } = await supabase.from('cotacoes_itens').insert(r.itens.map((i) => ({ ...i, cotacao_id: id, obra_id: obraAtual })))
  if (erroI) {
    await supabase.from('cotacoes').delete().eq('id', id)
    return falha(erroI)
  }
  return resposta({ id })
})

// Troca a lista de itens (só enquanto "Em cotação"): muda os que ficaram, cria os novos e apaga os
// que saíram (com os preços deles).
export const salvarItensCotacao = escolher(mockApi.salvarItensCotacao, async (cotacao, itens) => {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  if (cotacao.status !== 'Em cotação') return recusa('Os itens só mudam antes de enviar ao cliente.')
  const r = conferirItens(itens)
  if (r.erro) return recusa(r.erro)
  const ficam = r.itens.filter((i) => i.id)
  const saem = cotacao.itens.filter((i) => !ficam.some((f) => f.id === i.id)).map((i) => i.id)
  if (saem.length) {
    const { error } = await supabase.from('cotacoes_itens').delete().in('id', saem).eq('cotacao_id', cotacao.id)
    if (error) return falha(error)
  }
  for (const i of ficam) {
    const { error } = await supabase.from('cotacoes_itens').update({ descricao: i.descricao, unidade: i.unidade, quantidade: i.quantidade, ordem: i.ordem }).eq('id', i.id).eq('cotacao_id', cotacao.id)
    if (error) return falha(error)
  }
  const novos = r.itens.filter((i) => !i.id)
  if (novos.length) {
    const { error } = await supabase.from('cotacoes_itens').insert(novos.map((i) => ({ ...i, cotacao_id: cotacao.id, obra_id: obraAtual })))
    if (error) return falha(error)
  }
  return resposta(true)
})

// Um fornecedor da cotação: dados, preços por item e (se veio) o PDF da proposta.
export const salvarFornecedor = escolher(mockApi.salvarFornecedor, async (cotacao, dados, arquivo = null) => {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  if (cotacao.status === 'Comprado') return recusa('Esta cotação já foi comprada.')
  const r = conferirFornecedor(dados, cotacao.itens)
  if (r.erro) return recusa(r.erro)
  const id = dados.id ?? crypto.randomUUID()
  const anterior = cotacao.propostas.find((p) => p.id === dados.id)
  let caminho = anterior?.arquivo ?? null
  if (arquivo) {
    const problema = problemaDoPdf(arquivo)
    if (problema) return recusa(problema)
    caminho = `${obraAtual}/${cotacao.id}/${id}-${Date.now()}.${extensaoDe(arquivo)}`
    const { error: erroArq } = await supabase.storage.from('propostas').upload(caminho, arquivo, { contentType: arquivo.type || 'application/pdf', upsert: false })
    if (erroArq) return recusa(`O PDF não subiu: ${erroArq.message}. Nada foi salvo.`)
  }
  const linha = { fornecedor: r.fornecedor, valor: r.valor, prazo: r.prazo, condicoes: r.condicoes, frete: r.frete, desconto: r.desconto, desconto_tipo: r.desconto_tipo, observacao: r.observacao, arquivo: caminho }
  const { error } = anterior
    ? await supabase.from('cotacoes_propostas').update(linha).eq('id', id).eq('cotacao_id', cotacao.id)
    : await supabase.from('cotacoes_propostas').insert({ ...linha, id, cotacao_id: cotacao.id, obra_id: obraAtual, ordem: cotacao.propostas.length })
  if (error) {
    if (arquivo) await supabase.storage.from('propostas').remove([caminho])
    return falha(error)
  }
  const { error: erroDel } = await supabase.from('cotacoes_precos').delete().eq('proposta_id', id)
  if (erroDel) return falha(erroDel)
  if (r.precos.length) {
    const { error: erroP } = await supabase.from('cotacoes_precos')
      .insert(r.precos.map((p) => ({ ...p, proposta_id: id, cotacao_id: cotacao.id, obra_id: obraAtual })))
    if (erroP) return recusa(`A loja foi salva, mas os preços não (${traduzirErro(erroP)}). Abra e salve de novo.`)
  }
  if (arquivo && anterior?.arquivo) await supabase.storage.from('propostas').remove([anterior.arquivo])
  return resposta({ id })
})

export const excluirFornecedor = escolher(mockApi.excluirFornecedor, async (cotacao, proposta) => {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  if (cotacao.status !== 'Em cotação') return recusa('Fornecedor só sai antes de enviar ao cliente.')
  const { data, error } = await supabase.from('cotacoes_propostas').delete().eq('id', proposta.id).eq('cotacao_id', cotacao.id).select('id')
  if (error) return falha(error)
  if (!data.length) return recusa('Fornecedor não encontrado.')
  if (proposta.arquivo) await supabase.storage.from('propostas').remove([proposta.arquivo])
  return resposta(true)
})

// Link de 5 minutos para abrir o PDF da proposta.
export const abrirPropostaPdf = escolher(mockApi.abrirPropostaPdf, async (caminho) => {
  if (!caminho) return recusa('Esta loja não tem PDF anexado.')
  const { data, error } = await supabase.storage.from('propostas').createSignedUrl(caminho, 300)
  return error ? recusa(`Não deu para abrir o PDF: ${error.message}`) : resposta(data.signedUrl)
})

// O cliente (ou o sócio, por ele) escolhe UMA loja para a cotação toda.
export const escolherFornecedor = escolher(mockApi.escolherFornecedor, async (cotacaoId, propostaId, comentario = '') => {
  if (!ehSocio() && !ehCliente()) return recusa('Sem permissão para escolher o fornecedor.')
  const { error } = await supabase.rpc('escolher_fornecedor', { p_cotacao: cotacaoId, p_proposta: propostaId, p_comentario: comentario ?? '' })
  return error ? falha(error) : resposta(true)
})

// Enviar ao cliente, marcar o escolhido (com o fornecedor) e marcar comprado.
export const mudarStatusCotacao = escolher(mockApi.mudarStatusCotacao, async (id, status, escolhida = null) => {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  if (status === 'Escolhido' && !escolhida) return recusa('Escolha o fornecedor.')
  const campos = { status, ...(status === 'Escolhido' ? { escolhida } : {}), ...(status === 'Em cotação' || status === 'Aguardando cliente' ? { escolhida: null } : {}) }
  const { data, error } = await supabase.from('cotacoes').update(campos).eq('id', id).eq('obra_id', obraAtual).select('id')
  if (error) return falha(error)
  return data.length ? resposta(true) : recusa('Cotação não encontrada nesta obra.')
})

export const excluirCotacao = escolher(mockApi.excluirCotacao, async (id) => {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  const { data: arquivos } = await supabase.from('cotacoes_propostas').select('arquivo').eq('cotacao_id', id)
  const { data, error } = await supabase.from('cotacoes').delete().eq('id', id).eq('obra_id', obraAtual).select('id')
  if (error) return falha(error)
  if (!data.length) return recusa('Só se apaga cotação que ainda não foi enviada ao cliente.')
  const caminhos = (arquivos ?? []).map((x) => x.arquivo).filter(Boolean)
  if (caminhos.length) await supabase.storage.from('propostas').remove(caminhos)
  return resposta(true)
})

export const comentarCotacao = escolher(mockApi.comentarCotacao, async (id, autor, texto) => {
  if (!ehSocio() && !ehCliente()) return recusa('Sem permissão para comentar.')
  if (!texto || !texto.trim()) return recusa('Escreva o comentário.')
  const { error } = await supabase.from('cotacoes_comentarios')
    .insert({ cotacao_id: id, obra_id: obraAtual, autor: autor || nomeAtual || 'Sem nome', texto: texto.trim() })
  if (error) return error.code === '42501' ? recusa('Esta cotação não está aberta para comentário.') : falha(error)
  return resposta(true)
})

// ---------- Usuários (banco desde 28/11/2026) ----------
// Criar o login e trocar a senha de outra pessoa pedem a chave de administrador do Supabase, que
// nunca mora no app: quem faz é a função "usuarios" no servidor (supabase/functions/usuarios), que
// antes confere se quem pede é sócio ativo. Perfil, situação, telas e obras a RLS já deixa o
// sócio mudar daqui; os gatilhos do banco impedem alguém de mexer no próprio acesso.
export const listarUsuarios = escolher(mockApi.listarUsuarios, async () => {
  if (!ehSocio()) return resposta([])
  const [p, m] = await Promise.all([
    supabase.from('profiles').select('id, nome, email, perfil, situacao, telas_bloqueadas, modulos').order('nome'),
    supabase.from('membros').select('profile_id, obra_id'),
  ])
  if (p.error || m.error) return falha(p.error ?? m.error)
  return resposta(p.data.map((u) => ({
    ...u,
    role: u.perfil ?? 'pendente',
    telas_bloqueadas: u.telas_bloqueadas ?? [],
    modulos: u.modulos ?? [],
    obras: m.data.filter((x) => x.profile_id === u.id).map((x) => x.obra_id),
  })))
})

// A função responde { id } ou { erro } (a frase para a pessoa). Com erro HTTP, o supabase-js
// guarda a resposta em error.context.
async function chamarFuncaoUsuarios(corpo) {
  const { data, error } = await supabase.functions.invoke('usuarios', { body: corpo })
  if (error) {
    let frase = null
    try { frase = (await error.context?.json?.())?.erro ?? null } catch { frase = null }
    if (error.context?.status === 401) frase = 'Seu login terminou (você saiu em outro aparelho ou ficou muito tempo parado). Toque em Sair, entre de novo e repita.'
    return recusa(frase ?? 'Não foi possível falar com o servidor de acessos. Confira a internet e tente de novo.')
  }
  if (data?.erro) return recusa(data.erro)
  return resposta(data)
}

export const salvarUsuario = escolher(mockApi.salvarUsuario, async ({ obras = [], ...dados }) => {
  if (!ehSocio()) return recusa('Só sócio cadastra usuários.')
  const lista = await listarUsuarios()
  if (lista.erro) return lista
  const r = conferirUsuario({ ...dados, obras }, lista.data)
  if (!r.ok) return { data: null, erro: 'Confira os campos.', erros: r.erros }

  const novo = !dados.id
  let id = dados.id
  if (novo) {
    const criado = await chamarFuncaoUsuarios({ acao: 'criar', nome: dados.nome.trim(), cpf: soDigitos(dados.cpf), senha: dados.senha })
    if (criado.erro) return criado
    id = criado.data.id
  }
  const depois = (msg) => recusa(novo ? `O acesso foi criado, mas ${msg}. Abra a pessoa na lista e salve de novo.` : msg)

  // O próprio acesso (perfil, situação, telas e obras) não se muda: o banco recusaria.
  const { data: sessao } = await supabase.auth.getSession()
  const souEu = sessao?.session?.user?.id === id
  const campos = { nome: dados.nome.trim() }
  if (!souEu) {
    Object.assign(campos, {
      perfil: dados.role,
      situacao: dados.situacao === 'bloqueado' ? 'bloqueado' : 'ativo',
      telas_bloqueadas: dados.telas_bloqueadas ?? [],
      // Módulos só valem para a Equipe; quem muda para outro perfil perde os módulos.
      modulos: dados.role === 'auxiliar' ? (dados.modulos ?? []) : [],
    })
  }
  const { error } = await supabase.from('profiles').update(campos).eq('id', id)
  if (error) return depois(`o perfil não foi salvo (${traduzirErro(error)})`)

  if (!souEu) {
    // Sócio vê todas as obras: não fica em membros. Os outros, só as marcadas.
    const antes = lista.data.find((u) => u.id === id)?.obras ?? []
    const querem = dados.role === 'socio' ? [] : obras
    const tirar = antes.filter((o) => !querem.includes(o))
    const por = querem.filter((o) => !antes.includes(o))
    if (tirar.length) {
      const { error: e } = await supabase.from('membros').delete().eq('profile_id', id).in('obra_id', tirar)
      if (e) return depois(`as obras não foram salvas (${traduzirErro(e)})`)
    }
    if (por.length) {
      const { error: e } = await supabase.from('membros').insert(por.map((obra_id) => ({ obra_id, profile_id: id })))
      if (e) return depois(`as obras não foram salvas (${traduzirErro(e)})`)
    }
  }
  return resposta({ id })
})

// Senha nova para outra pessoa (a própria se troca em Meu perfil).
export const trocarSenhaDeUsuario = escolher(mockApi.trocarSenhaDeUsuario, async (id, senha) => {
  if (!ehSocio()) return recusa('Só sócio troca a senha de outra pessoa.')
  if (!senha || senha.length < SENHA_MINIMA) return recusa(`A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`)
  return chamarFuncaoUsuarios({ acao: 'senha', id, senha })
})

// ---------- Excluir (28/11/2026) ----------
// Acesso e obra passam pela função do servidor: apagar um login pede a chave de administrador,
// e apagar uma obra mexe em tabelas que o app não apaga direto (custos MO, quantitativo).
// A função só exclui o que não tem histórico; o resto se bloqueia (acesso) ou fica (obra com diário).
export const excluirUsuario = escolher(mockApi.excluirUsuario, async (id) => {
  if (!ehSocio()) return recusa('Só sócio exclui acesso.')
  return chamarFuncaoUsuarios({ acao: 'excluir', id })
})

export const excluirObra = escolher(mockApi.excluirObra, async (id) => {
  if (!ehSocio()) return recusa('Só sócio exclui obra.')
  const { data: fotos } = await supabase.from('fotos').select('url').eq('obra_id', id)
  const docs = await documentosDaObra(id)
  const r = await chamarFuncaoUsuarios({ acao: 'excluir_obra', id })
  if (!r.erro) {
    await apagarArquivos(fotos)
    const caminhos = (docs.data ?? []).map((d) => d.caminho).filter(Boolean)
    if (caminhos.length) await supabase.storage.from('documentos').remove(caminhos)
  }
  return r
})

// Diário: o sócio apaga enquanto não foi aprovado (RLS); equipe, lançamentos e fotos saem junto.
export const excluirDiario = escolher(mockApi.excluirDiario, async (id) => {
  if (!ehSocio()) return recusa('Só sócio exclui diário.')
  const { data: fotos } = await supabase.from('fotos').select('url').eq('diario_id', id).eq('obra_id', obraAtual)
  const { data, error } = await supabase.from('diarios').delete().eq('id', id).eq('obra_id', obraAtual).select('id')
  if (error) return falha(error)
  if (!data.length) return recusa('Diário aprovado não se exclui.')
  await apagarArquivos(fotos)
  return resposta({ id })
})

// Arquivos das fotos que saíram junto com o diário ou a obra (se falhar, só sobra arquivo solto).
async function apagarArquivos(fotos) {
  const caminhos = (fotos ?? []).map((f) => f.url).filter(Boolean)
  for (let i = 0; i < caminhos.length; i += 100) await supabase.storage.from('fotos').remove(caminhos.slice(i, i + 100))
}

// ---------- Medições ao cliente (banco desde 28/11/2026) ----------
// Regras em lib/medicoes.js; no banco, um gatilho trava os itens de medição fechada e não deixa
// um item passar de 100%. O cliente só recebe as Fechadas e Pagas (RLS); o auxiliar, nada.
const COLUNAS_MEDICAO = 'id, obra_id, numero, data, vencimento, status, data_pagamento, observacao, medicoes_itens(servico_id, percentual, valor)'
const lerMedicao = ({ medicoes_itens: itens = [], ...m }) => {
  const lista = itens.map((i) => ({ servico_id: i.servico_id, percentual: Number(i.percentual), valor: Number(i.valor) }))
  return { ...m, itens: lista, valor_total: Math.round(lista.reduce((t, i) => t + i.valor, 0) * 100) / 100 }
}

export const listarMedicoes = escolher(mockApi.listarMedicoes, async () => {
  if (ehEquipeSem('medicoes', 'custos') || !obraAtual) return resposta([])
  const { data, error } = await supabase.from('medicoes').select(COLUNAS_MEDICAO).eq('obra_id', obraAtual).order('numero', { ascending: false })
  return error ? falha(error) : resposta(data.map(lerMedicao))
})

// Nova (sem id) ou rascunho em edição. lancamentos: [{ servico_id, percentual, valor }] só com % > 0.
export const salvarMedicao = escolher(mockApi.salvarMedicao, async ({ id, data, observacao, lancamentos }) => {
  if (!temModulo('medicoes')) return recusa('Você não tem o módulo Medições.')
  if (!obraAtual) return recusa('Escolha uma obra.')
  let medicaoId = id
  if (!medicaoId) {
    const { data: ultima, error: e1 } = await supabase.from('medicoes').select('numero').eq('obra_id', obraAtual).order('numero', { ascending: false }).limit(1)
    if (e1) return falha(e1)
    const { data: nova, error: e2 } = await supabase.from('medicoes')
      .insert({ obra_id: obraAtual, numero: (ultima[0]?.numero ?? 0) + 1, data, observacao: observacao || null }).select('id').single()
    if (e2) return falha(e2)
    medicaoId = nova.id
  } else {
    const { error } = await supabase.from('medicoes').update({ data, observacao: observacao || null }).eq('id', medicaoId).eq('obra_id', obraAtual)
    if (error) return falha(error)
  }
  // Os itens são trocados inteiros: o gatilho do banco recusa se a medição já estiver fechada.
  const { error: e3 } = await supabase.from('medicoes_itens').delete().eq('medicao_id', medicaoId).eq('obra_id', obraAtual)
  if (e3) return falha(e3)
  if (lancamentos.length) {
    const { error: e4 } = await supabase.from('medicoes_itens')
      .insert(lancamentos.map((l) => ({ obra_id: obraAtual, medicao_id: medicaoId, servico_id: l.servico_id, percentual: l.percentual, valor: l.valor })))
    if (e4) return falha(e4)
  }
  return resposta({ id: medicaoId })
})

async function mudarMedicao(id, statusAntes, campos) {
  const { data, error } = await supabase.from('medicoes').update(campos)
    .eq('id', id).eq('obra_id', obraAtual).eq('status', statusAntes).select('id')
  if (error) return falha(error)
  return data.length ? resposta({ id }) : recusa('A medição mudou enquanto você olhava. Recarregue a tela.')
}

// Fechar = mandar ao cliente, com o vencimento. Os itens ficam travados.
export const fecharMedicao = escolher(mockApi.fecharMedicao, async (id, vencimento) => {
  if (!temModulo('medicoes')) return recusa('Você não tem o módulo Medições.')
  if (!vencimento) return recusa('Escolha a data de vencimento.')
  return mudarMedicao(id, 'Rascunho', { status: 'Fechada', vencimento })
})

export const marcarMedicaoPaga = escolher(mockApi.marcarMedicaoPaga, async (id, dataPagamento) => {
  if (!temModulo('medicoes')) return recusa('Você não tem o módulo Medições.')
  if (!dataPagamento) return recusa('Escolha a data em que o cliente pagou.')
  return mudarMedicao(id, 'Fechada', { status: 'Paga', data_pagamento: dataPagamento })
})

// Lançou o pagamento errado: volta para "a receber".
export const desfazerPagamento = escolher(mockApi.desfazerPagamento, async (id) => {
  if (!temModulo('medicoes')) return recusa('Você não tem o módulo Medições.')
  return mudarMedicao(id, 'Paga', { status: 'Fechada', data_pagamento: null })
})

export const mudarVencimento = escolher(mockApi.mudarVencimento, async (id, vencimento) => {
  if (!temModulo('medicoes')) return recusa('Você não tem o módulo Medições.')
  if (!vencimento) return recusa('Escolha a data de vencimento.')
  return mudarMedicao(id, 'Fechada', { vencimento })
})

// Rascunho sempre; fechada ou paga, só a última da obra (o banco confere). Os itens saem junto, e a
// porcentagem volta para o serviço. No Gestão MPA, a conta a receber dela também sai (gatilho no banco).
export const excluirMedicao = escolher(mockApi.excluirMedicao, async (id) => {
  if (!ehSocio()) return recusa('Só sócio exclui medição.')
  const { data, error } = await supabase.from('medicoes').delete().eq('id', id).eq('obra_id', obraAtual).select('id')
  if (error) return falha(error)
  return data.length ? resposta({ id }) : recusa('Só a última medição da obra pode ser excluída.')
})

// Contas a receber: todas as obras do sócio (a de demonstração é tirada em lib/medicoes.js).
export const buscarBaseReceber = escolher(mockApi.buscarBaseReceber, async () => {
  if (!ehSocio()) return resposta([])
  const [o, s, v, m] = await Promise.all([
    listarObras('socio'), lerServicos(null), lerValores(null, false),
    supabase.from('medicoes').select(COLUNAS_MEDICAO),
  ])
  if (m.error) return falha(m.error)
  if (o.erro || s.erro || v.erro) return recusa(o.erro ?? s.erro ?? v.erro)
  const medicoes = m.data.map(lerMedicao)
  return resposta(o.data.map((obra) => ({
    obra,
    itens: itensComValor(s.data.filter((x) => x.obra_id === obra.id), v.data),
    medicoes: medicoes.filter((x) => x.obra_id === obra.id),
  })))
})

// ---------- Aditivos (16/12/2026) ----------
// Sócio vê e mexe em tudo; o cliente recebe só os aprovados da obra dele (a regra do banco recorta).
// Aprovar e desfazer a aprovação passam por funções do banco: o aditivo vira item do orçamento.
const COLUNAS_ADITIVO = 'id, obra_id, numero, descricao, valor, data, situacao, observacao, aprovado_em, servico_id'
const lerAditivo = (a) => ({ ...a, valor: Number(a.valor) })

export const listarAditivos = escolher(mockApi.listarAditivos, async () => {
  if (!obraAtual || !(ehSocio() || ehCliente())) return resposta([])
  const { data, error } = await supabase.from('aditivos').select(COLUNAS_ADITIVO).eq('obra_id', obraAtual).order('numero')
  return error ? falha(error) : resposta(data.map(lerAditivo))
})

export const listarAditivosDeTodas = escolher(mockApi.listarAditivosDeTodas, async () => {
  if (!ehSocio()) return resposta([])
  const { data, error } = await supabase.from('aditivos').select(COLUNAS_ADITIVO).order('numero')
  return error ? falha(error) : resposta(data.map(lerAditivo))
})

export const salvarAditivo = escolher(mockApi.salvarAditivo, async (dados) => {
  if (!ehSocio()) return recusa('Só sócio lança aditivo.')
  if (!obraAtual) return recusa('Escolha uma obra.')
  const r = conferirAditivo(dados)
  if (!r.ok) return { data: null, erro: 'Confira os campos.', erros: r.erros }
  const linha = { descricao: r.descricao, valor: r.valor, data: dados.data, observacao: String(dados.observacao ?? '').trim() || null }
  if (dados.id) {
    const { data, error } = await supabase.from('aditivos').update({ ...linha, updated_at: new Date().toISOString() })
      .eq('id', dados.id).eq('obra_id', obraAtual).select(COLUNAS_ADITIVO)
    if (error) return falha(error)
    return data.length ? resposta(lerAditivo(data[0])) : recusa('Aditivo aprovado não muda. Volte para pendente antes de editar.')
  }
  const { data: existentes, error: e1 } = await supabase.from('aditivos').select('numero').eq('obra_id', obraAtual)
  if (e1) return falha(e1)
  const { data, error } = await supabase.from('aditivos')
    .insert({ ...linha, obra_id: obraAtual, numero: proximoNumero(existentes), situacao: 'Pendente' }).select(COLUNAS_ADITIVO)
  return error ? falha(error) : resposta(lerAditivo(data[0]))
})

// Pendente -> Aprovado (vira item), Aprovado -> Pendente (só sem medição), Pendente <-> Recusado.
export const mudarSituacaoAditivo = escolher(mockApi.mudarSituacaoAditivo, async (aditivo, situacao) => {
  if (!ehSocio()) return recusa('Só sócio muda aditivo.')
  if (situacao === 'Aprovado') {
    const { error } = await supabase.rpc('aprovar_aditivo', { p_aditivo: aditivo.id })
    return error ? falha(error) : resposta({ id: aditivo.id })
  }
  if (aditivo.situacao === 'Aprovado') {
    const { error } = await supabase.rpc('desfazer_aprovacao_aditivo', { p_aditivo: aditivo.id })
    if (error) return falha(error)
    if (situacao === 'Pendente') return resposta({ id: aditivo.id })
  }
  const { error } = await supabase.from('aditivos').update({ situacao, updated_at: new Date().toISOString() }).eq('id', aditivo.id)
  return error ? falha(error) : resposta({ id: aditivo.id })
})

export const excluirAditivo = escolher(mockApi.excluirAditivo, async (aditivo) => {
  if (!ehSocio()) return recusa('Só sócio apaga aditivo.')
  if (aditivo.situacao === 'Aprovado') return recusa('Aditivo aprovado não pode ser apagado. Volte para pendente antes.')
  const { data, error } = await supabase.from('aditivos').delete().eq('id', aditivo.id).select('id')
  if (error) return falha(error)
  return data.length ? resposta({ id: aditivo.id }) : recusa('Não foi possível apagar este aditivo.')
})

// ---------- Avisos no celular (17/12/2026, iguais aos do Gestão MPA antigo) ----------
// O celular se inscreve com a chave pública do banco e guarda o "endereço" dele em
// inscricoes_push. Quem manda os avisos é o carteiro (supabase/functions/avisos), a cada 5 minutos.
// Só sócio recebe. Regras de quando avisar: src/fin/lib/avisos.js.
const temPush = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function inscricaoAtual() {
  if (!temPush()) return null
  const registro = await navigator.serviceWorker.getRegistration()
  return (await registro?.pushManager.getSubscription()) ?? null
}

async function guardarInscricao(inscricao) {
  const { endpoint, keys } = inscricao.toJSON()
  const { error } = await supabase.from('inscricoes_push')
    .upsert({ endpoint, p256dh: keys.p256dh, auth: keys.auth }, { onConflict: 'endpoint' })
  return error ? falha(error) : resposta(true)
}

// 'instalar' | 'sem-suporte' | 'bloqueado' | 'ativo' | 'desligado' (ver fin/lib/notificacoes.js).
// Se já está ativo, regrava a inscrição em silêncio: o banco pode ter apagado uma que expirou.
export const situacaoNotificacoes = escolher(async () => resposta('sem-suporte'), async () => {
  try {
    const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
    const inscricao = await inscricaoAtual()
    const situacao = situacaoAviso({
      suporta: temPush(), ehIOS, instalado, inscrito: !!inscricao,
      permissao: temPush() ? Notification.permission : 'default',
    })
    // Inscrição deste aparelho presa a outra conta (saiu sem internet): mostra o botão de novo.
    if (situacao === 'ativo' && (await guardarInscricao(inscricao)).erro) return resposta('desligado')
    return resposta(situacao)
  } catch {
    return resposta('sem-suporte')
  }
})

// Tem que ser chamada direto do toque no botão: o iPhone só pergunta a permissão assim.
export const ativarNotificacoes = escolher(async () => recusa('Na pré-visualização não há avisos.'), async () => {
  try {
    const permissao = await Notification.requestPermission()
    if (permissao !== 'granted') return recusa('Sem a sua permissão o celular não mostra os avisos.')
    const { data: chave, error } = await supabase.rpc('chave_publica_push')
    if (error || !chave) return error ? falha(error) : recusa('O servidor de avisos ainda está se preparando. Tente de novo em 5 minutos.')
    const registro = await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    const nova = () => registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveEmBytes(chave) })
    const antiga = await registro.pushManager.getSubscription()
    let res = await guardarInscricao(antiga ?? (await nova()))
    // A antiga pode estar presa a outra conta (que saiu sem internet) ou a chaves velhas: troca por uma nova.
    if (res.erro && antiga) {
      await antiga.unsubscribe()
      res = await guardarInscricao(await nova())
    }
    if (res.erro) return res
    await registro.showNotification('Notificações ligadas', { body: 'Os avisos do Gestão MPA vão chegar neste aparelho.', icon: '/icons/icon-192.png', tag: 'ligou' })
    return resposta(true)
  } catch {
    return recusa('Não foi possível ligar as notificações. Confira a internet e tente de novo.')
  }
})

// Ao sair da conta, este aparelho para de receber os avisos dela.
export async function desligarNotificacoes() {
  try {
    if (USAR_MOCK || !supabase) return resposta(true)
    const inscricao = await inscricaoAtual()
    if (!inscricao) return resposta(true)
    await supabase.from('inscricoes_push').delete().eq('endpoint', inscricao.endpoint)
    await inscricao.unsubscribe()
    return resposta(true)
  } catch {
    return resposta(true)
  }
}

// ---------- Pix da medição (17/12/2026) ----------
// A chave Pix da MPA (uma linha só). Todo mundo logado lê (o cliente precisa para pagar); só sócio muda.
export const buscarPix = escolher(mockApi.buscarPix, async () => {
  const { data, error } = await supabase.from('pix_empresa').select('tipo, chave, nome, cidade').eq('id', 1).maybeSingle()
  return error ? falha(error) : resposta(data)
})

export const salvarPix = escolher(mockApi.salvarPix, async (pix) => {
  const erro = faltaNoPix(pix)
  if (erro) return recusa(erro)
  const { data, error } = await supabase.from('pix_empresa')
    .update({ tipo: pix.tipo, chave: pix.chave.trim(), nome: pix.nome.trim(), cidade: pix.cidade.trim(), updated_at: new Date().toISOString() })
    .eq('id', 1).select('tipo, chave, nome, cidade').maybeSingle()
  if (error) return falha(error)
  return data ? resposta(data) : recusa('Só sócio muda a chave Pix.')
})
