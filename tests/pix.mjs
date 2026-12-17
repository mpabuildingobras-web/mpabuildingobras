// Pix da medição: o "copia e cola" precisa sair no formato do Banco Central, senão o banco recusa.
import { codigoPix, crc16, faltaNoPix, idDoPix, normalizarChave, textoPix } from '../src/lib/pix.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// CRC16-CCITT (0x1021, início 0xFFFF): o valor conhecido de "123456789" é 29B1.
conferir('CRC conhecido', crc16('123456789'), '29B1')

// Exemplo do manual do BR Code do Banco Central (chave aleatória, sem valor, id ***).
// O CRC do exemplo oficial (nome em minúsculas no manual) é 1D3D: a nossa conta bate.
conferir('CRC do exemplo do Banco Central',
  crc16('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304'), '1D3D')
// O app escreve o nome em maiúsculas (os bancos aceitam igual); o resto é campo a campo o do manual.
const manual = codigoPix({ chave: '123e4567-e12b-12d1-a456-426655440000', tipo: 'aleatoria', nome: 'Fulano de Tal', cidade: 'BRASILIA', id: '***' })
conferir('campos iguais ao exemplo do Banco Central',
  manual.slice(0, -4), '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304')

// Com valor e identificador: o CRC do fim confere com o resto.
const c = codigoPix({ chave: '61.776.826/0001-31', tipo: 'cnpj', nome: 'MPA Building Gestão de Obras Ltda', cidade: 'Campinas', valor: 1234.5, id: 'MPA-OBRA 12 / Medição 3' })
conferir('valor com 2 casas', c.includes('54071234.50'), true)
conferir('CNPJ só números', c.includes('011461776826000131'), true)
conferir('nome sem acento e no máximo 25', c.includes('5925MPA BUILDING GESTAO DE OB'), true)
conferir('cidade', c.includes('6008CAMPINAS'), true)
conferir('identificador só letras e números', c.includes('0517MPAOBRA12MEDICAO3'), true)
conferir('CRC confere', crc16(c.slice(0, -4)), c.slice(-4))
conferir('termina com 6304 + CRC', /6304[0-9A-F]{4}$/.test(c), true)

conferir('celular ganha +55', normalizarChave('(19) 97170-9759', 'celular'), '+5519971709759')
conferir('celular que já tem 55', normalizarChave('+55 19 97170-9759', 'celular'), '+5519971709759')
conferir('CPF só números', normalizarChave('123.456.789-09', 'cpf'), '12345678909')
conferir('e-mail minúsculo', normalizarChave(' Contato@MPA.com ', 'email'), 'contato@mpa.com')
conferir('texto sem acento', textoPix('São João & Cia', 25), 'SAO JOAO & CIA')
conferir('id vazio vira ***', idDoPix(''), '***')

conferir('falta tipo', faltaNoPix({ chave: 'x', nome: 'a', cidade: 'b' }), 'Escolha o tipo da chave.')
conferir('CNPJ curto', faltaNoPix({ chave: '123', tipo: 'cnpj', nome: 'a', cidade: 'b' }), 'O CNPJ tem 14 números. Confira.')
conferir('tudo certo', faltaNoPix({ chave: '61.776.826/0001-31', tipo: 'cnpj', nome: 'MPA', cidade: 'Campinas' }), null)

console.log(`${ok}/${tot} — pix`)
if (ok !== tot) process.exit(1)
