// METAS E CAIXA (17/12/2026): as contas da planilha "Metas e fluxo financeiro" da Manuela,
// ligadas ao Financeiro. Só calcula; quem grava é dados.js.
//   Equilíbrio: quantas obras a MPA precisa para empatar e para ter caixa saudável.
//   Fluxo de caixa: mês a mês, previsto (pelo Equilíbrio) e real (contas pagas no Financeiro).
//   Dívidas: "já pago" = o que foi pago antes do app + contas pagas no Financeiro para o credor.
const mesDe = (iso) => String(iso ?? '').slice(0, 7)

export const PRAZOS = ['Curto prazo', 'Médio prazo', 'Longo prazo']
// Só duas situações (pedido da Manuela em 17/12/2026): Concluída, ou Em andamento (todo o resto).
// O banco ainda aceita 'Não iniciada' (metas antigas): na tela ela vira Em andamento.
export const SITUACOES_META = ['Em andamento', 'Concluída']
export const situacaoDaMeta = (s) => (s === 'Concluída' ? 'Concluída' : 'Em andamento')

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const div = (a, b) => (b ? a / b : 0)
const arred = (n) => Math.round(n * 100) / 100

// ---------- Equilíbrio (aba "Equilíbrio" da planilha, mesmas contas) ----------
export function equilibrio(p, custoFixoMensal) {
  const custoDiaristas = num(p.diaria) * num(p.dias_semana) * num(p.semanas_mes) * num(p.diaristas) * num(p.duracao_meses)
  const totalMO = custoDiaristas + num(p.empreitadas)
  const totalENG = totalMO * num(p.multiplicador)
  const honorarios = (totalENG + num(p.materiais)) * num(p.honorario)
  const receita = totalENG + honorarios
  const impostos = receita * num(p.imposto)
  const sobra = receita - totalMO - num(p.outros_custos) - impostos
  const sobraMes = div(sobra, num(p.duracao_meses))
  const empatar = div(custoFixoMensal, sobraMes)
  const saudavel = div(custoFixoMensal + num(p.lucro_desejado), sobraMes)
  const manter = Math.ceil(saudavel - 1e-9)
  return {
    custoDiaristas, totalMO, totalENG, honorarios, receita, impostos, sobra,
    sobraPct: div(sobra, receita), sobraMes, custoFixoMensal,
    reservaAlvo: custoFixoMensal * num(p.reserva_meses),
    empatar, saudavel, manter,
    obrasNovasAno: Math.ceil(div(manter * 12, num(p.duracao_meses)) - 1e-9),
    faturamentoAnual: div(manter * receita, num(p.duracao_meses)) * 12,
    mesesReserva: div(custoFixoMensal * num(p.reserva_meses), num(p.lucro_desejado)),
    faltamObras: Math.max(manter - num(p.capacidade), 0),
  }
}

// ---------- Custos fixos: as contas a pagar FIXAS do mês, fora das obras ----------
// Pedido da Manuela (17/12/2026): puxar das contas a pagar do mês, só as DESPESAS FIXAS (conta fixa
// marcada como custo fixo: recorrente e parcelada não entram). A conta do mês manda (se ela mudou o valor, vale o novo). Mês que ainda
// não tem a conta criada usa o valor da conta fixa. Custo de obra fica de fora (entra pela obra).
const ultimoDia = (mes) => { const [a, m] = mes.split('-').map(Number); return `${mes}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}` }
function fimDaFixa(r) {
  if (r.fim) return r.fim
  if (!r.parcelas) return null
  const [a, m] = r.inicio.split('-').map(Number)
  const d = new Date(a, m - 1 + Number(r.parcelas) - 1, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-31`
}
export function fixasDoMes(recorrencias, centros, mes, lancamentos = []) {
  const deObra = new Set(centros.filter((c) => c.tipo === 'obra').map((c) => c.id))
  const ini = `${mes}-01`
  const fim = ultimoDia(mes)
  const fixa = new Set(recorrencias.filter((r) => r.custo_fixo && !r.parcelas).map((r) => r.id))
  const contas = lancamentos.filter((l) => l.tipo === 'despesa' && fixa.has(l.recorrencia_id) && mesDe(l.vencimento) === mes && !deObra.has(l.centro_id))
    .map((l) => ({ id: l.id, descricao: l.descricao, valor: num(l.valor), categoria_id: l.categoria_id, recorrencia_id: l.recorrencia_id }))
  const jaTem = new Set(lancamentos.filter((l) => l.recorrencia_id && mesDe(l.vencimento) === mes).map((l) => l.recorrencia_id))
  const faltam = recorrencias.filter((r) => fixa.has(r.id) && r.tipo === 'despesa' && r.ativa !== false && !deObra.has(r.centro_id) && !jaTem.has(r.id)
    && r.inicio <= fim && (fimDaFixa(r) == null || fimDaFixa(r) >= ini))
    .map((r) => ({ id: r.id, descricao: r.descricao, valor: num(r.valor), categoria_id: r.categoria_id, recorrencia_id: r.id }))
  return [...contas, ...faltam]
}
export const custoFixoDoMes = (recorrencias, centros, mes, lancamentos = []) =>
  arred(fixasDoMes(recorrencias, centros, mes, lancamentos).reduce((s, r) => s + r.valor, 0))

export function fixosPorCategoria(recorrencias, centros, categorias, mes, lancamentos = []) {
  const nome = new Map(categorias.map((c) => [c.id, c.nome]))
  const grupos = new Map()
  for (const r of fixasDoMes(recorrencias, centros, mes, lancamentos)) {
    const k = nome.get(r.categoria_id) ?? 'Sem categoria'
    const g = grupos.get(k) ?? { categoria: k, total: 0, itens: [] }
    g.total = arred(g.total + r.valor); g.itens.push(r)
    grupos.set(k, g)
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total)
}

// Estimativas (17/12/2026): custo que varia (ex.: combustível) como média por mês, só para as metas.
export const somaEstimativas = (estimativas = []) => arred(estimativas.reduce((s, x) => s + num(x.valor_mensal), 0))
export function faltaNaEstimativa(x) {
  if (!String(x.descricao ?? '').trim()) return 'Escreva o que é (ex.: Combustível).'
  if (!(num(x.valor_mensal) > 0)) return 'Coloque o valor médio por mês.'
  return null
}

// ---------- Obras ativas no mês: pelas datas da obra; o ajuste manual do mês manda ----------
export function obrasAtivasDoMes(obras, mes) {
  const ini = `${mes}-01`
  const fim = ultimoDia(mes)
  return obras.filter((o) => !o.demonstracao && o.data_inicio && o.data_inicio <= fim && (!o.data_entrega || o.data_entrega >= ini)).length
}

// ---------- Real do mês: contas pagas no Financeiro, separando obra e empresa ----------
export function realDoMes(lancamentos, centros, mes) {
  const deObra = new Set(centros.filter((c) => c.tipo === 'obra').map((c) => c.id))
  let entradas = 0; let saidasObra = 0; let saidasEmpresa = 0
  for (const l of lancamentos) {
    if (!l.pago_em || mesDe(l.pago_em) !== mes) continue
    if (l.tipo === 'receita') entradas += num(l.valor)
    else if (deObra.has(l.centro_id)) saidasObra += num(l.valor)
    else saidasEmpresa += num(l.valor)
  }
  return { entradas: arred(entradas), saidasObra: arred(saidasObra), saidasEmpresa: arred(saidasEmpresa), saidas: arred(saidasObra + saidasEmpresa) }
}

// ---------- Fluxo de caixa do ano ----------
// Mês que já passou: vale o real. Mês de hoje e os que vêm: vale o previsto (o real do mês de hoje
// aparece ao lado, para acompanhar). Caixa acumulado = saldo inicial + resultado de cada mês.
export function fluxoDoAno(ano, { parametros: p, obras, recorrencias, centros, lancamentos, meses = [], estimativas = [] }, hoje) {
  const mesHoje = mesDe(hoje)
  const ajuste = new Map(meses.map((m) => [String(m.mes).slice(0, 7), m.obras_ativas]))
  let caixa = num(p.saldo_inicial)
  const linhas = Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, '0')}`
    const automatico = obrasAtivasDoMes(obras, mes)
    const manual = ajuste.get(mes)
    const ativas = manual != null ? num(manual) : automatico
    const fixo = arred(custoFixoDoMes(recorrencias, centros, mes, lancamentos) + somaEstimativas(estimativas))
    const e = equilibrio(p, fixo)
    const entradas = div(ativas * e.receita, num(p.duracao_meses))
    const custoObras = div(ativas * (e.totalMO + num(p.outros_custos)), num(p.duracao_meses))
    const impostos = entradas * num(p.imposto)
    const saidas = custoObras + impostos + fixo
    const previsto = { entradas: arred(entradas), custoObras: arred(custoObras), impostos: arred(impostos), fixos: fixo, saidas: arred(saidas), resultado: arred(entradas - saidas) }
    const real = mes <= mesHoje ? realDoMes(lancamentos, centros, mes) : null
    const usaReal = mes < mesHoje
    const resultado = usaReal ? arred(real.entradas - real.saidas) : previsto.resultado
    caixa = arred(caixa + resultado)
    return { mes, ativas, automatico, manual: manual != null, previsto, real, usaReal, resultado, caixa,
      situacao: caixa < 0 ? 'Caixa negativo' : resultado < 0 ? 'Mês no vermelho' : 'Ok' }
  })
  return {
    linhas,
    caixaFim: linhas.at(-1).caixa,
    resultadoAno: arred(linhas.reduce((s, l) => s + l.resultado, 0)),
    mesesComReal: linhas.filter((l) => l.usaReal).length,
    menorCaixa: Math.min(...linhas.map((l) => l.caixa)),
    mediaAtivas: arred(linhas.reduce((s, l) => s + l.ativas, 0) / 12),
  }
}

// ---------- Dívidas e metas ----------
export function situacaoDaDivida(d, lancamentos) {
  const noApp = d.contato_id
    ? lancamentos.filter((l) => l.tipo === 'despesa' && l.pago_em && l.contato_id === d.contato_id).reduce((s, l) => s + num(l.valor), 0)
    : 0
  const pago = arred(num(d.pago_antes) + noApp)
  const total = num(d.valor_total)
  return { ...d, noApp: arred(noApp), pago, falta: arred(Math.max(total - pago, 0)), pct: Math.min(div(pago, total), 1),
    situacao: pago >= total ? 'Concluída' : 'Em andamento' }
}

// Meta ligada a uma dívida muda de situação sozinha (como na planilha).
export function metasComSituacao(metas, dividas) {
  const porId = new Map(dividas.map((d) => [d.id, d]))
  return [...metas]
    .sort((a, b) => PRAZOS.indexOf(a.prazo) - PRAZOS.indexOf(b.prazo) || a.ordem - b.ordem || String(a.created_at).localeCompare(String(b.created_at)))
    .map((m) => (m.divida_id && porId.has(m.divida_id) ? { ...m, situacao: porId.get(m.divida_id).situacao, automatica: true } : { ...m, situacao: situacaoDaMeta(m.situacao) }))
}

export function resumoDasMetas(metas) {
  const conta = (s) => metas.filter((m) => m.situacao === s).length
  return { total: metas.length, concluidas: conta('Concluída'), andamento: metas.length - conta('Concluída'),
    pct: div(conta('Concluída'), metas.length) }
}

export function faltaNaMeta(m) {
  if (!String(m.descricao ?? '').trim()) return 'Escreva a meta.'
  if (!PRAZOS.includes(m.prazo)) return 'Escolha o prazo.'
  if (!SITUACOES_META.includes(m.situacao)) return 'Escolha a situação.'
  return null
}
export function faltaNaDivida(d) {
  if (!String(d.credor ?? '').trim()) return 'Escreva o credor.'
  if (!(num(d.valor_total) > 0)) return 'Coloque o valor total da dívida.'
  if (num(d.pago_antes) < 0) return 'O valor já pago não pode ser negativo.'
  return null
}

// ---------- Sugestões (pedido da Manuela em 17/12/2026) ----------
// 1) Quanto precisa ser a mão de obra da obra média para ter caixa saudável com a capacidade de hoje.
//    Duas saídas: obra maior (TOTAL MO por obra, e a diária equivalente) ou multiplicador maior.
//    Conta: sobra = MO × (m(1+h)(1-t) − 1) + materiais × h × (1-t) − outros custos.
export function sugestaoCaixaSaudavel(p, custoFixoMensal) {
  const cap = num(p.capacidade)
  const dur = num(p.duracao_meses)
  if (!(cap > 0) || !(dur > 0)) return null
  const m = num(p.multiplicador); const h = num(p.honorario); const t = num(p.imposto)
  const sobraPrecisa = (custoFixoMensal + num(p.lucro_desejado)) / cap * dur
  const sobraEmpatar = custoFixoMensal / cap * dur
  const fixoDaObra = num(p.materiais) * h * (1 - t) - num(p.outros_custos)
  const k = m * (1 + h) * (1 - t) - 1
  const moPara = (sobra) => (k > 0 ? Math.max((sobra - fixoDaObra) / k, 0) : null)
  const pessoaDias = num(p.dias_semana) * num(p.semanas_mes) * num(p.diaristas) * dur
  const diariaDe = (mo) => (mo == null || !(pessoaDias > 0) ? null : Math.max((mo - num(p.empreitadas)) / pessoaDias, 0))
  const mo = num(p.diaria) * pessoaDias + num(p.empreitadas)
  const base = mo * (1 + h) * (1 - t)
  const multiplicador = base > 0 ? (sobraPrecisa + mo + num(p.outros_custos) - num(p.materiais) * h * (1 - t)) / base : null
  return {
    capacidade: cap,
    moSaudavel: moPara(sobraPrecisa), diariaSaudavel: diariaDe(moPara(sobraPrecisa)),
    moEmpatar: moPara(sobraEmpatar), diariaEmpatar: diariaDe(moPara(sobraEmpatar)),
    multiplicadorSaudavel: multiplicador,
  }
}

// 2) Média real das obras concluídas: duração, mão de obra paga (custos "Mão de obra" da obra),
//    pessoas por dia e dias de obra por semana (dos diários), e a diária real (pago ÷ pessoa-dias).
const diasEntre = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5) + 1
export function mediaReal(obras, custos, diarios, equipe) {
  const feitas = obras.filter((o) => !o.demonstracao && o.situacao === 'Concluída' && o.data_inicio && o.data_entrega)
  const linhas = feitas.map((o) => {
    const dias = diasEntre(o.data_inicio, o.data_entrega)
    const diariosDela = diarios.filter((d) => d.obra_id === o.id).length
    const pessoaDias = equipe.filter((e) => e.obra_id === o.id).length
    const pago = custos.filter((c) => c.obra_id === o.id && c.categoria === 'Mão de obra').reduce((s, c) => s + num(c.valor), 0)
    return { obra: o.nome, meses: dias / 30.44, diarios: diariosDela, pessoaDias, pago,
      diaristas: div(pessoaDias, diariosDela), diasSemana: div(diariosDela, dias / 7), diaria: div(pago, pessoaDias) }
  }).filter((l) => l.diarios > 0 && l.pago > 0)
  if (!linhas.length) return { obras: 0 }
  const media = (campo) => linhas.reduce((s, l) => s + l[campo], 0) / linhas.length
  return { obras: linhas.length, linhas, diaria: media('diaria'), diaristas: media('diaristas'), diasSemana: Math.min(media('diasSemana'), 7),
    duracao: media('meses'), maoDeObra: media('pago') }
}
