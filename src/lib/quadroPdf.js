// O PDF do quadro de concorrência: uma página pronta para imprimir (no celular ou no computador,
// "Salvar como PDF"). Cores da MPA: preto, branco e vermelho. Monta o HTML inteiro aqui, para a
// página não depender do resto do app.
import { montarQuadro } from './compras.js'

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const reais = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const qtd = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
const dataPorExtenso = (iso) => {
  const [a, m, d] = iso.split('-').map(Number)
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  return `${d} de ${meses[m - 1]} de ${a}`
}

export function htmlDoQuadro({ cotacao, obra, hoje, logo, imprimir = false }) {
  const q = montarQuadro(cotacao)
  const f = q.fornecedores
  const marca = (menor, escolhido) => [menor ? 'menor' : '', escolhido ? 'escolhido' : ''].join(' ')
  const escolhido = (p) => cotacao.escolhida && p.fornecedor === cotacao.escolhida
  const cabecalho = f.map((p) => `<th colspan="2" class="${marca(false, escolhido(p))}">${esc(p.fornecedor)}${escolhido(p) ? '<br><small>ESCOLHIDO</small>' : ''}</th>`).join('')
  const sub = f.map(() => '<th>Unit.</th><th>Total</th>').join('')
  const linhas = q.linhas.map((l, n) => `<tr><td class="n">${n + 1}</td><td>${esc(l.item.descricao)}</td><td class="c">${esc(l.item.unidade ?? '')}</td><td class="r">${qtd(l.item.quantidade)}</td>${
    l.celulas.map((c) => `<td class="r">${c.unit === null ? '—' : reais(c.unit)}</td><td class="r ${c.menor ? 'menor' : ''}">${c.total === null ? 'não cotou' : reais(c.total)}</td>`).join('')}</tr>`).join('')
  const rodape = (rotulo, campo, fmt = (x) => esc(x ?? '—')) =>
    `<tr class="rod"><td colspan="4">${rotulo}</td>${f.map((p) => `<td colspan="2" class="r ${campo === 'total' ? marca(p.menor, escolhido(p)) : ''}">${fmt(p[campo])}</td>`).join('')}</tr>`
  const corpo = q.semItens
    ? `<table><thead><tr><th>Fornecedor</th><th>Total</th><th>Entrega</th><th>Pagamento</th></tr></thead><tbody>${
      f.map((p) => `<tr><td>${esc(p.fornecedor)}${escolhido(p) ? ' <b>(escolhido)</b>' : ''}</td><td class="r ${p.menor ? 'menor' : ''}">${reais(p.total)}</td><td>${esc(p.prazo ?? '—')}</td><td>${esc(p.condicoes ?? '—')}</td></tr>`).join('')}</tbody></table>`
    : `<table><thead><tr><th rowspan="2">#</th><th rowspan="2">Item</th><th rowspan="2">Un.</th><th rowspan="2">Qtd.</th>${cabecalho}</tr><tr>${sub}</tr></thead><tbody>${linhas}</tbody><tfoot>
      ${rodape('Subtotal', 'subtotal', reais)}${rodape('Frete', 'frete', reais)}${f.some((p) => p.descontoValor > 0) ? rodape('Desconto', 'descontoValor', (x) => (x > 0 ? `− ${reais(x)}` : '—')) : ''}${rodape('Total', 'total', reais)}
      ${f.some((p) => p.prazo) ? rodape('Prazo de entrega', 'prazo') : ''}${rodape('Pagamento', 'condicoes', (x) => (x ? esc(x).replace(/\n/g, '<br>') : '—'))}${rodape('Itens sem preço', 'faltam', (x) => (x ? `${x}` : '—'))}</tfoot></table>`
  const obs = f.filter((p) => p.observacao).map((p) => `<li><b>${esc(p.fornecedor)}:</b> ${esc(p.observacao)}</li>`).join('')
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Quadro de concorrência - ${esc(cotacao.titulo)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; margin: 0; }
  header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #c8102e; padding-bottom: 8px; margin-bottom: 12px; }
  header img { height: 38px; }
  h1 { font-size: 18px; margin: 0; }
  .meta { color: #444; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #bbb; padding: 5px 6px; vertical-align: middle; }
  thead th { background: #111; color: #fff; font-weight: bold; text-align: center; }
  thead th.escolhido { background: #c8102e; }
  td.r { text-align: right; white-space: nowrap; } td.c, td.n { text-align: center; }
  tr.rod td { background: #f3f3f3; font-weight: bold; }
  .menor { background: #e7f4ec !important; color: #12643a; font-weight: bold; }
  .escolhido { outline: 2px solid #c8102e; }
  .leg { margin-top: 8px; color: #444; }
  .leg span { display: inline-block; padding: 1px 6px; margin-right: 10px; }
  ul { margin: 6px 0 0 16px; padding: 0; }
  footer { margin-top: 16px; color: #444; }
</style></head><body>
<header><div><h1>Quadro de concorrência</h1><div class="meta"><b>${esc(cotacao.titulo)}</b><br>Obra: ${esc(obra?.nome ?? '')}${obra?.codigo ? ` (${esc(obra.codigo)})` : ''}${obra?.cliente_nome ? `<br>Cliente: ${esc(obra.cliente_nome)}` : ''}</div></div>
${logo ? `<img src="${esc(logo)}" alt="MPA Building">` : '<b>MPA BUILDING</b>'}</header>
${corpo}
<p class="leg"><span class="menor">Menor preço</span>${cotacao.escolhida ? `<span class="escolhido">Escolhido: ${esc(cotacao.escolhida)}</span>` : ''}</p>
${obs ? `<p><b>Observações</b></p><ul>${obs}</ul>` : ''}
${imprimir ? '<script>window.addEventListener("load", function () { setTimeout(function () { window.print() }, 400) })</script>' : ''}
<footer>Valores conforme as propostas enviadas pelos fornecedores. A compra é feita direto com a loja escolhida.<br>Campinas, ${dataPorExtenso(hoje)}.<br>MPA Building Gestão de Obras</footer>
</body></html>`
}
