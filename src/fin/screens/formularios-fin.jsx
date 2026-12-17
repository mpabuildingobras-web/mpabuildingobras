// Formulários do financeiro: conta a pagar/receber, conta fixa, os cadastros (categoria, centro de custo, contato) e o recibo.
import { useEffect, useState } from 'react'
import { Campo, Escolha, Folha, Icon } from '../components'
import { useDados } from '../lib/DadosContext'
import {
  excluirCategoria, excluirCentro, excluirConta, excluirContaFixa, excluirContato, excluirParcelas, salvarContaRepetida, tornarContaRepetida,
  lerAssinatura, salvarCategoria, salvarCentro, salvarConta, salvarContaFixa, salvarContato,
} from '../lib/dados'
import { NOMES_TIPO_CENTRO, TIPOS_CENTRO, acharContato, diaDoMes, nomeCentro } from '../lib/financeiro'
import { dataBR } from '../lib/datas'
import { mostrarValor, reais, valorDigitado } from '../lib/formato'
import { documentoParaSalvar, faltaNoRecibo, formatarDocumento, nomeDoArquivo, pdfDoRecibo } from '../lib/recibo'
import {
  MAX_PARCELAS, contaFixaDoLancamento, escolhasDeExclusao, faltaNaRepeticao, fixaDaConta, mensagemDoLancamento, numeroDaParcela,
  perguntaDeExclusao, podeEscolherRepeticao, repeticoesPara, repeteNoLancamento, resumoDaConversao, totalDasParcelas, vencimentoDaParcela,
} from '../lib/parcelas'
import { Acoes, useSalvar } from './formularios'

const NOVO = '__novo__'
const TIPOS_OPCOES = [{ chave: 'despesa', nome: 'A pagar (despesa)' }, { chave: 'receita', nome: 'A receber (receita)' }]
const vazio = (v) => v || null

// Campo de valor: digita do jeito de sempre ("1.251,95") e formata ao sair.
function CampoValor({ valor, onMudar }) {
  const [texto, setTexto] = useState(() => mostrarValor(valor))
  return (
    <input className="f-ipt" inputMode="decimal" value={texto} placeholder="Ex.: 1.250,00"
      onChange={(e) => { setTexto(e.target.value); onMudar(valorDigitado(e.target.value)) }}
      onBlur={() => setTexto(mostrarValor(valor))} />
  )
}

// Categoria do mesmo tipo da conta; a oculta só aparece se já é a da conta.
function SelCategoria({ tipo, valor, onMudar }) {
  const { dados } = useDados()
  const lista = dados.categorias.filter((c) => c.tipo === tipo && (c.ativa || c.id === valor)).sort((a, b) => a.nome.localeCompare(b.nome))
  return (
    <select className="f-ipt" value={valor ?? ''} onChange={(e) => onMudar(vazio(e.target.value))}>
      <option value="">Sem categoria</option>
      {lista.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
    </select>
  )
}

function SelCentro({ valor, onMudar }) {
  const { dados } = useDados()
  const lista = dados.centros_custo.filter((c) => c.ativo || c.id === valor)
  return (
    <select className="f-ipt" value={valor ?? ''} onChange={(e) => onMudar(vazio(e.target.value))}>
      <option value="">Sem centro de custo</option>
      {TIPOS_CENTRO.map((t) => {
        const doTipo = lista.filter((c) => c.tipo === t).sort((a, b) => a.nome.localeCompare(b.nome))
        return doTipo.length ? (
          <optgroup key={t} label={NOMES_TIPO_CENTRO[t]}>
            {doTipo.map((c) => <option key={c.id} value={c.id}>{nomeCentro(c)}</option>)}
          </optgroup>
        ) : null
      })}
    </select>
  )
}

// Conta bancária de onde sai o pagamento (só nas despesas; hoje só o SICOOB).
function SelContaBancaria({ valor, onMudar }) {
  const { dados } = useDados()
  return (
    <select className="f-ipt" value={valor ?? ''} onChange={(e) => onMudar(vazio(e.target.value))}>
      <option value="">Nenhuma</option>
      {dados.contas_bancarias.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
    </select>
  )
}

// Despesa diz a conta bancária; receita diz o cliente (quem pagou).
function CampoQuem({ dono, muda, novoNome, onNovoNome, cheio }) {
  if (dono.tipo === 'despesa') {
    return <Campo rotulo="Conta" cheio={cheio}><SelContaBancaria valor={dono.conta_id} onMudar={muda('conta_id')} /></Campo>
  }
  return (
    <Campo rotulo="Cliente" cheio={cheio}>
      <SelContato valor={dono.contato_id} onMudar={muda('contato_id')} novoNome={novoNome} onNovoNome={onNovoNome} rotulo="Cliente" />
    </Campo>
  )
}

// Cliente: escolhe da lista ou cadastra na hora, só com o nome.
function SelContato({ valor, onMudar, novoNome, onNovoNome, rotulo }) {
  const { dados } = useDados()
  const lista = [...dados.contatos].sort((a, b) => a.nome.localeCompare(b.nome))
  return (
    <>
      <select className="f-ipt" value={valor ?? ''} onChange={(e) => onMudar(vazio(e.target.value))}>
        <option value="">Nenhum</option>
        {lista.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        <option value={NOVO}>+ Cadastrar {rotulo.toLowerCase()} novo…</option>
      </select>
      {valor === NOVO && (
        <input className="f-ipt" value={novoNome} onChange={(e) => onNovoNome(e.target.value)} placeholder="Nome" aria-label={`Nome do ${rotulo.toLowerCase()} novo`} autoFocus />
      )}
    </>
  )
}

// Cadastra o contato novo antes de gravar a conta (nome repetido reaproveita o que já existe).
async function resolverContato(contatoId, novoNome, contatos) {
  if (contatoId !== NOVO) return { data: contatoId ?? null }
  if (!novoNome.trim()) return { erro: 'Escreva o nome do fornecedor ou cliente novo.' }
  const existe = acharContato(novoNome, contatos)
  if (existe) return { data: existe.id }
  const r = await salvarContato({ nome: novoNome })
  return r.erro ? r : { data: r.data.id }
}

// ---------- Conta a pagar / a receber ----------

export function FormConta({ conta, tipo, onFechar, aviso }) {
  const { dados, hoje } = useDados()
  const [c, setC] = useState(() => conta ?? {
    tipo, descricao: '', valor: '', vencimento: hoje, pago_em: null, categoria_id: null, centro_id: null, contato_id: null, observacao: '',
    conta_id: tipo === 'despesa' ? dados.contas_bancarias[0]?.id ?? null : null,
  })
  const [repeticao, setRepeticao] = useState('unica')
  const [parcelas, setParcelas] = useState('2')
  const [numero, setNumero] = useState('1') // qual parcela é a conta que já existe ("esta é a 3 de 10")
  const [novoNome, setNovoNome] = useState('')
  const [mais, setMais] = useState(() => Boolean(conta?.centro_id || conta?.observacao))
  const { ocupado, erro, salvar } = useSalvar(onFechar, aviso)
  const muda = (campo) => (v) => setC({ ...c, [campo]: v?.target ? v.target.value : v })
  const receita = c.tipo === 'receita'
  const nome = receita ? 'receita' : 'despesa'
  const repete = repeteNoLancamento(conta, repeticao)
  const converte = Boolean(conta) && repete // conta avulsa que já existe virando recorrente ou parcelada
  const n1 = converte ? numero : 1
  const pago = c.pago_em !== null
  const fixa = fixaDaConta(conta, dados.recorrencias)
  const parcela = numeroDaParcela(conta, fixa)

  const enviar = (e) => {
    e.preventDefault()
    salvar(async () => {
      const falta = faltaNaRepeticao(repete ? repeticao : 'unica', parcelas, n1)
      if (falta) return { erro: falta }
      const ct = await resolverContato(receita ? c.contato_id : null, novoNome, dados.contatos)
      if (ct.erro) return ct
      const pronta = { ...c, contato_id: ct.data }
      if (converte) return tornarContaRepetida(pronta, contaFixaDoLancamento(pronta, repeticao, parcelas, n1))
      if (repete) return salvarContaRepetida(contaFixaDoLancamento(pronta, repeticao, parcelas), c.pago_em)
      return salvarConta(pronta)
    }, mensagemDoLancamento({ conta, repeticao, parcelas, numero: n1, receita }))
  }
  // Conta de conta fixa pergunta o que excluir, como no Falcon; a avulsa só confirma.
  const escolhas = conta ? escolhasDeExclusao(conta, fixa) : null
  const excluir = (modo) => (escolhas
    ? salvar(() => excluirParcelas(conta, modo), modo === 'esta' ? 'Conta excluída.' : 'Contas excluídas.')
    : salvar(() => excluirConta(c.id), 'Conta excluída.'))

  const n = Number(parcelas)
  const resumoParcelas = !faltaNaRepeticao('parcelada', parcelas) && Number(c.valor) > 0
    ? `${n} parcelas de ${reais(c.valor)} (total ${reais(totalDasParcelas(c.valor, n))}), de ${dataBR(c.vencimento)} a ${dataBR(vencimentoDaParcela(c.vencimento, n))}.`
    : `Cada parcela vence todo dia ${diaDoMes(c.vencimento) ?? '—'}. O valor acima é o de cada parcela.`

  return (
    <Folha titulo={conta ? c.descricao : `Nova ${nome}`} onFechar={onFechar} largo>
      <form className="f-form" onSubmit={enviar}>
        <div className="f-ficha-grade">
          <Campo rotulo="Descrição" cheio>
            <input className="f-ipt" value={c.descricao} onChange={muda('descricao')} placeholder={`Informe a descrição da ${nome}`} autoFocus={!conta} />
          </Campo>
          <Campo rotulo="Categoria"><SelCategoria tipo={c.tipo} valor={c.categoria_id} onMudar={muda('categoria_id')} /></Campo>
          <CampoQuem dono={c} muda={muda} novoNome={novoNome} onNovoNome={setNovoNome} />
          <Campo rotulo="Vencimento"><input className="f-ipt" type="date" value={c.vencimento ?? ''} onChange={muda('vencimento')} /></Campo>
          <Campo rotulo={receita ? 'Valor a receber' : 'Valor a pagar'}><CampoValor valor={c.valor} onMudar={muda('valor')} /></Campo>

          {podeEscolherRepeticao(conta) && (
            <Campo rotulo="Repetição" cheio dica={converte ? resumoDaConversao(c, repeticao, parcelas, numero)
              : repeticao === 'fixa'
                ? `Custo fixo da empresa: repete todo dia ${diaDoMes(c.vencimento) ?? '—'} e entra em Metas e caixa.`
                : repeticao === 'recorrente'
                ? `Repete todo dia ${diaDoMes(c.vencimento) ?? '—'}, a partir deste vencimento, até você excluir ou pôr um fim em Cadastros › Contas fixas. Não entra no custo fixo de Metas.`
                : repeticao === 'parcelada' ? resumoParcelas : undefined}>
              <Escolha rotulo="Repetição" valor={repeticao} onMudar={setRepeticao} opcoes={repeticoesPara(c.tipo)} />
            </Campo>
          )}
          {converte && repeticao === 'parcelada' && (
            <Campo rotulo="Esta é a parcela">
              <input className="f-ipt" type="number" inputMode="numeric" min="1" max={parcelas || MAX_PARCELAS} value={numero} onChange={(e) => setNumero(e.target.value)} />
            </Campo>
          )}
          {repete && repeticao === 'parcelada' && (
            <Campo rotulo={converte ? 'De quantas parcelas' : 'Número de parcelas'}>
              <input className="f-ipt" type="number" inputMode="numeric" min="2" max={MAX_PARCELAS} value={parcelas} onChange={(e) => setParcelas(e.target.value)} />
            </Campo>
          )}
          {conta?.recorrencia_id && (
            <p className="f-campo-dica f-cheio" style={{ margin: 0 }}>
              {parcela ? `Parcela ${parcela.n} de ${parcela.total}.` : 'Esta conta é recorrente (conta fixa).'} Para mudar os próximos meses, edite em Cadastros › Contas fixas.
            </p>
          )}

          <div className="f-cartao-pago f-cheio">
            <div className="f-cp-topo">
              <span>
                <strong>{receita ? 'Já está recebido' : 'Já está pago'}</strong>
                <small>{repete && !conta ? 'Vale para a primeira parcela; as próximas nascem em aberto.' : converte ? 'Vale para esta conta; as próximas nascem em aberto.' : 'Registra a baixa junto com o lançamento.'}</small>
              </span>
              <button type="button" role="switch" aria-checked={pago} aria-label={receita ? 'Já está recebido' : 'Já está pago'}
                className={`f-interruptor${pago ? ' f-on' : ''}`} onClick={() => setC({ ...c, pago_em: pago ? null : (conta?.pago_em || hoje) })} />
            </div>
            {pago && (
              <Campo rotulo={receita ? 'Recebido em' : 'Pago em'}>
                <input className="f-ipt" type="date" value={c.pago_em ?? ''} onChange={muda('pago_em')} />
              </Campo>
            )}
          </div>

          <div className="f-mais-info f-cheio">
            <button type="button" className="f-mi-topo" aria-expanded={mais} onClick={() => setMais(!mais)}>
              <span><strong>Mais informações</strong><small>Centro de custo e observação</small></span>
              <span className={`f-mi-seta${mais ? ' f-aberta' : ''}`}><Icon nome="abaixo" tamanho={18} /></span>
            </button>
            {mais && (
              <div className="f-ficha-grade">
                <Campo rotulo="Centro de custo"><SelCentro valor={c.centro_id} onMudar={muda('centro_id')} /></Campo>
                {(!repete || conta) && <Campo rotulo="Observação" cheio><textarea className="f-ipt" value={c.observacao ?? ''} onChange={muda('observacao')} /></Campo>}
                {repete && !conta && (
                  <p className="f-campo-dica f-cheio" style={{ margin: 0 }}>
                    {c.observacao?.trim() ? 'A observação que você escreveu não é guardada: conta que se repete não tem observação.' : 'Conta que se repete não tem observação.'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
        {erro && <p className="f-erro-geral">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} onExcluir={conta ? excluir : null} pergunta={conta ? perguntaDeExclusao(conta, fixa) : undefined} escolhas={escolhas}
          textoSalvar={`Salvar ${nome}`} />
      </form>
    </Folha>
  )
}

// ---------- Conta fixa ----------

export function FormContaFixa({ fixa, onFechar, aviso }) {
  const { dados, hoje } = useDados()
  const [f, setF] = useState(() => fixa ?? {
    tipo: 'despesa', descricao: '', valor: '', dia: diaDoMes(hoje), inicio: hoje, fim: null, categoria_id: null, centro_id: null, contato_id: null,
    conta_id: dados.contas_bancarias[0]?.id ?? null, custo_fixo: true,
  })
  const [novoNome, setNovoNome] = useState('')
  const { ocupado, erro, salvar } = useSalvar(onFechar, aviso)
  const muda = (campo) => (v) => setF({ ...f, [campo]: v?.target ? v.target.value : v })

  const enviar = (e) => {
    e.preventDefault()
    salvar(async () => {
      const ct = await resolverContato(f.tipo === 'receita' ? f.contato_id : null, novoNome, dados.contatos)
      if (ct.erro) return ct
      return salvarContaFixa({ ...f, dia: Number(f.dia), fim: f.fim || null, contato_id: ct.data })
    }, fixa ? 'Conta fixa salva.' : 'Conta fixa criada.')
  }
  const perguntaExcluir = `Excluir a conta fixa "${f.descricao}"? As contas dela ainda em aberto, de hoje em diante, também saem. As pagas ficam.`
  const excluir = () => salvar(() => excluirContaFixa(f.id), 'Conta fixa excluída.')

  return (
    <Folha titulo={fixa ? f.descricao : 'Nova conta fixa'} onFechar={onFechar} largo>
      <form className="f-form" onSubmit={enviar}>
        <div className="f-ficha-grade">
          {!fixa && (
            <Campo rotulo="Tipo" cheio>
              <Escolha rotulo="Tipo" opcoes={TIPOS_OPCOES} valor={f.tipo} onMudar={(v) => setF({ ...f, tipo: v, categoria_id: null, contato_id: null, conta_id: v === 'despesa' ? dados.contas_bancarias[0]?.id ?? null : null })} />
            </Campo>
          )}
          <Campo rotulo="Descrição" cheio><input className="f-ipt" value={f.descricao} onChange={muda('descricao')} placeholder="Ex.: Contabilidade" autoFocus={!fixa} /></Campo>
          <Campo rotulo="Valor"><CampoValor valor={f.valor} onMudar={muda('valor')} /></Campo>
          <Campo rotulo="Vence todo dia" dica="Dia 31 em mês curto cai no último dia.">
            <input className="f-ipt" type="number" min="1" max="31" inputMode="numeric" value={f.dia} onChange={muda('dia')} />
          </Campo>
          <Campo rotulo="Começa em"><input className="f-ipt" type="date" value={f.inicio ?? ''} onChange={muda('inicio')} /></Campo>
          <Campo rotulo="Termina em" dica="Vazio = sem data para acabar.">
            <input className="f-ipt" type="date" value={f.fim ?? ''} onChange={muda('fim')} />
          </Campo>
          <Campo rotulo="Categoria"><SelCategoria tipo={f.tipo} valor={f.categoria_id} onMudar={muda('categoria_id')} /></Campo>
          <Campo rotulo="Centro de custo"><SelCentro valor={f.centro_id} onMudar={muda('centro_id')} /></Campo>
          <CampoQuem dono={f} muda={muda} novoNome={novoNome} onNovoNome={setNovoNome} cheio />
          {f.tipo === 'despesa' && !f.parcelas && (
            <Campo rotulo="Tipo de despesa" cheio dica={f.custo_fixo ? 'Custo fixo da empresa: entra em Metas e caixa.' : 'Repete todo mês, mas não entra no custo fixo de Metas.'}>
              <Escolha rotulo="Tipo de despesa" valor={f.custo_fixo ? 'fixa' : 'recorrente'} onMudar={(v) => setF({ ...f, custo_fixo: v === 'fixa' })}
                opcoes={[{ chave: 'fixa', nome: 'Despesa fixa' }, { chave: 'recorrente', nome: 'Recorrente' }]} />
            </Campo>
          )}
          {fixa && <p className="f-campo-dica f-cheio" style={{ margin: 0 }}>Ao salvar, as contas dela ainda em aberto, de hoje em diante, ficam com a descrição, o valor e os cadastros novos.</p>}
        </div>
        {erro && <p className="f-erro-geral">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} onExcluir={fixa ? excluir : null} pergunta={perguntaExcluir} />
      </form>
    </Folha>
  )
}

// ---------- Cadastros ----------

const ATIVO_OPCOES = [{ chave: 'sim', nome: 'Aparece nas listas' }, { chave: 'nao', nome: 'Escondida' }]

export function FormCategoria({ categoria, tipo = 'despesa', onFechar, aviso }) {
  const [c, setC] = useState(() => categoria ?? { nome: '', tipo, ativa: true })
  const { ocupado, erro, salvar } = useSalvar(onFechar, aviso)
  const enviar = (e) => { e.preventDefault(); salvar(() => salvarCategoria(c), categoria ? 'Categoria salva.' : 'Categoria criada.') }
  const perguntaExcluir = `Excluir a categoria "${c.nome}"? As contas dela ficam sem categoria. Para só tirar da lista, escolha "Escondida".`
  const excluir = () => salvar(() => excluirCategoria(c.id), 'Categoria excluída.')
  return (
    <Folha titulo={categoria ? c.nome : 'Nova categoria'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="Nome"><input className="f-ipt" value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} autoFocus={!categoria} /></Campo>
        <Campo rotulo="Tipo"><Escolha rotulo="Tipo" opcoes={TIPOS_OPCOES} valor={c.tipo} onMudar={(v) => setC({ ...c, tipo: v })} /></Campo>
        {categoria && (
          <Campo rotulo="Na lista"><Escolha rotulo="Na lista" opcoes={ATIVO_OPCOES} valor={c.ativa ? 'sim' : 'nao'} onMudar={(v) => setC({ ...c, ativa: v === 'sim' })} /></Campo>
        )}
        {erro && <p className="f-erro-geral">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} onExcluir={categoria ? excluir : null} pergunta={perguntaExcluir} />
      </form>
    </Folha>
  )
}

export function FormCentro({ centro, onFechar, aviso }) {
  const { dados } = useDados()
  const [c, setC] = useState(() => centro ?? { nome: '', tipo: 'obra', obra_id: null, ativo: true })
  const [obraSel, setObraSel] = useState(c.obra_id ?? '')
  const { ocupado, erro, salvar } = useSalvar(onFechar, aviso)
  const enviar = (e) => {
    e.preventDefault()
    salvar(async () => {
      const obraId = obraSel || null
      return salvarCentro({ ...c, obra_id: obraId })
    }, centro ? 'Centro de custo salvo.' : 'Centro de custo criado.')
  }
  const perguntaExcluir = `Excluir o centro de custo "${c.nome}"? As contas dele ficam sem centro de custo. Para só tirar da lista, escolha "Escondida".`
  const excluir = () => salvar(() => excluirCentro(c.id), 'Centro de custo excluído.')
  return (
    <Folha titulo={centro ? nomeCentro(centro) : 'Novo centro de custo'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="Tipo">
          <Escolha rotulo="Tipo" valor={c.tipo} onMudar={(v) => setC({ ...c, tipo: v })}
            opcoes={TIPOS_CENTRO.map((t) => ({ chave: t, nome: NOMES_TIPO_CENTRO[t] }))} />
        </Campo>
        <Campo rotulo="Nome"><input className="f-ipt" value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} placeholder={c.tipo === 'veiculo' ? 'Ex.: Saveiro' : 'Ex.: nome da obra'} autoFocus={!centro} /></Campo>
        {c.tipo === 'obra' && (
          <Campo rotulo="Obra do app" dica="Liga as contas deste centro à obra (medições e pagamentos de prestador caem aqui).">
            <select className="f-ipt" value={obraSel} onChange={(e) => setObraSel(e.target.value)}>
              <option value="">Não ligar a nenhuma obra</option>
              {dados.obras.map((o) => <option key={o.id} value={o.id}>{o.codigo} · {o.nome}{o.situacao === 'concluida' ? ' (concluída)' : ''}</option>)}
            </select>
          </Campo>
        )}
        {centro && (
          <Campo rotulo="Na lista"><Escolha rotulo="Na lista" opcoes={ATIVO_OPCOES} valor={c.ativo ? 'sim' : 'nao'} onMudar={(v) => setC({ ...c, ativo: v === 'sim' })} /></Campo>
        )}
        {erro && <p className="f-erro-geral">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} onExcluir={centro ? excluir : null} pergunta={perguntaExcluir} />
      </form>
    </Folha>
  )
}

export function FormContato({ contato, onFechar, aviso }) {
  const [c, setC] = useState(() => contato ?? { nome: '', telefone: '', documento: '', observacao: '' })
  const { ocupado, erro, salvar } = useSalvar(onFechar, aviso)
  const muda = (campo) => (e) => setC({ ...c, [campo]: e.target.value })
  const enviar = (e) => { e.preventDefault(); salvar(() => salvarContato(c), contato ? 'Cadastro salvo.' : 'Cadastro criado.') }
  const perguntaExcluir = `Excluir "${c.nome}"? As contas ficam sem fornecedor/cliente.`
  const excluir = () => salvar(() => excluirContato(c.id), 'Cadastro excluído.')
  return (
    <Folha titulo={contato ? c.nome : 'Novo fornecedor ou cliente'} onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <Campo rotulo="Nome"><input className="f-ipt" value={c.nome} onChange={muda('nome')} autoFocus={!contato} /></Campo>
        <Campo rotulo="Telefone"><input className="f-ipt" type="tel" value={c.telefone ?? ''} onChange={muda('telefone')} /></Campo>
        <Campo rotulo="CPF ou CNPJ" dica="Vai no recibo de pagamento.">
          <input className="f-ipt" inputMode="numeric" value={c.documento ?? ''} onChange={muda('documento')}
            onBlur={() => setC({ ...c, documento: formatarDocumento(c.documento) })} placeholder="Só os números já basta" />
        </Campo>
        <Campo rotulo="Observação"><textarea className="f-ipt" value={c.observacao ?? ''} onChange={muda('observacao')} placeholder="Ex.: PIX, banco" /></Campo>
        {erro && <p className="f-erro-geral">{erro}</p>}
        <Acoes ocupado={ocupado} onCancelar={onFechar} onExcluir={contato ? excluir : null} pergunta={perguntaExcluir} />
      </form>
    </Folha>
  )
}

// ---------- Recibo de pagamento ----------

// Entrega o PDF. No celular abre o "Compartilhar" (salvar em Arquivos, mandar no WhatsApp ou para o site de
// assinatura), porque o app aberto pela Tela de Início do iPhone não baixa por link. No computador, baixa direto.
async function entregarArquivo(bytes, nome) {
  const arquivo = new File([bytes], nome, { type: 'application/pdf' })
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo] }) } catch (e) { if (e.name !== 'AbortError') throw e }
    return
  }
  const url = URL.createObjectURL(arquivo)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

// Recibo de uma conta a pagar já paga: confere nome, CPF/CNPJ e o "referente a", e entrega o PDF.
// O CPF/CNPJ digitado aqui fica salvo no cadastro do fornecedor, para o próximo recibo.
export function FormRecibo({ conta, onFechar, aviso }) {
  const { dados } = useDados()
  const quem = dados.contatos.find((ct) => ct.id === conta.contato_id)
  const centro = dados.centros_custo.find((ct) => ct.id === conta.centro_id)
  const [nome, setNome] = useState(quem?.nome ?? '')
  const [documento, setDocumento] = useState(quem?.documento ?? '')
  const [referente, setReferente] = useState(() => [conta.descricao, nomeCentro(centro)].filter(Boolean).join(' – '))
  const { ocupado, erro, setErro, salvar } = useSalvar(onFechar, aviso)
  // Assinatura da MPA: carrega ao abrir, para o PDF sair na hora do toque. undefined = carregando; null = sem assinatura.
  const [assinatura, setAssinatura] = useState(undefined)
  const [erroAssinatura, setErroAssinatura] = useState('')
  useEffect(() => {
    let vivo = true
    lerAssinatura().then((r) => {
      if (!vivo) return
      setAssinatura(r.data)
      if (r.erro) setErroAssinatura(r.erro)
    })
    return () => { vivo = false }
  }, [])

  const enviar = (e) => {
    e.preventDefault()
    const dadosRecibo = { conta, nome, documento, referente, assinatura }
    const falta = faltaNoRecibo(dadosRecibo)
    if (falta) { setErro(falta); return }
    // Entrega primeiro: no iPhone o "Compartilhar" só abre logo depois do toque, antes de qualquer espera.
    salvar(async () => {
      await entregarArquivo(pdfDoRecibo(dadosRecibo), nomeDoArquivo(nome, conta.pago_em))
      const contato = documentoParaSalvar(quem, documento)
      return contato ? salvarContato(contato) : {}
    }, 'Recibo pronto. É só mandar para assinatura.')
  }

  return (
    <Folha titulo="Recibo de pagamento" onFechar={onFechar}>
      <form className="f-form" onSubmit={enviar}>
        <p className="f-campo-dica" style={{ margin: 0 }}>{conta.descricao} · {reais(conta.valor)} · paga em {dataBR(conta.pago_em)}</p>
        {(erroAssinatura || assinatura === null) && (
          <p className="f-erro-geral" role="status">
            {erroAssinatura ? `Não deu para carregar a assinatura da MPA (${erroAssinatura}).` : 'A assinatura da MPA não está cadastrada.'} O recibo sai só com a linha para assinar.
          </p>
        )}
        <Campo rotulo="Quem recebeu"><input className="f-ipt" value={nome} onChange={(e) => setNome(e.target.value)} autoFocus={!nome} /></Campo>
        <Campo rotulo="CPF ou CNPJ" dica={quem ? 'Fica salvo no cadastro do fornecedor.' : undefined}>
          <input className="f-ipt" inputMode="numeric" value={documento} onChange={(e) => setDocumento(e.target.value)}
            onBlur={() => setDocumento(formatarDocumento(documento))} autoFocus={!!nome && !documento} />
        </Campo>
        <Campo rotulo="Referente a" dica="Entra no texto: “…recebi …, em (data), referente a (isto).”">
          <textarea className="f-ipt" value={referente} onChange={(e) => setReferente(e.target.value)} />
        </Campo>
        {erro && <p className="f-erro-geral">{erro}</p>}
        <Acoes ocupado={ocupado || assinatura === undefined} onCancelar={onFechar} textoSalvar="Gerar PDF" />
      </form>
    </Folha>
  )
}
