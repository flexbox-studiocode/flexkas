import {Router,raw} from 'express';
import sharp from 'sharp';
import {mkdir,readFile,rename,unlink,writeFile,stat,link} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {requireProfile,httpError} from '../http.js';
import {canManageReceipt} from '../../src/receipt-policy.js';

export function createReceiptRouter({pool,env=process.env}) {
 const router=Router(),directory=resolve(env.RECEIPTS_DIR||'.local-data/receipts');
 async function check(req,admin=false){
  const profile=requireProfile(req);
  const id=req.params.id;
  if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw httpError(400,'ID transaksi tidak valid.');
  const result=await pool.query("select t as transaction, state->'members' as members from public.flex_wallet cross join lateral jsonb_array_elements(state->'transactions') t where singleton and t->>'id'=$1",[id]);
  if(!result.rows.length)throw httpError(404,'Transaksi tidak ditemukan.');
  if(admin&&!canManageReceipt(profile,result.rows[0].transaction,result.rows[0].members))throw httpError(403,'Kamu hanya dapat mengelola bukti transaksi milikmu. Hubungi Fakhri untuk transaksi lain.');
  const slot=req.params.slot||'1';
  if(!/^[1-5]$/.test(slot))throw httpError(400,'Maksimal 5 foto bukti per transaksi.');
  return join(directory,id+(slot==='1'?'':'.'+slot)+'.jpg');
 }
 router.get('/receipts/:id/photos',async(req,res)=>{
  await check(req);const photos=[];
  for(let slot=1;slot<=5;slot++){
   const path=join(directory,req.params.id+(slot===1?'':'.'+slot)+'.jpg');
   try{await stat(path);photos.push({slot});}catch(error){if(error.code!=='ENOENT')throw error;}
  }
  res.setHeader('Cache-Control','private, no-store');res.json({photos,maxPhotos:5});
 });
 router.get(['/receipts/:id','/receipts/:id/photos/:slot'],async(req,res)=>{
  const path=await check(req);
  try {const bytes=await readFile(path);res.setHeader('Content-Type','image/jpeg');res.setHeader('Content-Disposition','inline; filename="bukti-pembayaran.jpg"');res.setHeader('Cache-Control','private, no-store');return res.send(bytes);}
  catch(error){if(error.code==='ENOENT')throw httpError(404,'Belum ada foto bukti untuk transaksi ini.');throw error;}
 });
 const authorize=async(req,_res,next)=>{await check(req,true);next();};
 const body=raw({type:['image/jpeg','image/png','image/webp'],limit:'2mb'});
 const upload=async(req,res)=>{
  const path=await check(req,true);
  if(!Buffer.isBuffer(req.body)||!req.body.length)throw httpError(415,'Pilih gambar JPEG, PNG, atau WebP.');
  let bytes;
  try{
   const image=sharp(req.body,{limitInputPixels:20000000,animated:false}),meta=await image.metadata();
   if(!['jpeg','png','webp'].includes(meta.format)||meta.pages>1)throw Error('Unsupported');
   bytes=await image.rotate().resize({width:1800,height:1800,fit:'inside',withoutEnlargement:true}).flatten({background:'#fff'}).jpeg({quality:82}).toBuffer();
  }catch{throw httpError(400,'Gambar rusak atau tidak didukung. Gunakan foto JPEG, PNG, atau WebP maksimal 20 megapiksel.');}
  if(bytes.length>2*1024*1024)throw httpError(413,'Gambar terlalu besar. Pilih foto yang lebih kecil.');
  await mkdir(directory,{recursive:true,mode:0o700});const temp=join(directory,randomUUID()+'.tmp');
  try{
   await writeFile(temp,bytes,{mode:0o600,flag:'wx'});
   if(req.method==='POST'){
    try{await link(temp,path);}catch(error){if(error.code==='EEXIST')throw httpError(409,'Posisi foto sudah terisi. Muat ulang bukti sebelum menambah foto.');throw error;}
   }else await rename(temp,path);
  }finally{await unlink(temp).catch(()=>{});}
  return res.json({ok:true});
 };
 router.put(['/receipts/:id','/receipts/:id/photos/:slot'],authorize,body,upload);
 router.post('/receipts/:id/photos/:slot',authorize,body,upload);
 router.delete(['/receipts/:id','/receipts/:id/photos/:slot'],async(req,res)=>{
  const path=await check(req,true);await unlink(path).catch(error=>{if(error.code!=='ENOENT')throw error;});return res.json({ok:true});
 });
 return router;
}
