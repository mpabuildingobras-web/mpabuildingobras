// Banco de mentira, na memória, só para a pré-visualização e os testes do Financeiro (USAR_MOCK).
// Imita o pedaço do Supabase que src/fin/lib/dados.js usa. Os dados são de exemplo (nada real).
let id = 1
const novoId = () => `f0000000-0000-4000-8000-${String(id++).padStart(12, '0')}`
const agora = () => new Date().toISOString()

function exemplo() {
  const cat = (nome, tipo) => ({ id: novoId(), nome, tipo, ativa: true, created_at: agora() })
  const categorias = [
    cat('Empreiteiros / Subcontratados', 'despesa'), cat('Diárias de Ajudantes / Diaristas', 'despesa'), cat('Aluguel', 'despesa'),
    cat('Combustível', 'despesa'), cat('Medição de obra', 'receita'), cat('Gestão de obra', 'receita'),
  ]
  const obra = { id: 'a3020000-0000-4000-8000-000000000001', codigo: 'AP302', nome: 'Reforma Apto 302 — Ed. Aurora', situacao: 'Em andamento', demonstracao: false }
  const centros = [
    { id: novoId(), nome: 'Administrativo', tipo: 'administrativo', obra_id: null, ativo: true, created_at: agora() },
    { id: novoId(), nome: 'Ed. Aurora', tipo: 'obra', obra_id: obra.id, ativo: true, created_at: agora() },
    { id: novoId(), nome: 'Saveiro', tipo: 'veiculo', obra_id: null, ativo: true, created_at: agora() },
  ]
  const contatos = [
    { id: novoId(), nome: 'Prestador Exemplo', telefone: '(19) 90000-0001', observacao: null, documento: null, created_at: agora() },
    { id: novoId(), nome: 'Cliente Exemplo', telefone: null, observacao: null, documento: null, created_at: agora() },
  ]
  const conta = { id: novoId(), nome: 'Conta corrente', saldo_inicial: 20000, saldo_em: '2026-10-01', created_at: agora() }
  const fixa = { id: novoId(), tipo: 'despesa', descricao: 'Aluguel do depósito', valor: 1100, dia: 10, inicio: '2026-09-10', fim: null,
    categoria_id: categorias[2].id, centro_id: centros[0].id, contato_id: null, ativa: true, gerada_ate: null, parcelas: null, conta_id: conta.id, custo_fixo: true, created_at: agora() }
  const l = (tipo, descricao, valor, vencimento, pago_em, categoria, centro, contato = null) => ({
    id: novoId(), tipo, descricao, valor, vencimento, pago_em, categoria_id: categoria.id, centro_id: centro.id,
    contato_id: contato?.id ?? null, recorrencia_id: null, observacao: null, conta_id: tipo === 'despesa' ? conta.id : null,
    medicao_id: null, custo_obra_id: null, created_at: agora(),
  })
  const lancamentos = [
    l('receita', 'Medição 1 – Ed. Aurora', 8145.5, '2026-10-14', '2026-10-14', categorias[4], centros[1], contatos[1]),
    l('receita', 'Medição 2 – Ed. Aurora', 6028, '2026-11-05', null, categorias[4], centros[1], contatos[1]),
    l('despesa', 'Prestador Exemplo', 5800, '2026-10-24', '2026-10-24', categorias[0], centros[1], contatos[0]),
    l('despesa', 'Prestador Exemplo', 2400, '2026-11-07', null, categorias[0], centros[1], contatos[0]),
    l('despesa', 'Combustível', 350, '2026-10-30', null, categorias[3], centros[2]),
  ]
  const cliente = (nome, etapa, valor, origem, extra = {}) => ({
    id: novoId(), nome, telefone: '(19) 90000-0000', email: null, condominio: null, bairro: 'Cambuí', cidade: 'Campinas', tipo: 'reforma',
    valor_estimado: valor, origem, parceiro_id: null, etapa, motivo_perda: null, fechado_em: etapa === 'contrato' ? '2026-12-01' : null,
    proxima_acao: null, proxima_data: null, observacoes: null, responsavel: 'manu', created_at: agora(), cep: null, endereco: null,
    complemento: null, indicado_por: null, ...extra,
  })
  const com_clientes = [
    cliente('Cliente Exemplo A', 'proposta', 120000, 'bni', { proxima_acao: 'Enviar estudo de viabilidade', proxima_data: '2026-12-18' }),
    cliente('Cliente Exemplo B', 'proposta', 85000, 'arquiteta'),
    cliente('Cliente Exemplo C', 'contrato', 150000, 'instagram'),
  ]
  const com_historico = com_clientes.map((c) => ({ id: novoId(), cliente_id: c.id, de: null, para: c.etapa, data: '2026-11-20', motivo_perda: null, created_at: agora() }))
  const com_retornos = [{ id: novoId(), cliente_id: com_clientes[1].id, titulo: 'Ligar para saber da proposta', data: '2026-12-19', responsavel: 'henrique', feito: false, created_at: agora() }]
  const agenda = [
    { id: novoId(), titulo: 'Conferir entrega do porcelanato', obra_id: obra.id, responsavel: 'manu', data: '2026-12-18', hora: '09:00', prioridade: 'alta', situacao: 'a_fazer', observacao: null, created_at: agora() },
    { id: novoId(), titulo: 'Renovar seguro do Saveiro', obra_id: null, responsavel: 'henrique', data: '2026-12-22', hora: null, prioridade: 'media', situacao: 'a_fazer', observacao: null, created_at: agora() },
  ]
  // Metas e caixa: números de exemplo (os reais ficam só no banco).
  const divida = { id: novoId(), credor: 'Credor Exemplo', valor_total: 10000, pago_antes: 2500, contato_id: null, created_at: agora() }
  const meta = (descricao, prazo, ate, situacao, extra = {}) => ({ id: novoId(), descricao, prazo, ate, situacao, divida_id: null, ordem: 0, created_at: agora(), ...extra })
  const metas = [
    meta('Quitar a dívida de exemplo', 'Curto prazo', '3 meses', 'Não iniciada', { divida_id: divida.id }),
    meta('Fechar o financeiro todo mês com a margem de cada obra', 'Curto prazo', '3 meses', 'Em andamento'),
    meta('Contratar estagiário', 'Médio prazo', '6 meses', 'Não iniciada'),
    meta('Rodar 6 obras ao mesmo tempo', 'Longo prazo', '1 ano', 'Não iniciada'),
  ]
  const metas_parametros = [{ id: 1, diaria: 150, dias_semana: 5, semanas_mes: 4.33, diaristas: 2, duracao_meses: 3, empreitadas: 0, multiplicador: 1.5,
    materiais: 40000, honorario: 0.1, outros_custos: 3000, imposto: 0.155, lucro_desejado: 5000, reserva_meses: 3, capacidade: 3, saldo_inicial: 20000 }]
  obra.data_inicio = '2026-10-01'; obra.data_entrega = '2027-03-31'
  const metas_estimativas = [{ id: novoId(), descricao: 'Combustível (média)', valor_mensal: 1500, created_at: agora() }]
  return { metas, metas_dividas: [divida], metas_parametros, metas_estimativas, metas_meses: [{ mes: '2027-06-01', obras_ativas: 3 }],
    categorias, centros_custo: centros, contatos, contas_bancarias: [conta], recorrencias: [fixa], lancamentos, obras: [obra], empresa: [],
    com_clientes, com_historico, com_retornos, com_parceiros: [], agenda }
}

let tabelas = null
export function bancoDeTeste() {
  if (!tabelas) tabelas = exemplo()
  return { from: (t) => consulta(t) }
}

function consulta(nome) {
  const filtros = []
  let acao = 'ler'
  let carga = null
  let opcoes = {}
  let um = null
  const q = {
    select() { return q },
    order() { return q },
    range() { return q },
    eq(c, v) { filtros.push((r) => r[c] === v); return q },
    is(c, v) { filtros.push((r) => (r[c] ?? null) === v); return q },
    gte(c, v) { filtros.push((r) => r[c] >= v); return q },
    in(c, vs) { filtros.push((r) => vs.includes(r[c])); return q },
    or(expr) {
      const [, col, , valor] = /^(\w+)\.is\.null,(\w+)\.lt\.(.+)$/.exec(expr) ?? []
      if (col) filtros.push((r) => r[col] == null || r[col] < valor)
      return q
    },
    insert(c) { acao = 'inserir'; carga = c; return q },
    update(c) { acao = 'mudar'; carga = c; return q },
    upsert(c, o = {}) { acao = 'upsert'; carga = c; opcoes = o; return q },
    delete() { acao = 'apagar'; return q },
    single() { um = 'single'; return q },
    maybeSingle() { um = 'maybe'; return q },
    then(ok, erro) { return Promise.resolve(rodar()).then(ok, erro) },
  }
  const lista = () => (tabelas[nome] ??= [])
  const passa = (r) => filtros.every((f) => f(r))
  function rodar() {
    let linhas
    if (acao === 'ler') linhas = lista().filter(passa)
    else if (acao === 'inserir') {
      linhas = [].concat(carga).map((c) => ({ id: novoId(), created_at: agora(), ...c }))
      lista().push(...linhas)
    } else if (acao === 'mudar') {
      linhas = lista().filter(passa)
      linhas.forEach((r) => Object.assign(r, carga))
    } else if (acao === 'upsert') {
      const chaves = (opcoes.onConflict ?? 'id').split(',')
      linhas = []
      for (const c of [].concat(carga)) {
        const existe = lista().find((r) => chaves.every((k) => r[k] === c[k]))
        if (existe) { if (!opcoes.ignoreDuplicates) Object.assign(existe, c) } else {
          const nova = { id: novoId(), created_at: agora(), ...c }
          lista().push(nova); linhas.push(nova)
        }
      }
    } else {
      linhas = lista().filter(passa)
      tabelas[nome] = lista().filter((r) => !passa(r))
    }
    const copia = linhas.map((r) => ({ ...r }))
    if (um === 'single') return copia.length ? { data: copia[0], error: null } : { data: null, error: { code: 'PGRST116', message: 'não achou' } }
    if (um === 'maybe') return { data: copia[0] ?? null, error: null }
    return { data: copia, error: null }
  }
  return q
}
