# Gestão de Obra

Acompanhamento da execução de reformas: o auxiliar lança o diário no canteiro, os sócios aprovam, e o Painel do dia mostra o serviço mais atrasado e a previsão de entrega pela cadeia de serviços. O cliente acompanha avanço, orçamento, pagamentos e fotos.
React + Vite + Supabase + Vercel; única biblioteca do app: `@supabase/supabase-js`. Perfis: `socio`, `auxiliar`, `cliente` (e `pendente`, antes da liberação). O que cada um vê está em `PRD-FRONTEND.md` e `PRD-BACKEND.md`, que mandam sobre este arquivo em produto; este arquivo manda em como o código é feito.

## Este app é MULTI-OBRA (vale para todo módulo, agora e depois)

1. **Toda tabela de lançamento tem `obra_id` obrigatório**, apontando para `obras`. Sem exceção nos módulos novos. Só ficam fora o que não pertence a uma obra: `profiles` e `contratados` (a equipe circula entre obras).
2. **Todo módulo novo filtra por `obra_id`.** Quem filtra é a camada de dados (`src/lib/dados.js`), que lê a obra atual do contexto; as telas não passam o id e não filtram sozinhas. Recorte pronto em `src/lib/obras.js` (`somenteDaObra`): sem obra escolhida devolve **nada**, nunca tudo.
3. **Nenhuma tela mostra dado de duas obras juntas**, a não ser que seja explicitamente um comparativo entre obras. Hoje são: **Faturamento**, **Gestão de Obras**, **Tarefas em "Todas as obras"** e a detecção de conflito de prestador em **Serviços**. Todas só para sócios, com consulta agregada na camada de dados (uma linha por obra), nunca um laço chamando o banco obra a obra.
4. **Seletor de obra sempre visível no topo.** Trocar de obra remonta a árvore de telas (`key={obraId}` na shell): nada da obra anterior pode sobrar na tela, nem ser salvo nela.
5. **A obra escolhida fica guardada** e volta ao reabrir (`escolherObraInicial` em `src/lib/obras.js`). Qualquer coisa guardada no navegador tem o `obra_id` na chave.
6. **Desenvolve-se sempre com duas obras diferentes** no mock e no seed. Com uma só, filtro esquecido não dá sintoma.
7. No banco (Etapa 7): RLS por obra em toda tabela, com a mesma política repetida, via função `minhas_obras()`; sócio vê todas.

Situação da obra: `Em andamento`, `Parada`, `Concluída` — texto idêntico na tela e no CHECK (`SITUACOES` em `src/lib/obras.js` é o dono). Decidido em 10/11/2026, ainda não construído: entra `Em preparação`, que é a situação de toda obra nova. Só sócio vê obra nessa situação, e ela só vira `Em andamento` com cronograma.

## Quem pode o quê

1. **O quadro manda nas permissões do app:** `docs/permissoes/QUEM-PODE-O-QUE.md`, com a cópia que o código lê em `docs/permissoes/quadro.json` (chave `assunto.acao`). Em permissões ele vale mais que o PLANO, os PRDs e a seção de dinheiro logo abaixo (decidido em 15/11/2026).
2. **Quando um pedido trouxer papéis ou permissões diferentes do quadro**, siga o quadro e avise a Manuela da diferença antes de construir.
3. **Mudar uma permissão é mudar junto** o quadro, o JSON, o `src/lib/permissoes.js`, a regra do banco (RLS) e o teste de permissões, e anotar no quadro a data e o porquê. Decisão que só existe no chat não existe.

Linha marcada [PENDENTE] no quadro não se constrói antes da resposta dela.

## Dinheiro: quem não pode ver o quê

- **Auxiliar nunca vê preço nem valor** de nada.
- **Cliente nunca vê custo** (TOTAL MO da planilha, custos da obra, margem, Faturamento).
- **Cliente nunca recebe a lista de contratados nem tarefas.** No diário aprovado ele vê só o nome e a atividade do dia, inclusive o prestador de cada serviço lançado. Nunca vê a função.
- **`telas_bloqueadas` só esconde tela.** O perfil é o teto; dinheiro se protege por perfil na RLS, nunca por essa lista.
- O banco esconde por **linha, não por coluna**: valor e custo moram em tabelas separadas (`servicos_valores` × `servicos_custos`). Não junte numa tabela só "para simplificar".

## Onde o código novo vai

Uma pergunta decide: **"isto continuaria verdade se a tela fosse outra?"**

- **Sim → `src/lib/*.js`.** Regra pura: cálculo da cascata, recorte por obra, medição, formatação. Sem React, sem banco, sem `window`. Import com `.js` explícito. É a única camada com teste.
- **Não → `src/screens/*.jsx`.** Estado de interface e layout. A tela pede a decisão à lib.
- `src/lib/dados.js` — **única porta do banco** (e do mock). Nenhuma tela chama o Supabase direto.

`if` de negócio dentro de tela vai para `lib`, mesmo com três linhas. Constante compartilhada (status, papéis, situações) tem um dono só.

## Régua de verificação

```bash
npm run check
```

Build + lint + testes. **Fecha em zero** — não há linha de base. Aviso novo é seu e é de agora.
Verde não prova que a tela funciona: a tela se confere olhando.
**Todo bug corrigido em `src/lib/` nasce com teste junto**, em `tests/`.

## Antes de subir pro GitHub

Diff que toca em `src/lib/supabase.js`, `src/lib/dados.js`, políticas RLS, migrations, regra de `obra_id`, ou fluxo de dinheiro (orçamento, medição, pagamentos, faturamento) → rodar a revisão de código (`/code-review` no Claude Code, `/review` no Codex) antes de subir. RLS frouxa vaza a obra de um cliente para outro sem sintoma.

## Deploy

Ainda não publicado (Etapa 9). O agente roda npm e git; a pessoa não digita comando.

## Armadilhas desta base

- **Pasta fora do OneDrive de propósito** (`C:\Users\manue\projetos\gestao-de-obra`). A `node_modules` dentro do OneDrive trava sincronização e o app.
- **No Windows, se `npm` der "execução de scripts desabilitada"**, use `npm.cmd`. Nunca mexer na política do Windows.
- **Testes de permissões do banco:** `tests/permissoes-banco.sql` (pessoas e obras liberadas), `tests/permissoes-banco-diario.sql` e `tests/permissoes-banco-fotos.sql`. Rodam no SQL do Supabase depois de QUALQUER mudança de permissão; terminam sempre com um erro de propósito ("RESULTADO n falha(s)") que desfaz tudo o que criaram. Não entram no `npm run check` porque precisam do banco.
- **O banco está fechado pelo quadro desde 23/11/2026:** nenhuma regra `using (true)`, nada liberado para quem não fez login (teste do estranho: as 8 tabelas devolvem 42501 só com a chave publicável). Tabela nova nasce com a regra do quadro, nunca com regra provisória.
- **Neste ambiente, o agente não consegue aplicar mudança no banco** (o modo de permissão recusa `apply_migration` e SQL que escreve). O caminho combinado: o agente escreve a migration em `supabase/migrations/`, a Manuela cola no SQL Editor do Supabase, e o agente confere só lendo.
- **O cadastro público do Supabase fica desligado** (Allow new users to sign up = off; conferido em `/auth/v1/settings`, `disable_signup: true`, 23/11/2026). Só os sócios criam login. Ligar de novo abre o app para qualquer um.
- **Tabela nova nasce fechada para o app.** Toda tabela precisa de `grant` na migration, só para `authenticated`. Erro 42501 é GRANT faltando, não RLS. Nunca `grant all`, nunca `to anon`.

## Higiene de código (vale para toda mudança)

- Ao remover um recurso, cace a cadeia inteira no mesmo lote: função em `lib/dados.js` → contexto → telas → query.
- Zero avisos novos de lint.
- Código comentado não é backup, o git é. Comentário explica *por quê*.
- Antes de apagar, prove que está morto (grep no projeto inteiro).
- Estado que nunca muda ou nunca é lido é lixo.
- **Limpeza NUNCA toca no banco nem em arquivo de dado.** Tabela ou coluna órfã continua existindo até decisão de quem é dono.

## Checklist de testes vivo

Eu, Manuela, não programo: decido o produto e testo na tela. Você constrói. Para eu saber o que testar e você saber o que deu errado, a gente usa uma página de testes viva, que você mantém e eu marco. Vale em toda conversa, daqui pra frente.

### 1. A página

Na primeira melhoria que precisar de teste, crie uma página publicada chamada "Testes do Gestão de Obra", com um banco de dados próprio (as marcas ficam guardadas no servidor, não no navegador). Se não existir ferramenta de página publicada na conversa, crie um arquivo `testes.html` na pasta do projeto que guarde as marcas no próprio navegador, e me diga que, nesse caso, você precisa que eu cole o resultado de volta.

A página tem:

- No topo, a rodada: nome ("Rodada 2 · Cadastros no banco · 21/10"), uma nota curta do que mudou e o que fazer antes de começar (por exemplo, "aperte Ctrl+F5").
- Um cartão por item a testar, agrupado por módulo, com:
  - título: o que se testa, em uma linha;
  - passos: numerados, uma ação por passo, com os nomes exatos que aparecem na tela ("Clique em **+ Empresa**", e não "crie uma empresa");
  - **esperado**: o que eu devo ver se deu certo, de forma que eu consiga dizer sim ou não sem interpretar;
  - **três botões**: `A testar` · `Funcionou` · `Problema`;
  - **um campo de observação**, para eu escrever o que vi.
- Sem enfeite: a página é ferramenta. Funciona no celular.

### 2. O ciclo

1. **Você constrói** a melhoria.
2. **Antes de me passar**, você confere o que dá para conferir sozinho: roda os testes e o "portão" do projeto (aqui, `npm run check`), olha a tela no navegador, e quando mexer no banco, roda o teste de permissões. **Só me passa o que passou.** Se algo você não conseguiu conferir (por exemplo, porque exige a minha senha), diga qual.
3. **Você escreve os itens** na página e me manda o link com um resumo de uma linha por item.
4. **Eu testo** e marco cada item, escrevendo o que vi nos que deram problema.
5. **Eu aviso** ("atualizei os testes"). Você lê as marcas direto da página: eu não preciso copiar nada para o chat.
6. **Para cada problema**, você descobre a causa antes de mexer: lê o código, os registros do servidor e o banco. Me explica em uma linha o que estava acontecendo e o que mudou.
7. **Você limpa a página**: o que passou **sai**; o que deu problema volta como `A testar`, com os passos ajustados; o que é novo entra. Atualiza a nota da rodada.
8. Repete até não sobrar nada. Aí a rodada fecha, e a página diz "nada a testar agora".

**Nada morto fica guardado.** A página mostra só o que falta testar. Se você quiser manter histórico, uma linha por item aprovado vai para um diário em texto no projeto (`docs/DIARIO.md`: data, o que mudou, o que passou), nunca na página.

### 3. Como escrever um bom item

- **Um comportamento por item.** "Cadastrar e editar empresa" são dois, se puderem falhar separados.
- **Passos que qualquer pessoa repete** sem saber programar, na ordem da tela.
- **Esperado observável:** "a empresa aparece na lista com o telefone novo", e não "salva corretamente".
- **Teste o caminho errado também:** o campo vazio, o e-mail inválido, o botão clicado duas vezes, a coisa que não deveria ser permitida.
- **Diga qual conta usar** quando importar (admin, usuário comum, outro perfil).
- **Diga se o teste grava dado de verdade**, e como desfazer depois.

### 4. Quando o banco de dados entra: os itens que nunca faltam

Ligar o banco é o momento em que mais coisa quebra calada. Para cada tela que passa a gravar, inclua itens que provem:

| Prova | O item pergunta | Por que |
|---|---|---|
| **Ficou gravado** | Depois de salvar, **aperte F5**: continua lá? | O protótipo guardava na memória; o banco pode não ter gravado e a tela fingir que sim |
| **Gravou certo** | O que voltou do F5 é exatamente o que eu digitei (acento, data, número, ordem)? | Tradução entre a tela e o banco perde campo sem avisar |
| **Cada um vê o seu** | Com a conta de outro perfil (e de outro cliente, obra ou empresa, se o app tiver vários), eu vejo só o que devo? | A regra de permissão do banco é a única tranca de verdade; esconder botão não protege nada |
| **Quem não pode, não consegue, e é avisado** | O perfil sem permissão tenta gravar: o banco recusa **e a tela diz por quê**? | Recusa calada parece bug; aviso claro é produto |
| **Nada duplica** | Salvar duas vezes, importar de novo, tirar e pôr de volta: aparece repetido? | Botão clicado duas vezes e reimportação são as duplicatas mais comuns |
| **Apagar não some com histórico** | Desativar algo que outra tela usa: a outra tela continua funcionando? | Registro que outro lugar lê se desativa, não se apaga |
| **Lista vazia e lista grande** | A tela sem nenhum dado diz o que fazer? Com muitos dados, aparece tudo? | O banco corta listas grandes sem avisar (no Supabase, 1.000 linhas) |
| **Erro de rede** | Se a internet cair no meio, a tela diz que não salvou? | Gravação perdida sem aviso é o pior defeito possível |

E do seu lado, antes de me passar qualquer item de banco:

- **Toda mudança no banco é um arquivo versionado** no projeto, nunca um clique no painel.
- **Um teste de permissões automático**: cada perfil tenta ler e gravar no que é seu e no que é do vizinho, dentro de uma transação desfeita no fim (nada fica no banco). Roda depois de qualquer mudança de permissão.
- **Revisão de código** em toda mudança que toca a camada de dados, as regras de permissão ou o login, antes de subir.
- **Os avisos de segurança do painel do banco** conferidos depois de cada mudança, com cada aviso explicado (intencional ou a corrigir).

### 5. O que você nunca faz

- Digitar senha, chave ou token, nem criar conta em meu nome. Se um teste precisa disso, o passo diz "entre com a sua conta" e eu faço.
- Colocar qualquer segredo (chave, senha, `.env`) no código, no Git ou na página de testes.
- Usar dado real de cliente como exemplo. Exemplo é sempre fictício.
- Dizer que algo está pronto sem ter rodado o portão e olhado a tela; e, se não conseguiu olhar, dizer isso.
- Apagar dado de verdade para "limpar o teste". Desativar, sim; apagar, só com o meu ok.

### 6. Como me responder

Depois de cada rodada, uma resposta curta:

- o que passou e saiu da página;
- uma tabela com cada problema: **o que estava acontecendo** · **o que mudou**;
- o que voltou para teste e o que é novo;
- o que você não conseguiu conferir e por quê;
- o que está esperando uma decisão minha.

Em português simples, sem jargão. Se precisar de uma decisão minha, pergunte uma coisa de cada vez, com a sua recomendação.

## Onde paramos (atualizado em 28/11/2026)

Nota de passagem entre conversas: atualize ou apague esta seção ao retomar.

**28/11/2026: Início (Dashboard) e o "hoje" de verdade**

- Tela inicial nova `inicio` (`lib/dashboard.js`, `screens/inicio.jsx`, testes em `tests/dashboard.mjs`). Sócio: todas as obras (previsto × realizado físico, anel, atrasos, diários para aprovar, pessoas hoje) e a lista Atenção. Cliente: só a obra dele, só o aprovado, sem valores.
- Saíram do menu (pedido da sócia): Gestão de Obras (virou o Início), Financeiro da obra e Planejamento. O código ficou; para voltar, é recolocar em `MENUS` (`lib/menus.js`) e no `Shell.jsx`. O Avanço do cliente virou o Início dele; o Painel do dia foi para Mais.
- Corrigido: `HOJE` vinha fixo (03/11/2026) também com o banco. Agora `lib/dados.js` usa a data de Brasília quando `USAR_MOCK` é false.
- Acessos pelo app (28/11): a tela Usuários grava no banco. Acesso novo = nome, CPF e senha provisória; a pessoa entra com o CPF (vira o e-mail de login `CPF@cpf.mpabuilding.com.br`, `lib/cpf.js`). Criar login e trocar senha de outra pessoa passam pela Edge Function `usuarios` (`supabase/functions/usuarios`, publicada pelo conector em 28/11), que confere se quem pede é sócio ativo; a chave de administrador só existe lá. Continua sem cadastro aberto.
- Medições no banco (28/11, migration `20261128120000`): `medicoes` + `medicoes_itens` (% e valor por item do orçamento, sobre o ENG.). Regras em `lib/medicoes.js` (planilha, saldo, resumo, contas a receber); gatilho no banco trava item de medição fechada e não deixa passar de 100%. Fechada = conta a pagar do cliente (Contas a pagar) e a receber dos sócios (tela `receber`, todas as obras).
- Obra de demonstração (28/11): `obras.demonstracao = true`. Não entra no Início, em Contas a receber, no Faturamento nem em nenhuma soma dos sócios. A AP101 é a de demonstração; a CASA02 foi apagada a pedido.
- Cronograma com datas da sócia (28/11, noite, migration `20261128200000`): `servicos.inicio_planejado` e `termino_planejado`. Aba "Datas das etapas" em `screens/cronograma.jsx` (preencher pelo automático = `datasAutomaticas` em `lib/cronograma.js`, ajustar, marcar "Terminou em" = `concluido_em`). A data planejada vira o limite da etapa na cascata; `prazoDaEtapa` diz no prazo, atrasado ou antecipado (dias úteis).
- 28/11 (noite, depois): "Etapa concluída" no diário (`diarios_execucoes.concluiu`, migration `20261128210000`); com datas planejadas a previsão segue o plano da sócia (etapas em paralelo valem) e só empurra quando a anterior atrasou de verdade; obra que não começou não mostra atraso. Documentos da obra com arquivo de verdade (pasta privada `documentos`, migration `20261128213000`). Plural de "dia útil" pelo `diasUteis` de `lib/formato.js`.
- Quadro de concorrência (28/11, noite, migration `20261128220000`): `cotacoes_itens`, `cotacoes_precos` (unitário por item e loja), `cotacoes_propostas` com `frete`, `observacao`, `arquivo` (pasta privada `propostas`). Regras em `lib/compras.js` (`montarQuadro`), PDF em `lib/quadroPdf.js` (abre página e imprime). Cliente escolhe pela função `escolher_fornecedor` (security definer). Valores digitados pela sócia olhando o PDF (ela não quis leitura automática).
- Perfil `arquiteta` (30/11, migration `20261130160000`): menu `inicio, cronograma, diario, fotos`; entra pela porta do cliente; no banco lê como o cliente só o diário aprovado, e fica fora de todas as regras que liberam dinheiro para o "cliente" pelo nome. Cronograma de quem não é sócio (cliente e arquiteta) é só ver: gráfico e "Datas das etapas" em leitura (planejado x realizado, `DatasSoLeitura`); `editarServico` só sócio (`SUBTELAS_SO_SOCIO` em menus.js). `soAcompanha(perfil)` em lib/cronograma.js = cliente ou arquiteta.
- ATENÇÃO ao colar SQL pelo PowerShell: use `Get-Content -Encoding UTF8 -Raw ... | Set-Clipboard`. Sem `-Encoding UTF8` os acentos chegaram trocados no banco (28/11) e travaram contratados, tarefas, custos e cotações; a mesma migration de 28/11 (noite) consertou. Migrations novas: comandos sem acento (use U&'\00E1').
- Cadastro de obra nova (28/11): o id nasce no app e o insert vai sem `select` (a leitura por `minhas_obras()` não enxerga a obra no mesmo comando que a cria).
- 26/11: obras fictícias criadas para demonstração (AP101 ficou como obra de demonstração em 28/11).
- Contratados, tarefas, compras e fotos no banco (28/11, migration `20261128150000`): tabelas `contratados` (da empresa, sem obra; `demonstracao` marca a equipe da AP101, que só aparece nela), `custos` (por obra, só sócio), `tarefas` (só sócio), `cotacoes` + `cotacoes_propostas` + `cotacoes_comentarios` (cliente vê depois de enviada; comenta em Aguardando cliente ou Escolhido). Os ids f1..f8 antigos do diário e dos serviços viraram os uuid `00000000-0000-4000-8000-0000000000f1..f8`. Compras ganhou criar cotação, enviar ao cliente, marcar escolhido/comprado e apagar (só Em cotação); Tarefas ganhou apagar.
- Fotos de verdade (28/11): pasta privada `fotos` no Storage, caminho `obra/diário/arquivo`. O app encolhe no aparelho (lado maior 1600 px, WebP, `lib/fotos.js`) e abre por link de 1 hora. Apagar diário ou obra apaga os arquivos junto. Custos da obra no banco (tabela `custos`, só sócio, com `contratado_id` opcional) e a tela `financeiro` voltou ao menu como "Custos da obra" (soma por pessoa da equipe); alimenta o Faturamento e o gasto da Evolução. Ainda no mock: só o planejamento (fora do menu).

**24/11/2026: visual novo, Evolução da obra, importação do estudo, serviços e orçamento no banco**

- Visual: Plus Jakarta Sans, cartões arredondados, barra de baixo preta flutuante (camada no fim de `telas.css`). App instalável (PWA) desde 23/11.
- Evolução da obra (`lib/evolucao.js`, tela `evolucao`): previsto × executado × gasto; cliente vê sem gasto.
- Importar Estudo de Viabilidade, modelo Vita Belle (abas ORÇAMENTO e QUANTITATIVO): `lib/xlsx.js` (lê .xlsx sem biblioteca), `lib/importarEstudo.js`, tela `importarOrcamento.jsx`. Teste com planilha anonimizada em `tests/fixtures/` (o repositório é público: nunca subir planilha real).
- Serviços, frentes, dependências, orçamento, valores ENG., custos MO e quantitativo moram no banco (migration de 24/11). Importar = função `importar_orcamento` (tudo ou nada; reimporta só obra sem diário). Cliente vê Orçamento só com ENG. por etapa.
- Ainda no mock: contratados (responsavel_id é texto), tarefas, medições, custos lançados, cotações, planejamento.

**Login e banco pelo quadro: PRONTOS (23/11/2026)**

- Login de verdade (Supabase Auth): 2 sócios ativos; auxiliar e cliente criados, com perfil, mas **pendentes** até existirem as obras reais (as 2 de hoje são de exemplo). Cadastro público desligado.
- RLS de obras, contratante, diário, equipe, lançamentos e fotos segue o quadro (migrations de 23/11). Testes do banco: 14/14 (obras), 19/19 (diário), 12/12 (fotos), 31/31 (pessoas).
- Decidido em 23/11: diário **enviado** não se edita (o sócio aprova ou devolve) e **aprovado** trava tudo, até para o sócio. O botão Corrigir saiu; o "Reabrir com o porquê" + histórico é o próximo do diário.
- Ainda em aberto: a tela **Usuários** ainda é de exemplo (liberar, bloquear e dar obra se faz pelo banco); o menu de cada perfil ainda é lista própria em `lib/menus.js` (o certo é sair do quadro); quem é bloqueado com o app aberto só sai na próxima consulta ao banco.
- Próximo: publicar na Vercel (equipe **MPA Building**, conector ligado, nenhum projeto ainda).

**Módulo Planejamento (Last Planner): PRONTO e no GitHub, só com dados de exemplo (15/11/2026)**

- **Abas** (só sócios, em Mais → Planejamento):
  - EAP: frente → serviço → subatividade;
  - Longo prazo: barras por semana e por mês, real x previsto;
  - Médio prazo: quadro de restrições por semana;
  - Curto prazo: kanban da semana, checklist, causa do "não realizado" e PPC.
- **A EAP é o Cronograma.** Os serviços e as frentes são os mesmos; o único nível novo é a subatividade. Não criar uma lista de atividades paralela.
- **Andamento da semana mora em `compromissos`** (serviço + segunda-feira), não no serviço. "Concluído" no kanban não conclui o serviço no Cronograma.
- **Regras em `src/lib/planejamento.js`**, com testes em `tests/planejamento.mjs`.
- **Subatividades, restrições e compromissos ainda vivem só no `dadosMock.js`**: ao apertar F5, o que ela mudou volta ao início. Levar ao banco é um passo à parte, como foi com o Diário.
- **Dias úteis (decidido por ela em 15/11/2026):** segunda a sexta; sábado só quando combinado antes, e entra pelo diário, sem mudar o cálculo. Feriados nacionais também param a obra (9 fixos + Sexta-feira Santa, em `lib/cronograma.js`); Carnaval e Corpus Christi contam como dia útil; estadual e municipal ainda não entram.
- **O Supabase do plano grátis pausa sozinho.** Em 15/11 ele estava pausado e foi religado com o ok dela. Se o app mostrar "Não deu para carregar as obras", confira o status do projeto antes de qualquer outra coisa.

**Back-end do Diário: PRONTO e no GitHub (6b6cc96, 10/11/2026)**

- Obras e Diário leem e gravam no Supabase (`src/lib/dados.js`, `USAR_MOCK = false`). O resto continua no `dadosMock.js`.
- A Manuela conferiu: enviar, aprovar e cada obra vê o seu. O agente conferiu cada teste no banco.
- A revisão de código rodou em duas partes, e os achados sérios foram corrigidos.
- Para o passo 10 ou depois:
  - o cliente ainda recebe do banco linhas não aprovadas de lançamentos e fotos, filtradas no JS: com a RLS por obra, filtrar na consulta;
  - o `HOJE` do app é fixo em 03/11/2026 (protótipo): decidir com ela quando passa a ser a data real;
  - a tela não faz atualização otimista: espera o banco e recarrega.
- Servidor que enxerga o banco: porta 5174 (`gestao-de-obra-prints`). O da 5173 precisa ser religado para ler o `.env.local`.
- Depois do Diário veio o Planejamento: ver o bloco acima.

**Rodada 1 pronta, esperando a Manuela testar**

- Feito:
  - Item em vb por botões, com "Lançado hoje" e Tirar.
  - Equipe mínima de 1 para enviar.
  - Valor ao cliente e prestador obrigatórios.
  - Só o primeiro serviço da obra sem anterior.
  - Trocar de frente não renumera.
  - Obra Concluída fora do seletor.
  - Trava de medição do diário removida; ficou [PENDENTE] no PRD para a Fase 2.
- Arrumação:
  - Regras e status do diário em `src/lib/diario.js`.
  - Telas leem `HOJE` de `dados.js`.
  - Teste da função do prestador escondida do cliente.
- Verificado:
  - `npm run check` em zero.
  - Telas olhadas no navegador.
  - Revisão de código em duas partes (padrão e pedido), com os achados corrigidos.
- Página de testes: "Testes do Gestão de Obra", https://claude.ai/artifact/RCuRE6JgabL8nCNSDpsMTg. As marcas ficam no banco da página (`rodada/atual` e a coleção `itens`); leia com a ferramenta de dados da página, sem pedir que ela copie nada.
- Fonte da página: `docs/testes/testes.html`.
- **Ficou de fora, de propósito:**
  - `src/pages/Shell.jsx:81` (`perfil === 'socio'` decide quem cadastra a primeira obra), o caso mais leve de `if` em tela.
  - Os cheiros de avaliação da revisão de 04/11: repetições de "Confira os campos.", `gravarValor`, `arred`, `'__novo__'` e o apoio de teste que só reexporta.
- **Dado de exemplo:** os serviços da obra CJF não têm valor ao cliente, então editá-los pede o valor antes de salvar. É o comportamento decidido.

**Decisões de 10/11** (registradas no PLANO e no PRD)

- Orçamento: botão **Publicar para o cliente**; importar já publica.
- Prestador no diário: o cliente vê o nome e a atividade, nunca a função.
- Lançar acima do que falta: não pode.
- Excluir serviço com dependente: não pode.
- Logo e nome "MPA Building": ficam.
- Obra sem cronograma: não existe. Obra nova nasce **Em preparação**, visível só para os sócios.
- O campo Ocorrências é a observação livre do dia.

**Próximo passo**

1. Ler as marcas da página de testes quando a Manuela avisar, e seguir o ciclo do "Checklist de testes vivo".
2. **Rodada 2:** situação Em preparação e botão Publicar para o cliente.
3. **Rodadas seguintes, um módulo por vez, na ordem que ela escolher:**
   - Diário: excluir, "O que foi feito" e ajuste de pessoas.
   - Editar serviço: Nº do item, Como medir e Meta manual.
   - Cronograma: Aditivo, nova frente, reordenar e excluir frente.
   - Financeiro: recebido, a receber, saldo, gráfico e editar custo.

## O que entra neste arquivo

Só o que o código não conta sozinho: armadilha, porquê de decisão, proibição, comando não óbvio. Nada de árvore de pastas, histórico ou boa prática genérica.

- **Medição conclui serviço (10/12/2026):** ao fechar uma medição, cada serviço dela que somar 100% medido ganha `concluido_em` = data da medição (se ainda não tinha data marcada à mão) e `concluido_por_medicao` = id dela. Excluir a medição desfaz só essas conclusões. Tudo no banco (`privado.medicao_conclui_servicos`, migration `20261210210000`). Excluir medição: só a última da obra, mesmo fechada ou paga (`medicao_e_a_ultima`, migration `20261210190000`).

## Integração com o Gestão MPA (financeiro, projeto zbetyxrjxblhullxorye) (10/12/2026)

- **O que faz:** medição do app de Obras que fecha vira conta a receber no Gestão MPA ("Medição N – Obra", com valor, vencimento, cliente da obra, centro de custo da obra e categoria "Medição de obra", criados sozinhos se faltarem). Paga num app = recebida no outro, nos dois sentidos; desfazer também. Voltar a rascunho tira a conta a receber (se ainda não recebida). Obra de demonstração não vai.
- **Como:** gatilhos no banco com pg_net. App de Obras: `medicoes_avisar_mpa` chama `receber_medicao()` no Gestão MPA. Gestão MPA: `lancamentos_avisar_obras` chama `medicao_paga_no_crm()` no app de Obras. As duas funções são liberadas para `anon` (a chave publicável) e barram pelo segredo `integracao_obras_segredo`, guardado no Vault dos **dois** bancos com o mesmo valor (criado à mão, fora do Git). Trocar o segredo = trocar nos dois.
- **Sem vai e volta:** cada lado só grava se algo mudou de fato (`is distinct from`).
- **Ligação:** `centros_custo.obra_gestao_id` e `lancamentos.medicao_id` (no Gestão MPA) guardam os ids do app de Obras. O centro é ligado sozinho na primeira medição (pelo nome, ou criado).
- **Pagamento de prestador (16/12/2026):** custo de "Custos da obra" lançado com um contratado ("De quem") vira conta a pagar no Gestão MPA ("descrição – obra", vencimento = data do custo, contato = o contratado, centro da obra; categoria "Empreiteiros / Subcontratados", ou "Diárias de Ajudantes / Diaristas" se o contratado é Funcionário; a categoria só entra na primeira vez). Mudou, excluiu ou tirou o contratado = muda ou sai de lá. Pago num app = pago no outro. Custo sem contratado (material etc.), obra e equipe de demonstração não vão. App de Obras: `custos_avisar_mpa` / `custos_avisar_mpa_apagar` chamam `receber_pagamento_prestador()`; `custos.data_pagamento` é preenchida sozinha (`custos_data_pagamento`). Gestão MPA: `lancamentos_avisar_obras_custo` chama `custo_pago_no_crm()`; a ligação é `lancamentos.custo_obra_id`. Mesmo segredo das medições.
- **Aditivos (16/12/2026):** tabela `aditivos` (Pendente, Aprovado, Recusado). Só sócio lança, edita, recusa e apaga (apagar só pendente ou recusado). Aprovar é `aprovar_aditivo()`: cria o item na etapa "Aditivos" (vb, medido por %, `servicos.aditivo = true`) com o valor ao cliente, então soma no contrato e aparece na medição e no cronograma. `desfazer_aprovacao_aditivo()` volta para pendente só se o item não entrou em medição nem no diário. Cliente vê só os aprovados da obra dele (tela Financeiro); Equipe e arquiteta não veem. Tela Obras: contrato atual, aditivos e avanço por obra. Teste do banco: `tests/permissoes-banco-aditivos.sql`.
- **Financeiro e Comercial da empresa (17/12/2026):** vieram do Gestão MPA antigo (crm-mpa). Tabelas com o mesmo formato de lá: `contas_bancarias`, `categorias`, `centros_custo` (`obra_id` = obra deste app), `contatos`, `recorrencias`, `lancamentos` (`medicao_id`, `custo_obra_id`), `empresa`; comercial em `com_parceiros`, `com_clientes`, `com_historico`, `com_retornos`; tarefas dos sócios em `agenda`. Só sócio (RLS `sou_socio()`). As telas do Financeiro moram em `src/fin/` (copiadas do app antigo: classes com prefixo `f-`, estilo em `src/fin/fin.css` preso em `.f-raiz`; com `USAR_MOCK` falam com `src/fin/lib/bancoDeTeste.js`). Cópia do app antigo: no SQL Editor, `select privado.pedir_dados_gestao_mpa();` e, uns segundos depois, `select privado.importar_dados_gestao_mpa();` (troca tudo pelo que está lá; no app antigo, `exportar_para_obras(segredo)`). Até a virada, o app antigo é o que vale. Teste do banco: `tests/financeiro-banco.sql`.
- **Virada (17/12/2026):** o app antigo (Gestão MPA / crm-mpa) saiu de uso: este é o único app. As pontes por pg_net com ele foram apagadas (migration `20261217140000_virada_financeiro`), e também a cópia (`pedir/importar_dados_gestao_mpa`). Agora, dentro deste banco: medição Fechada/Paga vira conta a receber (`privado.medicao_para_financeiro`), custo com contratado vira conta a pagar (`privado.custo_para_financeiro`) e pagar/mudar a conta no Financeiro marca a medição/o custo (`privado.financeiro_para_obra`), com as mesmas regras de antes. As notas acima sobre a integração com o app antigo são história.
- **Pix da medição (17/12/2026):** gratuito, sem banco no meio. `src/lib/pix.js` monta o "Pix copia e cola" (BR Code estático do Banco Central, CRC16 conferido com o exemplo oficial em `tests/pix.mjs`) e o pacote `qrcode` desenha o QR. A chave fica em `public.pix_empresa` (uma linha; todo logado lê, só sócio muda), cadastrada em Financeiro › Cadastros › Pix. Aparece na medição Fechada (cliente e sócio). O app não sabe sozinho que o dinheiro caiu: o sócio marca como paga.
- **Avisos no celular (17/12/2026):** iguais aos do app antigo. Regras em `src/fin/lib/avisos.js` (testes `tests/fin-avisos.mjs`); a função `supabase/functions/avisos` usa **cópias** de `avisos.js`, `financeiro.js` e `datas.js` (o `tests/fin-avisos-copia.mjs` falha se ficarem diferentes; mudou um, copie e publique a função de novo com os quatro arquivos). O pg_cron (job `obras-avisos`) chama a função a cada 5 minutos com o cabeçalho `x-segredo` (segredo `obras_avisos_segredo` do Vault, sorteado pela própria migration). Celulares em `public.inscricoes_push` (só sócio inscreve; cada conta vê os seus); chaves VAPID e avisos enviados em `privado`. Quem é cada sócio: `profiles` com perfil `socio`, "henrique" pelo nome, o outro é "manu". No app: faixa "Ativar notificações" no Painel do sócio; `public/sw.js` mostra o aviso; sair da conta desliga o aparelho. No iPhone só chega com o app na Tela de Início. Corpo `{"teste":"manu"}` manda um aviso de teste; `{"ensaio":true,"minutos":1080}` mostra o que sairia às 18h sem mandar.
- **Menu da empresa (17/12/2026):** Financeiro é uma tela só com abas (Visão geral, A pagar, A receber, Cadastros); Comercial tem abas Clientes e Retornos. Faturamento, Fotos e "Medições a receber" saíram do menu. O seletor de obra só aparece em tela de obra (`mostraSeletorDeObra` em `src/lib/menus.js`).
- **Metas e caixa (17/12/2026):** a planilha "Metas e fluxo financeiro" da Manuela. Tabelas `metas`, `metas_dividas`, `metas_parametros` (uma linha, id 1: os números do Equilíbrio e o saldo inicial do fluxo) e `metas_meses` (ajuste manual de obras ativas). Só sócio. As contas ficam em `src/fin/lib/metas.js` (testadas contra os números da planilha em `tests/fin-metas.mjs`): custo fixo = contas a pagar do mês cuja conta fixa é "Despesa fixa" (`recorrencias.custo_fixo`; recorrente e parcelada não entram), fora de centro de obra; real do mês = contas pagas; "já pago" da dívida = pago antes + contas pagas ao contato do credor; meta ligada a dívida muda de situação sozinha. Os dados reais nunca vão para o repositório.
- **Se algo não chegar:** as respostas das chamadas ficam em `net._http_response` do banco que enviou (guardadas por pouco tempo).
