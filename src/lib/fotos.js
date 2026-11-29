// Fotos do diário: o celular tira foto de 3 a 8 MB; o app encolhe antes de enviar (lado maior
// 1600 px, WebP), e cada foto fica com uns 200 a 400 KB no armazenamento. A pasta é privada:
// a imagem só abre por um link temporário, para quem pode ver aquele diário.
export const LADO_MAIOR = 1600
export const QUALIDADE = 0.8
export const VALIDADE_DO_LINK = 60 * 60 // segundos (1 hora)
export const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

// Medida final mantendo a proporção. Foto pequena não cresce.
export function medidaEncolhida(largura, altura, max = LADO_MAIOR) {
  const maior = Math.max(largura, altura)
  if (!maior || maior <= max) return { largura, altura }
  const f = max / maior
  return { largura: Math.round(largura * f), altura: Math.round(altura * f) }
}

// Caminho no armazenamento: obra/diário/arquivo. O início (obra) é o que as regras do banco conferem.
export const caminhoDaFoto = (obraId, diarioId, nome, tipo = 'image/webp') =>
  `${obraId}/${diarioId}/${nome}.${tipo === 'image/jpeg' ? 'jpg' : 'webp'}`

export function problemaDaFoto(arquivo) {
  if (!arquivo) return 'Escolha uma foto.'
  if (arquivo.type && !arquivo.type.startsWith('image/')) return 'Este arquivo não é uma foto.'
  if (arquivo.size > 25 * 1024 * 1024) return 'Foto grande demais (mais de 25 MB).'
  return null
}

// Encolhe no próprio aparelho. Se o navegador não conseguir ler a foto, avisa em vez de mandar
// o arquivo gigante.
export async function encolherFoto(arquivo) {
  let imagem
  try {
    imagem = await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('Não deu para ler esta foto. Tente tirar de novo ou escolher outra.')
  }
  const { largura, altura } = medidaEncolhida(imagem.width, imagem.height)
  const tela = document.createElement('canvas')
  tela.width = largura
  tela.height = altura
  tela.getContext('2d').drawImage(imagem, 0, 0, largura, altura)
  imagem.close?.()
  const blob = await new Promise((ok) => tela.toBlob(ok, 'image/webp', QUALIDADE))
  if (blob && blob.type === 'image/webp') return blob
  // Navegador sem WebP (iPhone antigo): JPEG.
  const jpeg = await new Promise((ok) => tela.toBlob(ok, 'image/jpeg', QUALIDADE))
  if (!jpeg) throw new Error('Não deu para preparar a foto. Tente de novo.')
  return jpeg
}

// PDF (ou foto) da proposta de uma loja, nas Compras: até 25 MB.
export function problemaDoPdf(arquivo) {
  if (!arquivo) return 'Escolha o PDF da proposta.'
  const ok = arquivo.type === 'application/pdf' || (arquivo.type ?? '').startsWith('image/') || /\.pdf$/i.test(arquivo.name ?? '')
  if (!ok) return 'Use o PDF da proposta (ou uma foto dela).'
  if (arquivo.size > 25 * 1024 * 1024) return 'Arquivo grande demais (mais de 25 MB).'
  return null
}
export const extensaoDe = (arquivo) => (arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name ?? '') ? 'pdf' : arquivo.type === 'image/png' ? 'png' : arquivo.type === 'image/webp' ? 'webp' : 'jpg')
