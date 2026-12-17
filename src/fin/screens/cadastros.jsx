// Cadastros do financeiro: contas fixas, categorias, centros de custo e fornecedores/clientes.
import { useEffect, useState } from 'react'
import { Busca, COR_CADASTROS, COR_CONTATOS, COR_TIPO_CENTRO, COR_TIPO_LANCAMENTO, Campo, Escolha, Grupo, Icon, Topo, Vazio, useAviso } from '../components'
import { useDados } from '../lib/DadosContext'
import { NOMES_TIPO_CENTRO, TIPOS_CENTRO, TIPOS_LANCAMENTO, nomeCentro, somarValores } from '../lib/financeiro'
import { dataBR } from '../lib/datas'
import { reais } from '../lib/formato'
import { tipoDaContaFixa } from '../lib/parcelas'
import { FormCategoria, FormCentro, FormContaFixa, FormContato } from './formularios-fin'
import { buscarPix, salvarPix } from '../../lib/dados'
import { TIPOS_CHAVE } from '../../lib/pix'

const ABAS = [
  { chave: 'fixas', nome: 'Contas fixas', novo: 'Nova conta fixa' },
  { chave: 'categorias', nome: 'Categorias', novo: 'Nova categoria' },
  { chave: 'centros', nome: 'Centros de custo', novo: 'Novo centro de custo' },
  { chave: 'contatos', nome: 'Fornecedores e clientes', novo: 'Novo fornecedor ou cliente' },
  { chave: 'pix', nome: 'Pix' },
]
const porNome = (a, b) => a.nome.localeCompare(b.nome)

export function Cadastros() {
  const { dados } = useDados()
  const [aba, setAba] = useState('fixas')
  const [busca, setBusca] = useState('')
  const [folha, setFolha] = useState(null)
  const [aviso, mostrar] = useAviso()
  const atual = ABAS.find((a) => a.chave === aba)
  const termo = busca.trim().toLowerCase()
  const bate = (...textos) => !termo || textos.some((t) => (t ?? '').toLowerCase().includes(termo))
  const usos = (campo, id) => dados.lancamentos.filter((l) => l[campo] === id).length
  const nome = (tabela, id) => dados[tabela].find((x) => x.id === id)
  const fechar = () => setFolha(null)
  const props = { onFechar: fechar, aviso: mostrar }
  const abrir = (o) => () => setFolha(o)
  const escondida = (ativo) => (ativo ? null : <small className="f-c-slate"> · escondida</small>)

  let corpo
  if (aba === 'pix') {
    corpo = <PixDaEmpresa aviso={mostrar} />
  } else if (aba === 'fixas') {
    const lista = dados.recorrencias.filter((r) => bate(r.descricao)).sort((a, b) => a.dia - b.dia || a.descricao.localeCompare(b.descricao))
    corpo = lista.length === 0
      ? <Vazio icone="repetir" titulo="Nenhuma conta fixa" texto="Cadastre o que se repete todo mês (contador, internet, seguro, parcela do carro). O app cria a conta de cada mês sozinho." botao="+ Nova conta fixa" onBotao={abrir('nova')} />
      : porTipo(lista, (tipo, itens) => (
        <Grupo key={tipo} cor={COR_TIPO_LANCAMENTO[tipo]} nome={tipo === 'despesa' ? 'Despesas fixas' : 'Receitas fixas'}
          info={`${itens.length} · ${reais(somarValores(itens))} por mês`}
          cabecalho={['Descrição', 'Valor', 'Tipo', 'Todo dia', 'Categoria', 'Centro de custo', 'Período']}>
          {itens.map((r) => (
            <tr key={r.id}>
              <td className="f-tit"><button className="f-abrir" onClick={abrir({ fixa: r })}>{r.descricao}</button></td>
              <td className="f-valor">{reais(r.valor)}</td>
              <td className="f-c-slate">{r.tipo === 'despesa' ? tipoDaContaFixa(r) : (r.parcelas ? 'Parcelada' : 'Recorrente')}</td>
              <td>{r.dia}</td>
              <td className="f-esq f-c-slate">{nome('categorias', r.categoria_id)?.nome ?? '—'}</td>
              <td className="f-esq f-c-slate">{nomeCentro(nome('centros_custo', r.centro_id)) || '—'}</td>
              <td className="f-c-slate">{r.fim ? `até ${dataBR(r.fim)}` : `desde ${dataBR(r.inicio)}`}</td>
            </tr>
          ))}
        </Grupo>
      ))
  } else if (aba === 'categorias') {
    const lista = dados.categorias.filter((c) => bate(c.nome)).sort(porNome)
    corpo = porTipo(lista, (tipo, itens) => (
      <Grupo key={tipo} cor={COR_TIPO_LANCAMENTO[tipo]} nome={tipo === 'despesa' ? 'Categorias de despesa' : 'Categorias de receita'} info={String(itens.length)}
        cabecalho={['Nome', 'Contas']}>
        {itens.map((c) => (
          <tr key={c.id}>
            <td className="f-tit"><button className="f-abrir" onClick={abrir({ categoria: c })}>{c.nome}</button>{escondida(c.ativa)}</td>
            <td>{usos('categoria_id', c.id)}</td>
          </tr>
        ))}
      </Grupo>
    ))
  } else if (aba === 'centros') {
    const lista = dados.centros_custo.filter((c) => bate(c.nome)).sort(porNome)
    corpo = TIPOS_CENTRO.map((t) => {
      const itens = lista.filter((c) => c.tipo === t)
      if (!itens.length) return null
      return (
        <Grupo key={t} cor={COR_TIPO_CENTRO[t]} nome={NOMES_TIPO_CENTRO[t]} info={String(itens.length)}
          cabecalho={t === 'obra' ? ['Nome', 'Obra do app', 'Contas'] : ['Nome', 'Contas']}>
          {itens.map((c) => (
            <tr key={c.id}>
              <td className="f-tit"><button className="f-abrir" onClick={abrir({ centro: c })}>{c.nome}</button>{escondida(c.ativo)}</td>
              {t === 'obra' && <td className="f-esq">{nome('obras', c.obra_id)?.nome ?? <span className="f-c-red">não ligada</span>}</td>}
              <td>{usos('centro_id', c.id)}</td>
            </tr>
          ))}
        </Grupo>
      )
    })
  } else {
    const lista = dados.contatos.filter((c) => bate(c.nome, c.telefone)).sort(porNome)
    corpo = lista.length === 0
      ? <Vazio icone="pessoa" titulo="Ninguém cadastrado" texto="Fornecedores e clientes também podem ser cadastrados na hora, dentro da conta." botao="+ Novo fornecedor ou cliente" onBotao={abrir('nova')} />
      : (
        <Grupo cor={COR_CONTATOS} nome="Fornecedores e clientes" info={String(lista.length)} cabecalho={['Nome', 'Telefone', 'Contas']}>
          {lista.map((c) => (
            <tr key={c.id}>
              <td className="f-tit"><button className="f-abrir" onClick={abrir({ contato: c })}>{c.nome}</button></td>
              <td className="f-c-slate">{c.telefone || '—'}</td>
              <td>{usos('contato_id', c.id)}</td>
            </tr>
          ))}
        </Grupo>
      )
  }

  return (
    <>
      <Topo cor={COR_CADASTROS} icone="cadastro" titulo="Cadastros" sub="Contas fixas e o que organiza as contas do financeiro"
        abas={ABAS} aba={aba} onAba={(a) => { setAba(a); setBusca('') }} />
      {atual.novo && (
        <div className="f-barra">
          <button className="f-btn f-prim" onClick={abrir('nova')}><Icon nome="mais" tamanho={18} /> {atual.novo}</button>
          <Busca valor={busca} onMudar={setBusca} texto="Buscar" />
        </div>
      )}
      <div className="f-conteudo">{corpo}</div>
      {folha === 'nova' && aba === 'fixas' && <FormContaFixa {...props} />}
      {folha === 'nova' && aba === 'categorias' && <FormCategoria {...props} />}
      {folha === 'nova' && aba === 'centros' && <FormCentro {...props} />}
      {folha === 'nova' && aba === 'contatos' && <FormContato {...props} />}
      {folha?.fixa && <FormContaFixa fixa={folha.fixa} {...props} />}
      {folha?.categoria && <FormCategoria categoria={folha.categoria} {...props} />}
      {folha?.centro && <FormCentro centro={folha.centro} {...props} />}
      {folha?.contato && <FormContato contato={folha.contato} {...props} />}
      {aviso}
    </>
  )
}

// Um grupo por tipo (despesa, receita), só os que têm itens.
function porTipo(lista, desenhar) {
  return TIPOS_LANCAMENTO.map((t) => {
    const itens = lista.filter((x) => x.tipo === t)
    return itens.length ? desenhar(t, itens) : null
  })
}

// Pix da empresa (17/12/2026): a chave que aparece nas medições para o cliente pagar, de graça.
function PixDaEmpresa({ aviso }) {
  const [pix, setPix] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    buscarPix().then((r) => setPix(r.data ?? { tipo: 'cnpj', chave: '', nome: 'MPA BUILDING', cidade: 'CAMPINAS' }))
  }, [])
  if (!pix) return <p className="f-vazio-linha">Carregando…</p>
  const muda = (c) => (e) => setPix({ ...pix, [c]: e.target.value })
  const salvar = async (e) => {
    e.preventDefault()
    setErro(''); setSalvando(true)
    const r = await salvarPix(pix)
    setSalvando(false)
    if (r.erro) { setErro(r.erro); return }
    setPix(r.data); aviso('Chave Pix salva. Ela já aparece nas medições a receber.')
  }
  return (
    <section className="f-w mt-bloco f-pix">
      <h3>Chave Pix da empresa</h3>
      <p className="mt-explica">Aparece nas medições a receber, com QR Code e "Pix copia e cola" já com o valor. O cliente paga pelo app do banco, sem taxa.
        Quando o dinheiro cair, marque a medição como paga, como sempre.</p>
      <form className="f-form" onSubmit={salvar}>
        <Campo rotulo="Tipo da chave" cheio><Escolha rotulo="Tipo da chave" valor={pix.tipo ?? ''} onMudar={(v) => setPix({ ...pix, tipo: v })} opcoes={TIPOS_CHAVE} /></Campo>
        <Campo rotulo="Chave Pix" cheio><input className="f-ipt" value={pix.chave ?? ''} onChange={muda('chave')} placeholder="Ex.: o CNPJ da MPA" /></Campo>
        <Campo rotulo="Nome de quem recebe" dica="Como aparece no banco. Até 25 letras entram no Pix."><input className="f-ipt" value={pix.nome ?? ''} onChange={muda('nome')} /></Campo>
        <Campo rotulo="Cidade"><input className="f-ipt" value={pix.cidade ?? ''} onChange={muda('cidade')} /></Campo>
        {erro && <p className="f-erro-geral" role="alert">{erro}</p>}
        <div className="mt-salvar"><button className="f-btn f-prim" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar chave Pix'}</button></div>
      </form>
    </section>
  )
}
