import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import sharp from 'sharp';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {TEAM} from '../src/team.js';
import {canManageReceipt} from '../src/receipt-policy.js';
import {createReceiptRouter} from '../server/routes/receipts.js';

test('receipts enforce member reads/admin writes, validate actual images, persist replacement atomically and delete without touching cash',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'flexkas-receipts-'));
 const queries=[],pool={query:async(sql,args)=>{queries.push(sql);return {rows:args[0]==='tx-1'?[{transaction:{memberId:'legacy-fakhri'},members:[{id:'legacy-fakhri',name:'Fakhri'}]}]:args[0]==='own'?[{transaction:{memberId:'legacy-adit'},members:[{id:'legacy-adit',name:'Adit'}]}]:[]};}};
 const app=express();app.use((req,_res,next)=>{const role=req.headers['x-test-role'];if(role)req.profile={user_id:'user',member_key:role==='admin'?'fakhri':'adit',access_role:role};next();});
 app.use('/api',createReceiptRouter({pool,env:{RECEIPTS_DIR:dir}}));app.use((e,_req,res,_next)=>res.status(e.status||500).json({error:e.message}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api/receipts/`;
 const call=(method,id='tx-1',role='admin',body,content='image/png')=>fetch(base+id,{method,headers:{...(role?{'x-test-role':role}:{}),...(body?{'Content-Type':content}:{})},body});
 try{
  assert.equal((await call('GET','tx-1',null)).status,401);
  assert.equal((await call('PUT','tx-1','viewer',Buffer.from('bad'))).status,403);
  assert.equal((await call('GET','missing','viewer')).status,404);
  assert.equal((await call('GET','tx-1','viewer')).status,404);
  assert.equal((await call('PUT','tx-1','admin',Buffer.from('<svg></svg>'),'image/svg+xml')).status,415);
  assert.equal((await call('PUT','tx-1','admin',Buffer.from('pretend PNG'))).status,400);
  assert.equal((await call('PUT','tx-1','admin',Buffer.alloc(2*1024*1024+1))).status,413);
  const png=await sharp({create:{width:2100,height:1000,channels:3,background:'#377dc8'}}).png().toBuffer();
  assert.equal((await call('PUT','tx-1','admin',png)).status,200);
  const read=await call('GET','tx-1','viewer');assert.equal(read.status,200);assert.match(read.headers.get('cache-control'),/no-store/);assert.equal(read.headers.get('content-type'),'image/jpeg');
  const stored=await sharp(Buffer.from(await read.arrayBuffer())).metadata();assert.equal(stored.width,1800);assert.equal(stored.format,'jpeg');assert.equal(stored.exif,undefined);
  const second=await sharp({create:{width:100,height:100,channels:3,background:'white'}}).webp().toBuffer();assert.equal((await call('PUT','tx-1','admin',second,'image/webp')).status,200);
  assert.deepEqual(await readdir(dir),['tx-1.jpg']);
  // Stored bytes remain readable on subsequent authenticated requests.
  assert.equal((await call('GET','tx-1','viewer')).status,200);
  // Legacy single-photo receipts are slot 1 and stay readable in the new gallery.
  assert.deepEqual((await (await call('GET','tx-1/photos','viewer')).json()).photos,[{slot:1}]);
  assert.equal((await call('GET','tx-1/photos',null)).status,401);
  assert.equal((await call('POST','tx-1/photos/2','viewer',png)).status,403);
  for(let slot=2;slot<=5;slot++)assert.equal((await call('POST',`tx-1/photos/${slot}`,'admin',png)).status,200);
  assert.deepEqual((await (await call('GET','tx-1/photos','viewer')).json()).photos,[1,2,3,4,5].map(slot=>({slot})));
  assert.equal((await call('POST','tx-1/photos/6','admin',png)).status,400);
  assert.equal((await call('POST','tx-1/photos/0','admin',png)).status,400);
  assert.equal((await call('POST','tx-1/photos/2','admin',second)).status,409);
  for(let slot=1;slot<=5;slot++)assert.equal((await call('GET',`tx-1/photos/${slot}`,'viewer')).status,200);
  assert.equal((await call('DELETE','tx-1/photos/2','viewer')).status,403);
  assert.equal((await call('DELETE','tx-1/photos/2')).status,200);
  assert.equal((await call('GET','tx-1/photos/3','viewer')).status,200);
  assert.equal((await call('POST','tx-1/photos/2','admin',second)).status,200);
  // Competing appends cannot silently overwrite each other in an empty position.
  const simultaneous=await Promise.all([call('POST','own/photos/2','viewer',png),call('POST','own/photos/2','viewer',second)]);
  assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,409]);
  assert.equal((await call('DELETE','own/photos/2','viewer')).status,200);
  assert.equal((await call('DELETE','tx-1','viewer')).status,403);assert.equal((await call('DELETE')).status,200);assert.equal((await call('GET','tx-1','viewer')).status,404);
  assert.equal((await call('PUT','own','viewer',png)).status,200);
  assert.equal((await call('DELETE','own','viewer')).status,200);
  assert(queries.every(sql=>sql.startsWith('select t as transaction')));
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});

test('each authenticated member can manage only their allocated receipts, including imported member IDs',()=>{
 const members=TEAM.map((m,i)=>({...m,id:'imported-'+i}));
 for(const member of TEAM){
  const profile={member_key:member.name.toLowerCase(),access_role:member.name==='Fakhri'?'admin':'viewer'};
  for(const owner of members)assert.equal(canManageReceipt(profile,{memberId:owner.id},members),member.name==='Fakhri'||member.name===owner.name);
  assert.equal(canManageReceipt(profile,{},members),member.name==='Fakhri');
 }
 assert.equal(canManageReceipt(null,{memberId:'imported-0'},members),false);
 assert.equal(canManageReceipt({member_key:'adit',access_role:'admin'},{memberId:'imported-1'},members),false);
});
