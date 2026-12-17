// Peças comuns dos formulários do Financeiro (vindas do Gestão MPA antigo em 16/12/2026).
import { useState } from 'react'
import { Icon, useOcupado } from '../components'
import { useDados } from '../lib/DadosContext'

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
