// Quem vê qual tela. Dono único dos menus: shell, barra inferior e menu lateral leem daqui.
// O perfil é o TETO de acesso; o sócio pode bloquear telas de cada usuário dentro desse teto
// (telas_bloqueadas), mas nunca dar a alguém uma tela que o perfil dele não tem.

export const PERFIS = {
  socio: { rotulo: 'Sócio', inicio: 'inicio' },
  auxiliar: { rotulo: 'Auxiliar', inicio: 'hoje' },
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
  pagamentos: { titulo: 'Contas a pagar', curto: 'Pagar', icone: 'pagamento' },
  receber: { titulo: 'Contas a receber', curto: 'Receber', icone: 'pagamento' },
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

// barra = itens fixos da barra inferior do celular (até 4; o 5º é "Mais" quando houver mais).
// mais  = o resto, que no computador aparece direto no menu lateral.
export const MENUS = {
  socio: {
    // Dashboard geral na tela inicial; Gestão de Obras e Planejamento saíram do menu (pedido da sócia
    // em 28/11/2026; o código continua no projeto). O Financeiro voltou no mesmo dia como "Custos da obra".
    // Tarefas saiu do app em 08/12/2026 (pedido da sócia; o código continua no projeto). Medições no lugar.
    barra: ['inicio', 'diario', 'cronograma', 'medicoes'],
    mais: ['painel', 'receber', 'evolucao', 'orcamento', 'servicos', 'contratados', 'cotacoes', 'financeiro', 'faturamento', 'fotos', 'obras', 'usuarios', 'perfil'],
  },
  auxiliar: {
    barra: ['hoje', 'meusDiarios', 'perfil'],
    mais: [],
  },
  cliente: {
    // Orçamento só com o valor ENG. por etapa e o total, nunca o MO (quadro, 24/11/2026);
    // previsto × executado em Evolução, sem custo (quadro, 24/11/2026).
    // Tela inicial = o Dashboard da obra dele (28/11/2026), no lugar do antigo Avanço.
    barra: ['inicio', 'pagamentos', 'diario', 'fotos'],
    // Cronograma só ver (30/11/2026): datas planejadas e realizadas de cada etapa.
    mais: ['cronograma', 'evolucao', 'orcamento', 'cotacoes', 'perfil'],
  },
  arquiteta: {
    // Só acompanhamento (30/11/2026): cronograma (só ver), diários aprovados e fotos. Nada de
    // valores: no banco ela não lê medições, orçamento, valores, compras nem custos.
    barra: ['inicio', 'cronograma', 'diario', 'fotos'],
    mais: ['perfil'],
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
  editarServico: ['cronograma'],
}

// Menu de um usuário: o do perfil, menos o que o sócio bloqueou.
export function menuDoUsuario(perfil, bloqueadas = []) {
  const m = MENUS[perfil]
  if (!m) return { barra: [], mais: [] }
  const livre = (t) => !bloqueadas.includes(t)
  return { barra: m.barra.filter(livre), mais: m.mais.filter(livre) }
}

// Telas que o sócio pode marcar para um perfil. "Meu perfil" fica sempre: é onde se sai do app.
export const telasConfiguraveis = (perfil) => {
  const m = MENUS[perfil]
  return m ? [...m.barra, ...m.mais].filter((t) => t !== 'perfil') : []
}

export function telaInicial(perfil, bloqueadas = []) {
  const m = menuDoUsuario(perfil, bloqueadas)
  const inicio = PERFIS[perfil]?.inicio
  return m.barra.includes(inicio) ? inicio : ([...m.barra, ...m.mais][0] ?? 'perfil')
}

export function podeAbrir(perfil, tela, bloqueadas = []) {
  const m = menuDoUsuario(perfil, bloqueadas)
  if (!MENUS[perfil]) return false
  if (tela === 'mais') return m.mais.length > 0
  if (SUBTELAS_SO_SOCIO.includes(tela) && perfil !== 'socio') return false
  if (SUBTELAS[tela]) return SUBTELAS[tela].some((pai) => podeAbrir(perfil, pai, bloqueadas))
  return m.barra.includes(tela) || m.mais.includes(tela)
}

// Telas que funcionam sem nenhuma obra cadastrada. As outras pedem para cadastrar a primeira.
const TELAS_SEM_OBRA = ['inicio', 'receber', 'obras', 'contratados', 'usuarios', 'perfil', 'mais', 'gestao', 'faturamento']

export function telaPrecisaDeObra(tela, params = {}) {
  if (tela === 'fichaObra') return !params.nova
  return !TELAS_SEM_OBRA.includes(tela)
}

// Item do menu que acende quando a tela atual é uma subtela.
export function telaDoMenu(perfil, tela, bloqueadas = []) {
  if (!SUBTELAS[tela]) return tela
  return SUBTELAS[tela].find((pai) => podeAbrir(perfil, pai, bloqueadas)) ?? tela
}

export function itensDaBarra(perfil, bloqueadas = []) {
  const m = menuDoUsuario(perfil, bloqueadas)
  return m.mais.length ? [...m.barra, 'mais'] : [...m.barra]
}
