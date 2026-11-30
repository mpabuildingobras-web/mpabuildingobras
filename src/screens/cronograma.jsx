import { useEffect, useRef, useState } from 'react'
import { Carregando, Vazio, useAviso, useCarregar, useOcupado } from '../components'
import { HOJE, carregarCronograma, listarContratados, salvarDatasDoCronograma } from '../lib/dados'
import { calcularCascata, datasAutomaticas, prazoDaEtapa, problemaNasDatas, statusQueContam } from '../lib/cronograma'
import { ddmm, diasUteis } from '../lib/formato'

async function carregar() {
  const [cr, fu] = await Promise.all([carregarCronograma(), listarContratados()])
  return { data: { ...cr.data, contratados: fu.data }, erro: cr.erro ?? fu.erro }
}

// Duas abas: o gráfico (Gantt) e as Datas das etapas, onde a sócia põe o início e o término
// planejados de cada etapa e o dia em que terminou. Sem datas ainda, abre direto em Datas.
// Quem não é sócio (cliente e arquiteta, desde 30/11/2026) só vê: o gráfico e as datas planejadas
// e realizadas de cada etapa, sem editar nada e contando só os diários aprovados.
export function Cronograma({ goto, perfil = 'socio' }) {
  const socio = perfil === 'socio'
  const estado = useCarregar(carregar)
  const [aba, setAba] = useState(null)
  const semDatas = estado.data && estado.data.servicos.length > 0 && !estado.data.servicos.some((s) => s.termino_planejado)
  const abaAtual = aba ?? (!socio || semDatas ? 'datas' : 'grafico')
  return (
    <Carregando estado={estado}>
      {estado.data && (
        <>
          {estado.data.servicos.length > 0 && (
            <div className="seg seg-2 crono-abas" aria-label="Ver">
              <button aria-pressed={abaAtual === 'grafico'} onClick={() => setAba('grafico')}>Gráfico</button>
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

// Posição no eixo: dias corridos desde a segunda-feira da semana de início da obra.
const num = (iso) => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d) / 864e5 }
const iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10)

function Gantt({ dados, goto, socio = true, perfil = 'socio' }) {
  const { obra, servicos, execucoes, contratados } = dados
  const [dw, setDw] = useState(20)
  const [sel, setSel] = useState(null)
  const rolagem = useRef(null)

  const temServicos = servicos.length > 0
  const c = temServicos ? calcularCascata({ servicos, execucoes, obra, hoje: HOJE, contam: statusQueContam(perfil) }) : null

  const inicio = (() => { const n = num(obra.data_inicio); const sem = new Date(n * 864e5).getUTCDay(); return n - ((sem + 6) % 7) })()
  const fimDatas = c ? [c.previsaoEntrega, obra.data_entrega] : [obra.data_entrega]
  const dias = Math.ceil((Math.max(...fimDatas.map(num)) + 8 - inicio) / 7) * 7
  const idx = (d) => num(d) - inicio

  useEffect(() => {
    const el = rolagem.current
    if (!el) return
    const lw = el.querySelector('.g-label')?.offsetWidth ?? 140
    el.scrollLeft = Math.max(0, idx(HOJE) * dw - (el.clientWidth - lw) / 3)
  }, [dw])

  if (!temServicos) {
    return <Vazio icone="crono" titulo="Esta obra ainda não tem cronograma"
      texto={socio ? 'Cadastre as frentes e os serviços desta obra, com a duração e de quem cada um depende.' : 'O cronograma aparece aqui assim que a engenharia montar.'}
      botao={socio ? 'Cadastrar o primeiro serviço' : null} onBotao={() => goto('editarServico')} />
  }

  const nome = (id) => contratados.find((f) => f.id === id)?.nome ?? '—'
  const semanas = []
  const diasCab = []
  for (let i = 0; i < dias; i++) {
    const d = iso(inicio + i)
    const sem = new Date((inicio + i) * 864e5).getUTCDay()
    if (i % 7 === 0) semanas.push(<div key={i} className="g-sem" style={{ '--s': i }}>{ddmm(d)}</div>)
    diasCab.push(<div key={i} className={`g-dia${sem % 6 === 0 ? ' fds' : ''}`} style={{ '--s': i }}>{Number(d.slice(8))}</div>)
  }
  const fds = Array.from({ length: dias / 7 }, (_, k) => <div key={k} className="g-fds" style={{ '--s': k * 7 + 5 }} />)

  const frentes = []
  for (const l of c.linhas) {
    let f = frentes.find((x) => x.frente === l.frente)
    if (!f) { f = { frente: l.frente, linhas: [] }; frentes.push(f) }
    f.linhas.push(l)
  }
  const s = c.linhas.find((l) => l.id === sel)

  return (
    <>
      <div className="page-title">
        <span className="label">Cadeia de serviços</span>
        <h1>Previsão {ddmm(c.previsaoEntrega)}, contratada {ddmm(obra.data_entrega)}</h1>
        <p>Cada serviço só começa quando o anterior termina. Se um atrasar, as barras seguintes andam juntas.</p>
      </div>
      <div className="section">
        <div className="gantt-tools">
          <div className="seg seg-2" aria-label="Escala">
            <button aria-pressed={dw === 11} onClick={() => setDw(11)}>Compacto</button>
            <button aria-pressed={dw === 20} onClick={() => setDw(20)}>Detalhado</button>
          </div>
          {socio && <button className="btn btn-primary" onClick={() => goto('editarServico')}>+ Novo serviço</button>}
        </div>
        <div className="gantt-legenda">
          <span><i className="lg lg-done"></i>Concluído</span>
          <span><i className="lg lg-exec"></i>Executado</span>
          <span><i className="lg lg-prev"></i>Previsto</span>
          <span><i className="lg lg-late"></i>Passa do limite</span>
          <span><i className="lg lg-hoje"></i>Hoje</span>
          <span><i className="lg lg-entrega"></i>Entrega contratada</span>
        </div>
      </div>
      <div className="section">
        <div ref={rolagem} data-sem-puxar className={`gantt${dw < 16 ? ' compacto' : ''}`} style={{ '--dw': `${dw}px` }} tabIndex={0} aria-label="Gráfico de Gantt, role para os lados">
          <div className="g-inner" style={{ width: `calc(var(--lw) + var(--dw) * ${dias})` }}>
            <div className="g-row g-head">
              <div className="g-label"><span className="label">Serviço</span></div>
              <div className="g-tl" style={{ width: `calc(var(--dw) * ${dias})` }}>
                <div className="g-sems">{semanas}</div>
                <div className="g-dias">{diasCab}</div>
              </div>
            </div>
            <div className="g-layer">
              {fds}
              <div className="g-linha hoje" style={{ '--s': idx(HOJE) }}><span>Hoje {ddmm(HOJE)}</span></div>
              <div className="g-linha entrega" style={{ '--s': idx(obra.data_entrega) }}><span>Entrega {ddmm(obra.data_entrega)}</span></div>
            </div>
            {frentes.map((f) => (
              <div key={f.frente}>
                <div className="g-row g-grupo"><div className="g-label"><span className="label">{f.frente}</span></div><div className="g-tl" /></div>
                {f.linhas.map((l) => {
                  const a = idx(l.inicio)
                  const b = idx(l.termino)
                  const lf = idx(l.limiteTermino)
                  const passa = !l.concluido && b > lf
                  return (
                    <div key={l.id} className={`g-row${sel === l.id ? ' sel' : ''}`} onClick={() => setSel(l.id)}>
                      <div className="g-label">
                        <span className="g-nome">{l.nome}</span>
                        <span className="label">{l.responsavel_id ? `${nome(l.responsavel_id)}, ` : ''}<b className={l.concluido ? 'c-green' : ''}>{Math.round(l.pct * 100)}%</b></span>
                      </div>
                      <div className="g-tl" style={{ width: `calc(var(--dw) * ${dias})` }}>
                        <button className={`g-bar${l.concluido ? ' done' : ''}`} style={{ '--s': a, '--n': b - a + 1 }} aria-label={`${l.nome}, ${ddmm(l.inicio)} a ${ddmm(l.termino)}`}>
                          <i className="g-exec" style={{ width: `${l.pct * 100}%` }} />
                          {passa && <i className="g-late" style={{ '--s': Math.max(0, lf + 1 - a), '--n': Math.min(b - a + 1, b - lf) }} />}
                        </button>
                        <span className={`g-fim label ${l.concluido ? '' : passa ? 'c-red' : 'c-green'}`} style={{ '--s': b + 1 }}>
                          {l.concluido ? '✓ ' : ''}{ddmm(l.termino)}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="panel gantt-info">
          {s ? (
            <>
              <span className="label">{[s.frente, s.responsavel_id && nome(s.responsavel_id)].filter(Boolean).join(', ')}</span>
              <strong>{s.nome}</strong>
              <div className="gi-grid">
                <div><span className="label">{s.inicioReal ? 'Início' : 'Início prev.'}</span><b className="num">{ddmm(s.inicio)}</b></div>
                <div><span className="label">{s.concluido ? 'Término' : 'Término prev.'}</span><b className={`num ${!s.concluido && s.folga < 0 ? 'c-red' : ''}`}>{ddmm(s.termino)}</b></div>
                <div><span className="label">Programar até</span><b className="num">{ddmm(s.limiteProgramar)}</b></div>
                <div><span className="label">Limite de término</span><b className="num">{ddmm(s.limiteTermino)}</b></div>
              </div>
              {s.termino_planejado && <span className="label">Planejado: {s.inicio_planejado ? ddmm(s.inicio_planejado) : '—'} a {ddmm(s.termino_planejado)}</span>}
              <TextoPrazo prazo={s.prazo} />
              <span className="label">Depende de: {s.deps.length ? s.deps.map((d) => c.linhas.find((x) => x.id === d)?.nome).join(', ') : 'ninguém (primeiro da cadeia)'}</span>
              {socio && <button className="btn" onClick={() => goto('editarServico', { id: s.id })}>Editar serviço</button>}
            </>
          ) : (
            <>
              <span className="label">Toque numa barra</span>
              <strong>para ver datas, limite e de quem o serviço depende.</strong>
            </>
          )}
        </div>
      </div>
    </>
  )
}
