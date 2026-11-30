// Tela inicial (Dashboard): o retrato de cada obra, previsto × realizado, e o que pede atenção.
// Sócio vê todas as obras juntas; cliente vê só a dele, com o que conta para ele (diário aprovado).
//
// - Realizado: o físico da obra, cada serviço pesando pela duração (igual à Gestão de Obras).
// - Previsto: o mesmo peso, mas olhando a linha de base (o cronograma planejado desde o início
//   da obra, sem atrasos): quanto de cada serviço já deveria estar feito hoje.
import { calcularCascata, diasUteisEntre, ehDiaUtil, ordenarPorAtraso, statusQueContam } from './cronograma.js'
import { STATUS_DIARIO } from './diario.js'
import { diasUteis } from './formato.js'
import { estaAtrasada } from './tarefas.js'

const peso = (l) => l.duracao || 1

// Fração (0 a 1) da obra que já deveria estar feita no dia `hoje`, pela linha de base.
export function previstoFisico({ servicos, obra, hoje }) {
  if (!servicos.length) return 0
  const base = calcularCascata({ servicos, execucoes: [], obra, hoje: obra.data_inicio }).linhas
  const total = base.reduce((s, l) => s + peso(l), 0)
  const feito = base.reduce((s, l) => {
    if (hoje < l.inicio) return s
    if (hoje >= l.termino) return s + peso(l)
    // Dias úteis já passados dentro do serviço, contando o de hoje se for útil.
    const passados = diasUteisEntre(l.inicio, hoje) + 1 - (ehDiaUtil(hoje) ? 0 : 1)
    return s + peso(l) * Math.min(1, Math.max(0, passados / l.duracao))
  }, 0)
  return total ? feito / total : 0
}

// Uma obra: números do cartão e os avisos dela.
// diarios: [{ data, status, qtd_pessoas }]; tarefas: [{ status, prazo, ... }]
export function resumirObra({ obra, servicos, execucoes, diarios = [], tarefas = [] }, hoje, perfil = 'socio') {
  const contam = statusQueContam(perfil)
  const c = servicos.length ? calcularCascata({ servicos, execucoes, obra, hoje, contam }) : null
  const linhas = c?.linhas ?? []
  const total = linhas.reduce((s, l) => s + peso(l), 0)
  const realizado = total ? linhas.reduce((s, l) => s + peso(l) * l.pct, 0) / total : 0
  const previsto = previstoFisico({ servicos, obra, hoje })
  const atrasoEntrega = c?.diasAtrasoEntrega ?? 0
  const atrasados = ordenarPorAtraso(linhas.filter((l) => l.cor === 'red' && !l.concluido))
  const visiveis = diarios.filter((d) => contam.includes(d.status))
  const ultimoDiario = visiveis.map((d) => d.data).sort().at(-1) ?? null
  const diarioDeHoje = diarios.find((d) => d.data === hoje)
  const emAndamento = linhas.filter((l) => l.situacao === 'Em andamento')
  const proximos = linhas.filter((l) => l.situacao === 'Não iniciado').sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, 3)
  return {
    id: obra.id, codigo: obra.codigo, nome: obra.nome, situacao: obra.situacao,
    entrega: obra.data_entrega, previsao: c?.previsaoEntrega ?? obra.data_entrega, atrasoEntrega,
    previsto, realizado,
    diferenca: Math.round((realizado - previsto) * 1000) / 10, // pontos percentuais
    totalServicos: linhas.length,
    concluidos: linhas.filter((l) => l.concluido).length,
    atrasados: atrasados.map((l) => ({ id: l.id, nome: l.nome, frente: l.frente, diasAtraso: l.diasAtraso, limite: l.limiteTermino, comecou: !!l.inicioReal })),
    emAndamento: emAndamento.map((l) => ({ id: l.id, nome: l.nome, pct: l.pct })),
    proximos: proximos.map((l) => ({ id: l.id, nome: l.nome, inicio: l.inicio })),
    ultimoDiario,
    efetivoHoje: diarioDeHoje?.qtd_pessoas ?? 0,
    // Diário de hoje: null quando ainda não existe; senão o status (Rascunho, Enviado, Aprovado, Devolvido).
    diarioHoje: diarioDeHoje?.status ?? null,
    // Para o cronograma do cartão da tela inicial (mesmas barras da tela Cronograma).
    obra: { id: obra.id, data_inicio: obra.data_inicio, data_entrega: obra.data_entrega },
    linhas,
    diariosParaAprovar: diarios.filter((d) => d.status === STATUS_DIARIO.enviado).length,
    tarefasAbertas: tarefas.filter((t) => t.status !== 'Concluída').length,
    tarefasAtrasadas: tarefas.filter((t) => estaAtrasada(t, hoje)).length,
    // Atenção também quando o realizado está 10 pontos ou mais atrás do previsto, mesmo com folga no prazo.
    saude: atrasoEntrega > 0 ? 'Atrasada' : atrasados.length > 0 || realizado - previsto <= -0.1 + 1e-9 ? 'Atenção' : 'No prazo',
  }
}

// Todas as obras (sócio). base: uma entrada por obra { obra, servicos, execucoes, diarios, tarefas }.
export function montarDashboard(base, hoje) {
  const obras = base
    // A obra de demonstração (só para mostrar o app) e as concluídas não entram.
    .filter(({ obra }) => obra.situacao !== 'Concluída' && !obra.demonstracao)
    .map((b) => resumirObra(b, hoje, 'socio'))
  const comServicos = obras.filter((o) => o.totalServicos > 0)
  const media = (campo) => (comServicos.length ? comServicos.reduce((s, o) => s + o[campo], 0) / comServicos.length : 0)

  // Avisos, do mais grave para o mais leve.
  const atencao = []
  for (const o of obras) {
    if (o.atrasoEntrega > 0) atencao.push({ tipo: 'entrega', cor: 'red', obra: o, titulo: `Entrega prevista ${diasUteis(o.atrasoEntrega)} depois do contrato` })
    for (const s of o.atrasados) {
      atencao.push({ tipo: 'servico', cor: 'red', obra: o, titulo: `${s.nome} atrasado`, detalhe: s.comecou ? `${s.diasAtraso} dia${s.diasAtraso === 1 ? '' : 's'} além do limite` : 'Já devia ter começado' })
    }
    if (o.diariosParaAprovar) atencao.push({ tipo: 'diario', cor: 'amber', obra: o, titulo: `${o.diariosParaAprovar} diário${o.diariosParaAprovar > 1 ? 's' : ''} para aprovar` })
    if (o.tarefasAtrasadas) atencao.push({ tipo: 'tarefa', cor: 'amber', obra: o, titulo: `${o.tarefasAtrasadas} tarefa${o.tarefasAtrasadas > 1 ? 's' : ''} atrasada${o.tarefasAtrasadas > 1 ? 's' : ''}` })
  }

  return {
    obras,
    atencao,
    totais: {
      obras: obras.length,
      pedemAtencao: obras.filter((o) => o.saude !== 'No prazo').length,
      realizadoMedio: media('realizado'),
      previstoMedio: media('previsto'),
      efetivoHoje: obras.reduce((s, o) => s + o.efetivoHoje, 0),
      obrasComDiarioHoje: obras.filter((o) => o.efetivoHoje > 0).length,
      servicosAtrasados: obras.reduce((s, o) => s + o.atrasados.length, 0),
      diariosParaAprovar: obras.reduce((s, o) => s + o.diariosParaAprovar, 0),
    },
  }
}

// "Boa tarde" pela hora de Brasília.
export function saudacao(agora = new Date()) {
  const h = Number(agora.toLocaleString('pt-BR', { hour: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' }))
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}
