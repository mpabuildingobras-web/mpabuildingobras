// METAS E CAIXA (17/12/2026): a planilha "Metas e fluxo financeiro" da Manuela dentro do app.
// Três abas: Metas (com as dívidas), Fluxo de caixa (ano, previsto x real, gráfico) e Equilíbrio
// (quantas obras a MPA precisa). Tudo ligado ao Financeiro: custos fixos = contas fixas fora das
// obras; real = contas pagas; dívida paga = contas pagas ao contato do credor. Só sócios.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { COR_TIPO_LANCAMENTO, Campo, CartaoValor, Folha, Icon, Topo, useAviso, useOcupado } from '../components'
import { useDados } from '../lib/DadosContext'
import { ajustarMes, carregarMetas, excluirDivida, excluirEstimativa, excluirMeta, salvarDivida, salvarEstimativa, salvarMeta, salvarParametros } from '../lib/dados'
import { reais, valorDigitado, mostrarValor } from '../lib/formato'
import {
  PRAZOS, somaEstimativas, equilibrio, mediaReal, sugestaoCaixaSaudavel, fixosPorCategoria, fluxoDoAno, metasComSituacao, resumoDasMetas, situacaoDaDivida,
} from '../lib/metas'
import { Acoes } from './formularios'

const ABAS = [{ chave: 'metas', nome: 'Metas', icone: 'tarefa' }, { chave: 'fluxo', nome: 'Fluxo de caixa', icone: 'dinheiro' },
  { chave: 'equilibrio', nome: 'Equilíbrio', icone: 'painel' }]
const COR_SITUACAO_META = { 'Em andamento': '#C27C0E', 'Concluída': '#00A86B' }
const CLASSE_PRAZO = { 'Curto prazo': 'curto', 'Médio prazo': 'medio', 'Longo prazo': 'longo' }
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const rotuloX = (i, passo) => (passo < 36 ? MESES[i][0] : MESES[i])
const nomeMes = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]}/${mes.slice(2, 4)}`
const pct = (v) => `${(Math.round(v * 1000) / 10).toLocaleString('pt-BR')}%`
const num2 = (v) => (Math.round(v * 100) / 100).toLocaleString('pt-BR')
const num1 = (v) => (Math.round(v * 10) / 10).toLocaleString('pt-BR')

export function Metas() {
  const { dados, hoje } = useDados()
  const [aba, setAba] = useState('metas')
  const [m, setM] = useState(null)
  const [erro, setErro] = useState('')
  const [aviso, mostrar] = useAviso()
  const ler = useCallback(async () => {
    const r = await carregarMetas()
    if (r.erro) setErro(r.erro); else { setErro(''); setM(r.data) }
  }, [])
  useEffect(() => { ler() }, [ler])

  const dividas = useMemo(() => (m ? m.dividas.map((d) => situacaoDaDivida(d, dados.lancamentos)) : []), [m, dados.lancamentos])

  return (
    <>
      <Topo cor="#1F2329" icone="painel" titulo="Metas e caixa" sub="Metas da empresa, fluxo de caixa do ano e quantas obras a MPA precisa"
        abas={ABAS} aba={aba} onAba={setAba} />
      <div className="f-conteudo">
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        {!m && !erro && <p className="f-vazio-linha">Carregando…</p>}
        {m && aba === 'metas' && <AbaMetas m={m} dividas={dividas} recarregar={ler} aviso={mostrar} />}
        {m && aba === 'fluxo' && <AbaFluxo m={m} hoje={hoje} recarregar={ler} aviso={mostrar} />}
        {m && aba === 'equilibrio' && <AbaEquilibrio m={m} hoje={hoje} recarregar={ler} aviso={mostrar} />}
      </div>
      {aviso}
    </>
  )
}

// ---------------- Metas ----------------
function AbaMetas({ m, dividas, recarregar, aviso }) {
  const [folha, setFolha] = useState(null)
  const [, rodar] = useOcupado()
  const metas = metasComSituacao(m.metas, dividas)
  const r = resumoDasMetas(metas)
  const total = dividas.reduce((s, d) => ({ valor: s.valor + Number(d.valor_total), pago: s.pago + d.pago, falta: s.falta + d.falta }), { valor: 0, pago: 0, falta: 0 })
  const mudarSituacao = (meta, situacao) => rodar(async () => {
    const x = await salvarMeta({ ...meta, situacao })
    if (x.erro) aviso(x.erro); else { aviso('Meta atualizada.'); recarregar() }
  })
  const fechar = () => setFolha(null)
  const depois = () => { setFolha(null); recarregar() }

  return (
    <>
      <div className="mt-numeros">
        <Numero rotulo="Metas" valor={r.total} />
        <Numero rotulo="Concluídas" valor={r.concluidas} cor={COR_SITUACAO_META['Concluída']} />
        <Numero rotulo="Em andamento" valor={r.andamento} cor={COR_SITUACAO_META['Em andamento']} />
        <Numero rotulo="Concluído" valor={pct(r.pct)} barra={r.pct} />
      </div>

      <div className="mt-cab mt-cab-metas">
        <h3>Minhas metas</h3>
        <button className="f-btn f-prim" onClick={() => setFolha({ tipo: 'meta' })}><Icon nome="mais" tamanho={18} /> Nova meta</button>
      </div>
      {metas.length === 0 && <p className="f-vazio-linha">Nenhuma meta ainda. Toque em "Nova meta".</p>}
      <div className="mt-prazos">
        {PRAZOS.map((prazo) => {
          const doPrazo = metas.filter((x) => x.prazo === prazo)
          if (!doPrazo.length) return null
          const feitas = doPrazo.filter((x) => x.situacao === 'Concluída').length
          return (
            <section key={prazo} className={`mt-prazo mt-prazo-${CLASSE_PRAZO[prazo]}`}>
              <header className="mt-prazo-cab">
                <span className="mt-prazo-nome">{prazo}</span>
                <span className="mt-prazo-conta">{feitas} de {doPrazo.length} concluída{doPrazo.length === 1 ? '' : 's'}</span>
                <span className="mt-prazo-barra" aria-hidden="true"><i style={{ width: `${Math.round((feitas / doPrazo.length) * 100)}%` }} /></span>
              </header>
              {doPrazo.map((meta) => {
                const feita = meta.situacao === 'Concluída'
                return (
                  <div key={meta.id} className={`mt-meta${feita ? ' mt-feita' : ''}`}>
                    <button type="button" className={`mt-check${feita ? ' mt-on' : ''}`} disabled={meta.automatica}
                      role="checkbox" aria-checked={feita} aria-label={feita ? 'Concluída. Tocar desmarca' : 'Marcar como concluída'}
                      title={meta.automatica ? 'Conclui sozinha quando a dívida for quitada' : undefined}
                      onClick={() => mudarSituacao(meta, feita ? 'Em andamento' : 'Concluída')}>
                      {feita && <Icon nome="ok" tamanho={16} />}
                    </button>
                    <button className="mt-meta-texto" onClick={() => setFolha({ tipo: 'meta', item: m.metas.find((x) => x.id === meta.id) })}>
                      <strong>{meta.descricao}</strong>
                      <small>{[meta.ate && `Até: ${meta.ate}`, meta.automatica && 'conclui sozinha quando a dívida for quitada'].filter(Boolean).join(' · ')}</small>
                    </button>
                    <span className={`mt-selo${feita ? ' mt-selo-ok' : ''}`}>{feita ? 'Concluída' : 'Em andamento'}</span>
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>

      <section className="f-w mt-bloco">
        <div className="mt-cab">
          <h3>Dívidas a quitar</h3>
          <button className="f-btn" onClick={() => setFolha({ tipo: 'divida' })}><Icon nome="mais" tamanho={18} /> Nova dívida</button>
        </div>
        <p className="mt-explica">O que você pagar no Financeiro para o contato do credor entra sozinho em "Já pago".</p>
        {dividas.length === 0 ? <p className="f-vazio-linha">Nenhuma dívida cadastrada.</p> : (
          <div className="mt-rolar">
            <table className="mt-tabela">
              <thead><tr><th>Credor</th><th>Valor total</th><th>Já pago</th><th>Falta pagar</th><th>Quitado</th></tr></thead>
              <tbody>
                {dividas.map((d) => (
                  <tr key={d.id}>
                    <td><button className="f-abrir" onClick={() => setFolha({ tipo: 'divida', item: m.dividas.find((x) => x.id === d.id) })}>{d.credor}</button></td>
                    <td>{reais(d.valor_total)}</td>
                    <td>{reais(d.pago)}{d.noApp > 0 && <small className="mt-sub">{reais(d.noApp)} pelo Financeiro</small>}</td>
                    <td>{reais(d.falta)}</td>
                    <td><Barra valor={d.pct} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>Total</td><td>{reais(total.valor)}</td><td>{reais(total.pago)}</td><td>{reais(total.falta)}</td><td><Barra valor={total.valor ? total.pago / total.valor : 0} /></td></tr></tfoot>
            </table>
          </div>
        )}
      </section>

      {folha?.tipo === 'meta' && <FormMeta meta={folha.item} dividas={m.dividas} onFechar={fechar} onSalvou={depois} aviso={aviso} />}
      {folha?.tipo === 'divida' && <FormDivida divida={folha.item} onFechar={fechar} onSalvou={depois} aviso={aviso} />}
    </>
  )
}

function Numero({ rotulo, valor, cor, barra }) {
  return (
    <div className="f-w mt-numero" style={cor ? { '--c': cor } : undefined}>
      <span>{rotulo}</span>
      <strong>{valor}</strong>
      {barra !== undefined && <Barra valor={barra} />}
    </div>
  )
}

function Barra({ valor }) {
  return (
    <span className="mt-barra" role="img" aria-label={pct(valor)}>
      <span><i style={{ width: `${Math.round(Math.min(Math.max(valor, 0), 1) * 100)}%` }} /></span>
      <small>{pct(valor)}</small>
    </span>
  )
}

function useSalvarAqui(onSalvou, aviso) {
  const [ocupado, rodar] = useOcupado()
  const [erro, setErro] = useState('')
  const salvar = (acao, mensagem) => rodar(async () => {
    setErro('')
    const r = await acao()
    if (r?.erro) { setErro(r.erro); return }
    aviso(mensagem); onSalvou()
  })
  return { ocupado, erro, salvar }
}

function FormMeta({ meta, dividas, onFechar, onSalvou, aviso }) {
  const [x, setX] = useState(() => meta ? { ...meta, situacao: meta.situacao === 'Concluída' ? 'Concluída' : 'Em andamento' } : { descricao: '', prazo: 'Curto prazo', ate: '', situacao: 'Em andamento', divida_id: null })
  const { ocupado, erro, salvar } = useSalvarAqui(onSalvou, aviso)
  const enviar = (e) => { e.preventDefault(); salvar(() => salvarMeta({ ...x, divida_id: x.divida_id || null }), meta ? 'Meta salva.' : 'Meta criada.') }
  return (
    <Folha titulo={meta ? 'Editar meta' : 'Nova meta'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="Meta" cheio><input className="f-ipt" value={x.descricao} onChange={(e) => setX({ ...x, descricao: e.target.value })} placeholder="Ex.: contratar estagiário" /></Campo>
        <Campo rotulo="Prazo">
          <select className="f-ipt" value={x.prazo} onChange={(e) => setX({ ...x, prazo: e.target.value })}>{PRAZOS.map((p) => <option key={p}>{p}</option>)}</select>
        </Campo>
        <Campo rotulo="Até quando"><input className="f-ipt" value={x.ate ?? ''} onChange={(e) => setX({ ...x, ate: e.target.value })} placeholder="Ex.: 6 meses ou 15/01/2027" /></Campo>
        <Campo rotulo="Ligar a uma dívida" dica="Ligada, a meta se conclui sozinha quando a dívida for quitada.">
          <select className="f-ipt" value={x.divida_id ?? ''} onChange={(e) => setX({ ...x, divida_id: e.target.value || null })}>
            <option value="">Não ligar</option>
            {dividas.map((d) => <option key={d.id} value={d.id}>{d.credor}</option>)}
          </select>
        </Campo>
        {!x.divida_id && (
          <Campo rotulo="Situação" dica="O que não está concluído fica em andamento.">
            <label className="mt-check-linha">
              <input type="checkbox" checked={x.situacao === 'Concluída'} onChange={(e) => setX({ ...x, situacao: e.target.checked ? 'Concluída' : 'Em andamento' })} />
              Concluída
            </label>
          </Campo>
        )}
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} pergunta="Excluir esta meta? Não dá para desfazer."
          onExcluir={meta ? () => salvar(() => excluirMeta(meta.id), 'Meta excluída.') : null} />
      </form>
    </Folha>
  )
}

function FormDivida({ divida, onFechar, onSalvou, aviso }) {
  const { dados } = useDados()
  const [x, setX] = useState(() => divida ?? { credor: '', valor_total: '', pago_antes: 0, contato_id: null })
  const { ocupado, erro, salvar } = useSalvarAqui(onSalvou, aviso)
  const contatos = [...dados.contatos].sort((a, b) => a.nome.localeCompare(b.nome))
  const enviar = (e) => { e.preventDefault(); salvar(() => salvarDivida({ ...x, contato_id: x.contato_id || null }), divida ? 'Dívida salva.' : 'Dívida cadastrada.') }
  return (
    <Folha titulo={divida ? 'Editar dívida' : 'Nova dívida'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="Credor"><input className="f-ipt" value={x.credor} onChange={(e) => setX({ ...x, credor: e.target.value })} /></Campo>
        <Campo rotulo="Valor total"><CampoReais valor={x.valor_total} onMudar={(v) => setX({ ...x, valor_total: v })} /></Campo>
        <Campo rotulo="Já pago antes de usar o app" dica="O que pagou fora do Financeiro do app.">
          <CampoReais valor={x.pago_antes} onMudar={(v) => setX({ ...x, pago_antes: v })} />
        </Campo>
        <Campo rotulo="Contato no Financeiro" dica="As contas pagas para este contato contam como pagamento da dívida.">
          <select className="f-ipt" value={x.contato_id ?? ''} onChange={(e) => setX({ ...x, contato_id: e.target.value || null })}>
            <option value="">Nenhum (só o valor acima)</option>
            {contatos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </Campo>
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} pergunta="Excluir esta dívida? As metas ligadas a ela voltam a ser marcadas à mão."
          onExcluir={divida ? () => salvar(() => excluirDivida(divida.id), 'Dívida excluída.') : null} />
      </form>
    </Folha>
  )
}

// Valor em reais: digita do jeito de sempre, com ponto e vírgula; formata ao sair do campo.
function CampoReais({ valor, onMudar, rotulo }) {
  const [texto, setTexto] = useState(() => mostrarValor(valor))
  return (
    <input className="f-ipt" inputMode="decimal" aria-label={rotulo} value={texto}
      onChange={(e) => { setTexto(e.target.value); onMudar(valorDigitado(e.target.value)) }}
      onBlur={() => setTexto(mostrarValor(valorDigitado(texto)))} />
  )
}

// ---------------- Fluxo de caixa ----------------
const anoPadrao = (hoje) => Number(hoje.slice(0, 4)) + (hoje.slice(5, 7) === '12' ? 1 : 0)

function AbaFluxo({ m, hoje, recarregar, aviso }) {
  const { dados } = useDados()
  const [ano, setAno] = useState(() => anoPadrao(hoje))
  const f = fluxoDoAno(ano, { parametros: m.parametros, obras: m.obras, recorrencias: dados.recorrencias, centros: dados.centros_custo,
    lancamentos: dados.lancamentos, meses: m.meses, estimativas: m.estimativas }, hoje)
  const [, rodar] = useOcupado()
  const ajustar = (mes, valor) => rodar(async () => {
    const r = await ajustarMes(mes, valor)
    if (r.erro) aviso(r.erro); else { aviso(valor === '' ? 'Voltou para a conta automática.' : 'Obras ativas ajustadas.'); recarregar() }
  })
  const salvarSaldo = (v) => rodar(async () => {
    const r = await salvarParametros({ ...m.parametros, saldo_inicial: v })
    if (r.erro) aviso(r.erro); else { aviso('Saldo inicial salvo.'); recarregar() }
  })

  return (
    <>
      <div className="mt-ano">
        <button className="f-btn" onClick={() => setAno(ano - 1)} aria-label="Ano anterior">‹</button>
        <strong>{ano}</strong>
        <button className="f-btn" onClick={() => setAno(ano + 1)} aria-label="Próximo ano">›</button>
        <label className="mt-saldo">Caixa no início de {ano}
          <SaldoInicial key={m.parametros.saldo_inicial} valor={m.parametros.saldo_inicial} onSalvar={salvarSaldo} />
        </label>
      </div>
      <div className="f-widgets f-quatro">
        <CartaoValor cor="#1F2329" icone="dinheiro" rotulo={`Caixa no fim de ${ano}`} valor={f.caixaFim} alerta={f.caixaFim < 0} />
        <CartaoValor cor={f.resultadoAno < 0 ? '#E2445C' : '#00A86B'} icone="entrada" rotulo="Resultado do ano" valor={f.resultadoAno} alerta={f.resultadoAno < 0} />
        <CartaoValor cor="#E2445C" icone="saida" rotulo="Menor caixa do ano" valor={f.menorCaixa} alerta={f.menorCaixa < 0} />
        <div className="f-w f-num" style={{ '--c': '#579BFC' }}>
          <span className="f-ic"><Icon nome="cal" tamanho={18} /></span>
          <span className="f-r">Meses com valor real</span>
          <span className="f-n">{f.mesesComReal} de 12</span>
          <span className="f-r" style={{ fontSize: 12 }}>média de {num1(f.mediaAtivas)} obras ativas</span>
        </div>
      </div>

      <div className="mt-graficos">
        <section className="f-w">
          <h3>Caixa acumulado</h3>
          <GraficoCaixa linhas={f.linhas} />
        </section>
        <section className="f-w">
          <h3>Entradas e saídas por mês</h3>
          <GraficoBarras linhas={f.linhas} />
        </section>
      </div>

      <section className="f-w mt-bloco">
        <h3>Mês a mês</h3>
        <p className="mt-explica">Mês que já fechou usa o real (contas pagas no Financeiro). Mês de agora em diante usa o previsto pelo Equilíbrio.
          Obras ativas vêm das datas das obras; digite um número para ajustar um mês (apague para voltar ao automático).</p>
        <div className="mt-rolar">
          <table className="mt-tabela mt-fluxo">
            <thead>
              <tr><th>Mês</th><th>Obras ativas</th><th>Entradas previstas</th><th>Saídas previstas</th><th>Entradas reais</th><th>Saídas reais</th><th>Resultado</th><th>Caixa</th></tr>
            </thead>
            <tbody>
              {f.linhas.map((l) => (
                <tr key={l.mes} className={l.caixa < 0 ? 'mt-negativo' : undefined}>
                  <td><strong>{nomeMes(l.mes)}</strong>{l.usaReal && <small className="mt-sub">real</small>}</td>
                  <td><Ativas key={`${l.mes}-${l.ativas}-${l.manual}`} linha={l} onAjustar={ajustar} /></td>
                  <td>{reais(l.previsto.entradas)}</td>
                  <td title={`Obras ${reais(l.previsto.custoObras)} · Impostos ${reais(l.previsto.impostos)} · Fixos ${reais(l.previsto.fixos)}`}>{reais(l.previsto.saidas)}</td>
                  <td>{l.real ? reais(l.real.entradas) : '—'}</td>
                  <td>{l.real ? reais(l.real.saidas) : '—'}</td>
                  <td className={l.resultado < 0 ? 'f-c-red' : undefined}>{reais(l.resultado)}</td>
                  <td className={l.caixa < 0 ? 'f-c-red' : undefined}><strong>{reais(l.caixa)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function SaldoInicial({ valor, onSalvar }) {
  const [texto, setTexto] = useState(() => mostrarValor(valor))
  const sair = () => {
    const v = valorDigitado(texto)
    setTexto(mostrarValor(v === '' ? 0 : v))
    if ((v === '' ? 0 : v) !== Number(valor)) onSalvar(v === '' ? 0 : v)
  }
  return <input className="f-ipt" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} onBlur={sair}
    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
}

function Ativas({ linha, onAjustar }) {
  const [texto, setTexto] = useState(linha.manual ? String(linha.ativas).replace('.', ',') : '')
  const sair = () => {
    const t = texto.trim().replace(',', '.')
    const antes = linha.manual ? String(linha.ativas) : ''
    if (t !== antes) onAjustar(linha.mes, t)
  }
  return (
    <span className="mt-ativas">
      <input className="f-ipt" inputMode="decimal" aria-label={`Obras ativas em ${nomeMes(linha.mes)}`} value={texto}
        placeholder={String(linha.automatico)} onChange={(e) => setTexto(e.target.value)} onBlur={sair}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {linha.manual && <small>ajustado</small>}
    </span>
  )
}

// Desenho na largura real da caixa (o texto fica do mesmo tamanho no celular e no computador).
function useLargura() {
  const ref = useRef(null)
  const [L, setL] = useState(560)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const medir = () => setL(Math.max(260, Math.round(el.clientWidth)))
    medir()
    const obs = new ResizeObserver(medir)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return [ref, L]
}

const ALT = 220
const MG = { esq: 64, dir: 10, cima: 12, baixo: 26 }
const curto = (v) => {
  const a = Math.abs(v)
  const s = a >= 1e6 ? `${num1(a / 1e6)} mi` : a >= 1e3 ? `${Math.round(a / 1e3)} mil` : String(Math.round(a))
  return `${v < 0 ? '−' : ''}R$ ${s}`
}
function escala(valores) {
  const min = Math.min(0, ...valores)
  const max = Math.max(0, ...valores)
  const passo = Math.pow(10, Math.floor(Math.log10((max - min) / 4 || 1)))
  const p = [1, 2, 2.5, 5, 10].map((k) => k * passo).find((k) => (max - min) / k <= 5) ?? passo * 10
  const y0 = Math.floor(min / p) * p
  const y1 = Math.ceil(max / p) * p || p
  const marcas = []
  for (let v = y0; v <= y1 + p / 2; v += p) marcas.push(v)
  return { y0, y1, marcas }
}

function Eixos({ L, e, y }) {
  return e.marcas.map((v) => (
    <g key={v}>
      <line x1={MG.esq} x2={L - MG.dir} y1={y(v)} y2={y(v)} className={v === 0 ? 'mt-zero' : 'mt-grade'} />
      <text x={MG.esq - 8} y={y(v) + 4} textAnchor="end" className="mt-eixo">{curto(v)}</text>
    </g>
  ))
}

function GraficoCaixa({ linhas }) {
  const [ref, L] = useLargura()
  const [foco, setFoco] = useState(null)
  const e = escala(linhas.map((l) => l.caixa))
  const passo = (L - MG.esq - MG.dir) / linhas.length
  const x = (i) => MG.esq + passo * (i + 0.5)
  const y = (v) => MG.cima + (1 - (v - e.y0) / (e.y1 - e.y0)) * (ALT - MG.cima - MG.baixo)
  const d = linhas.map((l, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(l.caixa).toFixed(1)}`).join(' ')
  const f = foco !== null ? linhas[foco] : null
  return (
    <div ref={ref} className="mt-grafico">
      <svg width={L} height={ALT} role="img" aria-label="Caixa acumulado mês a mês">
        <Eixos L={L} e={e} y={y} />
        <path d={d} className="mt-linha" />
        {linhas.map((l, i) => (
          <g key={l.mes}>
            <circle cx={x(i)} cy={y(l.caixa)} r={foco === i ? 5 : 3.5} className={l.caixa < 0 ? 'mt-ponto mt-ponto-neg' : 'mt-ponto'} />
            <text x={x(i)} y={ALT - 8} textAnchor="middle" className="mt-eixo">{rotuloX(i, passo)}</text>
            <rect x={x(i) - passo / 2} y={0} width={passo} height={ALT} fill="transparent"
              onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)} onClick={() => setFoco(i)} />
          </g>
        ))}
      </svg>
      {f && <Dica x={x(foco)} L={L} titulo={nomeMes(f.mes)} itens={[['Caixa', f.caixa], ['Resultado do mês', f.resultado]]} />}
    </div>
  )
}

function GraficoBarras({ linhas }) {
  const [ref, L] = useLargura()
  const [foco, setFoco] = useState(null)
  const val = (l) => (l.usaReal ? { e: l.real.entradas, s: l.real.saidas } : { e: l.previsto.entradas, s: l.previsto.saidas })
  const e = escala(linhas.flatMap((l) => [val(l).e, val(l).s]))
  const passo = (L - MG.esq - MG.dir) / linhas.length
  const larg = Math.max(3, Math.min(14, passo / 2 - 4))
  const x = (i) => MG.esq + passo * (i + 0.5)
  const y = (v) => MG.cima + (1 - (v - e.y0) / (e.y1 - e.y0)) * (ALT - MG.cima - MG.baixo)
  const barra = (cx, v, cor, previsto) => {
    const topo = y(v); const base = y(0)
    return <rect x={cx} y={Math.min(topo, base)} width={larg} height={Math.max(Math.abs(base - topo), 1)} rx={2} fill={cor} opacity={previsto ? 0.45 : 1} />
  }
  const f = foco !== null ? linhas[foco] : null
  return (
    <div ref={ref} className="mt-grafico">
      <svg width={L} height={ALT} role="img" aria-label="Entradas e saídas mês a mês">
        <Eixos L={L} e={e} y={y} />
        {linhas.map((l, i) => (
          <g key={l.mes}>
            {barra(x(i) - larg - 1, val(l).e, COR_TIPO_LANCAMENTO.receita, !l.usaReal)}
            {barra(x(i) + 1, val(l).s, COR_TIPO_LANCAMENTO.despesa, !l.usaReal)}
            <text x={x(i)} y={ALT - 8} textAnchor="middle" className="mt-eixo">{rotuloX(i, passo)}</text>
            <rect x={x(i) - passo / 2} y={0} width={passo} height={ALT} fill="transparent"
              onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)} onClick={() => setFoco(i)} />
          </g>
        ))}
      </svg>
      <div className="mt-legenda">
        <span><i style={{ background: COR_TIPO_LANCAMENTO.receita }} />Entradas</span>
        <span><i style={{ background: COR_TIPO_LANCAMENTO.despesa }} />Saídas</span>
        <span><i className="mt-claro" />Mais claro = previsto</span>
      </div>
      {f && <Dica x={x(foco)} L={L} titulo={`${nomeMes(f.mes)} · ${f.usaReal ? 'real' : 'previsto'}`} itens={[['Entradas', val(f).e], ['Saídas', val(f).s]]} />}
    </div>
  )
}

function Dica({ x, L, titulo, itens }) {
  const esq = Math.min(Math.max(x - 85, 0), L - 170)
  return (
    <div className="mt-dica" style={{ left: esq }}>
      <strong>{titulo}</strong>
      {itens.map(([n, v]) => <span key={n}>{n}: <b className={v < 0 ? 'f-c-red' : undefined}>{reais(v)}</b></span>)}
    </div>
  )
}

// ---------------- Equilíbrio ----------------
// [campo, rótulo, tipo, dica]. tipo: 'reais', 'num' ou 'pct' (mostra 15,5 e grava 0.155).
const SECOES = [
  ['Mão de obra da obra média', [
    ['diaria', 'Diária média do diarista', 'reais'], ['dias_semana', 'Dias trabalhados por semana', 'num'],
    ['semanas_mes', 'Semanas por mês', 'num', 'Média de um mês: 4,33'], ['diaristas', 'Diaristas por obra', 'num'],
    ['duracao_meses', 'Duração média da obra (meses)', 'num'], ['empreitadas', 'Empreitadas na obra', 'reais', 'Total pago por empreitada (gesso, ar…)'],
    ['multiplicador', 'Multiplicador MPA sobre a mão de obra', 'num', 'TOTAL ENG. = TOTAL MO × este número'],
  ]],
  ['Receita e sobra da obra média', [
    ['materiais', 'Materiais via quadro de concorrência', 'reais', 'Só serve de base para o honorário'],
    ['honorario', 'Honorário de gestão (%)', 'pct'], ['outros_custos', 'Outros custos da obra (total)', 'reais', 'EPI, ferramentas, caçamba, limpeza'],
    ['imposto', 'Impostos sobre o faturamento (%)', 'pct', 'Confirmar com o contador'],
  ]],
  ['Meta de lucro e reserva', [
    ['lucro_desejado', 'Lucro mensal desejado', 'reais'], ['reserva_meses', 'Reserva de caixa (meses de custo fixo)', 'num'],
    ['capacidade', 'Capacidade hoje (obras ao mesmo tempo)', 'num'],
  ]],
]
const paraTela = (tipo, v) => (tipo === 'pct' ? String(Math.round(Number(v) * 10000) / 100).replace('.', ',')
  : tipo === 'reais' ? mostrarValor(v) : String(Number(v)).replace('.', ','))
const daTela = (tipo, t) => {
  if (tipo === 'reais') { const v = valorDigitado(t); return v === '' ? '' : v }
  const n = Number(String(t).trim().replace(/\./g, '').replace(',', '.'))
  if (String(t).trim() === '' || !Number.isFinite(n)) return ''
  return tipo === 'pct' ? n / 100 : n
}

function AbaEquilibrio({ m, hoje, recarregar, aviso }) {
  const { dados } = useDados()
  const mes = hoje.slice(0, 7)
  const [texto, setTexto] = useState(() => Object.fromEntries(SECOES.flatMap(([, cs]) => cs.map(([c, , t]) => [c, paraTela(t, m.parametros[c])]))))
  const [ocupado, rodar] = useOcupado()
  const [erro, setErro] = useState('')
  const tipos = Object.fromEntries(SECOES.flatMap(([, cs]) => cs.map(([c, , t]) => [c, t])))
  const p = { ...m.parametros, ...Object.fromEntries(Object.entries(texto).map(([c, t]) => [c, daTela(tipos[c], t)])) }
  const porCategoria = fixosPorCategoria(dados.recorrencias, dados.centros_custo, dados.categorias, mes, dados.lancamentos)
  const fixoContas = porCategoria.reduce((s, g) => s + g.total, 0)
  const estimado = somaEstimativas(m.estimativas)
  const fixo = fixoContas + estimado
  const [folhaEst, setFolhaEst] = useState(null)
  const e = equilibrio(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === '' ? 0 : v])), fixo)
  const mudou = Object.keys(texto).some((c) => p[c] !== Number(m.parametros[c]))
  const pNum = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === '' ? 0 : v]))
  const sug = sugestaoCaixaSaudavel(pNum, fixo)
  const real = mediaReal(m.obras, m.custosMO, m.diarios, m.equipe)
  const usar = (valores) => {
    setTexto({ ...texto, ...Object.fromEntries(Object.entries(valores).map(([c, v]) => [c, paraTela(tipos[c], Math.round(v * 100) / 100)])) })
    aviso('Número colocado. Confira e toque em "Salvar números".')
  }
  const salvar = () => rodar(async () => {
    setErro('')
    const r = await salvarParametros(p)
    if (r.erro) setErro(r.erro); else { aviso('Números salvos. O fluxo de caixa já usa os novos.'); recarregar() }
  })

  return (
    <>
      <div className="mt-numeros">
        <Numero rotulo="Custo fixo por mês" valor={reais(e.custoFixoMensal)} />
        <Numero rotulo="Sobra de cada obra por mês" valor={reais(e.sobraMes)} />
        <Numero rotulo="Obras para empatar" valor={num1(e.empatar)} />
        <Numero rotulo="Obras para caixa saudável" valor={num1(e.saudavel)} cor="#00A86B" />
      </div>
      <p className={`mt-situacao${e.faltamObras ? ' mt-falta' : ''}`}>
        {e.faltamObras === 0
          ? `✔ A capacidade de hoje (${num1(p.capacidade || 0)} obras) já atinge a meta de ${e.manter} obras ao mesmo tempo.`
          : `Faltam ${e.faltamObras} obra(s) ao mesmo tempo além da capacidade de hoje para chegar a ${e.manter}.`}
      </p>

      <div className="mt-equilibrio">
        <section className="f-w mt-bloco">
          {SECOES.map(([titulo, campos]) => (
            <div key={titulo} className="mt-secao">
              <h3>{titulo}</h3>
              <div className="mt-campos">
                {campos.map(([c, rot, , dica]) => (
                  <Campo key={c} rotulo={rot} dica={dica}>
                    <input className="f-ipt" inputMode="decimal" value={texto[c]} onChange={(ev) => setTexto({ ...texto, [c]: ev.target.value })} />
                  </Campo>
                ))}
              </div>
            </div>
          ))}
          {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
          <div className="mt-salvar">
            <button className="f-btn f-prim" onClick={salvar} disabled={ocupado || !mudou}>{ocupado ? 'Salvando…' : mudou ? 'Salvar números' : 'Salvo'}</button>
          </div>
        </section>

        <div className="mt-coluna">
          <section className="f-w mt-bloco mt-fixos">
            <h3>Custos fixos por mês</h3>
            <h4 className="mt-sub-tit">Despesas fixas do Financeiro <b>{reais(fixoContas)}</b></h4>
            <p className="mt-explica">As contas a pagar fixas deste mês (fora das obras). Para mudar, edite a conta em Financeiro › A pagar.</p>
            {porCategoria.length === 0 && <p className="f-vazio-linha">Nenhuma despesa fixa da empresa neste mês.</p>}
            {porCategoria.map((g) => (
              <details key={g.categoria} className="mt-cat">
                <summary><span>{g.categoria}</span><b>{reais(g.total)}</b></summary>
                {g.itens.map((r) => <Linha key={r.id} n={r.descricao} v={reais(r.valor)} />)}
              </details>
            ))}

            <h4 className="mt-sub-tit mt-est-cab">Estimativas (só para as metas) <b>{reais(estimado)}</b></h4>
            <p className="mt-explica">Custo que varia, como combustível: coloque uma média por mês. Não vira conta a pagar; continue lançando o gasto de verdade no Financeiro.</p>
            {m.estimativas.length === 0 && <p className="f-vazio-linha">Nenhuma estimativa.</p>}
            {m.estimativas.map((x) => (
              <button key={x.id} className="mt-est" onClick={() => setFolhaEst({ item: x })}>
                <span>{x.descricao}</span><b>{reais(x.valor_mensal)}</b>
              </button>
            ))}
            <button className="f-btn mt-est-novo" onClick={() => setFolhaEst({})}><Icon nome="mais" tamanho={18} /> Nova estimativa</button>
            <Linha n="Total por mês" v={reais(fixo)} forte />
          </section>
          {folhaEst && <FormEstimativa item={folhaEst.item} onFechar={() => setFolhaEst(null)}
            onSalvou={() => { setFolhaEst(null); recarregar() }} aviso={aviso} />}
          <section className="f-w mt-bloco mt-sugestao">
            <h3>Sugestão para caixa saudável</h3>
            {!sug || sug.moSaudavel == null ? <p className="f-vazio-linha">Preencha a capacidade, a duração e o multiplicador para ver a sugestão.</p> : (
              <>
                <p className="mt-explica">Com {num1(sug.capacidade)} obra(s) ao mesmo tempo, cada obra precisa ter no mínimo:</p>
                <Linha n="Mão de obra por obra (TOTAL MO)" v={reais(sug.moSaudavel)} forte />
                <p className={`mt-nota${e.totalMO >= sug.moSaudavel ? '' : ' mt-nota-falta'}`}>{e.totalMO >= sug.moSaudavel ? `A obra média de hoje (${reais(e.totalMO)}) já passa disso.` : `A obra média de hoje (${reais(e.totalMO)}) ainda está abaixo.`}</p>
                <Linha n="Diária mínima por diarista" v={reais(sug.diariaSaudavel ?? 0)} forte />
                <Linha n="Só para empatar" v={`${reais(sug.moEmpatar)} · diária ${reais(sug.diariaEmpatar ?? 0)}`} />
                <div className="mt-botoes">
                  <button className="f-btn" onClick={() => usar({ diaria: sug.diariaSaudavel ?? 0 })}>Usar esta diária</button>
                </div>
                {sug.multiplicadorSaudavel != null && (
                  <>
                    <p className="mt-explica" style={{ marginTop: 12 }}>Ou, mantendo a obra do tamanho de hoje, o multiplicador sobre a mão de obra precisa ser no mínimo:</p>
                    <Linha n="Multiplicador mínimo" v={num2(sug.multiplicadorSaudavel)} forte />
                    <div className="mt-botoes">
                      <button className="f-btn" onClick={() => usar({ multiplicador: sug.multiplicadorSaudavel })}>Usar este multiplicador</button>
                    </div>
                  </>
                )}
              </>
            )}
          </section>
          <section className="f-w mt-bloco">
            <h3>Média real das obras concluídas</h3>
            {real.obras === 0 ? (
              <p className="mt-explica">Ainda não há obra concluída com diário e mão de obra lançados. Quando houver, aparece aqui a média
                do que você realmente pagou (diária, diaristas por dia, dias por semana e duração), para trocar o chute pelo real.</p>
            ) : (
              <>
                <p className="mt-explica">De {real.obras} obra(s) concluída(s), pelos diários e pela mão de obra paga.</p>
                <Linha n="Diária real por diarista" v={reais(real.diaria)} />
                <Linha n="Diaristas por dia" v={num1(real.diaristas)} />
                <Linha n="Dias de obra por semana" v={num1(real.diasSemana)} />
                <Linha n="Duração (meses)" v={num1(real.duracao)} />
                <Linha n="Mão de obra paga por obra" v={reais(real.maoDeObra)} forte />
                <div className="mt-botoes">
                  <button className="f-btn" onClick={() => usar({ diaria: real.diaria, diaristas: real.diaristas, dias_semana: real.diasSemana, duracao_meses: real.duracao })}>Usar a média real</button>
                </div>
              </>
            )}
          </section>
          <section className="f-w mt-bloco">
            <h3>A obra média</h3>
            <Linha n="Custo dos diaristas na obra" v={reais(e.custoDiaristas)} />
            <Linha n="Mão de obra (TOTAL MO)" v={reais(e.totalMO)} />
            <Linha n="Mão de obra cobrada (TOTAL ENG.)" v={reais(e.totalENG)} />
            <Linha n="Honorários de gestão" v={reais(e.honorarios)} />
            <Linha n="Receita da MPA por obra" v={reais(e.receita)} forte />
            <Linha n="Impostos por obra" v={reais(e.impostos)} />
            <Linha n="Sobra por obra" v={`${reais(e.sobra)} · ${pct(e.sobraPct)}`} forte />
          </section>
          <section className="f-w mt-bloco">
            <h3>Resultado</h3>
            <Linha n="Obras a manter ao mesmo tempo" v={e.manter} forte />
            <Linha n="Obras novas a fechar por ano" v={e.obrasNovasAno} />
            <Linha n="Faturamento anual nessa meta" v={reais(e.faturamentoAnual)} />
            <Linha n="Reserva de caixa alvo" v={reais(e.reservaAlvo)} />
            <Linha n="Meses para formar a reserva" v={num1(e.mesesReserva)} />
          </section>
        </div>
      </div>
    </>
  )
}

function Linha({ n, v, forte }) {
  return <div className={`mt-linha-valor${forte ? ' mt-forte' : ''}`}><span>{n}</span><b>{v}</b></div>
}

function FormEstimativa({ item, onFechar, onSalvou, aviso }) {
  const [x, setX] = useState(() => item ?? { descricao: '', valor_mensal: '' })
  const { ocupado, erro, salvar } = useSalvarAqui(onSalvou, aviso)
  const enviar = (e) => { e.preventDefault(); salvar(() => salvarEstimativa(x), item ? 'Estimativa salva.' : 'Estimativa incluída.') }
  return (
    <Folha titulo={item ? 'Editar estimativa' : 'Nova estimativa'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="O que é"><input className="f-ipt" value={x.descricao} onChange={(e) => setX({ ...x, descricao: e.target.value })} placeholder="Ex.: Combustível" /></Campo>
        <Campo rotulo="Média por mês"><CampoReais valor={x.valor_mensal} onMudar={(v) => setX({ ...x, valor_mensal: v })} /></Campo>
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} pergunta="Excluir esta estimativa?"
          onExcluir={item ? () => salvar(() => excluirEstimativa(item.id), 'Estimativa excluída.') : null} />
      </form>
    </Folha>
  )
}
