// Início (Dashboard): previsto × realizado por obra e o que pede atenção. Errar aqui é dizer na
// tela inicial que uma obra está no prazo quando não está, ou mostrar ao cliente o que não foi aprovado.
import { montarDashboard, previstoFisico, resumirObra, saudacao } from '../src/lib/dashboard.js'
import { MENUS, PERFIS, podeAbrir, telaInicial } from '../src/lib/menus.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else {
    console.log(`  ✗ ${descricao}`)
    console.log(`     esperado: ${JSON.stringify(esperado)}`)
    console.log(`     veio:     ${JSON.stringify(real)}`)
  }
}
const r1 = (x) => Math.round(x * 10) / 10

// Duas semanas úteis: A (5 dias) e depois B (5 dias). Entrega no fim da segunda semana.
const obra = { id: 'o1', codigo: 'T1', nome: 'Teste', situacao: 'Em andamento', data_inicio: '2026-03-02', data_entrega: '2026-03-13' }
const servicos = [
  { id: 'A', nome: 'A', frente: 'F', duracao: 5, deps: [], prevista: 100 },
  { id: 'B', nome: 'B', frente: 'F', duracao: 5, deps: ['A'], prevista: 100 },
]

// ---------- Previsto ----------
conferir('antes de começar, previsto 0', previstoFisico({ servicos, obra, hoje: '2026-02-27' }), 0)
conferir('fim do 1º dia: 1 de 10 dias', r1(previstoFisico({ servicos, obra, hoje: '2026-03-02' })), 0.1)
conferir('fim da 1ª semana: metade', r1(previstoFisico({ servicos, obra, hoje: '2026-03-06' })), 0.5)
conferir('fim de semana não anda o previsto', r1(previstoFisico({ servicos, obra, hoje: '2026-03-08' })), 0.5)
conferir('depois da entrega: tudo', previstoFisico({ servicos, obra, hoje: '2026-03-20' }), 1)
conferir('obra sem serviço: previsto 0', previstoFisico({ servicos: [], obra, hoje: '2026-03-06' }), 0)

// ---------- Realizado, e o que conta para quem ----------
const execucoes = [
  { servico_id: 'A', data: '2026-03-02', quantidade: 100, status: 'Aprovado' },
  { servico_id: 'B', data: '2026-03-09', quantidade: 40, status: 'Enviado' },
]
const diarios = [
  { data: '2026-03-02', status: 'Aprovado', qtd_pessoas: 3 },
  { data: '2026-03-09', status: 'Enviado', qtd_pessoas: 4 },
]
const socio = resumirObra({ obra, servicos, execucoes, diarios }, '2026-03-09', 'socio')
const cliente = resumirObra({ obra, servicos, execucoes, diarios }, '2026-03-09', 'cliente')
conferir('sócio: A inteiro + 40% de B = 70%', r1(socio.realizado), 0.7)
conferir('cliente: só o aprovado conta (A = 50%)', r1(cliente.realizado), 0.5)
conferir('previsto igual para os dois (60%)', [r1(socio.previsto), r1(cliente.previsto)], [0.6, 0.6])
conferir('diferença em pontos (sócio adiantado 10)', socio.diferenca, 10)
conferir('cliente não vê o diário enviado como último', cliente.ultimoDiario, '2026-03-02')
conferir('sócio vê o último diário enviado', socio.ultimoDiario, '2026-03-09')
conferir('efetivo de hoje vem do diário de hoje', socio.efetivoHoje, 4)
conferir('diário enviado conta como "para aprovar"', socio.diariosParaAprovar, 1)
conferir('A concluído', socio.concluidos, 1)
conferir('B em andamento', socio.emAndamento.map((s) => s.id), ['B'])

// ---------- Atraso ----------
const parada = resumirObra({ obra, servicos, execucoes: [], diarios: [] }, '2026-03-11', 'socio')
conferir('obra parada: serviço atrasado aparece', parada.atrasados.map((s) => s.id).includes('A'), true)
conferir('obra parada: entrega atrasa', parada.atrasoEntrega > 0, true)
conferir('obra parada: saúde Atrasada', parada.saude, 'Atrasada')

const lenta = resumirObra({ obra, servicos, execucoes: [{ servico_id: 'A', data: '2026-03-02', quantidade: 80, status: 'Aprovado' }], diarios: [] }, '2026-03-06', 'socio')
conferir('realizado 10 pontos atrás do previsto pede atenção', lenta.saude, 'Atenção')

// ---------- Todas as obras ----------
const concluida = { ...obra, id: 'o2', codigo: 'T2', situacao: 'Concluída' }
const d = montarDashboard([
  { obra, servicos, execucoes, diarios, tarefas: [{ status: 'Aberta', prazo: '2026-03-01' }] },
  { obra: concluida, servicos, execucoes: [], diarios: [], tarefas: [] },
], '2026-03-09')
conferir('obra concluída sai do Início', d.obras.map((o) => o.codigo), ['T1'])
conferir('pessoas na obra hoje somadas', d.totais.efetivoHoje, 4)
conferir('diário para aprovar entra na atenção', d.atencao.some((a) => a.tipo === 'diario'), true)
conferir('tarefa atrasada não entra mais na atenção (aba Tarefas saiu em 08/12/2026)', d.atencao.some((a) => a.tipo === 'tarefa'), false)
conferir('sem obra: tudo zerado, sem erro', montarDashboard([], '2026-03-09').totais.realizadoMedio, 0)

// ---------- Saudação ----------
conferir('9h em Brasília é bom dia', saudacao(new Date('2026-11-28T12:00:00Z')), 'Bom dia')
conferir('15h em Brasília é boa tarde', saudacao(new Date('2026-11-28T18:00:00Z')), 'Boa tarde')
conferir('20h em Brasília é boa noite', saudacao(new Date('2026-11-28T23:00:00Z')), 'Boa noite')

// ---------- Menus (28/11/2026) ----------
const telasDe = (p) => [...MENUS[p].barra, ...MENUS[p].mais]
conferir('sócio começa no Início', telaInicial('socio'), 'inicio')
conferir('cliente começa no Início', telaInicial('cliente'), 'inicio')
conferir('Início é a tela inicial de sócio e cliente', [PERFIS.socio.inicio, PERFIS.cliente.inicio], ['inicio', 'inicio'])
conferir('saíram do menu: Gestão e Planejamento', ['gestao', 'planejamento'].filter((t) => telasDe('socio').includes(t)), [])
conferir('Custos da obra voltou para o sócio', telasDe('socio').includes('financeiro'), true)
conferir('cliente não vê Custos', telasDe('cliente').includes('financeiro'), false)
conferir('auxiliar não tem o Início', podeAbrir('auxiliar', 'inicio'), false)

console.log(`${ok}/${tot} — dashboard`)
process.exit(ok === tot ? 0 : 1)
