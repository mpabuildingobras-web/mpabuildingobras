// Contas a pagar e Contas a receber: a mesma tela, muda só o tipo.
// Topo com o mês, três números (a vencer no mês, vencidas, pagas no mês), filtros e a lista.
import { useState } from 'react'
import { Busca, COR_SITUACAO_FIN, CartaoValor, COR_TIPO_LANCAMENTO, Grupo, Icon, Pill, Topo, Vazio, useAviso } from '../components'
import { useDados } from '../lib/DadosContext'
import { marcarPaga } from '../lib/dados'
import { ddmm, mudarMes, nomeDoMes, rotuloData } from '../lib/datas'
import { filtrarContas, nomeCentro, nomeSituacao, situacao, somarValores } from '../lib/financeiro'
import { plural, reais } from '../lib/formato'
import { fixaDaConta, nomeDeQuem, rotuloRepeticao } from '../lib/parcelas'
import { temRecibo } from '../lib/recibo'
import { FormConta, FormRecibo } from './formularios-fin'

const TEXTOS = {
  despesa: { titulo: 'Contas a pagar', nova: 'Nova despesa', acao: 'Pagar', feito: 'Conta paga.', desfeito: 'Pagamento desfeito.', pessoa: 'Fornecedor', aVencer: 'A pagar', pagas: 'Pago', icone: 'saida' },
  receita: { titulo: 'Contas a receber', nova: 'Nova receita', acao: 'Receber', feito: 'Recebimento registrado.', desfeito: 'Recebimento desfeito.', pessoa: 'Cliente', aVencer: 'A receber', pagas: 'Recebido', icone: 'entrada' },
}

export function Contas({ tipo }) {
  const { dados, hoje, recarregar } = useDados()
  const T = TEXTOS[tipo]
  const cor = COR_TIPO_LANCAMENTO[tipo]
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const [aba, setAba] = useState('')
  const [categoria, setCategoria] = useState('')
  const [centro, setCentro] = useState('')
  const [busca, setBusca] = useState('')
  const [folha, setFolha] = useState(null)
  const [aviso, mostrar] = useAviso()

  const quemDe = (l) => nomeDeQuem(l, dados)
  const filtro = { tipo, mes, busca, categoria_id: categoria, centro_id: centro, nomeContato: quemDe }
  const ver = (s) => filtrarContas(dados.lancamentos, { ...filtro, situacao: s }, hoje)
  const lista = ver(aba)
  const aVencer = somarValores(ver('aberto'))
  const vencidas = ver('vencido')
  const pagas = somarValores(ver('pago'))
  const totalLista = somarValores(lista)
  const nomeMes = nomeDoMes(mes)

  const categorias = dados.categorias.filter((c) => c.tipo === tipo).sort((a, b) => a.nome.localeCompare(b.nome))
  const categoriaDe = (l) => dados.categorias.find((c) => c.id === l.categoria_id)
  const centroDe = (l) => dados.centros_custo.find((c) => c.id === l.centro_id)

  const pagar = async (l) => {
    const r = await marcarPaga(l.id, l.pago_em ? null : hoje)
    if (r.erro) { mostrar(r.erro); return }
    recarregar()
    mostrar(l.pago_em ? T.desfeito : T.feito)
  }
  const trocaAba = (a) => setAba(aba === a ? '' : a)
  const abas = [
    { chave: '', nome: 'Todas' },
    { chave: 'aberto', nome: 'A vencer' },
    { chave: 'vencido', nome: 'Vencidas' },
    { chave: 'pago', nome: tipo === 'receita' ? 'Recebidas' : 'Pagas' },
  ]
  const titulos = {
    '': `Vencimento em ${nomeMes} e vencidas de antes`, aberto: `A vencer em ${nomeMes}`, vencido: 'Vencidas (todos os meses)', pago: `${T.pagas} em ${nomeMes}`,
  }

  return (
    <>
      <Topo cor={cor} icone={T.icone} titulo={T.titulo} abas={abas} aba={aba} onAba={setAba}
        sub={`${plural(lista.length, 'conta', 'contas')} · ${reais(totalLista)}`} />
      <div className="f-barra">
        <button className="f-btn f-prim" onClick={() => setFolha('nova')}><Icon nome="mais" tamanho={18} /> {T.nova}</button>
        {aba !== 'vencido' && (
          <span className="f-mes-nav">
            <button className="f-btn-icone" onClick={() => setMes(mudarMes(mes, -1))} aria-label="Mês anterior"><Icon nome="voltar" tamanho={18} /></button>
            <b>{nomeMes}</b>
            <button className="f-btn-icone" onClick={() => setMes(mudarMes(mes, 1))} aria-label="Próximo mês"><Icon nome="seta" tamanho={18} /></button>
            {mes !== hoje.slice(0, 7) && <button className="f-btn f-btn-sm f-borda" onClick={() => setMes(hoje.slice(0, 7))}>Este mês</button>}
          </span>
        )}
        <Busca valor={busca} onMudar={setBusca} texto={`Buscar descrição ou ${T.pessoa.toLowerCase()}`} />
        <select className="f-ipt f-filtro" value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria">
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <select className="f-ipt f-filtro" value={centro} onChange={(e) => setCentro(e.target.value)} aria-label="Centro de custo">
          <option value="">Todos os centros de custo</option>
          {dados.centros_custo.map((c) => <option key={c.id} value={c.id}>{nomeCentro(c)}</option>)}
        </select>
      </div>
      <div className="f-conteudo">
        <div className="f-widgets f-tres">
          <CartaoValor rotulo={`${T.aVencer} em ${nomeMes}`} valor={aVencer} cor={COR_SITUACAO_FIN.aberto} icone="cal" ativo={aba === 'aberto'} onClick={() => trocaAba('aberto')} />
          <CartaoValor rotulo="Vencidas" valor={somarValores(vencidas)} detalhe={vencidas.length ? plural(vencidas.length, 'conta', 'contas') : 'nenhuma'}
            alerta={vencidas.length > 0} cor={COR_SITUACAO_FIN.vencido} icone="alerta" ativo={aba === 'vencido'} onClick={() => trocaAba('vencido')} />
          <CartaoValor rotulo={`${T.pagas} em ${nomeMes}`} valor={pagas} cor={COR_SITUACAO_FIN.pago} icone="ok" ativo={aba === 'pago'} onClick={() => trocaAba('pago')} />
        </div>

        {lista.length === 0 ? (
          <Vazio icone={T.icone} titulo="Nenhuma conta aqui" texto="Troque o mês ou os filtros, ou lance uma conta nova."
            botao={`+ ${T.nova}`} onBotao={() => setFolha('nova')} />
        ) : (
          <Grupo cor={aba === 'vencido' ? COR_SITUACAO_FIN.vencido : cor} nome={titulos[aba]} info={`${plural(lista.length, 'conta', 'contas')} · ${reais(totalLista)}`}
            cabecalho={['Descrição', 'Vencimento', 'Valor', 'Situação', 'Categoria', 'Centro de custo', '']}
            rodape={<tr><td className="f-esq"><b>Total</b></td><td /><td className="f-valor"><b>{reais(totalLista)}</b></td><td colSpan={4} /></tr>}>
            {lista.map((l) => {
              const s = situacao(l, hoje)
              const quem = quemDe(l)
              return (
                <tr key={l.id} className={s === 'pago' ? 'f-paga' : undefined}>
                  <td className="f-tit">
                    <button className="f-abrir" onClick={() => setFolha({ conta: l })} title={l.descricao}>{l.descricao}</button>
                    {(quem || l.recorrencia_id) && (
                      <small className="f-c-slate f-sub-linha">
                        {[quem, rotuloRepeticao(l, fixaDaConta(l, dados.recorrencias))].filter(Boolean).join(' · ')}
                      </small>
                    )}
                  </td>
                  <td><span className={`f-data${s === 'vencido' ? ' f-atrasada' : l.vencimento === hoje ? ' f-hoje' : ''}`}>{rotuloData(l.vencimento, hoje)}</span></td>
                  <td className="f-valor">{reais(l.valor)}</td>
                  <td className="f-cel"><Pill cor={COR_SITUACAO_FIN[s]}>{s === 'pago' ? `${nomeSituacao(s, tipo)} ${ddmm(l.pago_em)}` : nomeSituacao(s, tipo)}</Pill></td>
                  <td className="f-esq f-c-slate">{categoriaDe(l)?.nome ?? '—'}</td>
                  <td className="f-esq f-c-slate">{nomeCentro(centroDe(l)) || '—'}</td>
                  <td className="f-acoes-linha">
                    {temRecibo(l) && (
                      <button className="f-btn f-btn-sm" onClick={() => setFolha({ recibo: l })} aria-label={`Recibo: ${l.descricao}`}>Recibo</button>
                    )}
                    <button className={`f-btn f-btn-sm${l.pago_em ? '' : ' f-borda'}`} onClick={() => pagar(l)}
                      aria-label={l.pago_em ? `Desfazer: ${l.descricao}` : `${T.acao}: ${l.descricao}`}>
                      {l.pago_em ? 'Desfazer' : T.acao}
                    </button>
                  </td>
                </tr>
              )
            })}
          </Grupo>
        )}
      </div>
      {folha === 'nova' && <FormConta tipo={tipo} onFechar={() => setFolha(null)} aviso={mostrar} />}
      {folha?.conta && <FormConta conta={folha.conta} tipo={tipo} onFechar={() => setFolha(null)} aviso={mostrar} />}
      {folha?.recibo && <FormRecibo conta={folha.recibo} onFechar={() => setFolha(null)} aviso={mostrar} />}
      {aviso}
    </>
  )
}
