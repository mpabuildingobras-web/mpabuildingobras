import { useRef, useState } from 'react'
import { Icon, Vazio } from '../components'
import { ErroDeTela } from '../components/ErroDeTela'
import { PuxarParaAtualizar } from '../components/PuxarParaAtualizar'
import { SeletorObra } from '../components/SeletorObra'
import { useObra } from '../lib/ObraContext'
import { PERFIS, SUBTELAS, TELAS, itensDaBarra, menuDoUsuario, mostraSeletorDeObra, podeAbrir, telaDoMenu, telaInicial, telaPrecisaDeObra } from '../lib/menus'
import { HOJE } from '../lib/dados'
import { pode } from '../lib/permissoes'
import { Perfil } from '../screens/cadastros'
import { Contratados } from '../screens/contratados'
import { Cotacoes } from '../screens/cotacoes'
import { Cronograma } from '../screens/cronograma'
import { DiarioDia, DiarioLista } from '../screens/diario'
import { EditarServico } from '../screens/editarServico'
import { Evolucao } from '../screens/evolucao'
import { Faturamento } from '../screens/faturamento'
import { Financeiro } from '../screens/financeiro'
import { Financeiro as FinanceiroEmpresa } from '../fin/Financeiro'
import { Fotos } from '../screens/fotos'
import { Inicio } from '../screens/inicio'
import { Mais } from '../screens/mais'
import { MedicaoDetalhe, Medicoes, Pagamentos, Receber } from '../screens/medicoes'
import { FichaObra, Obras } from '../screens/obras'
import { Orcamento } from '../screens/orcamento'
import { Painel } from '../screens/painel'
import { Servicos } from '../screens/servicos'
import { Tarefas } from '../screens/tarefas'
import { Usuarios } from '../screens/usuarios'

// Uma shell para os três perfis: o menu de cada um vem de lib/menus.js.
// Financeiro e Comercial trocam de tela pelas abas do topo: não precisam do "Voltar".
const TELAS_COM_ABAS = ['finVisao', 'comFunil']

export default function Shell({ usuario, onSair }) {
  const perfil = usuario.role
  const bloqueadas = usuario.telas_bloqueadas ?? []
  const modulos = usuario.modulos ?? []
  const { obra, obraId, recarregarObras } = useObra()
  const [route, setRoute] = useState({ screen: telaInicial(perfil, bloqueadas, modulos), params: {}, obraId })
  // obraDestino: quando a tela abre já trocando de obra (ex.: da lista de obras para a ficha dela).
  const goto = (screen, params = {}, obraDestino = null) => {
    if (!podeAbrir(perfil, screen, bloqueadas, modulos)) return
    setRoute({ screen, params, obraId: obraDestino ?? obraId })
    window.scrollTo({ top: 0 })
  }

  const menu = menuDoUsuario(perfil, bloqueadas, modulos)
  // Subtela aberta em outra obra (um diário, uma medição) não vale na obra nova: volta para a lista.
  const telaAtual = SUBTELAS[route.screen] && route.obraId !== obraId ? telaDoMenu(perfil, route.screen, bloqueadas, modulos) : route.screen
  const doMenu = telaDoMenu(perfil, telaAtual, bloqueadas, modulos)
  // Na barra do celular, uma tela que mora em "Mais" acende o botão "Mais".
  const ativoNaBarra = menu.barra.includes(doMenu) ? doMenu : 'mais'
  const p = { perfil, usuario, goto, params: route.params }

  // Puxar para atualizar: recarrega as obras e remonta a tela, para os carregamentos dela
  // rodarem de novo (sem recarregar a página). Se a pessoa já digitou algo nesta tela,
  // não remonta: remontar jogaria fora o que está no formulário.
  const [chaveTela, setChaveTela] = useState(0)
  const chaveConteudo = `${obraId}-${telaAtual}-${JSON.stringify(route.params)}-${chaveTela}`
  const digitouEm = useRef(null)
  const atualizar = async () => {
    const temDigitado = digitouEm.current === chaveConteudo
    await recarregarObras()
    if (!temDigitado) setChaveTela((c) => c + 1)
  }

  let body
  switch (telaAtual) {
    case 'inicio': body = <Inicio {...p} />; break
    case 'painel': body = <Painel {...p} />; break
    case 'hoje': body = <DiarioDia {...p} params={{ data: HOJE }} />; break
    case 'diario':
    case 'meusDiarios': body = <DiarioLista {...p} />; break
    case 'diarioDia': body = <DiarioDia {...p} />; break
    case 'cronograma': body = <Cronograma {...p} />; break
    case 'editarServico': body = <EditarServico {...p} />; break
    case 'tarefas': body = <Tarefas {...p} />; break
    case 'servicos': body = <Servicos {...p} />; break
    case 'contratados': body = <Contratados {...p} />; break
    case 'orcamento': body = <Orcamento {...p} />; break
    case 'medicoes': body = <Medicoes {...p} />; break
    case 'medicao': body = <MedicaoDetalhe {...p} />; break
    case 'pagamentos': body = <Pagamentos {...p} />; break
    case 'receber': body = <Receber {...p} />; break
    case 'cotacoes': body = <Cotacoes {...p} />; break
    case 'evolucao': body = <Evolucao {...p} />; break
    case 'fotos': body = <Fotos {...p} />; break
    case 'obras': body = <Obras {...p} />; break
    case 'fichaObra': body = <FichaObra {...p} />; break
    case 'usuarios': body = <Usuarios {...p} />; break
    case 'perfil': body = <Perfil {...p} onSair={onSair} />; break
    case 'mais': body = <Mais menu={menu} goto={goto} />; break
    case 'faturamento': body = <Faturamento {...p} />; break
    case 'financeiro': body = <Financeiro {...p} />; break
    case 'finVisao':
    case 'finPagar':
    case 'finReceber':
    case 'finFluxo':
    case 'finCadastros':
    case 'comFunil':
    case 'comRetornos':
    case 'metas':
    case 'agenda': body = <FinanceiroEmpresa tela={telaAtual} goto={goto} usuario={usuario} />; break
    default: body = null
  }

  // Primeiro uso, ou pessoa sem obra liberada: nenhuma tela de obra abre sem obra.
  if (!obra && telaPrecisaDeObra(telaAtual, route.params)) {
    body = pode('obra.criar', usuario)
      ? <Vazio icone="obra" titulo="Cadastre a sua primeira obra" texto="Tudo no app acontece dentro de uma obra: cronograma, diário, orçamento e custos."
        botao="Cadastrar a primeira obra" onBotao={() => goto('fichaObra', { nova: true })} />
      : <Vazio icone="obra" titulo="Nenhuma obra liberada para você" texto="Fale com a engenharia para vincular a sua obra à sua conta." />
  }

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Menu">
        <div className="marca">
          <img className="marca-logo" src="/logo-mpa.webp" alt="MPA Building, Gestão MPA" />
        </div>
        <nav className="side-nav">
          {menu.barra.map((t) => (
            <LinkLateral key={t} tela={t} atual={doMenu} goto={goto} />
          ))}
          {menu.mais.length > 0 && <span className="label sep">Mais</span>}
          {menu.mais.map((t) => (
            <LinkLateral key={t} tela={t} atual={doMenu} goto={goto} />
          ))}
        </nav>
        <div className="side-usuario">
          <button className="side-sair" onClick={onSair}><Icon nome="sair" tamanho={20} />Sair</button>
        </div>
      </aside>

      <PuxarParaAtualizar aoAtualizar={atualizar}>
        <header className="topo">
          <img className="topo-icone so-celular" src="/icone-mpa.png" alt="MPA Building" />
          {mostraSeletorDeObra(perfil, telaAtual, route.params)
            ? <SeletorObra />
            : <span className="topo-titulo so-celular">{TELAS[telaDoMenu(perfil, telaAtual, bloqueadas, modulos)]?.titulo ?? ''}</span>}
          <div className="topo-usuario so-computador-flex">
            <span className="topo-usuario-nome"><strong>{usuario.nome}</strong><span>{PERFIS[perfil].rotulo}</span></span>
            <span className="avatar" aria-hidden="true">{iniciais(usuario.nome)}</span>
          </div>
          <button className="btn-texto so-celular" onClick={onSair}>Sair</button>
        </header>
        {/* Trocar de obra remonta o conteúdo: nada da obra anterior sobra na tela. */}
        <div key={chaveConteudo} onInput={() => { digitouEm.current = chaveConteudo }}>
          {SUBTELAS[telaAtual] && !TELAS_COM_ABAS.includes(doMenu) && <button className="btn-voltar" onClick={() => goto(doMenu)}>‹ Voltar para {TELAS[doMenu].titulo}</button>}
          <ErroDeTela>{body}</ErroDeTela>
        </div>
      </PuxarParaAtualizar>

      <nav className="tabbar" aria-label="Navegação">
        {itensDaBarra(perfil, bloqueadas, modulos).map((t) => (
          <button
            key={t}
            className="tab"
            aria-current={ativoNaBarra === t ? 'page' : undefined}
            onClick={() => goto(t)}
          >
            <Icon nome={TELAS[t].icone} />
            {TELAS[t].curto}
          </button>
        ))}
      </nav>
    </div>
  )
}

// "Manuela Perin" vira "MP"; um nome só vira a primeira letra.
function iniciais(nome) {
  const partes = String(nome ?? '').trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes.at(-1)[0] : '')).toUpperCase() || '?'
}

function LinkLateral({ tela, atual, goto }) {
  return (
    <button
      className="side-link"
      aria-current={atual === tela ? 'page' : undefined}
      onClick={() => goto(tela)}
    >
      <Icon nome={TELAS[tela].icone} tamanho={22} />
      {TELAS[tela].titulo}
    </button>
  )
}
