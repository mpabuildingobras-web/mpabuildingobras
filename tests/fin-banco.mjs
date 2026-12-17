// Regras da conversa com o banco: colunas gravadas, erros traduzidos, tarefa válida.
import fs from 'node:fs'
import { COLUNAS, camposParaGravar, faltaNaSenha, LINK_VENCIDO, lerEmPedacos, lerLinkDeSenha, PEDACO, traduzirErro, traduzirErroDeSenha } from '../src/fin/lib/banco.js'
import { faltaNaTarefa } from '../src/fin/lib/tarefas.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Toda coluna que o app grava existe no banco (o check-schema não enxerga insert/update).
const retrato = JSON.parse(fs.readFileSync(new URL('./_schema-snapshot.json', import.meta.url), 'utf8'))
for (const [tabela, colunas] of Object.entries(COLUNAS)) {
  conferir(`colunas gravadas em ${tabela} existem no banco`, colunas.filter((c) => !retrato[tabela]?.includes(c)), [])
}

conferir('campo fora da lista não vai para o banco',
  camposParaGravar('com_parceiros', { id: 'x', nome: 'Ana', tipo: 'bni', apelido: 'ignorar' }), { nome: 'Ana', tipo: 'bni' })
conferir('data, número e ligação vazios viram null; texto vazio continua texto',
  camposParaGravar('com_clientes', { nome: 'A', email: '', proxima_data: '', valor_estimado: '', parceiro_id: '' }),
  { nome: 'A', email: '', valor_estimado: null, parceiro_id: null, proxima_data: null })
conferir('mover etapa não leva campos que não vieram',
  camposParaGravar('com_clientes', { etapa: 'proposta', motivo_perda: null, fechado_em: null }), { etapa: 'proposta', motivo_perda: null, fechado_em: null })

conferir('sem internet', traduzirErro({ message: 'TypeError: Failed to fetch' }), 'Sem conexão. Verifique a internet e tente de novo.')
conferir('regra de acesso', traduzirErro({ code: '42501', message: 'new row violates row-level security policy' }), 'Sua conta não tem permissão para isso.')
conferir('valor recusado pelo CHECK', traduzirErro({ code: '23514' }), 'Algum campo está vazio ou com um valor que o sistema não aceita.')
conferir('nome repetido num cadastro', traduzirErro({ code: '23505' }), 'Já existe um cadastro com esse nome.')
conferir('conta fixa repetida no mesmo vencimento', traduzirErro({ code: '23505', message: 'duplicate key value violates unique constraint "lancamento_recorrencia_unica"' }), 'Esta conta fixa já tem uma conta nesse vencimento.')
conferir('erro ao excluir fala de excluir', traduzirErro({ code: 'XX000' }, 'excluir'), 'Não foi possível excluir. Tente de novo.')

conferir('tarefa sem título', faltaNaTarefa({ titulo: '  ', data: '2026-12-03' }), 'Escreva o título da tarefa.')
conferir('tarefa sem data', faltaNaTarefa({ titulo: 'Medir', data: '' }), 'Escolha a data.')
conferir('tarefa completa pode salvar', faltaNaTarefa({ titulo: 'Medir', data: '2026-12-03' }), null)

// Listas com mais de 1.000 linhas (antes paravam na milésima). Pedaço de 3 para o teste.
const tabelaDe = (n) => Array.from({ length: n }, (_, i) => i)
const buscarEm = (linhas, pedidos = []) => async (de, ate) => { pedidos.push([de, ate]); return { data: linhas.slice(de, ate + 1) } }
const pedidos = []
conferir('7 linhas em pedaços de 3 vêm todas, em ordem', (await lerEmPedacos(buscarEm(tabelaDe(7), pedidos), 3)).data, tabelaDe(7))
conferir('pede 0-2, 3-5, 6-8 e para no pedaço incompleto', pedidos, [[0, 2], [3, 5], [6, 8]])
conferir('número redondo (6) pede um pedaço vazio a mais e para', (await lerEmPedacos(buscarEm(tabelaDe(6)), 3)).data, tabelaDe(6))
conferir('tabela vazia', (await lerEmPedacos(buscarEm([]), 3)).data, [])
conferir('erro no meio devolve o erro, não meia lista',
  await lerEmPedacos(async (de) => (de === 0 ? { data: [1, 2, 3] } : { error: { message: 'x' } }), 3), { error: { message: 'x' } })
conferir('o pedaço normal é 1.000', PEDACO, 1000)

// Esqueci a senha.
conferir('senha curta', faltaNaSenha('abc', 'abc'), 'A senha precisa ter pelo menos 6 caracteres.')
conferir('senhas diferentes', faltaNaSenha('abcdef', 'abcdeg'), 'As duas senhas não estão iguais.')
conferir('senha boa', faltaNaSenha('abcdef', 'abcdef'), null)
conferir('pediu link de novo cedo demais', traduzirErroDeSenha({ status: 429, message: 'email rate limit exceeded' }, 'pedir'), 'Já foi pedido um link há pouco. Espere alguns minutos e tente de novo.')
conferir('senha igual à antiga', traduzirErroDeSenha({ message: 'New password should be different from the old password.' }, 'trocar'), 'Escolha uma senha diferente da antiga.')
conferir('sem internet ao pedir link', traduzirErroDeSenha({ message: 'Failed to fetch' }, 'pedir'), 'Sem conexão. Verifique a internet e tente de novo.')
conferir('erro desconhecido ao pedir', traduzirErroDeSenha({ message: '???' }, 'pedir'), 'Não foi possível mandar o e-mail. Tente de novo.')
conferir('erro desconhecido ao trocar', traduzirErroDeSenha({ message: '???' }, 'trocar'), 'Não foi possível trocar a senha. Peça um link novo.')
conferir('abriu pelo link bom', lerLinkDeSenha('#access_token=x&type=recovery'), { trocar: true, aviso: null })
conferir('abriu pelo link vencido', lerLinkDeSenha('#error=access_denied&error_code=otp_expired'), { trocar: false, aviso: LINK_VENCIDO })
conferir('abriu normal', lerLinkDeSenha(''), { trocar: false, aviso: null })

console.log(`${ok}/${tot} — banco`)
process.exit(ok === tot ? 0 : 1)
