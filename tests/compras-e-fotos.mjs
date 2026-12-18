// Compras (quadro de concorrência) e fotos. Errar aqui é gravar proposta com valor trocado,
// mandar foto gigante (conta alta) ou guardar a foto fora da pasta da obra (as regras do banco
// conferem o começo do caminho).
import { PROXIMO_PASSO, STATUS_COTACAO, conferirCotacao, conferirFornecedor, conferirItens, montarQuadro } from '../src/lib/compras.js'
import { htmlDoQuadro } from '../src/lib/quadroPdf.js'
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

// ---- cotação: itens, fornecedores e o quadro ----
conferir('sem título', conferirCotacao({ titulo: ' ', itens: [] }).erro?.startsWith('Diga'), true)
conferir('sem item', conferirCotacao({ titulo: 'Pisos', itens: [{ descricao: '', unidade: '', quantidade: '' }] }).erro?.startsWith('Coloque pelo menos um item'), true)
conferir('item sem quantidade', conferirItens([{ descricao: 'Porcelanato', quantidade: '' }]).erro, 'Item 1 (Porcelanato): coloque a quantidade.')
conferir('itens lidos com número brasileiro', conferirItens([{ descricao: ' Porcelanato ', unidade: 'm²', quantidade: '70,5' }, { descricao: '', quantidade: '' }]).itens,
  [{ descricao: 'Porcelanato', unidade: 'm²', quantidade: 70.5, ordem: 0 }])
const itensT = [{ id: 'i1', descricao: 'Porcelanato', unidade: 'm²', quantidade: 70 }, { id: 'i2', descricao: 'Argamassa', unidade: 'sc', quantidade: 30 }]
conferir('loja sem nome', conferirFornecedor({ fornecedor: '', precos: {} }, itensT).erro, 'Digite o nome da loja.')
conferir('loja sem nenhum preço', conferirFornecedor({ fornecedor: 'A', precos: {} }, itensT).erro, 'Coloque o valor unitário de pelo menos um item.')
conferir('preço inválido', conferirFornecedor({ fornecedor: 'A', precos: { i1: 'abc' } }, itensT).erro, 'Porcelanato: valor unitário inválido.')
conferir('total = Σ qtd × unitário + frete', conferirFornecedor({ fornecedor: 'A', frete: '120', precos: { i1: '78,50', i2: '38' } }, itensT).valor, 70 * 78.5 + 30 * 38 + 120)
conferir('item sem preço fica de fora', conferirFornecedor({ fornecedor: 'A', precos: { i1: '78,50', i2: '' } }, itensT).precos, [{ item_id: 'i1', valor_unitario: 78.5 }])
const quadroT = montarQuadro({ itens: itensT, propostas: [
  { id: 'a', fornecedor: 'A', frete: 0, precos: { i1: 78.5, i2: 38 } },
  { id: 'b', fornecedor: 'B', frete: 120, precos: { i1: 72, i2: 41.5 } },
  { id: 'c', fornecedor: 'C', frete: 0, precos: { i1: 70 } },
] })
conferir('menor preço por item (entre quem cotou)', quadroT.linhas.map((l) => l.celulas.filter((c) => c.menor).map((c) => c.propostaId)), [['c'], ['a']])
conferir('totais por loja com frete', quadroT.fornecedores.map((f) => f.total), [6635, 6405, 4900])
conferir('loja que não cotou tudo não vira "menor total"', quadroT.fornecedores.map((f) => [f.faltam, f.menor]), [[0, false], [0, true], [1, false]])
// Desconto (18/12/2026): em R$ ou em % (sobre os itens, não sobre o frete)
conferir('desconto em reais sai do total', conferirFornecedor({ fornecedor: 'A', frete: '120', desconto: '100', desconto_tipo: 'reais', precos: { i1: '78,50', i2: '38' } }, itensT).valor, 70 * 78.5 + 30 * 38 + 120 - 100)
conferir('desconto em % vale só sobre os itens', conferirFornecedor({ fornecedor: 'A', frete: '120', desconto: '10', desconto_tipo: 'pct', precos: { i1: '78,50', i2: '38' } }, itensT).valor, Math.round(((70 * 78.5 + 30 * 38) * 0.9 + 120) * 100) / 100)
conferir('desconto acima de 100%', conferirFornecedor({ fornecedor: 'A', desconto: '120', desconto_tipo: 'pct', precos: { i1: '1' } }, itensT).erro, 'O desconto em porcentagem vai até 100%.')
conferir('desconto maior que a compra', conferirFornecedor({ fornecedor: 'A', desconto: '999999', precos: { i1: '1' } }, itensT).erro, 'O desconto ficou maior que o total da loja. Confira.')
const comDesc = montarQuadro({ itens: itensT, propostas: [{ id: 'a', fornecedor: 'A', frete: 0, desconto: 5, desconto_tipo: 'pct', precos: { i1: 78.5, i2: 38 } }, { id: 'b', fornecedor: 'B', frete: 120, desconto: 200, desconto_tipo: 'reais', precos: { i1: 72, i2: 41.5 } }] })
conferir('quadro: total com desconto e menor total certo', comDesc.fornecedores.map((f) => [f.descontoValor, f.total, f.menor]), [[331.75, 6303.25, false], [200, 6205, true]])
conferir('cotação antiga sem itens usa o total da loja', montarQuadro({ itens: [], propostas: [{ id: 'x', fornecedor: 'X', valor: 1000, frete: 0 }, { id: 'y', fornecedor: 'Y', valor: 900, frete: 0 }] }).fornecedores.map((f) => [f.total, f.menor]), [[1000, false], [900, true]])
conferir('passos na ordem', Object.values(PROXIMO_PASSO).map((p) => p.status), STATUS_COTACAO.slice(1))
conferir('comprado é o fim', PROXIMO_PASSO.Comprado, undefined)
const html = htmlDoQuadro({ cotacao: { titulo: 'Pisos <banheiro>', escolhida: 'B', itens: itensT, propostas: [{ id: 'a', fornecedor: 'A', frete: 0, precos: { i1: 78.5, i2: 38 } }, { id: 'b', fornecedor: 'B', frete: 120, precos: { i1: 72, i2: 41.5 } }] },
  obra: { nome: 'Vita Belle', codigo: 'AP52', cliente_nome: 'Cliente Exemplo' }, hoje: '2026-11-28' })
conferir('PDF do quadro: título protegido, data de Campinas e escolhido', [html.includes('Pisos &lt;banheiro&gt;'), html.includes('Campinas, 28 de novembro de 2026'), html.includes('ESCOLHIDO')], [true, true, true])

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
