// Medições ao cliente (28/11/2026), pelo modelo da planilha de medição da sócia:
// por item do orçamento: valor contratado (ENG.), acumulado anterior, esta medição (em %),
// acumulado atual, saldo a medir e a situação ("40% medido", "100% medido").
// O valor medido é o % sobre o valor ENG. do item: é o que o cliente paga.
//
// Situações: Rascunho (só os sócios veem; itens mudam) → Fechada (vai ao cliente, com vencimento;
// é conta a pagar dele e a receber dos sócios) → Paga (com a data do pagamento).
export const STATUS_MEDICAO = { rascunho: 'Rascunho', fechada: 'Fechada', paga: 'Paga' }

export const arred = (v) => Math.round((v ?? 0) * 100) / 100
const soma = (lista, f) => lista.reduce((s, x) => s + f(x), 0)
export const valorDoPercentual = (valorItem, pct) => arred((valorItem ?? 0) * (pct ?? 0) / 100)
export const totalDaMedicao = (m) => arred(soma(m.itens ?? [], (i) => i.valor))

const pctTexto = (p) => `${Math.round(p * 10) / 10}`.replace('.', ',')
export function situacaoDoItem(pctAcumulado) {
  if (pctAcumulado >= 99.995) return '100% medido'
  if (pctAcumulado <= 0) return 'A medir'
  return `${pctTexto(pctAcumulado)}% medido`
}

// A planilha de uma medição. itens = itens do orçamento [{ id, numero_item, nome, frente, valor }];
// medicoes = todas da obra; atual = a medição que se está vendo ou montando;
// lancados = { servico_id: percentual } desta medição (se ainda em edição; senão vem de atual.itens).
export function montarPlanilha(itens, medicoes, atual, lancados = null) {
  const anteriores = medicoes.filter((m) => m.id !== atual?.id && m.numero < (atual?.numero ?? Infinity))
  const pctAnterior = (sid) => soma(anteriores.flatMap((m) => m.itens ?? []).filter((i) => i.servico_id === sid), (i) => Number(i.percentual))
  const valorAnterior = (sid) => soma(anteriores.flatMap((m) => m.itens ?? []).filter((i) => i.servico_id === sid), (i) => Number(i.valor))
  const desta = (sid) => {
    if (lancados) return Number(lancados[sid] ?? 0) || 0
    return Number((atual?.itens ?? []).find((i) => i.servico_id === sid)?.percentual ?? 0)
  }
  const linhas = itens.filter((i) => (i.valor ?? 0) > 0).map((i) => {
    const anteriorPct = Math.min(100, pctAnterior(i.id))
    const anteriorValor = arred(valorAnterior(i.id))
    const estaPct = desta(i.id)
    const estaValor = valorDoPercentual(i.valor, estaPct)
    const acumPct = anteriorPct + estaPct
    const acumValor = arred(anteriorValor + estaValor)
    return {
      id: i.id, numero_item: i.numero_item, nome: i.nome, frente: i.frente, valor: arred(i.valor),
      anteriorPct, anteriorValor, estaPct, estaValor, acumPct, acumValor,
      saldoPct: Math.max(0, 100 - acumPct), saldoValor: arred(Math.max(0, i.valor - acumValor)),
      disponivelPct: Math.max(0, 100 - anteriorPct),
      situacao: situacaoDoItem(acumPct),
    }
  })
  const total = (campo) => arred(soma(linhas, (l) => l[campo]))
  const contrato = total('valor')
  return {
    linhas,
    totais: {
      contrato, anterior: total('anteriorValor'), esta: total('estaValor'), acumulado: total('acumValor'), saldo: total('saldoValor'),
      fracaoMedida: contrato ? total('acumValor') / contrato : 0,
    },
  }
}

// O que dá para conferir antes de gravar: % entre 0 e o que falta medir do item.
export function conferirLancamentos(planilha) {
  const erros = {}
  for (const l of planilha.linhas) {
    if (l.estaPct < 0) erros[l.id] = 'O % não pode ser negativo.'
    else if (l.estaPct > l.disponivelPct + 0.0001) erros[l.id] = `Este item só tem ${pctTexto(l.disponivelPct)}% para medir.`
  }
  const vazia = planilha.linhas.every((l) => !l.estaPct)
  return { ok: Object.keys(erros).length === 0 && !vazia, erros, vazia }
}

// Resumo de uma obra, como a aba Resumo da planilha: contratado, pago, solicitado (fechada, ainda
// não paga), falta pagar (saldo ainda não medido) e % pago. Rascunho não conta.
export function resumoDaObra(itens, medicoes, hoje) {
  const contrato = arred(soma(itens, (i) => i.valor ?? 0))
  const cobradas = medicoes.filter((m) => m.status !== STATUS_MEDICAO.rascunho)
  const pago = arred(soma(cobradas.filter((m) => m.status === STATUS_MEDICAO.paga), totalDaMedicao))
  const abertas = cobradas.filter((m) => m.status === STATUS_MEDICAO.fechada)
  const solicitado = arred(soma(abertas, totalDaMedicao))
  const vencido = arred(soma(abertas.filter((m) => m.vencimento < hoje), totalDaMedicao))
  const medido = arred(pago + solicitado)
  return {
    contrato, pago, solicitado, vencido, medido,
    faltaMedir: arred(Math.max(0, contrato - medido)),
    aindaAPagar: arred(Math.max(0, contrato - pago)),
    fracaoPaga: contrato ? pago / contrato : 0,
  }
}

// Contas a receber de todas as obras (só sócios). base: [{ obra, itens, medicoes }].
// A obra de demonstração nunca entra.
export function contasAReceber(base, hoje) {
  const reais = base.filter(({ obra }) => !obra.demonstracao)
  const obras = reais.map(({ obra, itens, medicoes }) => ({ obra, ...resumoDaObra(itens, medicoes, hoje) }))
  const abertas = reais.flatMap(({ obra, medicoes }) => medicoes
    .filter((m) => m.status === STATUS_MEDICAO.fechada)
    .map((m) => ({ ...m, obra, valor_total: totalDaMedicao(m), vencida: m.vencimento < hoje, hoje: m.vencimento === hoje })))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
  const mes = hoje.slice(0, 7)
  const recebidasNoMes = reais.flatMap(({ obra, medicoes }) => medicoes
    .filter((m) => m.status === STATUS_MEDICAO.paga && (m.data_pagamento ?? '').startsWith(mes))
    .map((m) => ({ ...m, obra, valor_total: totalDaMedicao(m) })))
  const total = (l) => arred(soma(l, (m) => m.valor_total))
  return {
    obras,
    abertas,
    recebidasNoMes,
    totais: {
      aReceber: total(abertas),
      vencido: total(abertas.filter((m) => m.vencida)),
      aVencer: total(abertas.filter((m) => !m.vencida)),
      recebidoNoMes: total(recebidasNoMes),
      faltaMedir: arred(soma(obras, (o) => o.faltaMedir)),
      contratos: arred(soma(obras, (o) => o.contrato)),
    },
  }
}
