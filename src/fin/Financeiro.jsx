// Financeiro da empresa (vindo do Gestão MPA antigo em 16/12/2026): contas a pagar e a receber,
// contas fixas, fluxo de caixa e cadastros. Só sócios (o banco confere: RLS sou_socio()).
// As telas vieram do app antigo quase sem mudança; as classes levam o prefixo "f-" e o estilo
// mora em fin.css, preso dentro de .f-raiz, para não se misturar com o resto do app.
import { DadosProvider, useDados } from './lib/DadosContext'
import { Contas } from './screens/contas'
import { Fluxo } from './screens/fluxo'
import { Cadastros } from './screens/cadastros'
import { VisaoFinanceira } from './screens/visao-financeira'
import { Topo } from './components'
import './fin.css'

// As telas antigas chamam goto('pagar'), goto('receber') e goto('fluxo').
const ROTA = { pagar: 'finPagar', receber: 'finReceber', fluxo: 'finFluxo', cadastros: 'finCadastros', inicio: 'finVisao' }

const quemSou = (nome) => (/^henrique/i.test(String(nome ?? '').trim()) ? 'henrique' : 'manu')

export function Financeiro({ tela, goto, usuario }) {
  return (
    <DadosProvider eu={quemSou(usuario?.nome)}>
      <div className="f-raiz">
        <Corpo tela={tela} goto={(t) => goto(ROTA[t] ?? t)} />
      </div>
    </DadosProvider>
  )
}

function Corpo({ tela, goto }) {
  const { dados, carregando, erro } = useDados()
  if (carregando) return <p className="f-vazio-linha" style={{ padding: 28 }}>Carregando…</p>
  if (erro || !dados) return <p className="f-erro-geral" style={{ margin: 28 }}>{erro ?? 'Não foi possível carregar.'}</p>
  switch (tela) {
    case 'finPagar': return <Contas key="pagar" tipo="despesa" />
    case 'finReceber': return <Contas key="receber" tipo="receita" />
    case 'finFluxo': return <Fluxo />
    case 'finCadastros': return <Cadastros />
    default:
      return (
        <>
          <Topo cor="#1F2329" icone="painel" titulo="Visão financeira" sub="Saldo, contas do mês e o que pede atenção" />
          <div className="f-conteudo">
            {dados.contas_bancarias.length === 0
              ? <p className="f-vazio-linha">Cadastre a conta bancária em Cadastros para ver o saldo.</p>
              : <VisaoFinanceira goto={goto} />}
          </div>
        </>
      )
  }
}
