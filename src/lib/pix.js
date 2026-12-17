// PIX DA MEDIÇÃO (17/12/2026, pedido da Manuela: "de maneira que seja gratuita").
// Monta o "Pix copia e cola" (o mesmo texto que vira QR Code) direto no app, sem banco nem
// serviço de pagamento no meio: é o Pix estático do Banco Central, com a chave da MPA e o valor da
// medição já preenchido. O cliente paga pelo app do banco dele. Não tem taxa.
// Formato: padrão EMV do Banco Central ("BR Code"). Cada campo é ID (2) + tamanho (2) + valor,
// e no fim vai o CRC16 (CCITT, 0x1021, começando em 0xFFFF) de tudo, incluindo "6304".

const campo = (id, valor) => `${id}${String(valor.length).padStart(2, '0')}${valor}`

// Tira acento e o que o BR Code não aceita no nome e na cidade; corta no tamanho máximo.
export function textoPix(texto, max) {
  return String(texto ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .\-&]/g, ' ').replace(/\s+/g, ' ').trim()
    .toUpperCase().slice(0, max).trim()
}

// Tipos de chave. A pessoa escolhe o tipo (CPF e celular têm os dois 11 números, não dá para adivinhar).
export const TIPOS_CHAVE = [
  { chave: 'cnpj', nome: 'CNPJ' }, { chave: 'cpf', nome: 'CPF' }, { chave: 'celular', nome: 'Celular' },
  { chave: 'email', nome: 'E-mail' }, { chave: 'aleatoria', nome: 'Chave aleatória' },
]

// A chave do jeito que o Banco Central espera: CPF/CNPJ só números, celular com +55, e-mail em minúsculas.
export function normalizarChave(chave, tipo) {
  const c = String(chave ?? '').trim()
  const dig = c.replace(/\D/g, '')
  if (tipo === 'cpf' || tipo === 'cnpj') return dig
  if (tipo === 'celular') return dig.startsWith('55') && dig.length >= 12 ? `+${dig}` : `+55${dig}`
  return c.toLowerCase()
}

export function faltaNoPix({ chave, tipo, nome, cidade }) {
  const c = String(chave ?? '').trim()
  const dig = c.replace(/\D/g, '')
  if (!TIPOS_CHAVE.some((t) => t.chave === tipo)) return 'Escolha o tipo da chave.'
  if (!c) return 'Escreva a chave Pix.'
  if (tipo === 'cnpj' && dig.length !== 14) return 'O CNPJ tem 14 números. Confira.'
  if (tipo === 'cpf' && dig.length !== 11) return 'O CPF tem 11 números. Confira.'
  if (tipo === 'celular' && ![10, 11, 12, 13].includes(dig.length)) return 'Escreva o celular com DDD, ex.: (19) 99999-9999.'
  if (tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return 'Esse e-mail não parece certo. Confira.'
  if (tipo === 'aleatoria' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) return 'A chave aleatória tem 32 letras e números com traços. Copie do app do banco.'
  if (!textoPix(nome, 25)) return 'Escreva o nome de quem recebe (como aparece no banco).'
  if (!textoPix(cidade, 15)) return 'Escreva a cidade.'
  return null
}

export function crc16(texto) {
  let crc = 0xffff
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

// Identificador que aparece no extrato do banco (até 25 letras/números). Ex.: "MPAOBRA12MED3".
export function idDoPix(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 25) || '***'
}

// O "Pix copia e cola". valor em reais (número). Sem valor, o cliente digita no banco.
export function codigoPix({ chave, tipo, nome, cidade, valor, id, mensagem }) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', normalizarChave(chave, tipo))
    + (mensagem ? campo('02', textoPix(mensagem, 40)) : '')
  const v = Number(valor)
  const corpo = campo('00', '01')
    + campo('26', conta)
    + campo('52', '0000')
    + campo('53', '986')
    + (v > 0 ? campo('54', v.toFixed(2)) : '')
    + campo('58', 'BR')
    + campo('59', textoPix(nome, 25))
    + campo('60', textoPix(cidade, 15))
    + campo('62', campo('05', idDoPix(id)))
    + '6304'
  return corpo + crc16(corpo)
}
