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
    categoria_id: categorias[2].id, centro_id: centros[0].id, contato_id: null, ativa: true, gerada_ate: null, parcelas: null, conta_id: conta.id, created_at: agora() }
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
  return { categorias, centros_custo: centros, contatos, contas_bancarias: [conta], recorrencias: [fixa], lancamentos, obras: [obra], empresa: [] }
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
