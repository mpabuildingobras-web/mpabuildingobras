// Aditivos (16/12/2026): conferência, somas da tela Obras e o caminho completo nos dados de exemplo
// (aprovado vira item do orçamento; volta para pendente só sem medição; cliente vê só os aprovados).
import { conferirAditivo, lerValor, painelDeObras, proximoNumero, resumoAditivos } from '../src/lib/aditivos.js'
import * as dados from '../src/lib/dadosMock.js'
import * as mock from '../src/lib/mockData.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Valor digitado
conferir('1.234,56', lerValor('1.234,56'), 1234.56)
conferir('R$ 3.800', lerValor('R$ 3.800,00'), 3800)
conferir('1234.5', lerValor('1234.5'), 1234.5)
conferir('texto não é valor', Number.isNaN(lerValor('abc')), true)

// Conferência
conferir('sem descrição', conferirAditivo({ descricao: ' ', valor: '10', data: '2026-11-01' }).erros.descricao !== undefined, true)
conferir('valor zero', conferirAditivo({ descricao: 'x', valor: '0', data: '2026-11-01' }).erros.valor !== undefined, true)
conferir('valor negativo', conferirAditivo({ descricao: 'x', valor: '-5', data: '2026-11-01' }).erros.valor !== undefined, true)
conferir('sem data', conferirAditivo({ descricao: 'x', valor: '5', data: '' }).erros.data !== undefined, true)
conferir('certo', conferirAditivo({ descricao: 'Piso', valor: '3.800,50', data: '2026-11-01' }).valor, 3800.5)
conferir('próximo número', proximoNumero([{ numero: 1 }, { numero: 3 }]), 4)
conferir('primeiro número', proximoNumero([]), 1)

// Resumo e painel
const ads = [
  { obra_id: 'a', valor: 100, situacao: 'Aprovado' }, { obra_id: 'a', valor: 50, situacao: 'Pendente' },
  { obra_id: 'a', valor: 70, situacao: 'Recusado' }, { obra_id: 'demo', valor: 999, situacao: 'Aprovado' },
]
conferir('resumo da obra', resumoAditivos(ads.filter((x) => x.obra_id === 'a')), { aprovados: 1, pendentes: 1, valorAprovado: 100, valorPendente: 50 })
const base = [
  { obra: { id: 'a', situacao: 'Em andamento' }, itens: [{ valor: 1000 }, { valor: 100, aditivo: true }] },
  { obra: { id: 'b', situacao: 'Concluída' }, itens: [{ valor: 500 }] },
  { obra: { id: 'demo', situacao: 'Em andamento', demonstracao: true }, itens: [{ valor: 9999 }] },
]
const p = painelDeObras(base, ads, new Map([['a', 0.4]]))
conferir('contrato original sem aditivo', p.linhas[0].contratoOriginal, 1000)
conferir('contrato atual com aditivo', p.linhas[0].contratoAtual, 1100)
conferir('ativas (sem demonstração)', p.totais.ativas, 1)
conferir('valor das ativas', p.totais.valorAtivas, 1100)
conferir('valor de todas (sem demonstração)', p.totais.valorTodas, 1600)
conferir('aditivos aprovados (sem demonstração)', p.totais.aditivosAprovados, 100)
conferir('aditivos pendentes', p.totais.aditivosPendentes, 50)
conferir('avanço médio das ativas com cronograma', p.totais.avancoMedio, 0.4)

// Caminho completo nos dados de exemplo
const obra = mock.OBRA_AP302
dados.definirObraAtual(obra)
dados.definirPerfil('socio')
const contrato = async () => (await dados.buscarOrcamento()).data.itens.reduce((s, i) => s + i.valor, 0)
const antes = await contrato()
const novo = (await dados.salvarAditivo({ descricao: 'Nicho no banheiro', valor: '1.200,00', data: '2026-11-03' })).data
conferir('aditivo novo nasce pendente', novo.situacao, 'Pendente')
conferir('número seguinte ao de exemplo', novo.numero, 2)
conferir('pendente não muda o contrato', await contrato(), antes)
await dados.mudarSituacaoAditivo(novo, 'Aprovado')
conferir('aprovado soma no contrato', Math.round((await contrato()) * 100) / 100, Math.round((antes + 1200) * 100) / 100)
const item = (await dados.listarServicos()).data.find((s) => s.nome.startsWith('Aditivo 2'))
conferir('aprovado vira item do cronograma', item?.frente, 'Aditivos')
conferir('aprovado não pode ser editado', (await dados.salvarAditivo({ ...novo, situacao: 'Aprovado', valor: '5' })).erro !== null, true)
conferir('aprovado não pode ser apagado', (await dados.excluirAditivo({ ...novo, situacao: 'Aprovado' })).erro !== null, true)

dados.definirPerfil('cliente')
conferir('cliente vê só o aprovado', (await dados.listarAditivos()).data.map((a) => a.numero), [2])
conferir('cliente não lança aditivo', (await dados.salvarAditivo({ descricao: 'x', valor: '1', data: '2026-11-03' })).erro !== null, true)
dados.definirPerfil('auxiliar', ['medicoes', 'custos', 'compras'])
conferir('equipe não vê aditivo', (await dados.listarAditivos()).data, [])
dados.definirPerfil('arquiteta')
conferir('arquiteta não vê aditivo', (await dados.listarAditivos()).data, [])

dados.definirPerfil('socio')
const aprovado = (await dados.listarAditivos()).data.find((a) => a.numero === 2)
await dados.mudarSituacaoAditivo(aprovado, 'Pendente')
conferir('voltar para pendente tira do contrato', Math.round((await contrato()) * 100) / 100, Math.round(antes * 100) / 100)
const pendente = (await dados.listarAditivos()).data.find((a) => a.numero === 2)
conferir('pendente pode ser apagado', (await dados.excluirAditivo(pendente)).erro, null)

console.log(`${ok}/${tot} — aditivos`)
process.exit(ok === tot ? 0 : 1)
