// Aditivos da obra (16/12/2026). Um aditivo nasce Pendente; aprovado, vira item do orçamento
// (etapa "Aditivos"), soma no contrato e aparece na medição e no cronograma.
// Este arquivo só confere e soma: quem grava é src/lib/dados.js.

export const SITUACOES_ADITIVO = ['Pendente', 'Aprovado', 'Recusado']

const arred = (n) => Math.round(n * 100) / 100

// Valor digitado: aceita "1.234,56", "1234,56" e "1234.56".
export function lerValor(texto) {
  if (typeof texto === 'number') return texto
  let t = String(texto ?? '').trim().replace(/^R\$\s*/i, '').replace(/\s/g, '')
  if (!t) return NaN
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN
}

export function conferirAditivo(dados) {
  const erros = {}
  const descricao = String(dados?.descricao ?? '').trim()
  if (!descricao) erros.descricao = 'Diga o que é o aditivo.'
  else if (descricao.length > 300) erros.descricao = 'Use até 300 letras.'
  const valor = lerValor(dados?.valor)
  if (!Number.isFinite(valor) || valor <= 0) erros.valor = 'Coloque o valor ao cliente, maior que zero.'
  if (!dados?.data) erros.data = 'Coloque a data.'
  if (String(dados?.observacao ?? '').length > 1000) erros.observacao = 'Use até 1000 letras.'
  return { ok: Object.keys(erros).length === 0, erros, valor: Number.isFinite(valor) ? arred(valor) : null, descricao }
}

// O próximo número de aditivo da obra (1, 2, 3...).
export function proximoNumero(aditivos) {
  return aditivos.reduce((m, a) => Math.max(m, a.numero ?? 0), 0) + 1
}

// Resumo dos aditivos de uma obra.
export function resumoAditivos(aditivos) {
  const aprovados = aditivos.filter((a) => a.situacao === 'Aprovado')
  const pendentes = aditivos.filter((a) => a.situacao === 'Pendente')
  return {
    aprovados: aprovados.length,
    pendentes: pendentes.length,
    valorAprovado: arred(aprovados.reduce((s, a) => s + Number(a.valor), 0)),
    valorPendente: arred(pendentes.reduce((s, a) => s + Number(a.valor), 0)),
  }
}

// Tela Obras (só sócios): uma linha por obra com contrato, aditivos e avanço físico.
// itensDaObra já incluem os aditivos aprovados (são itens do orçamento), então:
//   contrato original = itens que não são aditivo; contrato atual = todos os itens.
// avancoPorObra: Map obra_id -> fração realizada (0 a 1), do cronograma.
// A obra de demonstração nunca entra nas somas.
export function painelDeObras(base, aditivos, avancoPorObra) {
  const linhas = base.map(({ obra, itens }) => {
    const daObra = aditivos.filter((a) => a.obra_id === obra.id)
    const atual = arred(itens.reduce((s, i) => s + (i.valor ?? 0), 0))
    const original = arred(itens.filter((i) => !i.aditivo).reduce((s, i) => s + (i.valor ?? 0), 0))
    return {
      obra,
      contratoOriginal: original,
      contratoAtual: atual,
      aditivos: resumoAditivos(daObra),
      avanco: avancoPorObra.get(obra.id) ?? 0,
      temCronograma: avancoPorObra.has(obra.id),
      ativa: obra.situacao === 'Em andamento',
    }
  })
  const reais = linhas.filter((l) => !l.obra.demonstracao)
  const ativas = reais.filter((l) => l.ativa)
  const soma = (l, f) => arred(l.reduce((s, x) => s + f(x), 0))
  const comCrono = ativas.filter((l) => l.temCronograma)
  return {
    linhas,
    totais: {
      ativas: ativas.length,
      obras: reais.length,
      valorAtivas: soma(ativas, (l) => l.contratoAtual),
      valorTodas: soma(reais, (l) => l.contratoAtual),
      aditivosAprovados: soma(reais, (l) => l.aditivos.valorAprovado),
      qtdAditivosAprovados: reais.reduce((s, l) => s + l.aditivos.aprovados, 0),
      aditivosPendentes: soma(reais, (l) => l.aditivos.valorPendente),
      qtdAditivosPendentes: reais.reduce((s, l) => s + l.aditivos.pendentes, 0),
      avancoMedio: comCrono.length ? comCrono.reduce((s, l) => s + l.avanco, 0) / comCrono.length : 0,
    },
  }
}
