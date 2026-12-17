// Dinheiro: o jeito de mostrar e o campo que formata enquanto digita.
import { linkWhatsApp, mostrarValor, reais, valorDigitado } from '../src/fin/lib/formato.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}
const sem = (t) => t.replace(/\s/g, ' ') // o Intl usa espaço especial depois do R$

conferir('número inteiro é em reais', valorDigitado('450000'), 450000)
conferir('com ponto de milhar', valorDigitado('450.000'), 450000)
conferir('com vírgula nos centavos', valorDigitado('40.994,45'), 40994.45)
conferir('só vírgula', valorDigitado('40994,45'), 40994.45)
conferir('ponto como centavo', valorDigitado('40994.45'), 40994.45)
conferir('um número depois da vírgula', valorDigitado('1.200,5'), 1200.5)
conferir('editar sobre o texto formatado', valorDigitado('R$ 40.994,45'), 40994.45)
conferir('mostra como dinheiro', sem(mostrarValor(valorDigitado('40.994,45'))), 'R$ 40.994,45')
conferir('apagar tudo deixa vazio', valorDigitado('R$ '), '')
conferir('vírgula sozinha no fim (ainda digitando)', valorDigitado('450,'), 450)
conferir('vazio mostra vazio', mostrarValor(''), '')
conferir('do banco (número) mostra certo', sem(mostrarValor(450000)), 'R$ 450.000,00')
conferir('valor em texto do banco', sem(reais('1234.5')), 'R$ 1.234,50')
conferir('milhão', sem(reais(2300000)), 'R$ 2.300.000,00')

conferir('WhatsApp com DDD ganha o 55', linkWhatsApp('(11) 98811-2040'), 'https://wa.me/5511988112040')
conferir('WhatsApp que já tem 55 fica igual', linkWhatsApp('+55 11 98811-2040'), 'https://wa.me/5511988112040')
conferir('sem telefone, sem link', linkWhatsApp(''), null)

console.log(`${ok}/${tot} — formato`)
process.exit(ok === tot ? 0 : 1)
