// Funil de clientes: quadro com uma coluna colorida por etapa (arrasta o cartão no computador)
// e tabela agrupada por etapa (a etapa muda na célula pintada, também no celular).
import { useState } from 'react'
import {
  Busca, COR_ETAPA, COR_ORIGEM, Folha, Grupo, Icon, LinhaAdicionar, Pill, Seletor, Topo, textoSobre, useAviso,
} from '../components'
import { useDados } from '../lib/DadosContext'
import { moverCliente, salvarCliente } from '../lib/dados'
import { diasEntre, rotuloData } from '../lib/datas'
import { ETAPAS, emAberto, MOTIVOS_PERDA, nomeEtapa, nomeMotivo, nomeOrigem, nomeTipo, valorEmNegociacao } from '../lib/funil'
import { plural, reais } from '../lib/formato'
import { CLIENTE_NOVO, FichaCliente } from './formularios'

const ABAS = [
  { chave: 'quadro', nome: 'Quadro', icone: 'quadro' },
  { chave: 'tabela', nome: 'Tabela', icone: 'tabela' },
]
const OPCOES_ETAPA = ETAPAS.map((e) => ({ chave: e.chave, nome: e.curto }))
const somaValores = (lista) => lista.reduce((s, c) => s + (Number(c.valor_estimado) || 0), 0)
const acaoAtrasada = (c, hoje) => c.proxima_data && emAberto(c) && diasEntre(hoje, c.proxima_data) < 0

function Cartao({ c, hoje, onAbrir, arrastando, setArrastando }) {
  const onde = [c.bairro, c.cidade].filter(Boolean).join(', ')
  return (
    <button className={`f-card${arrastando === c.id ? ' f-arrastando' : ''}`} draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', c.id); setArrastando(c.id) }}
      onDragEnd={() => setArrastando(null)}
      onClick={() => onAbrir(c)}>
      <b>{c.nome}</b>
      <span className="f-ln"><span>{nomeTipo(c.tipo)}{onde ? ` · ${onde}` : ''}</span></span>
      <span className="f-ln">
        <span className="f-valor">{c.valor_estimado ? reais(c.valor_estimado) : 'sem valor'}</span>
        <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="f-chip" style={{ '--c': COR_ORIGEM[c.origem] }}>{nomeOrigem(c.origem)}</span>
        </span>
      </span>
      {c.etapa === 'perdido' && c.motivo_perda && <span><span className="f-chip" style={{ '--c': COR_ETAPA.perdido }}>{nomeMotivo(c.motivo_perda)}</span></span>}
      {c.proxima_acao && emAberto(c) && (
        <span className={`f-ln f-acao${acaoAtrasada(c, hoje) ? ' f-c-red' : ''}`}>
          <Icon nome="relogio" tamanho={14} /><span>{c.proxima_acao}{c.proxima_data ? ` · ${rotuloData(c.proxima_data, hoje)}` : ''}</span>
        </span>
      )}
    </button>
  )
}

function Quadro({ clientes, termo, mover, pedirMotivo, onAbrir, onNovo }) {
  const { hoje } = useDados()
  const [arrastando, setArrastando] = useState(null)
  const [alvo, setAlvo] = useState(null)
  const soltar = (e, etapa) => {
    e.preventDefault()
    setAlvo(null)
    const cliente = clientes.find((c) => c.id === e.dataTransfer.getData('text/plain'))
    if (!cliente || cliente.etapa === etapa) return
    if (etapa === 'perdido') pedirMotivo(cliente)
    else mover(cliente, etapa)
  }
  return (
    <>
      <p className="f-c-slate f-so-celular" style={{ margin: '12px 0 0', fontSize: 13 }}>Deslize para o lado para ver as etapas. Para mudar a etapa, toque no cartão ou use a Tabela.</p>
      <div className="f-quadro">
        {ETAPAS.map((etapa) => {
          const daEtapa = clientes.filter((c) => c.etapa === etapa.chave)
          const soma = somaValores(daEtapa)
          return (
            <div key={etapa.chave} className={`f-col${alvo === etapa.chave ? ' f-alvo' : ''}`} style={{ '--cor': COR_ETAPA[etapa.chave] }}
              onDragOver={(e) => { e.preventDefault(); setAlvo(etapa.chave) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAlvo(null) }}
              onDrop={(e) => soltar(e, etapa.chave)}>
              <div className="f-col-topo" style={{ color: textoSobre(COR_ETAPA[etapa.chave]) }}><span>{etapa.nome}</span><span>{daEtapa.length}</span></div>
              <div className="f-col-soma">{reais(soma)}</div>
              <div className="f-cards">
                {daEtapa.length === 0 && <div className="f-col-vazia">{termo ? 'Nada encontrado' : 'Nenhum cliente aqui'}</div>}
                {daEtapa.map((c) => (
                  <Cartao key={c.id} c={c} hoje={hoje} onAbrir={onAbrir} arrastando={arrastando} setArrastando={setArrastando} />
                ))}
              </div>
              {etapa.chave !== 'perdido' && <button className="f-col-add" onClick={() => onNovo({ etapa: etapa.chave })}>+ Adicionar</button>}
            </div>
          )
        })}
      </div>
    </>
  )
}

function Tabela({ clientes, mover, pedirMotivo, onAbrir, criar }) {
  const { hoje } = useDados()
  return ETAPAS.map((etapa) => {
    const daEtapa = clientes.filter((c) => c.etapa === etapa.chave)
    const soma = somaValores(daEtapa)
    return (
      <Grupo key={etapa.chave} cor={COR_ETAPA[etapa.chave]} nome={etapa.nome} inicioFechado={etapa.chave === 'perdido'}
        info={`${plural(daEtapa.length, 'cliente', 'clientes')}${soma ? ` · ${reais(soma)}` : ''}`}
        cabecalho={['Cliente', 'Etapa', 'Valor estimado', 'Origem', etapa.chave === 'perdido' ? 'Motivo' : etapa.chave === 'contrato' ? 'Fechado em' : 'Próxima ação', etapa.chave === 'perdido' || etapa.chave === 'contrato' ? '' : 'Data']}
        rodape={soma ? (
          <tr className="f-resumo"><td colSpan={2} /><td><b>{reais(soma)}</b></td><td colSpan={3} /></tr>
        ) : null}>
        {daEtapa.map((c) => (
          <tr key={c.id}>
            <td className="f-tit">
              <span className="f-linha-tit"><button className="f-abrir" onClick={() => onAbrir(c)}>{c.nome}</button></span>
            </td>
            <td className="f-cel">
              <Seletor rotulo="Etapa" opcoes={OPCOES_ETAPA} cores={COR_ETAPA} valor={c.etapa}
                onMudar={(v) => (v === 'perdido' ? pedirMotivo(c) : mover(c, v))} />
            </td>
            <td className="f-num">{c.valor_estimado ? reais(c.valor_estimado) : '—'}</td>
            <td className="f-cel"><Pill cor={COR_ORIGEM[c.origem]}>{nomeOrigem(c.origem)}</Pill></td>
            <td className="f-esq">{etapa.chave === 'perdido' ? nomeMotivo(c.motivo_perda)
              : etapa.chave === 'contrato' ? (c.fechado_em ? rotuloData(c.fechado_em, hoje) : '—')
              : (c.proxima_acao || <span className="f-c-slate">—</span>)}</td>
            <td>
              {!emAberto(c) || !c.proxima_data ? <span className="f-c-slate">—</span>
                : <span className={`f-data${acaoAtrasada(c, hoje) ? ' f-atrasada' : ''}`}>{rotuloData(c.proxima_data, hoje)}</span>}
            </td>
          </tr>
        ))}
        {etapa.chave !== 'perdido' && <LinhaAdicionar colunas={6} texto="Adicionar cliente" onCriar={(nome) => criar(nome, etapa.chave)} />}
      </Grupo>
    )
  })
}

export function Funil() {
  const { dados, recarregar } = useDados()
  const [aba, setAba] = useState('quadro')
  const [busca, setBusca] = useState('')
  const [ficha, setFicha] = useState(null)
  const [perdendo, setPerdendo] = useState(null)
  const [aviso, mostrar] = useAviso()

  const termo = busca.trim().toLowerCase()
  let clientes = dados.clientes
  if (termo) clientes = clientes.filter((c) => [c.nome, c.endereco, c.complemento, c.condominio, c.bairro, c.cidade].some((x) => x?.toLowerCase().includes(termo)))
  const abertos = clientes.filter(emAberto).length

  const mover = async (cliente, para, motivo = null) => {
    const r = await moverCliente(cliente, para, motivo)
    if (r.erro) { mostrar(r.erro); return }
    recarregar()
    mostrar(`${cliente.nome} → ${nomeEtapa(para)}`)
  }
  const criar = async (nome, etapa) => {
    const r = await salvarCliente({ ...CLIENTE_NOVO, nome, etapa, valor_estimado: null, proxima_data: null })
    if (r.erro) { mostrar(r.erro); return false }
    recarregar()
    mostrar('Cliente cadastrado no funil. Abra a ficha para completar.')
    return true
  }

  return (
    <>
      <Topo cor="#579BFC" icone="funil" titulo="Funil de clientes"
        sub={`${reais(valorEmNegociacao(clientes))} em negociação · ${plural(abertos, 'cliente em aberto', 'clientes em aberto')}`}
        abas={ABAS} aba={aba} onAba={setAba} />
      <div className="f-barra">
        <button className="f-btn f-prim" onClick={() => setFicha({ novo: {} })}><Icon nome="mais" tamanho={18} /> Novo cliente</button>
        <Busca valor={busca} onMudar={setBusca} texto="Buscar cliente, endereço, cidade" />
      </div>
      <div className="f-conteudo">
        {aba === 'quadro'
          ? <Quadro clientes={clientes} termo={termo} mover={mover} pedirMotivo={setPerdendo} onAbrir={(c) => setFicha({ cliente: c })} onNovo={(inicial) => setFicha({ novo: inicial })} />
          : <Tabela clientes={clientes} mover={mover} pedirMotivo={setPerdendo} onAbrir={(c) => setFicha({ cliente: c })} criar={criar} />}
      </div>

      {perdendo && (
        <Folha titulo={`Por que ${perdendo.nome} foi perdido?`} onFechar={() => setPerdendo(null)}>
          <div className="f-escolha">
            {MOTIVOS_PERDA.map((m) => (
              <button key={m.chave} type="button" onClick={() => { mover(perdendo, 'perdido', m.chave); setPerdendo(null) }}>{m.nome}</button>
            ))}
          </div>
        </Folha>
      )}
      {ficha?.novo && <FichaCliente inicial={ficha.novo} onFechar={() => setFicha(null)} aviso={mostrar} />}
      {ficha?.cliente && <FichaCliente cliente={ficha.cliente} onFechar={() => setFicha(null)} aviso={mostrar} />}
      {aviso}
    </>
  )
}
