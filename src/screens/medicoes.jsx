import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { pode } from '../lib/permissoes'
import { Carregando, Icon, Titulo, Vazio, useAviso, useCarregar, useOcupado } from '../components'
import {
  HOJE, buscarBaseReceber, buscarObraAtual, buscarOrcamento, buscarPix, desfazerPagamento, excluirMedicao, fecharMedicao,
  listarAditivos, listarMedicoes, marcarMedicaoPaga, mudarVencimento, salvarMedicao,
} from '../lib/dados'
import { dataBR, ddmm } from '../lib/formato'
import { STATUS_MEDICAO, conferirLancamentos, contasAReceber, montarPlanilha, resumoDaObra, valorDoPercentual } from '../lib/medicoes'
import { useObra } from '../lib/ObraContext'
import { porcento, reais } from '../lib/orcamento'
import { separarPagamentos } from '../lib/pagamentos'
import { codigoPix } from '../lib/pix'

const COR = { Rascunho: 'slate', Fechada: 'amber', Paga: 'green' }
const ROTULO = { Rascunho: 'Rascunho', Fechada: 'A receber', Paga: 'Paga' }
const pctBR = (p) => `${Math.round(p * 10000) / 10000}`.replace('.', ',')

async function carregarObraEMedicoes() {
  const [o, m] = await Promise.all([buscarOrcamento(), listarMedicoes()])
  if (o.erro || m.erro) return { data: null, erro: o.erro ?? m.erro }
  return { data: { orcamento: o.data, medicoes: m.data }, erro: null }
}

// Resumo como a aba Resumo da planilha: contratado, pago, a receber e o que falta medir.
function CartoesResumo({ r, cliente = false }) {
  return (
    <>
      <div className="stats stats-4">
        <div className="stat"><div className="n num money">{reais(r.contrato)}</div><span className="label">Valor contratado</span></div>
        <div className="stat"><div className="n num money c-green">{reais(r.pago)}</div><span className="label">{cliente ? 'Já pago' : 'Recebido'}</span></div>
        <div className="stat"><div className={`n num money ${r.vencido ? 'c-red' : 'c-amber'}`}>{reais(r.solicitado)}</div><span className="label">{cliente ? 'Em aberto' : 'A receber'}</span></div>
        <div className="stat"><div className="n num money">{reais(r.faltaMedir)}</div><span className="label">Falta medir</span></div>
      </div>
      <div className="panel orc-geral">
        <div className="orc-geral-top"><span className="label">{cliente ? 'Quanto da obra já foi pago' : 'Quanto do contrato já foi recebido'}</span><b className="num">{porcento(r.fracaoPaga)}</b></div>
        <div className="bar big done"><i style={{ width: `${Math.min(r.fracaoPaga, 1) * 100}%` }}></i></div>
      </div>
    </>
  )
}

// ---------- Sócio: as medições da obra ----------
export function Medicoes({ goto }) {
  const estado = useCarregar(carregarObraEMedicoes)
  const d = estado.data
  const rascunho = d?.medicoes.find((m) => m.status === STATUS_MEDICAO.rascunho)
  return (
    <>
      <Titulo rotulo="Medições" titulo="Cobranças ao cliente">
        <p>Em cada medição você lança o % de cada item do orçamento. Ao fechar, ela vira conta a pagar do cliente, com o vencimento.</p>
        {d?.orcamento && (
          <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => goto('medicao', rascunho ? { id: rascunho.id } : { nova: true })}>
            {rascunho ? `Continuar a Medição ${rascunho.numero}` : '+ Nova medição'}
          </button>
        )}
      </Titulo>
      <Carregando estado={estado}>
        {d && !d.orcamento && (
          <Vazio icone="orcamento" titulo="Primeiro, o orçamento" texto="A medição usa os itens e valores do orçamento da obra. Importe o estudo de viabilidade em Orçamento."
            botao="Ir para o Orçamento" onBotao={() => goto('orcamento')} />
        )}
        {d?.orcamento && (
          <>
            <div className="section"><CartoesResumo r={resumoDaObra(d.orcamento.itens, d.medicoes, HOJE)} /></div>
            <div className="section">
              {d.medicoes.length === 0 ? (
                <Vazio icone="medicao" titulo="Nenhuma medição ainda" texto="Crie a primeira: marque quanto de cada item foi feito (100%, 10%...). O saldo fica para as próximas." />
              ) : d.medicoes.map((m) => (
                <button key={m.id} className="item" onClick={() => goto('medicao', { id: m.id })}>
                  <span className={`sq ${COR[m.status] === 'slate' ? '' : COR[m.status]}`}></span>
                  <span>
                    <span className="item-title">Medição {m.numero}: {reais(m.valor_total)}</span>
                    <span className="label item-meta" style={{ display: 'block' }}>
                      {dataBR(m.data)}
                      {m.status === STATUS_MEDICAO.fechada && `, vence ${dataBR(m.vencimento)}`}
                      {m.status === STATUS_MEDICAO.paga && `, paga em ${dataBR(m.data_pagamento)}`}
                    </span>
                  </span>
                  <span className={`tag ${m.status === STATUS_MEDICAO.fechada && m.vencimento < HOJE ? 'solid-red' : COR[m.status]}`}>
                    {m.status === STATUS_MEDICAO.fechada && m.vencimento < HOJE ? 'Vencida' : ROTULO[m.status]}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </Carregando>
    </>
  )
}

// ---------- Detalhe: sócio monta, fecha e marca paga; cliente só lê ----------
export function MedicaoDetalhe({ params, usuario, goto }) {
  const estado = useCarregar(carregarObraEMedicoes)
  const d = estado.data
  if (!d) return <Carregando estado={estado} />
  if (!d.orcamento) return <Vazio icone="orcamento" titulo="Esta obra ainda não tem orçamento" texto="A medição usa os itens e valores do orçamento." />
  const atual = params.nova ? null : d.medicoes.find((m) => m.id === params.id)
  if (!params.nova && !atual) return <Vazio titulo="Medição não encontrada nesta obra" texto="Ela pode ser de outra obra." />
  // Sócio, ou alguém da Equipe com o módulo Medições (16/12/2026). Excluir continua só sócio.
  const podeMexer = pode('medicoes.gerar', usuario)
  const editavel = podeMexer && (!atual || atual.status === STATUS_MEDICAO.rascunho)
  return editavel
    ? <EditarMedicao key={atual?.id ?? 'nova'} orcamento={d.orcamento} medicoes={d.medicoes} atual={atual} goto={goto} recarregar={estado.recarregar} />
    : <VerMedicao orcamento={d.orcamento} medicoes={d.medicoes} m={atual} socio={podeMexer} podeExcluir={pode('medicoes.apagar', usuario)} recarregar={estado.recarregar} goto={goto} />
}

function EditarMedicao({ orcamento, medicoes, atual, goto, recarregar }) {
  const numero = atual?.numero ?? Math.max(0, ...medicoes.map((m) => m.numero)) + 1
  const [data, setData] = useState(atual?.data ?? HOJE)
  const [obs, setObs] = useState(atual?.observacao ?? '')
  const [lancados, setLancados] = useState(Object.fromEntries((atual?.itens ?? []).map((i) => [i.servico_id, pctBR(i.percentual)])))
  const [vencimento, setVencimento] = useState('')
  const [erros, setErros] = useState({})
  const [ocupado, rodar] = useOcupado()
  const [aviso, avisar] = useAviso()
  const numeros = Object.fromEntries(Object.entries(lancados).map(([k, v]) => [k, Number(String(v).replace(',', '.')) || 0]))
  const planilha = montarPlanilha(orcamento.itens, medicoes, { id: atual?.id, numero }, numeros)
  const muda = (sid, v) => setLancados({ ...lancados, [sid]: v.replace(/[^\d,.]/g, '') })
  const grupos = [...new Set(planilha.linhas.map((l) => l.frente))]

  const gravar = async () => {
    const c = conferirLancamentos(planilha)
    setErros(c.erros)
    if (c.vazia) { avisar('Lance o % de pelo menos um item.'); return null }
    if (!c.ok) { avisar('Confira os itens destacados.'); return null }
    const lancamentos = planilha.linhas.filter((l) => l.estaPct > 0)
      .map((l) => ({ servico_id: l.id, percentual: Math.round(l.estaPct * 10000) / 10000, valor: valorDoPercentual(l.valor, l.estaPct) }))
    const r = await salvarMedicao({ id: atual?.id, data, observacao: obs, lancamentos })
    if (r.erro) { avisar(r.erro); return null }
    return r.data.id
  }
  const salvar = () => rodar(async () => {
    const id = await gravar()
    if (!id) return
    avisar('Rascunho salvo. O cliente ainda não vê.')
    if (!atual) goto('medicao', { id })
    else recarregar()
  })
  const fechar = () => rodar(async () => {
    if (!vencimento) { avisar('Escolha a data de vencimento para enviar ao cliente.'); return }
    const id = await gravar()
    if (!id) return
    const r = await fecharMedicao(id, vencimento)
    if (r.erro) { avisar(r.erro); return }
    goto('medicao', { id })
  })
  const excluir = () => rodar(async () => {
    if (!window.confirm(`Excluir o rascunho da Medição ${numero}?`)) return
    const r = await excluirMedicao(atual.id)
    if (r.erro) { avisar(r.erro); return }
    goto('medicoes')
  })

  return (
    <>
      <Titulo rotulo={atual ? 'Rascunho: só você e seu sócio veem' : 'Nova medição'} titulo={`Medição ${numero}`}>
        <p>Lance o % de cada item feito neste período. O saldo fica para as próximas medições.</p>
      </Titulo>
      <div className="section">
        <div className="panel form-painel">
          <div className="field"><label className="label" htmlFor="m-data">Data da medição</label>
            <input id="m-data" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
          <div className="field"><label className="label" htmlFor="m-obs">Observação (opcional)</label>
            <input id="m-obs" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: referente à 2ª quinzena de novembro" /></div>
        </div>
      </div>

      <div className="section">
        <div className="med-tabela">
          <div className="med-cab"><span>Item</span><span>Contratado</span><span>Já medido</span><span>Esta medição</span><span>Saldo</span></div>
          {grupos.map((g) => (
            <div key={g} className="med-grupo">
              <div className="med-grupo-nome label">{g}</div>
              {planilha.linhas.filter((l) => l.frente === g).map((l) => (
                <div key={l.id} className={`med-linha ${l.disponivelPct <= 0 ? 'cheio' : ''}`}>
                  <span className="med-item"><span className="label">{l.numero_item}</span> {l.nome}<small className="label">{l.situacao}</small></span>
                  <span className="num med-val" data-rotulo="Contratado">{reais(l.valor)}</span>
                  <span className="num med-val" data-rotulo="Já medido">{pctBR(l.anteriorPct)}%</span>
                  <span className="med-lanca" data-rotulo="Esta medição">
                    {l.disponivelPct > 0 ? (
                      <>
                        <span className="med-input"><input inputMode="decimal" aria-label={`% de ${l.nome}`} value={lancados[l.id] ?? ''} onChange={(e) => muda(l.id, e.target.value)} placeholder="0" />%</span>
                        <button type="button" className="med-tudo" onClick={() => muda(l.id, pctBR(l.disponivelPct))}>{l.anteriorPct > 0 ? 'Saldo' : '100%'}</button>
                        {l.estaValor > 0 && <b className="num">{reais(l.estaValor)}</b>}
                      </>
                    ) : <span className="label c-green">Medido 100%</span>}
                    {erros[l.id] && <span className="acesso-erro">{erros[l.id]}</span>}
                  </span>
                  <span className="num med-val" data-rotulo="Saldo">{reais(l.saldoValor)}</span>
                </div>
              ))}
            </div>
          ))}
          <div className="med-total">
            <span>Total desta medição</span><b className="num">{reais(planilha.totais.esta)}</b>
            <span className="label">Saldo a medir depois desta: {reais(planilha.totais.saldo)}</span>
          </div>
        </div>
      </div>

      <div className="section">
        <div className="panel form-painel">
          <div className="field full"><label className="label" htmlFor="m-venc">Vencimento (para enviar ao cliente)</label>
            <input id="m-venc" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} /></div>
          <button type="button" className="btn" disabled={ocupado} onClick={salvar}>Salvar rascunho</button>
          <button type="button" className="btn btn-primary" disabled={ocupado} onClick={fechar}>{ocupado ? 'Salvando…' : 'Fechar e enviar ao cliente'}</button>
        </div>
        {atual && (
          <div className="zona-excluir">
            <button type="button" className="btn-excluir" disabled={ocupado} onClick={excluir}><Icon nome="lixeira" tamanho={18} />Excluir rascunho</button>
          </div>
        )}
      </div>
      {aviso}
    </>
  )
}

function VerMedicao({ orcamento, medicoes, m, socio, podeExcluir, recarregar, goto }) {
  const planilha = montarPlanilha(orcamento.itens, medicoes, m)
  const medidos = planilha.linhas.filter((l) => l.estaPct > 0)
  const [data, setData] = useState(HOJE)
  const [venc, setVenc] = useState(m.vencimento ?? '')
  const [ocupado, rodar] = useOcupado()
  const [aviso, avisar] = useAviso()
  const acao = (fn, ok) => rodar(async () => {
    const r = await fn()
    if (r.erro) { avisar(r.erro); return }
    avisar(ok)
    recarregar()
  })
  const vencida = m.status === STATUS_MEDICAO.fechada && m.vencimento < HOJE
  const ultima = m.numero === Math.max(...medicoes.map((x) => x.numero))
  const excluir = () => rodar(async () => {
    if (!window.confirm(`Excluir a Medição ${m.numero}? A porcentagem medida volta para os serviços, e a conta a receber dela sai do Financeiro. Não dá para desfazer.`)) return
    const r = await excluirMedicao(m.id)
    if (r.erro) { avisar(r.erro); return }
    goto('medicoes')
  })
  return (
    <>
      <Titulo rotulo={`Medição ${m.numero} · ${dataBR(m.data)}`} titulo={reais(m.valor_total)}>
        <div className="tags">
          <span className={`tag ${vencida ? 'solid-red' : COR[m.status]}`}>
            {m.status === STATUS_MEDICAO.paga ? `Paga em ${dataBR(m.data_pagamento)}` : vencida ? `Vencida em ${dataBR(m.vencimento)}` : `Vence em ${dataBR(m.vencimento)}`}
          </span>
        </div>
        {m.observacao && <p>{m.observacao}</p>}
      </Titulo>

      {/* Cliente: o Pix vem logo em cima, para pagar sem rolar a tela. */}
      {!socio && m.status === STATUS_MEDICAO.fechada && <PagarComPix m={m} socio={false} />}

      <div className="section">
        <div className="med-tabela">
          <div className="med-cab med-cab-ver"><span>Item medido</span><span>Nesta medição</span><span>Acumulado</span><span>Valor</span></div>
          {medidos.map((l) => (
            <div key={l.id} className="med-linha med-linha-ver">
              <span className="med-item"><span className="label">{l.numero_item}</span> {l.nome}<small className="label">{l.frente} · {l.situacao}</small></span>
              <span className="num med-val" data-rotulo="Nesta medição">{pctBR(l.estaPct)}%</span>
              <span className="num med-val" data-rotulo="Acumulado">{pctBR(l.acumPct)}%</span>
              <b className="num med-val" data-rotulo="Valor">{reais(l.estaValor)}</b>
            </div>
          ))}
          <div className="med-total">
            <span>Total da medição</span><b className="num">{reais(m.valor_total)}</b>
            <span className="label">Já medido da obra: {reais(planilha.totais.acumulado)} de {reais(planilha.totais.contrato)} · saldo {reais(planilha.totais.saldo)}</span>
          </div>
        </div>
      </div>

      {socio && m.status === STATUS_MEDICAO.fechada && <PagarComPix m={m} socio />}
      {socio && m.status === STATUS_MEDICAO.fechada && (
        <div className="section">
          <div className="panel form-painel">
            <div className="field"><label className="label" htmlFor="m-pago">O cliente pagou em</label>
              <input id="m-pago" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
            <button type="button" className="btn btn-primary" disabled={ocupado} onClick={() => acao(() => marcarMedicaoPaga(m.id, data), 'Pagamento lançado.')}>Marcar como paga</button>
            <div className="field"><label className="label" htmlFor="m-venc2">Vencimento</label>
              <input id="m-venc2" type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></div>
            <button type="button" className="btn" disabled={ocupado || venc === m.vencimento} onClick={() => acao(() => mudarVencimento(m.id, venc), 'Vencimento alterado.')}>Mudar vencimento</button>
          </div>
        </div>
      )}
      {socio && m.status === STATUS_MEDICAO.paga && (
        <div className="section">
          <button type="button" className="btn" disabled={ocupado} onClick={() => window.confirm('Desfazer o pagamento? A medição volta para "a receber".') && acao(() => desfazerPagamento(m.id), 'Pagamento desfeito.')}>Desfazer pagamento</button>
        </div>
      )}
      {podeExcluir && ultima && (
        <div className="section">
          <button type="button" className="btn-excluir" disabled={ocupado} onClick={excluir}><Icon nome="lixeira" tamanho={18} />Excluir medição</button>
        </div>
      )}
      {aviso}
    </>
  )
}

// ---------- Pix da medição (17/12/2026): gratuito, sem banco no meio ----------
// O cliente vê o QR Code e o "Pix copia e cola" com o valor desta medição. O sócio vê o mesmo,
// para mandar pelo WhatsApp. Quem confirma que caiu continua sendo o sócio ("Marcar como paga").
function PagarComPix({ m, socio }) {
  const { obra } = useObra()
  const [pix, setPix] = useState(undefined)
  const [qr, setQr] = useState(null)
  const [aviso, avisar] = useAviso()
  useEffect(() => {
    let vivo = true
    buscarPix().then((r) => { if (vivo) setPix(r.erro ? null : r.data) })
    return () => { vivo = false }
  }, [])
  const codigo = pix?.chave ? codigoPix({ ...pix, valor: m.valor_total, id: `MPA${obra?.codigo ?? ''}MED${m.numero}` }) : null
  useEffect(() => {
    let vivo = true
    if (codigo) QRCode.toDataURL(codigo, { margin: 1, width: 440, errorCorrectionLevel: 'M' }).then((url) => { if (vivo) setQr(url) }, () => {})
    return () => { vivo = false }
  }, [codigo])
  if (pix === undefined) return null
  if (!codigo) {
    return socio
      ? <div className="section"><div className="panel pix-painel"><p className="label">Para o cliente pagar por Pix aqui, cadastre a chave em Financeiro › Cadastros › Pix.</p></div></div>
      : null
  }
  const copiar = (texto, ok) => navigator.clipboard?.writeText(texto).then(() => avisar(ok), () => avisar('Não deu para copiar: selecione o texto e copie.'))
  return (
    <div className="section">
      <div className="panel pix-painel">
        <div className="pix-cab">
          <span className="label">{socio ? 'Pix desta medição (para mandar ao cliente)' : 'Pagar com Pix'}</span>
          <b className="num">{reais(m.valor_total)}</b>
        </div>
        <div className="pix-corpo">
          {qr ? <img className="pix-qr" src={qr} alt="QR Code do Pix desta medição" width="220" height="220" /> : <div className="pix-qr" />}
          <div className="pix-passos">
            <p>Abra o app do seu banco, escolha <b>Pix › Ler QR Code</b> ou <b>Pix copia e cola</b>. O valor já vem preenchido.</p>
            <button type="button" className="btn btn-primary" onClick={() => copiar(codigo, 'Código Pix copiado. Cole no app do banco.')}>Copiar código Pix</button>
            <p className="label pix-quem">Recebedor: {pix.nome} · chave {pix.chave}
              <button type="button" className="pix-link" onClick={() => copiar(pix.chave, 'Chave Pix copiada.')}>copiar chave</button></p>
            {!socio && <p className="label">Depois de pagar, a MPA confirma o recebimento e a medição aparece como paga.</p>}
          </div>
        </div>
      </div>
      {aviso}
    </div>
  )
}

// ---------- Cliente: contas a pagar ----------
async function carregarPagamentos() {
  const [m, o, orc, ad] = await Promise.all([listarMedicoes(), buscarObraAtual(), buscarOrcamento(), listarAditivos()])
  return { data: { medicoes: m.data ?? [], obra: o.data, orcamento: orc.data, aditivos: ad.data ?? [] }, erro: m.erro ?? o.erro ?? orc.erro ?? ad.erro }
}

export function Pagamentos({ goto }) {
  const estado = useCarregar(carregarPagamentos)
  const lista = estado.data?.medicoes ?? []
  const { abertas, vencidas, pagas, totalHoje } = separarPagamentos(lista, HOJE)
  const proxima = [...abertas].sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0]
  const resumo = estado.data?.orcamento ? resumoDaObra(estado.data.orcamento.itens, lista, HOJE) : null
  const linha = (m) => (
    <button key={m.id} className="item" onClick={() => goto('medicao', { id: m.id })}>
      <span className={`sq ${m.status === 'Paga' ? 'green' : m.vencimento < HOJE ? 'red' : 'amber'}`}></span>
      <span>
        <span className="item-title">Medição {m.numero}</span>
        <span className="label item-meta" style={{ display: 'block' }}>
          {m.status === 'Paga' ? `Pago em ${dataBR(m.data_pagamento)}` : `Vence ${dataBR(m.vencimento)}`}
        </span>
      </span>
      <span className="folga"><span className="n num" style={{ fontSize: 22 }}>{reais(m.valor_total)}</span></span>
    </button>
  )
  return (
    <>
      <Titulo rotulo="Financeiro" titulo="O que pagar e o que já foi pago" />
      <Carregando estado={estado}>
        {lista.length === 0 ? (
          <Vazio icone="pagamento" titulo="Nenhum pagamento por enquanto" texto="Quando a engenharia fechar a primeira medição, o valor e a data de pagamento aparecem aqui." />
        ) : (
          <>
            <div className="section">
              {proxima ? (
                <div className={`pag-proximo ${vencidas.length ? 'vencido' : ''}`}>
                  <span className="label">{vencidas.length ? 'Pagamento vencido' : 'Próximo pagamento'}</span>
                  <strong className="num">{reais(vencidas.length ? totalHoje : proxima.valor_total)}</strong>
                  <span>{vencidas.length ? `Venceu em ${dataBR(vencidas[0].vencimento)}` : `Vence em ${dataBR(proxima.vencimento)} · Medição ${proxima.numero}`}</span>
                  <button type="button" className="btn pag-pix" onClick={() => goto('medicao', { id: (vencidas[0] ?? proxima).id })}>Pagar com Pix</button>
                </div>
              ) : (
                <div className="pag-proximo em-dia"><span className="label">Tudo em dia</span><strong>Nenhum pagamento em aberto</strong></div>
              )}
            </div>
            {resumo && <div className="section"><CartoesResumo r={resumo} cliente /></div>}
            {estado.data.aditivos.length > 0 && (
              <div className="section">
                <div className="section-head"><span className="label">Aditivos aprovados (já somados no contrato)</span></div>
                {estado.data.aditivos.map((a) => (
                  <div key={a.id} className="item">
                    <span className="sq green"></span>
                    <span>
                      <span className="item-title">Aditivo {a.numero}: {a.descricao}</span>
                      <span className="label item-meta" style={{ display: 'block' }}>Aprovado em {dataBR(a.aprovado_em ?? a.data)}</span>
                    </span>
                    <span className="folga"><span className="n num" style={{ fontSize: 22 }}>{reais(a.valor)}</span></span>
                  </div>
                ))}
              </div>
            )}
            {abertas.length > 0 && <div className="section"><div className="section-head"><span className="label">A pagar</span></div>{abertas.map(linha)}</div>}
            {pagas.length > 0 && <div className="section"><div className="section-head"><span className="label">Pagos</span></div>{pagas.map(linha)}</div>}
          </>
        )}
      </Carregando>
    </>
  )
}

// ---------- Sócios: contas a receber de todas as obras ----------
async function carregarReceber() {
  const b = await buscarBaseReceber()
  if (b.erro) return b
  return { data: contasAReceber(b.data, HOJE), erro: null }
}

export function Receber({ goto }) {
  const estado = useCarregar(carregarReceber)
  const { trocarObra } = useObra()
  const abrir = (m) => { trocarObra(m.obra.id); goto('medicao', { id: m.id }, m.obra.id) }
  const abrirObra = (id) => { trocarObra(id); goto('medicoes', {}, id) }
  const d = estado.data
  return (
    <>
      <Titulo rotulo="Todas as obras" titulo="Contas a receber">
        <p>Soma as medições fechadas de todas as obras. A obra de demonstração não entra.</p>
      </Titulo>
      <Carregando estado={estado}>
        {d && (
          <>
            <div className="section">
              <div className="stats stats-4">
                <div className="stat"><div className="n num money c-amber">{reais(d.totais.aReceber)}</div><span className="label">A receber</span></div>
                <div className="stat"><div className={`n num money ${d.totais.vencido ? 'c-red' : ''}`}>{reais(d.totais.vencido)}</div><span className="label">Vencido</span></div>
                <div className="stat"><div className="n num money c-green">{reais(d.totais.recebidoNoMes)}</div><span className="label">Recebido no mês</span></div>
                <div className="stat"><div className="n num money">{reais(d.totais.faltaMedir)}</div><span className="label">Falta medir (contratos)</span></div>
              </div>
            </div>
            <div className="section">
              <div className="section-head"><span className="label">Medições em aberto, por vencimento</span></div>
              {d.abertas.length === 0 ? <p className="label">Nenhuma medição em aberto.</p> : d.abertas.map((m) => (
                <button key={m.id} className="item" onClick={() => abrir(m)}>
                  <span className={`sq ${m.vencida ? 'red' : 'amber'}`}></span>
                  <span>
                    <span className="item-title">{m.obra.codigo} · Medição {m.numero}</span>
                    <span className="label item-meta" style={{ display: 'block' }}>{m.obra.nome}</span>
                  </span>
                  <span className="rec-valor">
                    <b className="num">{reais(m.valor_total)}</b>
                    <span className={`tag ${m.vencida ? 'solid-red' : 'amber'}`}>{m.vencida ? `Venceu ${ddmm(m.vencimento)}` : `Vence ${ddmm(m.vencimento)}`}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="section">
              <div className="section-head"><span className="label">Por obra</span></div>
              {d.obras.filter((o) => o.contrato > 0).map((o) => (
                <button key={o.obra.id} className="item" onClick={() => abrirObra(o.obra.id)}>
                  <span className="sq green"></span>
                  <span>
                    <span className="item-title">{o.obra.codigo} · {o.obra.nome}</span>
                    <span className="label item-meta" style={{ display: 'block' }}>
                      Contrato {reais(o.contrato)} · recebido {reais(o.pago)} · a receber {reais(o.solicitado)} · falta medir {reais(o.faltaMedir)}
                    </span>
                    <span className="bar done"><i style={{ width: `${Math.min(o.fracaoPaga, 1) * 100}%` }}></i></span>
                  </span>
                  <b className="num">{porcento(o.fracaoPaga)}</b>
                </button>
              ))}
            </div>
          </>
        )}
      </Carregando>
    </>
  )
}
