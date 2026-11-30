import { Carregando, Icon, Vazio, useCarregar } from '../components'
import { HOJE, buscarBaseGestao, carregarCronograma, listarDiarios, listarFotos, listarMedicoes } from '../lib/dados'
import { montarDashboard, resumirObra, saudacao } from '../lib/dashboard'
import { dataBR, ddmm } from '../lib/formato'
import { useObra } from '../lib/ObraContext'
import { porcento, reais } from '../lib/orcamento'
import { carregarResumoOrcamento } from './orcamento'

// Tela inicial (Dashboard). Sócio: todas as obras. Cliente: só a obra dele, só o aprovado.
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
function Anel({ fracao, tamanho = 76, grossura = 8, claro = false }) {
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
      <span className="dash-anel-n num">{Math.round(f * 100)}%</span>
    </div>
  )
}

function Barras({ previsto, realizado }) {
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
    </div>
  )
}

function Selo({ obra }) {
  if (obra.atrasoEntrega > 0) return <span className="tag solid-red">−{plural(obra.atrasoEntrega, 'dia', 'dias')} no término</span>
  if (obra.saude === 'Atenção') return <span className="tag amber">Atenção</span>
  return <span className="tag green">No prazo</span>
}

// ---------- Sócio ----------
async function carregarSocio() {
  const b = await buscarBaseGestao()
  if (b.erro) return b
  return { data: montarDashboard(b.data, HOJE), erro: null }
}

function InicioSocio({ usuario, goto }) {
  const estado = useCarregar(carregarSocio)
  const { trocarObra } = useObra()
  const abrir = (id, tela = 'evolucao') => { trocarObra(id); goto(tela, {}, id) }
  const d = estado.data
  const t = d?.totais
  return (
    <Carregando estado={estado}>
      {d && (
        <div className="dash">
          <section className="dash-hero">
            <h1>{saudacao()}, {primeiroNome(usuario.nome)}.</h1>
            <p>
              {dataPorExtenso(HOJE)} · {plural(t.obras, 'obra', 'obras')}
              {t.obras > 0 && ` · ${t.pedemAtencao ? plural(t.pedemAtencao, 'pede atenção', 'pedem atenção') : 'todas no prazo'}`}
            </p>
            <div className="dash-kpis">
              <div className="dash-kpi"><b className="num">{porcento(t.realizadoMedio)}</b><span>realizado médio</span><small>previsto {porcento(t.previstoMedio)}</small></div>
              <div className="dash-kpi"><b className="num">{t.efetivoHoje}</b><span>pessoas na obra hoje</span><small>{plural(t.obrasComDiarioHoje, 'obra com diário', 'obras com diário')}</small></div>
              <div className="dash-kpi"><b className="num">{t.servicosAtrasados}</b><span>serviços atrasados</span><small>em todas as obras</small></div>
              <div className="dash-kpi"><b className="num">{t.diariosParaAprovar}</b><span>diários para aprovar</span><small>enviados pela equipe</small></div>
            </div>
          </section>

          {d.obras.length === 0 ? (
            <Vazio icone="obra" titulo="Nenhuma obra em andamento" texto="Cadastre a primeira obra para ela aparecer aqui."
              botao="Cadastrar obra" onBotao={() => goto('fichaObra', { nova: true })} />
          ) : (
            <div className="dash-corpo">
              <div className="dash-obras">
                {d.obras.map((o) => (
                  <button key={o.id} className="dash-obra" onClick={() => abrir(o.id)}>
                    <span className="dash-obra-topo">
                      <span>
                        <span className="dash-obra-nome">{o.nome}</span>
                        <span className="label">{o.codigo} · entrega {ddmm(o.previsao)}</span>
                      </span>
                      <Selo obra={o} />
                    </span>
                    {o.totalServicos === 0 ? (
                      <span className="label dash-sem">Sem cronograma ainda. Importe o orçamento para começar.</span>
                    ) : (
                      <span className="dash-obra-meio">
                        <Anel fracao={o.realizado} />
                        <Barras previsto={o.previsto} realizado={o.realizado} />
                      </span>
                    )}
                    <span className="dash-obra-pe">
                      <span><b className="num">{o.concluidos}/{o.totalServicos}</b> serviços concluídos</span>
                      <span>Último diário <b className="num">{o.ultimoDiario ? ddmm(o.ultimoDiario) : '—'}</b></span>
                    </span>
                  </button>
                ))}
              </div>

              <aside className="dash-atencao panel">
                <div className="dash-atencao-topo"><h2>Atenção</h2><span className="label">{d.atencao.length}</span></div>
                {d.atencao.length === 0 ? (
                  <p className="label">Nada pedindo atenção agora.</p>
                ) : (
                  <ul>
                    {d.atencao.slice(0, 8).map((a, i) => (
                      <li key={i}>
                        <button onClick={() => abrir(a.obra.id, a.tipo === 'diario' ? 'diario' : a.tipo === 'tarefa' ? 'tarefas' : 'cronograma')}>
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
  const d = estado.data
  const o = d?.obraResumo
  const atras = o && o.diferenca <= -1
  return (
    <Carregando estado={estado}>
      {d && !d.obra && <Vazio icone="obra" titulo="Nenhuma obra liberada para você" texto="Fale com a engenharia para vincular a sua obra à sua conta." />}
      {d?.obra && (
        <div className="dash">
          <section className="dash-hero dash-hero-cliente">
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
            {o.totalServicos > 0 && (
              <div className="dash-hero-avanco">
                <Anel fracao={o.realizado} tamanho={112} grossura={10} claro />
                <Barras previsto={o.previsto} realizado={o.realizado} />
              </div>
            )}
          </section>

          {o.totalServicos === 0 ? (
            <Vazio icone="home" titulo="A obra ainda não começou" texto="Assim que o cronograma estiver pronto e o primeiro diário for aprovado, o avanço aparece aqui." />
          ) : (
            <div className="dash-cliente">
              {d.proximoPagamento && (
                <button className={`panel dash-bloco dash-largo dash-pagar ${d.proximoPagamento.vencimento < HOJE ? 'vencido' : ''}`} onClick={() => goto('pagamentos')}>
                  <span className="label">{d.proximoPagamento.vencimento < HOJE ? 'Pagamento vencido' : 'Próximo pagamento'}</span>
                  <b className="num">{reais(d.proximoPagamento.valor_total)}</b>
                  <span>Medição {d.proximoPagamento.numero} · vence em {dataBR(d.proximoPagamento.vencimento)}</span>
                </button>
              )}
              <div className="panel dash-bloco">
                <h2>Acontecendo agora</h2>
                {o.emAndamento.length === 0 ? <p className="label">Nenhum serviço em andamento hoje.</p> : o.emAndamento.map((s) => (
                  <div key={s.id} className="dash-linha">
                    <span>{s.nome}</span><b className="num">{porcento(s.pct)}</b>
                    <span className="bar"><i style={{ width: `${s.pct * 100}%` }}></i></span>
                  </div>
                ))}
              </div>
              <div className="panel dash-bloco">
                <h2>Próximas etapas</h2>
                {o.proximos.length === 0 ? <p className="label">Tudo o que estava planejado já começou.</p> : o.proximos.map((s) => (
                  <div key={s.id} className="dash-linha dash-linha-data">
                    <span>{s.nome}</span><span className="label">a partir de <b className="num">{ddmm(s.inicio)}</b></span>
                  </div>
                ))}
              </div>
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
