// DADOS DE EXEMPLO (mock): o miolo que a camada de dados usava antes do banco. Continua
// existindo por dois motivos: os testes rodam em cima dele (sem internet) e os módulos que
// ainda não foram para o banco leem daqui, via src/lib/dados.js. As telas nunca importam este arquivo.
//
// MULTI-OBRA: as telas não passam obra_id. A obra atual é definida aqui pelo contexto
// (definirObraAtual) e toda lista de lançamento sai recortada por ela.
// PERFIL: o recorte por perfil imita o que a RLS vai fazer no banco (auxiliar não recebe
// valor nenhum; cliente só recebe o aprovado e nunca custo).
import { faltaNoPix } from './pix.js'
import { conferirLogin } from './acesso.js'
import { conferirAditivo, proximoNumero } from './aditivos.js'
import { conferirCotacao, conferirFornecedor, conferirItens } from './compras.js'
import { emailDoCpf } from './cpf.js'
import { problemaNasDatas, servicosDaCadeia } from './cronograma.js'
import { problemaDaFoto, problemaDoPdf } from './fotos.js'
import { STATUS_DIARIO, pessoaNoDiario, pessoasDoDia, podeEditarDiario, problemaParaEnviar } from './diario.js'
import { conferirCusto, conferirDiario, conferirServico, impedimentoParaExcluir, lerNumero, proximoNumeroItem } from './lancamentos.js'
import * as mock from './mockData.js'
import { conferirObra, somenteDaObra } from './obras.js'
import { STATUS_KANBAN, conferirNaoRealizado, conferirRestricao, conferirSubatividade, somarSemanas } from './planejamento.js'
import { conferirTarefa } from './tarefas.js'
import { conferirUsuario } from './usuarios.js'

// O "hoje" do protótipo é uma data fixa dos dados de exemplo; as telas leem daqui, nunca do mock.
export { HOJE } from './mockData.js'

let obraAtual = null
let perfilAtual = null
let proximoId = 1
const novoId = (prefixo) => `${prefixo}-novo-${proximoId++}`

export function definirObraAtual(obraId) { obraAtual = obraId }
let modulosAtuais = []
export function definirPerfil(perfil, modulos = []) { perfilAtual = perfil; modulosAtuais = modulos }

// Mesmo formato que o Supabase vai devolver depois: { data, erro }.
const resposta = (data) => Promise.resolve({ data, erro: null })
const recusa = (erro) => Promise.resolve({ data: null, erro })
const daObra = (lista) => somenteDaObra(lista, obraAtual)
const ehSocio = () => perfilAtual === 'socio'
const ehCliente = () => perfilAtual === 'cliente'
const temModulo = (m) => ehSocio() || (perfilAtual === 'auxiliar' && modulosAtuais.includes(m))
const ehEquipeSem = (...mods) => perfilAtual === 'auxiliar' && !mods.some(temModulo)

// ---------- Entrada ----------
const semSenha = ({ senha_teste: _, ...u }) => u

export function entrar({ email, senha, porta }) {
  const r = conferirLogin({ email, senha, porta }, mock.usuarios)
  return r.ok ? resposta(semSenha(r.usuario)) : recusa(r.erro)
}

// No exemplo não há sessão guardada: abrir o app sempre pede o login.
export const minhaConta = () => resposta(null)
export const sair = () => resposta(true)
export const trocarSenha = () => resposta(true)

// ---------- Obras ----------
export function listarObras(perfil, usuarioId) {
  if (perfil === 'socio') return resposta([...mock.obras])
  const minhas = mock.membros.filter((m) => m.usuario_id === usuarioId).map((m) => m.obra_id)
  return resposta(mock.obras.filter((o) => minhas.includes(o.id)))
}

export function buscarObraAtual() {
  return resposta(mock.obras.find((o) => o.id === obraAtual) ?? null)
}

export function salvarObra(dados) {
  if (!ehSocio()) return recusa('Só sócio edita obra.')
  const r = conferirObra(dados, mock.obras)
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  const existente = mock.obras.find((o) => o.id === dados.id)
  if (existente) { Object.assign(existente, dados); return resposta(existente) }
  const nova = { documentos: [], foto: null, ...dados, id: novoId('obra') }
  mock.obras.push(nova)
  return resposta(nova)
}

// ---------- Serviços, diários e execuções ----------
export function listarServicos() {
  return resposta(daObra(mock.servicos))
}

// Cliente e arquiteta só veem diário aprovado.
const diariosVisiveis = () => daObra(mock.diarios).filter((d) => (!ehCliente() && perfilAtual !== 'arquiteta') || d.status === STATUS_DIARIO.aprovado)

export function listarDiarios() {
  const lista = diariosVisiveis().map((d) => ({
    ...d,
    qtd_servicos: mock.execucoes.filter((e) => e.diario_id === d.id).length,
    qtd_fotos: mock.fotos.filter((f) => f.diario_id === d.id).length,
  }))
  return resposta(lista.sort((a, b) => b.data.localeCompare(a.data)))
}

export function listarExecucoes() {
  const visiveis = new Set(diariosVisiveis().map((d) => d.id))
  return resposta(mock.execucoesComStatus().filter((e) => visiveis.has(e.diario_id)))
}

// Tudo o que a cascata precisa, de uma vez (no banco: três consultas filtradas pela obra).
export async function carregarCronograma() {
  const [{ data: obra }, { data: servicos }, { data: execucoes }] =
    await Promise.all([buscarObraAtual(), listarServicos(), listarExecucoes()])
  return { data: { obra, servicos: servicosDaCadeia(servicos), execucoes }, erro: null }
}

export function salvarDatasDoCronograma(etapas) {
  if (!ehSocio()) return recusa('Só sócio muda o cronograma.')
  for (const e of etapas) {
    const problema = problemaNasDatas(e, mock.HOJE)
    if (problema) return recusa(`${e.nome}: ${problema}`)
  }
  for (const e of etapas) {
    const s = daObra(mock.servicos).find((x) => x.id === e.id)
    if (!s) return recusa('Serviço não encontrado nesta obra.')
    Object.assign(s, { inicio_planejado: e.inicio_planejado || null, termino_planejado: e.termino_planejado || null, concluido_em: e.concluido_em || null })
  }
  return resposta(true)
}

export function buscarDiario(id) {
  const d = diariosVisiveis().find((x) => x.id === id)
  if (!d) return resposta(null)
  const pessoa = (cid) => mock.contratados.find((c) => c.id === cid)
  return resposta({
    ...d,
    // Nome de cada prestador e o que fez no dia: aparece para quem lê o diário, inclusive o cliente.
    equipe: (d.equipe ?? []).map((cid) => pessoaNoDiario(cid, pessoa(cid), d.atividades?.[cid], perfilAtual)),
    execucoes: mock.execucoes.filter((e) => e.diario_id === id).map((e) => {
      const s = mock.servicos.find((x) => x.id === e.servico_id)
      return { ...e, servico: s.nome, frente: s.frente, unidade: s.unidade, forma: s.forma, prestador: pessoa(s.responsavel_id)?.nome ?? '' }
    }),
    fotos: mock.fotos.filter((f) => f.diario_id === id),
  })
}

export function buscarDiarioDoDia(data) {
  const d = daObra(mock.diarios).find((x) => x.data === data)
  return d ? buscarDiario(d.id) : resposta(null)
}

// Mudam o mock em memória; na Etapa 7 viram update no banco.
function mudarStatus(id, status, extra = {}) {
  const d = daObra(mock.diarios).find((x) => x.id === id)
  if (!d) return recusa('Diário não encontrado nesta obra.')
  Object.assign(d, { status, ...extra })
  return resposta(d)
}
const diarioDaObra = (id) => daObra(mock.diarios).find((x) => x.id === id)
const podeMexerNoDiario = (id) => podeEditarDiario(perfilAtual, diarioDaObra(id)?.status)
export function enviarDiario(id) {
  if (!podeMexerNoDiario(id)) return recusa('Sem permissão para enviar este diário.')
  const d = diarioDaObra(id)
  const problema = d && problemaParaEnviar(d)
  if (problema) return recusa(problema)
  return mudarStatus(id, STATUS_DIARIO.enviado, { comentario_devolucao: null })
}
const estaEnviado = (id) => diarioDaObra(id)?.status === STATUS_DIARIO.enviado
export function aprovarDiario(id) {
  if (!ehSocio()) return recusa('Só sócio aprova.')
  if (!estaEnviado(id)) return recusa('Só dá para aprovar um diário enviado.')
  return mudarStatus(id, STATUS_DIARIO.aprovado)
}
export function devolverDiario(id, comentario) {
  if (!ehSocio()) return recusa('Só sócio devolve.')
  if (!estaEnviado(id)) return recusa('Só dá para devolver um diário enviado.')
  if (!comentario || !comentario.trim()) return recusa('Escreva o motivo da devolução.')
  return mudarStatus(id, STATUS_DIARIO.devolvido, { comentario_devolucao: comentario.trim() })
}

// Grava o diário inteiro: clima, equipe, o que cada um fez, ocorrências e as quantidades lançadas.
// Cria o diário se ainda não existir nesse dia nesta obra. O status não muda aqui.
export function salvarDiario({ id, data, clima_manha, clima_tarde, ocorrencias, equipe = [], atividades = {}, lancamentos = [] }) {
  if (!ehSocio() && perfilAtual !== 'auxiliar') return recusa('Cliente só visualiza o diário.')
  if (!obraAtual) return recusa('Escolha uma obra antes de lançar o diário.')
  let d = daObra(mock.diarios).find((x) => (id ? x.id === id : x.data === data))
  if (id && !d) return recusa('Este diário não é desta obra.')
  if (d && !podeMexerNoDiario(d.id)) return recusa('Sem permissão para alterar este diário.')
  const r = conferirDiario({ data, lancamentos, diarioId: d?.id ?? null }, servicosDaCadeia(daObra(mock.servicos)), mock.execucoesComStatus())
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  if (!d) {
    d = { id: novoId('d'), obra_id: obraAtual, data, status: STATUS_DIARIO.rascunho }
    mock.diarios.push(d)
  }
  Object.assign(d, { clima_manha, clima_tarde, ocorrencias, equipe, atividades, qtd_pessoas: pessoasDoDia(equipe, d) })
  for (let i = mock.execucoes.length - 1; i >= 0; i--) {
    if (mock.execucoes[i].diario_id === d.id) mock.execucoes.splice(i, 1)
  }
  r.lancamentos.forEach((l) => mock.execucoes.push({ ...l, diario_id: d.id }))
  return resposta(d)
}

// ---------- Cronograma: cadastro de serviços (só sócios) ----------
function gravarValor(lista, campo, servicoId, valor) {
  const i = lista.findIndex((v) => v.servico_id === servicoId)
  if (valor === null) { if (i >= 0) lista.splice(i, 1); return }
  if (i >= 0) lista[i][campo] = valor
  else lista.push({ obra_id: obraAtual, servico_id: servicoId, [campo]: valor })
}

export function salvarServico(dados) {
  if (!ehSocio()) return recusa('Só sócio cadastra serviços.')
  if (!obraAtual) return recusa('Escolha uma obra antes de cadastrar serviços.')
  const daObraAtual = daObra(mock.servicos)
  if (dados.id && !daObraAtual.some((x) => x.id === dados.id)) return recusa('Este serviço não é desta obra.')
  const r = conferirServico(dados, servicosDaCadeia(daObraAtual))
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  const existente = daObraAtual.find((x) => x.id === dados.id)
  if (existente && existente.forma !== r.forma && mock.execucoes.some((e) => e.servico_id === existente.id)) {
    return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: { unidade: 'Este serviço já tem lançamentos: não dá para trocar entre verba (vb) e quantidade.' } })
  }
  const frente = dados.frente.trim()
  const campos = {
    nome: dados.nome.trim(), frente, unidade: dados.unidade, prevista: r.prevista, forma: r.forma, duracao: r.duracao,
    deps: dados.deps ?? [], responsavel_id: dados.responsavel_id || null, obs: (dados.obs ?? '').trim() || undefined,
  }
  let s = daObraAtual.find((x) => x.id === dados.id)
  if (s) {
    // O número do item vem da planilha e é o que a medição guarda: trocar de frente não renumera.
    Object.assign(s, campos)
  } else {
    s = { ...campos, id: novoId('s'), obra_id: obraAtual, tipo: 'Normal', numero_item: proximoNumeroItem(daObraAtual, frente) }
    mock.servicos.push(s)
  }
  // Campo vazio tira o valor; campo que nem veio deixa como está.
  if ('valor' in dados) gravarValor(mock.servicosValores, 'valor_cliente', s.id, lerNumero(dados.valor))
  if ('custo_mo' in dados) gravarValor(mock.servicosCustos, 'custo_mo', s.id, lerNumero(dados.custo_mo))
  if (lerNumero(dados.valor) !== null && !daObra(mock.orcamentos)[0]) {
    mock.orcamentos.push({ obra_id: obraAtual, titulo: 'Orçamento da obra', importado_em: null })
  }
  return resposta(s)
}

// Valor e custo de cada serviço, mesmo de quem só tem um dos dois. Só sócio.
export function listarValoresDosServicos() {
  if (!ehSocio()) return resposta([])
  return resposta(daObra(mock.servicos).map((s) => ({
    servico_id: s.id,
    valor: mock.servicosValores.find((v) => v.servico_id === s.id)?.valor_cliente,
    custo_mo: mock.servicosCustos.find((v) => v.servico_id === s.id)?.custo_mo,
  })))
}

export function excluirServico(id) {
  if (!ehSocio()) return recusa('Só sócio exclui serviços.')
  const s = daObra(mock.servicos).find((x) => x.id === id)
  if (!s) return recusa('Serviço não encontrado nesta obra.')
  if (daObra(mock.medicoes).some((m) => m.itens.some((i) => i.servico_id === s.id))) return recusa('Este serviço já entrou numa medição e não pode ser excluído.')
  const impedimento = impedimentoParaExcluir(s, daObra(mock.servicos), mock.execucoesComStatus())
  if (impedimento) return recusa(impedimento)
  mock.servicos.splice(mock.servicos.indexOf(s), 1)
  gravarValor(mock.servicosValores, 'valor_cliente', id, null)
  gravarValor(mock.servicosCustos, 'custo_mo', id, null)
  return resposta(true)
}

// ---------- Contratados (a equipe circula entre obras: sem obra_id) ----------
// O cliente não recebe a lista: vê só os nomes dentro do diário aprovado.
export function listarContratados() {
  return resposta(ehCliente() ? [] : mock.contratados.filter((c) => c.ativo !== false))
}

export function salvarContratado(dados) {
  if (!ehSocio()) return recusa('Só sócio cadastra contratados.')
  if (!dados.nome || dados.nome.trim().length < 2) return recusa('Digite o nome.')
  const existente = mock.contratados.find((c) => c.id === dados.id)
  if (existente) { Object.assign(existente, dados); return resposta(existente) }
  const novo = { ...dados, nome: dados.nome.trim(), id: novoId('c') }
  mock.contratados.push(novo)
  return resposta(novo)
}

export function definirPrestadorDoServico(servicoId, contratadoId) {
  if (!ehSocio()) return recusa('Só sócio escolhe o prestador.')
  if (!contratadoId) return recusa('Todo serviço precisa de um prestador.')
  const s = daObra(mock.servicos).find((x) => x.id === servicoId)
  if (!s) return recusa('Serviço não encontrado nesta obra.')
  s.responsavel_id = contratadoId
  return resposta(s)
}

// ---------- Tarefas (só sócios) ----------
export function listarTarefas() {
  return resposta(ehSocio() ? daObra(mock.tarefas) : [])
}

// Comparativo explícito: a pessoa pediu para ver todas as obras, e cada tarefa diz de qual é.
export function listarTarefasDeTodasAsObras() {
  if (!ehSocio()) return resposta([])
  return resposta(mock.tarefas.map((t) => ({ ...t, obra_codigo: mock.obras.find((o) => o.id === t.obra_id)?.codigo ?? '' })))
}

export function criarTarefa(dados) {
  if (!ehSocio()) return recusa('Só sócio cria tarefa.')
  const r = conferirTarefa(dados)
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  const nova = { status: 'Pendente', prioridade: 'Média', ...dados, titulo: dados.titulo.trim(), id: novoId('t') }
  mock.tarefas.push(nova)
  return resposta(nova)
}

export function mudarStatusTarefa(id, status) {
  if (!ehSocio()) return recusa('Só sócio altera tarefa.')
  const t = mock.tarefas.find((x) => x.id === id)
  if (!t) return recusa('Tarefa não encontrada.')
  t.status = status
  return resposta(t)
}

export function excluirTarefa(id) {
  if (!ehSocio()) return recusa('Só sócio apaga tarefa.')
  const i = mock.tarefas.findIndex((x) => x.id === id)
  if (i < 0) return recusa('Tarefa não encontrada.')
  mock.tarefas.splice(i, 1)
  return resposta(true)
}

// ---------- Planejamento: subatividades (só sócios; por enquanto só nos dados de exemplo) ----------
export function listarSubatividades() {
  return resposta(ehSocio() ? daObra(mock.subatividades).map((x) => ({ ...x })) : [])
}

// Cria ou edita. Mudar o serviço move a subatividade de lugar na EAP (vai para o fim do novo serviço).
export function salvarSubatividade(dados) {
  if (!ehSocio()) return recusa('Só sócio mexe no planejamento.')
  if (!obraAtual) return recusa('Escolha uma obra antes de planejar.')
  const existente = daObra(mock.subatividades).find((x) => x.id === dados.id)
  if (dados.id && !existente) return recusa('Esta subatividade não é desta obra.')
  const r = conferirSubatividade(dados, daObra(mock.servicos).map((s) => s.id))
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  const proximaOrdem = Math.max(0, ...daObra(mock.subatividades).filter((x) => x.servico_id === dados.servico_id).map((x) => x.ordem)) + 1
  const campos = { titulo: dados.titulo.trim(), servico_id: dados.servico_id, inicio: dados.inicio, fim: dados.fim }
  if (existente) {
    if (existente.servico_id !== dados.servico_id) campos.ordem = proximaOrdem
    Object.assign(existente, campos)
    return resposta({ ...existente })
  }
  const nova = { ...campos, id: novoId('sa'), obra_id: obraAtual, ordem: proximaOrdem, concluida: false, arquivada: false }
  mock.subatividades.push(nova)
  return resposta({ ...nova })
}

// Arquivar não apaga: tira da EAP e da contagem, e volta quando desarquivada.
export function arquivarSubatividade(id, arquivada) {
  if (!ehSocio()) return recusa('Só sócio mexe no planejamento.')
  const x = daObra(mock.subatividades).find((s) => s.id === id)
  if (!x) return recusa('Subatividade não encontrada nesta obra.')
  x.arquivada = !!arquivada
  return resposta({ ...x })
}

// ---------- Planejamento: restrições do médio prazo (só sócios; por enquanto só nos dados de exemplo) ----------
export function listarRestricoes() {
  return resposta(ehSocio() ? daObra(mock.restricoes).map((r) => ({ ...r })) : [])
}

// Cria ou edita. A restrição nova entra na semana do prazo dela.
export function salvarRestricao(dados) {
  if (!ehSocio()) return recusa('Só sócio mexe no planejamento.')
  if (!obraAtual) return recusa('Escolha uma obra antes de planejar.')
  const existente = daObra(mock.restricoes).find((r) => r.id === dados.id)
  if (dados.id && !existente) return recusa('Esta restrição não é desta obra.')
  const r = conferirRestricao(dados, daObra(mock.servicos).map((s) => s.id))
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  const campos = { descricao: dados.descricao.trim(), tipo: dados.tipo, servico_id: dados.servico_id, prazo: dados.prazo, responsavel: dados.responsavel.trim() }
  if (existente) { Object.assign(existente, campos); return resposta({ ...existente }) }
  const nova = { ...campos, id: novoId('r'), obra_id: obraAtual, semana: somarSemanas(dados.prazo, 0), resolvida: false }
  mock.restricoes.push(nova)
  return resposta({ ...nova })
}

export function resolverRestricao(id, resolvida) {
  if (!ehSocio()) return recusa('Só sócio mexe no planejamento.')
  const r = daObra(mock.restricoes).find((x) => x.id === id)
  if (!r) return recusa('Restrição não encontrada nesta obra.')
  r.resolvida = !!resolvida
  return resposta({ ...r })
}

// Muda a restrição de coluna no quadro: delta = -1 (semana anterior) ou +1 (próxima).
export function moverRestricao(id, delta) {
  if (!ehSocio()) return recusa('Só sócio mexe no planejamento.')
  const r = daObra(mock.restricoes).find((x) => x.id === id)
  if (!r) return recusa('Restrição não encontrada nesta obra.')
  r.semana = somarSemanas(r.semana, delta)
  return resposta({ ...r })
}

// ---------- Planejamento: kanban da semana (só sócios; por enquanto só nos dados de exemplo) ----------
export function listarCompromissos() {
  return resposta(ehSocio() ? daObra(mock.compromissos).map((c) => ({ ...c })) : [])
}

// Coloca um serviço numa coluna do kanban da semana. "Não realizado" exige a causa.
export function moverAtividade({ servico_id, semana, status, causa = null }) {
  if (!ehSocio()) return recusa('Só sócio mexe no planejamento.')
  if (!obraAtual) return recusa('Escolha uma obra antes de planejar.')
  if (!daObra(mock.servicos).some((s) => s.id === servico_id)) return recusa('Este serviço não é desta obra.')
  if (!STATUS_KANBAN[status]) return recusa('Escolha a coluna.')
  const problema = status === 'nao_realizado' ? conferirNaoRealizado(causa) : null
  if (problema) return recusa(problema)
  const campos = { status, causa: status === 'nao_realizado' ? causa : null }
  const segunda = somarSemanas(semana, 0)
  const existente = daObra(mock.compromissos).find((c) => c.servico_id === servico_id && c.semana === segunda)
  if (existente) { Object.assign(existente, campos); return resposta({ ...existente }) }
  const novo = { id: novoId('cp'), obra_id: obraAtual, servico_id, semana: segunda, ...campos }
  mock.compromissos.push(novo)
  return resposta({ ...novo })
}

// Item do checklist: feito, não feito (com causa) ou de volta a pendente.
export function marcarSubatividade(id, { concluida = false, nao_realizada = false, causa = null }) {
  if (!ehSocio()) return recusa('Só sócio mexe no planejamento.')
  const x = daObra(mock.subatividades).find((s) => s.id === id)
  if (!x) return recusa('Subatividade não encontrada nesta obra.')
  if (concluida && nao_realizada) return recusa('Ou foi feita, ou não foi.')
  const problema = nao_realizada ? conferirNaoRealizado(causa) : null
  if (problema) return recusa(problema)
  Object.assign(x, { concluida: !!concluida, nao_realizada: !!nao_realizada, causa: nao_realizada ? causa : null })
  return resposta({ ...x })
}

// ---------- Fotos ----------
export function listarFotos() {
  const visiveis = diariosVisiveis()
  const lista = mock.fotos
    .filter((f) => visiveis.some((d) => d.id === f.diario_id))
    .map((f) => ({
      ...f,
      data: visiveis.find((d) => d.id === f.diario_id).data,
      servico: mock.servicos.find((s) => s.id === f.servico_id)?.nome ?? '',
    }))
  return resposta(lista.sort((a, b) => b.data.localeCompare(a.data)))
}

// Documentos da obra: nos dados de exemplo o arquivo fica só na memória do navegador.
export function enviarDocumento(obraId, arquivo) {
  if (!ehSocio()) return recusa('Só sócio coloca documento.')
  const obra = mock.obras.find((o) => o.id === obraId)
  if (!obra || !arquivo) return recusa('Escolha um arquivo.')
  const doc = { id: novoId('doc'), nome: arquivo.name, caminho: URL.createObjectURL(arquivo), tamanho: arquivo.size }
  obra.documentos = [...(obra.documentos ?? []), doc]
  return resposta(obra.documentos)
}
export function abrirDocumento(doc) {
  return doc?.caminho ? resposta(doc.caminho) : recusa('Este documento não tem arquivo guardado.')
}
export function excluirDocumento(obraId, doc) {
  if (!ehSocio()) return recusa('Só sócio apaga documento.')
  const obra = mock.obras.find((o) => o.id === obraId)
  if (obra) obra.documentos = (obra.documentos ?? []).filter((d) => d.id !== doc.id)
  return resposta(true)
}

// Nos dados de exemplo a foto fica só na memória do navegador (some ao recarregar).
export async function enviarFoto(diarioId, arquivo, legenda = '') {
  if (!ehSocio() && perfilAtual !== 'auxiliar') return recusa('Cliente só vê as fotos.')
  if (!diarioId) return recusa('Salve o diário antes de pôr fotos.')
  const problema = problemaDaFoto(arquivo)
  if (problema) return recusa(problema)
  const nova = { id: novoId('p'), diario_id: diarioId, servico_id: null, legenda: legenda.trim(), src: URL.createObjectURL(arquivo) }
  mock.fotos.push(nova)
  return resposta(nova)
}

export function excluirFoto(id) {
  if (!ehSocio() && perfilAtual !== 'auxiliar') return recusa('Cliente só vê as fotos.')
  const i = mock.fotos.findIndex((f) => f.id === id)
  if (i < 0) return recusa('Esta foto não pode mais ser apagada.')
  mock.fotos.splice(i, 1)
  return resposta(true)
}

// ---------- Dinheiro ----------
// Estudo de viabilidade importado (lib/importarEstudo.js) vira o orçamento da obra atual:
// cada serviço da planilha vira um serviço do Cronograma (medido em %, 5 dias úteis, um depois do outro,
// até a sócia ajustar), com o TOTAL ENG. (valor ao cliente) e o TOTAL MO (custo) separados, como no banco.
export function importarOrcamento(estudo) {
  if (!ehSocio()) return recusa('Só sócio importa o orçamento.')
  if (!obraAtual) return recusa('Escolha uma obra antes de importar.')
  if (!estudo?.ok) return recusa('A planilha tem problemas que impedem a importação. Corrija e tente de novo.')
  const antigos = new Set(daObra(mock.servicos).map((x) => x.id))
  if (mock.execucoes.some((e) => antigos.has(e.servico_id))) {
    return recusa('Esta obra já tem serviços lançados nos diários: importar de novo apagaria esse histórico. Por enquanto, a importação é só para obra nova.')
  }
  const fora = (lista) => lista.filter((x) => x.obra_id !== obraAtual)
  mock.servicos.splice(0, Infinity, ...fora(mock.servicos))
  mock.servicosValores.splice(0, Infinity, ...fora(mock.servicosValores))
  mock.servicosCustos.splice(0, Infinity, ...fora(mock.servicosCustos))
  mock.orcamentos.splice(0, Infinity, ...fora(mock.orcamentos))
  mock.quantitativos.splice(0, Infinity, ...fora(mock.quantitativos))

  const prefixo = `imp-${Date.now().toString(36)}`
  let anterior = null
  let n = 0
  for (const etapa of estudo.etapas) {
    for (const i of etapa.itens) {
      const id = `${prefixo}-${++n}`
      const normal = i.tipo === 'Normal'
      mock.servicos.push({
        id, obra_id: obraAtual, numero_item: i.numero_item, frente: etapa.nome, nome: i.nome, unidade: i.unidade,
        tipo: i.tipo, ...(normal
          ? { forma: 'Percentual', prevista: 100, duracao: 5, deps: anterior ? [anterior] : [], responsavel_id: null }
          : { percentual: i.percentual }),
        obs: i.obs ?? undefined,
      })
      if (normal) anterior = id
      mock.servicosValores.push({ obra_id: obraAtual, servico_id: id, valor_cliente: i.total_eng })
      mock.servicosCustos.push({ obra_id: obraAtual, servico_id: id, custo_mo: i.total_mo })
    }
  }
  mock.orcamentos.push({ obra_id: obraAtual, titulo: estudo.titulo, importado_em: mock.HOJE, qtd_etapas: estudo.etapas.length, qtd_itens: n })
  estudo.quantitativo.forEach((q, k) => mock.quantitativos.push({ id: `${prefixo}-q${k + 1}`, obra_id: obraAtual, ...q }))
  return resposta({ qtd_itens: n, qtd_quantitativo: estudo.quantitativo.length })
}

export function buscarOrcamento() {
  if (ehEquipeSem('medicoes', 'custos')) return resposta(null)
  const cab = daObra(mock.orcamentos)[0]
  if (!cab || (ehCliente() && !cab.importado_em)) return resposta(null)
  const itens = mock.itensDoOrcamento(obraAtual).map((i) => (ehSocio() ? i : { ...i, custo_mo: undefined }))
  return resposta({ ...cab, itens })
}

const medicaoDaObra = (id) => daObra(mock.medicoes).find((m) => m.id === id)
const somaItens = (itens) => Math.round(itens.reduce((t, i) => t + i.valor, 0) * 100) / 100

export function salvarMedicao({ id, data, observacao, lancamentos }) {
  if (!temModulo('medicoes')) return recusa('Você não tem o módulo Medições.')
  let m = id ? medicaoDaObra(id) : null
  if (id && (!m || m.status !== 'Rascunho')) return recusa('Medição fechada não muda. Para corrigir, crie a próxima medição.')
  if (!m) {
    const numero = Math.max(0, ...daObra(mock.medicoes).map((x) => x.numero)) + 1
    m = { id: novoId('m'), obra_id: obraAtual, numero, status: 'Rascunho', vencimento: null, data_pagamento: null }
    mock.medicoes.push(m)
  }
  Object.assign(m, { data, observacao: observacao || null, itens: lancamentos.map((l) => ({ ...l })) })
  m.valor_total = somaItens(m.itens)
  return resposta({ id: m.id })
}

function mudarMedicaoMock(id, antes, campos) {
  const m = medicaoDaObra(id)
  if (!m || m.status !== antes) return recusa('A medição mudou enquanto você olhava. Recarregue a tela.')
  Object.assign(m, campos)
  return resposta({ id })
}
export const fecharMedicao = (id, vencimento) => (!temModulo('medicoes') ? recusa('Você não tem o módulo Medições.') : !vencimento ? recusa('Escolha a data de vencimento.') : mudarMedicaoMock(id, 'Rascunho', { status: 'Fechada', vencimento }))
export const marcarMedicaoPaga = (id, d) => (!temModulo('medicoes') ? recusa('Você não tem o módulo Medições.') : !d ? recusa('Escolha a data em que o cliente pagou.') : mudarMedicaoMock(id, 'Fechada', { status: 'Paga', data_pagamento: d }))
export const desfazerPagamento = (id) => (!temModulo('medicoes') ? recusa('Você não tem o módulo Medições.') : mudarMedicaoMock(id, 'Paga', { status: 'Fechada', data_pagamento: null }))
export const mudarVencimento = (id, v) => (!temModulo('medicoes') ? recusa('Você não tem o módulo Medições.') : mudarMedicaoMock(id, 'Fechada', { vencimento: v }))
export function excluirMedicao(id) {
  if (!ehSocio()) return recusa('Só sócio exclui medição.')
  const m = medicaoDaObra(id)
  if (!m) return recusa('Medição não encontrada.')
  const ultima = Math.max(...mock.medicoes.filter((x) => x.obra_id === m.obra_id).map((x) => x.numero))
  if (m.status !== 'Rascunho' && m.numero !== ultima) return recusa('Só a última medição da obra pode ser excluída.')
  mock.medicoes.splice(mock.medicoes.indexOf(m), 1)
  return resposta({ id })
}
export function buscarBaseReceber() {
  if (!ehSocio()) return resposta([])
  return resposta(mock.obras.map((obra) => ({
    obra, itens: mock.itensDoOrcamento(obra.id), medicoes: mock.medicoes.filter((m) => m.obra_id === obra.id),
  })))
}

export function listarMedicoes() {
  if (ehEquipeSem('medicoes', 'custos')) return resposta([])
  const lista = daObra(mock.medicoes).filter((m) => !ehCliente() || m.status !== 'Rascunho')
  return resposta([...lista].sort((a, b) => b.numero - a.numero))
}

export function listarCotacoes() {
  if (ehEquipeSem('compras')) return resposta([])
  return resposta(daObra(mock.cotacoes).filter((q) => !ehCliente() || q.status !== 'Em cotação'))
}

export function criarCotacao({ titulo, itens = [] }) {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  if (!obraAtual) return recusa('Escolha uma obra antes.')
  const r = conferirCotacao({ titulo, itens })
  if (r.erro) return recusa(r.erro)
  const nova = {
    id: novoId('q'), obra_id: obraAtual, titulo: titulo.trim(), status: 'Em cotação', escolhida: null,
    itens: r.itens.map((i) => ({ ...i, id: novoId('qi') })), propostas: [], comentarios: [],
  }
  mock.cotacoes.unshift(nova)
  return resposta(nova)
}

const cotacaoDaObra = (id) => daObra(mock.cotacoes).find((x) => x.id === id)

export function salvarItensCotacao(cotacao, itens) {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  const q = cotacaoDaObra(cotacao.id)
  if (!q || q.status !== 'Em cotação') return recusa('Os itens só mudam antes de enviar ao cliente.')
  const r = conferirItens(itens)
  if (r.erro) return recusa(r.erro)
  q.itens = r.itens.map((i) => ({ ...i, id: i.id ?? novoId('qi') }))
  for (const p of q.propostas) p.precos = Object.fromEntries(Object.entries(p.precos).filter(([k]) => q.itens.some((i) => i.id === k)))
  return resposta(true)
}

export function salvarFornecedor(cotacao, dados, arquivo = null) {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  const q = cotacaoDaObra(cotacao.id)
  if (!q) return recusa('Cotação não encontrada nesta obra.')
  if (q.status === 'Comprado') return recusa('Esta cotação já foi comprada.')
  const r = conferirFornecedor(dados, q.itens)
  if (r.erro) return recusa(r.erro)
  if (arquivo) { const problema = problemaDoPdf(arquivo); if (problema) return recusa(problema) }
  const existente = q.propostas.find((p) => p.id === dados.id)
  const campos = {
    fornecedor: r.fornecedor, valor: r.valor, prazo: r.prazo, condicoes: r.condicoes, frete: r.frete, desconto: r.desconto, desconto_tipo: r.desconto_tipo, observacao: r.observacao,
    precos: Object.fromEntries(r.precos.map((p) => [p.item_id, p.valor_unitario])),
    arquivo: arquivo ? URL.createObjectURL(arquivo) : existente?.arquivo ?? null,
  }
  if (existente) Object.assign(existente, campos)
  else q.propostas.push({ id: novoId('qp'), ...campos })
  return resposta(true)
}

export function excluirFornecedor(cotacao, proposta) {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  const q = cotacaoDaObra(cotacao.id)
  if (!q || q.status !== 'Em cotação') return recusa('Fornecedor só sai antes de enviar ao cliente.')
  q.propostas = q.propostas.filter((p) => p.id !== proposta.id)
  return resposta(true)
}

export function abrirPropostaPdf(caminho) {
  return caminho ? resposta(caminho) : recusa('Esta loja não tem PDF anexado.')
}

export function escolherFornecedor(cotacaoId, propostaId, comentario = '', autor = 'Sem nome') {
  if (!ehSocio() && !ehCliente()) return recusa('Sem permissão para escolher o fornecedor.')
  const q = cotacaoDaObra(cotacaoId)
  if (!q) return recusa('Cotação não encontrada.')
  if (q.status !== 'Aguardando cliente' && q.status !== 'Escolhido') return recusa('Esta cotação não está aberta para escolha.')
  const p = q.propostas.find((x) => x.id === propostaId)
  if (!p) return recusa('Fornecedor não encontrado nesta cotação.')
  q.status = 'Escolhido'
  q.escolhida = p.fornecedor
  q.comentarios.push([autor, mock.HOJE.slice(8, 10) + '/' + mock.HOJE.slice(5, 7), `Escolhi: ${p.fornecedor}${comentario?.trim() ? `. ${comentario.trim()}` : ''}`])
  return resposta(true)
}

export function mudarStatusCotacao(id, status, escolhida = null) {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  const q = daObra(mock.cotacoes).find((x) => x.id === id)
  if (!q) return recusa('Cotação não encontrada nesta obra.')
  if (status === 'Escolhido' && !escolhida) return recusa('Escolha o fornecedor.')
  q.status = status
  if (status === 'Escolhido') q.escolhida = escolhida
  if (status === 'Em cotação' || status === 'Aguardando cliente') q.escolhida = null
  return resposta(true)
}

export function excluirCotacao(id) {
  if (!temModulo('compras')) return recusa('Você não tem o módulo Compras.')
  const q = daObra(mock.cotacoes).find((x) => x.id === id)
  if (!q || q.status !== 'Em cotação') return recusa('Só se apaga cotação que ainda não foi enviada ao cliente.')
  mock.cotacoes.splice(mock.cotacoes.indexOf(q), 1)
  return resposta(true)
}

// O comentário é o registro da aprovação do cliente: ninguém edita nem apaga depois.
export function comentarCotacao(id, autor, texto) {
  if (perfilAtual !== 'socio' && perfilAtual !== 'cliente') return recusa('Sem permissão para comentar.')
  const q = daObra(mock.cotacoes).find((x) => x.id === id)
  if (!q) return recusa('Cotação não encontrada nesta obra.')
  if (ehCliente() && q.status !== 'Aguardando cliente' && q.status !== 'Escolhido') return recusa('Esta cotação não está aberta para comentário.')
  if (!texto || !texto.trim()) return recusa('Escreva o comentário.')
  q.comentarios.push([autor, mock.HOJE.slice(8, 10) + '/' + mock.HOJE.slice(5, 7), texto.trim()])
  return resposta(q)
}

const comNome = (k) => ({ ...k, contratado: mock.contratados.find((c) => c.id === k.contratado_id)?.nome ?? '' })
export function listarCustos() {
  return resposta(temModulo('custos') ? [...daObra(mock.custos)].sort((a, b) => b.data.localeCompare(a.data)).map(comNome) : [])
}

export function salvarCusto(dados) {
  if (!temModulo('custos')) return recusa('Você não tem o módulo Custos da obra.')
  if (!obraAtual) return recusa('Escolha uma obra antes de lançar custo.')
  if (dados.id && !daObra(mock.custos).some((k) => k.id === dados.id)) return recusa('Este custo não é desta obra.')
  const r = conferirCusto(dados)
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  const campos = { data: dados.data, descricao: dados.descricao.trim(), categoria: dados.categoria, valor: r.valor, pago: !!dados.pago, contratado_id: dados.contratado_id || null }
  const existente = daObra(mock.custos).find((k) => k.id === dados.id)
  if (existente) { Object.assign(existente, campos); return resposta(existente) }
  const novo = { ...campos, id: novoId('k'), obra_id: obraAtual }
  mock.custos.push(novo)
  return resposta(novo)
}

export function excluirCusto(id) {
  if (!temModulo('custos')) return recusa('Você não tem o módulo Custos da obra.')
  const k = daObra(mock.custos).find((x) => x.id === id)
  if (!k) return recusa('Custo não encontrado nesta obra.')
  mock.custos.splice(mock.custos.indexOf(k), 1)
  return resposta(true)
}

// ---------- Consultas que juntam obras: só sócio ----------
// Uma entrada por obra, de uma vez: no banco viram funções agregadas, nunca um laço obra a obra.
export function buscarBaseFaturamento() {
  if (!ehSocio()) return resposta([])
  const execucoes = mock.execucoesComStatus()
  return resposta(mock.obras.map((obra) => ({
    obra,
    itens: mock.itensDoOrcamento(obra.id),
    servicos: servicosDaCadeia(mock.servicos.filter((s) => s.obra_id === obra.id)),
    execucoes: execucoes.filter((e) => e.obra_id === obra.id),
    medicoes: mock.medicoes.filter((m) => m.obra_id === obra.id),
    custos: mock.custos.filter((k) => k.obra_id === obra.id),
  })))
}

export function buscarBaseGestao() {
  if (!ehSocio()) return resposta([])
  const execucoes = mock.execucoesComStatus()
  return resposta(mock.obras.map((obra) => ({
    obra,
    servicos: servicosDaCadeia(mock.servicos.filter((s) => s.obra_id === obra.id)),
    execucoes: execucoes.filter((e) => e.obra_id === obra.id),
    diarios: mock.diarios.filter((d) => d.obra_id === obra.id),
    tarefas: mock.tarefas.filter((t) => t.obra_id === obra.id),
    cotacoes: mock.cotacoes.filter((q) => q.obra_id === obra.id),
  })))
}

// ---------- Usuários (só sócios) ----------
export function excluirUsuario(id) {
  if (!ehSocio()) return recusa('Só sócio exclui acesso.')
  const i = mock.usuarios.findIndex((x) => x.id === id)
  if (i < 0) return recusa('Usuário não encontrado.')
  mock.usuarios.splice(i, 1)
  for (let j = mock.membros.length - 1; j >= 0; j--) if (mock.membros[j].usuario_id === id) mock.membros.splice(j, 1)
  return resposta({ id })
}

export function excluirObra(id) {
  if (!ehSocio()) return recusa('Só sócio exclui obra.')
  if (mock.diarios.some((d) => d.obra_id === id)) return recusa('Esta obra já tem diário lançado: não pode ser excluída. Mude a situação para Concluída.')
  const i = mock.obras.findIndex((o) => o.id === id)
  if (i < 0) return recusa('Obra não encontrada.')
  mock.obras.splice(i, 1)
  return resposta({ id })
}

export function excluirDiario(id) {
  if (!ehSocio()) return recusa('Só sócio exclui diário.')
  const i = mock.diarios.findIndex((d) => d.id === id)
  if (i < 0 || mock.diarios[i].status === STATUS_DIARIO.aprovado) return recusa('Diário aprovado não se exclui.')
  mock.diarios.splice(i, 1)
  return resposta({ id })
}

export function trocarSenhaDeUsuario(id, senha) {
  if (!ehSocio()) return recusa('Só sócio troca a senha de outra pessoa.')
  const u = mock.usuarios.find((x) => x.id === id)
  if (!u) return recusa('Usuário não encontrado.')
  u.senha_teste = senha
  return resposta({ id })
}

export function listarUsuarios() {
  if (!ehSocio()) return resposta([])
  return resposta(mock.usuarios.map((u) => ({
    ...semSenha(u),
    obras: mock.membros.filter((m) => m.usuario_id === u.id).map((m) => m.obra_id),
  })))
}

export function salvarUsuario({ obras = [], ...dados }) {
  if (!ehSocio()) return recusa('Só sócio cadastra usuários.')
  const r = conferirUsuario({ ...dados, obras }, mock.usuarios)
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  let u = mock.usuarios.find((x) => x.id === dados.id)
  const { cpf, senha, ...resto } = dados
  if (u) Object.assign(u, resto)
  else {
    // Acesso novo: entra com o CPF e a senha provisória que o sócio criou.
    u = { telas_bloqueadas: [], situacao: 'ativo', ...resto, email: emailDoCpf(cpf), senha_teste: senha, id: novoId('u') }
    mock.usuarios.push(u)
  }
  u.perfil = u.role
  u.modulos = u.role === 'auxiliar' ? (dados.modulos ?? []) : []
  for (let i = mock.membros.length - 1; i >= 0; i--) {
    if (mock.membros[i].usuario_id === u.id) mock.membros.splice(i, 1)
  }
  if (u.role !== 'socio') obras.forEach((obra_id) => mock.membros.push({ obra_id, usuario_id: u.id, papel: u.role }))
  return resposta(semSenha(u))
}

// ---------- Aditivos (16/12/2026): como no banco, aprovado vira item do orçamento ----------
export function listarAditivos() {
  if (!obraAtual || !(ehSocio() || ehCliente())) return resposta([])
  return resposta(daObra(mock.aditivos).filter((a) => ehSocio() || a.situacao === 'Aprovado').sort((a, b) => a.numero - b.numero))
}
export function listarAditivosDeTodas() {
  return resposta(ehSocio() ? [...mock.aditivos] : [])
}
export function salvarAditivo(dados) {
  if (!ehSocio()) return recusa('Só sócio lança aditivo.')
  const r = conferirAditivo(dados)
  if (!r.ok) return Promise.resolve({ data: null, erro: 'Confira os campos.', erros: r.erros })
  const linha = { descricao: r.descricao, valor: r.valor, data: dados.data, observacao: String(dados.observacao ?? '').trim() || null }
  if (dados.id) {
    const a = mock.aditivos.find((x) => x.id === dados.id)
    if (!a || a.situacao === 'Aprovado') return recusa('Aditivo aprovado não muda. Volte para pendente antes de editar.')
    Object.assign(a, linha)
    return resposta({ ...a })
  }
  const novo = { id: novoId('ad'), obra_id: obraAtual, numero: proximoNumero(daObra(mock.aditivos)), situacao: 'Pendente', aprovado_em: null, servico_id: null, ...linha }
  mock.aditivos.push(novo)
  return resposta({ ...novo })
}
export function mudarSituacaoAditivo(aditivo, situacao) {
  if (!ehSocio()) return recusa('Só sócio muda aditivo.')
  const a = mock.aditivos.find((x) => x.id === aditivo.id)
  if (!a) return recusa('Aditivo não encontrado.')
  if (situacao === 'Aprovado') {
    if (a.situacao === 'Aprovado') return recusa('Este aditivo já está aprovado.')
    const id = novoId('s')
    mock.servicos.push({ id, obra_id: a.obra_id, numero_item: `AD-${a.numero}`, frente: 'Aditivos', nome: `Aditivo ${a.numero}: ${a.descricao}`,
      unidade: 'vb', prevista: 100, duracao: 1, deps: [], responsavel_id: null, tipo: 'Normal', forma: 'Percentual', aditivo: true })
    mock.servicosValores.push({ obra_id: a.obra_id, servico_id: id, valor_cliente: a.valor })
    Object.assign(a, { situacao: 'Aprovado', aprovado_em: mock.HOJE, servico_id: id })
    return resposta({ id: a.id })
  }
  if (a.situacao === 'Aprovado') {
    if (mock.medicoes.some((m) => m.itens.some((i) => i.servico_id === a.servico_id))) {
      return recusa('Este aditivo já entrou numa medição e não pode voltar para pendente.')
    }
    mock.servicos.splice(mock.servicos.findIndex((s) => s.id === a.servico_id), 1)
    mock.servicosValores.splice(mock.servicosValores.findIndex((v) => v.servico_id === a.servico_id), 1)
    Object.assign(a, { aprovado_em: null, servico_id: null })
  }
  a.situacao = situacao
  return resposta({ id: a.id })
}
export function excluirAditivo(aditivo) {
  if (!ehSocio()) return recusa('Só sócio apaga aditivo.')
  const i = mock.aditivos.findIndex((x) => x.id === aditivo.id)
  if (i < 0 || mock.aditivos[i].situacao === 'Aprovado') return recusa('Aditivo aprovado não pode ser apagado. Volte para pendente antes.')
  mock.aditivos.splice(i, 1)
  return resposta({ id: aditivo.id })
}

// Pix da medição (17/12/2026): chave de exemplo (não é a de verdade).
let pixMock = { tipo: 'email', chave: 'financeiro@exemplo.com', nome: 'MPA BUILDING', cidade: 'CAMPINAS' }
export function buscarPix() { return resposta({ ...pixMock }) }
export function salvarPix(pix) {
  if (!ehSocio()) return recusa('Só sócio muda a chave Pix.')
  const erro = faltaNoPix(pix)
  if (erro) return recusa(erro)
  pixMock = { tipo: pix.tipo, chave: pix.chave.trim(), nome: pix.nome.trim(), cidade: pix.cidade.trim() }
  return resposta({ ...pixMock })
}
