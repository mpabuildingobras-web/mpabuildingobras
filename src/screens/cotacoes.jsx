import { useState } from 'react'
import { Carregando, Titulo, Vazio, useAviso, useCarregar, useOcupado } from '../components'
import {
  HOJE, abrirPropostaPdf, comentarCotacao, criarCotacao, escolherFornecedor, excluirCotacao, excluirFornecedor,
  listarCotacoes, mudarStatusCotacao, salvarFornecedor, salvarItensCotacao,
} from '../lib/dados'
import { PROXIMO_PASSO, arred, montarQuadro, valorDoDesconto } from '../lib/compras'
import { lerNumero } from '../lib/lancamentos'
import { useObra } from '../lib/ObraContext'
import { reais } from '../lib/orcamento'
import { pode } from '../lib/permissoes'
import { htmlDoQuadro } from '../lib/quadroPdf'

const COR = { 'Em cotação': 'slate', 'Aguardando cliente': 'amber', Escolhido: 'green', Comprado: 'green' }
const numBR = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 }))

// Abre o quadro numa página própria e chama a impressão: lá a pessoa escolhe "Salvar como PDF".
function gerarPdf(q, obra) {
  const html = htmlDoQuadro({ cotacao: q, obra, hoje: HOJE, logo: `${window.location.origin}/logo-mpa.webp`, imprimir: true })
  const janela = window.open('', '_blank')
  if (!janela) return false
  janela.document.open()
  janela.document.write(html)
  janela.document.close()
  return true
}

async function abrirPdf(caminho, avisar) {
  const janela = window.open('', '_blank')
  const r = await abrirPropostaPdf(caminho)
  if (r.erro) { janela?.close(); return avisar(r.erro) }
  if (janela) janela.location.replace(r.data)
  else window.open(r.data, '_blank')
}

// Compras: o quadro de concorrência. A sócia monta os itens e os fornecedores (com o PDF de cada
// proposta), gera o PDF do quadro e envia ao cliente, que escolhe a loja aqui.
export function Cotacoes({ usuario }) {
  const estado = useCarregar(listarCotacoes)
  const { obra } = useObra()
  const [aberta, setAberta] = useState(null)
  const [aviso, avisar] = useAviso()
  const [criando, setCriando] = useState(false)
  const socio = pode('compras.editar', usuario)

  return (
    <>
      <Titulo rotulo="Compras" titulo={socio ? 'Quadro de concorrência' : 'Cotações para você escolher'}>
        {!socio && <p>Compare as lojas item a item e toque em "Escolho esta loja". Se quiser, deixe um comentário.</p>}
        {socio && estado.data?.length > 0 && <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setCriando(!criando)}>{criando ? 'Fechar' : '+ Nova cotação'}</button>}
      </Titulo>
      {socio && criando && (
        <div className="section">
          <FormCotacao onSalva={(id) => { setCriando(false); setAberta(id); avisar('Cotação criada. Agora coloque os fornecedores.'); estado.recarregar() }} />
        </div>
      )}
      <Carregando estado={estado}>
        {estado.data?.length === 0 ? (
          <Vazio icone="compras" titulo="Nenhuma cotação nesta obra"
            texto={socio ? 'Monte a lista de materiais, coloque a proposta de cada loja e envie o quadro para o cliente escolher.' : 'Quando houver lojas para você escolher, elas aparecem aqui.'}
            botao={socio && !criando ? 'Criar a primeira cotação' : null} onBotao={() => setCriando(true)} />
        ) : (
          <div className="section">
            {estado.data?.map((q) => (
              <CartaoCotacao key={q.id} q={q} socio={socio} usuario={usuario} obra={obra}
                aberta={aberta === q.id} alternar={() => setAberta(aberta === q.id ? null : q.id)}
                recarregar={estado.recarregar} avisar={avisar} />
            ))}
          </div>
        )}
      </Carregando>
      {aviso}
    </>
  )
}

function CartaoCotacao({ q, socio, usuario, obra, aberta, alternar, recarregar, avisar }) {
  const [enviando, rodar] = useOcupado()
  const [editandoItens, setEditandoItens] = useState(false)
  const [fornecedor, setFornecedor] = useState(null) // null | 'novo' | proposta
  const [comentario, setComentario] = useState('')
  const [escolha, setEscolha] = useState('')
  const quadro = montarQuadro(q)
  const emCotacao = q.status === 'Em cotação'
  const clientePodeEscolher = !socio && (q.status === 'Aguardando cliente' || q.status === 'Escolhido')
  const podeComentar = socio || q.status === 'Aguardando cliente' || q.status === 'Escolhido'
  const menor = quadro.fornecedores.find((f) => f.menor)

  const avancar = () => rodar(async () => {
    const passo = PROXIMO_PASSO[q.status]
    if (passo.status === 'Aguardando cliente' && q.propostas.length === 0) return avisar('Coloque pelo menos um fornecedor antes de enviar.')
    const escolhida = passo.status === 'Escolhido' ? escolha : null
    const { erro } = await mudarStatusCotacao(q.id, passo.status, escolhida)
    if (erro) return avisar(erro)
    avisar(passo.status === 'Aguardando cliente' ? 'Enviada. O cliente já vê o quadro e pode escolher.' : passo.status === 'Escolhido' ? 'Fornecedor escolhido registrado.' : 'Cotação marcada como comprada.')
    recarregar()
  })

  // Reabrir para alterar (18/12/2026, pedido da Manuela): a cotação volta para "Em cotação". Enquanto
  // isso o cliente não vê o quadro e a escolha dele é desfeita; os comentários ficam. Depois de
  // alterar, "Enviar ao cliente" de novo.
  const reabrir = () => rodar(async () => {
    const aviso = `Reabrir "${q.titulo}" para alterar?\n\nEnquanto você altera, o cliente não vê esta cotação`
      + (q.escolhida ? ` e a escolha dele (${q.escolhida}) é desfeita, para ele escolher de novo.` : '.')
      + '\nQuando terminar, toque em "Enviar ao cliente" de novo.'
    if (!window.confirm(aviso)) return
    const { erro } = await mudarStatusCotacao(q.id, 'Em cotação')
    if (erro) return avisar(erro)
    avisar('Cotação reaberta. Altere os itens e os fornecedores e envie de novo ao cliente.')
    recarregar()
  })

  const apagar = () => rodar(async () => {
    if (!window.confirm(`Apagar a cotação "${q.titulo}"? Saem junto os fornecedores e os PDFs.`)) return
    const { erro } = await excluirCotacao(q.id)
    if (erro) return avisar(erro)
    avisar('Cotação apagada.')
    recarregar()
  })

  const tirarFornecedor = (p) => rodar(async () => {
    if (!window.confirm(`Tirar ${p.fornecedor} da cotação?`)) return
    const { erro } = await excluirFornecedor(q, p)
    if (erro) return avisar(erro)
    avisar('Fornecedor retirado.')
    recarregar()
  })

  const escolher = (p) => rodar(async () => {
    if (!window.confirm(`Escolher ${p.fornecedor} (${reais(quadro.fornecedores.find((f) => f.id === p.id)?.total)}) para esta compra?`)) return
    const { erro } = await escolherFornecedor(q.id, p.id, comentario, usuario?.nome)
    if (erro) return avisar(erro)
    setComentario('')
    avisar(`Você escolheu ${p.fornecedor}. A engenharia já foi avisada.`)
    recarregar()
  })

  const comentar = () => rodar(async () => {
    const { erro } = await comentarCotacao(q.id, usuario.nome, comentario)
    if (erro) return avisar(erro)
    setComentario('')
    avisar('Comentário registrado.')
    recarregar()
  })

  const resumo = q.escolhida ? `Escolhido: ${q.escolhida}`
    : [q.itens.length ? `${q.itens.length} ${q.itens.length === 1 ? 'item' : 'itens'}` : null, `${q.propostas.length} ${q.propostas.length === 1 ? 'loja' : 'lojas'}`,
      menor ? `menor ${reais(menor.total)}` : null].filter(Boolean).join(', ')

  return (
    <div className="etapa">
      <button onClick={alternar} aria-expanded={aberta}>
        <span className="etapa-n">{q.propostas.length}</span>
        <span className="etapa-nome">{q.titulo}</span>
        <span className={`tag ${COR[q.status]}`} style={{ gridRow: 'span 2' }}>{q.status}</span>
        <span className="etapa-vals"><span className="label">{resumo}{q.comentarios.length > 0 && `, ${q.comentarios.length} ${q.comentarios.length === 1 ? 'comentário' : 'comentários'}`}</span></span>
      </button>
      {aberta && (
        <div className="cot-corpo">
          {socio && emCotacao && editandoItens ? (
            <FormItens inicial={q.itens} onCancelar={() => setEditandoItens(false)}
              onSalvar={async (itens) => {
                const { erro } = await salvarItensCotacao(q, itens)
                if (erro) return erro
                setEditandoItens(false); avisar('Itens salvos.'); recarregar(); return null
              }} />
          ) : (
            <Quadro q={q} quadro={quadro} socio={socio} emCotacao={emCotacao} enviando={enviando}
              onEditar={(p) => setFornecedor(p)} onTirar={tirarFornecedor} onPdf={(c) => abrirPdf(c, avisar)}
              podeEscolher={clientePodeEscolher} onEscolher={escolher} />
          )}

          {socio && fornecedor && (
            <FormFornecedor q={q} proposta={fornecedor === 'novo' ? null : fornecedor}
              onCancelar={() => setFornecedor(null)}
              onSalvo={() => { setFornecedor(null); avisar('Fornecedor salvo.'); recarregar() }} />
          )}

          <div className="cot-botoes">
            {socio && emCotacao && !editandoItens && !fornecedor && <button className="btn btn-primary" onClick={() => setFornecedor('novo')}>+ Fornecedor</button>}
            {socio && emCotacao && !editandoItens && !fornecedor && <button className="btn" onClick={() => setEditandoItens(true)}>Editar itens</button>}
            {socio && !emCotacao && !editandoItens && !fornecedor && <button className="btn" disabled={enviando} onClick={reabrir}>Reabrir para alterar</button>}
            {q.propostas.length > 0 && <button className="btn" onClick={() => { if (!gerarPdf(q, obra)) avisar('O navegador bloqueou a janela do PDF. Permita janelas para este site e tente de novo.') }}>Gerar PDF do quadro</button>}
          </div>

          {q.comentarios.length > 0 && (
            <div className="cot-comentarios">
              {q.comentarios.map(([autor, data, texto], i) => (
                <p key={i} className="comentario"><b>{autor}</b> <span className="label">{data}</span><br />{texto}</p>
              ))}
            </div>
          )}

          {podeComentar && (
            <div className="field" style={{ marginTop: 12 }}>
              <label className="label" htmlFor={`com-${q.id}`}>{clientePodeEscolher ? 'Comentário (vai junto com a sua escolha)' : 'Comentário'}</label>
              <textarea id={`com-${q.id}`} value={comentario} placeholder={clientePodeEscolher ? 'Ex.: prefiro esta loja pelo prazo de entrega.' : ''}
                onChange={(e) => setComentario(e.target.value)} />
              <button className="btn btn-block" style={{ marginTop: 8 }} disabled={enviando || !comentario.trim()} onClick={comentar}>{enviando ? 'Enviando…' : 'Só comentar'}</button>
            </div>
          )}

          {socio && PROXIMO_PASSO[q.status] && !fornecedor && !editandoItens && (
            <div className="cotacao-acoes">
              {PROXIMO_PASSO[q.status].status === 'Escolhido' && (
                <div className="field">
                  <label className="label" htmlFor={`esc-${q.id}`}>Fornecedor escolhido (se o cliente avisou por fora)</label>
                  <select id={`esc-${q.id}`} value={escolha} onChange={(e) => setEscolha(e.target.value)}>
                    <option value="">Escolha…</option>
                    {q.propostas.map((p) => <option key={p.id}>{p.fornecedor}</option>)}
                  </select>
                </div>
              )}
              <button className="btn btn-primary btn-block" disabled={enviando} onClick={avancar}>{PROXIMO_PASSO[q.status].rotulo}</button>
              {emCotacao && <button className="btn btn-block btn-danger" disabled={enviando} onClick={apagar}>Apagar cotação</button>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// A tabela item × loja. No celular ela rola para o lado.
function Quadro({ q, quadro, socio, emCotacao, enviando, onEditar, onTirar, onPdf, podeEscolher, onEscolher }) {
  if (q.propostas.length === 0) {
    return <p className="label" style={{ padding: '8px 0' }}>{socio ? 'Nenhum fornecedor ainda. Toque em "+ Fornecedor" e coloque o PDF da proposta da loja.' : 'Nenhuma loja ainda.'}</p>
  }
  const f = quadro.fornecedores
  const escolhido = (p) => q.escolhida && p.fornecedor === q.escolhida
  return (
    <>
      <div className="cot-tabela-rola" data-sem-puxar>
      <table className="cot-tabela">
        <thead>
          <tr>
            <th className="cot-item">Item</th>
            <th>Qtd.</th>
            {f.map((p) => (
              <th key={p.id} className={escolhido(p) ? 'escolhido' : ''}>
                <span className="cot-forn">{p.fornecedor}</span>
                {escolhido(p) && <span className="tag green">Escolhido</span>}
                {p.menor && !escolhido(p) && <span className="tag green">Menor total</span>}
              </th>
            ))}
          </tr>
        </thead>
        {!quadro.semItens && (
          <tbody>
            {quadro.linhas.map((l) => (
              <tr key={l.item.id}>
                <td className="cot-item">{l.item.descricao}</td>
                <td className="num">{numBR(l.item.quantidade)} {l.item.unidade ?? ''}</td>
                {l.celulas.map((c) => (
                  <td key={c.propostaId} className={`num${c.menor ? ' cot-menor' : ''}`}>
                    {c.total === null ? <span className="label">não cotou</span> : <><b>{reais(c.total)}</b><br /><span className="label">{reais(c.unit)} un.</span></>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        )}
        <tfoot>
          {!quadro.semItens && <tr><td colSpan={2}>Frete</td>{f.map((p) => <td key={p.id} className="num">{p.frete ? reais(p.frete) : '—'}</td>)}</tr>}
          {f.some((p) => p.descontoValor > 0) && <tr><td colSpan={2}>Desconto</td>{f.map((p) => <td key={p.id} className="num">{p.descontoValor > 0 ? <>− {reais(p.descontoValor)}{p.desconto_tipo === 'pct' && <><br /><span className="label">{numBR(p.desconto)}%</span></>}</> : '—'}</td>)}</tr>}
          <tr className="cot-total"><td colSpan={2}>Total</td>{f.map((p) => <td key={p.id} className={`num${p.menor ? ' cot-menor' : ''}`}>{reais(p.total)}{p.faltam > 0 && <><br /><span className="label">faltam {p.faltam}</span></>}</td>)}</tr>
          {f.some((p) => p.prazo) && <tr><td colSpan={2}>Entrega</td>{f.map((p) => <td key={p.id}>{p.prazo ?? '—'}</td>)}</tr>}
          <tr><td colSpan={2}>Pagamento</td>{f.map((p) => <td key={p.id} className="cot-pag">{p.condicoes ?? '—'}</td>)}</tr>
          {f.some((p) => p.observacao) && <tr><td colSpan={2}>Observação</td>{f.map((p) => <td key={p.id} className="cot-obs">{p.observacao ?? '—'}</td>)}</tr>}
        </tfoot>
      </table>
      </div>
      <div className="cot-lojas">
        {f.map((p) => (
          <div key={p.id} className={`cot-loja${escolhido(p) ? ' escolhido' : ''}`}>
            <div className="cot-loja-topo">
              <b>{p.fornecedor}</b>
              {escolhido(p) ? <span className="tag green">{podeEscolher ? 'Sua escolha' : 'Escolhido'}</span> : p.menor && <span className="tag green">Menor total</span>}
            </div>
            <span className="num cot-loja-total">{reais(p.total)}</span>
            <span className="label">{[p.descontoValor > 0 && `Desconto: ${reais(p.descontoValor)}`, p.prazo && `Entrega: ${p.prazo}`, p.faltam ? `${p.faltam} ${p.faltam === 1 ? 'item' : 'itens'} sem preço` : null].filter(Boolean).join(' · ') || ' '}</span>
            {p.condicoes && <span className="label cot-pag">{p.condicoes}</span>}
            <div className="cot-loja-acoes">
              {p.arquivo ? <button type="button" className="btn-texto" onClick={() => onPdf(p.arquivo)}>Abrir PDF da proposta</button> : <span className="label">sem PDF</span>}
              {socio && emCotacao && <>
                <button type="button" className="btn-texto" onClick={() => onEditar(p)} disabled={enviando}>Editar</button>
                <button type="button" className="btn-texto" onClick={() => onTirar(p)} disabled={enviando}>Tirar</button>
              </>}
            </div>
            {podeEscolher && !escolhido(p) && <button type="button" className="btn btn-primary btn-block" onClick={() => onEscolher(p)} disabled={enviando}>Escolho esta loja</button>}
          </div>
        ))}
      </div>
    </>
  )
}

const ITEM_VAZIO = { descricao: '', unidade: '', quantidade: '' }

function EditorItens({ itens, setItens }) {
  const muda = (k, campo) => (e) => setItens(itens.map((x, j) => (j === k ? { ...x, [campo]: e.target.value } : x)))
  return (
    <>
      {itens.map((it, k) => (
        <div key={it.id ?? `n${k}`} className="cot-item-form">
          <div className="field"><label className="label" htmlFor={`it-d${k}`}>Item {k + 1}</label>
            <input id={`it-d${k}`} value={it.descricao} onChange={muda(k, 'descricao')} placeholder="Ex.: Porcelanato 60×60 acetinado" /></div>
          <div className="field"><label className="label" htmlFor={`it-u${k}`}>Unid.</label>
            <input id={`it-u${k}`} value={it.unidade ?? ''} onChange={muda(k, 'unidade')} placeholder="m²" /></div>
          <div className="field"><label className="label" htmlFor={`it-q${k}`}>Qtd.</label>
            <input id={`it-q${k}`} inputMode="decimal" value={it.quantidade} onChange={muda(k, 'quantidade')} placeholder="70" /></div>
          <button type="button" className="btn-texto cot-item-tirar" aria-label={`Tirar item ${k + 1}`} onClick={() => setItens(itens.filter((_, j) => j !== k))}>×</button>
        </div>
      ))}
      <button type="button" className="btn btn-block" onClick={() => setItens([...itens, { ...ITEM_VAZIO }])}>+ Mais um item</button>
    </>
  )
}

// Nova cotação: o que está sendo comprado e a lista de itens.
function FormCotacao({ onSalva }) {
  const [titulo, setTitulo] = useState('')
  const [itens, setItens] = useState([{ ...ITEM_VAZIO }, { ...ITEM_VAZIO }, { ...ITEM_VAZIO }])
  const [erro, setErro] = useState('')
  const [salvando, rodar] = useOcupado()
  const salvar = (e) => {
    e.preventDefault()
    rodar(async () => {
      const r = await criarCotacao({ titulo, itens })
      if (r.erro) return setErro(r.erro)
      onSalva(r.data.id)
    })
  }
  return (
    <form className="panel" onSubmit={salvar} noValidate>
      <div className="field"><label className="label" htmlFor="q-t">O que está sendo cotado</label>
        <input id="q-t" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Revestimentos dos banheiros" /></div>
      <span className="label">Itens (a mesma lista vai para todas as lojas)</span>
      <EditorItens itens={itens} setItens={setItens} />
      {erro && <p className="acesso-erro">{erro}</p>}
      <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 10 }} disabled={salvando}>{salvando ? 'Salvando…' : 'Criar cotação'}</button>
      <span className="form-nota">Depois você coloca cada loja com o PDF da proposta. O cliente só vê depois de "Enviar ao cliente".</span>
    </form>
  )
}

function FormItens({ inicial, onSalvar, onCancelar }) {
  const [itens, setItens] = useState(inicial.map((i) => ({ ...i, quantidade: numBR(i.quantidade) })))
  const [erro, setErro] = useState('')
  const [salvando, rodar] = useOcupado()
  return (
    <div className="panel">
      <span className="label">Itens da cotação</span>
      <EditorItens itens={itens} setItens={setItens} />
      <span className="form-nota">Item que sai leva junto os preços dele em todas as lojas.</span>
      {erro && <p className="acesso-erro">{erro}</p>}
      <div className="cot-botoes">
        <button className="btn" onClick={onCancelar} disabled={salvando}>Cancelar</button>
        <button className="btn btn-primary" disabled={salvando} onClick={() => rodar(async () => { const e = await onSalvar(itens); if (e) setErro(e) })}>{salvando ? 'Salvando…' : 'Salvar itens'}</button>
      </div>
    </div>
  )
}

// Uma loja: o PDF da proposta (aberto ao lado, no computador) e os valores digitados olhando o PDF.
function FormFornecedor({ q, proposta, onSalvo, onCancelar }) {
  const [d, setD] = useState(() => ({
    id: proposta?.id, fornecedor: proposta?.fornecedor ?? '', prazo: proposta?.prazo ?? '', condicoes: proposta?.condicoes ?? '',
    frete: proposta?.frete ? numBR(proposta.frete) : '', observacao: proposta?.observacao ?? '',
    desconto: proposta?.desconto ? numBR(proposta.desconto) : '', desconto_tipo: proposta?.desconto_tipo ?? 'reais',
    precos: Object.fromEntries(q.itens.map((i) => [i.id, proposta?.precos?.[i.id] !== undefined ? numBR(proposta.precos[i.id]) : ''])),
  }))
  const [arquivo, setArquivo] = useState(null)
  const [verPdf, setVerPdf] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, rodar] = useOcupado()

  // PDF escolhido agora: mostra direto do aparelho. Já salvo: pede o link quando a pessoa quiser ver.
  const escolherArquivo = (e) => {
    const f = e.target.files?.[0] ?? null
    if (verPdf?.startsWith('blob:')) URL.revokeObjectURL(verPdf)
    setArquivo(f)
    setVerPdf(f ? URL.createObjectURL(f) : null)
  }

  const verSalvo = async () => {
    const r = await abrirPropostaPdf(proposta?.arquivo)
    if (r.erro) return setErro(r.erro)
    setVerPdf(r.data)
  }

  const muda = (c) => (e) => setD({ ...d, [c]: e.target.value })
  const mudaPreco = (id) => (e) => setD({ ...d, precos: { ...d.precos, [id]: e.target.value } })
  const totalItem = (i) => { const v = lerNumero(d.precos[i.id]); return v === null ? null : arred(v * i.quantidade) }
  const subtotal = arred(q.itens.reduce((s, i) => s + (totalItem(i) ?? 0), 0))
  const abate = valorDoDesconto(subtotal, lerNumero(d.desconto) ?? 0, d.desconto_tipo)
  const total = arred(subtotal + (lerNumero(d.frete) ?? 0) - abate)

  const salvar = (e) => {
    e.preventDefault()
    setErro('')
    rodar(async () => {
      const r = await salvarFornecedor(q, d, arquivo)
      if (r.erro) return setErro(r.erro)
      onSalvo()
    })
  }

  return (
    <div className={`cot-forn-area${verPdf ? ' com-pdf' : ''}`}>
      <form className="panel" onSubmit={salvar} noValidate>
        <strong>{proposta ? `Editar ${proposta.fornecedor}` : 'Novo fornecedor'}</strong>
        <div className="field"><label className="label" htmlFor="f-nome">Loja</label>
          <input id="f-nome" value={d.fornecedor} onChange={muda('fornecedor')} placeholder="Ex.: Casa do Construtor" /></div>
        <div className="field">
          <label className="label" htmlFor="f-pdf">PDF da proposta da loja</label>
          <input id="f-pdf" type="file" accept="application/pdf,image/*" onChange={escolherArquivo} />
          {!arquivo && proposta?.arquivo && <button type="button" className="btn-texto" onClick={verSalvo}>Ver o PDF já anexado</button>}
        </div>
        {q.itens.length > 0 && (
          <div className="cot-precos">
            <span className="label">Valor unitário de cada item (deixe vazio se a loja não cotou)</span>
            {q.itens.map((i) => (
              <div key={i.id} className="cot-preco-linha">
                <label htmlFor={`p-${i.id}`}>{i.descricao}<span className="label"> {numBR(i.quantidade)} {i.unidade ?? ''}</span></label>
                <input id={`p-${i.id}`} inputMode="decimal" value={d.precos[i.id]} onChange={mudaPreco(i.id)} placeholder="R$ un." />
                <span className="num cot-preco-total">{totalItem(i) === null ? '—' : reais(totalItem(i))}</span>
              </div>
            ))}
          </div>
        )}
        {/* Só frete, desconto e condições de pagamento (pedido da Manuela, 18/12/2026). */}
        <div className="cot-campos cot-campos-2">
          <div className="field"><label className="label" htmlFor="f-frete">Frete (R$)</label>
            <input id="f-frete" inputMode="decimal" value={d.frete} onChange={muda('frete')} placeholder="0,00" /></div>
          <div className="field">
            <label className="label" htmlFor="f-desc">Desconto</label>
            <div className="cot-desconto">
              <input id="f-desc" inputMode="decimal" value={d.desconto} onChange={muda('desconto')} placeholder={d.desconto_tipo === 'pct' ? '0' : '0,00'} />
              <div className="seg cot-desc-tipo" role="group" aria-label="Desconto em">
                {[['reais', 'R$'], ['pct', '%']].map(([k, n]) => (
                  <button key={k} type="button" aria-pressed={d.desconto_tipo === k} onClick={() => setD({ ...d, desconto_tipo: k })}>{n}</button>
                ))}
              </div>
            </div>
            {abate > 0 && <span className="label">{d.desconto_tipo === 'pct' ? `Tira ${reais(abate)} dos itens` : 'Tira do total da loja'}</span>}
          </div>
        </div>
        <div className="field"><label className="label" htmlFor="f-pag">Condições de pagamento</label>
          <textarea id="f-pag" rows={3} value={d.condicoes} onChange={muda('condicoes')}
            placeholder={'Ex.:\n5% de desconto no Pix\n3x sem juros no cartão'} /></div>
        <p className="cot-soma">Total desta loja: <b className="num">{reais(total)}</b>{abate > 0 && <span className="label"> (já com {reais(abate)} de desconto)</span>}</p>
        {erro && <p className="acesso-erro">{erro}</p>}
        <div className="cot-botoes">
          <button type="button" className="btn" onClick={onCancelar} disabled={salvando}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar fornecedor'}</button>
        </div>
      </form>
      {verPdf && (
        <div className="panel cot-pdf">
          <div className="cot-pdf-topo"><span className="label">Proposta da loja</span><a className="btn-texto" href={verPdf} target="_blank" rel="noreferrer">Abrir em outra aba</a></div>
          <iframe title="PDF da proposta" src={verPdf} />
        </div>
      )}
    </div>
  )
}
