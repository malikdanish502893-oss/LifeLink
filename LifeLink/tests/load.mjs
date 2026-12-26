import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {randomBytes,randomUUID} from 'node:crypto'
import {run} from '../server/core.js'
import assert from 'node:assert/strict'
const db=new PGlite(),key=randomBytes(32)
await db.exec(readFileSync('schema.sql','utf8'))
const admin=randomUUID(),owner=randomUUID()
await db.query("INSERT INTO life.people(id,name,city,admin) VALUES ($1,'Admin','Test',true),($2,'Owner','Test',false)",[admin,owner])
await db.exec("INSERT INTO life.people(id,name,city,bg,available) SELECT gen_random_uuid(),'Tester','Test','A+',true FROM generate_series(1,1000)")
const call=(id,data)=>db.transaction(tx=>run(tx,{id,mfa:true},key,data))
await call(owner,{action:'create',city:'Test',area:'',bg:'A+',units:1,urgency:'High',hospital:'Test site',deadline:new Date(Date.now()+3600000).toISOString()})
const target=(await call(owner,{action:'state'})).requests[0].id
const start=performance.now()
await call(admin,{action:'approve',target})
console.log('Approval and invitation time (ms)',Math.round(performance.now()-start))
assert.equal((await db.query('select count(*) n from life.notices where kind=$1',['invitation'])).rows[0].n,1000)
const ids=(await db.query('SELECT id FROM life.people WHERE available LIMIT 50')).rows
const times=await Promise.all(ids.map(async({id})=>{
 const t=performance.now()
 const state=await call(id,{action:'state'})
 assert.equal(state.requests[0].id,target)
 return performance.now()-t
}))
console.log('1000 matching donors, 1000 invitations and 50 queued reads verified. Read p95 (ms)',Math.round(times.sort((a,b)=>a-b)[47]))
await db.close()
