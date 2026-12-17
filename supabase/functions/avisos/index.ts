// CARTEIRO DOS AVISOS. O relógio do banco (pg_cron) chama esta função a cada 5 minutos.
// 1) Cria as contas fixas que faltam (regra em financeiro.js, a mesma do app), para elas
//    existirem e serem avisadas mesmo sem ninguém abrir o app.
// 2) Vê tarefas, retornos e contas em aberto, decide o que avisar (regras em avisos.js) e
//    manda a notificação para os celulares de cada sócio.
// avisos.js, financeiro.js e datas.js são CÓPIAS de src/fin/lib (tests/fin-avisos-copia.mjs confere).
// Veio do Gestão MPA antigo em 17/12/2026, igual: só mudaram os nomes das tabelas deste app
// (tarefas -> agenda, retornos -> com_retornos) e quem é cada sócio (profiles, perfil 'socio').
//
// Só aceita quem manda a senha certa no cabeçalho x-segredo (guardada no Vault do banco).
// Corpo {"teste":"manu"} manda um aviso de teste para aquela pessoa.
// Corpo {"ensaio":true} devolve os avisos que sairiam agora, sem gravar nada (nem contas fixas)
// e sem mandar nem marcar nenhum aviso (para conferir as regras com os dados de verdade). "minutos" escolhe a hora.
import webpush from 'npm:web-push@3.6.7'
import postgres from 'npm:postgres@3.4.5'
import { planejarAvisos } from './avisos.js'
import { contasFixasQueFaltam, marcasDeContasFixas } from './financeiro.js'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })

// Agora, no horário de São Paulo.
function agoraSP() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value]))
  return { hoje: `${p.year}-${p.month}-${p.day}`, minutos: Number(p.hour) * 60 + Number(p.minute) }
}

// Chaves do web push: geradas na primeira vez e guardadas no schema privado.
async function chaves() {
  const [c] = await sql`select publica, privada from privado.chaves_push where id = 1`
  if (c) return c
  const k = webpush.generateVAPIDKeys()
  await sql`insert into privado.chaves_push (id, publica, privada) values (1, ${k.publicKey}, ${k.privateKey}) on conflict (id) do nothing`
  const [nova] = await sql`select publica, privada from privado.chaves_push where id = 1`
  return nova
}

// Contas fixas: cria as contas do mês e do mês que vem que ainda não existem, igual ao app
// (carregarTudo em src/lib/dados.js). Os dois juntos não duplicam: o banco recusa a mesma conta fixa
// no mesmo vencimento. Cada conta só entra se, na hora de gravar, a conta fixa ainda existe e não está
// marcada como criada naquele mês (o app pode ter criado, e a sócia apagado, entre a leitura e aqui).
// A marca (gerada_ate) só é gravada depois das contas criadas, e nunca volta para trás.
async function criarContasFixas(hoje: string) {
  const recorrencias = await sql`
    select id, tipo, descricao, valor, dia, ativa, categoria_id, centro_id, contato_id,
      to_char(inicio, 'YYYY-MM-DD') as inicio, to_char(fim, 'YYYY-MM-DD') as fim, to_char(gerada_ate, 'YYYY-MM-DD') as gerada_ate
    from public.recorrencias where ativa`
  if (recorrencias.length === 0) return 0
  const lancamentos = await sql`
    select recorrencia_id, to_char(vencimento, 'YYYY-MM-DD') as vencimento
    from public.lancamentos where recorrencia_id is not null and vencimento >= ${hoje}::date - interval '13 months'`
  let criadas = 0
  for (const n of contasFixasQueFaltam(recorrencias, lancamentos, hoje)) {
    const r = await sql`
      insert into public.lancamentos (tipo, descricao, valor, vencimento, categoria_id, centro_id, contato_id, recorrencia_id)
      select ${n.tipo}::text, ${n.descricao}::text, ${n.valor}::numeric, ${n.vencimento}::date,
        ${n.categoria_id}::uuid, ${n.centro_id}::uuid, ${n.contato_id}::uuid, ${n.recorrencia_id}::uuid
      where exists (
        select 1 from public.recorrencias r where r.id = ${n.recorrencia_id}::uuid
          and (r.gerada_ate is null or r.gerada_ate < date_trunc('month', ${n.vencimento}::date)))
      on conflict (recorrencia_id, vencimento) do nothing
      returning id`
    criadas += r.length
  }
  for (const m of marcasDeContasFixas(recorrencias, hoje)) {
    await sql`update public.recorrencias set gerada_ate = ${m.gerada_ate}
      where id = ${m.id} and (gerada_ate is null or gerada_ate < ${m.gerada_ate})`
  }
  return criadas
}

const resposta = (dados: unknown, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  const [segredo] = await sql`select decrypted_secret as valor from vault.decrypted_secrets where name = 'obras_avisos_segredo'`
  const recebido = req.headers.get('x-segredo') ?? ''
  if (!segredo?.valor || recebido !== segredo.valor) return resposta({ erro: 'não autorizado' }, 401)

  const corpo = await req.json().catch(() => ({}))
  const k = await chaves()
  webpush.setVapidDetails('https://mpa-gestao-de-obra.vercel.app', k.publica, k.privada)

  let avisos
  let contasCriadas = 0
  if (corpo.teste && !corpo.ensaio) {
    avisos = [{ socio: corpo.teste, chaves: [], tag: 'teste', titulo: 'Teste do Gestão MPA', corpo: 'As notificações estão funcionando neste celular.' }]
  } else {
    const agora = agoraSP()
    const hoje = agora.hoje
    // No ensaio dá para escolher a hora ({"ensaio":true,"minutos":1080} = 18h).
    const minutos = corpo.ensaio && Number.isFinite(corpo.minutos) ? corpo.minutos : agora.minutos
    // Se der erro aqui, os avisos saem do mesmo jeito; a criação tenta de novo em 5 minutos.
    // O ensaio não grava nada: nem contas fixas, nem avisos.
    if (!corpo.ensaio) {
      try { contasCriadas = await criarContasFixas(hoje) } catch (e) { console.error('contas fixas', e) }
    }
    const tarefas = await sql`
      select id, titulo, obra_id, responsavel, to_char(data, 'YYYY-MM-DD') as data, hora, situacao
      from public.agenda where situacao <> 'feita' and data <= ${hoje}::date + 1`
    const retornos = await sql`
      select id, responsavel, to_char(data, 'YYYY-MM-DD') as data, feito
      from public.com_retornos where not feito and data <= ${hoje}::date`
    const obras = await sql`select id, nome from public.obras where not demonstracao`
    const contas = await sql`
      select id, tipo, descricao, valor, to_char(vencimento, 'YYYY-MM-DD') as vencimento, pago_em
      from public.lancamentos where pago_em is null and vencimento <= ${hoje}::date + 1`
    const enviados = new Set((await sql`select chave from privado.avisos_enviados`).map((e) => e.chave))
    avisos = planejarAvisos({ hoje, minutos, tarefas, retornos, obras, enviados, contas })
    if (corpo.ensaio) return resposta({ ensaio: true, hoje, minutos, contasCriadas, avisos })
    // Limpeza: registro de aviso com mais de um ano não serve para mais nada.
    await sql`delete from privado.avisos_enviados where created_at < now() - interval '400 days'`
  }

  const inscricoes = await sql`
    select i.id, i.endpoint, i.p256dh, i.auth,
      case when p.nome ilike 'henrique%' then 'henrique' else 'manu' end as socio
    from public.inscricoes_push i join public.profiles p on p.id = i.user_id
    where p.perfil = 'socio' and p.situacao = 'ativo'`

  let enviados = 0
  let falhas = 0
  for (const aviso of avisos) {
    const celulares = inscricoes.filter((x) => x.socio === aviso.socio)
    // Sem celular ligado, não marca: o aviso fica para quando ele ligar (dentro da janela).
    if (celulares.length === 0) continue
    // Marca antes de mandar: se dois carteiros rodarem juntos, só um consegue marcar.
    if (aviso.chaves.length) {
      const marcadas = await sql`
        insert into privado.avisos_enviados ${sql(aviso.chaves.map((chave: string) => ({ chave })))}
        on conflict (chave) do nothing returning chave`
      if (marcadas.length === 0) continue
    }
    const mensagem = JSON.stringify({ titulo: aviso.titulo, corpo: aviso.corpo, tag: aviso.tag, url: '/' })
    let chegou = false
    let passageira = false
    for (const i of celulares) {
      try {
        // 10 s no máximo: serviço travado não pode segurar o carteiro até ele ser derrubado.
        await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, mensagem, { TTL: 6 * 3600, urgency: 'high', timeout: 10000 })
        enviados++
        chegou = true
      } catch (e) {
        falhas++
        // 404/410: o celular desinstalou ou desligou as notificações. Sai da lista.
        if (e?.statusCode === 404 || e?.statusCode === 410) await sql`delete from public.inscricoes_push where id = ${i.id}`
        else console.error('falha ao enviar', e?.statusCode, e?.body)
        // Sem resposta, 429 ou 5xx: problema de rede ou do serviço, vale tentar de novo.
        if (!e?.statusCode || e.statusCode === 429 || e.statusCode >= 500) passageira = true
      }
    }
    // Não chegou em nenhum celular por falha passageira (internet caiu, serviço da Apple/Google fora
    // do ar): desmarca, e o próximo carteiro (5 min depois) tenta de novo enquanto a janela do aviso durar.
    if (!chegou && passageira && aviso.chaves.length) {
      await sql`delete from privado.avisos_enviados where chave in ${sql(aviso.chaves)}`
    }
  }
  return resposta({ avisos: avisos.length, enviados, falhas, contasCriadas })
})
