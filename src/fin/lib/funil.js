// Regras do funil de clientes. A lista de etapas aqui é idêntica ao CHECK do banco.
import { mesmoMes } from './datas.js'

// Funil de 3 etapas desde 08/12/2026 (migration funil_tres_etapas).
export const ETAPAS = [
  { chave: 'proposta', nome: 'Proposta enviada', curto: 'Proposta' },
  { chave: 'contrato', nome: 'Contrato fechado', curto: 'Fechado' },
  { chave: 'perdido', nome: 'Negócio perdido', curto: 'Perdido' },
]
// Etapas que saíram: só aparecem no histórico antigo, com o nome de antes.
const ETAPAS_ANTIGAS = [
  { chave: 'contato', nome: 'Primeiro contato' },
  { chave: 'viabilidade', nome: 'Estudo de viabilidade enviado' },
  { chave: 'visita', nome: 'Visita técnica' },
]

// Proposta enviada: o que ainda está em negociação.
export const ETAPAS_ABERTAS = ['proposta']
export const emAberto = (cliente) => ETAPAS_ABERTAS.includes(cliente.etapa)

export const nomeEtapa = (chave) => [...ETAPAS, ...ETAPAS_ANTIGAS].find((e) => e.chave === chave)?.nome ?? chave

export const TIPOS = [
  { chave: 'reforma', nome: 'Reforma' },
  { chave: 'construcao', nome: 'Construção' },
  { chave: 'ampliacao', nome: 'Ampliação' },
]

export const ORIGENS = [
  { chave: 'instagram', nome: 'Instagram' },
  { chave: 'bni', nome: 'BNI' },
  { chave: 'arquiteta', nome: 'Arquiteta parceira' },
  { chave: 'indicacao_cliente', nome: 'Indicação de cliente' },
  { chave: 'google', nome: 'Google' },
  { chave: 'site', nome: 'Site' },
]

export const MOTIVOS_PERDA = [
  { chave: 'preco', nome: 'Preço' },
  { chave: 'prazo', nome: 'Prazo' },
  { chave: 'desistiu', nome: 'Desistiu da obra' },
  { chave: 'outro_fornecedor', nome: 'Fechou com outro' },
  { chave: 'sem_retorno', nome: 'Parou de responder' },
  { chave: 'outro', nome: 'Outro motivo' },
]

// "Quem indicou" só existe para estas origens (nas outras o campo some).
export const ORIGENS_COM_INDICACAO = ['bni', 'arquiteta', 'indicacao_cliente']
export const pedeIndicacao = (origem) => ORIGENS_COM_INDICACAO.includes(origem)

const nomeDe = (lista) => (chave) => lista.find((i) => i.chave === chave)?.nome ?? '—'
export const nomeTipo = nomeDe(TIPOS)
export const nomeOrigem = nomeDe(ORIGENS)
export const nomeMotivo = nomeDe(MOTIVOS_PERDA)

const valor = (c) => Number(c.valor_estimado) || 0

// Soma de Proposta enviada.
export function valorEmNegociacao(clientes) {
  return clientes.filter((c) => ETAPAS_ABERTAS.includes(c.etapa)).reduce((s, c) => s + valor(c), 0)
}

// Contratos fechados no mês de `hoje`: quantidade e soma.
export function fechadosNoMes(clientes, hoje) {
  const doMes = clientes.filter((c) => c.etapa === 'contrato' && mesmoMes(c.fechado_em, hoje))
  return { quantidade: doMes.length, valor: doMes.reduce((s, c) => s + valor(c), 0) }
}

export function contagemPorEtapa(clientes) {
  return ETAPAS.map((e) => {
    const deles = clientes.filter((c) => c.etapa === e.chave)
    return { ...e, quantidade: deles.length, valor: deles.reduce((s, c) => s + valor(c), 0) }
  })
}

// De onde vêm os clientes que fecham: uma linha por origem, da que mais fecha para a que menos.
export function fechadosPorOrigem(clientes) {
  return ORIGENS
    .map((o) => {
      const deles = clientes.filter((c) => c.etapa === 'contrato' && c.origem === o.chave)
      return { ...o, quantidade: deles.length, valor: deles.reduce((s, c) => s + valor(c), 0) }
    })
    .filter((o) => o.quantidade > 0)
    .sort((a, b) => b.quantidade - a.quantidade || b.valor - a.valor)
}

// Mudar de etapa: devolve o cliente atualizado e a linha do histórico, ou um erro em português.
export function moverEtapa(cliente, para, hoje, motivo = null) {
  if (!ETAPAS.some((e) => e.chave === para)) return { erro: 'Etapa desconhecida.' }
  if (cliente.etapa === para) return { erro: 'O cliente já está nesta etapa.' }
  if (para === 'perdido' && !MOTIVOS_PERDA.some((m) => m.chave === motivo)) {
    return { erro: 'Escolha o motivo da perda.' }
  }
  const atualizado = {
    ...cliente,
    etapa: para,
    motivo_perda: para === 'perdido' ? motivo : null,
    // A data do contrato é a do dia em que o cartão chegou em "Contrato fechado".
    fechado_em: para === 'contrato' ? hoje : null,
  }
  const historico = { cliente_id: cliente.id, de: cliente.etapa, para, data: hoje, motivo_perda: atualizado.motivo_perda }
  return { cliente: atualizado, historico }
}
