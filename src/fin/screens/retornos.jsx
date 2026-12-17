// Lembretes de retorno a clientes, numa tabela agrupada: atrasados, hoje, esta semana e o resto.
// Junto vêm as "próximas ações" dos clientes em negociação (as mesmas que o Painel conta).
import { useState } from 'react'
import { Av, Busca, COR_ATRASADA, COR_ETAPA, Check, Grupo, Icon, Pill, SoMinhas, Topo, Vazio, useAviso } from '../components'
import { useDados } from '../lib/DadosContext'
import { concluirAcaoCliente, marcarRetorno } from '../lib/dados'
import { acoesDeClientes } from '../lib/painel'
import { rotuloData } from '../lib/datas'
import { ETAPAS } from '../lib/funil'
import { plural } from '../lib/formato'
import { abertas, agruparPorPrazo, ehDe, prazo } from '../lib/tarefas'
import { FichaCliente, FormRetorno } from './formularios'

const COR_GRUPO = { atrasada: COR_ATRASADA, hoje: '#FDAB3D', semana_toda: '#579BFC', depois: '#9AADBD', sem_data: '#C4C4C4', feita: '#00C875' }

export function Retornos() {
  const { dados, eu, hoje, soMinhas, recarregar } = useDados()
  const [verFeitos, setVerFeitos] = useState(false)
  const [busca, setBusca] = useState('')
  const [folha, setFolha] = useState(null)
  const [aviso, mostrar] = useAviso()

  const clienteDe = (r) => dados.clientes.find((c) => c.id === r.cliente_id)
  // Próxima ação do cliente vira uma linha a mais (sem responsável: cliente não tem dono).
  const acoes = acoesDeClientes(dados.clientes).map((a) => ({ id: `acao-${a.id}`, acao: true, titulo: a.titulo, data: a.data, cliente_id: a.id, feito: false }))
  let lista = [...(soMinhas ? dados.retornos.filter((r) => ehDe(r, eu)) : dados.retornos), ...acoes]
  const termo = busca.trim().toLowerCase()
  if (termo) lista = lista.filter((r) => [r.titulo, clienteDe(r)?.nome].some((x) => x?.toLowerCase().includes(termo)))
  const pendentes = abertas(lista)
  const atrasados = pendentes.filter((r) => prazo(r, hoje) === 'atrasada').length
  if (!verFeitos) lista = pendentes

  // Retorno usa as mesmas gavetas das tarefas; "próximos 3 dias" e "semana" juntos viram "Esta semana".
  const grupos = agruparPorPrazo(lista, hoje).reduce((acc, g) => {
    if (g.chave === 'proximos' || g.chave === 'semana') {
      const semana = acc.find((x) => x.chave === 'semana_toda')
      if (semana) semana.itens.push(...g.itens)
      else acc.push({ chave: 'semana_toda', nome: 'Esta semana', itens: [...g.itens] })
    } else acc.push({ ...g, nome: { atrasada: 'Atrasados', feita: 'Feitos', depois: 'Mais adiante', sem_data: 'Sem data' }[g.chave] ?? g.nome })
    return acc
  }, [])

  const marcar = async (r) => {
    const res = r.acao ? await concluirAcaoCliente(r.cliente_id) : await marcarRetorno(r.id, !r.feito)
    if (res.erro) { mostrar(res.erro); return }
    recarregar()
    mostrar(r.feito ? 'Retorno reaberto.' : 'Retorno feito.')
  }
  const fechar = () => setFolha(null)

  return (
    <>
      <Topo cor="#00A9A5" icone="retorno" titulo="Retornos"
        sub={`${plural(pendentes.length, 'retorno pendente', 'retornos pendentes')}${atrasados ? ` · ${atrasados} atrasado${atrasados > 1 ? 's' : ''}` : ''}${soMinhas ? ' · só os seus' : ''}`} />
      <div className="f-barra">
        <button className="f-btn f-prim" onClick={() => setFolha('novo')}><Icon nome="mais" tamanho={18} /> Novo retorno</button>
        <Busca valor={busca} onMudar={setBusca} texto="Buscar retorno ou cliente" />
        <span className="f-sep f-so-computador" />
        <SoMinhas rotulo="Só os meus" />
        <button className={`f-btn${verFeitos ? ' f-on' : ''}`} aria-pressed={verFeitos} onClick={() => setVerFeitos(!verFeitos)}>
          <Icon nome="ok" tamanho={14} /> Mostrar feitos
        </button>
      </div>
      <div className="f-conteudo">
        {grupos.length === 0 ? (
          <Vazio icone="retorno" titulo="Nenhum retorno pendente" texto='Agende um retorno, como "ligar para o cliente na quinta".'
            botao="+ Novo retorno" onBotao={() => setFolha('novo')} />
        ) : grupos.map((g) => (
          <Grupo key={g.chave} cor={COR_GRUPO[g.chave]} nome={g.nome} info={plural(g.itens.length, 'retorno', 'retornos')}
            cabecalho={['Retorno', 'Cliente', 'Etapa do cliente', 'Responsável', 'Data']}>
            {g.itens.map((r) => {
              const c = clienteDe(r)
              const p = prazo(r, hoje)
              return (
                <tr key={r.id} className={r.feito ? 'f-feita' : undefined}>
                  <td className="f-tit">
                    <span className="f-linha-tit">
                      <Check marcado={r.feito} onMudar={() => marcar(r)} rotulo={`Marcar "${r.titulo}" como ${r.feito ? 'não feito' : 'feito'}`} />
                      <button className="f-abrir" onClick={() => setFolha(r.acao ? { cliente: clienteDe(r) } : { retorno: r })} title={r.titulo}>{r.titulo}</button>
                      {r.acao && <small className="f-c-slate">próxima ação</small>}
                    </span>
                  </td>
                  <td className="f-esq">
                    {c ? <button className="f-abrir" style={{ fontWeight: 600 }} onClick={() => setFolha({ cliente: c })}>{c.nome}</button>
                      : <span className="f-c-slate">Cliente excluído</span>}
                  </td>
                  <td className="f-cel">{c && <Pill cor={COR_ETAPA[c.etapa]}>{ETAPAS.find((e) => e.chave === c.etapa)?.curto}</Pill>}</td>
                  <td>{r.acao ? <span className="f-c-slate">—</span> : <Av quem={r.responsavel} />}</td>
                  <td><span className={`f-data${p === 'atrasada' ? ' f-atrasada' : p === 'hoje' ? ' f-hoje' : ''}`}>{rotuloData(r.data, hoje)}</span></td>
                </tr>
              )
            })}
          </Grupo>
        ))}
      </div>
      {folha === 'novo' && <FormRetorno onFechar={fechar} aviso={mostrar} />}
      {folha?.retorno && <FormRetorno retorno={folha.retorno} onFechar={fechar} aviso={mostrar} />}
      {folha?.cliente && <FichaCliente cliente={folha.cliente} onFechar={fechar} aviso={mostrar} />}
      {aviso}
    </>
  )
}
