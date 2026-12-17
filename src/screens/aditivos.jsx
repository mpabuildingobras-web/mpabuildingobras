import { useState } from 'react'
import { Carregando, useAviso, useCarregar, useOcupado } from '../components'
import { HOJE, excluirAditivo, listarAditivos, mudarSituacaoAditivo, salvarAditivo } from '../lib/dados'
import { dataBR } from '../lib/formato'
import { resumoAditivos } from '../lib/aditivos'
import { reais } from '../lib/orcamento'
import { pode } from '../lib/permissoes'

const COR = { Pendente: 'amber', Aprovado: 'green', Recusado: 'slate' }
const VAZIO = { descricao: '', valor: '', data: HOJE, observacao: '' }

// Contrato e aditivos de uma obra, dentro da ficha (16/12/2026).
// contratoAtual: soma dos itens do orçamento (já inclui os aditivos aprovados, que viram item).
// aoMudar: a ficha recarrega o orçamento quando um aditivo é aprovado ou volta para pendente.
export function AditivosDaObra({ usuario, contratoAtual, aoMudar }) {
  const estado = useCarregar(listarAditivos)
  const [form, setForm] = useState(null)
  const [erros, setErros] = useState({})
  const [ocupado, rodar] = useOcupado()
  const [aviso, avisar] = useAviso()
  const editar = pode('aditivos.editar', usuario)
  const lista = estado.data ?? []
  const r = resumoAditivos(lista)
  const original = Math.max(0, (contratoAtual ?? 0) - r.valorAprovado)

  const salvar = (e) => rodar(async () => {
    e.preventDefault()
    const res = await salvarAditivo(form)
    if (res.erros) { setErros(res.erros); return }
    if (res.erro) return avisar(res.erro)
    setForm(null); setErros({})
    avisar(form.id ? 'Aditivo salvo.' : 'Aditivo lançado como pendente.')
    estado.recarregar()
  })

  const mudar = (a, situacao, pergunta) => rodar(async () => {
    if (pergunta && !window.confirm(pergunta)) return
    const res = await mudarSituacaoAditivo(a, situacao)
    if (res.erro) return avisar(res.erro)
    avisar(situacao === 'Aprovado' ? 'Aprovado: o aditivo entrou no orçamento, na medição e no cronograma.' : 'Situação mudada.')
    estado.recarregar()
    aoMudar?.()
  })

  const apagar = (a) => rodar(async () => {
    if (!window.confirm(`Apagar o aditivo ${a.numero}? Isso não pode ser desfeito.`)) return
    const res = await excluirAditivo(a)
    if (res.erro) return avisar(res.erro)
    avisar('Aditivo apagado.')
    estado.recarregar()
  })

  const muda = (c) => (e) => setForm({ ...form, [c]: e.target.value })

  return (
    <div className="panel ficha-bloco aditivos">
      <div className="ficha-bloco-topo">
        <h2>Contrato e aditivos</h2>
        {editar && !form && <button className="btn" onClick={() => { setForm(VAZIO); setErros({}) }}>+ Aditivo</button>}
      </div>
      <div className="aditivos-resumo">
        <div><span className="label">Contrato original</span><b className="num">{reais(original)}</b></div>
        <div><span className="label">Aditivos aprovados</span><b className="num">{r.valorAprovado ? `+ ${reais(r.valorAprovado)}` : reais(0)}</b></div>
        <div className="destaque"><span className="label">Contrato atual</span><b className="num">{reais(contratoAtual ?? 0)}</b></div>
      </div>

      {form && (
        <form className="aditivo-form" onSubmit={salvar} noValidate>
          <div className="field full">
            <label className="label" htmlFor="ad-descricao">O que é o aditivo</label>
            <input id="ad-descricao" value={form.descricao} onChange={muda('descricao')} placeholder="Troca do piso da varanda" aria-invalid={!!erros.descricao} />
            {erros.descricao && <span className="acesso-erro">{erros.descricao}</span>}
          </div>
          <div className="field">
            <label className="label" htmlFor="ad-valor">Valor ao cliente (R$)</label>
            <input id="ad-valor" inputMode="decimal" value={form.valor} onChange={muda('valor')} placeholder="3.800,00" aria-invalid={!!erros.valor} />
            {erros.valor && <span className="acesso-erro">{erros.valor}</span>}
          </div>
          <div className="field">
            <label className="label" htmlFor="ad-data">Data</label>
            <input id="ad-data" type="date" value={form.data} onChange={muda('data')} aria-invalid={!!erros.data} />
            {erros.data && <span className="acesso-erro">{erros.data}</span>}
          </div>
          <div className="field full">
            <label className="label" htmlFor="ad-obs">Observação (opcional)</label>
            <textarea id="ad-obs" value={form.observacao ?? ''} onChange={muda('observacao')} placeholder="Pedido do cliente na visita de 28/10" />
          </div>
          <div className="aditivo-form-acoes full">
            <button type="button" className="btn" onClick={() => { setForm(null); setErros({}) }}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={ocupado}>{ocupado ? 'Salvando…' : form.id ? 'Salvar' : 'Lançar aditivo'}</button>
          </div>
        </form>
      )}

      <Carregando estado={estado}>
        {lista.length === 0 ? (
          <p>{editar ? 'Nenhum aditivo nesta obra. Lance aqui o que o cliente pedir além do contrato.' : 'Nenhum aditivo aprovado nesta obra.'}</p>
        ) : (
          <ul className="aditivos-lista">
            {lista.map((a) => (
              <li key={a.id}>
                <div className="aditivo-linha">
                  <span>
                    <b>Aditivo {a.numero}: {a.descricao}</b>
                    <span className="label">
                      {dataBR(a.data)}{a.situacao === 'Aprovado' && a.aprovado_em ? ` · aprovado em ${dataBR(a.aprovado_em)}` : ''}
                      {a.observacao ? ` · ${a.observacao}` : ''}
                    </span>
                  </span>
                  <span className="aditivo-valor">
                    <b className="num">{reais(a.valor)}</b>
                    <span className={`tag ${COR[a.situacao]}`}>{a.situacao}</span>
                  </span>
                </div>
                {editar && (
                  <div className="item-acoes">
                    {a.situacao === 'Pendente' && <>
                      <button className="btn-texto" disabled={ocupado} onClick={() => mudar(a, 'Aprovado', `Aprovar o aditivo ${a.numero}? Ele entra no orçamento como item cobrável, na medição e no cronograma.`)}>Aprovar</button>
                      <button className="btn-texto" disabled={ocupado} onClick={() => mudar(a, 'Recusado')}>Recusado</button>
                      <button className="btn-texto" disabled={ocupado} onClick={() => { setForm({ ...a, valor: String(a.valor).replace('.', ','), observacao: a.observacao ?? '' }); setErros({}) }}>Editar</button>
                    </>}
                    {a.situacao === 'Aprovado' && (
                      <button className="btn-texto" disabled={ocupado} onClick={() => mudar(a, 'Pendente', `Voltar o aditivo ${a.numero} para pendente? O item sai do orçamento e do cronograma. Só dá se ainda não entrou em nenhuma medição.`)}>Voltar para pendente</button>
                    )}
                    {a.situacao === 'Recusado' && <button className="btn-texto" disabled={ocupado} onClick={() => mudar(a, 'Pendente')}>Reabrir</button>}
                    {a.situacao !== 'Aprovado' && pode('aditivos.apagar', usuario) && <button className="btn-texto c-red" disabled={ocupado} onClick={() => apagar(a)}>Apagar</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {editar && r.pendentes > 0 && <p className="form-nota">{r.pendentes === 1 ? '1 aditivo pendente' : `${r.pendentes} aditivos pendentes`} somando {reais(r.valorPendente)}: só entram no contrato depois de aprovados.</p>}
      </Carregando>
      {aviso}
    </div>
  )
}
