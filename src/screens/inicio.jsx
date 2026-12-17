import { useEffect, useState } from 'react'
import { Carregando, Icon, Vazio, useAviso, useCarregar } from '../components'
import { estaAdiado, voltaEm } from '../fin/lib/notificacoes'
import { HOJE, ativarNotificacoes, situacaoNotificacoes, buscarBaseGestao, carregarCronograma, listarDiarios, listarFotos, listarMedicoes } from '../lib/dados'
import { montarDashboard, resumirObra, saudacao } from '../lib/dashboard'
import { dataBR, ddmm } from '../lib/formato'
import { useObra } from '../lib/ObraContext'
import { porcento, reais } from '../lib/orcamento'
import { ehDiaUtil } from '../lib/cronograma'
import { pode } from '../lib/permissoes'
import { carregarResumoOrcamento } from './orcamento'
import { CabecalhoMeses, LegendaCronograma, LinhaEtapa, montarRegua } from './cronograma'

// Tela inicial (Dashboard). Sócio: um cartão por obra. Cliente e arquiteta: o cartão da obra deles,
// com o cronograma inteiro, contando só o aprovado.
export function Inicio(props) {
  return props.perfil === 'cliente' || props.perfil === 'arquiteta' ? <InicioCliente {...props} /> : <InicioSocio {...props} />
}

const primeiroNome = (nome) => String(nome ?? '').trim().split(/\s+/)[0] || ''

function dataPorExtenso(iso) {
  const d = new Date(`${iso}T12:00:00Z`)
  const txt = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

// Anel de avanço: o realizado em volta, o número no meio.
function Anel({ fracao, tamanho = 76, grossura = 8, claro = false, legenda }) {
  const r = (tamanho - grossura) / 2
  const volta = 2 * Math.PI * r
  const f = Math.max(0, Math.min(1, fracao))
  return (
    <div className={`dash-anel ${claro ? 'claro' : ''}`} style={{ width: tamanho, height: tamanho }}>
      <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} aria-hidden="true">
        <circle className="trilho" cx={tamanho / 2} cy={tamanho / 2} r={r} strokeWidth={grossura} fill="none" />
        <circle className="feito" cx={tamanho / 2} cy={tamanho / 2} r={r} strokeWidth={grossura} fill="none"
          strokeDasharray={`${volta * f} ${volta}`} strokeLinecap="round" transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`} />
      </svg>
      <span className="dash-anel-n num">{Math.round(f * 100)}%{legenda && <small>{legenda}</small>}</span>
    </div>
  )
}

function Barras({ previsto, realizado, tempo = null }) {
  const atras = realizado + 0.005 < previsto
  return (
    <div className="dash-barras">
      <div className="dash-barra">
        <span>Previsto</span><b className="num">{porcento(previsto)}</b>
        <span className="bar prev"><i style={{ width: `${Math.min(previsto, 1) * 100}%` }}></i></span>
      </div>
      <div className="dash-barra">
        <span>Realizado</span><b className={`num ${atras ? 'c-red' : 'c-green'}`}>{porcento(realizado)}</b>
        <span className={`bar real ${atras ? 'atras' : ''}`}><i style={{ width: `${Math.min(realizado, 1) * 100}%` }}></i></span>
      </div>
      {tempo !== null && (
        <div className="dash-barra">
          <span>Prazo decorrido</span><b className="num">{porcento(tempo)}</b>
          <span className="bar tempo"><i style={{ width: `${Math.min(tempo, 1) * 100}%` }}></i></span>
        </div>
      )}
    </div>
  )
}

function Selo({ obra }) {
  if (obra.atrasoEntrega > 0) return <span className="tag solid-red">−{plural(obra.atrasoEntrega, 'dia', 'dias')} no término</span>
  if (obra.saude === 'Atenção') return <span className="tag amber">Atenção</span>
  return <span className="tag green">No prazo</span>
}

// Quanto do prazo contratado já passou (0 a 1), em dias corridos.
function prazoDecorrido(o) {
  if (!o.obra.data_inicio || !o.obra.data_entrega) return 0
  const n = (d) => new Date(`${d}T12:00:00Z`).getTime()
  const total = n(o.obra.data_entrega) - n(o.obra.data_inicio)
  if (total <= 0) return 0
  return Math.max(0, Math.min(1, (n(HOJE) - n(o.obra.data_inicio)) / total))
}

function Diario({ o }) {
  const st = o.diarioHoje
  if (st === 'Aprovado') return <span><b className="c-green">Diário aprovado</b><span className="label">o de hoje</span></span>
  if (st === 'Enviado') return <span><b>Diário enviado</b><span className="label">esperando aprovação</span></span>
  if (st === 'Devolvido') return <span><b className="c-red">Diário devolvido</b><span className="label">precisa corrigir</span></span>
  if (st === 'Rascunho') return <span><b className="c-red">Diário pendente</b><span className="label">em rascunho, não enviado</span></span>
  if (HOJE >= o.obra.data_inicio && ehDiaUtil(HOJE)) return <span><b className="c-red">Diário pendente</b><span className="label">ainda não enviado</span></span>
  return <span><b>Sem diário hoje</b><span className="label">último {o.ultimoDiario ? ddmm(o.ultimoDiario) : '—'}</span></span>
}

// O cartão de uma obra na tela inicial: resumo (anel e barras), o cronograma da obra e quatro
// números embaixo. Padrão enviado pela sócia em 30/11/2026. Para o sócio o cronograma vem
// fechado (com muitas obras a tela ficaria comprida) e abre no botão "Ver cronograma";
// o cliente e a arquiteta, que têm uma obra só, veem o cronograma sempre aberto.
function CartaoObra({ o, socio, onAbrir, foto }) {
  const [aberto, setAberto] = useState(!socio)
  const proxima = o.linhas.filter((l) => !l.inicioReal && !l.concluido).sort((a, b) => a.inicio.localeCompare(b.inicio))[0]
  const atrasados = o.atrasados.length
  const tem = o.totalServicos > 0
  const regua = tem && aberto ? montarRegua({ obra: o.obra, linhas: o.linhas, previsaoEntrega: o.previsao }) : null
  return (
    <div className={`dash-obra${socio ? '' : ' dash-largo'}`}>
      {socio && (
        <span className="dash-obra-capa">
          {foto ? <img src={foto} alt="" /> : <Icon nome="obra" tamanho={36} />}
        </span>
      )}
      <span className="dash-obra-topo">
        <span>
          <span className="dash-obra-nome">{o.nome}</span>
          <span className="label">{o.codigo} · entrega {ddmm(o.previsao)}</span>
        </span>
        <Selo obra={o} />
      </span>
      {!tem ? (
        <span className="label dash-sem">{socio ? 'Sem cronograma ainda. Importe o orçamento para começar.' : 'O cronograma aparece aqui assim que a engenharia montar.'}</span>
      ) : (
        <>
          <span className="dash-obra-meio">
            <Anel fracao={o.realizado} tamanho={104} grossura={9} legenda="realizado" />
            <Barras previsto={o.previsto} realizado={o.realizado} tempo={prazoDecorrido(o)} />
          </span>
        </>
      )}
      <span className="dash-obra-grade">
        {socio ? (
          <span><b className="num">{plural(o.efetivoHoje, 'pessoa', 'pessoas')}</b><span className="label">efetivo hoje</span></span>
        ) : (
          <span><b className="num">{ddmm(o.previsao)}</b><span className="label">{o.previsao === o.entrega ? 'entrega prevista, como combinado' : `entrega prevista (combinado ${ddmm(o.entrega)})`}</span></span>
        )}
        {proxima
          ? <span><b>{proxima.nome}</b><span className="label">próxima etapa, começa {ddmm(proxima.inicio)}</span></span>
          : <span><b>Sem próxima etapa</b><span className="label">todas já começaram</span></span>}
        {socio ? (
          <span><b className={atrasados ? 'c-red' : ''}>{plural(atrasados, 'serviço atrasado', 'serviços atrasados')}</b><span className="label">{o.concluidos} de {o.totalServicos} concluídos</span></span>
        ) : (
          <span><b className="num">{o.concluidos} de {o.totalServicos}</b><span className="label">etapas concluídas</span></span>
        )}
        {socio ? <Diario o={o} /> : <span><b className="num">{o.ultimoDiario ? ddmm(o.ultimoDiario) : '—'}</b><span className="label">último diário</span></span>}
      </span>
      {tem && aberto && (
        <span className="dash-obra-crono">
          <span className="dash-obra-crono-topo"><span className="label">Cronograma</span><LegendaCronograma /></span>
          <span className="lt dash-lt">
            <CabecalhoMeses regua={regua} />
            {o.linhas.map((l) => <LinhaEtapa key={l.id} l={l} regua={regua} />)}
          </span>
        </span>
      )}
      {socio && (
        <span className="dash-obra-acoes">
          {tem && (
            <button type="button" className="btn" aria-expanded={aberto} onClick={() => setAberto((x) => !x)}>
              {aberto ? 'Esconder cronograma' : 'Ver cronograma'}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onAbrir}>Abrir obra</button>
        </span>
      )}
    </div>
  )
}

// ---------- Sócio ----------
async function carregarSocio() {
  const b = await buscarBaseGestao()
  if (b.erro) return b
  return { data: montarDashboard(b.data, HOJE), erro: null }
}

// Faixa "Ativar notificações" (17/12/2026, igual à do Gestão MPA antigo). Só para os sócios.
// Some quando o aparelho já recebe os avisos. "Agora não" esconde por 7 dias neste aparelho.
const ADIADO = 'mpa-avisos-adiado-ate'
const TEXTO_AVISO = {
  desligado: 'Receba os avisos neste aparelho: resumo às 7h, 1 hora antes das tarefas com hora, contas que vencem e o que atrasou.',
  instalar: 'No iPhone, os avisos só chegam com o app na Tela de Início. Toque em Compartilhar (o quadrado com a seta), depois em "Adicionar à Tela de Início". Abra o app pelo ícone novo e toque em Ativar.',
  bloqueado: 'As notificações estão bloqueadas neste aparelho. Libere nos Ajustes (Notificações, Gestão MPA) e abra o app de novo.',
}
const lerAdiado = () => { try { return localStorage.getItem(ADIADO) } catch { return null } }

function AvisoCelular() {
  const [situacao, setSituacao] = useState(null)
  const [ligando, setLigando] = useState(false)
  const [aviso, mostrar] = useAviso()
  useEffect(() => {
    let vivo = true
    if (!estaAdiado(lerAdiado(), Date.now())) situacaoNotificacoes().then((res) => { if (vivo) setSituacao(res.data) })
    return () => { vivo = false }
  }, [])

  const ativar = async () => {
    setLigando(true)
    const res = await ativarNotificacoes()
    setLigando(false)
    if (res.erro) { mostrar(res.erro); setSituacao((await situacaoNotificacoes()).data); return }
    setSituacao('ativo')
    mostrar('Notificações ligadas neste aparelho.')
  }
  const depois = () => {
    try { localStorage.setItem(ADIADO, String(voltaEm(Date.now()))) } catch { /* sem guardar, volta na próxima vez */ }
    setSituacao(null)
  }
  if (!TEXTO_AVISO[situacao]) return aviso
  return (
    <>
      <div className="aviso-cel" role="region" aria-label="Notificações">
        <span className="aviso-cel-ic"><Icon nome="sino" tamanho={20} /></span>
        <p>{TEXTO_AVISO[situacao]}</p>
        <div className="aviso-cel-acoes">
          {situacao === 'desligado' && (
            <button className="btn btn-primary" onClick={ativar} disabled={ligando}>{ligando ? 'Ligando…' : 'Ativar notificações'}</button>
          )}
          <button className="btn" onClick={depois}>Agora não</button>
        </div>
      </div>
      {aviso}
    </>
  )
}

function InicioSocio({ usuario, goto }) {
  const estado = useCarregar(carregarSocio)
  const { obras, trocarObra } = useObra()
  const fotoDe = (id) => obras.find((x) => x.id === id)?.foto ?? null
  const abrir = (id, tela = 'evolucao') => { trocarObra(id); goto(tela, {}, id) }
  const d = estado.data
  const t = d?.totais
  return (
    <Carregando estado={estado}>
      {d && (
        <div className="dash">
          <div className="dash-cab">
            <div>
              <h1>Painel</h1>
              <p>{saudacao()}, {primeiroNome(usuario.nome)} · {dataPorExtenso(HOJE)}</p>
            </div>
            {pode('obra.criar', usuario) && <button className="btn btn-primary" onClick={() => goto('fichaObra', { nova: true })}>+ Nova obra</button>}
          </div>
          <AvisoCelular />
          <section className="dash-numeros">
            <div className="dash-numero escuro">
              <span>Realizado médio</span>
              <b className="num">{porcento(t.realizadoMedio)}</b>
              <span className="bar"><i style={{ width: `${Math.min(t.realizadoMedio, 1) * 100}%` }}></i></span>
              <small>previsto {porcento(t.previstoMedio)}</small>
            </div>
            <div className="dash-numero">
              <span>Obras em andamento</span>
              <b className="num">{t.obras}</b>
              <small>{t.obras > 0 ? (t.pedemAtencao ? plural(t.pedemAtencao, 'pede atenção', 'pedem atenção') : 'todas no prazo') : 'nenhuma ainda'}</small>
            </div>
            <div className="dash-numero">
              <span>Pessoas na obra hoje</span>
              <b className="num">{t.efetivoHoje}</b>
              <small>{plural(t.obrasComDiarioHoje, 'obra com diário', 'obras com diário')}</small>
            </div>
            <div className="dash-numero">
              <span>Diários para aprovar</span>
              <b className="num">{t.diariosParaAprovar}</b>
              <small className={t.servicosAtrasados ? 'c-red' : ''}>{plural(t.servicosAtrasados, 'serviço atrasado', 'serviços atrasados')}</small>
            </div>
          </section>

          {d.obras.length === 0 ? (
            <Vazio icone="obra" titulo="Nenhuma obra em andamento" texto="Cadastre a primeira obra para ela aparecer aqui."
              botao="Cadastrar obra" onBotao={() => goto('fichaObra', { nova: true })} />
          ) : (
            <div className="dash-corpo">
              <div className="dash-obras">
                <div className="dash-secao"><h2>Obras em andamento</h2><button className="btn-texto" onClick={() => goto('obras')}>Ver todas</button></div>
                {d.obras.map((o) => <CartaoObra key={o.id} o={o} socio foto={fotoDe(o.id)} onAbrir={() => abrir(o.id, 'cronograma')} />)}
              </div>

              <aside className="dash-atencao panel">
                <div className="dash-atencao-topo"><h2>Atenção</h2><span className="label">{d.atencao.length}</span></div>
                {d.atencao.length === 0 ? (
                  <p className="label">Nada pedindo atenção agora.</p>
                ) : (
                  <ul>
                    {d.atencao.slice(0, 8).map((a, i) => (
                      <li key={i}>
                        <button onClick={() => abrir(a.obra.id, a.tipo === 'diario' ? 'diario' : 'cronograma')}>
                          <span className={`dash-ponto ${a.cor}`}></span>
                          <span className="dash-aviso">
                            <b>{a.titulo}</b>
                            <span className="label">{a.obra.nome}{a.detalhe ? ` · ${a.detalhe}` : ''}</span>
                          </span>
                          <Icon nome="abrir" tamanho={18} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </aside>
            </div>
          )}
        </div>
      )}
    </Carregando>
  )
}

// ---------- Cliente ----------
// A arquiteta (30/11/2026) vê o mesmo retrato, sem orçamento e sem pagamento: nem pede esses dados.
const VAZIO_OK = Promise.resolve({ data: null, erro: null })
async function carregarCliente(perfil) {
  const arquiteta = perfil === 'arquiteta'
  const [r, c, dl, f, m] = await Promise.all([
    arquiteta ? VAZIO_OK : carregarResumoOrcamento('cliente'), carregarCronograma(), listarDiarios(), listarFotos(),
    arquiteta ? Promise.resolve({ data: [], erro: null }) : listarMedicoes(),
  ])
  const erro = r.erro ?? c.erro ?? dl.erro ?? f.erro ?? m.erro
  if (erro) return { data: null, erro }
  const { obra, servicos, execucoes } = c.data
  if (!obra) return { data: { obra: null }, erro: null }
  return {
    data: {
      obra,
      resumo: r.data?.resumo ?? null,
      obraResumo: resumirObra({ obra, servicos, execucoes, diarios: dl.data }, HOJE, 'cliente'),
      fotos: f.data,
      // A próxima conta a pagar (medição fechada e ainda não paga), a que vence primeiro.
      proximoPagamento: (m.data ?? []).filter((x) => x.status === 'Fechada').sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] ?? null,
    },
    erro: null,
  }
}

function InicioCliente({ usuario, goto, perfil }) {
  const estado = useCarregar(() => carregarCliente(perfil))
  const { obra: obraAberta } = useObra()
  const d = estado.data
  const o = d?.obraResumo
  const atras = o && o.diferenca <= -1
  return (
    <Carregando estado={estado}>
      {d && !d.obra && <Vazio icone="obra" titulo="Nenhuma obra liberada para você" texto="Fale com a engenharia para vincular a sua obra à sua conta." />}
      {d?.obra && (
        <div className="dash">
          <section className={`dash-hero dash-hero-capa${obraAberta?.foto ? ' com-foto' : ''}`}>
            {obraAberta?.foto && <img className="dash-hero-foto" src={obraAberta.foto} alt={`Foto de ${d.obra.nome}`} />}
            <div className="dash-hero-texto">
              <h1>{saudacao()}, {primeiroNome(usuario.nome)}.</h1>
              <p>{d.obra.nome} · {dataPorExtenso(HOJE)}</p>
              {o.totalServicos > 0 && (
                <p className="dash-hero-frase">
                  {o.atrasoEntrega > 0
                    ? `A entrega está prevista para ${ddmm(o.previsao)}, ${plural(o.atrasoEntrega, 'dia útil', 'dias úteis')} depois do combinado.`
                    : `A entrega segue prevista para ${ddmm(o.previsao)}.`}
                  {' '}{atras ? `A obra está ${Math.abs(o.diferenca).toLocaleString('pt-BR')} ${Math.abs(o.diferenca) === 1 ? 'ponto percentual' : 'pontos percentuais'} atrás do planejado.` : 'A obra está no ritmo planejado.'}
                </p>
              )}
            </div>
          </section>

          {o.totalServicos === 0 ? (
            <Vazio icone="home" titulo="A obra ainda não começou" texto="Assim que o cronograma estiver pronto e o primeiro diário for aprovado, o avanço aparece aqui." />
          ) : (
            <div className="dash-cliente">
              <CartaoObra o={o} socio={false} />
              {d.proximoPagamento && (
                <button className={`panel dash-bloco dash-largo dash-pagar ${d.proximoPagamento.vencimento < HOJE ? 'vencido' : ''}`} onClick={() => goto('pagamentos')}>
                  <span className="label">{d.proximoPagamento.vencimento < HOJE ? 'Pagamento vencido' : 'Próximo pagamento'}</span>
                  <b className="num">{reais(d.proximoPagamento.valor_total)}</b>
                  <span>Medição {d.proximoPagamento.numero} · vence em {dataBR(d.proximoPagamento.vencimento)}</span>
                </button>
              )}
              {d.resumo && (
                <div className="panel dash-bloco dash-largo">
                  <h2>Etapas da obra</h2>
                  {d.resumo.etapas.map((e) => (
                    <div key={e.frente} className="dash-linha">
                      <span>{e.frente}</span><b className={`num ${e.fracao >= 1 ? 'c-green' : ''}`}>{porcento(e.fracao)}</b>
                      <span className={`bar ${e.fracao >= 1 ? 'done' : ''}`}><i style={{ width: `${Math.min(e.fracao, 1) * 100}%` }}></i></span>
                    </div>
                  ))}
                  <button className="link label dash-mais" onClick={() => goto('evolucao')}>Ver a evolução completa</button>
                </div>
              )}
              <div className="panel dash-bloco dash-largo">
                <div className="dash-bloco-topo">
                  <h2>Fotos recentes</h2>
                  <span className="label">Último diário {o.ultimoDiario ? ddmm(o.ultimoDiario) : '—'}</span>
                </div>
                {d.fotos.length === 0 ? <p className="label">As fotos aparecem aqui quando o diário é aprovado.</p> : (
                  <div className="fotos">
                    {d.fotos.slice(0, 6).map((f) => <div key={f.id} className="foto"><span>{ddmm(f.data)}, {f.legenda}</span></div>)}
                  </div>
                )}
                <button className="link label dash-mais" onClick={() => goto('fotos')}>Ver todas as fotos</button>
              </div>
            </div>
          )}
        </div>
      )}
    </Carregando>
  )
}
