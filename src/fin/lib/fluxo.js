// Fluxo de caixa e números da Visão geral financeira: saldo dia a dia (o que já aconteceu e o previsto),
// alerta de saldo negativo, realizado x previsto do mês e totais por categoria.
import { mudarMes, somarDias, ultimoDiaDoMes } from './datas.js'
import { centavos, gerarAte, situacao, somarValores } from './financeiro.js'
import { plural } from './formato.js'

// Em que dia cada conta mexe no caixa: a paga, no dia do pagamento; a em aberto, no vencimento.
// A vencida ainda não paga conta como se saísse hoje: ela continua devendo.
export const diaNoCaixa = (l, hoje) => l.pago_em ?? (l.vencimento < hoje ? hoje : l.vencimento)

// Fase de um dia no fluxo: 'realizado' (já passou), 'hoje' ou 'previsto' (ainda vem).
export const faseDoDia = (dia, hoje) => (dia < hoje ? 'realizado' : dia === hoje ? 'hoje' : 'previsto')
// Fase de um mês: 'realizado', 'andamento' (o mês de hoje) ou 'previsto'.
export const faseDoMes = (mes, hoje) => (mes < hoje.slice(0, 7) ? 'realizado' : mes === hoje.slice(0, 7) ? 'andamento' : 'previsto')

// Movimentos de cada dia, em centavos e com sinal, a partir do dia do saldo de partida: o que foi pago
// antes já está dentro dele. Conta em aberto nunca cai antes da partida (ainda vai sair).
// `real` diz se o dinheiro já se mexeu (pago até hoje).
function movimentosPorDia(conta, lancamentos, hoje) {
  const porDia = new Map()
  for (const l of lancamentos) {
    let dia = diaNoCaixa(l, hoje)
    if (!l.pago_em && dia < conta.saldo_em) dia = conta.saldo_em
    if (dia < conta.saldo_em) continue
    const v = (l.tipo === 'receita' ? 1 : -1) * centavos(l.valor)
    if (!porDia.has(dia)) porDia.set(dia, [])
    porDia.get(dia).push({ v, real: Boolean(l.pago_em) && l.pago_em <= hoje })
  }
  return porDia
}

// Linhas do fluxo de `de` até `ate` (inclusive), uma por dia: entradas, saídas, `saldo` no fim do dia
// (de hoje em diante, com o previsto somado) e `realizado` (só o que já aconteceu, até hoje: no dia de
// hoje é o mesmo saldo do cartão "Saldo hoje"). Dia antes do saldo de partida não tem saldo (null).
export function fluxoDiario(conta, lancamentos, de, ate, hoje) {
  const porDia = movimentosPorDia(conta, lancamentos, hoje)
  let saldo = centavos(conta.saldo_inicial)
  let real = saldo
  for (const [dia, movs] of porDia) {
    if (dia >= de) continue
    for (const m of movs) { saldo += m.v; if (m.real) real += m.v }
  }
  const linhas = []
  for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) {
    const movs = porDia.get(dia) ?? []
    let entradas = 0
    let saidas = 0
    for (const m of movs) {
      if (m.v > 0) entradas += m.v
      else saidas -= m.v
      if (m.real) real += m.v
    }
    saldo += entradas - saidas
    const conhecido = dia >= conta.saldo_em
    linhas.push({
      dia, entradas: entradas / 100, saidas: saidas / 100, fase: faseDoDia(dia, hoje),
      saldo: conhecido ? saldo / 100 : null,
      realizado: conhecido && dia <= hoje ? real / 100 : null,
    })
  }
  return linhas
}

// Fluxo do mês inteiro ('AAAA-MM').
export const fluxoDoMes = (conta, lancamentos, mes, hoje) => fluxoDiario(conta, lancamentos, `${mes}-01`, ultimoDiaDoMes(mes), hoje)

// Entradas e saídas somadas de várias linhas do fluxo (em reais).
export function somarFluxo(linhas) {
  let entradas = 0
  let saidas = 0
  for (const d of linhas) { entradas += centavos(d.entradas); saidas += centavos(d.saidas) }
  return { entradas: entradas / 100, saidas: saidas / 100 }
}

// Contas fixas só existem até o mês que vem (gerarAte). Depois disso a previsão tem só as contas lançadas
// à mão (parcelas, por exemplo), e o saldo sai melhor do que vai ser.
export const semContasFixas = (mes, hoje) => mes > gerarAte(hoje)

// Um resumo por mês, de `de` até `ate` ('AAAA-MM'): entradas, saídas, saldo no fim do mês, fase e se
// a previsão já tem as contas fixas.
export function fluxoMensal(conta, lancamentos, de, ate, hoje) {
  const dias = fluxoDiario(conta, lancamentos, `${de}-01`, ultimoDiaDoMes(ate), hoje)
  const meses = []
  for (let mes = de; mes <= ate; mes = mudarMes(mes, 1)) {
    const doMes = dias.filter((d) => d.dia.startsWith(mes))
    meses.push({ mes, ...somarFluxo(doMes), saldo: doMes.at(-1).saldo, fase: faseDoMes(mes, hoje), semFixas: semContasFixas(mes, hoje) })
  }
  return meses
}

// Até onde o alerta de saldo negativo olha: o fim do mês que vem (as contas fixas existem até lá).
export const alertaAte = (hoje) => ultimoDiaDoMes(gerarAte(hoje))

// Primeiro dia, de hoje até alertaAte(hoje), em que o saldo previsto fica negativo
// ({ dia, saldo, menor } com o menor saldo do período), ou null se não fica.
export function primeiroNegativo(conta, lancamentos, hoje) {
  const dias = fluxoDiario(conta, lancamentos, hoje, alertaAte(hoje), hoje).filter((d) => d.saldo !== null)
  const primeiro = dias.find((d) => d.saldo < 0)
  if (!primeiro) return null
  return { dia: primeiro.dia, saldo: primeiro.saldo, menor: Math.min(...dias.map((d) => d.saldo)) }
}

// Realizado x previsto do mês, para receitas e despesas: previsto = tudo que vence no mês
// (pago ou não); realizado = o que foi pago/recebido no mês, venha de que mês vier.
export function realizadoPrevisto(lancamentos, mes) {
  const r = {}
  for (const tipo of ['receita', 'despesa']) {
    const doTipo = lancamentos.filter((l) => l.tipo === tipo)
    r[tipo] = {
      previsto: somarValores(doTipo.filter((l) => l.vencimento.startsWith(mes))),
      realizado: somarValores(doTipo.filter((l) => l.pago_em?.startsWith(mes))),
    }
  }
  return r
}

// Total por categoria das contas de um tipo, do maior para o menor. `por`: 'vencimento' (o que vence no mês)
// ou 'pago_em' (o que foi pago no mês, como o Falcon mostra). Passou de `maximo` categorias, o resto vira
// "Outras". Conta sem categoria entra como "Sem categoria".
export function porCategoria(lancamentos, categorias, tipo, mes, maximo = 6, por = 'vencimento') {
  const totais = new Map()
  for (const l of lancamentos) {
    if (l.tipo !== tipo || !l[por]?.startsWith(mes)) continue
    const chave = l.categoria_id ?? 'sem'
    totais.set(chave, (totais.get(chave) ?? 0) + centavos(l.valor))
  }
  const linhas = [...totais].map(([chave, v]) => ({
    chave, nome: chave === 'sem' ? 'Sem categoria' : categorias.find((c) => c.id === chave)?.nome ?? 'Sem categoria', valor: v,
  })).sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome))
  if (linhas.length > maximo) {
    const resto = linhas.splice(maximo - 1)
    linhas.push({ chave: 'outras', nome: `Outras (${resto.length})`, valor: resto.reduce((s, l) => s + l.valor, 0) })
  }
  return linhas.map((l) => ({ ...l, valor: l.valor / 100 }))
}

// "Precisa de atenção": contas em aberto vencidas e as que vencem até `dias` dias daqui,
// da mais atrasada para a mais distante.
export function precisaAtencao(lancamentos, hoje, dias = 3) {
  const ate = somarDias(hoje, dias)
  return lancamentos
    .filter((l) => !l.pago_em && l.vencimento <= ate)
    .map((l) => ({ ...l, situacao: situacao(l, hoje) }))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao))
}

// Totais por categoria prontos para a tela: o total geral e a % de cada uma (0 quando o total é zero, nunca NaN).
export function comPorcentagem(linhas) {
  const total = somarValores(linhas)
  return { total, linhas: linhas.map((l) => ({ ...l, pct: total > 0 ? Math.round((l.valor / total) * 100) : 0 })) }
}

// Título do "Precisa de atenção", batendo com a tabela (vencidas e as que vencem nos próximos dias).
export function tituloAtencao(atencao, hoje) {
  const vencidas = atencao.filter((l) => situacao(l, hoje) === 'vencido').length
  const vencendo = atencao.length - vencidas
  return [vencidas && plural(vencidas, 'vencida', 'vencidas'), vencendo && `${vencendo} vencendo`].filter(Boolean).join(' · ')
}

// Vencidas e não pagas, por tipo, para os atalhos do "Precisa de atenção": { despesa: { quantas, valor }, receita: {...} }.
export function resumoVencidas(lancamentos, hoje) {
  const r = {}
  for (const tipo of ['despesa', 'receita']) {
    const v = lancamentos.filter((l) => l.tipo === tipo && situacao(l, hoje) === 'vencido')
    r[tipo] = { quantas: v.length, valor: somarValores(v) }
  }
  return r
}

// Quanto ainda falta pagar (ou receber) de contas que vencem até `ate`, incluindo as vencidas de antes.
export const emAbertoAte = (lancamentos, tipo, ate) => somarValores(lancamentos.filter((l) => l.tipo === tipo && !l.pago_em && l.vencimento <= ate))
