import { useState } from 'react'
import { Carregando, Icon, Titulo, Vazio, useAviso, useCarregar, useOcupado } from '../components'
import {
  HOJE, aprovarDiario, buscarDiario, buscarDiarioDoDia, carregarCronograma, devolverDiario,
  enviarDiario, enviarFoto, excluirDiario, excluirFoto, listarContratados, listarDiarios, salvarDiario,
} from '../lib/dados'
import { calcularCascata, soAcompanha, statusQueContam } from '../lib/cronograma'
import { ACOES_DIARIO, STATUS_DIARIO, acoesDoDiario, botoesDePercentual, obraAceitaDiario, pedeAcao } from '../lib/diario'
import { corDoStatusDiario, dataBR, numeroBR, qtd } from '../lib/formato'
import { faltaDoServico } from '../lib/lancamentos'
import { useObra } from '../lib/ObraContext'
import { pode } from '../lib/permissoes'

const CLIMAS = ['Sol', 'Nublado', 'Chuva', 'Chuva forte']
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const diaDaSemana = (iso) => DIAS[new Date(`${iso}T12:00:00`).getDay()]

const prioridade = (perfil, d) => (pedeAcao(perfil, d.status) ? 0 : 1)

// ---------- Lista de diários (Sócio: "Diário"; Auxiliar: "Meus diários"; Cliente: só aprovados) ----------
export function DiarioLista({ perfil, usuario, goto }) {
  const estado = useCarregar(listarDiarios)
  const lista = [...(estado.data ?? [])].sort((a, b) => prioridade(perfil, a) - prioridade(perfil, b))
  const { obra } = useObra()
  const podeLancar = pode('diario.criar', usuario) && obraAceitaDiario(obra)
  return (
    <>
      <Titulo rotulo="Diário de obra" titulo={perfil === 'auxiliar' ? 'Meus diários' : 'Diários da obra'}>
        {podeLancar && (
          <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => goto('diarioDia', { data: HOJE })}>
            Lançar o de hoje
          </button>
        )}
      </Titulo>
      <Carregando estado={estado}>
        {lista.length === 0 ? (
          <Vazio icone="diario" titulo={soAcompanha(perfil) ? 'Nenhum diário aprovado ainda' : 'Nenhum diário lançado ainda'}
            texto={soAcompanha(perfil) ? 'Assim que a equipe registrar o dia e a engenheira aprovar, ele aparece aqui.' : 'Lance o de hoje: equipe, o que foi feito e as fotos.'}
            botao={podeLancar ? 'Lançar o de hoje' : null} onBotao={() => goto('diarioDia', { data: HOJE })} />
        ) : (
          <div className="section">
            {lista.map((d) => (
              <button key={d.id} className="item" onClick={() => goto('diarioDia', { id: d.id })}>
                <span className={`sq ${corDoStatusDiario(d.status)}`}></span>
                <span>
                  <span className="item-title">{diaDaSemana(d.data)}, {dataBR(d.data)}</span>
                  <span className="label item-meta" style={{ display: 'block' }}>
                    {d.qtd_pessoas} pessoas, {d.qtd_servicos} serviços, {d.qtd_fotos} fotos
                  </span>
                  {d.status === STATUS_DIARIO.devolvido && d.comentario_devolucao && (
                    <span className="tags"><span className="tag red">Devolvido: {d.comentario_devolucao}</span></span>
                  )}
                </span>
                <span className={`tag ${corDoStatusDiario(d.status)}`}>{d.status === STATUS_DIARIO.enviado ? 'Aguardando' : d.status}</span>
              </button>
            ))}
          </div>
        )}
      </Carregando>
    </>
  )
}

// ---------- Diário do dia ----------
async function carregarDia(params) {
  const [di, cr, fu] = await Promise.all([
    params.id ? buscarDiario(params.id) : buscarDiarioDoDia(params.data ?? HOJE),
    carregarCronograma(),
    listarContratados(),
  ])
  return { data: { diario: di.data, ...cr.data, contratados: fu.data }, erro: di.erro ?? cr.erro ?? fu.erro }
}

export function DiarioDia({ perfil, params, goto }) {
  const estado = useCarregar(() => carregarDia(params))
  return (
    <Carregando estado={estado}>
      {estado.data && <Formulario perfil={perfil} dados={estado.data} data={params.data ?? HOJE} goto={goto} recarregar={estado.recarregar} />}
    </Carregando>
  )
}

function Formulario({ perfil, dados, data, goto, recarregar }) {
  const { diario, obra, servicos, execucoes, contratados } = dados
  const [aviso, avisar] = useAviso()
  const [salvando, rodar] = useOcupado()
  const d = diario ?? { status: STATUS_DIARIO.rascunho, data, clima_manha: 'Sol', clima_tarde: 'Sol', equipe: [], execucoes: [], fotos: [], qtd_pessoas: 0 }
  const acoes = acoesDoDiario(perfil, d.status, obraAceitaDiario(obra))
  // Só se mexe no conteúdo em Rascunho ou Devolvido; o enviado o sócio só aprova ou devolve.
  const somenteLeitura = acoes !== ACOES_DIARIO.enviar

  const [clima, setClima] = useState([d.clima_manha, d.clima_tarde])
  const [equipe, setEquipe] = useState(d.equipe.map((p) => p.id))
  const [atividades, setAtividades] = useState(Object.fromEntries(d.equipe.map((p) => [p.id, p.atividade])))
  const [ocorrencias, setOcorrencias] = useState(d.ocorrencias ?? '')
  const [lancamentos, setLancamentos] = useState(Object.fromEntries(d.execucoes.map((e) => [e.servico_id, {
    servico_id: e.servico_id, quantidade: e.quantidade ? numeroBR(e.quantidade) : '', qtd_pessoas: String(e.qtd_pessoas), descricao: e.descricao ?? '',
    concluiu: !!e.concluiu,
  }])))
  const [erros, setErros] = useState({})
  const [devolvendo, setDevolvendo] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [mostrarOutros, setMostrarOutros] = useState(false)

  if (soAcompanha(perfil) && !diario) {
    return <Vazio icone="diario" titulo="Diário ainda não aprovado" texto="Este dia ainda não foi aprovado pela engenheira." />
  }

  // Meta do dia e serviços liberados saem da cascata (regra em lib/cronograma.js).
  const c = calcularCascata({ servicos, execucoes, obra, hoje: HOJE, contam: statusQueContam(perfil) })
  const lancado = (sid) => d.execucoes.find((e) => e.servico_id === sid)
  const aberto = c.linhas.filter((l) => !l.concluido || lancado(l.id))
  const liberado = (l) => lancado(l.id) || l.inicioReal || l.deps.every((x) => c.linhas.find((y) => y.id === x)?.concluido)
  // Quem só lê vê o que foi lançado naquele dia, não o que estava liberado.
  const liberados = somenteLeitura ? aberto.filter((l) => lancado(l.id)) : aberto.filter(liberado)
  const outros = aberto.filter((l) => !liberado(l))

  // campo pode ser um objeto com vários campos de uma vez ({ concluiu, quantidade }).
  const mudarLancamento = (sid, campo, valor) => setLancamentos((atual) => ({
    ...atual,
    [sid]: { servico_id: sid, quantidade: '', qtd_pessoas: '', descricao: '', ...atual[sid], ...(typeof campo === 'object' ? campo : { [campo]: valor }) },
  }))

  const doQueEstaNaTela = () => ({
    id: diario?.id, data: d.data, clima_manha: clima[0], clima_tarde: clima[1], ocorrencias, equipe, atividades,
    lancamentos: Object.values(lancamentos),
  })

  // Grava tudo o que está na tela e, se houver, faz o próximo passo (enviar, aprovar).
  const salvar = (ok, depois) => rodar(async () => {
    const r = await salvarDiario(doQueEstaNaTela())
    if (r.erros) { setErros(r.erros); avisar('Confira os campos destacados.'); return }
    if (r.erro) { avisar(r.erro); return }
    setErros({})
    if (depois) {
      const passo = await depois(r.data.id)
      if (passo.erro) { avisar(passo.erro); return }
    }
    avisar(ok)
    recarregar()
  })

  // Foto precisa do diário gravado: se ainda é novo, salva primeiro o que está na tela.
  const porFotos = (arquivos) => rodar(async () => {
    const lista = [...(arquivos ?? [])]
    if (!lista.length) return
    let id = diario?.id
    if (!id) {
      const r = await salvarDiario(doQueEstaNaTela())
      if (r.erros) { setErros(r.erros); avisar('Confira os campos destacados antes de pôr fotos.'); return }
      if (r.erro) { avisar(r.erro); return }
      id = r.data.id
    }
    let enviadas = 0
    for (const arquivo of lista) {
      const r = await enviarFoto(id, arquivo)
      if (r.erro) { avisar(enviadas ? `${enviadas === 1 ? '1 foto enviada' : `${enviadas} fotos enviadas`}. A seguinte não foi: ${r.erro}` : r.erro); recarregar(); return }
      enviadas++
    }
    avisar(enviadas === 1 ? 'Foto enviada.' : `${enviadas} fotos enviadas.`)
    recarregar()
  })

  const tirarFoto = (f) => rodar(async () => {
    if (!window.confirm('Apagar esta foto?')) return
    const r = await excluirFoto(f.id)
    if (r.erro) { avisar(r.erro); return }
    avisar('Foto apagada.')
    recarregar()
  })

  const excluir = () => rodar(async () => {
    if (!window.confirm('Excluir este diário? Saem junto a equipe, os lançamentos e as fotos. Isso não pode ser desfeito.')) return
    const r = await excluirDiario(d.id)
    if (r.erro) { avisar(r.erro); return }
    goto('diario')
  })
  const aprovar = () => rodar(async () => {
    const r = await aprovarDiario(d.id)
    if (r.erro) { avisar(r.erro); return }
    avisar('Diário aprovado. O cliente já pode ver.')
    recarregar()
  })

  const devolver = () => rodar(async () => {
    const r = await devolverDiario(d.id, motivo)
    if (r.erro) { avisar(r.erro); return }
    setDevolvendo(false)
    avisar('Diário devolvido.')
    recarregar()
  })

  return (
    <>
      <Titulo rotulo={`Diário de ${obra.codigo}`} titulo={`${diaDaSemana(d.data)}, ${dataBR(d.data)}`}>
        <div className="tags">
          <span className={`tag ${corDoStatusDiario(d.status)}`}>{diario ? (d.status === STATUS_DIARIO.enviado ? 'Enviado, aguardando aprovação' : d.status) : 'Novo, ainda não salvo'}</span>
        </div>
        {d.enviado_por && <p>Lançado por {d.enviado_por} às {d.enviado_as}</p>}
        {d.status === STATUS_DIARIO.devolvido && d.comentario_devolucao && <p className="c-red"><b>Devolvido:</b> {d.comentario_devolucao}</p>}
      </Titulo>

      <div className="section">
        <div className="section-head"><span className="label" style={{ color: 'var(--ink)' }}>Clima</span></div>
        {['Manhã', 'Tarde'].map((periodo, i) => (
          <div className="clima-row" key={periodo} style={{ marginTop: i ? 14 : 12 }}>
            <span className="label">{periodo}</span>
            <div className="seg">
              {CLIMAS.map((cl) => (
                <button key={cl} aria-pressed={clima[i] === cl} disabled={somenteLeitura}
                  onClick={() => setClima(i ? [clima[0], cl] : [cl, clima[1]])}>{cl}</button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="section">
        <div className="section-head"><span className="label" style={{ color: 'var(--ink)' }}>Equipe do dia</span></div>
        <div className="equipe-total"><span className="n num">{equipe.length || d.qtd_pessoas}</span><span className="label">pessoas na obra</span></div>
        {somenteLeitura ? (
          d.equipe.length === 0 ? <p>Equipe não informada neste dia.</p> : d.equipe.map((p) => (
            <div key={p.id} className="prestador-dia">
              <strong>{p.nome}</strong> <span className="label">{p.funcao}</span>
              <p>{p.atividade || 'Atividade não informada.'}</p>
            </div>
          ))
        ) : (
          contratados.map((f) => (
            <div key={f.id} className="prestador-dia editavel">
              <label className="check">
                <input type="checkbox" checked={equipe.includes(f.id)}
                  onChange={(e) => setEquipe(e.target.checked ? [...equipe, f.id] : equipe.filter((x) => x !== f.id))} />
                <span>{f.nome}</span><small className="label">{f.funcao}</small>
              </label>
              {equipe.includes(f.id) && (
                <div className="field">
                  <label className="label" htmlFor={`at-${f.id}`}>O que {f.nome} fez hoje</label>
                  <input id={`at-${f.id}`} value={atividades[f.id] ?? ''} placeholder="Ex.: assentou o piso do banheiro social"
                    onChange={(e) => setAtividades({ ...atividades, [f.id]: e.target.value })} />
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="section">
        <div className="section-head">
          <span className="label" style={{ color: 'var(--ink)' }}>Serviços do dia</span>
          <span className="label">{liberados.length} {somenteLeitura ? 'lançados' : 'liberados'}</span>
        </div>
        {liberados.length === 0 && <p>{somenteLeitura ? 'Nenhum serviço lançado neste dia.' : 'Nenhum serviço liberado para hoje.'}</p>}
        {liberados.map((l) => <CartaoServico key={l.id} l={l} somenteLeitura={somenteLeitura}
          lancamento={lancamentos[l.id]} erro={erros[l.id]} descricao={lancado(l.id)?.descricao}
          falta={faltaDoServico(l, execucoes, diario?.id ?? null)}
          aoMudar={(campo, valor) => mudarLancamento(l.id, campo, valor)}
          nomePrestador={contratados.find((c) => c.id === l.responsavel_id)?.nome ?? lancado(l.id)?.prestador} />)}
        {mostrarOutros && outros.map((l) => (
          <div key={l.id} className="panel serv-card blocked">
            <div className="serv-top">
              <div><span className="label">{l.frente}</span><div className="item-title" style={{ marginTop: 4 }}>{l.nome}</div></div>
              <span className="tag slate">Ainda depende de outro</span>
            </div>
          </div>
        ))}
        {!somenteLeitura && outros.length > 0 && (
          <button className="btn btn-block" style={{ marginTop: 12 }} onClick={() => setMostrarOutros(!mostrarOutros)}>
            {mostrarOutros ? 'Esconder outros serviços' : `Mostrar outros serviços (${outros.length})`}
          </button>
        )}
      </div>

      <div className="section">
        <div className="section-head"><span className="label" style={{ color: 'var(--ink)' }}>Ocorrências</span></div>
        <div className="field" style={{ marginTop: 12 }}>
          <textarea aria-label="Ocorrências" value={ocorrencias} onChange={(e) => setOcorrencias(e.target.value)} readOnly={somenteLeitura} placeholder="Ex.: faltou material, chuva parou o serviço…" />
        </div>
      </div>

      <div className="section">
        <div className="section-head"><span className="label" style={{ color: 'var(--ink)' }}>Fotos</span><span className="label">{d.fotos.length}</span></div>
        <div className="fotos">
          {d.fotos.map((f) => (
            <div key={f.id} className={`foto${f.src ? ' com-imagem' : ''}`}>
              {f.src && <a href={f.src} target="_blank" rel="noreferrer" aria-label="Abrir a foto"><img src={f.src} alt={f.legenda || 'Foto do diário'} loading="lazy" /></a>}
              {f.legenda && <span>{f.legenda}</span>}
              {!somenteLeitura && <button type="button" className="foto-tirar" aria-label="Apagar foto" onClick={() => tirarFoto(f)} disabled={salvando}>×</button>}
            </div>
          ))}
          {!somenteLeitura && (
            <label className={`foto-add${salvando ? ' ocupado' : ''}`}>
              <input type="file" accept="image/*" multiple hidden disabled={salvando}
                onChange={(e) => { porFotos(e.target.files); e.target.value = '' }} />
              <Icon nome="camera" tamanho={28} />{salvando ? 'Enviando…' : 'Pôr foto'}
            </label>
          )}
        </div>
      </div>

      {acoes === ACOES_DIARIO.decidir && devolvendo && (
        <div className="section">
          <div className="panel form-painel">
            <div className="field full">
              <label className="label" htmlFor="motivo">Por que este diário volta para ajuste?</label>
              <textarea id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: faltou a foto do teste de estanqueidade" />
            </div>
          </div>
        </div>
      )}
      {perfil === 'socio' && diario && d.status !== STATUS_DIARIO.aprovado && (
        <div className="section zona-excluir">
          <button className="btn-excluir" disabled={salvando} onClick={excluir}>
            <Icon nome="lixeira" tamanho={18} />Excluir diário
          </button>
          <span className="form-nota">Só antes de aprovar. Saem junto a equipe, os lançamentos e as fotos deste dia.</span>
        </div>
      )}
      {acoes !== ACOES_DIARIO.nenhuma && (
        <div className="actionbar">
          {acoes === ACOES_DIARIO.decidir ? (
            devolvendo ? (
              <>
                <button className="btn" disabled={salvando} onClick={() => setDevolvendo(false)}>Cancelar</button>
                <button className="btn btn-danger" disabled={salvando || !motivo.trim()} onClick={devolver}>Confirmar devolução</button>
              </>
            ) : (
              <>
                <button className="btn btn-danger" disabled={salvando} onClick={() => setDevolvendo(true)}>Devolver</button>
                <button className="btn btn-primary" disabled={salvando} onClick={aprovar}>{salvando ? 'Salvando…' : 'Aprovar diário'}</button>
              </>
            )
          ) : (
            <>
              <button className="btn" disabled={salvando} onClick={() => salvar(d.status === STATUS_DIARIO.rascunho ? 'Rascunho salvo.' : 'Alterações salvas.')}>{d.status === STATUS_DIARIO.rascunho ? 'Salvar rascunho' : 'Salvar alterações'}</button>
              <button className="btn btn-primary" disabled={salvando} onClick={() => salvar('Diário enviado para aprovação.', enviarDiario)}>{salvando ? 'Salvando…' : 'Enviar para aprovação'}</button>
            </>
          )}
        </div>
      )}
      {aviso}
    </>
  )
}

// Cartão de um serviço no diário: meta do dia em destaque e o lançamento.
function CartaoServico({ l, lancamento, erro, descricao, falta, aoMudar, somenteLeitura, nomePrestador }) {
  const porPercentual = l.forma === 'Percentual'
  const concluiu = !!lancamento?.concluiu
  const valor = lancamento?.quantidade ?? ''
  const pessoas = lancamento?.qtd_pessoas ?? ''
  const corTag = l.cor === 'red' ? 'solid-red' : l.cor
  return (
    <div className="panel serv-card">
      <div className="serv-top">
        <div>
          <span className="label">{l.frente}{nomePrestador ? `, ${nomePrestador}` : ''}</span>
          <div className="item-title" style={{ marginTop: 4 }}>{l.nome}</div>
        </div>
        {!somenteLeitura && <span className={`tag ${corTag}`}>{l.cor === 'red' ? 'Atrasado' : l.cor === 'amber' ? 'Atenção' : 'No prazo'}</span>}
      </div>
      {somenteLeitura ? (
        <>
          <p className="executado-dia">
            <b className="num">{porPercentual ? `${valor}%` : `${valor} ${l.unidade}`}</b> executados neste dia
            {pessoas ? `, com ${pessoas} ${pessoas === '1' ? 'pessoa' : 'pessoas'}` : ''}
          </p>
          <div className="bar"><i style={{ width: `${l.pct * 100}%` }}></i></div>
          <span className="label" style={{ display: 'block', marginTop: 6 }}>Total até agora: {qtd(l.executado, l.unidade, l.forma)} de {qtd(l.prevista, l.unidade, l.forma)}</span>
        </>
      ) : (
        <>
        <div className="meta-dia"><span className="label">Meta de hoje</span></div>
        <div className="meta-dia" style={{ marginTop: 2 }}>
          <span className={`n num ${l.cor === 'red' ? 'c-red' : ''}`}>{l.metaDia}</span>
          <span className="u">{porPercentual ? '%' : l.unidade}</span>
          <span className="label" style={{ marginLeft: 'auto' }}>já feito {qtd(l.executado, l.unidade, l.forma)} de {qtd(l.prevista, l.unidade, l.forma)}</span>
        </div>
        <div className="bar"><i style={{ width: `${l.pct * 100}%` }}></i></div>
        {porPercentual && (
          <div className="seg" style={{ marginTop: 14 }} role="group" aria-label="Avanço de hoje">
            {botoesDePercentual(falta).map((b) => {
              const texto = numeroBR(b.valor)
              return (
                <button key={b.rotulo} type="button" disabled={!b.liberado} aria-pressed={valor === texto}
                  onClick={() => aoMudar('quantidade', valor === texto ? '' : texto)}>{b.rotulo}</button>
              )
            })}
          </div>
        )}
        {porPercentual && valor !== '' && (
          <p className="label" style={{ marginTop: 8 }}>
            Lançado hoje: <b className="num">{valor}%</b>{' '}
            <button type="button" className="btn btn-mono" onClick={() => aoMudar('quantidade', '')}>Tirar</button>
          </p>
        )}
        <div className="fields">
          {/* Em verba os botões ficam no lugar do campo de quantidade. */}
          {!porPercentual && (
            <div className="field">
              <label className="label" htmlFor={`q-${l.id}`}>Executado hoje</label>
              <div className="with-unit">
                <input className="big num" id={`q-${l.id}`} inputMode="decimal" placeholder="0" value={valor} aria-invalid={!!erro}
                  onChange={(e) => aoMudar('quantidade', e.target.value)} />
                <span>{l.unidade}</span>
              </div>
            </div>
          )}
          <div className="field">
            <label className="label" htmlFor={`p-${l.id}`}>Pessoas no serviço</label>
            <input className="big num" id={`p-${l.id}`} inputMode="numeric" placeholder="0" value={pessoas}
              onChange={(e) => aoMudar('qtd_pessoas', e.target.value)} />
          </div>
        </div>
        {/* Terminou a etapa hoje: o dia deste diário vira o término real no cronograma.
            Sem quantidade lançada, completa com o que faltava. */}
        <button type="button" className={`btn btn-block etapa-concluida${concluiu ? ' marcada' : ''}`} aria-pressed={!!concluiu}
          onClick={() => aoMudar(concluiu ? { concluiu: false }
            : { concluiu: true, ...(String(valor).trim() === '' && falta > 0 ? { quantidade: numeroBR(falta) } : {}) })}>
          {concluiu ? '✓ Etapa concluída hoje (toque para desfazer)' : 'Etapa concluída'}
        </button>
        </>
      )}
      {somenteLeitura && concluiu && <span className="tag green" style={{ marginTop: 8, display: 'inline-block' }}>✓ Etapa concluída neste dia</span>}
      {erro && <p className="acesso-erro" style={{ marginTop: 8 }} role="alert">{erro}</p>}
      {descricao && <p style={{ margin: '10px 0 0', color: 'var(--slate)', fontSize: 15 }}>{descricao}</p>}
    </div>
  )
}
