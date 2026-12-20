const base=import.meta.env?.VITE_API_BASE_URL||'';
export const receiptEndpoint=(id,slot)=>`${base}/api/receipts/${encodeURIComponent(id)}${slot===undefined?'':`/photos/${slot}`}`;
export async function receiptRequest(id,method,body,slot){
 const response=await fetch(receiptEndpoint(id,slot),{method,body,credentials:'include',cache:'no-store',headers:body?{'Content-Type':'image/jpeg'}:{}});
 if(!response.ok){const data=await response.json().catch(()=>({}));throw Error(data.error||'Bukti belum berhasil disimpan. Coba lagi.');}
}
export async function prepareReceipt(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Pilih foto JPEG, PNG, atau WebP. Untuk HEIC, ubah ke JPEG dahulu.');
 if(file.size>10*1024*1024)throw Error('Ukuran foto asli maksimal 10 MB.');
 const image=await createImageBitmap(file);
 try{
  if(image.width*image.height>20000000)throw Error('Foto maksimal 20 megapiksel. Pilih versi lebih kecil.');
  const scale=Math.min(1,1800/image.width,1800/image.height),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.82));
  if(!blob||blob.size>2*1024*1024)throw Error('Foto belum dapat diperkecil. Pilih gambar lebih kecil.');return blob;
 }finally{image.close();}
}
