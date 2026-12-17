// Gráfico do saldo dia a dia (linhas de fluxoDiario): linha cheia no que já aconteceu, terminando no saldo
// de hoje; tracejada no previsto, que de hoje em diante soma as vencidas e o que ainda vence. Linha do zero
// e faixa vermelha quando o saldo fica negativo. Passar o dedo ou o mouse mostra o dia.
import { useEffect, useRef, useState } from 'react'
import { ddmm } from '../lib/datas'
import { reais } from '../lib/formato'

// O desenho usa a largura real da caixa: assim o texto fica do mesmo tamanho no celular e no computador.
const A = 220
const M = { esq: 8, dir: 8, cima: 14, baixo: 26 }
const DICA = 170

export function GraficoSaldo({ dias }) {
  const caixa = useRef(null)
  const [foco, setFoco] = useState(null)
  const [L, setL] = useState(720)
  const desenha = dias.filter((d) => d.saldo !== null).length >= 2
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => setL(Math.max(240, Math.round(el.clientWidth)))
    medir()
    const obs = new ResizeObserver(medir)
    obs.observe(el)
    return () => obs.disconnect()
  }, [desenha])
  if (!desenha) return <p ref={caixa} className="f-vazio-linha">Ainda não há saldo para desenhar neste período.</p>

  const valores = dias.flatMap((d) => [d.saldo, d.realizado]).filter((v) => v !== null)
  const min = Math.min(0, ...valores)
  const max = Math.max(0, ...valores)
  const folga = (max - min) * 0.08 || 1
  const y0 = min - (min < 0 ? folga : 0)
  const y1 = max + folga
  const x = (i) => M.esq + (i / (dias.length - 1)) * (L - M.esq - M.dir)
  const y = (v) => M.cima + (1 - (v - y0) / (y1 - y0)) * (A - M.cima - M.baixo)
  const caminho = (pts) => pts.map(([i, v], n) => `${n ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')

  const iHoje = dias.findIndex((d) => d.fase === 'hoje')
  const feito = dias.map((d, i) => [i, d.realizado]).filter(([, v]) => v !== null)
  // O previsto sai do saldo de hoje (o realizado) e segue pelo saldo previsto.
  const previsto = dias.map((d, i) => [i, d.saldo]).filter(([i, v]) => v !== null && dias[i].fase !== 'realizado')
  if (iHoje >= 0 && dias[iHoje].realizado !== null) previsto.unshift([iHoje, dias[iHoje].realizado])
  const ult = dias.length - 1
  const marcasX = [...new Set([0, Math.round(ult / 3), Math.round((2 * ult) / 3), ult])]

  const mover = (e) => {
    const r = caixa.current.getBoundingClientRect()
    const i = Math.round(((e.clientX - r.left - M.esq) / (r.width - M.esq - M.dir)) * ult)
    const d = dias[Math.max(0, Math.min(ult, i))]
    setFoco(d.saldo === null ? null : { ...d, i: dias.indexOf(d) })
  }
  const fx = foco ? x(foco.i) : 0
  const dicaX = Math.min(L - DICA / 2, Math.max(DICA / 2, fx))

  return (
    <div className="f-grafico" ref={caixa} onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
      <svg viewBox={`0 0 ${L} ${A}`} role="img"
        aria-label={`Saldo de ${ddmm(dias[0].dia)} a ${ddmm(dias[ult].dia)}: no fim, ${reais(dias[ult].saldo ?? 0)}`}>
        <line x1={M.esq} x2={L - M.dir} y1={y(max)} y2={y(max)} className="f-g-grade" />
        {max > 0 && <text x={M.esq} y={y(max) - 5} className="f-g-rot">{reais(max)}</text>}
        {min < 0 && <rect x={M.esq} width={L - M.esq - M.dir} y={y(0)} height={y(y0) - y(0)} className="f-g-negativo" />}
        {min < 0 && <text x={M.esq} y={y(min) + 14} className="f-g-rot f-c-red">{reais(min)}</text>}
        <line x1={M.esq} x2={L - M.dir} y1={y(0)} y2={y(0)} className="f-g-zero" />
        <text x={L - M.dir} y={y(0) - 5} textAnchor="end" className="f-g-rot">R$ 0</text>
        {feito.length > 1 && <path d={caminho(feito)} className="f-g-linha" />}
        {previsto.length > 1 && <path d={caminho(previsto)} className="f-g-linha f-previsto" />}
        {iHoje >= 0 && (
          <g>
            <line x1={x(iHoje)} x2={x(iHoje)} y1={M.cima} y2={A - M.baixo} className="f-g-hoje" />
            <text x={x(iHoje) + 4} y={M.cima + 8} className="f-g-rot">hoje</text>
          </g>
        )}
        {marcasX.map((i) => (
          <text key={i} x={x(i)} y={A - 8} textAnchor={i === 0 ? 'start' : i === ult ? 'end' : 'middle'} className="f-g-rot">{ddmm(dias[i].dia)}</text>
        ))}
        {foco && (
          <g>
            <line x1={fx} x2={fx} y1={M.cima} y2={A - M.baixo} className="f-g-mira" />
            <circle cx={fx} cy={y(foco.saldo)} r="5" className="f-g-ponto" />
          </g>
        )}
      </svg>
      {foco && (
        <div className="f-g-dica" style={{ left: dicaX, width: DICA }}>
          <b>{ddmm(foco.dia)}{foco.fase === 'previsto' ? ' · previsto' : ''}</b>
          {foco.fase === 'hoje' && <span>Agora {reais(foco.realizado)}</span>}
          <span className={foco.saldo < 0 ? 'f-c-red' : undefined}>
            {foco.fase === 'hoje' ? 'Com vencidas e o de hoje' : 'Saldo'} {reais(foco.saldo)}
          </span>
          {foco.entradas > 0 && <span>Entra {reais(foco.entradas)}</span>}
          {foco.saidas > 0 && <span>Sai {reais(foco.saidas)}</span>}
        </div>
      )}
      <div className="f-g-legenda">
        <span><i className="f-g-traco" /> Realizado</span>
        <span><i className="f-g-traco f-previsto" /> Previsto</span>
      </div>
    </div>
  )
}
