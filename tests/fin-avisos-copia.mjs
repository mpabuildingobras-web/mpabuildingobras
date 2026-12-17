// O carteiro do Supabase usa CÓPIAS das regras: dos avisos (avisos.js) e das contas fixas
// (financeiro.js, que usa datas.js). As cópias têm que ser iguais aos originais em src/fin/lib.
// Mudou um deles? Copie para supabase/functions/avisos/ e publique a função de novo.
import fs from 'node:fs'
const ler = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const arquivos = ['avisos.js', 'financeiro.js', 'datas.js']
const diferentes = arquivos.filter((a) => ler(`../src/fin/lib/${a}`) !== ler(`../supabase/functions/avisos/${a}`))
for (const a of diferentes) console.log(`✗ supabase/functions/avisos/${a} está diferente de src/lib/${a}`)
console.log(`${arquivos.length - diferentes.length}/${arquivos.length} — cópias das regras no carteiro`)
process.exit(diferentes.length ? 1 : 0)
