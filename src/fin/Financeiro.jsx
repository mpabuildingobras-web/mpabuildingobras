// Financeiro da empresa (vindo do Gestão MPA antigo em 16/12/2026): contas a pagar e a receber,
// contas fixas, fluxo de caixa e cadastros. Só sócios (o banco confere: RLS sou_socio()).
// As telas vieram do app antigo quase sem mudança; as classes levam o prefixo "f-" e o estilo
// mora em fin.css, preso dentro de .f-raiz, para não se misturar com o resto do app.
import { DadosProvider, useDados } from './lib/DadosContext'
import { Contas } from './screens/contas'
import { Fluxo } from './screens/fluxo'
import { Cadastros } from './screens/cadastros'
import { VisaoFinanceira } from './screens/visao-financeira'
import { Funil } from './screens/funil'
import { Retornos } from './screens/retornos'
import { Tarefas } from './screens/tarefas'
import { Metas } from './screens/metas'
import { Topo } from './components'
import './fin.css'

// As telas antigas chamam goto('pagar'), goto('receber'), goto('funil')...
const ROTA = { pagar: 'finPagar', receber: 'finReceber', fluxo: 'finVisao', cadastros: 'finCadastros', inicio: 'finVisao',
  funil: 'comFunil', retornos: 'comRetornos', tarefas: 'agenda' }

// Uma tela só por assunto, com abas no topo (pedido da sócia em 17/12/2026).
const ABAS = {
  financeiro: [['finVisao', 'Visão geral'], ['finPagar', 'A pagar'], ['finReceber', 'A receber'], ['finCadastros', 'Cadastros']],
  comercial: [['comFunil', 'Clientes'], ['comRetornos', 'Retornos']],
}
const grupoDa = (tela) => Object.keys(ABAS).find((g) => ABAS[g].some(([t]) => t === tela))

const quemSou = (nome) => (/^henrique/i.test(String(nome ?? '').trim()) ? 'henrique' : 'manu')

export function Financeiro({ tela, goto, usuario }) {
  return (
    <DadosProvider eu={quemSou(usuario?.nome)}>
      <div className="f-raiz">
        {grupoDa(tela) && (
          <div className="f-abas fin-abas" role="tablist">
            {ABAS[grupoDa(tela)].map(([t, nome]) => (
              <button key={t} role="tab" aria-selected={t === tela} onClick={() => goto(t)}>{nome}</button>
            ))}
          </div>
        )}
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
    case 'comFunil': return <Funil />
    case 'comRetornos': return <Retornos />
    case 'agenda': return <Tarefas params={{}} />
    case 'metas': return <Metas />
    case 'finCadastros': return <Cadastros />
    default:
      return (
        <>
          <Topo cor="#1F2329" icone="painel" titulo="Financeiro" sub="Saldo, contas do mês e o que pede atenção" />
          <div className="f-conteudo">
            {dados.contas_bancarias.length === 0
              ? <p className="f-vazio-linha">Cadastre a conta bancária em Cadastros para ver o saldo.</p>
              : <VisaoFinanceira goto={goto} />}
          </div>
        </>
      )
  }
}
