# Quem pode o quê: Gestão de Obra

Última atualização: 17/12/2026 · Decidido por: Manuela

**17/12/2026 · Pix da medição:** a medição a receber mostra o QR Code e o "Pix copia e cola" com o valor, montados no próprio app (Pix estático do Banco Central, sem taxa). Todo mundo logado lê a chave (o cliente precisa dela para pagar); só os sócios cadastram e mudam. O sócio continua confirmando o pagamento. Decidido pela Manuela.

**17/12/2026 · Avisos no celular:** só os sócios ligam e recebem os avisos (resumo às 7h, tarefas, retornos, contas que vencem e o que atrasou), iguais aos do Gestão MPA antigo. Cada pessoa só vê os próprios aparelhos. Decidido pela Manuela.

**17/12/2026 · Metas e caixa:** a planilha "Metas e fluxo financeiro" vira a tela Metas e caixa, ligada ao Financeiro (custos fixos = contas fixas fora das obras; real = contas pagas; dívida paga pelo Financeiro). Só os sócios veem e mexem. Decidido pela Manuela.

**17/12/2026 · Financeiro e Comercial da empresa:** tudo o que estava no Gestão MPA antigo (contas a pagar e a receber, contas fixas, fluxo, cadastros, clientes do funil, retornos e tarefas dos sócios) passa a morar neste app. Só os sócios veem e mexem; Equipe, cliente e arquiteta não veem nada disso. Decidido pela Manuela.

**16/12/2026 · Aditivos:** só o sócio lança, aprova, recusa e apaga aditivo. Aprovado vira item cobrável do orçamento (etapa "Aditivos"), aparece na medição e no cronograma; o cliente vê só os aprovados da obra dele. Equipe e arquiteta não veem. Decidido pela Manuela.

**16/12/2026 · Equipe por módulo:** o perfil `auxiliar` aparece como "Equipe". O sócio marca, para cada pessoa, os módulos que ela usa (Diário, Cronograma, Medições, Custos da obra, Compras); nas células "com o módulo" só quem tem aquele módulo pode. Excluir medição continua só sócio. Pedido da Manuela ao juntar o Gestão MPA neste app (o "Auxiliar nunca vê valor" passa a valer só para quem não tem módulo de dinheiro).

Conferido linha por linha na página `docs/permissoes/quem-pode-o-que.html`. A cópia que o código lê é `docs/permissoes/quadro.json`. **Em permissões, este arquivo manda sobre o PLANO e os PRDs.**

## 1. Os perfis

| Perfil (valor gravado) | Quem é | Quantas pessoas hoje | Usa mais no | Vê quais obras |
|---|---|---|---|---|
| socio | a sócia engenheira e o sócio: tocam as obras e cuidam das contas | 2 | computador e celular | **todas**, porque comparam obras (Faturamento, Gestão, conflito de prestador) e só eles preparam obra nova |
| auxiliar (na tela: **Equipe**) | encarregado, auxiliar, quem cuida de compras ou de custos. Cada pessoa recebe os módulos que o sócio marcar (16/12/2026) | 0 hoje | celular | as obras liberadas para ele, menos as Em preparação |
| cliente | dono da reforma: acompanha a obra dele | 1 por obra | celular | só a dele, e só depois que ela sai da preparação |

Os perfis do curso (admin_master, gerente, usuario) foram trocados de propósito: `socio` faz o papel de admin_master (são dois, e os dois cuidam das contas), `auxiliar` é o usuario e `cliente` é o perfil a mais que o plano pede. Não existe gerente: hoje ninguém fica entre o sócio e o auxiliar. Decidido em 15/11/2026.

Situações, que valem para qualquer perfil: **pendente** (conta nova, não vê nada até um sócio liberar), **ativo** e **bloqueado** (perdeu o acesso; o que lançou continua no app, com o nome dele). Substituem o "pendente como perfil" e o campo ativo/inativo do PRD-BACKEND.

Regras que valem para todo o app:
- Ninguém escolhe o próprio perfil. **Só os sócios criam login, de todos** (decidido em 15/11/2026): o cadastro público fica fechado, inclusive o "Primeiro acesso?" do Portal do cliente.
- Saiu da equipe é bloqueado, não excluído: perde o acesso na hora, e o que fez continua com o nome dele.
- Ninguém muda o próprio perfil, a própria situação nem as próprias obras, e o app nunca fica sem um sócio ativo.

## 2. As duas perguntas de cada célula

1. **O perfil:** o que a pessoa pode fazer.
2. **As obras:** em quais. Auxiliar e cliente só nas obras liberadas para eles (tabela `membros`). Sócio em todas, pelo motivo da seção 1.

**Terceira dimensão, as telas:** cada pessoa começa com todas as telas do seu perfil. O sócio pode esconder telas de alguém (`telas_bloqueadas`), nunca liberar uma que o perfil não tem. Esconder tela não protege dado: a proteção é a regra do banco.

## 3. Os valores de uma célula

| Na célula | Quer dizer | O que exige do banco |
|---|---|---|
| pode | pode, em toda linha das obras dele | nada além da obra |
| só os dele | só no que ele mesmo criou | a tabela guarda quem criou (`created_by`), e ninguém troca o dono depois |
| só da equipe dele | não usado neste app | — |
| só ver | lê, não mexe | nada |
| com o módulo | só a Equipe que tem o módulo marcado pelo sócio (Medições, Custos da obra, Compras), nas obras liberadas para ela | `tenho_modulo()` na regra do banco |
| · | não pode, e não vê o botão | nada |
| ninguém | nem o sócio: o banco escreve sozinho | um gatilho ou uma função do banco |

## 4. O quadro

| Assunto | Ação | socio | auxiliar | cliente |
|---|---|---|---|---|
| Obra | Ver · Só as obras liberadas; obra Em preparação, só sócio | pode | pode | pode |
| Obra | Criar · Nasce Em preparação | pode | · | · |
| Obra | Editar os dados da obra | pode | · | · |
| Obra | Apagar · Só obra sem nada lançado | pode | · | · |
| Obra | Mudar a situação · Em andamento só com cronograma | pode | · | · |
| Obra | Obra Concluída · Fica só para leitura | pode | só ver | só ver |
| Dados do contratante (CPF, telefone, e-mail) | Ver · Cliente vê só os dados dele próprio | pode | · | só os dele |
| Dados do contratante | Criar e editar | pode | · | · |
| Dados do contratante | Apagar | pode | · | · |
| Documentos da obra | Ver | pode | · | · |
| Documentos da obra | Criar, editar e apagar | pode | · | · |
| Aditivos da obra | Ver · Cliente vê só os aprovados da obra dele | pode | · | só ver |
| Aditivos da obra | Lançar, editar, aprovar e recusar · Aprovado vira item do orçamento (medição e cronograma); volta para pendente só sem medição | pode | · | · |
| Aditivos da obra | Apagar · Só pendente ou recusado | pode | · | · |
| Financeiro da empresa (contas a pagar e a receber, contas fixas, fluxo, cadastros) | Ver · Vindo do Gestão MPA antigo (17/12/2026) | pode | · | · |
| Financeiro da empresa (contas a pagar e a receber, contas fixas, fluxo, cadastros) | Lançar, editar, pagar e apagar | pode | · | · |
| Comercial (clientes do funil, retornos, parceiros) e agenda dos sócios | Ver, lançar, editar e apagar | pode | · | · |
| Metas e caixa da empresa (metas, dívidas, equilíbrio, fluxo de caixa do ano) | Ver, lançar, editar e apagar · Da planilha de metas da Manuela (17/12/2026) | pode | · | · |
| Avisos no celular (tarefas, retornos e contas) | Ligar neste aparelho · Iguais aos do Gestão MPA antigo (17/12/2026) | pode | · | · |
| Pix da medição (chave Pix da MPA, QR Code e copia e cola) | Ver · A chave é feita para ser divulgada: o cliente precisa dela para pagar a medição dele | pode | pode | pode |
| Pix da medição (chave Pix da MPA, QR Code e copia e cola) | Cadastrar e mudar a chave · Em Financeiro › Cadastros › Pix | pode | · | · |
| Usuários | Ver a lista | pode | · | · |
| Usuários | Criar login (CPF e senha provisória), liberar, mudar perfil, obras e telas, bloquear, trocar a senha · Ninguém mexe em si mesmo | pode | · | · |
| Usuários | Apagar · Só quem nunca lançou nada; quem já lançou, bloqueia. Ninguém apaga a si mesmo | pode | · | · |
| Usuários | Meu perfil: ver e mudar o nome · O sócio muda o de qualquer pessoa | pode | só os dele | só os dele |
| Contratados | Ver nome e função · O cliente não abre a tela: vê só nome e atividade de quem trabalhou na obra dele, no diário aprovado | pode | só ver | · |
| Contratados | Criar e editar | pode | · | · |
| Contratados | Apagar · Só sem lançamento; com lançamento, desativa | pode | · | · |
| Cronograma (frentes, serviços e dependências) | Ver serviços, quantidades e avanço · Sem nenhum valor | pode | pode | pode |
| Cronograma | Criar e editar | pode | · | · |
| Cronograma | Apagar · Só sem lançamento e sem dependente | pode | · | · |
| Cronograma | Importar a planilha | pode | · | · |
| Cronograma | Marcar concluído antes do previsto | pode | · | · |
| Planejamento (EAP e subatividades) | Ver | pode | · | · |
| Planejamento | Criar e editar | pode | · | · |
| Planejamento | Apagar · Arquiva | pode | · | · |
| Restrições (Planejamento · médio prazo) | Ver · O quadro das próximas semanas | pode | · | · |
| Restrições | Criar e editar · Editar só enquanto não resolvida | pode | · | · |
| Restrições | Marcar resolvida ou reabrir | pode | · | · |
| Restrições | Mudar de semana | pode | · | · |
| Restrições | Apagar · Apaga de vez; nada depende da restrição | pode | · | · |
| Semana (Planejamento · curto prazo, kanban e PPC) | Ver o kanban e o PPC | pode | · | · |
| Semana | Mover atividade e marcar subatividade feita | pode | · | · |
| Semana | Marcar "não realizado" · Pede a causa | pode | · | · |
| Semana | Mexer numa semana que já terminou · Muda o PPC dela e fica no histórico | pode | · | · |
| Diário | Ver · Cliente só os aprovados pelo sócio, da obra dele | pode | pode | pode |
| Diário | Criar · Só em obra Em andamento | pode | pode | · |
| Diário | Editar · Só Rascunho ou Devolvido | pode | pode | · |
| Diário | Apagar · Só antes de aprovado; as fotos saem junto | pode | · | · |
| Diário | Enviar para aprovação | pode | pode | · |
| Diário | Aprovar ou devolver · Devolver pede o motivo | pode | · | · |
| Diário | Reabrir diário aprovado · Pede o porquê e fica no histórico | pode | · | · |
| Fotos do diário | Ver · Cliente só de diário aprovado | pode | pode | pode |
| Fotos do diário | Enviar · Só antes de aprovado | pode | pode | · |
| Fotos do diário | Apagar · Auxiliar só antes de enviar | pode | só os dele | · |
| Painel do dia | Ver · Junta o cronograma e os diários da obra | pode | · | · |
| Orçamento (valor ao cliente por etapa e item) | Ver os valores · O cliente vê só o valor ENG. por etapa e o total, nunca o MO | pode | · | só ver |
| Orçamento | Editar valor e importar | pode | · | · |
| Orçamento | Publicar para o cliente · Hoje sem efeito: o cliente não vê o orçamento | pode | · | · |
| Custo de mão de obra e margem | Ver | pode | · | · |
| Custo de mão de obra e margem | Criar, editar e apagar | pode | · | · |
| Medições | Ver a tela · O cliente recebe o PDF, não abre a tela | pode | com o módulo | · |
| Medições | Gerar e editar · Só Rascunho | pode | com o módulo | · |
| Medições | Apagar · Só Rascunho | pode | · | · |
| Medições | Fechar · Trava o que foi medido | pode | com o módulo | · |
| Medições | Marcar como paga | pode | com o módulo | · |
| Medições | Exportar em PDF | pode | com o módulo | · |
| Medições | Disponibilizar o PDF ao cliente | pode | com o módulo | · |
| Medições | Ver o PDF disponibilizado | pode | · | só ver |
| Pagamentos (evolução financeira da obra) | Ver quanto já pagou, quanto falta e o próximo pagamento com data | pode | · | só ver |
| Pagamentos | Agendar a data de um pagamento | pode | · | · |
| Pagamentos | Ver as contas a receber de todas as obras · A obra de demonstração não entra | pode | · | · |
| Evolução da obra (físico-financeiro) | Ver o previsto × executado mês a mês, em valor e em % · Cliente: só diários aprovados | pode | · | só ver |
| Evolução da obra | Ver o gasto lançado contra o estudo de viabilidade, com estouro ou economia projetados | pode | · | · |
| Compras (cotações) | Ver · Cliente só depois de enviada a ele, com os preços dos fornecedores | pode | com o módulo | só ver |
| Compras | Criar, editar e apagar · Apagar só Em cotação | pode | com o módulo | · |
| Compras | Enviar ao cliente e marcar comprado | pode | com o módulo | · |
| Compras | Comentar a escolha · Cliente só em Aguardando cliente ou Escolhido | pode | · | pode |
| Compras | Editar ou apagar comentário · Fica no histórico | pode | ninguém | ninguém |
| Custos e Financeiro da obra | Ver | pode | com o módulo | · |
| Custos e Financeiro da obra | Criar, editar e apagar custos | pode | com o módulo | · |
| Faturamento, Gestão de Obras e quadro de Serviços | Ver (juntam várias obras) | pode | · | · |
| Tarefas | Ver | pode | · | · |
| Tarefas | Criar, editar, concluir e apagar | pode | · | · |
| Histórico de mudanças (novo) | Ver | pode | · | · |
| Histórico de mudanças | Criar, editar e apagar · O banco escreve sozinho | ninguém | ninguém | ninguém |

## 5. O menu de cada perfil

- **socio:** Início (Painel do dia) · Diário · Cronograma · Tarefas · Evolução da obra · Planejamento · Gestão de Obras · Serviços · Contratados · Compras · Medições · Orçamento · Financeiro · Faturamento · Fotos · Obras · Usuários · Meu perfil.
- **auxiliar:** Hoje · Meus diários · Meu perfil.
- **cliente:** Avanço · Pagamentos · Diário · Fotos · Evolução da obra · Orçamento (só ENG. por etapa) · Compras · Meu perfil. **Sai o Orçamento** (decidido em 15/11/2026). O PDF da medição ele abre por Pagamentos.

## 6. As perguntas que pegam (respondidas em 15/11/2026 e 23/11/2026)

Planejamento (respostas da Manuela em 23/11/2026)
- [x] **O auxiliar não participa da semana:** só o sócio mexe no kanban, nas restrições e no PPC.
- [x] **O cliente não vê o PPC nem as restrições:** só o sócio vê. O avanço ele continua vendo na tela Avanço.
- [x] **Semana que já terminou não trava:** o sócio ainda mexe, e a mudança fica no histórico com nome e hora, porque muda o PPC daquela semana.
- [x] **Restrição se apaga de vez, pelo sócio:** nada depende dela. (Antes da revisão, a proposta era "não se apaga: marca resolvida".)

Dinheiro e dado de terceiro (respostas da Manuela)
- [x] **Quem vê valor:** os sócios veem tudo. O auxiliar só vê a quantidade da etapa, para lançar o avanço no diário, e nunca vê preço. O cliente só vê a evolução financeira da obra: quanto já pagou, quanto falta pagar e o próximo pagamento com data. Ele não vê orçamento, medição, custo nem margem.
- [x] **O cliente sem a tela Orçamento:** confirmado. Muda a decisão de 03/11; o avanço físico (%) ele continua vendo na tela Avanço.
- [x] **Preços em Compras:** o cliente vê os preços de cada fornecedor para escolher, porque é ele quem escolhe e paga o material.
- [x] **Medição:** só o sócio exporta em PDF e disponibiliza o PDF para o cliente.
- [x] **Dado pessoal:** o cliente vê só os dados de contratante dele próprio. O auxiliar nunca vê CPF, telefone nem e-mail.
- [x] **Rascunho:** o diário só aparece para o cliente quando um sócio aprova. O auxiliar lança e envia para a aprovação dos sócios.

Apagar
- [x] Apaga de vez só o que não tem nada ligado; o banco recusa e a tela diz o que está ligado. Nada é apagado em cascata.
- [x] Obra, contratado e serviço com lançamento não se apagam; contratado se desativa.
- [x] As fotos saem junto com o diário, e só é possível apagar o diário antes de aprovado.

Assinar e travar
- [x] Quem "assina" é a aprovação do diário: o aprovado trava a equipe, os lançamentos e as fotos dele. Lançamento que entrou em medição fechada nunca se altera.
- [x] Só o sócio reabre, escrevendo o porquê; fica no histórico com nome e hora.
- [x] Serviço fora do planejado entra pelo Cronograma (Aditivo), sem mexer em diário já aprovado.

Quem dá poder a quem
- [x] Só os sócios criam login (de todos), mudam perfil e bloqueiam.
- [x] "Só os dele": fotos e comentários guardam quem criou. O diário é da obra, não de uma pessoa.

Obra
- [x] Os sócios veem todas as obras: comparam obras e preparam obra nova.
- [x] A obra Concluída: quem já via continua vendo, só para ler.
- [x] O sócio abre obra nova sozinho, pelo app.

Histórico
- [x] Criar o histórico, começando pelo diário (reabrir e editar depois de aprovado). Ninguém apaga o histórico. **Risco aceito pela Manuela em 15/11/2026:** o sócio pode editar ou apagar o comentário de escolha do cliente em Compras; por isso essa mudança precisa ficar no histórico.

Telas
- [x] Botão que a pessoa não pode usar não aparece. Botão que aparece e dá erro é defeito.
- [x] O menu bate com o "Ver" (seção 5).

## 7. Como o quadro vira app

1. `docs/permissoes/quadro.json`: uma entrada por ação (`assunto.acao`), com o valor de cada perfil.
2. Um lugar só no código: `src/lib/permissoes.js`. Toda tela pergunta `pode('diario.reabrir', usuario, dono)`; nenhuma tela decide sozinha por perfil.
3. Um teste confere o código contra o JSON, dentro do `npm run check`.
4. A barreira é o banco (RLS): uma regra por ação, com a lista dos perfis que podem, e nenhuma `using (true)`.
5. Um teste de permissões no banco: cada perfil tenta cada ação na obra dele e numa obra de outra pessoa.
6. Antes de abrir para gente de verdade, o teste do estranho: alguém usa o app como cada perfil e tenta o que não devia.

## 8. Mudar depois

Mudar uma permissão é mudar, de uma vez: este quadro, o JSON, o `src/lib/permissoes.js`, a regra do banco e o teste de permissões. E uma linha aqui embaixo com a data, quem decidiu e por quê.

- 15/11/2026 · Manuela · Quadro criado. Mudanças em relação ao plano de 03/11: o cliente deixa de ver Orçamento e Medições (vê só Pagamentos e o PDF da medição); o cadastro público fecha (só os sócios criam login); as situações viram pendente, ativo e bloqueado; o sócio pode editar ou apagar comentário em Compras.

- 15/11/2026 · Manuela · As 6 linhas pendentes foram confirmadas: o auxiliar e o cliente veem as obras liberadas (Em preparação, só sócio); só os sócios criam obra; o cliente não abre Contratados nem cadastra contratados (vê nome e atividade no diário aprovado); o cliente vê os diários aprovados da obra dele e os pagamentos dela, só para ler. Onde ela tinha marcado "só os dele" para o cliente, queria dizer "da obra dele", e isso já é a regra da obra.

- 23/11/2026 · Manuela · O banco passou a seguir o quadro (RLS de obras, contratante, diário, equipe, lançamentos e fotos; nada para quem não fez login). Confirmado: diário enviado não se edita (o sócio aprova ou devolve) e o aprovado trava até para o sócio, que reabre; o botão "Corrigir" do aprovado saiu. Fotos passam a guardar quem enviou (as 7 antigas ficam sem dono, e o auxiliar não as apaga).

- 23/11/2026 · Manuela · Revisão depois do módulo Planejamento: entram as Restrições (5 ações), a Semana com kanban e PPC (4 ações) e o Painel do dia (1 ação), todas só do sócio. O sócio pode apagar restrição de vez e mexer em semana que já terminou, com registro no histórico. Nenhuma das 63 linhas de 15/11 mudou.

- 24/11/2026 · Manuela · Entra a Evolução da obra (cronograma físico-financeiro): o sócio vê previsto × executado × gasto, com estouro ou economia projetados; o cliente vê só o previsto × executado da obra dele, em valor e em %, pelos diários aprovados, sem custo. A Curva ABC ficou de fora, por decisão dela.

- 24/11/2026 · Manuela · O cliente volta a ver o Orçamento, mas só o valor ENG. de cada etapa e o total; o custo MO continua só dos sócios (no banco, servicos_custos só sócio). Serviços, orçamento e quantitativo passam a morar no banco; o orçamento nasce da importação do Estudo de Viabilidade (modelo Vita Belle).

- 28/11/2026 · Manuela · O sócio cria o acesso pelo próprio app (tela Usuários): nome, CPF e senha provisória; a pessoa entra com o CPF. O sócio também troca a senha de quem esqueceu e pode excluir o acesso de quem nunca lançou nada (antes: só bloquear); quem já lançou continua sendo bloqueado. Continua sem cadastro aberto: só sócio cria login. Obra se exclui só sem diário; diário, só antes de aprovado (como já estava no quadro).

- 28/11/2026 · Manuela · Medições no banco, pelo modelo da planilha de medição dela: o sócio lança o % de cada item do orçamento (100%, 10%...) e fica o saldo; a medição fechada vira conta a pagar do cliente (com vencimento) e conta a receber dos sócios, de todas as obras. Entra a obra de demonstração, que não entra em nenhuma soma dos sócios.
- 28/11/2026 · Manuela · Volta ao menu dos sócios a tela de custos, agora chamada "Custos da obra": cada gasto pode dizer de qual contratado é, e a soma por pessoa aparece na obra. Continua só sócio; o cliente nunca vê custo.
- 28/11/2026 · Manuela · Compras vira o quadro de concorrência: lista de itens, cada loja com o PDF da proposta e os valores por item, e o PDF do quadro. O cliente escolhe uma loja para a cotação toda ("Escolho esta loja", até ser comprada) e pode abrir o PDF de cada proposta depois que a cotação é enviada a ele.
- 30/11/2026 · Manuela · Perfil novo **Arquiteta** (arquiteta do projeto): vê só as obras liberadas a ela, com Início, Cronograma (só ver), Diário (só aprovados) e Fotos. Não vê nenhum valor (medições, orçamento, compras, custos, contas) nem edita nada. Entra pelo portal do cliente. No mesmo dia o **Cliente** ganhou a tela Cronograma (já liberada no quadro como "ver"): gráfico e datas planejadas x realizadas de cada etapa, sem editar. Nas ações deste quadro ela não tem nenhuma permissão além de ver essas telas.
- 28/11/2026 · Manuela · Contratados, tarefas, compras, custos e fotos passam a ficar gravados no banco, com as mesmas regras do quadro (nenhuma permissão mudou). As fotos ficam numa pasta privada: só abre quem pode ver aquele diário.

## Em aberto

Nenhuma linha do quadro está pendente.

**Para alinhar depois:** o PLANO-DO-PROJETO.md, o PRD-FRONTEND.md e o PRD-BACKEND.md ainda dizem que o cliente vê o Orçamento e as Medições e que ele se cadastra sozinho. Em permissões, vale este arquivo.

**[DESCOBRIR NO USO]:** se o sócio também precisa de uma tela para o cliente baixar o PDF fora de Pagamentos.
