// Recibo de pagamento: valor por extenso, CPF/CNPJ, texto e o PDF (estrutura válida).
import { EMPRESA, documentoParaSalvar, faltaNoRecibo, formatarDocumento, itensDoRecibo, nomeDoArquivo, pdfDoRecibo, reaisPorExtenso, temRecibo, textoDoRecibo, tipoDocumento } from '../src/fin/lib/recibo.js'
import { infoJpeg, larguraTexto, montarPdf, quebrarLinhas } from '../src/fin/lib/pdf.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// ---------- por extenso ----------
const ext = (v, esperado) => conferir(`extenso ${v}`, reaisPorExtenso(v), esperado)
ext(1, 'um real')
ext(0.01, 'um centavo')
ext('0.50', 'cinquenta centavos')
ext(100, 'cem reais')
ext(101, 'cento e um reais')
ext(1100, 'mil e cem reais')
ext(1234.5, 'mil duzentos e trinta e quatro reais e cinquenta centavos')
ext(2005, 'dois mil e cinco reais')
ext(21000, 'vinte e um mil reais')
ext(1000000, 'um milhão de reais')
ext(1500000, 'um milhão e quinhentos mil reais')
ext('79.20', 'setenta e nove reais e vinte centavos')
ext(0.1 + 0.2, 'trinta centavos')

// ---------- CPF / CNPJ ----------
conferir('CPF formatado', formatarDocumento('12345678901'), '123.456.789-01')
conferir('CNPJ formatado, mesmo digitado com pontos', formatarDocumento('12.345.678/0001-90'), '12.345.678/0001-90')
conferir('CNPJ sem pontos', formatarDocumento('12345678000190'), '12.345.678/0001-90')
conferir('outro formato fica como está', formatarDocumento(' RG 123 '), 'RG 123')

// ---------- o que falta ----------
const paga = { tipo: 'despesa', valor: '1234.50', vencimento: '2026-12-05', pago_em: '2026-12-08', descricao: 'Diária TESTE' }
const pode = { conta: paga, nome: 'Pedreiro TESTE', documento: '12345678901', referente: 'diárias' }
conferir('com tudo, pode gerar', faltaNoRecibo(pode), null)
conferir('conta em aberto não gera', faltaNoRecibo({ ...pode, conta: { ...paga, pago_em: null } }), 'Marque a conta como paga antes de gerar o recibo.')
conferir('receita não gera', faltaNoRecibo({ ...pode, conta: { ...paga, tipo: 'receita' } }), 'Recibo só para conta a pagar.')
conferir('sem CPF/CNPJ não gera', faltaNoRecibo({ ...pode, documento: ' ' }), 'Escreva o CPF ou CNPJ de quem recebeu.')
conferir('CPF com número faltando não gera', faltaNoRecibo({ ...pode, documento: '1234567890' }), 'O CPF tem 11 números e o CNPJ tem 14. Confira o que foi digitado.')
conferir('sem o referente não gera', faltaNoRecibo({ ...pode, referente: '  ' }), 'Escreva a que se refere o pagamento.')
conferir('botão só em conta a pagar paga', [temRecibo(paga), temRecibo({ ...paga, pago_em: null }), temRecibo({ ...paga, tipo: 'receita' })], [true, false, false])
conferir('tipo do documento', [tipoDocumento('123.456.789-01'), tipoDocumento('12345678000190'), tipoDocumento('RG 123')], ['CPF', 'CNPJ', null])
conferir('salva o CPF no cadastro quando mudou', documentoParaSalvar({ id: 1, nome: 'A', documento: null }, '12345678901'), { id: 1, nome: 'A', documento: '123.456.789-01' })
conferir('não salva quando é o mesmo', documentoParaSalvar({ id: 1, documento: '123.456.789-01' }, '12345678901'), null)
conferir('sem fornecedor ligado, nada a salvar', documentoParaSalvar(undefined, '12345678901'), null)
conferir('sem nome não gera', faltaNoRecibo({ ...pode, nome: '' }), 'Escreva o nome de quem recebeu.')

// ---------- texto ----------
const empresa = { nome: 'EMPRESA TESTE LTDA', documento: '11222333000181', cidade: 'Cidade Teste - SP' }
const t = textoDoRecibo({ ...pode, referente: 'diárias na obra Casa TESTE', empresa })
conferir('valor', t.valor, 'R$ 1.234,50')
conferir('parágrafo principal', t.paragrafos[0],
  'Eu, Pedreiro TESTE, CPF 123.456.789-01, declaro que recebi de EMPRESA TESTE LTDA, CNPJ 11.222.333/0001-81 a importância de R$ 1.234,50 (mil duzentos e trinta e quatro reais e cinquenta centavos), em 08/12/2026, referente a diárias na obra Casa TESTE.')
conferir('local e data por extenso', t.local, 'Cidade Teste - SP, 8 de dezembro de 2026.')
conferir('assinatura com CPF', t.assinatura, ['Pedreiro TESTE', 'CPF: 123.456.789-01'])
conferir('assinatura da empresa embaixo da linha', t.pagador, ['EMPRESA TESTE LTDA', 'CNPJ: 11.222.333/0001-81'])
conferir('dados da MPA preenchidos', [EMPRESA.nome, tipoDocumento(EMPRESA.documento), EMPRESA.cidade.length > 0], ['MPA BUILDING GESTÃO DE OBRAS', 'CNPJ', true])
conferir('assinatura com CNPJ', textoDoRecibo({ ...pode, documento: '12345678000190', referente: 'x', empresa }).assinatura[1], 'CNPJ: 12.345.678/0001-90')
conferir('sem CNPJ da empresa, só o nome', textoDoRecibo({ ...pode, referente: 'x', empresa: { nome: 'EMPRESA TESTE', documento: '', cidade: '' } }).paragrafos[0].includes('recebi de EMPRESA TESTE a importância'), true)
conferir('nome do arquivo sem caracteres proibidos', nomeDoArquivo('Fulano/TESTE: "x"', '2026-12-08'), 'Recibo - FulanoTESTE x - 2026-12-08.pdf')

// ---------- PDF ----------
conferir('largura do texto (Helvetica)', larguraTexto('Ab', 10), (667 + 556) / 100)
conferir('acento mede como a letra sem acento', larguraTexto('ã', 10), larguraTexto('a', 10))
const linhas = quebrarLinhas('uma frase comprida que precisa quebrar em mais de uma linha', 100, 12)
conferir('quebra em linhas que cabem', linhas.every((l) => larguraTexto(l, 12) <= 100) && linhas.length > 1, true)
conferir('quebra não perde palavra', linhas.join(' '), 'uma frase comprida que precisa quebrar em mais de uma linha')

const bytes = pdfDoRecibo({ ...pode, referente: 'diárias (obra) \\ TESTE — dezembro', empresa })
const txt = Array.from(bytes, (b) => String.fromCharCode(b)).join('')
conferir('começa e termina como PDF', [txt.startsWith('%PDF-1.4'), txt.trimEnd().endsWith('%%EOF')], [true, true])
// Cada posição da tabela xref tem que apontar exatamente para "N 0 obj".
const xref = Number(txt.match(/startxref\n(\d+)/)[1])
const posicoes = txt.slice(xref).match(/(\d{10}) 00000 n/g).map((l) => Number(l.slice(0, 10)))
conferir('xref aponta para cada objeto', posicoes.every((p, i) => txt.startsWith(`${i + 1} 0 obj`, p)), true)
const len = Number(txt.match(/\/Length (\d+)/)[1])
const ini = txt.indexOf('stream\n') + 7
conferir('tamanho do conteúdo bate', txt.slice(ini + len, ini + len + 10), '\nendstream')
conferir('acento vira um byte WinAnsi (á = 0xE1)', txt.includes('di\xe1rias'), true)
conferir('travessão vira 0x97', txt.includes('\x97'), true)
conferir('parênteses e barra escapados', txt.includes('\\(obra\\) \\\\ TESTE'), true)
conferir('nenhum byte acima de 255', bytes.every((b) => b <= 255), true)
conferir('letra fora da tabela vira ?', Array.from(montarPdf([{ tipo: 'texto', x: 0, y: 0, texto: '✓' }])).includes(63), true)
conferir('sem assinatura, sem imagem', txt.includes('/XObject'), false)

// ---------- Assinatura (imagem JPEG) ----------
// Um JPEG mínimo de mentira: só o cabeçalho que o PDF precisa ler (240 x 280 pixels, colorido).
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xc2, 0x00, 0x11, 0x08, 0x01, 0x18, 0x00, 0xf0, 0x03,
  0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9])
conferir('lê tamanho e cores do JPEG', infoJpeg(jpeg), { alturaPx: 280, larguraPx: 240, componentes: 3 })
conferir('o que não é JPEG dá null', infoJpeg(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), null)
const comImg = pdfDoRecibo({ ...pode, referente: 'x', empresa, assinatura: jpeg })
const ti = Array.from(comImg, (b) => String.fromCharCode(b)).join('')
const xi = Number(ti.match(/startxref\n(\d+)/)[1])
const pi = ti.slice(xi).match(/(\d{10}) 00000 n/g).map((l) => Number(l.slice(0, 10)))
conferir('com assinatura: 8 objetos e xref certa', [pi.length, pi.every((p, i) => ti.startsWith(`${i + 1} 0 obj`, p))], [8, true])
conferir('imagem ligada à página e desenhada', [ti.includes('/XObject << /Im1 8 0 R >>'), / cm \/Im1 Do Q/.test(ti)], [true, true])
conferir('imagem vai como JPEG, inteira', ti.includes(`/Width 240 /Height 280 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n${String.fromCharCode(...jpeg)}\nendstream`), true)
const img = itensDoRecibo(textoDoRecibo({ ...pode, referente: 'x', empresa }), { jpeg }).find((it) => it.tipo === 'imagem')
conferir('imagem mantém a proporção', Math.round((img.largura / img.altura) * 1000), Math.round((240 / 280) * 1000))
let erroImg = ''
try { montarPdf([{ tipo: 'imagem', x: 0, y: 0, largura: 1, altura: 1, jpeg: Uint8Array.from([1, 2, 3]) }]) } catch (e) { erroImg = e.message }
conferir('imagem que não é JPEG é recusada', erroImg, 'A imagem precisa ser JPEG colorido ou cinza.')

console.log(`${ok === tot ? '✓' : '✗'} recibo: ${ok}/${tot}`)
process.exit(ok === tot ? 0 : 1)
