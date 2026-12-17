// Fluxo de caixa: saldo dia a dia de um mês (ou mês a mês), com o que já aconteceu e o previsto.
// As regras (em que dia cada conta mexe no caixa, fase de cada dia) ficam em lib/fluxo.js.
import { useState } from 'react'
import { COR_SALDO, COR_SALDO_PREVISTO, COR_TIPO_LANCAMENTO, CartaoValor, Grupo, Icon, Topo } from '../components'
import { GraficoSaldo } from '../components/grafico'
import { useDados } from '../lib/DadosContext'
import { mudarMes, nomeDoMes, rotuloData, ultimoDiaDoMes } from '../lib/datas'
import { saldoAtual } from '../lib/financeiro'
import { fluxoDiario, fluxoDoMes, fluxoMensal, primeiroNegativo, somarFluxo } from '../lib/fluxo'
import { reais } from '../lib/formato'
import { AlertaSaldo } from './visao-financeira'

const MESES_A_FRENTE = 5
const NOME_FASE_DIA = { realizado: 'Realizado', hoje: 'Hoje, com vencidas e o que vence hoje', previsto: 'Previsto' }
const NOME_FASE_MES = { realizado: 'Realizado', andamento: 'Em andamento', previsto: 'Previsto' }

const Valor = ({ v, tipo }) => (v ? <span style={{ color: COR_TIPO_LANCAMENTO[tipo] }}>{reais(v)}</span> : <span className="f-c-slate">—</span>)
const Saldo = ({ v }) => (v === null ? <span className="f-c-slate">—</span> : <b className={v < 0 ? 'f-c-red' : undefined}>{reais(v)}</b>)

export function Fluxo() {
  const { dados, hoje } = useDados()
  const [aba, setAba] = useState('')
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const conta = dados.contas_bancarias[0]
  if (!conta) return <Topo cor={COR_SALDO} icone="dinheiro" titulo="Fluxo de caixa" sub="Nenhuma conta bancária cadastrada." />

  const lanc = dados.lancamentos
  const saldo = saldoAtual(conta, lanc, hoje)
  const inicio = conta.saldo_em.slice(0, 7)
  const ultimo = mudarMes(hoje.slice(0, 7), MESES_A_FRENTE)
  const porMes = aba === 'mes'

  // Por dia: o mês escolhido. Por mês: do mês do saldo de partida até 5 meses à frente.
  const dias = porMes ? fluxoDiario(conta, lanc, `${inicio}-01`, ultimoDiaDoMes(ultimo), hoje) : fluxoDoMes(conta, lanc, mes, hoje)
  const total = somarFluxo(dias)
  const fim = dias.at(-1).saldo
  // Na tabela por dia só entram os dias com movimento, mais hoje.
  const linhas = dias.filter((d) => d.entradas || d.saidas || d.fase === 'hoje')
  const meses = porMes ? fluxoMensal(conta, lanc, inicio, ultimo, hoje) : []
  const nomeMes = nomeDoMes(mes)
  const periodo = porMes ? `${nomeDoMes(inicio)} a ${nomeDoMes(ultimo)}` : nomeMes

  return (
    <>
      <Topo cor={COR_SALDO} icone="dinheiro" titulo="Fluxo de caixa" sub={`${conta.nome} · saldo hoje ${reais(saldo)}`}
        abas={[{ chave: '', nome: 'Por dia' }, { chave: 'mes', nome: 'Por mês' }]} aba={aba} onAba={setAba} />
      {!porMes && (
        <div className="f-barra">
          <span className="f-mes-nav">
            <button className="f-btn-icone" onClick={() => setMes(mudarMes(mes, -1))} aria-label="Mês anterior"><Icon nome="voltar" tamanho={18} /></button>
            <b>{nomeMes}</b>
            <button className="f-btn-icone" onClick={() => setMes(mudarMes(mes, 1))} aria-label="Próximo mês"><Icon nome="seta" tamanho={18} /></button>
            {mes !== hoje.slice(0, 7) && <button className="f-btn f-btn-sm f-borda" onClick={() => setMes(hoje.slice(0, 7))}>Este mês</button>}
          </span>
        </div>
      )}
      <div className="f-conteudo">
        <AlertaSaldo negativo={primeiroNegativo(conta, lanc, hoje)} />
        <div className="f-widgets f-quatro">
          <CartaoValor cor={COR_SALDO} icone="dinheiro" rotulo="Saldo hoje" valor={saldo} alerta={saldo < 0} />
          <CartaoValor cor={COR_TIPO_LANCAMENTO.receita} icone="entrada" rotulo={`Entradas · ${periodo}`} valor={total.entradas} />
          <CartaoValor cor={COR_TIPO_LANCAMENTO.despesa} icone="saida" rotulo={`Saídas · ${periodo}`} valor={total.saidas} />
          <CartaoValor cor={COR_SALDO_PREVISTO} icone="cal" rotulo={`Saldo no fim · ${porMes ? nomeDoMes(ultimo) : nomeMes}`} valor={fim}
            alerta={fim !== null && fim < 0} detalhe={fim === null ? 'antes do saldo de partida' : undefined} />
        </div>

        <section className="f-w" style={{ marginTop: 12 }}>
          <h3>Saldo · {periodo}</h3>
          <GraficoSaldo dias={dias} />
        </section>

        <div style={{ marginTop: 16 }}>
          {porMes ? (
            <Grupo cor={COR_SALDO} nome="Mês a mês" info="saldo no fim de cada mês · contas fixas criadas até o mês que vem" cabecalho={['Mês', 'Entradas', 'Saídas', 'Saldo no fim', '']}>
              {meses.map((m) => (
                <tr key={m.mes} className={m.fase === 'previsto' ? 'f-previsto' : undefined}>
                  <td className="f-tit"><button className="f-abrir" onClick={() => { setMes(m.mes); setAba('') }}>{nomeDoMes(m.mes)}</button></td>
                  <td className="f-valor"><Valor v={m.entradas} tipo="receita" /></td>
                  <td className="f-valor"><Valor v={m.saidas} tipo="despesa" /></td>
                  <td className="f-valor"><Saldo v={m.saldo} /></td>
                  <td className="f-c-slate" title={m.semFixas ? 'As contas fixas deste mês ainda não foram criadas: o saldo sai melhor do que vai ser.' : undefined}>
                    {m.semFixas ? 'Sem contas fixas' : NOME_FASE_MES[m.fase]}
                  </td>
                </tr>
              ))}
            </Grupo>
          ) : linhas.length === 0 ? (
            <p className="f-vazio-linha">Nenhum movimento em {nomeMes}.</p>
          ) : (
            <Grupo cor={COR_SALDO} nome={`Dias com movimento em ${nomeMes}`} info="de hoje em diante, previsto" cabecalho={['Dia', 'Entradas', 'Saídas', 'Saldo no fim do dia', '']}>
              {linhas.map((d) => (
                <tr key={d.dia} className={d.fase === 'previsto' ? 'f-previsto' : undefined}>
                  <td className="f-tit"><span className={`f-data${d.fase === 'hoje' ? ' f-hoje' : ''}`}>{rotuloData(d.dia, hoje)}</span></td>
                  <td className="f-valor"><Valor v={d.entradas} tipo="receita" /></td>
                  <td className="f-valor"><Valor v={d.saidas} tipo="despesa" /></td>
                  <td className="f-valor"><Saldo v={d.saldo} /></td>
                  <td className="f-c-slate">{NOME_FASE_DIA[d.fase]}</td>
                </tr>
              ))}
            </Grupo>
          )}
        </div>
      </div>
    </>
  )
}
