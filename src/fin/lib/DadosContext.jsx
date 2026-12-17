// Estado do Financeiro: carrega tudo uma vez, e cada tela lê daqui.
// Depois de gravar, a tela chama `recarregar()`. Também recarrega quando o app volta a aparecer
// na tela, para mostrar o que o outro sócio mudou nesse meio-tempo.
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { carregarTudo } from './dados.js'
import { hojeISO } from './datas.js'

const Ctx = createContext(null)
const SEM_CARREGAR = 'Não foi possível carregar. Verifique a internet e tente de novo.'

export function DadosProvider({ eu, children }) {
  const [estado, setEstado] = useState({ dados: null, erro: null, carregando: true })
  const [versao, setVersao] = useState(0)
  const [soMinhas, setSoMinhas] = useState(false)
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])

  useEffect(() => {
    let valeEsta = true
    const chegou = ({ data, erro }) => valeEsta && setEstado((e) => (erro && e.dados ? e : { dados: data, erro, carregando: false }))
    carregarTudo().then(chegou).catch(() => chegou({ data: null, erro: SEM_CARREGAR }))
    return () => { valeEsta = false }
  }, [versao])

  useEffect(() => {
    const aoVoltar = () => { if (document.visibilityState === 'visible') recarregar() }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => document.removeEventListener('visibilitychange', aoVoltar)
  }, [recarregar])

  const valor = { ...estado, eu, hoje: hojeISO(), soMinhas, setSoMinhas, recarregar }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export const useDados = () => useContext(Ctx)
