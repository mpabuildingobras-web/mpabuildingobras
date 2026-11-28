// A cascata de prazos com os dados de exemplo da AP302 (critério de aceite do PRD-FRONTEND).
import {
  calcularCascata, datasAutomaticas, duracaoPlanejada, diasUteisEntre, prazoDaEtapa, problemaNasDatas, ehDiaUtil, ehFeriado, feriadosNacionais, ordenarCadeia, ordenarPorAtraso, somarDiasUteis,
} from '../src/lib/cronograma.js'
import * as mock from '../src/lib/mockData.js'

let ok = 0
let tot = 0

function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) {
    ok++
  } else {
    console.log(`  ✗ ${descricao}`)
    console.log(`     esperado: ${JSON.stringify(esperado)}`)
    console.log(`     veio:     ${JSON.stringify(real)}`)
  }
}

// Dias úteis: segunda a sexta, menos feriados nacionais (decidido em 15/11/2026).
conferir('sexta + 1 dia útil = segunda', somarDiasUteis('2026-11-06', 1), '2026-11-09')
conferir('sexta 30/10 + 1 dia útil pula Finados (seg 02/11) e cai na terça', somarDiasUteis('2026-10-30', 1), '2026-11-03')
conferir('terça 03/11 − 3 dias úteis pula Finados e cai na quarta 28/10', somarDiasUteis('2026-11-03', -3), '2026-10-28')
conferir('dias úteis de 29/10 a 03/11: só 30/10 e 03/11', diasUteisEntre('2026-10-29', '2026-11-03'), 2)
conferir('dias úteis ao contrário dão negativo', diasUteisEntre('2026-11-05', '2026-10-29'), -4)
conferir('Consciência Negra (sex 20/11) não é dia útil', ehDiaUtil('2026-11-20'), false)
conferir('sábado nunca é dia útil', ehDiaUtil('2026-11-21'), false)
conferir('Sexta-feira Santa muda com a Páscoa: 2026 em 03/04, 2027 em 26/03',
  [ehFeriado('2026-04-03'), ehFeriado('2027-03-26'), ehFeriado('2027-04-03')], [true, true, false])
conferir('feriados nacionais de 2026: 9 fixos + Sexta-feira Santa', feriadosNacionais(2026).size, 10)
conferir('Carnaval e Corpus Christi são ponto facultativo: contam como dia útil', [ehDiaUtil('2026-02-17'), ehDiaUtil('2026-06-04')], [true, true])

// Cascata da AP302, visão do sócio (Enviado + Aprovado), hoje = 03/11/2026.
// Com Finados (02/11) e Consciência Negra (20/11) fora, a entrega anda de 04/12 para 07/12.
const obra = mock.obras.find((o) => o.codigo === 'AP302')
const servicos = mock.servicos.filter((s) => s.obra_id === obra.id && s.tipo === 'Normal')
const execucoes = mock.execucoesComStatus().filter((e) => e.obra_id === obra.id)
const c = calcularCascata({ servicos, execucoes, obra, hoje: mock.HOJE })
const linha = (nome) => c.linhas.find((l) => l.nome.startsWith(nome))

conferir('previsão de entrega da AP302', c.previsaoEntrega, '2026-12-07')
conferir('6 dias úteis de atraso na entrega', c.diasAtrasoEntrega, 6)
conferir('hidráulica: término previsto', linha('Hidráulica').termino, '2026-11-05')
conferir('hidráulica: limite de término', linha('Hidráulica').limiteTermino, '2026-10-27')
conferir('hidráulica: folga −6', linha('Hidráulica').folga, -6)
conferir('hidráulica: 4 dias de atraso (28, 29, 30/10 e 03/11)', linha('Hidráulica').diasAtraso, 4)
conferir('hidráulica: meta de hoje é tudo o que falta (30%)', linha('Hidráulica').metaDia, 30)
conferir('reboco: começa quando a hidráulica termina', [linha('Reboco').inicio, linha('Reboco').termino], ['2026-11-06', '2026-11-13'])
conferir('reboco: limite para programar já passou', [linha('Reboco').limiteProgramar, linha('Reboco').limitePassouSemComecar], ['2026-10-28', true])
conferir('forro: no prazo, folga +5', [linha('Forro').termino, linha('Forro').folga, linha('Forro').cor], ['2026-11-09', 5, 'green'])
conferir('forro: meta de hoje 5 m²', linha('Forro').metaDia, 5)
conferir('pintura termina na previsão', linha('Pintura').termino, '2026-12-07')
conferir('elétrica concluída em 15/10', [linha('Infra').concluido, linha('Infra').termino], [true, '2026-10-15'])
conferir('diário devolvido não conta (hidráulica em 70%)', linha('Hidráulica').pct, 0.7)
conferir('topo do painel é a hidráulica', ordenarPorAtraso(c.linhas)[0].nome, 'Hidráulica embutida banheiros')
conferir('painel não mostra concluídos', ordenarPorAtraso(c.linhas).some((l) => l.concluido), false)

// Visão do cliente: só diários aprovados (a hidráulica fica em 60%)
const cc = calcularCascata({ servicos, execucoes, obra, hoje: mock.HOJE, contam: ['Aprovado'] })
conferir('cliente vê a hidráulica em 60%', cc.linhas.find((l) => l.nome.startsWith('Hidráulica')).pct, 0.6)

// CJF: obra diferente, no prazo
const obraB = mock.obras.find((o) => o.codigo === 'CJF')
const cb = calcularCascata({
  servicos: mock.servicos.filter((s) => s.obra_id === obraB.id && s.tipo === 'Normal'),
  execucoes: mock.execucoesComStatus().filter((e) => e.obra_id === obraB.id),
  obra: obraB, hoje: mock.HOJE,
})
conferir('CJF não atrasa a entrega', cb.diasAtrasoEntrega, 0)

// Ciclo
let erro = ''
try {
  ordenarCadeia([{ id: 'a', nome: 'Pintura', deps: ['b'] }, { id: 'b', nome: 'Reboco', deps: ['a'] }])
} catch (e) { erro = e.message }
conferir('ciclo é recusado nomeando os serviços', erro.includes('Pintura') && erro.includes('Reboco'), true)

// ---- Datas planejadas pela sócia (28/11/2026) ----
const obraT = { data_inicio: '2026-11-02', data_entrega: '2026-12-30' }
const cadeiaT = [
  { id: 'a', nome: 'Demolição', frente: 'F', duracao: 3, deps: [], prevista: 1 },
  { id: 'b', nome: 'Reboco', frente: 'F', duracao: 5, deps: ['a'], prevista: 1 },
  { id: 'c', nome: 'Elétrica', frente: 'F', duracao: 2, deps: [], prevista: 1 },
]
const auto = datasAutomaticas(cadeiaT, obraT)
conferir('automático: 1ª etapa começa no 1º dia útil (02/11 é Finados → 03/11)', auto.a, { inicio: '2026-11-03', termino: '2026-11-05' })
conferir('automático: quem depende começa no dia útil seguinte e dura a duração', auto.b, { inicio: '2026-11-06', termino: '2026-11-12' })
conferir('automático: etapa sem dependência começa junto com a obra', auto.c.inicio, '2026-11-03')
conferir('terminou no dia planejado = no prazo', prazoDaEtapa({ planejado: '2026-11-12', real: '2026-11-12', hoje: '2026-11-20' }), { situacao: 'No prazo', dias: 0, concluido: true })
conferir('terminou 2 dias úteis depois = atrasado 2', prazoDaEtapa({ planejado: '2026-11-12', real: '2026-11-16', hoje: '2026-11-20' }), { situacao: 'Atrasado', dias: 2, concluido: true })
conferir('terminou antes = antecipado', prazoDaEtapa({ planejado: '2026-11-12', real: '2026-11-10', hoje: '2026-11-20' }), { situacao: 'Antecipado', dias: 2, concluido: true })
conferir('passou do término sem terminar = atrasado', prazoDaEtapa({ planejado: '2026-11-12', real: null, hoje: '2026-11-16' }).situacao, 'Atrasado')
conferir('sem data planejada', prazoDaEtapa({ planejado: null, real: null, hoje: '2026-11-16' }).situacao, 'Sem data')
conferir('término antes do início é recusado', problemaNasDatas({ inicio_planejado: '2026-11-10', termino_planejado: '2026-11-09' }, '2026-11-20'), 'O término vem antes do início.')
conferir('conclusão no futuro é recusada', problemaNasDatas({ concluido_em: '2026-11-21' }, '2026-11-20'), 'A conclusão não pode ser depois de hoje.')
const comDatas = cadeiaT.map((x) => (x.id === 'b' ? { ...x, inicio_planejado: '2026-11-09', termino_planejado: '2026-11-13' } : x))
const ccDatas = calcularCascata({ servicos: comDatas, execucoes: [], obra: obraT, hoje: '2026-11-03' })
const lb = ccDatas.linhas.find((x) => x.id === 'b')
conferir('o limite da etapa passa a ser o término planejado', lb.limiteTermino, '2026-11-13')
conferir('a etapa não começa antes do início planejado', lb.inicio, '2026-11-09')
conferir('cascata devolve a situação do prazo', lb.prazo.situacao, 'No prazo')

// ---- "Etapa concluída" no diário (28/11/2026) ----
const exConc = [
  { servico_id: 'a', data: '2026-11-04', quantidade: 0.4, status: 'Aprovado' },
  { servico_id: 'a', data: '2026-11-06', quantidade: 0.2, status: 'Enviado', concluiu: true },
]
const ccConc = calcularCascata({ servicos: cadeiaT.map((x) => (x.id === 'a' ? { ...x, termino_planejado: '2026-11-05' } : x)), execucoes: exConc, obra: obraT, hoje: '2026-11-10' })
const la = ccConc.linhas.find((x) => x.id === 'a')
conferir('etapa concluída no diário termina no dia do diário, mesmo sem 100% lançado', [la.concluido, la.terminoReal, la.pct], [true, '2026-11-06', 1])
conferir('e o prazo compara com o término planejado', [la.prazo.situacao, la.prazo.dias], ['Atrasado', 1])
const ccRasc = calcularCascata({ servicos: cadeiaT, execucoes: [{ ...exConc[1], status: 'Rascunho' }], obra: obraT, hoje: '2026-11-10' })
conferir('diário em rascunho ainda não conclui a etapa', ccRasc.linhas.find((x) => x.id === 'a').concluido, false)

// ---- Duração planejada manda na previsão (28/11/2026) ----
conferir('11/01 a 13/01/2027 são 3 dias úteis', duracaoPlanejada({ inicio_planejado: '2027-01-11', termino_planejado: '2027-01-13' }), 3)
const curta = [{ id: 'p', nome: 'Proteção', frente: 'F', duracao: 5, deps: [], prevista: 1, inicio_planejado: '2027-01-11', termino_planejado: '2027-01-13' }]
const lp = calcularCascata({ servicos: curta, execucoes: [], obra: { data_inicio: '2027-01-11', data_entrega: '2027-03-01' }, hoje: '2026-11-28' }).linhas[0]
conferir('etapa planejada para 3 dias não "vai atrasar" por ter 5 no cadastro', [lp.termino, lp.prazo.situacao], ['2027-01-13', 'No prazo'])

// ---- Obra que não começou não tem atraso (28/11/2026) ----
const plano = [
  { id: 'd1', nome: 'Demolição de pisos', frente: 'F', duracao: 5, deps: [], prevista: 1, inicio_planejado: '2027-01-11', termino_planejado: '2027-01-19' },
  { id: 'd2', nome: 'Remoção de louças', frente: 'F', duracao: 5, deps: ['d1'], prevista: 1, inicio_planejado: '2027-01-14', termino_planejado: '2027-01-19' },
]
const cp = calcularCascata({ servicos: plano, execucoes: [], obra: { data_inicio: '2027-01-11', data_entrega: '2027-03-01' }, hoje: '2026-11-28' })
conferir('etapas planejadas em paralelo seguem o plano', cp.linhas.find((l) => l.id === 'd2').inicio, '2027-01-14')
conferir('antes de a obra começar, nenhuma etapa atrasada', cp.linhas.map((l) => l.prazo.situacao), ['No prazo', 'No prazo'])
conferir('e nada passa do limite', cp.linhas.every((l) => l.termino <= l.limiteTermino), true)
const cp2 = calcularCascata({ servicos: plano, execucoes: [], obra: { data_inicio: '2027-01-11', data_entrega: '2027-03-01' }, hoje: '2027-01-20' })
conferir('se a anterior atrasou de verdade, empurra a seguinte', cp2.linhas.find((l) => l.id === 'd2').prazo.situacao, 'Atrasado')

console.log(`${ok}/${tot} — cronograma`)
process.exit(ok === tot ? 0 : 1)
