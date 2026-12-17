// Quem vê o quê no menu. Errar aqui é mostrar dinheiro para quem não pode.
import { LISTA_MODULOS, MENUS, PERFIS, TELAS, TELAS_COM_DINHEIRO, TELAS_SO_SOCIO, itensDaBarra, menuDoUsuario, mostraSeletorDeObra, podeAbrir, telaInicial } from '../src/lib/menus.js'

let ok = 0
let tot = 0

function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) {
    ok++
  } else {
    console.log(`  ✗ ${descricao}`)
    console.log(`     esperado: ${JSON.stringify(esperado)}`)
    console.log(`     veio:     ${JSON.stringify(real)}`)
  }
}

const telasDe = (perfil) => [...MENUS[perfil].barra, ...MENUS[perfil].mais]

conferir('cliente não abre tela só de sócio',
  telasDe('cliente').filter((t) => TELAS_SO_SOCIO.includes(t)), [])
// 17/12/2026: Faturamento, Fotos e Medições a receber saíram do app (pedido da sócia).
conferir('ninguém abre mais Faturamento, Fotos nem Medições a receber',
  Object.keys(MENUS).filter((p) => ['faturamento', 'fotos', 'receber'].some((t) => podeAbrir(p, t, [], LISTA_MODULOS))), [])
conferir('só o sócio abre o Financeiro, as Metas, o Comercial e as Tarefas da empresa (com as abas)',
  Object.keys(MENUS).filter((p) => ['finVisao', 'finPagar', 'finReceber', 'finCadastros', 'comFunil', 'comRetornos', 'agenda', 'metas'].some((t) => podeAbrir(p, t, [], LISTA_MODULOS))), ['socio'])
conferir('seletor de obra: aparece no diário, some no Financeiro, no Comercial e no Início do sócio',
  [mostraSeletorDeObra('socio', 'diario'), mostraSeletorDeObra('socio', 'finVisao'), mostraSeletorDeObra('socio', 'comFunil'), mostraSeletorDeObra('socio', 'metas'),
    mostraSeletorDeObra('socio', 'inicio'), mostraSeletorDeObra('cliente', 'inicio'), mostraSeletorDeObra('socio', 'obras')],
  [true, false, false, false, false, true, false])

// Teto de cada perfil (a Equipe com todos os módulos marcados).
const modulosDe = (perfil) => (perfil === 'auxiliar' ? LISTA_MODULOS : [])
for (const perfil of Object.keys(MENUS)) {
  conferir(`${perfil}: barra do celular tem no máximo 5 itens`, itensDaBarra(perfil, [], modulosDe(perfil)).length <= 5, true)
  conferir(`${perfil}: tela inicial está no menu dele`, podeAbrir(perfil, telaInicial(perfil, [], modulosDe(perfil)), [], modulosDe(perfil)), true)
  conferir(`${perfil}: toda tela do menu tem título`, telasDe(perfil).every((t) => TELAS[t]), true)
}

// Equipe por módulo (16/12/2026): cada pessoa vê só os módulos que o sócio marcou.
const telasEquipe = (mods) => { const m = menuDoUsuario('auxiliar', [], mods); return [...m.barra, ...m.mais] }
conferir('equipe só com Diário: diário de hoje, meus diários e perfil', telasEquipe(['diario']), ['hoje', 'meusDiarios', 'perfil'])
conferir('equipe só com Diário e Cronograma não abre tela com dinheiro', telasEquipe(['diario', 'cronograma']).filter((t) => TELAS_COM_DINHEIRO.includes(t)), [])
conferir('equipe sem módulo nenhum só tem Meu perfil', telasEquipe([]), ['perfil'])
conferir('equipe só com Custos abre Custos da obra', podeAbrir('auxiliar', 'financeiro', [], ['custos']), true)
conferir('equipe só com Custos NÃO abre Medições', podeAbrir('auxiliar', 'medicoes', [], ['custos']), false)
conferir('equipe com Medições abre o detalhe de medição', podeAbrir('auxiliar', 'medicao', [], ['medicoes']), true)
conferir('equipe sem Medições NÃO abre o detalhe de medição', podeAbrir('auxiliar', 'medicao', [], ['diario']), false)
conferir('equipe sem Diário NÃO abre o diário do dia', podeAbrir('auxiliar', 'diarioDia', [], ['custos']), false)
conferir('equipe com Diário abre o diário do dia (pelo "Meus diários")', podeAbrir('auxiliar', 'diarioDia', [], ['diario']), true)
conferir('equipe com Cronograma NÃO edita serviço', podeAbrir('auxiliar', 'editarServico', [], ['cronograma']), false)
conferir('equipe com Diário só: sem "Mais" na barra', itensDaBarra('auxiliar', [], ['diario']).includes('mais'), false)
conferir('equipe com todos os módulos nunca abre Usuários, Obras, Receber, Faturamento, Serviços ou Contratados',
  ['usuarios', 'obras', 'receber', 'faturamento', 'servicos', 'contratados', 'orcamento', 'evolucao', 'painel'].filter((t) => podeAbrir('auxiliar', t, [], LISTA_MODULOS)), [])
conferir('equipe: telas_bloqueadas não liberam nada fora dos módulos', podeAbrir('auxiliar', 'medicoes', ['hoje'], ['diario']), false)
conferir('cliente abre o detalhe de medição (pelos Pagamentos)', podeAbrir('cliente', 'medicao'), true)
conferir('perfil desconhecido não abre nada', podeAbrir('pendente', 'painel'), false)

// Arquiteta do projeto (30/11/2026): acompanha a obra sem ver dinheiro e sem editar nada.
conferir('arquiteta não abre nenhuma tela com dinheiro', telasDe('arquiteta').filter((t) => TELAS_COM_DINHEIRO.includes(t)), [])
conferir('arquiteta não abre tela só de sócio', telasDe('arquiteta').filter((t) => TELAS_SO_SOCIO.includes(t)), [])
conferir('arquiteta vê cronograma e diário (as fotos ficam no diário)', ['cronograma', 'diario'].every((t) => podeAbrir('arquiteta', t)), true)
conferir('arquiteta abre o diário do dia', podeAbrir('arquiteta', 'diarioDia'), true)
conferir('arquiteta NÃO edita serviço do cronograma', podeAbrir('arquiteta', 'editarServico'), false)
conferir('arquiteta NÃO abre medição', podeAbrir('arquiteta', 'medicao'), false)
conferir('sócio continua editando serviço', podeAbrir('socio', 'editarServico'), true)
conferir('cliente vê o cronograma (só ver)', podeAbrir('cliente', 'cronograma'), true)
conferir('cliente NÃO edita serviço do cronograma', podeAbrir('cliente', 'editarServico'), false)

conferir('Tarefas saiu do menu de todos (08/12/2026)', Object.keys(MENUS).some((p) => telasDe(p).includes('tarefas')), false)

console.log(`${ok}/${tot} — menus`)
process.exit(ok === tot ? 0 : 1)
