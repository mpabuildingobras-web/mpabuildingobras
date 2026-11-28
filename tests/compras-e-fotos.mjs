// Compras (quadro de concorrência) e fotos. Errar aqui é gravar proposta com valor trocado,
// mandar foto gigante (conta alta) ou guardar a foto fora da pasta da obra (as regras do banco
// conferem o começo do caminho).
import { PROXIMO_PASSO, STATUS_COTACAO, conferirCotacao } from '../src/lib/compras.js'
import { LADO_MAIOR, caminhoDaFoto, medidaEncolhida, problemaDaFoto } from '../src/lib/fotos.js'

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
const vazia = { fornecedor: '', valor: '', prazo: '', condicoes: '' }

// ---- cotação ----
conferir('sem título', conferirCotacao({ titulo: ' ', propostas: [] }).erro?.startsWith('Diga'), true)
conferir('sem proposta', conferirCotacao({ titulo: 'Porcelanato', propostas: [vazia, vazia] }).erro, 'Coloque pelo menos uma proposta.')
conferir('linhas vazias são ignoradas e o valor brasileiro é lido',
  conferirCotacao({ titulo: 'Porcelanato', propostas: [{ fornecedor: ' Loja A ', valor: '5.880,50', prazo: '15 dias', condicoes: '' }, vazia] }),
  { propostas: [{ fornecedor: 'Loja A', valor: 5880.5, prazo: '15 dias', condicoes: null }] })
conferir('valor só com milhar', conferirCotacao({ titulo: 'Louças', propostas: [{ fornecedor: 'B', valor: '6.300' }] }).propostas[0].valor, 6300)
conferir('proposta sem fornecedor', conferirCotacao({ titulo: 'Louças', propostas: [{ fornecedor: '', valor: '10' }] }).erro, 'Proposta 1: falta o fornecedor.')
conferir('valor que não é número', conferirCotacao({ titulo: 'Louças', propostas: [{ fornecedor: 'A', valor: 'dez' }] }).erro, 'Proposta 1: valor inválido.')
conferir('valor negativo', conferirCotacao({ titulo: 'Louças', propostas: [{ fornecedor: 'A', valor: '-5' }] }).erro, 'Proposta 1: valor inválido.')
conferir('fornecedor repetido', conferirCotacao({ titulo: 'Louças', propostas: [{ fornecedor: 'A', valor: '1' }, { fornecedor: 'a', valor: '2' }] }).erro, 'Há dois fornecedores com o mesmo nome.')
conferir('passos na ordem', Object.values(PROXIMO_PASSO).map((p) => p.status), STATUS_COTACAO.slice(1))
conferir('comprado é o fim', PROXIMO_PASSO.Comprado, undefined)

// ---- fotos ----
conferir('foto de celular deitada encolhe', medidaEncolhida(4000, 3000), { largura: LADO_MAIOR, altura: 1200 })
conferir('foto em pé encolhe', medidaEncolhida(3000, 4000), { largura: 1200, altura: LADO_MAIOR })
conferir('foto pequena não cresce', medidaEncolhida(800, 600), { largura: 800, altura: 600 })
conferir('caminho começa pela obra', caminhoDaFoto('obra1', 'dia1', 'x'), 'obra1/dia1/x.webp')
conferir('jpeg ganha .jpg', caminhoDaFoto('obra1', 'dia1', 'x', 'image/jpeg'), 'obra1/dia1/x.jpg')
conferir('sem arquivo', problemaDaFoto(null), 'Escolha uma foto.')
conferir('pdf não é foto', problemaDaFoto({ type: 'application/pdf', size: 10 }), 'Este arquivo não é uma foto.')
conferir('foto normal passa', problemaDaFoto({ type: 'image/jpeg', size: 4e6 }), null)
conferir('foto enorme recusa', problemaDaFoto({ type: 'image/jpeg', size: 30e6 }), 'Foto grande demais (mais de 25 MB).')

console.log(`${ok}/${tot} — compras e fotos`)
process.exit(ok === tot ? 0 : 1)
