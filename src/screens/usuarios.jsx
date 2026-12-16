import { useState } from 'react'
import { Carregando, Icon, Titulo, useAviso, useCarregar, useOcupado } from '../components'
import { cpfDoEmail, formatarCpf, loginVisivel } from '../lib/cpf'
import { excluirUsuario, listarUsuarios, salvarUsuario, trocarSenhaDeUsuario } from '../lib/dados'
import { MODULOS_EQUIPE, LISTA_MODULOS, TELAS, telasConfiguraveis } from '../lib/menus'
import { useObra } from '../lib/ObraContext'
import { ROLES, ROTULO_ROLE, SENHA_MINIMA } from '../lib/usuarios'

const VAZIO = { nome: '', cpf: '', senha: '', role: 'cliente', situacao: 'ativo', obras: [], telas_bloqueadas: [], modulos: [] }
const ENDERECO_DO_APP = 'https://mpa-gestao-de-obra.vercel.app'
const NOMES_MODULOS = (lista) => LISTA_MODULOS.filter((m) => lista.includes(m)).map((m) => MODULOS_EQUIPE[m].rotulo).join(', ')

// Quem entra no app, em quais obras e em quais telas. Só sócios veem esta tela.
// Acesso novo: nome, CPF e senha provisória; a pessoa entra com o CPF (não existe cadastro aberto).
export function Usuarios({ usuario: eu }) {
  const estado = useCarregar(listarUsuarios)
  const { obras } = useObra()
  const [editando, setEditando] = useState(null)
  const [recado, setRecado] = useState(null)
  const [aviso, avisar] = useAviso()
  const ordem = (u) => (u.role === 'pendente' ? 0 : u.situacao === 'bloqueado' ? 2 : 1)
  const lista = [...(estado.data ?? [])].sort((a, b) => ordem(a) - ordem(b) || a.nome.localeCompare(b.nome))
  const codigos = (ids) => ids.map((id) => obras.find((o) => o.id === id)?.codigo).filter(Boolean).join(', ')
  const editar = (u) => { setRecado(null); setEditando({ ...u, role: u.role === 'pendente' ? 'cliente' : u.role, situacao: u.situacao === 'bloqueado' ? 'bloqueado' : 'ativo', obras: u.obras ?? [], modulos: u.modulos ?? [] }) }
  const novo = () => { setRecado(null); setEditando(editando ? null : VAZIO) }
  return (
    <>
      <Titulo rotulo="Usuários" titulo="Quem acessa o app">
        <p>Só os sócios criam acessos. A pessoa entra com o CPF e a senha que você criar.</p>
        <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={novo}>{editando ? 'Fechar' : '+ Novo acesso'}</button>
      </Titulo>

      {recado && (
        <div className="section">
          <div className="panel usu-recado">
            <strong>Acesso criado. Envie para {recado.nome.split(' ')[0]}:</strong>
            <pre>{recado.texto}</pre>
            <button className="btn" onClick={() => navigator.clipboard?.writeText(recado.texto).then(() => avisar('Mensagem copiada.'), () => avisar('Não deu para copiar: selecione o texto e copie.'))}>Copiar mensagem</button>
            <button className="btn-texto" onClick={() => setRecado(null)}>Fechar</button>
          </div>
        </div>
      )}

      {editando && (
        <div className="section">
          <FormUsuario inicial={editando} obras={obras} eu={eu}
            onCancelar={() => setEditando(null)}
            onSalvo={(d) => {
              setEditando(null)
              estado.recarregar()
              if (d.id) return avisar('Acesso salvo.')
              setRecado({
                nome: d.nome,
                texto: `Olá, ${d.nome.split(' ')[0]}! Seu acesso ao Gestão MPA:\n${ENDERECO_DO_APP}\nCPF: ${formatarCpf(d.cpf)}\nSenha: ${d.senha}\nNo primeiro acesso, troque a senha em "Meu perfil".`,
              })
            }}
            onSenhaTrocada={() => avisar('Senha trocada. Avise a pessoa sobre a senha nova.')}
            onExcluido={() => { setEditando(null); estado.recarregar(); avisar('Acesso excluído.') }} />
        </div>
      )}

      <Carregando estado={estado}>
        <div className="section">
          {lista.map((u) => (
            <div key={u.id} className="item" style={{ cursor: 'default' }}>
              <span className={`sq ${u.role === 'pendente' ? 'amber' : u.situacao === 'bloqueado' ? 'red' : 'green'}`}></span>
              <span>
                <span className="item-title">{u.nome}</span>
                <span className="label item-meta" style={{ display: 'block' }}>{loginVisivel(u.email)}</span>
                <span className="tags">
                  <span className={`tag ${u.role === 'pendente' ? 'amber' : 'slate'}`}>{ROTULO_ROLE[u.role]}</span>
                  {u.situacao === 'bloqueado' && <span className="tag solid-red">Bloqueado</span>}
                  {u.role === 'socio' ? <span className="tag slate">Todas as obras</span> : u.obras.length > 0 && <span className="tag slate">{codigos(u.obras)}</span>}
                  {u.role === 'auxiliar' && <span className={`tag ${(u.modulos ?? []).length ? 'slate' : 'amber'}`}>{(u.modulos ?? []).length ? NOMES_MODULOS(u.modulos) : 'Nenhum módulo'}</span>}
                  {u.role !== 'auxiliar' && u.telas_bloqueadas.length > 0 && <span className="tag amber">{u.telas_bloqueadas.length === 1 ? '1 tela bloqueada' : `${u.telas_bloqueadas.length} telas bloqueadas`}</span>}
                </span>
              </span>
              <button className="btn" onClick={() => editar(u)}>{u.role === 'pendente' ? 'Liberar' : 'Editar'}</button>
            </div>
          ))}
        </div>
      </Carregando>
      {aviso}
    </>
  )
}

function FormUsuario({ inicial, obras, eu, onSalvo, onCancelar, onSenhaTrocada, onExcluido }) {
  const [d, setD] = useState(inicial)
  const [erros, setErros] = useState({})
  const [falha, setFalha] = useState('')
  const [salvando, rodar] = useOcupado()
  const [senhaNova, setSenhaNova] = useState('')
  const [erroSenha, setErroSenha] = useState('')
  const [trocando, rodarTroca] = useOcupado()
  const novo = !inicial.id
  const souEu = inicial.id === eu.id
  const muda = (c) => (e) => setD({ ...d, [c]: e.target.value })
  // Trocar de perfil zera os bloqueios: as telas de um perfil não valem para o outro.
  // Equipe começa só com o Diário marcado; o sócio marca o resto.
  const mudaPerfil = (e) => setD({ ...d, role: e.target.value, telas_bloqueadas: [], modulos: e.target.value === 'auxiliar' ? ['diario'] : [] })
  const alternar = (lista, valor) => (lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor])
  const salvar = async (e) => {
    e.preventDefault()
    setFalha('')
    const r = await salvarUsuario(d)
    if (r.erros) return setErros(r.erros)
    if (r.erro) return setFalha(r.erro)
    onSalvo(d)
  }
  const trocarSenha = async () => {
    setErroSenha('')
    const r = await trocarSenhaDeUsuario(inicial.id, senhaNova)
    if (r.erro) return setErroSenha(r.erro)
    setSenhaNova('')
    onSenhaTrocada()
  }
  const [excluindo, rodarExclusao] = useOcupado()
  const excluir = () => rodarExclusao(async () => {
    if (!window.confirm(`Excluir o acesso de ${inicial.nome}? A pessoa não entra mais e isso não pode ser desfeito.`)) return
    const r = await excluirUsuario(inicial.id)
    if (r.erro) return setFalha(r.erro)
    onExcluido()
  })
  const cpf = cpfDoEmail(inicial.email)
  return (
    <form className="panel form-painel" onSubmit={(e) => rodar(() => salvar(e))} noValidate>
      <div className="field"><label className="label" htmlFor="u-nome">Nome</label>
        <input id="u-nome" value={d.nome} onChange={muda('nome')} autoComplete="off" />{erros.nome && <span className="acesso-erro">{erros.nome}</span>}</div>

      {novo ? (
        <div className="field"><label className="label" htmlFor="u-cpf">CPF</label>
          <input id="u-cpf" inputMode="numeric" placeholder="000.000.000-00" value={d.cpf} onChange={muda('cpf')} autoComplete="off" />
          {erros.cpf && <span className="acesso-erro">{erros.cpf}</span>}</div>
      ) : (
        <div className="field"><span className="label">Entra com</span>
          <p className="usu-login">{cpf ? `CPF ${formatarCpf(cpf)}` : inicial.email}</p></div>
      )}

      {novo && (
        <div className="field full"><label className="label" htmlFor="u-senha">Senha provisória</label>
          {/* Visível de propósito: é a sócia que cria e envia. A pessoa troca no primeiro acesso. */}
          <input id="u-senha" type="text" value={d.senha} onChange={muda('senha')} autoComplete="new-password" spellCheck={false} />
          <span className="form-nota">Pelo menos {SENHA_MINIMA} caracteres. Você envia para a pessoa, e ela troca em "Meu perfil".</span>
          {erros.senha && <span className="acesso-erro">{erros.senha}</span>}</div>
      )}

      {souEu && <p className="form-nota full">Este é o seu acesso: o perfil, as obras e as telas só outro sócio muda.</p>}

      <div className="field"><label className="label" htmlFor="u-role">Perfil</label>
        <select id="u-role" value={d.role} onChange={mudaPerfil} disabled={souEu}>{ROLES.map((r) => <option key={r} value={r}>{ROTULO_ROLE[r]}</option>)}</select>
        {erros.role && <span className="acesso-erro">{erros.role}</span>}</div>

      {!novo && (
        <div className="field"><label className="label" htmlFor="u-sit">Situação</label>
          <select id="u-sit" value={d.situacao} onChange={muda('situacao')} disabled={souEu}>
            <option value="ativo">Ativo: pode entrar</option>
            <option value="bloqueado">Bloqueado: não entra mais</option>
          </select></div>
      )}

      {d.role !== 'socio' && (
        <fieldset className="full form-grupo" disabled={souEu}>
          <legend className="label">Obras que pode ver</legend>
          {obras.length === 0 && <p className="form-nota">Cadastre a obra primeiro, em Obras.</p>}
          {obras.map((o) => (
            <label key={o.id} className="check">
              <input type="checkbox" checked={d.obras.includes(o.id)} onChange={() => setD({ ...d, obras: alternar(d.obras, o.id) })} />
              <span>{o.codigo}, {o.nome}</span>
            </label>
          ))}
          {erros.obras && <span className="acesso-erro">{erros.obras}</span>}
        </fieldset>
      )}

      {d.role === 'auxiliar' ? (
        <fieldset className="full form-grupo" disabled={souEu}>
          <legend className="label">Módulos que pode usar</legend>
          <p className="form-nota">Marque só o que esta pessoa precisa. Ela vê esses módulos apenas nas obras marcadas acima.</p>
          {LISTA_MODULOS.map((m) => (
            <label key={m} className="check">
              <input type="checkbox" checked={(d.modulos ?? []).includes(m)}
                onChange={() => setD({ ...d, modulos: alternar(d.modulos ?? [], m) })} />
              <span><strong>{MODULOS_EQUIPE[m].rotulo}</strong>: {MODULOS_EQUIPE[m].explica}</span>
            </label>
          ))}
          {erros.modulos && <span className="acesso-erro">{erros.modulos}</span>}
        </fieldset>
      ) : (
      <fieldset className="full form-grupo" disabled={souEu}>
          <legend className="label">Telas que pode acessar</legend>
          <p className="form-nota">As opções são as do perfil {ROTULO_ROLE[d.role]}. Para dar mais acesso, troque o perfil.</p>
          <div className="equipe-grid">
            {telasConfiguraveis(d.role).map((t) => (
              <label key={t} className="check">
                <input type="checkbox" checked={!d.telas_bloqueadas.includes(t)}
                  onChange={() => setD({ ...d, telas_bloqueadas: alternar(d.telas_bloqueadas, t) })} />
                <span>{TELAS[t].titulo}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {falha && <p className="acesso-erro full" role="alert">{falha}</p>}
      <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>
      <button type="submit" className="btn btn-primary" disabled={salvando}>{salvando ? 'Salvando…' : novo ? 'Criar acesso' : 'Salvar acesso'}</button>

      {!novo && !souEu && (
        <div className="full usu-senha">
          <span className="label">Trocar a senha</span>
          <p className="form-nota">Para quando a pessoa esquecer a senha. Ela entra com a nova e pode trocar em "Meu perfil".</p>
          <div className="usu-senha-linha">
            <input aria-label="Senha nova" type="text" value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} placeholder={`Senha nova (${SENHA_MINIMA}+ caracteres)`} autoComplete="new-password" spellCheck={false} />
            <button type="button" className="btn" disabled={trocando} onClick={() => rodarTroca(trocarSenha)}>{trocando ? 'Trocando…' : 'Trocar senha'}</button>
          </div>
          {erroSenha && <span className="acesso-erro" role="alert">{erroSenha}</span>}
        </div>
      )}

      {!novo && !souEu && (
        <div className="full zona-excluir">
          <button type="button" className="btn-excluir" disabled={excluindo} onClick={excluir}>
            <Icon nome="lixeira" tamanho={18} />{excluindo ? 'Excluindo…' : 'Excluir acesso'}
          </button>
          <span className="form-nota">Só para quem nunca lançou nada no app. Quem já lançou, deixe como Bloqueado.</span>
        </div>
      )}
    </form>
  )
}
