// QUEM RECEBE QUAL AVISO, E QUANDO. Regra pura: roda no Node (teste) e no "carteiro"
// do Supabase (supabase/functions/avisos), que importa uma cópia deste arquivo.
// Sem import de outros arquivos de propósito: a cópia precisa funcionar sozinha.
//
// Horários (de São Paulo), decididos com ela em 03/12/2026:
//   - Resumo da manhã: 7h.             - Tarefa com hora: 1 hora antes.
//   - Tarefa sem hora: véspera às 18h. - Atrasou: 8h do dia seguinte, num aviso só.
// Contas a pagar e a receber (desde 08/12/2026), para os dois sócios: véspera às 18h ("vence amanhã")
// e 8h do dia seguinte ao vencimento se ficou em aberto ("venceu"); o resumo da manhã conta as de hoje e as vencidas.
// O carteiro roda a cada 5 minutos; as janelas abaixo deixam ele recuperar um atraso
// (o resumo só até as 9h: depois disso "bom dia" já não faz sentido).

export const SOCIOS_AVISO = ['manu', 'henrique']

const H = (h) => h * 60
export const JANELAS = {
  resumo: [H(7), H(9)],
  vespera: [H(18), H(24)],
  atrasou: [H(8), H(12)],
}
const dentro = ([ini, fim], minutos) => minutos >= ini && minutos < fim

export function somarDia(iso, n) {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10)
}

const minutosDe = (hora) => {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + m
}

// Tarefa de "Os dois" avisa os dois sócios.
export const destinatarios = (responsavel) => (responsavel === 'ambos' ? SOCIOS_AVISO : [responsavel])

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

// Próprio (e não o de formato.js) porque este arquivo não importa nada: a cópia do carteiro roda sozinha.
const reaisFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
// Soma em centavos inteiros e escreve em reais.
const somaReais = (contas) => reaisFmt.format(contas.reduce((s, c) => s + Math.round(Number(c.valor) * 100), 0) / 100)

// Corpo do aviso de contas: "A pagar · R$ 1.200,00 · Aluguel" ou, com várias,
// "A pagar R$ 1.500,00 · a receber R$ 900,00 · Aluguel e mais 2".
function corpoContas(contas) {
  const pagar = contas.filter((c) => c.tipo === 'despesa')
  const receber = contas.filter((c) => c.tipo === 'receita')
  if (contas.length === 1) return `${pagar.length ? 'A pagar' : 'A receber'} · ${somaReais(contas)} · ${contas[0].descricao}`
  const partes = []
  if (pagar.length) partes.push(`A pagar ${somaReais(pagar)}`)
  if (receber.length) partes.push(`${partes.length ? 'a receber' : 'A receber'} ${somaReais(receber)}`)
  return `${partes.join(' · ')} · ${lista(contas.map((c) => c.descricao))}`
}

// "Pagar a equipe" | "Pagar a equipe e mais 2"
function lista(titulos) {
  return titulos.length === 1 ? titulos[0] : `${titulos[0]} e mais ${titulos.length - 1}`
}

// Os avisos que devem sair agora. `enviados` é o conjunto de chaves já mandadas:
// cada aviso tem chave própria, para nunca chegar duas vezes.
// `contas`: contas a pagar e a receber em aberto (sem pagamento).
export function planejarAvisos({ hoje, minutos, tarefas, retornos, obras, enviados, contas = [] }) {
  const avisos = []
  const amanha = somarDia(hoje, 1)
  const ontem = somarDia(hoje, -1)
  const abertas = tarefas.filter((t) => t.situacao !== 'feita')
  const pendentes = retornos.filter((r) => !r.feito)
  const nomeObra = (id) => obras.find((o) => o.id === id)?.nome ?? 'Geral / Escritório'
  const ja = (chave) => enviados.has(chave)
  const contasAbertas = contas.filter((c) => !c.pago_em)

  for (const socio of SOCIOS_AVISO) {
    const minhas = abertas.filter((t) => destinatarios(t.responsavel).includes(socio))
    const meusRetornos = pendentes.filter((r) => r.responsavel === socio)

    // Resumo da manhã (só se houver alguma coisa: dia vazio não acorda ninguém).
    const chaveResumo = `resumo:${socio}:${hoje}`
    if (dentro(JANELAS.resumo, minutos) && !ja(chaveResumo)) {
      const tHoje = minhas.filter((t) => t.data === hoje).length
      const rHoje = meusRetornos.filter((r) => r.data === hoje).length
      const atrasados = minhas.filter((t) => t.data < hoje).length + meusRetornos.filter((r) => r.data < hoje).length
      const cHoje = contasAbertas.filter((c) => c.vencimento === hoje).length
      const cVencidas = contasAbertas.filter((c) => c.vencimento < hoje).length
      if (tHoje + rHoje + atrasados + cHoje + cVencidas > 0) {
        const contasTxt = [cHoje && `${cHoje} ${cHoje === 1 ? 'vence' : 'vencem'} hoje`, cVencidas && plural(cVencidas, 'vencida', 'vencidas')].filter(Boolean)
        avisos.push({
          socio, chaves: [chaveResumo], tag: 'resumo',
          titulo: 'Bom dia! Seu dia no CRM',
          // Sem tarefa nem retorno, o resumo fala só das contas.
          corpo: [
            tHoje + rHoje + atrasados > 0 && `Hoje: ${plural(tHoje, 'tarefa', 'tarefas')} e ${plural(rHoje, 'retorno', 'retornos')}.`,
            atrasados && `Atrasados: ${atrasados}.`,
            contasTxt.length && `Contas: ${contasTxt.join(', ')}.`,
          ].filter(Boolean).join(' '),
        })
      }
    }

    // Tarefa com hora: 1 hora antes (cada uma no seu aviso). A de amanhã entra para
    // a tarefa da meia-noite ser avisada às 23h de hoje.
    for (const t of minhas) {
      if (!t.hora || (t.data !== hoje && t.data !== amanha)) continue
      const falta = minutosDe(t.hora) + (t.data === amanha ? H(24) : 0) - minutos
      const chave = `antes:${socio}:${t.id}:${t.data}T${t.hora}`
      if (falta > 0 && falta <= 60 && !ja(chave)) {
        avisos.push({ socio, chaves: [chave], tag: `antes-${t.id}`, titulo: `Às ${t.hora}: ${t.titulo}`, corpo: nomeObra(t.obra_id) })
      }
    }

    // Tarefa sem hora: na véspera, às 18h, todas juntas.
    if (dentro(JANELAS.vespera, minutos)) {
      const novas = minhas.filter((t) => !t.hora && t.data === amanha)
        .map((t) => ({ t, chave: `vespera:${socio}:${t.id}:${t.data}` })).filter(({ chave }) => !ja(chave))
      if (novas.length) {
        avisos.push({
          socio, chaves: novas.map((n) => n.chave), tag: 'vespera',
          titulo: novas.length === 1 ? 'Amanhã' : `Amanhã: ${novas.length} tarefas`,
          corpo: lista(novas.map((n) => n.t.titulo)),
        })
      }
    }

    // Atrasou: às 8h, um aviso só com as de ontem que ficaram abertas (as mais antigas já foram avisadas
    // no dia seguinte delas e continuam no resumo da manhã).
    if (dentro(JANELAS.atrasou, minutos)) {
      const novas = minhas.filter((t) => t.data === ontem)
        .map((t) => ({ t, chave: `atrasou:${socio}:${t.id}:${t.data}` })).filter(({ chave }) => !ja(chave))
      if (novas.length) {
        avisos.push({
          socio, chaves: novas.map((n) => n.chave), tag: 'atrasou',
          titulo: novas.length === 1 ? 'Tarefa atrasada' : `${novas.length} tarefas atrasadas`,
          corpo: lista(novas.map((n) => n.t.titulo)),
        })
      }
    }

    // Contas que vencem amanhã: na véspera, às 18h, num aviso só.
    if (dentro(JANELAS.vespera, minutos)) {
      const novas = contasAbertas.filter((c) => c.vencimento === amanha)
        .map((c) => ({ c, chave: `conta-vespera:${socio}:${c.id}:${c.vencimento}` })).filter(({ chave }) => !ja(chave))
      if (novas.length) {
        avisos.push({
          socio, chaves: novas.map((n) => n.chave), tag: 'conta-vespera',
          titulo: novas.length === 1 ? 'Conta vence amanhã' : `Amanhã vencem ${novas.length} contas`,
          corpo: corpoContas(novas.map((n) => n.c)),
        })
      }
    }

    // Conta que venceu ontem e não foi paga: às 8h, num aviso só (as mais antigas continuam no resumo).
    if (dentro(JANELAS.atrasou, minutos)) {
      const novas = contasAbertas.filter((c) => c.vencimento === ontem)
        .map((c) => ({ c, chave: `conta-venceu:${socio}:${c.id}:${c.vencimento}` })).filter(({ chave }) => !ja(chave))
      if (novas.length) {
        avisos.push({
          socio, chaves: novas.map((n) => n.chave), tag: 'conta-venceu',
          titulo: novas.length === 1 ? 'Conta vencida ontem' : `${novas.length} contas venceram ontem`,
          corpo: corpoContas(novas.map((n) => n.c)),
        })
      }
    }
  }
  return avisos
}
