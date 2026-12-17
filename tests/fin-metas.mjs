// Metas e caixa: as contas da planilha "Metas e fluxo financeiro" (17/12/2026). Os números esperados
// são os que a própria planilha calcula com os números de exemplo abaixo (sem dado real de pessoa).
import { faltaNaEstimativa, somaEstimativas, mediaReal, sugestaoCaixaSaudavel, custoFixoDoMes, equilibrio, faltaNaDivida, faltaNaMeta, fixasDoMes, fluxoDoAno, metasComSituacao, obrasAtivasDoMes, realDoMes, resumoDasMetas, situacaoDaDivida } from '../src/fin/lib/metas.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}
const perto = (a, b) => Math.abs(a - b) < 0.01

const p = { diaria: 150, dias_semana: 5, semanas_mes: 4.33, diaristas: 2, duracao_meses: 3, empreitadas: 0, multiplicador: 1.5, materiais: 40000,
  honorario: 0.1, outros_custos: 3000, imposto: 0.155, lucro_desejado: 5000, reserva_meses: 3, capacidade: 3, saldo_inicial: 20000 }

// 1) Equilíbrio igual à planilha (custo fixo de 14.714 por mês)
const e = equilibrio(p, 14714)
conferir('custo dos diaristas na obra', perto(e.custoDiaristas, 19485), true)
conferir('TOTAL ENG. = TOTAL MO × 1,5', perto(e.totalENG, 29227.5), true)
conferir('honorários sobre mão de obra cobrada + materiais', perto(e.honorarios, 6922.75), true)
conferir('receita da MPA por obra', perto(e.receita, 36150.25), true)
conferir('impostos por obra', perto(e.impostos, 5603.28875), true)
conferir('sobra por obra', perto(e.sobra, 8061.96125), true)
conferir('sobra por mês de cada obra', perto(e.sobraMes, 2687.3204), true)
conferir('obras para empatar', perto(e.empatar, 5.4753), true)
conferir('obras para caixa saudável', perto(e.saudavel, 7.3359), true)
conferir('obras a manter (arredondado para cima)', e.manter, 8)
conferir('obras novas por ano', e.obrasNovasAno, 32)
conferir('faturamento anual', perto(e.faturamentoAnual, 1156808), true)
conferir('meses para formar a reserva', perto(e.mesesReserva, 8.8284), true)
conferir('faltam obras além da capacidade', e.faltamObras, 5)
conferir('duração zero não quebra a conta', Number.isFinite(equilibrio({ ...p, duracao_meses: 0 }, 100).sobraMes), true)

// 2) Custos fixos: contas fixas fora das obras que valem no mês
const centros = [{ id: 'adm', tipo: 'administrativo' }, { id: 'ob', tipo: 'obra' }]
const fixas = [
  { id: 'a', tipo: 'despesa', valor: 1000, inicio: '2026-12-10', fim: null, parcelas: null, centro_id: 'adm', ativa: true, custo_fixo: true },
  { id: 'b', tipo: 'despesa', valor: 500, inicio: '2026-11-30', fim: '2027-01-31', parcelas: null, centro_id: 'adm', ativa: true, custo_fixo: true },
  { id: 'p', tipo: 'despesa', valor: 700, inicio: '2026-11-30', fim: null, parcelas: 3, centro_id: 'adm', ativa: true, custo_fixo: false },
  { id: 'r', tipo: 'despesa', valor: 400, inicio: '2026-11-30', fim: null, parcelas: null, centro_id: 'adm', ativa: true, custo_fixo: false },
  { id: 'c', tipo: 'despesa', valor: 800, inicio: '2026-12-01', fim: null, parcelas: null, centro_id: 'ob', ativa: true, custo_fixo: true },
  { id: 'd', tipo: 'despesa', valor: 300, inicio: '2026-12-01', fim: '2026-12-31', parcelas: null, centro_id: 'adm', ativa: false },
  { id: 'e', tipo: 'receita', valor: 900, inicio: '2026-12-01', fim: null, parcelas: null, centro_id: 'adm', ativa: true },
]
conferir('dezembro: só despesa fixa (parcelada, recorrente, obra, inativa e receita fora)', fixasDoMes(fixas, centros, '2026-12').map((r) => r.id), ['a', 'b'])
conferir('despesa fixa com fim em janeiro sai em fevereiro', [custoFixoDoMes(fixas, centros, '2027-01'), custoFixoDoMes(fixas, centros, '2027-02')], [1500, 1000])
conferir('antes de começar não conta', custoFixoDoMes(fixas, centros, '2026-10'), 0)
const contasDoMes = [
  { id: 'l1', tipo: 'despesa', recorrencia_id: 'a', vencimento: '2026-12-10', valor: 1200, centro_id: 'adm', descricao: 'A' },
  { id: 'l4', tipo: 'despesa', recorrencia_id: 'p', vencimento: '2026-12-30', valor: 700, centro_id: 'adm', descricao: 'parcela' },
  { id: 'l2', tipo: 'despesa', recorrencia_id: null, vencimento: '2026-12-12', valor: 9000, centro_id: 'adm', descricao: 'avulsa' },
  { id: 'l3', tipo: 'despesa', recorrencia_id: 'c', vencimento: '2026-12-12', valor: 800, centro_id: 'ob', descricao: 'obra' },
]
conferir('conta a pagar fixa do mês manda (valor mudado), avulsa e parcela ficam fora, a que falta criar usa a conta fixa',
  [fixasDoMes(fixas, centros, '2026-12', contasDoMes).map((r) => r.id), custoFixoDoMes(fixas, centros, '2026-12', contasDoMes)], [['l1', 'b'], 1700])

// 3) Obras ativas e real do mês
const obras = [{ data_inicio: '2027-01-05', data_entrega: '2027-03-20' }, { data_inicio: '2027-03-01', data_entrega: null }, { data_inicio: null }, { data_inicio: '2027-01-01', demonstracao: true }]
conferir('obras ativas por mês (sem início ou demonstração não contam)', ['2026-12', '2027-01', '2027-03', '2027-04'].map((m) => obrasAtivasDoMes(obras, m)), [0, 1, 2, 1])
const lanc = [
  { tipo: 'receita', valor: 5000, pago_em: '2026-11-10', centro_id: 'ob' },
  { tipo: 'despesa', valor: 2000, pago_em: '2026-11-12', centro_id: 'ob' },
  { tipo: 'despesa', valor: 700, pago_em: '2026-11-15', centro_id: 'adm', contato_id: 'k' },
  { tipo: 'despesa', valor: 999, pago_em: null, centro_id: 'adm', contato_id: 'k' },
]
conferir('real de novembro separa obra e empresa', realDoMes(lanc, centros, '2026-11'), { entradas: 5000, saidasObra: 2000, saidasEmpresa: 700, saidas: 2700 })

// 4) Fluxo do ano: igual à planilha com 2 obras em janeiro e 3 em março, custo fixo 14.714
const umaFixa = [{ id: 'f', tipo: 'despesa', valor: 14714, inicio: '2020-01-01', fim: null, parcelas: null, centro_id: 'adm', ativa: true, custo_fixo: true }]
const meses = [{ mes: '2027-01-01', obras_ativas: 2 }, { mes: '2027-02-01', obras_ativas: 2 }, ...Array.from({ length: 10 }, (_, i) => ({ mes: `2027-${String(i + 3).padStart(2, '0')}-01`, obras_ativas: 3 }))]
const f = fluxoDoAno(2027, { parametros: p, obras: [], recorrencias: umaFixa, centros, lancamentos: [], meses }, '2026-12-17')
conferir('janeiro previsto: entradas', perto(f.linhas[0].previsto.entradas, 24100.17), true)
conferir('janeiro previsto: saídas', perto(f.linhas[0].previsto.saidas, 33439.53), true)
conferir('janeiro caixa = 20.000 + resultado', perto(f.linhas[0].caixa, 10660.64), true)
conferir('março resultado', perto(f.linhas[2].resultado, -6652.04), true)
conferir('março caixa acumulado', perto(f.linhas[2].caixa, -5330.76), true)
conferir('mês futuro não tem real', f.linhas[0].real, null)
conferir('caixa negativo vira alerta', f.linhas[2].situacao, 'Caixa negativo')
conferir('ajuste manual marcado', f.linhas[0].manual, true)
// Mês que já passou usa o real do Financeiro
const g = fluxoDoAno(2026, { parametros: p, obras: [], recorrencias: [], centros, lancamentos: lanc, meses: [] }, '2026-12-17')
conferir('novembro de 2026 usa o real', [g.linhas[10].usaReal, g.linhas[10].resultado], [true, 2300])
conferir('dezembro (mês de hoje) usa o previsto, com o real ao lado', [g.linhas[11].usaReal, g.linhas[11].real !== null], [false, true])
conferir('meses com valor real', g.mesesComReal, 11)

// 5) Dívidas e metas
const d = situacaoDaDivida({ id: 'x', credor: 'C', valor_total: 1000, pago_antes: 200, contato_id: 'k' }, lanc)
conferir('já pago = antes + contas pagas ao contato (só as pagas)', [d.pago, d.noApp, d.falta, d.situacao], [900, 700, 100, 'Em andamento'])
conferir('dívida sem contato só conta o valor de antes', situacaoDaDivida({ valor_total: 500, pago_antes: 0, contato_id: null }, lanc).situacao, 'Em andamento')
conferir('quitada', situacaoDaDivida({ valor_total: 500, pago_antes: 600, contato_id: null }, []).situacao, 'Concluída')
const metas = metasComSituacao([
  { id: 1, descricao: 'longa', prazo: 'Longo prazo', ordem: 0, situacao: 'Concluída' },
  { id: 2, descricao: 'pagar', prazo: 'Curto prazo', ordem: 0, situacao: 'Não iniciada', divida_id: 'x' },
  { id: 3, descricao: 'antiga', prazo: 'Médio prazo', ordem: 0, situacao: 'Não iniciada' },
], [d])
conferir('metas em ordem de prazo e a ligada à dívida segue a dívida', metas.map((m) => [m.id, m.situacao]), [[2, 'Em andamento'], [3, 'Em andamento'], [1, 'Concluída']])
conferir('resumo', resumoDasMetas(metas), { total: 3, concluidas: 1, andamento: 2, pct: 1 / 3 })
conferir('meta sem texto', faltaNaMeta({ descricao: ' ', prazo: 'Curto prazo', situacao: 'Concluída' }), 'Escreva a meta.')
conferir('meta com prazo inventado', faltaNaMeta({ descricao: 'x', prazo: 'Amanhã', situacao: 'Concluída' }), 'Escolha o prazo.')
conferir('dívida sem valor', faltaNaDivida({ credor: 'C', valor_total: '' }), 'Coloque o valor total da dívida.')
conferir('dívida certa', faltaNaDivida({ credor: 'C', valor_total: 10, pago_antes: 0 }), null)

// 6) Sugestões
const sg = sugestaoCaixaSaudavel(p, 14714)
const sobraCom = (mo) => { const ee = equilibrio({ ...p, diaria: (mo - p.empreitadas) / (5 * 4.33 * 2 * 3) }, 14714); return ee }
conferir('com a diária sugerida, as obras para caixa saudável = capacidade', perto(sobraCom(sg.moSaudavel).saudavel, 3), true)
conferir('com a diária de empatar, as obras para empatar = capacidade', perto(sobraCom(sg.moEmpatar).empatar, 3), true)
conferir('diária sugerida (planilha: ~R$ 377,52)', perto(sg.diariaSaudavel, 377.52), true)
conferir('com o multiplicador sugerido, caixa saudável = capacidade', perto(equilibrio({ ...p, multiplicador: sg.multiplicadorSaudavel }, 14714).saudavel, 3), true)
conferir('sem capacidade não sugere', sugestaoCaixaSaudavel({ ...p, capacidade: 0 }, 100), null)
const obrasR = [{ id: 'o1', nome: 'A', situacao: 'Concluída', data_inicio: '2026-01-01', data_entrega: '2026-03-31' },
  { id: 'o2', nome: 'B', situacao: 'Em andamento', data_inicio: '2026-01-01', data_entrega: '2026-03-31' }]
const diariosR = Array.from({ length: 60 }, (_, i) => ({ id: `d${i}`, obra_id: 'o1' }))
const equipeR = Array.from({ length: 120 }, (_, i) => ({ id: `e${i}`, obra_id: 'o1' }))
const mr = mediaReal(obrasR, [{ obra_id: 'o1', categoria: 'Mão de obra', valor: 18000 }, { obra_id: 'o2', categoria: 'Mão de obra', valor: 999 }], diariosR, equipeR)
conferir('média real: só obra concluída; diária = pago ÷ pessoa-dias; 2 por dia', [mr.obras, mr.diaria, mr.diaristas], [1, 150, 2])
conferir('média real: dias por semana e duração', [Math.round(mr.diasSemana * 100) / 100, Math.round(mr.duracao * 10) / 10], [4.67, 3])
conferir('sem obra concluída, sem média', mediaReal(obrasR.slice(1), [], [], []).obras, 0)

// 7) Estimativas (custo que varia, como combustível): entram no custo fixo do previsto, não no real
conferir('soma das estimativas', somaEstimativas([{ valor_mensal: 1500 }, { valor_mensal: '250.5' }]), 1750.5)
const comEst = fluxoDoAno(2027, { parametros: p, obras: [], recorrencias: umaFixa, centros, lancamentos: [], meses, estimativas: [{ valor_mensal: 1500 }] }, '2026-12-17')
conferir('estimativa soma no custo fixo previsto', comEst.linhas[0].previsto.fixos, 16214)
const realComEst = fluxoDoAno(2026, { parametros: p, obras: [], recorrencias: [], centros, lancamentos: lanc, meses: [], estimativas: [{ valor_mensal: 1500 }] }, '2026-12-17')
conferir('mês que já fechou continua só com o real (não conta em dobro)', realComEst.linhas[10].resultado, 2300)
conferir('estimativa sem valor', faltaNaEstimativa({ descricao: 'Combustível', valor_mensal: '' }), 'Coloque o valor médio por mês.')

console.log(`${ok}/${tot} — metas e caixa`)
if (ok !== tot) process.exit(1)
