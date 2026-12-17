// PDF de uma página, com texto, linhas e imagens JPEG, escrito à mão (sem biblioteca: o projeto usa só o supabase-js).
// Fontes Helvetica e Helvetica-Bold, que todo leitor de PDF já tem; acentos pela tabela WinAnsi.
// Medidas em pontos (1 pt = 1/72 polegada). A4 = 595 x 842, com (0,0) no canto de baixo à esquerda.

export const A4 = { largura: 595, altura: 842 }

// Largura de cada letra da Helvetica, em milésimos do tamanho da fonte (tabela oficial da Adobe, do espaço ao ~).
const LARGURAS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667,
  778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]

// Letra acentuada mede como a letra sem acento ("ã" como "a"); o que não está na tabela conta como "o".
function larguraLetra(ch) {
  const base = ch.normalize('NFD')[0]
  const c = base.charCodeAt(0)
  return c >= 32 && c <= 126 ? LARGURAS[c - 32] : 556
}

// Largura do texto em pontos. A negrito é uns 6% mais larga.
export function larguraTexto(texto, tamanho, negrito = false) {
  let s = 0
  for (const ch of texto) s += larguraLetra(ch)
  return (s * tamanho * (negrito ? 1.06 : 1)) / 1000
}

// Quebra o texto em linhas que cabem em `largura` pontos.
export function quebrarLinhas(texto, largura, tamanho) {
  const linhas = []
  let atual = ''
  for (const palavra of String(texto).split(/\s+/).filter(Boolean)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra
    if (atual && larguraTexto(tentativa, tamanho) > largura) {
      linhas.push(atual)
      atual = palavra
    } else atual = tentativa
  }
  if (atual) linhas.push(atual)
  return linhas
}

// Letras fora do Latin-1 que a WinAnsi tem em outro código; o resto fora da tabela vira "?".
const WINANSI = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 }

// Texto do PDF entre parênteses: cada letra vira um byte, e ( ) \ ganham barra na frente.
function textoPdf(texto) {
  let s = ''
  for (const ch of String(texto).normalize('NFC')) {
    let c = WINANSI[ch] ?? ch.charCodeAt(0)
    if (c > 255) c = 63
    const letra = String.fromCharCode(c)
    s += letra === '(' || letra === ')' || letra === '\\' ? `\\${letra}` : letra
  }
  return `(${s})`
}

const n2 = (v) => Number(v.toFixed(2))

// Tamanho e cores de um JPEG, lidos do cabeçalho (marcador SOF). null se não for JPEG.
export function infoJpeg(bytes) {
  if (bytes?.[0] !== 0xff || bytes[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null
    const marca = bytes[i + 1]
    if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) {
      return { alturaPx: (bytes[i + 5] << 8) | bytes[i + 6], larguraPx: (bytes[i + 7] << 8) | bytes[i + 8], componentes: bytes[i + 9] }
    }
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3])
  }
  return null
}

const CORES = { 1: '/DeviceGray', 3: '/DeviceRGB' }

// O objeto da imagem: o JPEG vai como está (o PDF entende JPEG direto, pelo filtro DCTDecode).
function objetoImagem(jpeg) {
  const info = infoJpeg(jpeg)
  if (!info || !CORES[info.componentes]) throw new Error('A imagem precisa ser JPEG colorido ou cinza.')
  let dados = ''
  for (const b of jpeg) dados += String.fromCharCode(b)
  return `<< /Type /XObject /Subtype /Image /Width ${info.larguraPx} /Height ${info.alturaPx} /ColorSpace ${CORES[info.componentes]} ` +
    `/BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n${dados}\nendstream`
}

// Monta o PDF. `itens`:
//   { tipo: 'texto', x, y, texto, tamanho, negrito, alinhar: 'esq'|'dir'|'centro' }
//   { tipo: 'linha', x1, y1, x2, y2, espessura }
//   { tipo: 'imagem', x, y, largura, altura, jpeg }  (x, y = canto de baixo à esquerda; jpeg = Uint8Array)
// Devolve os bytes (Uint8Array).
export function montarPdf(itens, { titulo = '' } = {}) {
  const imagens = itens.filter((it) => it.tipo === 'imagem')
  const conteudo = itens.map((it) => {
    if (it.tipo === 'linha') return `${n2(it.espessura ?? 0.8)} w ${n2(it.x1)} ${n2(it.y1)} m ${n2(it.x2)} ${n2(it.y2)} l S`
    if (it.tipo === 'imagem') return `q ${n2(it.largura)} 0 0 ${n2(it.altura)} ${n2(it.x)} ${n2(it.y)} cm /Im${imagens.indexOf(it) + 1} Do Q`
    const tamanho = it.tamanho ?? 11
    const w = larguraTexto(it.texto, tamanho, it.negrito)
    const x = it.alinhar === 'dir' ? it.x - w : it.alinhar === 'centro' ? it.x - w / 2 : it.x
    return `BT /${it.negrito ? 'F2' : 'F1'} ${tamanho} Tf ${n2(x)} ${n2(it.y)} Td ${textoPdf(it.texto)} Tj ET`
  }).join('\n')

  // Objetos: 1 catálogo, 2 páginas, 3 página, 4 e 5 fontes, 6 conteúdo, 7 informações, do 8 em diante as imagens.
  const xobjetos = imagens.map((_, i) => `/Im${i + 1} ${i + 8} 0 R`).join(' ')
  const recursos = `/Font << /F1 4 0 R /F2 5 0 R >>${xobjetos ? ` /XObject << ${xobjetos} >>` : ''}`
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.largura} ${A4.altura}] /Resources << ${recursos} >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
    `<< /Title ${textoPdf(titulo)} /Producer (MPA Building Gestao) >>`,
    ...imagens.map((it) => objetoImagem(it.jpeg)),
  ]
  // Cada caractere aqui já é um byte (textoPdf e objetoImagem garantem), então posição em texto = posição em bytes.
  let pdf = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'
  const posicoes = []
  objetos.forEach((o, i) => {
    posicoes.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`
  pdf += posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF\n`

  const bytes = new Uint8Array(pdf.length)
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i)
  return bytes
}
