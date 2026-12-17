// Em que pé está o aparelho, e a chave pública convertida para bytes.
import { chaveEmBytes, estaAdiado, situacaoAviso, voltaEm } from '../src/fin/lib/notificacoes.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const base = { suporta: true, ehIOS: false, instalado: false, permissao: 'default', inscrito: false }
conferir('iPhone no Safari pede para instalar', situacaoAviso({ ...base, ehIOS: true, suporta: false }), 'instalar')
conferir('iPhone instalado pode ligar', situacaoAviso({ ...base, ehIOS: true, instalado: true }), 'desligado')
conferir('Android sem instalar pode ligar', situacaoAviso(base), 'desligado')
conferir('navegador sem suporte', situacaoAviso({ ...base, suporta: false }), 'sem-suporte')
conferir('negou', situacaoAviso({ ...base, permissao: 'denied' }), 'bloqueado')
conferir('permitiu mas sem inscrição ainda', situacaoAviso({ ...base, permissao: 'granted' }), 'desligado')
conferir('ligado', situacaoAviso({ ...base, permissao: 'granted', inscrito: true }), 'ativo')

// 65 bytes, começando com 0x04 (formato de chave pública que o web push usa).
const chave = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'
const bytes = chaveEmBytes(chave)
conferir('chave vira 65 bytes', bytes.length, 65)
conferir('primeiro byte 0x04', bytes[0], 4)
conferir('sem sobra de "-" e "_"', Buffer.from(bytes).toString('base64url'), chave)

const agora = Date.UTC(2026, 11, 3)
conferir('adiado volta em 7 dias', (voltaEm(agora) - agora) / 86400000, 7)
conferir('dentro dos 7 dias continua escondido', estaAdiado(String(voltaEm(agora)), agora + 86400000), true)
conferir('depois dos 7 dias volta', estaAdiado(String(voltaEm(agora)), voltaEm(agora) + 1), false)
conferir('nunca adiou', estaAdiado(null, agora), false)

console.log(`notificacoes: ${ok}/${tot}`)
if (ok !== tot) process.exit(1)
