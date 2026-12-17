// Regras do financeiro: situação de cada conta, saldo, filtros e contas fixas.
import { mudarMes, ultimoDiaDoMes } from './datas.js'

// As listas abaixo são IDÊNTICAS aos CHECK de supabase/migrations/20261208150000_financeiro_base.sql.

export const TIPOS_LANCAMENTO = ['despesa', 'receita']
export const TIPOS_CENTRO = ['obra', 'veiculo', 'administrativo']

// Dinheiro somado em centavos inteiros: 0,1 + 0,2 em número quebrado dá 0,30000000000000004.
export const centavos = (v) => Math.round(Number(v) * 100)

// 'pago' (tem data de pagamento), 'vencido' (venceu antes de hoje) ou 'aberto' (vence hoje ou depois).
export function situacao(lancamento, hoje) {
  if (lancamento.pago_em) return 'pago'
  return lancamento.vencimento < hoje ? 'vencido' : 'aberto'
}

// Saldo da conta hoje: o saldo de partida mais o que entrou, menos o que saiu, entre o dia da partida e hoje.
// Pagamento anterior ao saldo_em já está dentro do saldo_inicial; pagamento com data futura ainda não aconteceu.
export function saldoAtual(conta, lancamentos, hoje) {
  let total = centavos(conta.saldo_inicial)
  for (const l of lancamentos) {
    if (!l.pago_em || l.pago_em < conta.saldo_em || l.pago_em > hoje) continue
    total += l.tipo === 'receita' ? centavos(l.valor) : -centavos(l.valor)
  }
  return total / 100
}

// Quantas contas de um tipo estão vencidas (o número vermelho no menu).
export const contarVencidas = (lancamentos, tipo, hoje) => lancamentos.filter((l) => l.tipo === tipo && situacao(l, hoje) === 'vencido').length

// ---------- Nomes para a tela ----------

export const NOMES_TIPO_CENTRO = { obra: 'Obra', veiculo: 'Veículo', administrativo: 'Administrativo' }
// "Obra · Colinas"; o Administrativo já é o nome.
export const nomeCentro = (c) => (!c ? '' : c.tipo === 'administrativo' ? c.nome : `${NOMES_TIPO_CENTRO[c.tipo]} · ${c.nome}`)
// Na receita, "paga" vira "recebida".
export const nomeSituacao = (s, tipo) => (tipo === 'receita' ? { aberto: 'Em aberto', vencido: 'Vencida', pago: 'Recebida' } : { aberto: 'Em aberto', vencido: 'Vencida', pago: 'Paga' })[s]

// ---------- Lista de contas a pagar / a receber ----------

const doMes = (iso, mes) => Boolean(iso) && iso.slice(0, 7) === mes

// Filtros da tela. `mes` ('AAAA-MM') olha o vencimento, com exceções para nada passar batido:
// "Vencidas" mostra todas as vencidas, de qualquer mês; "Todas" traz junto as vencidas de meses
// anteriores (conta atrasada não some ao virar o mês); "Pagas" olha o mês do pagamento.
export function filtrarContas(lista, f, hoje) {
  const termo = (f.busca ?? '').trim().toLowerCase()
  return lista.filter((l) => {
    if (f.tipo && l.tipo !== f.tipo) return false
    const s = situacao(l, hoje)
    if (f.situacao && s !== f.situacao) return false
    if (f.mes && f.situacao !== 'vencido') {
      const atrasadaDeAntes = !f.situacao && s === 'vencido' && l.vencimento.slice(0, 7) < f.mes
      if (!atrasadaDeAntes && !doMes(f.situacao === 'pago' ? l.pago_em : l.vencimento, f.mes)) return false
    }
    if (f.categoria_id && l.categoria_id !== f.categoria_id) return false
    if (f.centro_id && l.centro_id !== f.centro_id) return false
    if (termo && !(l.descricao ?? '').toLowerCase().includes(termo) && !(f.nomeContato?.(l) ?? '').toLowerCase().includes(termo)) return false
    return true
  }).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao))
}


// Soma do valor de uma lista de contas (ou de contas fixas), em reais.
export const somarValores = (lista) => lista.reduce((s, l) => s + centavos(l.valor), 0) / 100

// O que falta para gravar uma conta (null = pode gravar).
export function faltaNaConta(c) {
  if (!String(c.descricao ?? '').trim()) return 'Escreva a descrição.'
  if (!(Number(c.valor) > 0)) return 'Escreva o valor.'
  if (!c.vencimento) return 'Escolha o vencimento.'
  if (c.pago_em === '') return 'Escolha a data do pagamento.'
  return null
}

// O que falta para gravar uma conta fixa (null = pode gravar).
export function faltaNaContaFixa(f) {
  const dia = Number(f.dia)
  if (!(Number.isInteger(dia) && dia >= 1 && dia <= 31)) return 'Escolha o dia do vencimento (1 a 31).'
  if (!f.inicio) return 'Escolha quando começa.'
  if (f.fim && f.fim < f.inicio) return 'O fim não pode ser antes do começo.'
  return faltaNaConta({ ...f, vencimento: f.inicio })
}

// Dia do mês de uma data ('2026-12-08' → 8): a conta que vira fixa repete nesse dia.
export const diaDoMes = (iso) => Number(String(iso ?? '').slice(8, 10)) || null

// Fornecedor/cliente com o mesmo nome (sem diferenciar maiúscula e espaços), para não cadastrar repetido.
export function acharContato(nome, contatos) {
  const alvo = String(nome ?? '').trim().toLowerCase()
  return alvo ? contatos.find((c) => c.nome.trim().toLowerCase() === alvo) ?? null : null
}

// Só o centro de custo de obra se liga a uma obra.
export const centroParaGravar = (c) => ({ ...c, obra_id: c.tipo === 'obra' ? c.obra_id ?? null : null })

// ---------- Contas fixas (recorrências) ----------
// Regra do mês, não do dia: cada conta fixa tem no máximo uma conta por mês. Se alguém mudar o
// vencimento de uma conta gerada para outro mês, aquele mês conta como feito.

// Dia 31 em mês de 30 cai no dia 30; em fevereiro, no 28 ou 29.
export function vencimentoNoMes(dia, mes) {
  return `${mes}-${String(Math.min(Number(dia), Number(ultimoDiaDoMes(mes).slice(8)))).padStart(2, '0')}`
}

// Até quantos meses para trás o app completa uma conta fixa que ficou sem gerar (app fechado muito tempo).
export const MESES_PARA_TRAS = 12

// Ao editar uma conta fixa, o que fazer com as contas dela ainda em aberto, de hoje em diante:
// as que ficaram fora do novo período (antes do começo ou depois do fim) saem; as outras vão para o dia novo.
export function ajusteDaContaFixa(fixa, abertas) {
  const apagar = []
  const mudar = []
  for (const l of abertas) {
    const vencimento = vencimentoNoMes(fixa.dia, l.vencimento.slice(0, 7))
    if (vencimento < fixa.inicio || (fixa.fim && vencimento > fixa.fim)) apagar.push(l.id)
    else mudar.push({ id: l.id, vencimento })
  }
  return { apagar, mudar }
}

// Até que mês as contas fixas são criadas: o mês que vem, para a previsão dele já aparecer.
export const gerarAte = (hoje) => mudarMes(hoje.slice(0, 7), 1)

// Contas que faltam criar: cada conta fixa ativa ganha uma conta por mês, do mês de início até
// gerarAte(hoje). `gerada_ate` ('AAAA-MM-01') guarda o último mês já criado: conta gerada e
// depois apagada de propósito não renasce.
export function contasFixasQueFaltam(recorrencias, lancamentos, hoje) {
  const ate = gerarAte(hoje)
  const limite = mudarMes(hoje.slice(0, 7), -MESES_PARA_TRAS)
  const feitas = new Set(lancamentos.filter((l) => l.recorrencia_id).map((l) => `${l.recorrencia_id}|${l.vencimento.slice(0, 7)}`))
  const novas = []
  for (const r of recorrencias) {
    if (!r.ativa) continue
    const depoisDaUltima = r.gerada_ate ? mudarMes(r.gerada_ate.slice(0, 7), 1) : '0000-00'
    let mes = [r.inicio.slice(0, 7), limite, depoisDaUltima].sort().at(-1)
    for (; mes <= ate; mes = mudarMes(mes, 1)) {
      const vencimento = vencimentoNoMes(r.dia, mes)
      if (vencimento < r.inicio || (r.fim && vencimento > r.fim)) continue
      if (feitas.has(`${r.id}|${mes}`)) continue
      novas.push({
        tipo: r.tipo, descricao: r.descricao, valor: r.valor, vencimento,
        categoria_id: r.categoria_id, centro_id: r.centro_id, contato_id: r.contato_id, recorrencia_id: r.id,
      })
    }
  }
  return novas
}

// Até que mês marcar cada conta fixa como já criada, depois de criar as que faltavam ({ id, gerada_ate }).
// Só marca o que de fato foi coberto: a desativada fica como está, a que ainda não começou também, e a
// que termina antes do mês que vem fica marcada só até o fim dela. Assim, estender o fim depois cria os
// meses do meio, em vez de pulá-los.
export function marcasDeContasFixas(recorrencias, hoje) {
  const ate = gerarAte(hoje)
  const marcas = []
  for (const r of recorrencias) {
    if (!r.ativa || r.inicio.slice(0, 7) > ate) continue
    const fimMes = r.fim ? r.fim.slice(0, 7) : null
    const alvo = `${fimMes && fimMes < ate ? fimMes : ate}-01`
    if (!r.gerada_ate || r.gerada_ate < alvo) marcas.push({ id: r.id, gerada_ate: alvo })
  }
  return marcas
}
