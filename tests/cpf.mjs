// Login por CPF. Errar aqui é deixar alguém sem conseguir entrar, ou dois CPFs virarem o mesmo login.
import { cpfDoEmail, cpfValido, emailDoCpf, formatarCpf, loginParaEmail, loginVisivel } from '../src/lib/cpf.js'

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

// CPFs fictícios, com dígitos válidos (gerados para teste).
conferir('CPF válido com pontos', cpfValido('529.982.247-25'), true)
conferir('CPF válido só números', cpfValido('11144477735'), true)
conferir('dígito verificador errado', cpfValido('529.982.247-24'), false)
conferir('números repetidos não valem', cpfValido('111.111.111-11'), false)
conferir('curto não vale', cpfValido('5299822472'), false)
conferir('vazio não vale', cpfValido(''), false)

conferir('formata com pontos e traço', formatarCpf('52998224725'), '529.982.247-25')
conferir('CPF vira e-mail de login', emailDoCpf('529.982.247-25'), '52998224725@cpf.mpabuilding.com.br')
conferir('e-mail de login volta a CPF', cpfDoEmail('52998224725@cpf.mpabuilding.com.br'), '52998224725')
conferir('e-mail comum não é CPF', cpfDoEmail('ana@exemplo.com'), null)
conferir('domínio parecido não engana', cpfDoEmail('52998224725@cpf.mpabuilding.com.br.outro.com'), null)

conferir('login digitado com CPF vira e-mail de login', loginParaEmail(' 529.982.247-25 '), '52998224725@cpf.mpabuilding.com.br')
conferir('login digitado com e-mail segue e-mail', loginParaEmail('ana@exemplo.com'), 'ana@exemplo.com')
conferir('CPF inválido não vira login', loginParaEmail('123'), null)

conferir('na lista aparece o CPF', loginVisivel('52998224725@cpf.mpabuilding.com.br'), 'CPF 529.982.247-25')
conferir('na lista aparece o e-mail de quem tem e-mail', loginVisivel('ana@exemplo.com'), 'ana@exemplo.com')

console.log(`${ok}/${tot} — cpf`)
process.exit(ok === tot ? 0 : 1)
