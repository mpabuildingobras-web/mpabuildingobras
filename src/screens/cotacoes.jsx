import { useState } from 'react'
import { Carregando, Titulo, Vazio, useAviso, useCarregar, useOcupado } from '../components'
import { comentarCotacao, criarCotacao, excluirCotacao, listarCotacoes, mudarStatusCotacao } from '../lib/dados'
import { PROXIMO_PASSO } from '../lib/compras'
import { reais } from '../lib/orcamento'
import { pode } from '../lib/permissoes'

const COR = { 'Em cotação': 'slate', 'Aguardando cliente': 'amber', Escolhido: 'green', Comprado: 'green' }

// Compras: o quadro de concorrência. O cliente vê os preços e aprova num comentário.
export function Cotacoes({ usuario }) {
  const estado = useCarregar(listarCotacoes)
  const [aberta, setAberta] = useState(null)
  const [textos, setTextos] = useState({})
  const [aviso, avisar] = useAviso()
  const [enviando, rodar] = useOcupado()
  const [criando, setCriando] = useState(false)
  const [escolhas, setEscolhas] = useState({})
  // Quem monta e manda cotação (o sócio); o cliente só vê e comenta.
  const socio = pode('compras.editar', usuario)

  const comentar = async (q) => {
    const { erro } = await comentarCotacao(q.id, usuario.nome, textos[q.id] ?? '')
    if (erro) return avisar(erro)
    setTextos({ ...textos, [q.id]: '' })
    avisar(socio ? 'Comentário registrado.' : 'Sua aprovação foi registrada. A engenharia já pode ver.')
    estado.recarregar()
  }

  const avancar = (q) => rodar(async () => {
    const passo = PROXIMO_PASSO[q.status]
    const escolhida = passo.status === 'Escolhido' ? (escolhas[q.id] ?? '') : null
    const { erro } = await mudarStatusCotacao(q.id, passo.status, escolhida)
    if (erro) return avisar(erro)
    avisar(passo.status === 'Aguardando cliente' ? 'Enviada. O cliente já vê as propostas.' : passo.status === 'Escolhido' ? 'Fornecedor escolhido registrado.' : 'Cotação marcada como comprada.')
    estado.recarregar()
  })

  const apagar = (q) => rodar(async () => {
    if (!window.confirm(`Apagar a cotação "${q.titulo}"?`)) return
    const { erro } = await excluirCotacao(q.id)
    if (erro) return avisar(erro)
    setAberta(null)
    avisar('Cotação apagada.')
    estado.recarregar()
  })

  return (
    <>
      <Titulo rotulo="Compras" titulo="Cotações e aprovação">
        {!socio && <p>Compare as propostas e deixe sua aprovação num comentário.</p>}
        {socio && estado.data?.length > 0 && <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setCriando(!criando)}>{criando ? 'Fechar' : '+ Nova cotação'}</button>}
      </Titulo>
      {socio && criando && (
        <div className="section">
          <FormCotacao onSalva={() => { setCriando(false); avisar('Cotação criada. Confira e envie ao cliente.'); estado.recarregar() }} />
        </div>
      )}
      <Carregando estado={estado}>
        {estado.data?.length === 0 ? (
          <Vazio icone="compras" titulo="Nenhuma cotação nesta obra"
            texto={socio ? 'Monte o quadro com as propostas dos fornecedores e envie para o cliente aprovar.' : 'Quando houver fornecedores para você escolher, eles aparecem aqui.'}
            botao={socio && !criando ? 'Criar a primeira cotação' : null} onBotao={() => setCriando(true)} />
        ) : (
          <div className="section">
            {estado.data?.map((q) => {
              const menor = Math.min(...q.propostas.map((p) => p[1]))
              const open = aberta === q.id
              const podeComentar = socio || q.status === 'Aguardando cliente' || q.status === 'Escolhido'
              return (
                <div key={q.id} className="etapa">
                  <button onClick={() => setAberta(open ? null : q.id)} aria-expanded={open}>
                    <span className="etapa-n">{q.propostas.length}</span>
                    <span className="etapa-nome">{q.titulo}</span>
                    <span className={`tag ${COR[q.status]}`} style={{ gridRow: 'span 2' }}>{q.status}</span>
                    <span className="etapa-vals"><span className="label">{q.escolhida ? `Escolhido: ${q.escolhida}` : `${q.propostas.length} propostas`}{q.comentarios.length > 0 && `, ${q.comentarios.length} comentários`}</span></span>
                  </button>
                  {open && (
                    <div style={{ padding: '0 0 14px' }}>
                      {q.propostas.map(([forn, valor, prazo, cond]) => (
                        <div key={forn} className="it" style={{ borderTop: '1px solid var(--line-soft)' }}>
                          <span className="it-nome">{forn} {valor === menor && q.propostas.length > 1 && <span className="tag green">Menor preço</span>}</span>
                          <b className="num">{reais(valor)}</b>
                          {(prazo || cond) && <span className="label">{[prazo && `Entrega em ${prazo}`, cond].filter(Boolean).join(', ')}</span>}
                        </div>
                      ))}
                      {q.comentarios.map(([autor, data, texto], i) => (
                        <p key={i} className="comentario"><b>{autor}</b> <span className="label">{data}</span><br />{texto}</p>
                      ))}
                      {socio && PROXIMO_PASSO[q.status] && (
                        <div className="cotacao-acoes">
                          {PROXIMO_PASSO[q.status].status === 'Escolhido' && (
                            <div className="field">
                              <label className="label" htmlFor={`esc-${q.id}`}>Fornecedor escolhido</label>
                              <select id={`esc-${q.id}`} value={escolhas[q.id] ?? ''} onChange={(e) => setEscolhas({ ...escolhas, [q.id]: e.target.value })}>
                                <option value="">Escolha…</option>
                                {q.propostas.map(([forn]) => <option key={forn}>{forn}</option>)}
                              </select>
                            </div>
                          )}
                          <button className="btn btn-primary btn-block" disabled={enviando} onClick={() => avancar(q)}>{PROXIMO_PASSO[q.status].rotulo}</button>
                          {q.status === 'Em cotação' && <button className="btn btn-block btn-danger" disabled={enviando} onClick={() => apagar(q)}>Apagar cotação</button>}
                        </div>
                      )}
                      {podeComentar && (
                        <div className="field" style={{ marginTop: 12 }}>
                          <label className="label" htmlFor={`com-${q.id}`}>{socio ? 'Comentário' : 'Sua aprovação ou comentário'}</label>
                          <textarea id={`com-${q.id}`} value={textos[q.id] ?? ''} placeholder={socio ? '' : 'Ex.: Aprovo o fornecedor B.'}
                            onChange={(e) => setTextos({ ...textos, [q.id]: e.target.value })} />
                          <button className="btn btn-primary btn-block" style={{ marginTop: 8 }} disabled={enviando} onClick={() => rodar(() => comentar(q))}>{enviando ? 'Enviando…' : socio ? 'Comentar' : 'Enviar aprovação'}</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Carregando>
      {aviso}
    </>
  )
}

const PROPOSTA_VAZIA = { fornecedor: '', valor: '', prazo: '', condicoes: '' }

// O sócio monta o quadro: o que está sendo comprado e as propostas (fornecedor, valor, entrega, pagamento).
function FormCotacao({ onSalva }) {
  const [titulo, setTitulo] = useState('')
  const [propostas, setPropostas] = useState([{ ...PROPOSTA_VAZIA }, { ...PROPOSTA_VAZIA }, { ...PROPOSTA_VAZIA }])
  const [erro, setErro] = useState('')
  const [salvando, rodar] = useOcupado()
  const muda = (i, campo) => (e) => setPropostas(propostas.map((p, j) => (j === i ? { ...p, [campo]: e.target.value } : p)))
  const salvar = (e) => {
    e.preventDefault()
    rodar(async () => {
      const { erro: falha } = await criarCotacao({ titulo, propostas })
      if (falha) return setErro(falha)
      onSalva()
    })
  }
  return (
    <form className="panel" onSubmit={salvar} noValidate>
      <div className="field"><label className="label" htmlFor="q-t">O que está sendo cotado</label>
        <input id="q-t" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Porcelanato piso, 70 m²" /></div>
      {propostas.map((p, i) => (
        <fieldset key={i} className="proposta-form">
          <legend className="label">Proposta {i + 1}</legend>
          <div className="field"><label className="label" htmlFor={`q-f${i}`}>Fornecedor</label><input id={`q-f${i}`} value={p.fornecedor} onChange={muda(i, 'fornecedor')} /></div>
          <div className="field"><label className="label" htmlFor={`q-v${i}`}>Valor (R$)</label><input id={`q-v${i}`} inputMode="decimal" value={p.valor} onChange={muda(i, 'valor')} placeholder="Ex.: 5.880,00" /></div>
          <div className="field"><label className="label" htmlFor={`q-p${i}`}>Entrega</label><input id={`q-p${i}`} value={p.prazo} onChange={muda(i, 'prazo')} placeholder="Ex.: 15 dias" /></div>
          <div className="field"><label className="label" htmlFor={`q-c${i}`}>Pagamento</label><input id={`q-c${i}`} value={p.condicoes} onChange={muda(i, 'condicoes')} placeholder="Ex.: 30/60 dias" /></div>
        </fieldset>
      ))}
      <button type="button" className="btn btn-block" onClick={() => setPropostas([...propostas, { ...PROPOSTA_VAZIA }])}>+ Mais uma proposta</button>
      {erro && <p className="acesso-erro">{erro}</p>}
      <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 10 }} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar cotação'}</button>
      <span className="form-nota">Ela fica só com os sócios até você tocar em "Enviar ao cliente".</span>
    </form>
  )
}
