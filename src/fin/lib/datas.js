// Datas em texto 'AAAA-MM-DD', sempre no fuso de quem usa.
// Nunca usar toISOString() para "hoje": ele vira UTC e, à noite no Brasil, pula para amanhã.

const doisDigitos = (n) => String(n).padStart(2, '0')

export function paraISO(d) {
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`
}

export function hojeISO(agora = new Date()) {
  return paraISO(agora)
}

// Meio-dia evita qualquer surpresa de horário de verão na conta de dias.
const meioDia = (iso) => new Date(`${iso}T12:00:00`)

export function somarDias(iso, dias) {
  const d = meioDia(iso)
  d.setDate(d.getDate() + dias)
  return paraISO(d)
}

// Quantos dias de `de` até `ate` (positivo se `ate` é depois).
export function diasEntre(de, ate) {
  return Math.round((meioDia(ate) - meioDia(de)) / 86400000)
}

// "hoje", "amanhã", "em 3 dias", "ontem", "há 4 dias".
export function quandoFalta(iso, hoje) {
  if (!iso) return 'sem data'
  const n = diasEntre(hoje, iso)
  if (n === 0) return 'hoje'
  if (n === 1) return 'amanhã'
  if (n > 1) return `em ${n} dias`
  if (n === -1) return 'ontem'
  return `há ${-n} dias`
}

export function ddmm(iso) {
  if (!iso) return '—'
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

export function dataBR(iso) {
  if (!iso) return '—'
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}

export function mesmoMes(iso, hoje) {
  return Boolean(iso) && iso.slice(0, 7) === hoje.slice(0, 7)
}

export function dataPorExtenso(iso) {
  const txt = meioDia(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

// Rótulo curto de data para tabelas: "Hoje", "Amanhã", "Ontem" ou "5 de dez".
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export function rotuloData(iso, hoje) {
  if (!iso) return '—'
  const n = diasEntre(hoje, iso)
  if (n === 0) return 'Hoje'
  if (n === 1) return 'Amanhã'
  if (n === -1) return 'Ontem'
  const [a, m, d] = iso.split('-')
  const txt = `${Number(d)} de ${MESES_CURTOS[Number(m) - 1]}`
  return a === hoje.slice(0, 4) ? txt : `${txt} de ${a}`
}

// Semanas do calendário de um mês ('AAAA-MM'), de domingo a sábado, com os dias de fora para completar.
export function semanasDoMes(mes) {
  const primeiro = `${mes}-01`
  let dia = somarDias(primeiro, -meioDia(primeiro).getDay())
  const semanas = []
  do {
    const semana = []
    for (let i = 0; i < 7; i++) { semana.push(dia); dia = somarDias(dia, 1) }
    semanas.push(semana)
  } while (dia.slice(0, 7) === mes)
  return semanas
}

// Mês seguinte ou anterior: mudarMes('2026-12', 1) → '2027-01'.
export function mudarMes(mes, n) {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1, 12)
  return paraISO(d).slice(0, 7)
}

export function nomeDoMes(mes) {
  const txt = meioDia(`${mes}-01`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

// Último dia de um mês ('AAAA-MM'): '2026-12' → '2026-12-31'; fevereiro de ano bissexto → 29.
export const ultimoDiaDoMes = (mes) => somarDias(`${mudarMes(mes, 1)}-01`, -1)

// Só o nome do mês, em minúscula: '2026-12' → 'dezembro'.
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const nomeSoDoMes = (mes) => MESES_LONGOS[Number(mes.slice(5, 7)) - 1]
