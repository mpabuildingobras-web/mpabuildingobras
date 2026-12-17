// Peças reutilizáveis do estilo "Colorido".
import { useEffect, useRef, useState } from 'react'
import { useDados } from '../lib/DadosContext'
import { nomeResponsavel } from '../lib/tarefas'
import { reais } from '../lib/formato'

const linha = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round', strokeLinecap: 'round' }

const ICONES = {
  home: <path {...linha} d="M3 11 12 4l9 7v9h-6v-6H9v6H3z" />,
  painel: <g {...linha}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></g>,
  funil: <path {...linha} d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />,
  tarefa: <path {...linha} d="M9 6h11M9 12h11M9 18h11M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17" />,
  retorno: <path {...linha} d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" />,
  parceiro: <g {...linha}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2" /></g>,
  obra: <path {...linha} d="M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6" />,
  mais: <path {...linha} d="M12 5v14M5 12h14" />,
  sair: <path {...linha} d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />,
  lixeira: <path {...linha} d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  fechar: <path {...linha} d="M6 6l12 12M18 6 6 18" />,
  menu: <path {...linha} d="M4 7h16M4 12h16M4 17h16" />,
  whatsapp: <g {...linha}><path d="M4 20l1.3-4A8 8 0 1 1 8 18.8z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1a4 4 0 0 1-2-2l1-1-1-2z" /></g>,
  relogio: <g {...linha}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></g>,
  seta: <path {...linha} d="m9 6 6 6-6 6" />,
  voltar: <path {...linha} d="m15 6-6 6 6 6" />,
  abaixo: <path {...linha} d="m6 9 6 6 6-6" />,
  editar: <path {...linha} d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  tabela: <g {...linha}><rect x="3.5" y="4.5" width="17" height="15" rx="1.5" /><path d="M3.5 9.5h17M3.5 14.5h17M9 9.5v10" /></g>,
  quadro: <g {...linha}><rect x="3.5" y="4.5" width="4.5" height="15" rx="1" /><rect x="9.75" y="4.5" width="4.5" height="10" rx="1" /><rect x="16" y="4.5" width="4.5" height="12.5" rx="1" /></g>,
  cal: <g {...linha}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></g>,
  ok: <path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" />,
  alerta: <g {...linha}><path d="M12 3.5 21.5 20h-19z" /><path d="M12 10v4.5M12 17.2v.1" /></g>,
  sino: <g {...linha}><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></g>,
  sol: <g {...linha}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></g>,
  dinheiro: <g {...linha}><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.8" /></g>,
  trofeu: <g {...linha}><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v3M8.5 20.5h7M9.5 17h5v3.5h-5z" /></g>,
  filtro: <path {...linha} d="M4 6h16M7 12h10M10 18h4" />,
  saida: <g {...linha}><circle cx="12" cy="12" r="8.5" /><path d="M12 16V8M8.5 11.5 12 8l3.5 3.5" /></g>,
  entrada: <g {...linha}><circle cx="12" cy="12" r="8.5" /><path d="M12 8v8M8.5 12.5 12 16l3.5-3.5" /></g>,
  repetir: <path {...linha} d="M4 11a8 8 0 0 1 14-4.5L20 8M20 4v4h-4M20 13a8 8 0 0 1-14 4.5L4 16M4 20v-4h4" />,
  cadastro: <g {...linha}><path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /></g>,
  pessoa: <g {...linha}><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6" /></g>,
}

export function Icon({ nome, tamanho = 24 }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" aria-hidden="true">
      {ICONES[nome] ?? ICONES.tarefa}
    </svg>
  )
}

// ---------- Cores (só apresentação: as regras ficam em src/lib) ----------

export const COR_SITUACAO = { a_fazer: '#C4C4C4', fazendo: '#FDAB3D', feita: '#00C875' }
export const COR_PRIORIDADE = { alta: '#7B4FD6', media: '#4C7CF0', baixa: '#5AA7C9' }
export const COR_ETAPA = { proposta: '#FDAB3D', contrato: '#00C875', perdido: '#DF2F4A' }
export const COR_ORIGEM = { instagram: '#D6457A', bni: '#C0392B', arquiteta: '#0E9F95', indicacao_cliente: '#4C7CF0', google: '#E08A00', site: '#6D6E6F' }
export const COR_RESPONSAVEL = { manu: '#E2445C', henrique: '#579BFC', ambos: '#A25DDC' }
export const COR_ATRASADA = '#DF2F4A'
export const COR_SITUACAO_FIN = { aberto: '#579BFC', vencido: '#DF2F4A', pago: '#00C875' }
export const COR_TIPO_LANCAMENTO = { despesa: '#E2445C', receita: '#00A86B' }
export const COR_TIPO_CENTRO = { obra: '#FDAB3D', veiculo: '#579BFC', administrativo: '#9AADBD' }
export const COR_CADASTROS = '#7B4FD6'
export const COR_CONTATOS = '#A25DDC'
export const COR_GERAL = '#9AADBD'
export const COR_SALDO = '#1A73E8'
export const COR_SALDO_PREVISTO = '#7B4FD6'
const PALETA_OBRAS = ['#579BFC', '#A25DDC', '#00A9A5', '#FF7575', '#E08A00', '#037F4C', '#BB3354', '#225091']

// Texto que se lê em cima de uma cor: branco ou grafite, o que der mais contraste.
// Branco em verde, laranja e cinza claro some no sol da obra; aí vai grafite.
const luz = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function textoSobre(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex ?? '')) return '#fff'
  const l = luz(hex)
  return 1.05 / (l + 0.05) >= (l + 0.05) / (luz('#323338') + 0.05) ? '#fff' : '#323338'
}
const pintado = (cor) => ({ '--c': cor, color: textoSobre(cor) })

// Cada obra ganha uma cor fixa pela ordem de cadastro; "Geral / Escritório" é cinza.
export function corDaObra(obraId, obras) {
  if (!obraId) return COR_GERAL
  const i = obras.findIndex((o) => o.id === obraId)
  return PALETA_OBRAS[(i < 0 ? 0 : i) % PALETA_OBRAS.length]
}

// ---------- Cabeçalho de tela ----------

export function Topo({ cor, icone, titulo, sub, abas, aba, onAba, children }) {
  return (
    <div className="f-topo">
      <div className="f-topo-l">
        <span className="f-icone-tela" style={{ '--c': cor }}><Icon nome={icone} tamanho={21} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1>{titulo}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {children}
      </div>
      {abas ? (
        <div className="f-abas" role="tablist">
          {abas.map((a) => (
            <button key={a.chave} role="tab" aria-selected={aba === a.chave} onClick={() => onAba(a.chave)}>
              {a.icone && <Icon nome={a.icone} tamanho={16} />} {a.nome}
            </button>
          ))}
        </div>
      ) : <div className="f-abas-vazias" />}
    </div>
  )
}

// Botão "Só as minhas", com o avatar de quem entrou.
export function SoMinhas({ rotulo = 'Só as minhas' }) {
  const { eu, soMinhas, setSoMinhas } = useDados()
  return (
    <button className={`f-btn${soMinhas ? ' f-on' : ''}`} aria-pressed={soMinhas} onClick={() => setSoMinhas(!soMinhas)}>
      <Av quem={eu} /> {rotulo}
    </button>
  )
}

export function Busca({ valor, onMudar, texto = 'Buscar' }) {
  return <input className="f-busca" type="search" value={valor} onChange={(e) => onMudar(e.target.value)} placeholder={texto} aria-label={texto} />
}

// ---------- Avatares, pílulas, checkbox, bateria ----------

export function Av({ quem }) {
  if (quem === 'ambos') return <span className="f-avs" title="Os dois"><Av quem="manu" /><Av quem="henrique" /></span>
  if (!quem) return null
  return <span className={`f-av f-${quem}`} title={nomeResponsavel(quem)}>{nomeResponsavel(quem).charAt(0)}</span>
}

export function Check({ marcado, onMudar, rotulo }) {
  return (
    <button type="button" className={`f-check${marcado ? ' f-on' : ''}`} role="checkbox" aria-checked={marcado} aria-label={rotulo} onClick={onMudar}>
      {marcado && <Icon nome="ok" tamanho={12} />}
    </button>
  )
}

// Célula pintada só para ler (origem, etapa do cliente).
export function Pill({ cor, children }) {
  return <span className="f-pill" style={pintado(cor)}>{children}</span>
}

// Barra de progresso por cor: quanto do grupo está em cada situação.
export function Bateria({ partes }) {
  const total = partes.reduce((s, p) => s + p.n, 0)
  if (!total) return <span className="f-bateria" />
  return (
    <span className="f-bateria" title={partes.filter((p) => p.n).map((p) => `${p.nome}: ${p.n}`).join(' · ')}>
      {partes.filter((p) => p.n).map((p) => <i key={p.nome} style={{ width: `${(p.n / total) * 100}%`, background: p.cor }} />)}
    </span>
  )
}

// Célula pintada que abre um menu de escolhas coloridas (status, prioridade, etapa).
export function Seletor({ opcoes, valor, cores, onMudar, rotulo, pequeno = false }) {
  const [pos, setPos] = useState(null)
  // O menu fica parado na tela: se a página rolar ou a pessoa apertar Esc, ele fecha.
  useEffect(() => {
    if (!pos) return undefined
    const fechar = (e) => { if (e.type === 'scroll' || e.key === 'Escape') setPos(null) }
    window.addEventListener('keydown', fechar)
    window.addEventListener('scroll', fechar, true)
    return () => { window.removeEventListener('keydown', fechar); window.removeEventListener('scroll', fechar, true) }
  }, [pos])
  const atual = opcoes.find((o) => o.chave === valor)
  const abrir = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const altura = opcoes.length * 40 + 16
    const top = r.bottom + altura > window.innerHeight ? Math.max(8, r.top - altura - 4) : r.bottom + 4
    setPos({ top, left: Math.min(Math.max(8, r.left + r.width / 2 - 85), window.innerWidth - 178) })
  }
  return (
    <>
      <button type="button" className="f-pill" style={{ ...pintado(cores[valor] ?? '#C4C4C4'), ...(pequeno ? { height: 28 } : null) }}
        onClick={abrir} aria-haspopup="menu" aria-label={`${rotulo}: ${atual?.nome ?? '—'}`}>
        {atual?.nome ?? '—'}
      </button>
      {pos && (
        <>
          <div className="f-menu-fundo" onMouseDown={() => setPos(null)} />
          <div className="f-menu" role="menu" style={pos}>
            {opcoes.map((o) => (
              <button key={o.chave} role="menuitem" style={pintado(cores[o.chave])} onClick={() => { setPos(null); if (o.chave !== valor) onMudar(o.chave) }}>
                {o.nome}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}

// Colunas de texto ganham mais espaço que as de pílula.
const COLUNAS_LARGAS = ['Categoria', 'Centro de custo', 'Obra do app', 'Obra', 'Cliente', 'Próxima ação', 'Motivo', 'Escritório / empresa', 'Endereço', 'WhatsApp', 'Valor estimado', 'Valor fechado', 'Andamento das tarefas', 'Etapa do cliente']

// Grupo da tabela: título colorido que recolhe, a tabela com a faixa da cor e o resumo embaixo.
// No computador a tabela cresce com as colunas (128 px cada, 190 as largas, os mesmos do CSS) e a primeira
// nunca fica com menos de 200 px (--min, usado no index.css). No celular vale a regra própria do CSS.
// Sem isso, numa tabela de muitas colunas a primeira (o nome) sumia.
export function Grupo({ cor, nome, info, cabecalho, children, rodape, inicioFechado = false, acao }) {
  const largura = 200 + cabecalho.slice(1).reduce((s, c) => s + (COLUNAS_LARGAS.includes(c) ? 190 : 128), 0)
  const [fechado, setFechado] = useState(inicioFechado)
  return (
    <section className={`f-grupo${fechado ? ' f-fechado' : ''}`} style={{ '--cor': cor }}>
      <div className="f-g-topo">
        <button className="f-g-nome" onClick={() => setFechado(!fechado)} aria-expanded={!fechado}>
          <span className="f-seta"><Icon nome="abaixo" tamanho={18} /></span> {nome}
        </button>
        {info && <small>{info}</small>}
        {acao}
      </div>
      {!fechado && (
        <div className="f-tabela">
          <table className="f-grade" style={{ "--min": `${largura}px` }}>
            <thead><tr>{cabecalho.map((c, i) => <th key={i} className={i && COLUNAS_LARGAS.includes(c) ? 'f-larga' : undefined}>{c}</th>)}</tr></thead>
            <tbody>{children}</tbody>
            {rodape && <tfoot>{rodape}</tfoot>}
          </table>
        </div>
      )}
    </section>
  )
}

// Linha de "+ Adicionar" no fim do grupo: escreve e Enter cria.
export function LinhaAdicionar({ colunas, texto, onCriar }) {
  const [valor, setValor] = useState('')
  const [ocupado, rodar] = useOcupado()
  const enviar = (e) => {
    if (e.key !== 'Enter' || !valor.trim()) return
    rodar(async () => { if (await onCriar(valor.trim())) setValor('') })
  }
  return (
    <tr className="f-add">
      <td colSpan={colunas}>
        <input value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={enviar} disabled={ocupado}
          placeholder={`+ ${texto}`} aria-label={texto} />
      </td>
    </tr>
  )
}

// ---------- Vazio, janela, campos, avisos ----------

// Tela sem registro: ícone, frase acolhedora e, quando der, o botão de criar o primeiro.
export function Vazio({ icone = 'tarefa', titulo, texto, botao, onBotao }) {
  return (
    <div className="f-empty">
      <div className="f-empty-icon"><Icon nome={icone} tamanho={32} /></div>
      <h2>{titulo}</h2>
      {texto && <p>{texto}</p>}
      {botao && <button className="f-btn f-prim" onClick={onBotao}>{botao}</button>}
    </div>
  )
}

// Folha que sobe de baixo no celular e vira janela no computador. Fecha com Esc ou tocando fora.
export function Folha({ titulo, onFechar, children, largo = false }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])
  return (
    <div className="f-folha-fundo" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className={`f-folha${largo ? ' f-larga' : ''}`} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="f-folha-topo">
          <strong>{titulo}</strong>
          <button className="f-btn-icone" onClick={onFechar} aria-label="Fechar"><Icon nome="fechar" /></button>
        </div>
        <div className="f-folha-corpo">{children}</div>
      </div>
    </div>
  )
}

// Campo com rótulo sempre visível e o erro ao lado.
export function Campo({ rotulo, erro, dica, children, cheio = false }) {
  return (
    <label className={`f-campo${cheio ? ' f-cheio' : ''}`}>
      <span className="f-campo-rotulo">{rotulo}</span>
      {children}
      {dica && !erro && <span className="f-campo-dica">{dica}</span>}
      {erro && <span className="f-campo-erro">{erro}</span>}
    </label>
  )
}

// Botão que salva mostra que está salvando e não aceita um segundo clique no meio.
export function useOcupado() {
  const [ocupado, setOcupado] = useState(false)
  const rodar = async (fn) => {
    if (ocupado) return undefined
    setOcupado(true)
    try { return await fn() } finally { setOcupado(false) }
  }
  return [ocupado, rodar]
}

// Aviso que some sozinho.
export function useAviso() {
  const [texto, setTexto] = useState('')
  const timer = useRef(null)
  const mostrar = (t) => {
    setTexto(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setTexto(''), 2800)
  }
  const elemento = texto ? <div className="f-toast" role="status">{texto}</div> : null
  return [elemento, mostrar]
}

// Botões de escolha (no lugar de um select, quando são poucas opções).
export function Escolha({ opcoes, valor, onMudar, rotulo }) {
  return (
    <div className="f-escolha" role="radiogroup" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.chave} type="button" role="radio" aria-checked={valor === o.chave}
          className={valor === o.chave ? 'f-on' : ''} onClick={() => onMudar(o.chave)}>
          {o.nome}
        </button>
      ))}
    </div>
  )
}

// Cartão com um valor em dinheiro (financeiro). Sem onClick vira só leitura. Valor null = "sem dado".
export function CartaoValor({ cor, icone, rotulo, valor, detalhe, alerta, ativo, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`f-w f-num${alerta ? ' f-alerta' : ''}${ativo ? ' f-ativo' : ''}`} style={{ '--c': cor }} onClick={onClick} aria-pressed={onClick && ativo !== undefined ? ativo : undefined}>
      <span className="f-ic"><Icon nome={icone} tamanho={18} /></span>
      <span className="f-r">{rotulo}</span>
      <span className={`f-n f-longo${alerta ? ' f-c-red' : ''}`}>{valor === null ? '—' : reais(valor)}</span>
      {detalhe && <span className="f-r" style={{ fontSize: 12 }}>{detalhe}</span>}
    </Tag>
  )
}
