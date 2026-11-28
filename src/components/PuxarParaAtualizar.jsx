import { useEffect, useRef, useState } from 'react'

// Puxar a tela para baixo, a partir do topo, para atualizar (só no toque).
// Neste app quem rola é a página inteira, não uma caixa com overflow: por isso o
// "já está rolado?" do topo lê o documento, e o gesto fica preso no <main>
// (nunca na window), para não nascer em cima da barra de baixo nem do menu lateral.

const LIMITE = 70          // px que o indicador precisa descer para valer
const RESISTENCIA = 0.5    // o indicador anda metade do que o dedo anda
const MAXIMO = 110         // o indicador não desce além disto
const TEMPO_MINIMO = 450   // ms girando, para a pessoa ver que atualizou

const espera = (ms) => new Promise((r) => setTimeout(r, ms))
const roladoDaPagina = () => (document.scrollingElement ?? document.documentElement).scrollTop

export function PuxarParaAtualizar({ aoAtualizar, className, style, children }) {
  const area = useRef(null)
  const puxadaRef = useRef(0) // o setState é assíncrono: no touchend vale o que está aqui
  const atualizandoRef = useRef(false)
  const aoAtualizarRef = useRef(aoAtualizar)
  const [puxada, setPuxada] = useState(0)
  const [arrastando, setArrastando] = useState(false)
  const [atualizando, setAtualizando] = useState(false)

  useEffect(() => { aoAtualizarRef.current = aoAtualizar })

  useEffect(() => {
    const el = area.current
    const gesto = { valendo: false, x: 0, y: 0 }
    const aplicar = (px) => { puxadaRef.current = px; setPuxada(px) }
    const desistir = () => { gesto.valendo = false; setArrastando(false); aplicar(0) }

    // O gesto só nasce quando nada debaixo do dedo ainda pode rolar para cima.
    const podeComecar = (alvo) => {
      if (roladoDaPagina() > 0) return false
      let n = alvo
      while (n && n !== el && n.nodeType === 1) {
        if (n.dataset && n.dataset.semPuxar !== undefined) return false
        const cs = getComputedStyle(n)
        if (cs.position === 'fixed') return false // folha ou popup aberto por cima
        if (/(auto|scroll)/.test(cs.overflowY) && n.scrollTop > 0) return false
        n = n.parentElement
      }
      return true
    }

    const comecar = (e) => {
      gesto.valendo = false
      if (atualizandoRef.current || e.touches.length !== 1 || !podeComecar(e.target)) return
      gesto.valendo = true
      gesto.x = e.touches[0].clientX
      gesto.y = e.touches[0].clientY
    }

    const mover = (e) => {
      if (!gesto.valendo) return
      if (e.touches.length !== 1) { desistir(); return } // segundo dedo: é zoom, não puxada
      const dx = e.touches[0].clientX - gesto.x
      const dy = e.touches[0].clientY - gesto.y
      // Dedo para cima ou para o lado: é rolagem ou gesto horizontal, não é nosso.
      if (dy <= 0 || Math.abs(dx) > dy) { desistir(); return }
      if (e.cancelable) e.preventDefault() // sem isso o elástico do navegador aparece por cima
      setArrastando(true)
      aplicar(Math.min(dy * RESISTENCIA, MAXIMO))
    }

    const soltar = async () => {
      if (!gesto.valendo) return
      gesto.valendo = false
      setArrastando(false)
      if (puxadaRef.current < LIMITE) { aplicar(0); return }
      atualizandoRef.current = true
      setAtualizando(true)
      aplicar(LIMITE)
      try {
        await Promise.all([Promise.resolve().then(() => aoAtualizarRef.current?.()), espera(TEMPO_MINIMO)])
      } catch {
        // Quem atualiza mostra o próprio erro na tela; aqui o indicador só precisa sumir.
      } finally {
        atualizandoRef.current = false
        setAtualizando(false)
        aplicar(0)
      }
    }

    el.addEventListener('touchstart', comecar, { passive: true })
    el.addEventListener('touchmove', mover, { passive: false }) // o onTouchMove do React é passivo
    el.addEventListener('touchend', soltar)
    el.addEventListener('touchcancel', desistir)
    return () => {
      el.removeEventListener('touchstart', comecar)
      el.removeEventListener('touchmove', mover)
      el.removeEventListener('touchend', soltar)
      el.removeEventListener('touchcancel', desistir)
    }
  }, [])

  const progresso = Math.min(puxada / LIMITE, 1)
  const pronto = puxada >= LIMITE || atualizando
  const classes = ['puxar-indicador', pronto && 'pronto', atualizando && 'girando', !arrastando && 'solto'].filter(Boolean).join(' ')

  return (
    <main ref={area} className={className} style={style}>
      {(puxada > 0 || atualizando) && (
        <div className={classes} aria-hidden="true"
          style={{ transform: `translate(-50%, ${puxada - 44}px)`, opacity: atualizando ? 1 : progresso }}>
          <svg width="22" height="22" viewBox="0 0 24 24"
            style={atualizando ? undefined : { transform: `rotate(${progresso * 300}deg)` }}>
            <circle cx="12" cy="12" r="9" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="42 100" />
          </svg>
        </div>
      )}
      {children}
    </main>
  )
}
