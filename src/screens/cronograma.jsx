import { useEffect, useRef, useState } from 'react'
import { Carregando, Vazio, useAviso, useCarregar, useOcupado } from '../components'
import { HOJE, carregarCronograma, listarContratados, salvarDatasDoCronograma } from '../lib/dados'
import { calcularCascata, datasAutomaticas, prazoDaEtapa, problemaNasDatas, statusQueContam } from '../lib/cronograma'
import { ddmm, diasUteis } from '../lib/formato'

async function carregar() {
  const [cr, fu] = await Promise.all([carregarCronograma(), listarContratados()])
  return { data: { ...cr.data, contratados: fu.data }, erro: cr.erro ?? fu.erro }
}

// Duas abas: o cronograma (resumo + barras) e as Datas das etapas, onde a sócia põe o início e o término
// planejados de cada etapa e o dia em que terminou. Sem datas ainda, abre direto em Datas.
// Quem não é sócio (cliente e arquiteta, desde 30/11/2026) só vê: o gráfico e as datas planejadas
// e realizadas de cada etapa, sem editar nada e contando só os diários aprovados.
export function Cronograma({ goto, perfil = 'socio' }) {
  const socio = perfil === 'socio'
  const estado = useCarregar(carregar)
  const [aba, setAba] = useState(null)
  const semDatas = estado.data && estado.data.servicos.length > 0 && !estado.data.servicos.some((s) => s.termino_planejado)
  const abaAtual = aba ?? (socio && semDatas ? 'datas' : 'grafico')
  return (
    <Carregando estado={estado}>
      {estado.data && (
        <>
          {estado.data.servicos.length > 0 && (
            <div className="seg seg-2 crono-abas" aria-label="Ver">
              <button aria-pressed={abaAtual === 'grafico'} onClick={() => setAba('grafico')}>Cronograma</button>
              <button aria-pressed={abaAtual === 'datas'} onClick={() => setAba('datas')}>Datas das etapas</button>
            </div>
          )}
          {abaAtual === 'datas' && estado.data.servicos.length > 0
            ? (socio
              ? <DatasDasEtapas dados={estado.data} onSalvo={() => { estado.recarregar(); setAba('grafico') }} />
              : <DatasSoLeitura dados={estado.data} perfil={perfil} />)
            : <Gantt dados={estado.data} goto={goto} socio={socio} perfil={perfil} />}
        </>
      )}
    </Carregando>
  )
}

const COR_PRAZO = { 'No prazo': 'green', Antecipado: 'green', Atrasado: 'red', 'Vai atrasar': 'amber', 'Sem data': 'gray' }
export function TextoPrazo({ prazo }) {
  if (!prazo || prazo.situacao === 'Sem data') return <span className="tag gray">Sem data planejada</span>
  const d = prazo.dias ? ` ${diasUteis(prazo.dias)}` : ''
  const txt = prazo.situacao === 'Antecipado' ? `Antecipado${d}`
    : prazo.situacao === 'Atrasado' ? `${prazo.concluido ? 'Terminou atrasado' : 'Atrasado'}${d}`
    : prazo.situacao === 'Vai atrasar' ? `Vai atrasar${d}`
    : prazo.concluido ? 'Terminou no prazo' : 'No prazo'
  return <span className={`tag ${COR_PRAZO[prazo.situacao]}`}>{txt}</span>
}

// Para o cliente e a arquiteta: por etapa, o planejado (as datas da sócia; sem elas, a previsão)
// e o realizado (começou no primeiro diário aprovado com lançamento; terminou quando chegou a 100%,
// foi marcada "Etapa concluída" ou a sócia deu a data), com a situação do prazo.
function DatasSoLeitura({ dados, perfil }) {
  const { obra, servicos, execucoes } = dados
  const c = calcularCascata({ servicos, execucoes, obra, hoje: HOJE, contam: statusQueContam(perfil) })
  const frentes = []
  for (const l of c.linhas) {
    let f = frentes.find((x) => x.frente === l.frente)
    if (!f) { f = { frente: l.frente, itens: [] }; frentes.push(f) }
    f.itens.push(l)
  }
  const data = (d) => (d ? ddmm(d) : '—')
  return (
    <>
      <div className="page-title">
        <span className="label">Datas das etapas</span>
        <h1>Planejado e realizado</h1>
        <p>Entrega prevista para {ddmm(c.previsaoEntrega)}{c.previsaoEntrega !== obra.data_entrega ? ` (contratada para ${ddmm(obra.data_entrega)})` : ''}. O realizado sai dos diários aprovados.</p>
      </div>
      {frentes.map((f) => (
        <div key={f.frente} className="section">
          <div className="section-head"><span className="label">{f.frente || 'Sem frente'}</span></div>
          {f.itens.map((l) => {
            const planejado = l.termino_planejado ? [l.inicio_planejado, l.termino_planejado] : null
            return (
              <div key={l.id} className="panel etapa-datas">
                <div className="etapa-datas-topo">
                  <b>{l.nome}</b>
                  {l.prazo?.situacao !== 'Sem data' ? <TextoPrazo prazo={l.prazo} /> : <span className={`tag ${l.concluido ? 'green' : 'gray'}`}>{l.concluido ? 'Concluída' : l.inicioReal ? `${Math.round(l.pct * 100)}% feito` : 'Não começou'}</span>}
                </div>
                <div className="etapa-leitura">
                  <span className="label">{planejado ? 'Planejado' : 'Previsto'}</span>
                  <span className="num">{data(planejado ? planejado[0] : l.inicio)} a {data(planejado ? planejado[1] : l.termino)}</span>
                  <span className="label">Realizado</span>
                  <span className="num">
                    {!l.inicioReal ? 'ainda não começou' : l.terminoReal ? `${data(l.inicioReal)} a ${data(l.terminoReal)}` : `desde ${data(l.inicioReal)}, em andamento (${Math.round(l.pct * 100)}%)`}
                  </span>
                  {!l.concluido && planejado && (<><span className="label">Previsão atual</span><span className="num">{data(l.inicio)} a {data(l.termino)}</span></>)}
                </div>
              </div>
            )
          })}
        </div>
      ))}
    </>
  )
}

// A tabela prática: uma linha por etapa, três datas. "Preencher com o automático" põe nas etapas
// sem data o cálculo da cadeia (duração + de quem depende, a partir do início da obra).
function DatasDasEtapas({ dados, onSalvo }) {
  const { obra, servicos, execucoes } = dados
  // O que os diários já dizem: etapa que chegou a 100% tem a data em que chegou.
  const peloDiario = (() => {
    try {
      const c = calcularCascata({ servicos: servicos.map((s) => ({ ...s, concluido_em: null })), execucoes, obra, hoje: HOJE, contam: statusQueContam('socio') })
      return Object.fromEntries(c.linhas.map((l) => [l.id, l.terminoReal]))
    } catch { return {} }
  })()
  const inicial = () => Object.fromEntries(servicos.map((s) => [s.id, {
    inicio_planejado: s.inicio_planejado ?? '', termino_planejado: s.termino_planejado ?? '', concluido_em: s.concluido_em ?? '',
  }]))
  const [datas, setDatas] = useState(inicial)
  const [aviso, avisar] = useAviso()
  const [salvando, rodar] = useOcupado()
  const [erro, setErro] = useState('')

  const muda = (id, campo, valor) => setDatas((d) => {
    const s = servicos.find((x) => x.id === id)
    const novo = { ...d[id], [campo]: valor }
    // Mudou o início e o término está vazio: o término vem pela duração.
    if (campo === 'inicio_planejado' && valor && !d[id].termino_planejado && s?.duracao) {
      novo.termino_planejado = datasAutomaticas([{ ...s, deps: [] }], { data_inicio: valor })[s.id].termino
    }
    return { ...d, [id]: novo }
  })

  const preencher = () => {
    let auto
    try { auto = datasAutomaticas(servicos, obra) } catch (e) { setErro(e.message); return }
    let n = 0
    setDatas((d) => Object.fromEntries(Object.entries(d).map(([id, x]) => {
      if (x.inicio_planejado || x.termino_planejado || !auto[id]) return [id, x]
      n++
      return [id, { ...x, inicio_planejado: auto[id].inicio, termino_planejado: auto[id].termino }]
    })))
    setTimeout(() => avisar(n ? 'Datas preenchidas pelo automático. Ajuste o que precisar e salve.' : 'Todas as etapas já têm data.'), 0)
  }

  const alteradas = servicos.filter((s) => {
    const x = datas[s.id]
    return (x.inicio_planejado || null) !== (s.inicio_planejado ?? null) || (x.termino_planejado || null) !== (s.termino_planejado ?? null)
      || (x.concluido_em || null) !== (s.concluido_em ?? null)
  })

  const salvar = () => rodar(async () => {
    setErro('')
    const r = await salvarDatasDoCronograma(alteradas.map((s) => ({ id: s.id, nome: s.nome, ...datas[s.id] })))
    if (r.erro) { setErro(r.erro); return }
    avisar('Datas salvas.')
    onSalvo()
  })

  const frentes = []
  for (const s of servicos) {
    let f = frentes.find((x) => x.frente === s.frente)
    if (!f) { f = { frente: s.frente, itens: [] }; frentes.push(f) }
    f.itens.push(s)
  }

  return (
    <>
      <div className="page-title">
        <span className="label">Datas das etapas</span>
        <h1>Quando cada etapa começa e termina</h1>
        <p>Coloque o início e o término planejados. Quando a etapa acabar, marque o dia em "Terminou em": o app diz se foi no prazo, atrasado ou antecipado.</p>
      </div>
      <div className="section crono-acoes">
        <button className="btn" onClick={preencher} disabled={salvando}>Preencher vazias com o automático</button>
        <button className="btn btn-primary" onClick={salvar} disabled={salvando || alteradas.length === 0}>
          {salvando ? 'Salvando…' : alteradas.length ? `Salvar ${alteradas.length} etapa${alteradas.length > 1 ? 's' : ''}` : 'Nada para salvar'}
        </button>
      </div>
      {erro && <p className="acesso-erro" role="alert">{erro}</p>}
      {frentes.map((f) => (
        <div key={f.frente} className="section">
          <div className="section-head"><span className="label">{f.frente || 'Sem frente'}</span></div>
          {f.itens.map((s) => {
            const x = datas[s.id]
            const problema = problemaNasDatas(x, HOJE)
            const diario = peloDiario[s.id]
            const prazo = prazoDaEtapa({ planejado: x.termino_planejado || null, real: x.concluido_em || diario || null, hoje: HOJE })
            return (
              <div key={s.id} className="panel etapa-datas">
                <div className="etapa-datas-topo">
                  <span><b>{s.nome}</b><span className="label"> {diasUteis(s.duracao)}</span></span>
                  <TextoPrazo prazo={prazo} />
                </div>
                <div className="etapa-datas-campos">
                  <label><span className="label">Início planejado</span>
                    <input type="date" value={x.inicio_planejado} onChange={(e) => muda(s.id, 'inicio_planejado', e.target.value)} /></label>
                  <label><span className="label">Término planejado</span>
                    <input type="date" value={x.termino_planejado} onChange={(e) => muda(s.id, 'termino_planejado', e.target.value)} /></label>
                  <label><span className="label">Terminou em</span>
                    <span className="etapa-concluiu">
                      <input type="date" value={x.concluido_em} max={HOJE} onChange={(e) => muda(s.id, 'concluido_em', e.target.value)} />
                      {!x.concluido_em
                        ? <button type="button" className="btn-texto" onClick={() => muda(s.id, 'concluido_em', HOJE)}>Hoje</button>
                        : <button type="button" className="btn-texto" onClick={() => muda(s.id, 'concluido_em', '')}>Limpar</button>}
                    </span></label>
                </div>
                {!x.concluido_em && diario && (
                  <span className="label etapa-dica">Concluída pelo diário de {ddmm(diario)}.{' '}
                    <button type="button" className="btn-texto" onClick={() => muda(s.id, 'concluido_em', diario)}>Usar esta data</button></span>
                )}
                {problema && <span className="acesso-erro">{problema}</span>}
              </div>
            )
          })}
        </div>
      ))}
      <div className="section crono-acoes">
        <button className="btn btn-primary btn-block" onClick={salvar} disabled={salvando || alteradas.length === 0}>
          {salvando ? 'Salvando…' : alteradas.length ? `Salvar ${alteradas.length} etapa${alteradas.length > 1 ? 's' : ''}` : 'Nada para salvar'}
        </button>
      </div>
      {aviso}
    </>
  )
}

// Posição no eixo: dias corridos (cada dia vale o mesmo na régua).
const num = (iso) => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d) / 864e5 }
const iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10)
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// O anel de avanço (0 a 1). A cor diz a situação: verde terminou no prazo, vermelho atrasou.
function Anel({ pct, cor = 'ink', tamanho = 28, texto }) {
  const r = 15
  const volta = 2 * Math.PI * r
  return (
    <svg className={`anel anel-${cor}`} width={tamanho} height={tamanho} viewBox="0 0 36 36" aria-hidden="true">
      <circle className="anel-fundo" cx="18" cy="18" r={r} />
      {pct > 0 && <circle className="anel-feito" cx="18" cy="18" r={r} strokeDasharray={`${volta * Math.min(1, pct)} ${volta}`} transform="rotate(-90 18 18)" />}
      {texto && <text x="18" y="21.5" textAnchor="middle">{texto}</text>}
    </svg>
  )
}

const atrasou = (l) => l.prazo?.situacao === 'Atrasado' || l.prazo?.situacao === 'Vai atrasar'
const corDaEtapa = (l) => (atrasou(l) ? 'red' : l.concluido ? 'green' : 'ink')

// A linha curta embaixo do nome da etapa.
function resumoDaEtapa(l) {
  const p = l.prazo
  const dias = p?.dias ? ` ${diasUteis(p.dias)}` : ''
  if (l.concluido) {
    if (p?.situacao === 'Atrasado') return `terminou ${ddmm(l.terminoReal)}, atrasou${dias}`
    if (p?.situacao === 'Antecipado') return `terminou ${ddmm(l.terminoReal)}, adiantou${dias}`
    return `terminou ${ddmm(l.terminoReal)}${p?.situacao === 'No prazo' ? ', no prazo' : ''}`
  }
  if (p?.situacao === 'Atrasado') return `atrasada${dias}`
  if (l.inicioReal) return `${Math.round(l.pct * 100)}% · até ${ddmm(l.termino)}${p?.situacao === 'Vai atrasar' ? `, vai atrasar${dias}` : ''}`
  return `começa ${ddmm(l.inicio)}${p?.situacao === 'Vai atrasar' ? `, vai atrasar${dias}` : ''}`
}

// A régua das barras: do primeiro dia do mês do início até o fim do mês da última data.
// Usada aqui e nos cartões da tela inicial.
export function montarRegua({ obra, linhas, previsaoEntrega }) {
  const todas = [obra.data_inicio, obra.data_entrega, previsaoEntrega, HOJE,
    ...linhas.flatMap((l) => [l.inicio, l.termino, l.inicio_planejado, l.termino_planejado, l.inicioReal])].filter(Boolean)
  const menor = todas.reduce((a, b) => (a < b ? a : b))
  const maiorData = todas.reduce((a, b) => (a > b ? a : b))
  const ini = num(`${menor.slice(0, 7)}-01`)
  const [ua, um] = maiorData.slice(0, 7).split('-').map(Number)
  const fim = Date.UTC(ua, um, 1) / 864e5 // primeiro dia do mês seguinte
  const total = fim - ini
  const x = (d) => `${((num(d) - ini) / total) * 100}%`
  const larg = (a, b) => `${(Math.max(1, num(b) - num(a) + 1) / total) * 100}%`
  const meses = []
  for (let d = ini; d < fim;) {
    const t = iso(d)
    const [a, m] = t.split('-').map(Number)
    const prox = Date.UTC(a, m, 1) / 864e5
    meses.push({ key: t, left: x(t), width: `${((prox - d) / total) * 100}%`, txt: `${MESES[m - 1]}${m === 1 || d === ini ? ` ${String(a).slice(2)}` : ''}` })
    d = prox
  }
  return { x, larg, meses, ini, fim, hojeDentro: num(HOJE) >= ini && num(HOJE) < fim }
}

// Barras de uma etapa: planejado (claro), realizado (preto), atraso (vermelho), falta (tracejado).
function barrasDaEtapa(l, { x, larg }) {
  const temPlano = l.inicio_planejado && l.termino_planejado
  const out = []
  // Sem datas da sócia, a barra clara é a previsão da cadeia.
  if (temPlano) out.push(<i key="p" className="lt-b lt-plan" style={{ left: x(l.inicio_planejado), width: larg(l.inicio_planejado, l.termino_planejado) }} />)
  else out.push(<i key="p" className="lt-b lt-plan" style={{ left: x(l.inicio), width: larg(l.inicio, l.termino) }} />)
  // Realizado: do primeiro diário até o término real (ou até hoje, se está em andamento).
  // Etapa concluída sem lançamento no diário (a sócia deu a data): começa no início planejado.
  let comeco = l.inicioReal
  if (!comeco && l.terminoReal) {
    const base = l.inicio_planejado ?? l.inicio
    comeco = base && base <= l.terminoReal ? base : l.terminoReal
  }
  if (comeco) {
    const ate = l.terminoReal ?? (HOJE < comeco ? comeco : HOJE)
    const limite = temPlano ? l.termino_planejado : null
    if (limite && ate > limite) {
      if (comeco <= limite) out.push(<i key="r" className="lt-b lt-real" style={{ left: x(comeco), width: larg(comeco, limite) }} />)
      const de = comeco > limite ? comeco : iso(num(limite) + 1)
      out.push(<i key="a" className="lt-b lt-atraso" style={{ left: x(de), width: larg(de, ate) }} />)
    } else {
      out.push(<i key="r" className="lt-b lt-real" style={{ left: x(comeco), width: larg(comeco, ate) }} />)
    }
  }
  // O que falta (só com plano: sem plano, a barra clara já é a previsão).
  if (!l.concluido && temPlano) {
    const de = l.inicioReal ? iso(num(HOJE) + 1) : l.inicio
    if (de <= l.termino) out.push(<i key="f" className={`lt-b lt-falta${atrasou(l) ? ' red' : ''}`} style={{ left: x(de), width: larg(de, l.termino) }} />)
  }
  return out
}

export function CabecalhoMeses({ regua }) {
  return (
    <span className="lt-linha lt-cab">
      <span />
      <span className="lt-trilho lt-meses">
        {regua.meses.map((m) => <span key={m.key} style={{ left: m.left, width: m.width }}>{m.txt}</span>)}
      </span>
    </span>
  )
}

// Uma linha do cronograma. Com onClick vira botão; sem, é só leitura (dentro do cartão da tela inicial).
export function LinhaEtapa({ l, regua, sel = false, onClick }) {
  const Tag = onClick ? 'button' : 'span'
  return (
    <Tag type={onClick ? 'button' : undefined} className={`lt-linha${sel ? ' sel' : ''}${onClick ? '' : ' lt-so-ver'}`} onClick={onClick}
      aria-label={onClick ? `${l.nome}: ${resumoDaEtapa(l)}` : undefined}>
      <span className="lt-nome">
        <Anel pct={l.pct} cor={corDaEtapa(l)} />
        <span><b>{l.nome}</b><span className={`label${atrasou(l) ? ' c-red' : ''}`}>{resumoDaEtapa(l)}</span></span>
      </span>
      <span className="lt-trilho">
        {regua.meses.map((m) => <i key={m.key} className="lt-div" style={{ left: m.left }} />)}
        {barrasDaEtapa(l, regua)}
        {regua.hojeDentro && <i className="lt-hoje" style={{ left: regua.x(HOJE) }} />}
      </span>
    </Tag>
  )
}

export function LegendaCronograma() {
  return (
    <span className="lt-legenda">
      <span><i className="lt-lg lt-plan" />Planejado</span>
      <span><i className="lt-lg lt-real" />Realizado</span>
      <span><i className="lt-lg lt-falta" />Falta fazer</span>
      <span><i className="lt-lg lt-atraso" />Atraso</span>
      <span><i className="lt-lg lt-lg-hoje" />Hoje</span>
    </span>
  )
}

// ---------- Tabela com gráfico (08/12/2026) ----------
// No modelo que a sócia mandou: à esquerda a tabela (serviço, início, término, duração e %),
// à direita as barras no tempo. As frentes agrupam os serviços e abrem/fecham. A barra de cada
// serviço vai do início ao término planejados (sem datas da sócia, a previsão da cadeia) e se
// enche com o avanço: verde no prazo, vermelha quando atrasou. A linha fina embaixo é o que de
// fato aconteceu / a previsão atual, quando foge do planejado. A linha tracejada vermelha é hoje.
const PX_DIA = { meses: 5, semanas: 18 }
const dataIni = (l) => l.inicio_planejado ?? l.inicio
const dataFim = (l) => l.termino_planejado ?? l.termino
const menorData = (v) => v.filter(Boolean).reduce((a, b) => (a < b ? a : b), '9999-12-31')
const maiorData = (v) => v.filter(Boolean).reduce((a, b) => (a > b ? a : b), '0000-01-01')
const pctTexto = (p) => `${Math.round(p * 100)}%`

function TabelaGantt({ linhas, regua, sel, onEscolher, novo }) {
  const [zoom, setZoom] = useState('meses')
  const [fechadas, setFechadas] = useState([])
  const rolo = useRef(null)
  const px = PX_DIA[zoom]
  const largura = (regua.fim - regua.ini) * px
  const esq = (d) => (num(d) - regua.ini) * px
  const larg = (a, b) => Math.max(px, (num(b) - num(a) + 1) * px)

  // Abre mostrando hoje (um pouco à direita da coluna do serviço).
  useEffect(() => {
    if (rolo.current) rolo.current.scrollLeft = Math.max(0, (num(HOJE) - regua.ini) * px - 120)
  }, [zoom, px, regua.ini])

  const frentes = []
  for (const l of linhas) {
    let f = frentes.find((y) => y.frente === l.frente)
    if (!f) { f = { frente: l.frente, linhas: [] }; frentes.push(f) }
    f.linhas.push(l)
  }
  for (const f of frentes) {
    const peso = f.linhas.reduce((t, l) => t + (l.duracao || 1), 0)
    f.pct = f.linhas.reduce((t, l) => t + l.pct * (l.duracao || 1), 0) / (peso || 1)
    f.inicio = menorData(f.linhas.map(dataIni))
    f.termino = maiorData(f.linhas.map(dataFim))
    f.duracao = f.linhas.reduce((t, l) => t + (l.duracao || 0), 0)
    f.atrasada = f.linhas.some(atrasou)
  }
  const agrupar = frentes.length > 1 || (frentes[0] && frentes[0].frente)
  const alternar = (k) => setFechadas((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]))

  // Semanas: uma marca em cada segunda-feira.
  const semanas = []
  if (zoom === 'semanas') {
    for (let d = regua.ini; d < regua.fim; d++) if (new Date(d * 864e5).getUTCDay() === 1) semanas.push(iso(d))
  }
  const grade = (
    <>
      {regua.meses.map((m) => <i key={m.key} className="tg-div" style={{ left: esq(m.key) }} />)}
      {regua.hojeDentro && <i className="tg-hoje" style={{ left: esq(HOJE) }} />}
    </>
  )

  const barraServico = (l) => {
    const de = dataIni(l)
    const ate = dataFim(l)
    const cor = atrasou(l) ? 'red' : 'green'
    const out = [
      <i key="b" className={`tg-bar ${cor}`} style={{ left: esq(de), width: larg(de, ate) }}>
        <i className="tg-fill" style={{ width: `${Math.min(1, l.pct) * 100}%` }} />
      </i>,
      <span key="p" className="tg-pct" style={{ left: esq(ate) + px + 6 }}>{pctTexto(l.pct)}</span>,
    ]
    // O que aconteceu / a previsão atual, quando foge do planejado.
    const realDe = l.inicioReal ?? l.inicio
    const realAte = l.terminoReal ?? l.termino
    if (l.inicio_planejado && (realDe !== de || realAte !== ate)) {
      out.push(<i key="r" className={`tg-real${atrasou(l) ? ' red' : ''}`} style={{ left: esq(realDe), width: larg(realDe, realAte) }} />)
    }
    return out
  }

  return (
    <>
      <div className="tg-barra">
        <div className="seg seg-2 tg-zoom" aria-label="Escala">
          <button aria-pressed={zoom === 'meses'} onClick={() => setZoom('meses')}>Meses</button>
          <button aria-pressed={zoom === 'semanas'} onClick={() => setZoom('semanas')}>Semanas</button>
        </div>
        {agrupar && (
          <button className="btn" onClick={() => setFechadas(fechadas.length ? [] : frentes.map((f) => f.frente ?? '-'))}>
            {fechadas.length ? 'Abrir todas as frentes' : 'Fechar todas as frentes'}
          </button>
        )}
        {novo && <button className="btn btn-primary" onClick={novo}>+ Novo serviço</button>}
      </div>
      <div className="tg-legenda">
        <span><i className="tg-lg green"><i /></i>No prazo (cheio = avanço)</span>
        <span><i className="tg-lg red"><i /></i>Atrasado</span>
        <span><i className="tg-lg tg-lg-real" />Realizado / previsão atual</span>
        <span><i className="tg-lg tg-lg-hoje" />Hoje</span>
      </div>
      <div className="panel tg-caixa">
        <div className="tg-rolo" ref={rolo}>
          <div className="tg" style={{ '--tg-w': `${largura}px` }}>
            <div className="tg-l tg-cab">
              <span className="tg-c tg-nome">Serviço</span>
              <span className="tg-c">Início</span>
              <span className="tg-c">Término</span>
              <span className="tg-c tg-n">Dur.</span>
              <span className="tg-c tg-n">%</span>
              <span className="tg-tempo">
                {regua.meses.map((m) => <span key={m.key} className="tg-mes" style={{ left: esq(m.key) }}>{m.txt}</span>)}
                {semanas.map((d) => <span key={d} className="tg-sem" style={{ left: esq(d) }}>{d.slice(8)}</span>)}
                {regua.hojeDentro && <i className="tg-hoje" style={{ left: esq(HOJE) }} />}
              </span>
            </div>
            {frentes.map((f) => {
              const k = f.frente ?? '-'
              const aberta = !fechadas.includes(k)
              return (
                <div key={k} role="rowgroup">
                  {agrupar && (
                    <button type="button" className="tg-l tg-frente" aria-expanded={aberta} onClick={() => alternar(k)}>
                      <span className="tg-c tg-nome"><span className={`tg-seta${aberta ? ' aberta' : ''}`} aria-hidden="true">›</span>{f.frente || 'Sem frente'}
                        <span className="tg-sub num">{ddmm(f.inicio)} a {ddmm(f.termino)} · {pctTexto(f.pct)}</span></span>
                      <span className="tg-c num">{ddmm(f.inicio)}</span>
                      <span className="tg-c num">{ddmm(f.termino)}</span>
                      <span className="tg-c tg-n num">{f.duracao}d</span>
                      <span className={`tg-c tg-n num${f.atrasada ? ' c-red' : ''}`}>{pctTexto(f.pct)}</span>
                      <span className="tg-tempo">
                        {grade}
                        <i className="tg-resumo" style={{ left: esq(f.inicio), width: larg(f.inicio, f.termino) }} />
                      </span>
                    </button>
                  )}
                  {aberta && f.linhas.map((l) => (
                    <button key={l.id} type="button" className={`tg-l tg-serv${sel === l.id ? ' sel' : ''}`} onClick={() => onEscolher(l.id)}
                      aria-label={`${l.nome}: ${resumoDaEtapa(l)}`}>
                      <span className="tg-c tg-nome" title={l.nome}>
                        {atrasou(l) && <i className="tg-ponto" aria-hidden="true" />}{l.nome}
                        <span className="tg-sub num">{ddmm(dataIni(l))} a {ddmm(dataFim(l))} · {l.duracao}d</span>
                      </span>
                      <span className="tg-c num">{ddmm(dataIni(l))}</span>
                      <span className="tg-c num">{ddmm(dataFim(l))}</span>
                      <span className="tg-c tg-n num">{l.duracao}d</span>
                      <span className={`tg-c tg-n num${atrasou(l) ? ' c-red' : l.concluido ? ' c-green' : ''}`}>{pctTexto(l.pct)}</span>
                      <span className="tg-tempo">{grade}{barraServico(l)}</span>
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}

// O cronograma: no topo o resumo da obra (anel com o avanço geral, início, término previsto e
// situação); embaixo, uma linha por etapa com a barra clara do planejado e, sobre ela, a escura
// do realizado (o trecho depois do término planejado fica vermelho). O que ainda falta fazer
// aparece tracejado. Visual escolhido pela sócia em 30/11/2026 (mistura das opções A e G).
function Gantt({ dados, goto, socio = true, perfil = 'socio' }) {
  const { obra, servicos, execucoes, contratados } = dados
  const [sel, setSel] = useState(null)

  const temServicos = servicos.length > 0
  if (!temServicos) {
    return <Vazio icone="crono" titulo="Esta obra ainda não tem cronograma"
      texto={socio ? 'Cadastre as frentes e os serviços desta obra, com a duração e de quem cada um depende.' : 'O cronograma aparece aqui assim que a engenharia montar.'}
      botao={socio ? 'Cadastrar o primeiro serviço' : null} onBotao={() => goto('editarServico')} />
  }

  const c = calcularCascata({ servicos, execucoes, obra, hoje: HOJE, contam: statusQueContam(perfil) })
  const nome = (id) => contratados.find((f) => f.id === id)?.nome ?? '—'

  const r = montarRegua({ obra, linhas: c.linhas, previsaoEntrega: c.previsaoEntrega })

  // Avanço geral: média do avanço das etapas, pesada pela duração.
  const peso = c.linhas.reduce((t, l) => t + (l.duracao || 1), 0)
  const geral = c.linhas.reduce((t, l) => t + l.pct * (l.duracao || 1), 0) / (peso || 1)
  const atrasoObra = c.diasAtrasoEntrega

  const frentes = []
  for (const l of c.linhas) {
    let f = frentes.find((y) => y.frente === l.frente)
    if (!f) { f = { frente: l.frente, linhas: [] }; frentes.push(f) }
    f.linhas.push(l)
  }
  const s = c.linhas.find((l) => l.id === sel)

  return (
    <>
      <div className="section">
        <div className="panel lt-resumo">
          <Anel pct={geral} tamanho={72} texto={`${Math.round(geral * 100)}%`} cor={atrasoObra > 0 ? 'red' : 'ink'} />
          <div><span className="label">Início</span><b className="num">{ddmm(obra.data_inicio)}</b></div>
          <div><span className="label">Término previsto</span><b className="num">{ddmm(c.previsaoEntrega)}</b>
            {c.previsaoEntrega !== obra.data_entrega && <span className="label">contratado {ddmm(obra.data_entrega)}</span>}</div>
          <div><span className="label">Situação</span>
            <b className={atrasoObra > 0 ? 'c-red' : 'c-green'}>{atrasoObra > 0 ? `+${diasUteis(atrasoObra)}` : 'No prazo'}</b></div>
        </div>
      </div>
      <div className="section">
        <TabelaGantt linhas={c.linhas} regua={r} sel={sel} onEscolher={setSel}
          novo={socio ? () => goto('editarServico') : null} />
        <div className="panel gantt-info">
          {s ? (
            <>
              <span className="label">{[s.frente, socio && s.responsavel_id && nome(s.responsavel_id)].filter(Boolean).join(', ')}</span>
              <strong>{s.nome}</strong>
              <div className="gi-grid">
                <div><span className="label">Planejado</span><b className="num">{s.termino_planejado ? `${s.inicio_planejado ? ddmm(s.inicio_planejado) : '—'} a ${ddmm(s.termino_planejado)}` : '—'}</b></div>
                <div><span className="label">Realizado</span><b className="num">{!s.inicioReal ? 'não começou' : s.terminoReal ? `${ddmm(s.inicioReal)} a ${ddmm(s.terminoReal)}` : `desde ${ddmm(s.inicioReal)}`}</b></div>
                {!s.concluido && <div><span className="label">Previsão atual</span><b className={`num ${atrasou(s) ? 'c-red' : ''}`}>{ddmm(s.inicio)} a {ddmm(s.termino)}</b></div>}
                <div><span className="label">Avanço</span><b className="num">{Math.round(s.pct * 100)}%</b></div>
                {socio && <div><span className="label">Programar até</span><b className="num">{ddmm(s.limiteProgramar)}</b></div>}
                {socio && <div><span className="label">Limite de término</span><b className="num">{ddmm(s.limiteTermino)}</b></div>}
              </div>
              <TextoPrazo prazo={s.prazo} />
              {socio && <span className="label">Depende de: {s.deps.length ? s.deps.map((d) => c.linhas.find((y) => y.id === d)?.nome).join(', ') : 'ninguém (primeiro da cadeia)'}</span>}
              {socio && <button className="btn" onClick={() => goto('editarServico', { id: s.id })}>Editar serviço</button>}
            </>
          ) : (
            <>
              <span className="label">Toque numa etapa</span>
              <strong>para ver as datas planejadas e realizadas.</strong>
            </>
          )}
        </div>
      </div>
    </>
  )
}
