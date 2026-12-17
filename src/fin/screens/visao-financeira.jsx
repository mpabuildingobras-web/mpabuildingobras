// Parte financeira da Visão geral: saldo, a pagar e a receber do mês, saldo previsto, alerta de saldo
// negativo, gráfico do saldo, realizado x previsto, o que precisa de atenção e os totais por categoria.
import { useState } from 'react'
import { COR_SALDO, COR_SALDO_PREVISTO, COR_SITUACAO_FIN, COR_TIPO_LANCAMENTO, CartaoValor, Escolha, Icon, Pill } from '../components'
import { GraficoSaldo } from '../components/grafico'
import { useDados } from '../lib/DadosContext'
import { dataBR, nomeDoMes, nomeSoDoMes, rotuloData, ultimoDiaDoMes } from '../lib/datas'
import { nomeSituacao, saldoAtual } from '../lib/financeiro'
import { nomeDeQuem } from '../lib/parcelas'
import {
  comPorcentagem, emAbertoAte, fluxoDoMes, porCategoria, precisaAtencao, primeiroNegativo, realizadoPrevisto, resumoVencidas, tituloAtencao,
} from '../lib/fluxo'
import { reais } from '../lib/formato'

// Aviso de que o saldo previsto fica negativo (Visão geral e Fluxo de caixa).
export function AlertaSaldo({ negativo, onVer }) {
  if (!negativo) return null
  return (
    <div className="f-alerta-saldo" role="status">
      <span className="f-ic"><Icon nome="alerta" tamanho={20} /></span>
      <p>
        <b>O saldo fica negativo em {dataBR(negativo.dia)}</b> ({reais(negativo.saldo)}), se tudo for pago e recebido na data.
        {negativo.menor < negativo.saldo && <> No pior dia, chega a {reais(negativo.menor)}.</>}
      </p>
      {onVer && <button className="f-btn f-borda" onClick={onVer}>Ver fluxo de caixa</button>}
    </div>
  )
}

// Uma linha do realizado x previsto: a faixa clara é o previsto, a cheia é o que já foi pago/recebido.
function Andamento({ nome, cor, realizado, previsto, maior }) {
  const pct = (v) => `${maior ? Math.min(100, (v / maior) * 100) : 0}%`
  return (
    <div className="f-andamento">
      <div className="f-a-topo"><span>{nome}</span><small className="f-c-slate"><b>{reais(realizado)}</b> de {reais(previsto)}</small></div>
      <div className="f-a-trilho">
        <i className="f-a-previsto" style={{ width: pct(previsto), background: cor }} />
        <i className="f-a-feito" style={{ width: pct(realizado), background: cor }} />
      </div>
    </div>
  )
}

// Lista por categoria, como no Falcon: nome, barra, % do total e valor; o total fica no topo.
function Categorias({ linhas: todas, cor, vazio }) {
  if (!todas.length) return <p className="f-vazio-linha">{vazio}</p>
  const { total, linhas } = comPorcentagem(todas)
  const maior = Math.max(...linhas.map((l) => l.valor)) || 1
  return (
    <>
      <p className="f-cat-total"><small className="f-c-slate">Total</small> <b>{reais(total)}</b></p>
      <div className="f-barras">
        {linhas.map((l) => (
          <div key={l.chave} className="f-br f-dinheiro f-cat" title={`${l.nome}: ${reais(l.valor)}`}>
            <span>{l.nome}</span>
            <span className="f-tr"><i style={{ width: `${(l.valor / maior) * 100}%`, background: cor }} /></span>
            <small className="f-c-slate f-pct">{l.pct}%</small>
            <b>{reais(l.valor)}</b>
          </div>
        ))}
      </div>
    </>
  )
}

const OPCOES_DESPESA = [{ chave: 'vencimento', nome: 'Vence no mês' }, { chave: 'pago_em', nome: 'Pago no mês' }]
const OPCOES_RECEITA = [{ chave: 'vencimento', nome: 'Vence no mês' }, { chave: 'pago_em', nome: 'Recebido no mês' }]

export function VisaoFinanceira({ goto }) {
  const { dados, hoje } = useDados()
  // Cada quadro tem a sua escolha: mudar as despesas não muda as receitas.
  const [despesasPor, setDespesasPor] = useState('vencimento')
  const [receitasPor, setReceitasPor] = useState('vencimento')
  const conta = dados.contas_bancarias[0]
  if (!conta) return null
  const mes = hoje.slice(0, 7)
  const fimDoMes = ultimoDiaDoMes(mes)
  const lanc = dados.lancamentos
  const saldo = saldoAtual(conta, lanc, hoje)
  const dias = fluxoDoMes(conta, lanc, mes, hoje)
  const saldoFim = dias.at(-1).saldo
  const rp = realizadoPrevisto(lanc, mes)
  const maior = Math.max(rp.receita.previsto, rp.despesa.previsto, rp.receita.realizado, rp.despesa.realizado)
  const atencao = precisaAtencao(lanc, hoje)
  const vencidas = resumoVencidas(lanc, hoje)
  const nomeMes = nomeDoMes(mes)
  const contato = (l) => nomeDeQuem(l, dados)

  return (
    <>
      <AlertaSaldo negativo={primeiroNegativo(conta, lanc, hoje)} onVer={() => goto('fluxo')} />
      <div className="f-widgets f-quatro">
        <CartaoValor cor={COR_SALDO} icone="dinheiro" rotulo={`Saldo hoje · ${conta.nome}`} valor={saldo} alerta={saldo < 0} onClick={() => goto('fluxo')} />
        <CartaoValor cor={COR_TIPO_LANCAMENTO.receita} icone="entrada" rotulo={`A receber até o fim de ${nomeSoDoMes(mes)}`}
          valor={emAbertoAte(lanc, 'receita', fimDoMes)} onClick={() => goto('receber')} />
        <CartaoValor cor={COR_TIPO_LANCAMENTO.despesa} icone="saida" rotulo={`A pagar até o fim de ${nomeSoDoMes(mes)}`}
          valor={emAbertoAte(lanc, 'despesa', fimDoMes)} onClick={() => goto('pagar')} />
        <CartaoValor cor={COR_SALDO_PREVISTO} icone="cal" rotulo="Saldo previsto no fim do mês" valor={saldoFim} alerta={saldoFim < 0}
          detalhe="se tudo for pago e recebido" onClick={() => goto('fluxo')} />
      </div>

      <div className="f-widgets">
        <section className="f-w f-span4">
          <h3>Saldo em {nomeMes} <button className="f-btn f-btn-sm" onClick={() => goto('fluxo')}>Fluxo de caixa</button></h3>
          <GraficoSaldo dias={dias} />
        </section>

        <section className="f-w f-span2">
          <h3>Realizado x previsto</h3>
          <p className="f-c-slate" style={{ margin: '-6px 0 14px', fontSize: 13 }}>{nomeMes}: o que já entrou e saiu, do total que vence no mês.</p>
          <Andamento nome="Receitas" cor={COR_TIPO_LANCAMENTO.receita} {...rp.receita} maior={maior} />
          <Andamento nome="Despesas" cor={COR_TIPO_LANCAMENTO.despesa} {...rp.despesa} maior={maior} />
        </section>

        <section className="f-w f-span2">
          <h3>Precisa de atenção <small className="f-c-slate" style={{ fontWeight: 400 }}>{tituloAtencao(atencao, hoje)}</small></h3>
          {atencao.length === 0 ? <p className="f-vazio-linha">Nada vencido nem vencendo nos próximos 3 dias.</p> : (
            <table className="f-mini f-agenda">
              <tbody>
                {atencao.slice(0, 8).map((l) => (
                  <tr key={l.id} className={l.situacao === 'vencido' ? 'f-linha-atrasada' : undefined}>
                    <td>
                      <button className="f-abrir" onClick={() => goto(l.tipo === 'receita' ? 'receber' : 'pagar')}>{l.descricao}</button><br />
                      <small><Icon nome={l.tipo === 'receita' ? 'entrada' : 'saida'} tamanho={12} /> {l.tipo === 'receita' ? 'Receber' : 'Pagar'}{contato(l) ? ` · ${contato(l)}` : ''}</small>
                    </td>
                    <td style={{ width: 112, textAlign: 'right' }}>
                      <b>{reais(l.valor)}</b><br />
                      {l.situacao === 'vencido'
                        ? <Pill cor={COR_SITUACAO_FIN.vencido}>{nomeSituacao('vencido', l.tipo)}</Pill>
                        : <span className={`f-data${l.vencimento === hoje ? ' f-hoje' : ''}`}>{rotuloData(l.vencimento, hoje)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {atencao.length > 8 && <p className="f-c-slate" style={{ fontSize: 13, margin: '8px 0 0' }}>E mais {atencao.length - 8}. Veja em Contas a pagar e a receber.</p>}
          {(vencidas.despesa.quantas > 0 || vencidas.receita.quantas > 0) && (
            <div className="f-atalhos-vencidas">
              {vencidas.despesa.quantas > 0 && (
                <button className="f-link" onClick={() => goto('pagar')}>{vencidas.despesa.quantas} a pagar · {reais(vencidas.despesa.valor)} →</button>
              )}
              {vencidas.receita.quantas > 0 && (
                <button className="f-link" onClick={() => goto('receber')}>{vencidas.receita.quantas} a receber · {reais(vencidas.receita.valor)} →</button>
              )}
            </div>
          )}
        </section>

        <section className="f-w f-span2">
          <h3>Despesas por categoria <small className="f-c-slate" style={{ fontWeight: 400 }}>{nomeMes}</small></h3>
          <Escolha rotulo="Despesas por" valor={despesasPor} onMudar={setDespesasPor} opcoes={OPCOES_DESPESA} />
          <Categorias linhas={porCategoria(lanc, dados.categorias, 'despesa', mes, 6, despesasPor)} cor={COR_TIPO_LANCAMENTO.despesa}
            vazio={despesasPor === 'pago_em' ? 'Nada pago neste mês ainda.' : 'Nenhuma despesa vence neste mês.'} />
        </section>

        <section className="f-w f-span2">
          <h3>Receitas por categoria <small className="f-c-slate" style={{ fontWeight: 400 }}>{nomeMes}</small></h3>
          <Escolha rotulo="Receitas por" valor={receitasPor} onMudar={setReceitasPor} opcoes={OPCOES_RECEITA} />
          <Categorias linhas={porCategoria(lanc, dados.categorias, 'receita', mes, 6, receitasPor)} cor={COR_TIPO_LANCAMENTO.receita}
            vazio={receitasPor === 'pago_em' ? 'Nada recebido neste mês ainda.' : 'Nenhuma receita vence neste mês.'} />
        </section>
      </div>
    </>
  )
}
