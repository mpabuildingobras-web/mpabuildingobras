// Tarefas das obras e do escritório, em quatro vistas: tabela agrupada, quadro por situação, calendário e obras.
import { useState } from 'react'
import {
  Av, Bateria, Busca, COR_ATRASADA, COR_GERAL, COR_PRIORIDADE, COR_RESPONSAVEL, COR_SITUACAO, Check, Grupo, Icon,
  LinhaAdicionar, Seletor, SoMinhas, Topo, Vazio, corDaObra, textoSobre, useAviso,
} from '../components'
import { useDados } from '../lib/DadosContext'
import { mudarSituacaoTarefa, salvarObra, salvarTarefa } from '../lib/dados'
import { mudarMes, nomeDoMes, rotuloData, semanasDoMes, somarDias } from '../lib/datas'
import { plural } from '../lib/formato'
import {
  PRIORIDADES, RESPONSAVEIS, ROTULO_PRAZO, SITUACOES, abertas, agruparPorPrazo, ehDe, estaFeita, nomePrioridade,
  ordenarPorData, prazo,
} from '../lib/tarefas'
import { FormObra, FormTarefa } from './formularios'

const ABAS = [
  { chave: 'tabela', nome: 'Tabela', icone: 'tabela' },
  { chave: 'quadro', nome: 'Quadro', icone: 'quadro' },
  { chave: 'calendario', nome: 'Calendário', icone: 'cal' },
  { chave: 'obras', nome: 'Obras', icone: 'obra' },
]

const AGRUPAR = [
  { chave: 'obra', nome: 'Agrupar por obra' },
  { chave: 'prazo', nome: 'Agrupar por prazo' },
  { chave: 'responsavel', nome: 'Agrupar por responsável' },
]

const COR_PRAZO = {
  atrasada: COR_ATRASADA, hoje: '#FDAB3D', proximos: '#579BFC', semana: '#A25DDC', depois: '#9AADBD', sem_data: '#C4C4C4', feita: '#00C875',
}
// Tarefa criada direto num grupo de prazo cai numa data daquele grupo.
const DIAS_DO_PRAZO = { hoje: 0, proximos: 1, semana: 4, depois: 8 }

const partesDaBateria = (itens) => SITUACOES.map((s) => ({
  nome: s.nome, cor: COR_SITUACAO[s.chave], n: itens.filter((t) => (estaFeita(t) ? 'feita' : t.situacao) === s.chave).length,
}))

// Uma linha da tabela.
function LinhaTarefa({ t, mostrarObra, onAbrir, mudar }) {
  const { dados, hoje } = useDados()
  const feita = estaFeita(t)
  const p = prazo(t, hoje)
  const obra = dados.obras.find((o) => o.id === t.obra_id)
  return (
    <tr className={feita ? 'f-feita' : undefined}>
      <td className="f-tit">
        <span className="f-linha-tit">
          <Check marcado={feita} onMudar={() => mudar(t, { situacao: feita ? 'a_fazer' : 'feita' })}
            rotulo={`Marcar "${t.titulo}" como ${feita ? 'não feita' : 'feita'}`} />
          <button className="f-abrir" onClick={() => onAbrir(t)} title={t.titulo}>{t.titulo}</button>
          {t.observacao && <span className="f-nota" title={t.observacao}><Icon nome="editar" tamanho={13} /></span>}
        </span>
      </td>
      {mostrarObra && (
        <td className="f-esq">
          <span className="f-chip" style={{ '--c': corDaObra(t.obra_id, dados.obras) }}>{obra?.nome ?? 'Geral / Escritório'}</span>
        </td>
      )}
      <td><Av quem={t.responsavel} /></td>
      <td className="f-cel">
        <Seletor rotulo="Status" opcoes={SITUACOES} cores={COR_SITUACAO} valor={feita ? 'feita' : t.situacao} onMudar={(v) => mudar(t, { situacao: v })} />
      </td>
      <td><span className={`f-data${p === 'atrasada' ? ' f-atrasada' : p === 'hoje' ? ' f-hoje' : ''}`}>{rotuloData(t.data, hoje)}</span></td>
      <td className="f-c-slate">{t.hora ?? '—'}</td>
      <td className="f-cel">
        <Seletor rotulo="Prioridade" opcoes={PRIORIDADES} cores={COR_PRIORIDADE} valor={t.prioridade} onMudar={(v) => mudar(t, { prioridade: v })} />
      </td>
    </tr>
  )
}

// Buscando ou filtrando, só aparecem os grupos que acharam alguma coisa.
function Tabela({ lista, agrupar, verFeitas, filtrando, onAbrir, mudar, criar, onObra }) {
  const { dados, eu, hoje } = useDados()
  let grupos
  if (agrupar === 'obra') {
    const ativas = dados.obras.filter((o) => o.situacao === 'andamento')
    const concluidas = dados.obras.filter((o) => o.situacao !== 'andamento')
    grupos = [
      ...ativas.map((o) => ({ chave: o.id, nome: o.nome, obra: o, sempre: true })),
      { chave: 'geral', nome: 'Geral / Escritório', obra: null, sempre: true },
      ...concluidas.map((o) => ({ chave: o.id, nome: `${o.nome} (concluída)`, obra: o })),
    ].map((g) => ({
      ...g,
      cor: corDaObra(g.obra?.id, dados.obras),
      todos: ordenarPorData(lista.filter((t) => (t.obra_id ?? null) === (g.obra?.id ?? null))),
      nova: { obra_id: g.obra?.id ?? null },
    }))
  } else if (agrupar === 'responsavel') {
    grupos = RESPONSAVEIS.map((r) => ({
      chave: r.chave, nome: r.nome, cor: COR_RESPONSAVEL[r.chave], sempre: true,
      todos: ordenarPorData(lista.filter((t) => t.responsavel === r.chave)),
      nova: { responsavel: r.chave },
    }))
  } else {
    grupos = agruparPorPrazo(lista, hoje).map((g) => ({
      ...g, cor: COR_PRAZO[g.chave], todos: g.itens,
      nova: g.chave in DIAS_DO_PRAZO ? { data: somarDias(hoje, DIAS_DO_PRAZO[g.chave]) } : null,
    }))
  }
  grupos = grupos
    .map((g) => ({ ...g, itens: verFeitas || agrupar === 'prazo' ? g.todos : abertas(g.todos) }))
    .filter((g) => g.itens.length || (g.sempre && !filtrando))

  const mostrarObra = agrupar !== 'obra'
  const cabecalho = ['Tarefa', ...(mostrarObra ? ['Obra'] : []), 'Responsável', 'Status', 'Prazo', 'Hora', 'Prioridade']
  const colunas = cabecalho.length

  if (grupos.length === 0) {
    return <Vazio icone="tarefa" titulo={filtrando ? 'Nada encontrado' : 'Nenhuma tarefa aqui'} texto={filtrando ? 'Tire o filtro ou mude a busca para ver as outras.' : 'Crie a primeira tarefa em + Nova tarefa.'} />
  }

  return grupos.map((g) => {
    const nAbertas = abertas(g.todos).length
    const nFeitas = g.todos.length - nAbertas
    return (
      <Grupo key={g.chave} cor={g.cor} nome={g.nome}
        info={`${plural(nAbertas, 'aberta', 'abertas')}${nFeitas ? ` · ${nFeitas} feita${nFeitas > 1 ? 's' : ''}` : ''}`}
        acao={g.obra ? <button className="f-btn f-btn-sm f-c-slate" onClick={() => onObra(g.obra)}><Icon nome="editar" tamanho={15} /> Obra</button> : null}
        cabecalho={cabecalho}
        rodape={(
          <tr className="f-resumo">
            <td colSpan={mostrarObra ? 3 : 2} />
            <td><Bateria partes={partesDaBateria(g.todos)} /></td>
            <td colSpan={3} />
          </tr>
        )}>
        {g.itens.map((t) => <LinhaTarefa key={t.id} t={t} mostrarObra={mostrarObra} onAbrir={onAbrir} mudar={mudar} />)}
        {g.nova && (
          <LinhaAdicionar colunas={colunas} texto="Adicionar tarefa"
            onCriar={(titulo) => criar({
              titulo, obra_id: null, responsavel: eu, data: hoje, hora: null, prioridade: 'media', situacao: 'a_fazer', observacao: '', ...g.nova,
            })} />
        )}
      </Grupo>
    )
  })
}

// Quadro por situação: arrastar o cartão muda a situação.
function Quadro({ lista, onAbrir, mudar, onNova }) {
  const { dados, hoje } = useDados()
  const [arrastando, setArrastando] = useState(null)
  const [alvo, setAlvo] = useState(null)
  const soltar = (e, situacao) => {
    e.preventDefault()
    setAlvo(null)
    const t = lista.find((x) => x.id === e.dataTransfer.getData('text/plain'))
    if (t && (estaFeita(t) ? 'feita' : t.situacao) !== situacao) mudar(t, { situacao })
  }
  return (
    <>
      <p className="f-c-slate f-so-celular" style={{ margin: '12px 0 0', fontSize: 13 }}>Para mudar a situação no celular, abra o cartão.</p>
      <div className="f-quadro">
        {SITUACOES.map((s) => {
          const daqui = ordenarPorData(lista.filter((t) => (estaFeita(t) ? 'feita' : t.situacao) === s.chave))
          return (
            <div key={s.chave} className={`f-col${alvo === s.chave ? ' f-alvo' : ''}`} style={{ '--cor': COR_SITUACAO[s.chave] }}
              onDragOver={(e) => { e.preventDefault(); setAlvo(s.chave) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAlvo(null) }}
              onDrop={(e) => soltar(e, s.chave)}>
              <div className="f-col-topo" style={{ color: textoSobre(COR_SITUACAO[s.chave]) }}><span>{s.nome}</span><span>{daqui.length}</span></div>
              <div className="f-cards">
                {daqui.length === 0 && <div className="f-col-vazia">Nenhuma tarefa</div>}
                {daqui.map((t) => {
                  const p = prazo(t, hoje)
                  const obra = dados.obras.find((o) => o.id === t.obra_id)
                  return (
                    <button key={t.id} className={`f-card${arrastando === t.id ? ' f-arrastando' : ''}`} draggable
                      onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.id); setArrastando(t.id) }}
                      onDragEnd={() => setArrastando(null)} onClick={() => onAbrir(t)}>
                      <b>{t.titulo}</b>
                      <span><span className="f-chip" style={{ '--c': corDaObra(t.obra_id, dados.obras) }}>{obra?.nome ?? 'Geral / Escritório'}</span></span>
                      <span className="f-ln">
                        <span className={`f-data${p === 'atrasada' ? ' f-atrasada' : ''}`}>{rotuloData(t.data, hoje)}{t.hora ? ` · ${t.hora}` : ''}</span>
                        <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <span className="f-chip" style={{ '--c': COR_PRIORIDADE[t.prioridade] }}>{nomePrioridade(t.prioridade)}</span>
                          <Av quem={t.responsavel} />
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <button className="f-col-add" onClick={() => onNova({ situacao: s.chave })}>+ Adicionar</button>
            </div>
          )
        })}
      </div>
    </>
  )
}

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

function Calendario({ lista, onAbrir, onNova }) {
  const { dados, hoje } = useDados()
  const [mes, setMes] = useState(hoje.slice(0, 7))
  return (
    <>
      <div className="f-cal-topo">
        <button className="f-btn f-borda f-btn-sm" onClick={() => setMes(hoje.slice(0, 7))}>Hoje</button>
        <button className="f-btn-icone" onClick={() => setMes(mudarMes(mes, -1))} aria-label="Mês anterior"><Icon nome="voltar" tamanho={18} /></button>
        <button className="f-btn-icone" onClick={() => setMes(mudarMes(mes, 1))} aria-label="Próximo mês"><Icon nome="seta" tamanho={18} /></button>
        <h2>{nomeDoMes(mes)}</h2>
      </div>
      <div className="f-cal-wrap">
        <div className="f-cal">
          {SEMANA.map((d) => <div key={d} className="f-cal-sem">{d}</div>)}
          {semanasDoMes(mes).flat().map((dia) => {
            const doDia = ordenarPorData(lista.filter((t) => t.data === dia))
            return (
              <div key={dia} className={`f-cal-dia${dia.slice(0, 7) !== mes ? ' f-fora' : ''}${dia === hoje ? ' f-hoje' : ''}`}
                onDoubleClick={(e) => e.target === e.currentTarget && onNova({ data: dia })}>
                <span className="f-cal-n">{Number(dia.slice(8))}</span>
                {doDia.map((t) => (
                  <button key={t.id} className={`f-cal-t${estaFeita(t) ? ' f-feita' : ''}`} title={t.titulo}
                    style={{ '--c': prazo(t, hoje) === 'atrasada' ? COR_ATRASADA : corDaObra(t.obra_id, dados.obras) }} onClick={() => onAbrir(t)}>
                    {t.hora ? `${t.hora} ` : ''}{t.titulo}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      </div>
      <p className="f-c-slate" style={{ fontSize: 13 }}>Clique duas vezes num dia vazio para criar uma tarefa nele.</p>
    </>
  )
}

function Obras({ onObra, criarObra }) {
  const { dados, hoje } = useDados()
  const situacoes = [
    { chave: 'andamento', nome: 'Em andamento', cor: '#00C875' },
    { chave: 'concluida', nome: 'Concluídas', cor: COR_GERAL },
  ]
  return situacoes.map((s) => {
    const obras = dados.obras.filter((o) => o.situacao === s.chave)
    if (!obras.length && s.chave !== 'andamento') return null
    return (
      <Grupo key={s.chave} cor={s.cor} nome={s.nome} info={plural(obras.length, 'obra', 'obras')}
        cabecalho={['Obra', 'Endereço', 'Abertas', 'Atrasadas', 'Andamento das tarefas']}>
        {obras.map((o) => {
          const daObra = dados.tarefas.filter((t) => t.obra_id === o.id)
          const atrasadas = daObra.filter((t) => prazo(t, hoje) === 'atrasada').length
          return (
            <tr key={o.id}>
              <td className="f-tit">
                <span className="f-linha-tit">
                  <span className="f-bolinha" style={{ '--c': corDaObra(o.id, dados.obras), margin: 0 }} />
                  <button className="f-abrir" onClick={() => onObra(o)}>{o.nome}</button>
                </span>
              </td>
              <td className="f-esq f-c-slate">{o.endereco || '—'}</td>
              <td>{abertas(daObra).length}</td>
              <td><span className={atrasadas ? 'f-data f-atrasada' : ''}>{atrasadas}</span></td>
              <td style={{ minWidth: 160 }}><Bateria partes={partesDaBateria(daObra)} /></td>
            </tr>
          )
        })}
        {s.chave === 'andamento' && <LinhaAdicionar colunas={5} texto="Adicionar obra" onCriar={criarObra} />}
      </Grupo>
    )
  })
}

export function Tarefas({ params }) {
  const { dados, eu, hoje, soMinhas, recarregar } = useDados()
  const [aba, setAba] = useState('tabela')
  const [agrupar, setAgrupar] = useState(params?.filtro ? 'prazo' : 'obra')
  const [filtro, setFiltro] = useState(params?.filtro ?? null)
  const [verFeitas, setVerFeitas] = useState(false)
  const [busca, setBusca] = useState('')
  const [folha, setFolha] = useState(null)
  const [aviso, mostrar] = useAviso()

  let lista = soMinhas ? dados.tarefas.filter((t) => ehDe(t, eu)) : dados.tarefas
  const termo = busca.trim().toLowerCase()
  if (termo) lista = lista.filter((t) => t.titulo.toLowerCase().includes(termo))
  if (filtro) lista = lista.filter((t) => prazo(t, hoje) === filtro)
  const totalAbertas = abertas(lista).length
  const atrasadas = lista.filter((t) => prazo(t, hoje) === 'atrasada').length

  // Mudança direto na tabela ou no quadro (status, prioridade, feita).
  const mudar = async (t, campos) => {
    const r = campos.situacao && Object.keys(campos).length === 1
      ? await mudarSituacaoTarefa(t.id, campos.situacao)
      : await salvarTarefa({ ...t, ...campos })
    if (r.erro) { mostrar(r.erro); return }
    recarregar()
    if (campos.situacao === 'feita') mostrar('Tarefa feita.')
  }
  const criar = async (nova) => {
    const r = await salvarTarefa(nova)
    if (r.erro) { mostrar(r.erro); return false }
    recarregar()
    mostrar('Tarefa criada.')
    return true
  }
  const criarObra = async (nome) => {
    const r = await salvarObra({ nome })
    if (r.erro) { mostrar(r.erro); return false }
    recarregar()
    mostrar('Obra cadastrada.')
    return true
  }
  const abrir = (t) => setFolha({ tarefa: t })
  const nova = (inicial = {}) => setFolha({ nova: inicial })
  const fechar = () => setFolha(null)

  return (
    <>
      <Topo cor="#A25DDC" icone="tarefa" titulo="Tarefas"
        sub={`${plural(totalAbertas, 'tarefa aberta', 'tarefas abertas')}${atrasadas ? ` · ${atrasadas} atrasada${atrasadas > 1 ? 's' : ''}` : ''}${soMinhas ? ' · só as suas' : ''}`}
        abas={ABAS} aba={aba} onAba={setAba} />
      {aba !== 'obras' && (
        <div className="f-barra">
            <>
              <button className="f-btn f-prim" onClick={() => nova()}><Icon nome="mais" tamanho={18} /> Nova tarefa</button>
              <Busca valor={busca} onMudar={setBusca} texto="Buscar tarefa" />
              <span className="f-sep f-so-computador" />
              <SoMinhas />
              {aba === 'tabela' && (
                <>
                  <select className="f-btn f-borda" value={agrupar} onChange={(e) => setAgrupar(e.target.value)} aria-label="Agrupar">
                    {AGRUPAR.map((a) => <option key={a.chave} value={a.chave}>{a.nome}</option>)}
                  </select>
                  {agrupar !== 'prazo' && (
                    <button className={`f-btn${verFeitas ? ' f-on' : ''}`} aria-pressed={verFeitas} onClick={() => setVerFeitas(!verFeitas)}>
                      <Icon nome="ok" tamanho={14} /> Mostrar feitas
                    </button>
                  )}
                </>
              )}
              {filtro && (
                <button className="f-btn f-on" onClick={() => setFiltro(null)} title="Tirar o filtro">
                  {ROTULO_PRAZO[filtro]} <Icon nome="fechar" tamanho={14} />
                </button>
              )}
            </>
        </div>
      )}
      <div className="f-conteudo">
        {aba === 'tabela' && <Tabela lista={lista} agrupar={agrupar} verFeitas={verFeitas} filtrando={Boolean(termo || filtro)} onAbrir={abrir} mudar={mudar} criar={criar} onObra={(o) => setFolha({ obra: o })} />}
        {aba === 'quadro' && <Quadro lista={lista} onAbrir={abrir} mudar={mudar} onNova={nova} />}
        {aba === 'calendario' && <Calendario lista={lista} onAbrir={abrir} onNova={nova} />}
        {aba === 'obras' && <Obras onObra={(o) => setFolha({ obra: o })} criarObra={criarObra} />}
      </div>

      {folha?.nova && <FormTarefa inicial={folha.nova} onFechar={fechar} aviso={mostrar} />}
      {folha?.tarefa && <FormTarefa tarefa={folha.tarefa} onFechar={fechar} aviso={mostrar} />}
      {folha?.obra && <FormObra obra={folha.obra} onFechar={fechar} aviso={mostrar} />}
      {aviso}
    </>
  )
}
