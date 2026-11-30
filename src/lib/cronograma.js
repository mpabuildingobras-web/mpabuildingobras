// A cascata de prazos: o coração do Painel do dia e do Gantt.
// Regras em PRD-FRONTEND.md, "Regras de cálculo". Datas sempre 'AAAA-MM-DD'.
import { STATUS_DIARIO } from './diario.js'

// ---------- Dias úteis ----------
// Segunda a sexta, menos os feriados nacionais: a obra para (decidido com a sócia em 15/11/2026).
// Sábado só se trabalha quando combinado antes; esse dia entra pelo diário, sem mudar este cálculo.
// Carnaval e Corpus Christi são ponto facultativo, não feriado nacional: contam como dia útil.
// Feriado estadual e municipal ainda não entra.
const DIA = 864e5
const paraNum = (iso) => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d) }
const paraIso = (n) => new Date(n).toISOString().slice(0, 10)

const FERIADOS_FIXOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']

// Domingo de Páscoa (algoritmo de Meeus, calendário gregoriano). A Sexta-feira Santa é dois dias antes.
function pascoa(ano) {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return Date.UTC(ano, mes - 1, dia)
}

const feriadosDoAno = new Map()
export function feriadosNacionais(ano) {
  if (!feriadosDoAno.has(ano)) {
    feriadosDoAno.set(ano, new Set([...FERIADOS_FIXOS.map((md) => `${ano}-${md}`), paraIso(pascoa(ano) - 2 * DIA)]))
  }
  return feriadosDoAno.get(ano)
}
export const ehFeriado = (iso) => feriadosNacionais(Number(iso.slice(0, 4))).has(iso)

const util = (n) => {
  const s = new Date(n).getUTCDay()
  return s !== 0 && s !== 6 && !ehFeriado(paraIso(n))
}

export const ehDiaUtil = (iso) => util(paraNum(iso))

// Anda n dias úteis a partir de iso (n negativo volta). n = 0 devolve iso.
export function somarDiasUteis(iso, n) {
  let t = paraNum(iso)
  const passo = n < 0 ? -DIA : DIA
  let falta = Math.abs(n)
  while (falta > 0) { t += passo; if (util(t)) falta-- }
  return paraIso(t)
}

// Dias úteis de a até b: positivo se b vem depois. Conta os dias úteis em (a, b].
export function diasUteisEntre(a, b) {
  if (a === b) return 0
  const sinal = paraNum(b) > paraNum(a) ? 1 : -1
  let t = paraNum(a)
  const fim = paraNum(b)
  let n = 0
  while (t !== fim) { t += sinal * DIA; if (util(t)) n++ }
  return sinal * n
}

const proximoUtil = (iso) => (ehDiaUtil(iso) ? iso : somarDiasUteis(iso, 1))
const maior = (a, b) => (paraNum(a) >= paraNum(b) ? a : b)

// ---------- Ordem da cadeia ----------
// Devolve os ids em ordem (quem é pré-requisito vem antes). Ciclo → erro com os nomes.
export function ordenarCadeia(servicos) {
  const porId = new Map(servicos.map((s) => [s.id, s]))
  const estado = new Map()
  const ordem = []
  const visitar = (id, caminho) => {
    if (estado.get(id) === 'feito') return
    if (estado.get(id) === 'visitando') {
      const ciclo = [...caminho.slice(caminho.indexOf(id)), id].map((x) => porId.get(x)?.nome ?? x)
      throw new Error(`Ciclo de dependência: ${ciclo.join(' → ')}`)
    }
    estado.set(id, 'visitando')
    for (const dep of porId.get(id)?.deps ?? []) if (porId.has(dep)) visitar(dep, [...caminho, id])
    estado.set(id, 'feito')
    ordem.push(id)
  }
  for (const s of servicos) visitar(s.id, [])
  return ordem
}

// ---------- A cascata ----------
// servicos:  [{ id, nome, frente, duracao, deps: [ids], prevista, concluido_em?, inicio_planejado?, termino_planejado? }]
// As datas planejadas (preenchidas pela sócia na aba Datas) valem como o limite de cada etapa;
// sem elas, o limite sai da cadeia, contando de trás para frente a partir da entrega.
// execucoes: [{ servico_id, data, quantidade, status, concluiu? }]  (status = do diário; concluiu =
//            "Etapa concluída" marcada no diário: o dia do diário vira o término real)
// contam:    status de diário que valem para quem está vendo (sócio: Enviado+Aprovado; cliente: Aprovado)
export function calcularCascata({ servicos: lista, execucoes, obra, hoje, contam = statusQueContam('socio') }) {
  // Com início e término planejados, a duração da etapa é a que a sócia planejou (dias úteis
  // entre as duas datas), não a do cadastro do serviço: senão a previsão "atrasa" sozinha.
  const servicos = lista.map((s) => (s.inicio_planejado && s.termino_planejado ? { ...s, duracao: duracaoPlanejada(s) } : s))
  const ordem = ordenarCadeia(servicos)
  const porId = new Map(servicos.map((s) => [s.id, s]))
  const sucessores = new Map(servicos.map((s) => [s.id, []]))
  servicos.forEach((s) => (s.deps ?? []).forEach((d) => sucessores.get(d)?.push(s.id)))

  // Executado, início real e término real a partir dos lançamentos que contam.
  const real = new Map()
  for (const s of servicos) {
    const lanc = execucoes
      .filter((e) => e.servico_id === s.id && contam.includes(e.status) && (e.quantidade > 0 || e.concluiu))
      .sort((a, b) => a.data.localeCompare(b.data))
    let acum = 0
    let terminoReal = null
    for (const e of lanc) {
      acum += e.quantidade
      if (!terminoReal && (acum >= s.prevista || e.concluiu)) terminoReal = e.data
    }
    if (s.concluido_em) terminoReal = s.concluido_em
    real.set(s.id, {
      executado: acum,
      pct: terminoReal ? 1 : Math.min(1, s.prevista ? acum / s.prevista : 0),
      inicioReal: lanc[0]?.data ?? null,
      terminoReal,
    })
  }

  // De trás para frente: limites a partir da data de entrega.
  const limite = new Map()
  for (const id of [...ordem].reverse()) {
    const s = porId.get(id)
    const suc = sucessores.get(id)
    const lf = suc.length
      ? somarDiasUteis(suc.map((x) => limite.get(x).ls).sort()[0], -1)
      : proximoUtilAntes(obra.data_entrega)
    const lfFinal = s.termino_planejado ?? lf
    limite.set(id, { lf: lfFinal, ls: s.inicio_planejado ?? somarDiasUteis(lfFinal, -(s.duracao - 1)) })
  }

  // De frente para trás: previsão a partir de hoje e do que já foi feito.
  const prev = new Map()
  const hojeUtil = proximoUtil(hoje)
  for (const id of ordem) {
    const s = porId.get(id)
    const r = real.get(id)
    let inicio
    if (r.inicioReal) inicio = r.inicioReal
    else {
      if (s.inicio_planejado) {
        // Com datas planejadas, vale o plano da sócia (ela pode ter planejado etapas em paralelo).
        // Só empurra se uma etapa anterior estiver de fato atrasada em relação ao plano dela.
        const atrasadas = (s.deps ?? []).filter((d) => {
          const dep = porId.get(d)
          return !dep?.termino_planejado || paraNum(prev.get(d).termino) > paraNum(dep.termino_planejado)
        }).filter((d) => porId.get(d)?.termino_planejado)
        const empurrao = atrasadas.length ? somarDiasUteis(atrasadas.map((d) => prev.get(d).termino).sort().at(-1), 1) : null
        const plano = proximoUtil(s.inicio_planejado)
        inicio = maior(empurrao ? maior(plano, empurrao) : plano, hojeUtil)
      } else {
        const base = (s.deps ?? []).length
          ? somarDiasUteis(s.deps.map((d) => prev.get(d).termino).sort().at(-1), 1)
          : proximoUtil(obra.data_inicio)
        inicio = maior(base, hojeUtil)
      }
    }
    let termino
    if (r.terminoReal) termino = r.terminoReal
    else {
      const restante = Math.max(1, Math.ceil(s.duracao * (1 - r.pct) - 1e-9))
      termino = somarDiasUteis(maior(inicio, hojeUtil), restante - 1)
    }
    prev.set(id, { inicio, termino })
  }

  const linhas = servicos.map((s) => {
    const r = real.get(s.id)
    const l = limite.get(s.id)
    const p = prev.get(s.id)
    const concluido = !!r.terminoReal
    const folga = diasUteisEntre(p.termino, l.lf)
    const diasAtraso = !concluido && paraNum(hoje) > paraNum(l.lf) ? diasUteisEntre(l.lf, hoje) : 0
    const limitePassouSemComecar = !concluido && !r.inicioReal && paraNum(hoje) > paraNum(l.ls)
    const diasAteLimite = Math.max(1, diasUteisEntre(hoje, l.lf) + (ehDiaUtil(hoje) ? 1 : 0))
    const falta = Math.max(0, s.prevista - r.executado)
    const metaDia = concluido ? 0 : (diasAtraso > 0 ? falta : Math.ceil(falta / diasAteLimite))
    const situacao = concluido ? 'Concluído' : r.inicioReal ? 'Em andamento' : 'Não iniciado'
    const cor = concluido ? 'green'
      : diasAtraso > 0 || limitePassouSemComecar ? 'red'
      : folga <= 3 ? 'amber' : 'green'
    return {
      ...s, ...r, ...p,
      prazo: prazoDaEtapa({ planejado: s.termino_planejado, real: r.terminoReal, previsto: p.termino, hoje }),
      limiteTermino: l.lf, limiteProgramar: l.ls,
      folga, diasAtraso, limitePassouSemComecar, metaDia, situacao, cor, concluido,
    }
  })

  const previsao = linhas.map((x) => x.termino).sort().at(-1) ?? obra.data_entrega
  return {
    linhas,
    previsaoEntrega: previsao,
    diasAtrasoEntrega: Math.max(0, diasUteisEntre(obra.data_entrega, previsao)),
  }
}

// Dias úteis de trabalho entre o início e o término planejados, contando os dois.
export function duracaoPlanejada({ inicio_planejado: i, termino_planejado: t }) {
  if (!i || !t) return null
  return Math.max(1, diasUteisEntre(proximoUtil(i), t) + 1)
}

// Terminou (ou vai terminar) no prazo planejado? Conta em dias úteis.
// { situacao: 'No prazo' | 'Atrasado' | 'Antecipado' | 'Vai atrasar' | 'Sem data', dias, concluido }
export function prazoDaEtapa({ planejado, real, previsto, hoje }) {
  if (!planejado) return { situacao: 'Sem data', dias: 0, concluido: !!real }
  if (real) {
    const d = diasUteisEntre(planejado, real)
    return { situacao: d > 0 ? 'Atrasado' : d < 0 ? 'Antecipado' : 'No prazo', dias: Math.abs(d), concluido: true }
  }
  if (paraNum(hoje) > paraNum(planejado)) return { situacao: 'Atrasado', dias: diasUteisEntre(planejado, hoje), concluido: false }
  if (previsto && paraNum(previsto) > paraNum(planejado)) return { situacao: 'Vai atrasar', dias: diasUteisEntre(planejado, previsto), concluido: false }
  return { situacao: 'No prazo', dias: 0, concluido: false }
}

// O cronograma automático: cada etapa começa no dia útil seguinte ao fim da última de quem
// depende (a primeira, no início da obra) e dura a sua duração em dias úteis. Serve para
// preencher as datas planejadas, que a sócia depois ajusta. Devolve { id: { inicio, termino } }.
export function datasAutomaticas(servicos, obra) {
  const porId = new Map(servicos.map((s) => [s.id, s]))
  const datas = {}
  for (const id of ordenarCadeia(servicos)) {
    const s = porId.get(id)
    const deps = (s.deps ?? []).filter((d) => datas[d])
    const inicio = deps.length
      ? somarDiasUteis(deps.map((d) => datas[d].termino).sort().at(-1), 1)
      : proximoUtil(obra.data_inicio)
    datas[id] = { inicio, termino: somarDiasUteis(inicio, Math.max(1, s.duracao ?? 1) - 1) }
  }
  return datas
}

// Confere as datas de uma etapa antes de gravar. Devolve o texto do problema ou null.
export function problemaNasDatas({ inicio_planejado: i, termino_planejado: t, concluido_em: c }, hoje) {
  if (i && t && paraNum(t) < paraNum(i)) return 'O término vem antes do início.'
  if (c && paraNum(c) > paraNum(hoje)) return 'A conclusão não pode ser depois de hoje.'
  return null
}

// A entrega num sábado ou domingo vale como a sexta anterior.
function proximoUtilAntes(iso) {
  return ehDiaUtil(iso) ? iso : somarDiasUteis(iso, -1)
}

// Só serviço Normal entra na cadeia; o item percentual (Gestão de obra) acompanha os outros.
export const servicosDaCadeia = (servicos) => servicos.filter((s) => s.tipo === 'Normal')

// Quem só acompanha a obra (cliente e arquiteta) vê só o diário aprovado.
export const soAcompanha = (perfil) => perfil === 'cliente' || perfil === 'arquiteta'

// Quais diários contam para quem está vendo: quem só acompanha conta só o aprovado.
export const statusQueContam = (perfil) =>
  (soAcompanha(perfil) ? [STATUS_DIARIO.aprovado] : [STATUS_DIARIO.enviado, STATUS_DIARIO.aprovado])

// Ordem do Painel do dia: menor folga primeiro; empate, a data-limite mais cedo.
export function ordenarPorAtraso(linhas) {
  return [...linhas]
    .filter((l) => !l.concluido)
    .sort((a, b) => a.folga - b.folga || a.limiteProgramar.localeCompare(b.limiteProgramar))
}
