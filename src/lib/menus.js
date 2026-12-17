// Quem vê qual tela. Dono único dos menus: shell, barra inferior e menu lateral leem daqui.
// O perfil é o TETO de acesso; o sócio pode bloquear telas de cada usuário dentro desse teto
// (telas_bloqueadas), mas nunca dar a alguém uma tela que o perfil dele não tem.
// A Equipe (perfil 'auxiliar') é diferente desde 16/12/2026: ela só vê os MÓDULOS que o sócio
// marcar para cada pessoa (profiles.modulos), e o banco confere o mesmo (tenho_modulo()).

export const PERFIS = {
  socio: { rotulo: 'Sócio', inicio: 'inicio' },
  // Valor gravado continua 'auxiliar'; na tela é "Equipe" (16/12/2026).
  auxiliar: { rotulo: 'Equipe', inicio: 'hoje' },
  cliente: { rotulo: 'Cliente', inicio: 'inicio' },
  // Arquiteta do projeto (30/11/2026): acompanha a obra sem ver dinheiro nenhum.
  arquiteta: { rotulo: 'Arquiteta', inicio: 'inicio' },
}

export const TELAS = {
  inicio: { titulo: 'Início', curto: 'Início', icone: 'home' },
  painel: { titulo: 'Painel do dia', curto: 'Painel', icone: 'lista' },
  hoje: { titulo: 'Diário de hoje', curto: 'Hoje', icone: 'diario' },
  meusDiarios: { titulo: 'Meus diários', curto: 'Diários', icone: 'lista' },
  avanco: { titulo: 'Avanço da obra', curto: 'Avanço', icone: 'home' },
  diario: { titulo: 'Diário de obra', curto: 'Diário', icone: 'diario' },
  cronograma: { titulo: 'Cronograma', curto: 'Cronog.', icone: 'crono' },
  planejamento: { titulo: 'Planejamento', curto: 'Planej.', icone: 'eap' },
  medicoes: { titulo: 'Medições', curto: 'Medições', icone: 'medicao' },
  gestao: { titulo: 'Gestão de Obras', curto: 'Gestão', icone: 'gestao' },
  tarefas: { titulo: 'Tarefas', curto: 'Tarefas', icone: 'tarefa' },
  servicos: { titulo: 'Serviços', curto: 'Serviços', icone: 'ferramenta' },
  contratados: { titulo: 'Contratados', curto: 'Contrat.', icone: 'equipe' },
  orcamento: { titulo: 'Orçamento', curto: 'Orçam.', icone: 'orcamento' },
  pagamentos: { titulo: 'Financeiro', curto: 'Financeiro', icone: 'pagamento' },
  receber: { titulo: 'Medições a receber', curto: 'Receber', icone: 'pagamento' },
  // Financeiro e Comercial da empresa (16-17/12/2026, vindos do Gestão MPA antigo): só sócios.
  // Uma tela por assunto, com abas no topo: as abas são subtelas (SUBTELAS) da primeira.
  finVisao: { titulo: 'Financeiro', curto: 'Financeiro', icone: 'caixa' },
  finPagar: { titulo: 'Contas a pagar', curto: 'Pagar', icone: 'pagamento' },
  finReceber: { titulo: 'Contas a receber', curto: 'Receber', icone: 'pagamento' },
  finFluxo: { titulo: 'Fluxo de caixa', curto: 'Fluxo', icone: 'fin' },
  finCadastros: { titulo: 'Cadastros', curto: 'Cadastros', icone: 'lista' },
  comFunil: { titulo: 'Comercial', curto: 'Comercial', icone: 'equipe' },
  comRetornos: { titulo: 'Retornos', curto: 'Retornos', icone: 'tarefa' },
  agenda: { titulo: 'Tarefas', curto: 'Tarefas', icone: 'tarefa' },
  metas: { titulo: 'Metas e caixa', curto: 'Metas', icone: 'fin' },
  faturamento: { titulo: 'Faturamento', curto: 'Faturam.', icone: 'pagamento' },
  cotacoes: { titulo: 'Compras', curto: 'Compras', icone: 'compras' },
  financeiro: { titulo: 'Custos da obra', curto: 'Custos', icone: 'fin' },
  evolucao: { titulo: 'Evolução da obra', curto: 'Evolução', icone: 'fin' },
  fotos: { titulo: 'Fotos', curto: 'Fotos', icone: 'foto' },
  obras: { titulo: 'Obras', curto: 'Obras', icone: 'obra' },
  usuarios: { titulo: 'Usuários', curto: 'Usuários', icone: 'user' },
  perfil: { titulo: 'Meu perfil', curto: 'Perfil', icone: 'user' },
  mais: { titulo: 'Mais', curto: 'Mais', icone: 'mais' },
}

// Módulos que o sócio marca para cada pessoa da Equipe, na ordem em que aparecem no menu.
// A lista do banco (CHECK em profiles.modulos) é a mesma: mudar aqui é mudar lá junto.
export const MODULOS_EQUIPE = {
  diario: { rotulo: 'Diário de obra', explica: 'lança e envia o diário das obras dela', telas: ['hoje', 'meusDiarios'] },
  cronograma: { rotulo: 'Cronograma', explica: 'só ver, sem valores', telas: ['cronograma'] },
  medicoes: { rotulo: 'Medições', explica: 'lança, fecha e marca como paga (excluir é só sócio)', telas: ['medicoes'] },
  custos: { rotulo: 'Custos da obra', explica: 'lança e marca como pago o pagamento de prestador e outros custos', telas: ['financeiro'] },
  compras: { rotulo: 'Compras', explica: 'monta o quadro de concorrência e envia ao cliente', telas: ['cotacoes'] },
}
export const LISTA_MODULOS = Object.keys(MODULOS_EQUIPE)

// barra = itens fixos da barra inferior do celular (até 4; o 5º é "Mais" quando houver mais).
// mais  = o resto, que no computador aparece direto no menu lateral.
export const MENUS = {
  socio: {
    // Dashboard geral na tela inicial; Gestão de Obras e Planejamento saíram do menu (pedido da sócia
    // em 28/11/2026; o código continua no projeto). O Financeiro voltou no mesmo dia como "Custos da obra".
    // Tarefas saiu do app em 08/12/2026 (pedido da sócia; o código continua no projeto). Medições no lugar.
    // 17/12/2026 (pedido da sócia): saíram Faturamento, Fotos (as fotos ficam no diário) e Medições a
    // receber (está em Contas a receber); Financeiro e Comercial viraram uma tela cada, com abas no topo.
    barra: ['inicio', 'diario', 'cronograma', 'medicoes'],
    mais: ['obras', 'finVisao', 'metas', 'comFunil', 'agenda', 'financeiro', 'cotacoes', 'orcamento', 'evolucao', 'servicos', 'contratados', 'painel', 'usuarios', 'perfil'],
  },
  // Teto da Equipe: tudo o que algum módulo dá. Cada pessoa vê só os módulos dela (menuDoUsuario).
  auxiliar: {
    barra: ['hoje', 'meusDiarios', 'cronograma', 'medicoes'],
    mais: ['financeiro', 'cotacoes', 'perfil'],
  },
  cliente: {
    // Orçamento só com o valor ENG. por etapa e o total, nunca o MO (quadro, 24/11/2026);
    // previsto × executado em Evolução, sem custo (quadro, 24/11/2026).
    // Tela inicial = o Dashboard da obra dele (28/11/2026), no lugar do antigo Avanço.
    barra: ['inicio', 'pagamentos', 'diario', 'cronograma'],
    // Cronograma só ver (30/11/2026): datas planejadas e realizadas de cada etapa.
    mais: ['evolucao', 'orcamento', 'cotacoes', 'perfil'],
  },
  arquiteta: {
    // Só acompanhamento (30/11/2026): cronograma (só ver), diários aprovados e fotos. Nada de
    // valores: no banco ela não lê medições, orçamento, valores, compras nem custos.
    barra: ['inicio', 'cronograma', 'diario', 'perfil'],
    mais: [],
  },
}

// Telas que mostram preço, valor ou custo. O auxiliar não abre nenhuma.
export const TELAS_COM_DINHEIRO = ['medicoes', 'orcamento', 'pagamentos', 'receber', 'faturamento', 'cotacoes', 'financeiro', 'evolucao']

// Telas que mostram custo interno, dados da equipe ou juntam obras. Só sócio.
// O Cronograma saiu daqui em 30/11/2026: a arquiteta vê (só ver). Editar serviço continua só sócio.
export const TELAS_SO_SOCIO = ['receber', 'faturamento', 'gestao', 'tarefas', 'servicos', 'contratados', 'financeiro', 'planejamento', 'medicoes', 'obras', 'usuarios']

// Subtelas que só o sócio abre, mesmo quem vê a tela de onde elas saem.
const SUBTELAS_SO_SOCIO = ['editarServico']

// Telas que não estão no menu, abertas a partir de outra. Herdam a permissão de quem as abre.
export const SUBTELAS = {
  diarioDia: ['diario', 'meusDiarios', 'hoje'],
  medicao: ['medicoes', 'pagamentos'],
  fichaObra: ['obras'],
  finPagar: ['finVisao'],
  finReceber: ['finVisao'],
  finCadastros: ['finVisao'],
  finFluxo: ['finVisao'],
  comRetornos: ['comFunil'],
  editarServico: ['cronograma'],
}

// Menu de um usuário: o do perfil, menos o que o sócio bloqueou.
// Equipe: só as telas dos módulos dela, na ordem dos módulos; cabem 4 na barra, o resto vai para "Mais".
export function menuDoUsuario(perfil, bloqueadas = [], modulos = []) {
  const m = MENUS[perfil]
  if (!m) return { barra: [], mais: [] }
  if (perfil === 'auxiliar') {
    const telas = [...LISTA_MODULOS.filter((x) => modulos.includes(x)).flatMap((x) => MODULOS_EQUIPE[x].telas), 'perfil']
    return telas.length <= 4 ? { barra: telas, mais: [] } : { barra: telas.slice(0, 4), mais: telas.slice(4) }
  }
  const livre = (t) => !bloqueadas.includes(t)
  return { barra: m.barra.filter(livre), mais: m.mais.filter(livre) }
}

// Telas que o sócio pode marcar para um perfil. "Meu perfil" fica sempre: é onde se sai do app.
export const telasConfiguraveis = (perfil) => {
  const m = MENUS[perfil]
  return m ? [...m.barra, ...m.mais].filter((t) => t !== 'perfil') : []
}

export function telaInicial(perfil, bloqueadas = [], modulos = []) {
  const m = menuDoUsuario(perfil, bloqueadas, modulos)
  const inicio = PERFIS[perfil]?.inicio
  return m.barra.includes(inicio) ? inicio : ([...m.barra, ...m.mais][0] ?? 'perfil')
}

export function podeAbrir(perfil, tela, bloqueadas = [], modulos = []) {
  const m = menuDoUsuario(perfil, bloqueadas, modulos)
  if (!MENUS[perfil]) return false
  if (tela === 'mais') return m.mais.length > 0
  if (SUBTELAS_SO_SOCIO.includes(tela) && perfil !== 'socio') return false
  if (SUBTELAS[tela]) return SUBTELAS[tela].some((pai) => podeAbrir(perfil, pai, bloqueadas, modulos))
  return m.barra.includes(tela) || m.mais.includes(tela)
}

// Telas que funcionam sem nenhuma obra cadastrada. As outras pedem para cadastrar a primeira.
const TELAS_SEM_OBRA = ['inicio', 'receber', 'finVisao', 'finPagar', 'finReceber', 'finFluxo', 'finCadastros', 'comFunil', 'comRetornos', 'agenda', 'metas', 'obras', 'contratados', 'usuarios', 'perfil', 'mais', 'gestao', 'faturamento']

// O seletor de obra no topo só aparece nas telas de UMA obra (pedido da sócia em 17/12/2026):
// nas da empresa (Financeiro, Comercial, Obras, Início do sócio...) ele some.
export function mostraSeletorDeObra(perfil, tela, params = {}) {
  if (tela === 'inicio' || tela === 'perfil' || tela === 'mais') return perfil !== 'socio' && tela === 'inicio'
  return telaPrecisaDeObra(tela, params) && tela !== 'fichaObra'
}

export function telaPrecisaDeObra(tela, params = {}) {
  if (tela === 'fichaObra') return !params.nova
  return !TELAS_SEM_OBRA.includes(tela)
}

// Item do menu que acende quando a tela atual é uma subtela.
export function telaDoMenu(perfil, tela, bloqueadas = [], modulos = []) {
  if (!SUBTELAS[tela]) return tela
  return SUBTELAS[tela].find((pai) => podeAbrir(perfil, pai, bloqueadas, modulos)) ?? tela
}

export function itensDaBarra(perfil, bloqueadas = [], modulos = []) {
  const m = menuDoUsuario(perfil, bloqueadas, modulos)
  return m.mais.length ? [...m.barra, 'mais'] : [...m.barra]
}
