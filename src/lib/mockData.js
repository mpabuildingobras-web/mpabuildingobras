// Dados de mentira até a Etapa 7. As mesmas duas obras viram o seed do banco.
// Elas são diferentes de propósito: com uma obra só, filtro esquecido não dá sintoma.
// A CJF não tem orçamento, medição nem cotação: é o "dado que a outra não tem".
// "Hoje" nos exemplos: terça, 03/11/2026.

export const HOJE = '2026-11-03'

// Ids fixos das duas obras de exemplo: são os mesmos do supabase-seed.sql, para o mock e o banco
// apontarem para a mesma obra enquanto os outros módulos não vão para o banco.
export const OBRA_AP302 = 'a3020000-0000-4000-8000-000000000001'
export const OBRA_CJF = 'cf000000-0000-4000-8000-000000000002'

export const obras = [
  {
    id: OBRA_AP302, codigo: 'AP302', nome: 'Reforma Apto 302 — Ed. Aurora',
    endereco: 'Rua Aurora, 1200, apto 302', cliente_nome: 'Cláudia Cliente',
    data_inicio: '2026-09-29', data_entrega: '2026-11-27', situacao: 'Em andamento',
    foto: null, cliente_telefone: '(11) 90000-0001', cliente_email: 'claudia@exemplo.com', cliente_documento: '000.000.000-01',
    descricao: 'Reforma completa de apartamento de 85 m²: banheiros, piso da área social, forro de gesso e pintura geral.',
    informacoes: 'Obra permitida de segunda a sexta, das 8h às 17h. Elevador de serviço reservado com a portaria. Síndico: Sr. Exemplo.',
    documentos: [{ id: 'doc1', nome: 'Planta de reforma.pdf' }, { id: 'doc2', nome: 'ART de execução.pdf' }],
  },
  {
    id: OBRA_CJF, codigo: 'CJF', nome: 'Reforma Casa Jardim das Flores',
    endereco: 'Rua das Hortênsias, 210 — Jardim das Flores', cliente_nome: 'Roberto Exemplo',
    data_inicio: '2026-10-19', data_entrega: '2027-02-26', situacao: 'Em andamento',
    foto: null, cliente_telefone: '(11) 90000-0002', cliente_email: 'roberto@exemplo.com', cliente_documento: '00.000.000/0001-02',
    descricao: 'Reforma de casa térrea: nova cozinha e lavanderia, revisão elétrica e do telhado.',
    informacoes: 'Moradores continuam na casa durante a obra. Chave com o caseiro.',
    documentos: [],
  },
]

// Quem (além dos sócios, que veem todas) enxerga qual obra.
export const membros = [
  { obra_id: OBRA_AP302, usuario_id: 'u3', papel: 'auxiliar' },
  { obra_id: OBRA_CJF, usuario_id: 'u3', papel: 'auxiliar' },
  { obra_id: OBRA_AP302, usuario_id: 'u4', papel: 'cliente' },
  { obra_id: OBRA_AP302, usuario_id: 'u7', papel: 'arquiteta' },
]

// Senha de teste (só do ambiente de exemplo; some na Etapa 7, quando o login vira Supabase).
export const usuarios = [
  { id: 'u1', nome: 'Ana Exemplo', email: 'ana@exemplo.com', role: 'socio', perfil: 'socio', situacao: 'ativo', telas_bloqueadas: [], senha_teste: 'obra1234' },
  { id: 'u2', nome: 'Bruno Exemplo', email: 'bruno@exemplo.com', role: 'socio', perfil: 'socio', situacao: 'ativo', telas_bloqueadas: [], senha_teste: 'obra1234' },
  { id: 'u3', nome: 'Rita Equipe', email: 'rita@exemplo.com', role: 'auxiliar', perfil: 'auxiliar', situacao: 'ativo', telas_bloqueadas: [], modulos: ['diario', 'cronograma', 'custos'], senha_teste: 'obra1234' },
  { id: 'u4', nome: 'Cláudia Cliente', email: '52998224725@cpf.mpabuilding.com.br', role: 'cliente', perfil: 'cliente', situacao: 'ativo', telas_bloqueadas: [], senha_teste: 'obra1234' },
  { id: 'u7', nome: 'Beatriz Arquiteta', email: '39053344705@cpf.mpabuilding.com.br', role: 'arquiteta', perfil: 'arquiteta', situacao: 'ativo', telas_bloqueadas: [], senha_teste: 'obra1234' },
  { id: 'u5', nome: 'Novo Usuário', email: 'novo@exemplo.com', role: 'pendente', perfil: null, situacao: 'pendente', telas_bloqueadas: [], senha_teste: 'obra1234' },
]

// A equipe circula entre obras: não tem obra_id. Só sócios veem esta lista.
export const contratados = [
  { id: 'f1', nome: 'José', funcao: 'Servente', tipo: 'Funcionário', empresa: '' },
  { id: 'f2', nome: 'Carlos', funcao: 'Encanador', tipo: 'Prestador', empresa: 'Hidro Exemplo' },
  { id: 'f3', nome: 'Paulo', funcao: 'Eletricista', tipo: 'Prestador', empresa: 'Elétrica Exemplo' },
  { id: 'f4', nome: 'Marcos', funcao: 'Pedreiro', tipo: 'Funcionário', empresa: '' },
  { id: 'f5', nome: 'Antônio', funcao: 'Azulejista', tipo: 'Prestador', empresa: '' },
  { id: 'f6', nome: 'Rafael', funcao: 'Gesseiro', tipo: 'Prestador', empresa: 'Gesso Exemplo' },
  { id: 'f7', nome: 'Luiz', funcao: 'Pintor', tipo: 'Prestador', empresa: '' },
  { id: 'f8', nome: 'Edson', funcao: 'Servente', tipo: 'Funcionário', empresa: '' },
]

// O que está pendente de fazer em cada obra. Só sócios veem.
export const tarefas = [
  { id: 't1', obra_id: OBRA_AP302, titulo: 'Comprar registro de gaveta da suíte', responsavel: 'Ana Exemplo', prazo: '2026-11-03', prioridade: 'Alta', status: 'Em andamento' },
  { id: 't2', obra_id: OBRA_AP302, titulo: 'Cobrar teste de estanqueidade da hidráulica', responsavel: 'Bruno Exemplo', prazo: '2026-10-30', prioridade: 'Alta', status: 'Pendente' },
  { id: 't3', obra_id: OBRA_AP302, titulo: 'Enviar quadro do porcelanato para a cliente', responsavel: 'Ana Exemplo', prazo: '2026-11-05', prioridade: 'Média', status: 'Pendente' },
  { id: 't4', obra_id: OBRA_AP302, titulo: 'Registrar ART de execução', responsavel: 'Ana Exemplo', prazo: '2026-09-28', prioridade: 'Alta', status: 'Concluída' },
  { id: 't5', obra_id: OBRA_CJF, titulo: 'Aprovar projeto elétrico com o cliente', responsavel: 'Bruno Exemplo', prazo: '2026-11-10', prioridade: 'Média', status: 'Pendente' },
  { id: 't6', obra_id: OBRA_CJF, titulo: 'Contratar telhadista', responsavel: 'Ana Exemplo', prazo: '2026-11-06', prioridade: 'Baixa', status: 'Pendente' },
]

// Serviço = item do orçamento. Itens em vb são medidos por percentual (previsto = 100).
const S = (id, obra_id, numero_item, frente, nome, unidade, prevista, duracao, deps, responsavel_id, extra = {}) => ({
  id, obra_id, numero_item, frente, nome, unidade, prevista, duracao, deps, responsavel_id,
  tipo: 'Normal', forma: unidade === 'vb' ? 'Percentual' : 'Quantidade', ...extra,
})

export const servicos = [
  S('s1', OBRA_AP302, '1.1', 'Demolição', 'Demolição de revestimentos', 'm²', 85, 5, [], 'f1', { obs: 'Considerada remoção com martelete' }),
  S('s2', OBRA_AP302, '1.2', 'Demolição', 'Retirada de entulho', 'vb', 100, 2, ['s1'], 'f8', { obs: 'Ensacamento e descida em todas as etapas' }),
  S('s3', OBRA_AP302, '2.1', 'Hidráulica', 'Hidráulica embutida banheiros', 'vb', 100, 8, ['s2'], 'f2'),
  S('s4', OBRA_AP302, '3.1', 'Elétrica', 'Infra elétrica (eletrodutos)', 'm', 120, 6, ['s2'], 'f3'),
  S('s5', OBRA_AP302, '4.1', 'Alvenaria', 'Reboco de paredes', 'm²', 60, 6, ['s3', 's4'], 'f4'),
  S('s6', OBRA_AP302, '5.1', 'Pisos', 'Contrapiso', 'm²', 70, 4, ['s3'], 'f4'),
  S('s7', OBRA_AP302, '6.1', 'Revestimento', 'Porcelanato piso', 'm²', 70, 8, ['s6'], 'f5'),
  S('s8', OBRA_AP302, '6.2', 'Revestimento', 'Revestimento parede banheiros', 'm²', 45, 7, ['s5'], 'f5'),
  S('s9', OBRA_AP302, '7.1', 'Gesso', 'Forro de gesso', 'm²', 65, 6, ['s4'], 'f6', { obs: 'Valor já incluso o material' }),
  S('s10', OBRA_AP302, '8.1', 'Pintura', 'Pintura geral', 'm²', 240, 8, ['s7', 's8', 's9'], 'f7'),
  { id: 's11', obra_id: OBRA_AP302, numero_item: '9.1', frente: 'Gestão de obra', nome: 'Gestão de obra — 10% sobre o total da obra', unidade: '%', tipo: 'Percentual', percentual: 10, obs: 'Acompanha o executado dos outros itens' },

  S('c1', OBRA_CJF, '1.1', 'Serviços preliminares', 'Proteção de pisos e esquadrias', 'vb', 100, 2, [], 'f1'),
  S('c2', OBRA_CJF, '2.1', 'Demolição', 'Demolição da cozinha e lavanderia', 'm²', 38, 5, ['c1'], 'f8'),
  S('c3', OBRA_CJF, '3.1', 'Elétrica', 'Novo quadro e circuitos', 'vb', 100, 10, ['c2'], 'f3'),
  S('c4', OBRA_CJF, '4.1', 'Telhado', 'Revisão do telhado e calhas', 'vb', 100, 6, ['c1'], 'f6'),
]

// Valor ao cliente (TOTAL ENG.) e custo de mão de obra (TOTAL MO) moram separados, como no banco.
export const servicosValores = [
  ['s1', 2975], ['s2', 1800], ['s3', 9500], ['s4', 3360], ['s5', 2520],
  ['s6', 2660], ['s7', 4550], ['s8', 3150], ['s9', 3575], ['s10', 5280], ['s11', 3937],
].map(([servico_id, valor_cliente]) => ({ obra_id: OBRA_AP302, servico_id, valor_cliente }))

export const servicosCustos = servicosValores.map((v) => ({
  obra_id: v.obra_id, servico_id: v.servico_id,
  custo_mo: v.servico_id === 's11' ? 0 : Math.round((v.valor_cliente / 1.5) * 100) / 100,
}))

// Lista do QUANTITATIVO do estudo importado (cômodo, descrição e quantidade), por obra.
export const quantitativos = []

export const orcamentos = [
  { obra_id: OBRA_AP302, titulo: 'ORÇAMENTO - APTO 302 - ED. AURORA', importado_em: '2026-09-29', qtd_etapas: 9, qtd_itens: 11 },
]

const D = (id, obra_id, data, status, qtd_pessoas, clima = ['Sol', 'Sol'], extra = {}) => ({
  id, obra_id, data, status, qtd_pessoas, clima_manha: clima[0], clima_tarde: clima[1], ...extra,
})

export const diarios = [
  D('d01', OBRA_AP302, '2026-09-30', 'Aprovado', 3),
  D('d02', OBRA_AP302, '2026-10-05', 'Aprovado', 3),
  D('d03', OBRA_AP302, '2026-10-06', 'Aprovado', 2),
  D('d04', OBRA_AP302, '2026-10-07', 'Aprovado', 2),
  D('d05', OBRA_AP302, '2026-10-08', 'Aprovado', 4),
  D('d06', OBRA_AP302, '2026-10-09', 'Aprovado', 4),
  D('d07', OBRA_AP302, '2026-10-15', 'Aprovado', 3, ['Nublado', 'Sol']),
  // Dias com equipe, atividades e ocorrência preenchidas, para a lista e o detalhe do diário terem o que mostrar.
  D('d13', OBRA_AP302, '2026-10-16', 'Aprovado', 3, ['Sol', 'Sol'], { equipe: ['f3', 'f2', 'f1'], atividades: { f3: 'Eletrodutos do corredor e dos quartos', f2: 'Marcação dos pontos de água da suíte', f1: 'Limpeza e descida de entulho' } }),
  D('d14', OBRA_AP302, '2026-10-20', 'Aprovado', 2, ['Chuva forte', 'Chuva'], { equipe: ['f2', 'f8'], atividades: { f2: 'Abertura da parede do banheiro da suíte para a prumada', f8: 'Proteção do piso com lona e apoio ao encanador' }, ocorrencias: 'Chuva forte de manhã: entrou água pela janela da sala, sem estragar nada. Vedada com lona até a troca da borracha.' }),
  D('d15', OBRA_AP302, '2026-10-21', 'Aprovado', 4, ['Nublado', 'Sol'], { equipe: ['f2', 'f3', 'f8', 'f1'], atividades: { f2: 'Tubulação de esgoto do banheiro da suíte', f3: 'Caixinhas de tomada da cozinha', f8: 'Apoio ao encanador', f1: 'Limpeza e organização do material' } }),
  D('d08', OBRA_AP302, '2026-10-22', 'Aprovado', 2),
  D('d16', OBRA_AP302, '2026-10-23', 'Aprovado', 5, ['Sol', 'Sol'], { equipe: ['f2', 'f3', 'f6', 'f8', 'f1'], atividades: { f2: 'Ramal de água quente da suíte', f3: 'Fiação dos circuitos dos quartos', f6: 'Marcação do nível do forro', f8: 'Apoio à hidráulica', f1: 'Descida de entulho' } }),
  D('d17', OBRA_AP302, '2026-10-27', 'Aprovado', 3, ['Nublado', 'Chuva'], { equipe: ['f6', 'f2', 'f8'], atividades: { f6: 'Tabicas e perfis do forro da sala', f2: 'Conferência das prumadas', f8: 'Recebimento e subida das placas de gesso' }, ocorrencias: 'Placas de gesso chegaram às 14h, não às 8h combinadas. O gesseiro adiantou os perfis enquanto esperava.' }),
  D('d09', OBRA_AP302, '2026-10-28', 'Aprovado', 4, ['Sol', 'Sol'], { equipe: ['f2', 'f8', 'f6', 'f1'], atividades: { f2: 'Prumadas do banheiro social', f8: 'Apoio à hidráulica', f6: 'Estrutura do forro da sala', f1: 'Apoio ao gesso e limpeza' } }),
  D('d10', OBRA_AP302, '2026-10-29', 'Aprovado', 3, ['Nublado', 'Chuva'], { equipe: ['f6', 'f1', 'f2'], atividades: { f6: 'Placas do forro da sala', f1: 'Apoio ao gesso', f2: 'Conferência de pontos' }, ocorrencias: 'Chuva parou a obra às 15h.' }),
  D('d11', OBRA_AP302, '2026-10-30', 'Devolvido', 3, ['Sol', 'Sol'], { equipe: ['f2', 'f8', 'f1'], atividades: { f2: 'Teste de estanqueidade', f8: 'Apoio à hidráulica', f1: 'Limpeza' }, comentario_devolucao: 'Faltou a foto do teste de estanqueidade.' }),
  D('d12', OBRA_AP302, '2026-11-03', 'Enviado', 4, ['Sol', 'Nublado'], { equipe: ['f2', 'f8', 'f4', 'f1'], atividades: { f2: 'Ligou o ramal de água fria do banheiro social', f8: 'Apoio ao encanador', f4: 'Preparou a argamassa do reboco', f1: 'Limpeza e descida de entulho' }, ocorrencias: 'Faltou registro de gaveta do banheiro da suíte. Compra pedida, chega amanhã às 8h.', enviado_por: 'Rita Auxiliar', enviado_as: '17h12' }),

  D('e01', OBRA_CJF, '2026-10-19', 'Aprovado', 2),
  D('e02', OBRA_CJF, '2026-10-20', 'Aprovado', 2),
  D('e03', OBRA_CJF, '2026-10-26', 'Aprovado', 3, ['Nublado', 'Nublado']),
  D('e04', OBRA_CJF, '2026-11-03', 'Rascunho', 5, ['Sol', 'Sol'], { equipe: ['f3', 'f8', 'f6', 'f4', 'f7'], atividades: { f3: 'Levantamento do quadro antigo', f8: 'Retirada de entulho da cozinha', f6: 'Vistoria do telhado' } }),
]

const E = (diario_id, servico_id, quantidade, qtd_pessoas, descricao = '') => ({ diario_id, servico_id, quantidade, qtd_pessoas, descricao })

export const execucoes = [
  E('d01', 's1', 40, 3), E('d02', 's1', 45, 3),
  E('d03', 's2', 50, 2), E('d04', 's2', 50, 2),
  E('d05', 's4', 30, 2), E('d05', 's3', 10, 2),
  E('d06', 's4', 30, 2),
  E('d07', 's4', 60, 2), E('d07', 's3', 20, 1),
  E('d08', 's3', 20, 2),
  E('d09', 's3', 10, 2), E('d09', 's9', 10, 2),
  E('d10', 's9', 8, 2),
  E('d11', 's3', 10, 2),
  E('d12', 's3', 10, 2, 'Ramal de água fria do banheiro social ligado'),

  E('e01', 'c1', 50, 2), E('e02', 'c1', 50, 2),
  E('e03', 'c2', 12, 3),
]

export const fotos = [
  { id: 'p1', diario_id: 'd12', servico_id: 's3', legenda: 'Ramal banheiro social' },
  { id: 'p2', diario_id: 'd12', servico_id: 's3', legenda: 'Registro faltando' },
  { id: 'p3', diario_id: 'd10', servico_id: 's9', legenda: 'Estrutura do forro, sala' },
  { id: 'p4', diario_id: 'd09', servico_id: 's9', legenda: 'Início do forro' },
  { id: 'p5', diario_id: 'd07', servico_id: 's4', legenda: 'Eletrodutos concluídos' },
  { id: 'p6', diario_id: 'd02', servico_id: 's1', legenda: 'Banheiros demolidos' },
  { id: 'p7', diario_id: 'e03', servico_id: 'c2', legenda: 'Demolição da cozinha' },
]

// Planejamento: o passo menor dentro de cada serviço (EAP nível 3). Só nos dados de exemplo por enquanto.
// A CJF tem só duas, de propósito: trocar de obra tem que trocar a árvore inteira.
const SA = (id, obra_id, servico_id, ordem, titulo, inicio, fim, extra = {}) => ({
  id, obra_id, servico_id, ordem, titulo, inicio, fim, concluida: false, arquivada: false, nao_realizada: false, causa: null, ...extra,
})

export const subatividades = [
  SA('sa1', OBRA_AP302, 's1', 1, 'Remover azulejos dos banheiros', '2026-09-30', '2026-10-02', { concluida: true }),
  SA('sa2', OBRA_AP302, 's1', 2, 'Remover piso da área social', '2026-10-01', '2026-10-05', { concluida: true }),
  SA('sa3', OBRA_AP302, 's3', 1, 'Abrir parede da suíte para a prumada', '2026-10-08', '2026-10-15', { concluida: true }),
  SA('sa4', OBRA_AP302, 's3', 2, 'Passar tubulação de água fria e quente', '2026-10-15', '2026-11-03'),
  SA('sa5', OBRA_AP302, 's3', 3, 'Teste de estanqueidade', '2026-11-04', '2026-11-06'),
  SA('sa6', OBRA_AP302, 's4', 1, 'Eletrodutos do corredor e dos quartos', '2026-10-08', '2026-10-15', { concluida: true }),
  SA('sa7', OBRA_AP302, 's5', 1, 'Chapisco das paredes do banheiro', '2026-11-09', '2026-11-11'),
  SA('sa8', OBRA_AP302, 's5', 2, 'Reboco e desempeno', '2026-11-12', '2026-11-17'),
  SA('sa9', OBRA_AP302, 's9', 1, 'Tabicas e perfis do forro da sala', '2026-10-27', '2026-10-29', { concluida: true }),
  SA('sa10', OBRA_AP302, 's9', 2, 'Placas de gesso da sala e dos quartos', '2026-10-29', '2026-11-05'),
  SA('sa11', OBRA_AP302, 's7', 1, 'Paginação do piso com a cliente', '2026-10-20', '2026-10-20', { arquivada: true }),
  SA('sb1', OBRA_CJF, 'c3', 1, 'Levantamento do quadro antigo', '2026-11-03', '2026-11-04'),
  SA('sb2', OBRA_CJF, 'c4', 1, 'Vistoria do telhado e das calhas', '2026-11-03', '2026-11-05'),
]

// Planejamento, médio prazo: o que impede cada serviço de andar. "semana" é a segunda-feira da coluna
// do quadro. Uma está atrasada (de semana passada, ainda aberta) e duas já foram resolvidas.
const RS = (id, obra_id, servico_id, tipo, descricao, prazo, responsavel, semana, extra = {}) => ({
  id, obra_id, servico_id, tipo, descricao, prazo, responsavel, semana, resolvida: false, ...extra,
})

export const restricoes = [
  RS('r1', OBRA_AP302, 's3', 'Método', 'Combinar com o síndico o dia do teste de estanqueidade', '2026-10-30', 'Bruno Exemplo', '2026-10-26'),
  RS('r2', OBRA_AP302, 's3', 'Material', 'Registro de gaveta da suíte faltando: compra pedida', '2026-11-04', 'Ana Exemplo', '2026-11-02'),
  RS('r3', OBRA_AP302, 's5', 'Mão de obra', 'Marcos também está escalado na CJF nesta semana', '2026-11-06', 'Bruno Exemplo', '2026-11-02'),
  RS('r4', OBRA_AP302, 's7', 'Material', 'Argamassa AC-III para o porcelanato: aguardando a cliente escolher o fornecedor', '2026-11-10', 'Ana Exemplo', '2026-11-09'),
  RS('r5', OBRA_AP302, 's6', 'Logística', 'Elevador de serviço só às terças e quintas para subir areia e cimento', '2026-11-05', 'Ana Exemplo', '2026-11-02'),
  RS('r6', OBRA_AP302, 's8', 'Projeto', 'Paginação do revestimento dos banheiros ainda não aprovada pela cliente', '2026-11-13', 'Ana Exemplo', '2026-11-16'),
  RS('r7', OBRA_AP302, 's10', 'Segurança', 'Proteger esquadrias e piso antes do lixamento', '2026-11-24', 'Bruno Exemplo', '2026-11-23'),
  RS('r8', OBRA_AP302, 's9', 'Equipamento', 'Andaime para o pé-direito da sala', '2026-10-27', 'Bruno Exemplo', '2026-10-26', { resolvida: true }),
  RS('r9', OBRA_AP302, 's4', 'Material', 'Fios e cabos atrasados pelo fornecedor (previsão 05/11)', '2026-11-05', 'Ana Exemplo', '2026-11-02', { resolvida: true }),
  RS('rc1', OBRA_CJF, 'c3', 'Projeto', 'Projeto elétrico ainda não aprovado pelo cliente', '2026-11-10', 'Bruno Exemplo', '2026-11-09'),
]

// Planejamento, curto prazo: o que foi prometido para cada semana e como ficou. Semana passada
// (26/10) e esta (02/11) já têm marcações, para o PPC e o histórico terem o que mostrar.
const CP = (id, obra_id, servico_id, semana, status, causa = null) => ({ id, obra_id, servico_id, semana, status, causa })

export const compromissos = [
  CP('cp1', OBRA_AP302, 's3', '2026-10-26', 'nao_realizado', 'Método'),
  CP('cp2', OBRA_AP302, 's9', '2026-10-26', 'concluido'),
  CP('cp3', OBRA_AP302, 's3', '2026-11-02', 'em_andamento'),
  CP('cp4', OBRA_AP302, 's9', '2026-11-02', 'concluido'),
  CP('cp5', OBRA_AP302, 's6', '2026-11-02', 'nao_realizado', 'Logística'),
  CP('cp6', OBRA_AP302, 's5', '2026-11-02', 'a_fazer'),
  CP('cc1', OBRA_CJF, 'c2', '2026-11-02', 'em_andamento'),
]

// Medições ao cliente: em cada item, o % medido nesta medição e o valor (% × valor ENG. do item).
const MI = (servico_id, percentual, valor) => ({ servico_id, percentual, valor })
export const medicoes = [
  { id: 'm1', obra_id: OBRA_AP302, numero: 1, data: '2026-10-09', vencimento: '2026-10-14', status: 'Paga', data_pagamento: '2026-10-14',
    itens: [MI('s1', 100, 2975), MI('s2', 100, 1800), MI('s4', 50, 1680), MI('s3', 10, 950), MI('s11', 18.8087, 740.5)] },
  { id: 'm2', obra_id: OBRA_AP302, numero: 2, data: '2026-10-23', vencimento: '2026-11-05', status: 'Fechada',
    itens: [MI('s4', 50, 1680), MI('s3', 40, 3800), MI('s11', 13.9192, 548)] },
  { id: 'm3', obra_id: OBRA_AP302, numero: 3, data: '2026-11-06', vencimento: null, status: 'Rascunho',
    itens: [MI('s3', 10, 950), MI('s9', 27.6923, 990), MI('s11', 4.9276, 194)] },
].map((m) => ({ ...m, valor_total: Math.round(m.itens.reduce((s, i) => s + i.valor, 0) * 100) / 100 }))

// Aditivos de exemplo: um pendente na obra AP302 (o aprovado nasce pela tela).
export const aditivos = [
  { id: 'ad1', obra_id: OBRA_AP302, numero: 1, descricao: 'Troca do piso da varanda', valor: 3800, data: '2026-10-28', situacao: 'Pendente', observacao: null, aprovado_em: null, servico_id: null },
]

export const cotacoes = [
  { id: 'q1', obra_id: OBRA_AP302, titulo: 'Porcelanato piso — 70 m²', status: 'Aguardando cliente',
    propostas: [['Fornecedor A', 6300, '15 dias', '30/60 dias'], ['Fornecedor B', 5880, '20 dias', 'À vista'], ['Fornecedor C', 6950, '7 dias', '3x sem juros']], comentarios: [] },
  { id: 'q2', obra_id: OBRA_AP302, titulo: 'Louças e metais dos banheiros', status: 'Escolhido', escolhida: 'Fornecedor B',
    propostas: [['Fornecedor A', 4120, '10 dias', 'À vista'], ['Fornecedor B', 3890, '12 dias', '2x']],
    comentarios: [['Cláudia Cliente', '27/10', 'Fico com o B, gostei mais do acabamento.']] },
  { id: 'q3', obra_id: OBRA_AP302, titulo: 'Placas de gesso', status: 'Em cotação', propostas: [['Fornecedor D', 1260, '3 dias', 'À vista']], comentarios: [] },
  { id: 'q4', obra_id: OBRA_AP302, titulo: 'Tinta acrílica', status: 'Comprado', escolhida: 'Fornecedor A', propostas: [['Fornecedor A', 1480, '2 dias', 'À vista']], comentarios: [] },
  // Compras de material da AP302 ao longo da obra. A tela não tem data prevista: entrega e atraso ficam nos comentários.
  { id: 'q5', obra_id: OBRA_AP302, titulo: 'Cimento CP-II e areia média — 40 sacos e 3 m³', status: 'Comprado', escolhida: 'Fornecedor E',
    propostas: [['Fornecedor E', 1720, '2 dias', 'À vista'], ['Fornecedor F', 1865, '1 dia', '28 dias']],
    comentarios: [['Ana Exemplo', '29/09', 'Comprado no E. Entregue em 01/10, conferido na portaria.']] },
  { id: 'q6', obra_id: OBRA_AP302, titulo: 'Tubos e conexões de água e esgoto (PPR e PVC)', status: 'Comprado', escolhida: 'Fornecedor G',
    propostas: [['Fornecedor G', 1340, '3 dias', 'À vista'], ['Fornecedor H', 1495, '2 dias', '2x'], ['Fornecedor E', 1410, '5 dias', 'À vista']],
    comentarios: [['Bruno Exemplo', '05/10', 'Comprado no G, menor preço.'], ['Bruno Exemplo', '08/10', 'Entregue completo. Encanador já conferiu.']] },
  { id: 'q7', obra_id: OBRA_AP302, titulo: 'Fios e cabos 2,5 mm² e 4 mm² — 12 rolos', status: 'Comprado', escolhida: 'Fornecedor I',
    propostas: [['Fornecedor I', 2180, '5 dias', '30 dias'], ['Fornecedor J', 2340, '3 dias', 'À vista']],
    comentarios: [['Ana Exemplo', '23/10', 'Comprado no I. Entrega prevista para 28/10.'], ['Ana Exemplo', '30/10', 'ATRASADO: não chegou no dia 28. O fornecedor promete para 05/11. Se não vier, compramos no J.']] },
  { id: 'q8', obra_id: OBRA_AP302, titulo: 'Argamassa AC-III para porcelanato — 60 sacos', status: 'Aguardando cliente',
    propostas: [['Fornecedor E', 2040, '3 dias', 'À vista'], ['Fornecedor K', 1890, '7 dias', '30 dias'], ['Fornecedor F', 2160, '2 dias', '2x']],
    comentarios: [['Ana Exemplo', '02/11', 'URGENTE: o porcelanato começa na semana de 16/11 e a argamassa precisa estar na obra antes. Se escolher o K, o prazo fica no limite.']] },
  { id: 'q9', obra_id: OBRA_AP302, titulo: 'Rejunte, espaçadores e niveladores de piso', status: 'Em cotação',
    propostas: [['Fornecedor K', 640, '7 dias', 'À vista']], comentarios: [] },
  { id: 'q10', obra_id: OBRA_AP302, titulo: 'Quadro de distribuição e disjuntores', status: 'Escolhido', escolhida: 'Fornecedor J',
    propostas: [['Fornecedor I', 1580, '10 dias', '30 dias'], ['Fornecedor J', 1690, '4 dias', 'À vista']],
    comentarios: [['Cláudia Cliente', '31/10', 'Pode ser o J, que entrega antes.'], ['Bruno Exemplo', '31/10', 'URGENTE: comprar até 04/11 para o eletricista ligar os circuitos na semana que vem.']] },
]

// Desde 28/11/2026 cada fornecedor é um objeto (com preços por item); as cotações de exemplo
// antigas ficam sem itens (só o total). A q1 ganha a lista de itens do quadro de concorrência.
for (const q of cotacoes) {
  q.itens = q.itens ?? []
  q.propostas = q.propostas.map((p, k) => (Array.isArray(p)
    ? { id: `${q.id}-p${k + 1}`, fornecedor: p[0], valor: p[1], prazo: p[2] || null, condicoes: p[3] || null, frete: 0, observacao: null, arquivo: null, precos: {} }
    : p))
}
{
  const q1 = cotacoes.find((q) => q.id === 'q1')
  q1.itens = [
    { id: 'q1-i1', descricao: 'Porcelanato 60×60 acetinado', unidade: 'm²', quantidade: 70 },
    { id: 'q1-i2', descricao: 'Argamassa AC-III 20 kg', unidade: 'sc', quantidade: 30 },
    { id: 'q1-i3', descricao: 'Rejunte cinza 1 kg', unidade: 'un', quantidade: 12 },
  ]
  const precos = [[78.5, 38, 15.9], [72, 41.5, 14.5], [86, 36, 16]]
  const fretes = [0, 120, 0]
  q1.propostas.forEach((p, k) => {
    p.precos = Object.fromEntries(q1.itens.map((it, n) => [it.id, precos[k][n]]))
    p.frete = fretes[k]
    p.valor = Math.round((q1.itens.reduce((s, it, n) => s + it.quantidade * precos[k][n], 0) + fretes[k]) * 100) / 100
  })
}

export const custos = [
  { id: 'k1', obra_id: OBRA_AP302, data: '2026-10-10', descricao: 'Mão de obra — quinzena 1', categoria: 'Mão de obra', valor: 6200, pago: true },
  { id: 'k2', obra_id: OBRA_AP302, data: '2026-10-24', descricao: 'Mão de obra — quinzena 2', categoria: 'Mão de obra', valor: 5800, pago: true, contratado_id: 'f4' },
  { id: 'k3', obra_id: OBRA_AP302, data: '2026-10-08', descricao: 'Tubos e conexões', categoria: 'Material', valor: 1340, pago: true },
  { id: 'k4', obra_id: OBRA_AP302, data: '2026-10-27', descricao: 'Perfis e placas de gesso', categoria: 'Material', valor: 980, pago: false },
  { id: 'k5', obra_id: OBRA_AP302, data: '2026-09-30', descricao: 'Caçamba de entulho', categoria: 'Equipamento', valor: 450, pago: true },
  { id: 'k6', obra_id: OBRA_CJF, data: '2026-10-20', descricao: 'Lona e papelão de proteção', categoria: 'Material', valor: 310, pago: true },
]

// ---------- Junções que o banco vai fazer por SQL ----------
export function execucoesComStatus() {
  return execucoes.map((e) => {
    const d = diarios.find((x) => x.id === e.diario_id)
    return { ...e, obra_id: d.obra_id, data: d.data, status: d.status }
  })
}

export function itensDoOrcamento(obraId) {
  return servicos
    .filter((s) => s.obra_id === obraId)
    .map((s) => ({
      ...s,
      valor: servicosValores.find((v) => v.servico_id === s.id)?.valor_cliente,
      custo_mo: servicosCustos.find((v) => v.servico_id === s.id)?.custo_mo,
    }))
    .filter((s) => s.valor !== undefined)
}
