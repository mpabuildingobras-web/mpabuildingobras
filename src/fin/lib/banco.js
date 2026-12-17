// Regras puras da conversa com o banco: quais colunas vão em cada gravação e
// como o erro do banco vira frase. Sem Supabase aqui, para dar para testar no Node.

// As colunas que o app grava em cada tabela. Campo fora daqui não vai para o banco
// (as telas às vezes carregam coisas a mais no objeto, e o banco recusaria).
// O histórico não está aqui: quem grava é o próprio banco (migration historico_automatico).
export const COLUNAS = {
  com_clientes: ['nome', 'telefone', 'email', 'condominio', 'bairro', 'cidade', 'tipo', 'valor_estimado', 'origem', 'parceiro_id',
    'etapa', 'motivo_perda', 'fechado_em', 'proxima_acao', 'proxima_data', 'observacoes', 'responsavel',
    'cep', 'endereco', 'complemento', 'indicado_por'],
  com_parceiros: ['nome', 'tipo', 'telefone', 'escritorio'],
  com_retornos: ['cliente_id', 'titulo', 'data', 'responsavel', 'feito'],
  agenda: ['titulo', 'obra_id', 'responsavel', 'data', 'hora', 'prioridade', 'situacao', 'observacao'],
  // Financeiro (08/12/2026)
  contas_bancarias: ['nome', 'saldo_inicial', 'saldo_em'],
  categorias: ['nome', 'tipo', 'ativa'],
  centros_custo: ['nome', 'tipo', 'obra_id', 'ativo'],
  contatos: ['nome', 'telefone', 'observacao', 'documento'],
  // gerada_ate fica de fora de propósito: só a criação automática das contas fixas grava (dados.js).
  recorrencias: ['tipo', 'descricao', 'valor', 'dia', 'inicio', 'fim', 'categoria_id', 'centro_id', 'contato_id', 'ativa', 'parcelas', 'conta_id', 'custo_fixo'],
  lancamentos: ['tipo', 'descricao', 'valor', 'vencimento', 'pago_em', 'categoria_id', 'centro_id', 'contato_id', 'recorrencia_id', 'observacao', 'conta_id'],
  // Metas e caixa (17/12/2026)
  metas: ['descricao', 'prazo', 'ate', 'situacao', 'divida_id', 'ordem'],
  metas_dividas: ['credor', 'valor_total', 'pago_antes', 'contato_id'],
  metas_parametros: ['diaria', 'dias_semana', 'semanas_mes', 'diaristas', 'duracao_meses', 'empreitadas', 'multiplicador', 'materiais',
    'honorario', 'outros_custos', 'imposto', 'lucro_desejado', 'reserva_meses', 'capacidade', 'saldo_inicial'],
  metas_meses: ['mes', 'obras_ativas'],
  metas_estimativas: ['descricao', 'valor_mensal'],
}

// Colunas de data, número ou ligação: vazio vira "nada" (null), porque o banco não aceita texto vazio nelas.
const SEM_TEXTO_VAZIO = new Set(['valor_estimado', 'parceiro_id', 'fechado_em', 'proxima_data', 'data', 'hora', 'obra_id', 'motivo_perda',
  'saldo_inicial', 'saldo_em', 'valor', 'dia', 'inicio', 'fim', 'vencimento', 'pago_em', 'categoria_id', 'centro_id', 'contato_id', 'recorrencia_id',
  'ate', 'divida_id', 'obras_ativas'])

// Só as colunas conhecidas da tabela, e só as que vieram no objeto.
export function camposParaGravar(tabela, linha) {
  const campos = {}
  for (const col of COLUNAS[tabela]) {
    if (!(col in linha)) continue
    const v = linha[col]
    campos[col] = SEM_TEXTO_VAZIO.has(col) && (v === '' || v === undefined) ? null : v
  }
  return campos
}

export const SEM_CONEXAO = 'Sem conexão. Verifique a internet e tente de novo.'
export const semRede = (msg) => /Failed to fetch|NetworkError|network/i.test(msg ?? '')

// Traduz o erro do banco para uma frase que dá para entender. `acao`: 'salvar', 'excluir' ou 'carregar'.
export function traduzirErro(error, acao = 'salvar') {
  const msg = error?.message ?? ''
  if (semRede(msg)) return SEM_CONEXAO
  if (error?.code === '42501' || /row-level security|permission denied/i.test(msg)) return 'Sua conta não tem permissão para isso.'
  if (error?.code === '23514' || error?.code === '22P02' || error?.code === '23502') return 'Algum campo está vazio ou com um valor que o sistema não aceita.'
  if (error?.code === '23503') return 'Este item está ligado a outro que não existe mais. Recarregue a página.'
  if (error?.code === '23505' && /lancamento_recorrencia_unica/.test(msg)) return 'Esta conta fixa já tem uma conta nesse vencimento.'
  if (error?.code === '23505') return 'Já existe um cadastro com esse nome.'
  if (error?.code === 'PGRST116') return 'Este item não existe mais. Recarregue a página.'
  if (acao === 'excluir') return 'Não foi possível excluir. Tente de novo.'
  if (acao === 'carregar') return 'Não foi possível carregar os dados. Tente de novo.'
  return 'Não foi possível salvar. Tente de novo.'
}

// O Supabase entrega no máximo 1.000 linhas por pedido. `buscar(de, ate)` traz um pedaço
// ({ data, error }); aqui se pede pedaço atrás de pedaço até vir um incompleto.
export const PEDACO = 1000
export async function lerEmPedacos(buscar, tamanho = PEDACO) {
  const linhas = []
  for (let de = 0; ; de += tamanho) {
    const { data, error } = await buscar(de, de + tamanho - 1)
    if (error) return { error }
    linhas.push(...data)
    if (data.length < tamanho) return { data: linhas }
  }
}

// ---------- Esqueci a senha ----------

// O mínimo do Supabase Auth (Authentication > Providers > Email). Mudou lá, muda aqui.
export const SENHA_MINIMA = 6

export function faltaNaSenha(senha, repetida) {
  if (senha.length < SENHA_MINIMA) return `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`
  if (senha !== repetida) return 'As duas senhas não estão iguais.'
  return null
}

// Erros do Supabase ao pedir o link ou ao gravar a senha nova, em português.
export function traduzirErroDeSenha(error, acao) {
  const msg = error?.message ?? ''
  if (semRede(msg)) return SEM_CONEXAO
  if (error?.status === 429 || /rate limit|security purposes/i.test(msg)) return 'Já foi pedido um link há pouco. Espere alguns minutos e tente de novo.'
  if (/different from the old/i.test(msg)) return 'Escolha uma senha diferente da antiga.'
  if (/weak|at least/i.test(msg)) return 'Senha fraca demais. Use mais letras e números.'
  return acao === 'pedir' ? 'Não foi possível mandar o e-mail. Tente de novo.' : 'Não foi possível trocar a senha. Peça um link novo.'
}

// Como o app foi aberto, pelo pedaço depois do # no endereço:
// pelo link bom do e-mail (trocar a senha), por um link vencido ou já usado (aviso), ou normal.
export const LINK_VENCIDO = 'Esse link de senha venceu ou já foi usado. Peça outro em "Esqueci a senha".'
export function lerLinkDeSenha(hash) {
  if (/type=recovery/.test(hash)) return { trocar: true, aviso: null }
  if (/error_code=otp_expired|error=access_denied/.test(hash)) return { trocar: false, aviso: LINK_VENCIDO }
  return { trocar: false, aviso: null }
}
