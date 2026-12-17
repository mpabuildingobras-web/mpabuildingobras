// Formulários do Financeiro, do Comercial e da agenda (vindos do Gestão MPA antigo em 16-17/12/2026).
// As obras são as do app: obra nova se cadastra na tela Obras, não aqui.
import { useState } from 'react'
import { Campo, Escolha, Folha, Icon, useOcupado } from '../components'
import { useDados } from '../lib/DadosContext'
import {
  excluirCliente, excluirRetorno, excluirTarefa,
  buscarCep, moverCliente, salvarCliente, salvarObra, salvarRetorno, salvarTarefa,
} from '../lib/dados'
import { faltaNoCep, limparCep, mostrarCep } from '../lib/cep'
import { dataBR, ddmm } from '../lib/datas'
import { ETAPAS, MOTIVOS_PERDA, ORIGENS, TIPOS, emAberto, nomeEtapa, nomeMotivo, pedeIndicacao } from '../lib/funil'
import { linkWhatsApp, mostrarValor, valorDigitado } from '../lib/formato'
import { PRIORIDADES, RESPONSAVEIS, SITUACOES, SOCIOS, acharObra, faltaNaTarefa } from '../lib/tarefas'

// Rodapé comum: Excluir à esquerda (quando a linha já existe), Cancelar e Salvar à direita.
// Excluir pergunta aqui mesmo, no rodapé, e não na janela do navegador (window.confirm): no app instalado
// e em alguns navegadores essa janela é bloqueada sem aviso, e a exclusão nunca acontecia (08/12/2026).
// `escolhas` ({ chave, nome, dica }): quando vem, a pergunta mostra as opções e onExcluir recebe a escolhida
// (conta de conta fixa: só esta, esta e as próximas, todas em aberto — como no Falcon).
export function Acoes({ ocupado, onCancelar, onExcluir, pergunta = 'Excluir? Não dá para desfazer.', escolhas = null, textoSalvar = 'Salvar' }) {
  const [perguntando, setPerguntando] = useState(false)
  const [escolha, setEscolha] = useState(escolhas?.[0]?.chave ?? null)
  if (onExcluir && perguntando) {
    return (
      <div className="f-form-acoes f-confirmar-exclusao" role="alert">
        <p className={escolhas ? 'f-pergunta-exclusao' : 'f-erro-geral'}>{pergunta}</p>
        {escolhas && (
          <div className="f-opcoes-exclusao" role="radiogroup" aria-label="O que excluir">
            {escolhas.map((o) => (
              <button key={o.chave} type="button" role="radio" aria-checked={escolha === o.chave}
                className={escolha === o.chave ? 'f-on' : ''} onClick={() => setEscolha(o.chave)}>
                <span className="f-bolinha" aria-hidden="true" />
                <span><strong>{o.nome}</strong><small>{o.dica}</small></span>
              </button>
            ))}
          </div>
        )}
        <div className="f-direita">
          <button type="button" className="f-btn" onClick={() => setPerguntando(false)} disabled={ocupado}>{escolhas ? 'Cancelar' : 'Não excluir'}</button>
          <button type="button" className="f-btn f-btn-perigo" onClick={() => onExcluir(escolha)} disabled={ocupado}>
            <Icon nome="lixeira" tamanho={18} /> {ocupado ? 'Excluindo…' : escolhas ? 'Confirmar exclusão' : 'Sim, excluir'}
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="f-form-acoes">
      {onExcluir && <button type="button" className="f-btn f-btn-danger f-btn-sm" onClick={() => setPerguntando(true)}><Icon nome="lixeira" tamanho={18} /> Excluir</button>}
      <div className="f-direita">
        <button type="button" className="f-btn" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="f-btn f-btn-primary" disabled={ocupado}>{ocupado ? 'Salvando…' : textoSalvar}</button>
      </div>
    </div>
  )
}

// Padrão de todo formulário: grava pela camada de dados, mostra o erro em português, recarrega e fecha.
export function useSalvar(onFechar, aviso) {
  const { recarregar } = useDados()
  const [ocupado, rodar] = useOcupado()
  const [erro, setErro] = useState('')
  const salvar = (acao, mensagem) => rodar(async () => {
    setErro('')
    const r = await acao()
    if (r?.erro) { setErro(r.erro); return false }
    recarregar()
    aviso?.(mensagem)
    onFechar()
    return true
  })
  return { ocupado, erro, setErro, salvar }
}

const GERAL = ''
const NOVA_OBRA = '__nova__'

// ---------- Tarefa ----------

export function FormTarefa({ tarefa, inicial, onFechar, aviso }) {
  const { dados, eu, hoje } = useDados()
  const [t, setT] = useState(() => tarefa ?? {
    titulo: '', obra_id: null, responsavel: eu, data: hoje, hora: '', prioridade: 'media', situacao: 'a_fazer', observacao: '', ...inicial,
  })
  const [obraSel, setObraSel] = useState(t.obra_id ?? GERAL)
  const [nomeNovaObra, setNomeNovaObra] = useState('')
  const { ocupado, erro, salvar } = useSalvar(onFechar, aviso)
  const muda = (campo) => (e) => setT({ ...t, [campo]: e?.target ? e.target.value : e })
  // A obra da tarefa aparece mesmo se já estiver concluída.
  const obras = dados.obras.filter((o) => o.situacao === 'andamento' || o.id === t.obra_id)

  const enviar = (e) => {
    e.preventDefault()
    salvar(async () => {
      let obraId = obraSel || null
      // Obra nova: só o nome. Se o nome já existe, usa a mesma obra em vez de repetir.
      if (obraSel === NOVA_OBRA) obraId = acharObra(nomeNovaObra, dados.obras)?.id ?? null
      if (obraSel === NOVA_OBRA && !obraId) {
        const falta = faltaNaTarefa(t)
        if (falta) return { erro: falta }
        const r = await salvarObra({ nome: nomeNovaObra })
        if (r.erro) return r
        obraId = r.data.id
      }
      return salvarTarefa({ ...t, obra_id: obraId })
    }, tarefa ? 'Tarefa salva.' : 'Tarefa criada.')
  }

  const perguntaExcluir = 'Excluir esta tarefa? Não dá para desfazer.'
  const excluir = () => salvar(() => excluirTarefa(t.id), 'Tarefa excluída.')

  return (
    <Folha titulo={tarefa ? 'Editar tarefa' : 'Nova tarefa'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="O que precisa ser feito">
          <input className="f-ipt" value={t.titulo} onChange={muda('titulo')} autoFocus placeholder="Ex.: conferir entrega do aço" />
        </Campo>
        <Campo rotulo="Obra">
          <select className="f-ipt" value={obraSel} onChange={(e) => setObraSel(e.target.value)}>
            <option value={GERAL}>Geral / Escritório</option>
            {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
          </select>
        </Campo>
        {obraSel === NOVA_OBRA && (
          <Campo rotulo="Nome da obra nova">
            <input className="f-ipt" value={nomeNovaObra} onChange={(e) => setNomeNovaObra(e.target.value)} autoFocus placeholder="Ex.: Casa Alphaville" />
          </Campo>
        )}
        <Campo rotulo="Responsável">
          <Escolha rotulo="Responsável" opcoes={RESPONSAVEIS} valor={t.responsavel} onMudar={muda('responsavel')} />
        </Campo>
        <div className="f-duas">
          <Campo rotulo="Data"><input className="f-ipt" type="date" value={t.data ?? ''} onChange={muda('data')} /></Campo>
          <Campo rotulo="Hora (opcional)"><input className="f-ipt" type="time" value={t.hora ?? ''} onChange={muda('hora')} /></Campo>
        </div>
        <Campo rotulo="Prioridade">
          <Escolha rotulo="Prioridade" opcoes={PRIORIDADES} valor={t.prioridade} onMudar={muda('prioridade')} />
        </Campo>
        <Campo rotulo="Situação">
          <Escolha rotulo="Situação" opcoes={SITUACOES} valor={t.situacao} onMudar={muda('situacao')} />
        </Campo>
        <Campo rotulo="Observação">
          <textarea className="f-ipt" value={t.observacao ?? ''} onChange={muda('observacao')} />
        </Campo>
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} onExcluir={tarefa ? excluir : null} pergunta={perguntaExcluir} />
      </form>
    </Folha>
  )
}

// ---------- Obra ----------

export function FormObra({ obra, onFechar, aviso }) {
  const [o, setO] = useState(() => obra ?? { nome: '', endereco: '', situacao: 'andamento' })
  const { ocupado, erro, salvar } = useSalvar(onFechar, aviso)
  const enviar = (e) => { e.preventDefault(); salvar(() => salvarObra(o), obra ? 'Obra salva.' : 'Obra cadastrada.') }
  return (
    <Folha titulo={obra ? 'Editar obra' : 'Nova obra'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="Nome da obra">
          <input className="f-ipt" value={o.nome} onChange={(e) => setO({ ...o, nome: e.target.value })} autoFocus placeholder="Ex.: Casa Alphaville" />
        </Campo>
        <Campo rotulo="Situação">
          <Escolha rotulo="Situação" valor={o.situacao} onMudar={(v) => setO({ ...o, situacao: v })}
            opcoes={[{ chave: 'andamento', nome: 'Em andamento' }, { chave: 'concluida', nome: 'Concluída' }]} />
        </Campo>
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} />
      </form>
    </Folha>
  )
}

// ---------- Retorno de cliente ----------

export function FormRetorno({ retorno, clienteId, onFechar, aviso }) {
  const { dados, eu, hoje } = useDados()
  const [r, setR] = useState(() => retorno ?? { titulo: '', cliente_id: clienteId ?? '', data: hoje, responsavel: eu, feito: false })
  const { ocupado, erro, salvar } = useSalvar(onFechar, aviso)
  const clientes = [...dados.clientes].sort((a, b) => a.nome.localeCompare(b.nome))
  const enviar = (e) => { e.preventDefault(); salvar(() => salvarRetorno(r), retorno ? 'Retorno salvo.' : 'Retorno agendado.') }
  const perguntaExcluir = 'Excluir este retorno? Não dá para desfazer.'
  const excluir = () => salvar(() => excluirRetorno(r.id), 'Retorno excluído.')
  return (
    <Folha titulo={retorno ? 'Editar retorno' : 'Novo retorno'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="Cliente">
          <select className="f-ipt" value={r.cliente_id} onChange={(e) => setR({ ...r, cliente_id: e.target.value })}>
            <option value="">Escolha o cliente…</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </Campo>
        <Campo rotulo="O que fazer">
          <input className="f-ipt" value={r.titulo} onChange={(e) => setR({ ...r, titulo: e.target.value })} placeholder="Ex.: ligar para saber da proposta" />
        </Campo>
        <Campo rotulo="Data"><input className="f-ipt" type="date" value={r.data ?? ''} onChange={(e) => setR({ ...r, data: e.target.value })} /></Campo>
        <Campo rotulo="Responsável">
          <Escolha rotulo="Responsável" opcoes={SOCIOS} valor={r.responsavel} onMudar={(v) => setR({ ...r, responsavel: v })} />
        </Campo>
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} onExcluir={retorno ? excluir : null} pergunta={perguntaExcluir} />
      </form>
    </Folha>
  )
}

// ---------- Ficha do cliente ----------

export const CLIENTE_NOVO = {
  nome: '', telefone: '', cep: '', endereco: '', complemento: '', bairro: '', cidade: '', tipo: 'reforma', valor_estimado: '',
  origem: 'instagram', indicado_por: '', etapa: 'proposta', responsavel: null, proxima_acao: '', proxima_data: '', observacoes: '',
}

export function FichaCliente({ cliente, inicial, onFechar, aviso }) {
  const { dados } = useDados()
  const [c, setC] = useState(() => cliente ?? { ...CLIENTE_NOVO, ...inicial })
  const [perdendo, setPerdendo] = useState(false)
  const { ocupado, erro, setErro, salvar } = useSalvar(onFechar, aviso)
  const muda = (campo) => (e) => setC({ ...c, [campo]: e?.target ? e.target.value : e })
  const historico = cliente ? dados.historico.filter((h) => h.cliente_id === cliente.id).sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at)) : []
  const zap = linkWhatsApp(c.telefone)
  const [cepStatus, setCepStatus] = useState('')
  // Enquanto ela digita, o campo mostra o que foi digitado; ao sair do campo, vira "R$ 450.000,00".
  const [textoValor, setTextoValor] = useState(() => mostrarValor(c.valor_estimado))

  // Com os 8 números do CEP, busca a rua, o bairro e a cidade.
  const mudaCep = async (e) => {
    const texto = mostrarCep(e.target.value)
    setC((atual) => ({ ...atual, cep: texto }))
    setCepStatus('')
    if (!limparCep(texto)) return
    setCepStatus('Buscando endereço…')
    const res = await buscarCep(texto)
    if (res.erro) { setCepStatus(res.erro); return }
    setCepStatus('')
    setC((atual) => (atual.cep === texto ? { ...atual, ...res.data } : atual))
  }

  const enviar = (e) => {
    e.preventDefault()
    const erroCep = faltaNoCep(c.cep)
    if (erroCep) { setErro(erroCep); return }
    salvar(() => salvarCliente({
      ...c, cep: limparCep(c.cep), valor_estimado: c.valor_estimado === '' ? null : c.valor_estimado,
      indicado_por: pedeIndicacao(c.origem) ? c.indicado_por?.trim() || null : null,
      proxima_data: c.proxima_data || null,
    }), cliente ? 'Ficha salva.' : 'Cliente cadastrado no funil.')
  }

  // Na ficha de um cliente que já existe, a etapa muda na hora e fica no histórico.
  const mudarEtapa = (para, motivo = null) => {
    if (para === 'perdido' && !motivo) { setPerdendo(true); return }
    if (!cliente) { setC({ ...c, etapa: para, motivo_perda: para === 'perdido' ? motivo : null }); return }
    salvar(() => moverCliente({ ...cliente, ...c }, para, motivo), `Movido para "${nomeEtapa(para)}".`)
  }

  const perguntaExcluir = 'Excluir este cliente, com o histórico e os retornos dele? Não dá para desfazer. Se ele só não fechou, prefira mover para "Perdido".'
  const excluir = () => salvar(() => excluirCliente(c.id), 'Cliente excluído.')

  return (
    <Folha titulo={cliente ? c.nome || 'Cliente' : 'Novo cliente'} onFechar={onFechar} largo>
      {cliente && zap && (
        <div className="f-contato-rapido">
          {zap && <a className="f-btn f-btn-sm" href={zap} target="_blank" rel="noreferrer"><Icon nome="whatsapp" tamanho={18} /> WhatsApp</a>}
          {c.telefone && <a className="f-btn f-btn-sm" href={`tel:${c.telefone.replace(/\D/g, '')}`}>Ligar</a>}
        </div>
      )}
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo={cliente ? 'Etapa do funil (toque para mudar)' : 'Etapa do funil'}>
          <Escolha rotulo="Etapa" valor={c.etapa} onMudar={(v) => v !== c.etapa && mudarEtapa(v)}
            opcoes={ETAPAS.map((e) => ({ chave: e.chave, nome: e.curto }))} />
        </Campo>
        {c.etapa === 'perdido' && c.motivo_perda && <p className="f-c-slate" style={{ margin: 0 }}>Motivo: {nomeMotivo(c.motivo_perda)}</p>}
        {perdendo && (
          <div className="f-caixa">
            <span className="f-campo-rotulo">Por que o cliente foi perdido?</span>
            <div className="f-escolha" style={{ marginTop: 8 }}>
              {MOTIVOS_PERDA.map((m) => (
                <button key={m.chave} type="button" onClick={() => { setPerdendo(false); mudarEtapa('perdido', m.chave) }}>{m.nome}</button>
              ))}
              <button type="button" onClick={() => { setPerdendo(false); setErro('') }}>Cancelar</button>
            </div>
          </div>
        )}
        <div className="f-ficha-grade">
          <Campo rotulo="Nome" cheio><input className="f-ipt" value={c.nome} onChange={muda('nome')} autoFocus={!cliente} /></Campo>
          <Campo rotulo="Telefone / WhatsApp"><input className="f-ipt" type="tel" value={c.telefone ?? ''} onChange={muda('telefone')} /></Campo>
          <Campo rotulo="CEP" dica={cepStatus || 'Preenche o endereço sozinho'}>
            <input className="f-ipt" inputMode="numeric" value={mostrarCep(c.cep)} onChange={mudaCep} placeholder="00000-000" />
          </Campo>
          <Campo rotulo="Endereço" cheio><input className="f-ipt" value={c.endereco ?? ''} onChange={muda('endereco')} placeholder="Rua e número" /></Campo>
          <Campo rotulo="Complemento"><input className="f-ipt" value={c.complemento ?? ''} onChange={muda('complemento')} placeholder="Ex.: casa 2, condomínio, lote" /></Campo>
          <Campo rotulo="Cidade"><input className="f-ipt" value={c.cidade ?? ''} onChange={muda('cidade')} /></Campo>
          <Campo rotulo="Valor total da obra (R$)">
            <input className="f-ipt" inputMode="decimal" value={textoValor} placeholder="Ex.: 450.000,00"
              onChange={(e) => { setTextoValor(e.target.value); setC({ ...c, valor_estimado: valorDigitado(e.target.value) }) }}
              onBlur={() => setTextoValor(mostrarValor(c.valor_estimado))} />
          </Campo>
          <Campo rotulo="Tipo de obra" cheio><Escolha rotulo="Tipo" opcoes={TIPOS} valor={c.tipo} onMudar={muda('tipo')} /></Campo>
          <Campo rotulo="Origem" cheio><Escolha rotulo="Origem" opcoes={ORIGENS} valor={c.origem} onMudar={muda('origem')} /></Campo>
          {pedeIndicacao(c.origem) && (
            <Campo rotulo="Quem indicou" cheio>
              <input className="f-ipt" value={c.indicado_por ?? ''} onChange={muda('indicado_por')} placeholder="Nome de quem indicou" />
            </Campo>
          )}
          {/* Em Contrato fechado e Negócio perdido não há próxima ação (o que estava escrito fica guardado). */}
          {emAberto(c) && (
            <>
              <Campo rotulo="Próxima ação"><input className="f-ipt" value={c.proxima_acao ?? ''} onChange={muda('proxima_acao')} placeholder="Ex.: marcar visita" /></Campo>
              <Campo rotulo="Data da próxima ação"><input className="f-ipt" type="date" value={c.proxima_data ?? ''} onChange={muda('proxima_data')} /></Campo>
            </>
          )}
          <Campo rotulo="Observações" cheio><textarea className="f-ipt" value={c.observacoes ?? ''} onChange={muda('observacoes')} /></Campo>
        </div>
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} onExcluir={cliente ? excluir : null} pergunta={perguntaExcluir} textoSalvar={cliente ? 'Salvar ficha' : 'Cadastrar'} />
      </form>
      {cliente && (
        <div style={{ marginTop: 22 }}>
          <span className="f-label">Histórico</span>
          {historico.length === 0 ? <p className="f-c-slate">Nenhuma mudança de etapa ainda.</p> : (
            <ul className="f-historico">
              {historico.map((h) => (
                <li key={h.id}>
                  <span className="f-label" title={dataBR(h.data)}>{ddmm(h.data)}</span>
                  <span>
                    {h.de ? <>De <b>{nomeEtapa(h.de)}</b> para <b>{nomeEtapa(h.para)}</b></> : <>Entrou no funil em <b>{nomeEtapa(h.para)}</b></>}
                    {h.motivo_perda && <> · motivo: {nomeMotivo(h.motivo_perda)}</>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Folha>
  )
}
