import {PGlite} from '@electric-sql/pglite'
import {vector} from '@electric-sql/pglite/vector'
import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
export async function benchmark(python){
const engine=new PGlite({extensions:{vector}})
const child=spawn(python,['benchmark.py'],{cwd:'ai-service',stdio:['pipe','pipe','inherit'],windowsHide:true})
const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
async function send(data){
child.stdin.write(JSON.stringify(data)+'\n')
const line=await lines.next()
if(line.done)throw Error('Embedding service exited')
return JSON.parse(line.value)
}
try{
const k=Number(process.env.TOP_K||5)
assert(Number.isInteger(k)&&k>=1&&k<=10)
const questions=JSON.parse(await readFile('samples/evaluation.json','utf8'))
await engine.exec('CREATE EXTENSION vector; CREATE TABLE evidence(tender text,page int,content text,embedding vector(384))')
for(const pdf of new Set(questions.map(q=>q.tender))){
for(const c of await send({pdf}))await engine.query('INSERT INTO evidence VALUES($1,$2,$3,$4::vector)',[pdf,c.page,c.content,JSON.stringify(c.vector)])
}
let precision=0,hits=0,rr=0,ms=0
for(const q of questions){
const evidence=await engine.query('SELECT content FROM evidence WHERE tender=$1 AND page=$2',[q.tender,q.page])
assert(evidence.rows.some(r=>r.content.includes(q.quote)))
const start=performance.now()
const v=await send({question:q.question})
const dense=await engine.query('SELECT page,content AS excerpt FROM evidence WHERE tender=$1 ORDER BY embedding <=> $2::vector,page',[q.tender,JSON.stringify(v)])
const rows=await send({question:q.question,hits:dense.rows,k})
ms+=performance.now()-start
const rank=rows.findIndex(x=>x.page===q.page)+1
if(rank){precision+=1/k;hits++;rr+=1/rank}
}
const n=questions.length
console.log({k,n,hits,precisionAtK:precision/n,recall:hits/n,hitRate:hits/n,mrr:rr/n,meanMs:ms/n})
}finally{child.kill();await engine.close()}
}
