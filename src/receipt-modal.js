import {receiptEndpoint,receiptRequest,prepareReceipt} from './receipts.js';

export async function showReceiptModal({tx,manage,openModal,closeModal,money}) {
 openModal('Foto bukti pembayaran',`${tx.title} · ${money(tx.amount)}`,`<p class="form-hint">Maksimal 5 foto per transaksi. Foto baru ditambahkan tanpa mengganti foto lama.</p><div id="receipt-count" role="status"></div><div id="receipt-view" class="receipt-gallery">Memuat bukti…</div>${manage()?'<div class="receipt-actions"><button class="btn primary" id="receipt-pick" disabled>Tambah foto bukti</button></div><input id="receipt-file" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><p class="form-hint">Pilih beberapa foto sekaligus. Maksimal 10 MB per foto; otomatis diperkecil hingga 1.800 piksel.</p><div id="receipt-preview" class="receipt-gallery"></div><div class="receipt-actions"><button class="btn primary" id="receipt-save" hidden>Simpan foto</button><button class="btn" id="receipt-cancel" hidden>Batal pilih</button></div>':''}<div id="receipt-feedback" class="receipt-status" role="status" aria-live="polite"></div><div class="receipt-actions"><button class="btn" id="receipt-done">Selesai</button></div>`);
 const $=s=>document.querySelector(s),view=$('#receipt-view'),feedback=$('#receipt-feedback'),preview=$('#receipt-preview');
 let selected=[],photos=[],loading=false,ready=false;
 const message=(text,error=false)=>{if(feedback.isConnected){feedback.textContent=text;feedback.classList.toggle('receipt-error',error);}};
 function busy(value){loading=value;for(const b of document.querySelectorAll('.receipt-remove,#receipt-save,#receipt-cancel,#receipt-done'))b.disabled=value;const pick=$('#receipt-pick');if(pick)pick.disabled=value||!ready||photos.length>=5||selected.length>0;}
 function picture(blob,host,label){const url=URL.createObjectURL(blob),image=new Image();image.className='receipt-picture';image.alt=label;image.onload=image.onerror=()=>URL.revokeObjectURL(url);image.src=url;host.append(image);}
 function clear(){selected=[];preview?.replaceChildren();$('#receipt-save')?.setAttribute('hidden','');$('#receipt-cancel')?.setAttribute('hidden','');}
 async function load(){
  ready=false;
  try{
   const response=await fetch(receiptEndpoint(tx.id)+'/photos',{credentials:'include',cache:'no-store'});
   if(!response.ok)throw Error('Daftar bukti belum bisa dimuat. Tutup lalu buka kembali.');
   const result=await response.json();if(!view.isConnected)return;
   photos=result.photos;view.replaceChildren();$('#receipt-count').textContent=`${photos.length} / 5 foto tersimpan`;
   if(!photos.length)view.textContent='Belum ada foto bukti untuk transaksi ini.';
   for(const {slot} of photos){
    const card=document.createElement('article');card.className='receipt-preview';view.append(card);
    const response=await fetch(receiptEndpoint(tx.id,slot),{credentials:'include',cache:'no-store'});
    if(!view.isConnected)return;
    if(response.ok)picture(await response.blob(),card,`Bukti ${slot}: ${tx.title}`);else card.textContent=`Foto ${slot} belum dapat dimuat. Buka kembali untuk mencoba lagi.`;
    if(manage()){
     const remove=document.createElement('button');remove.className='btn danger receipt-remove';remove.textContent=`Hapus foto ${slot}`;card.append(remove);
     remove.onclick=async()=>{if(loading||!manage()||!window.confirm('Hapus foto bukti ini? Transaksi dan nominalnya tetap tersimpan.'))return;busy(true);clear();try{await receiptRequest(tx.id,'DELETE',undefined,slot);await load();message('Foto bukti dihapus.');}catch(error){message(error.message,true);}finally{if(view.isConnected)busy(false);}};
    }
   }
   ready=true;
  }catch(error){message(error.message,true);}
 }
 $('#receipt-done').onclick=closeModal;
 $('#receipt-pick')?.addEventListener('click',()=>$('#receipt-file').click());
 $('#receipt-cancel')?.addEventListener('click',()=>{if(loading)return;clear();busy(false);message('Pilihan foto dibatalkan.');});
 $('#receipt-file')?.addEventListener('change',async event=>{
  const files=Array.from(event.target.files||[]);event.target.value='';if(!files.length||loading||!ready)return;
  if(files.length+photos.length>5){message(`Maksimal 5 foto per transaksi. Kamu masih bisa menambah ${5-photos.length} foto.`,true);return;}
  busy(true);clear();message('Menyiapkan foto…');
  try{
   const blobs=[];for(const file of files)blobs.push(await prepareReceipt(file));
   if(!view.isConnected)return;selected=blobs;blobs.forEach((blob,i)=>picture(blob,preview,`Pratinjau bukti baru ${i+1}`));
   $('#receipt-save').textContent=`Simpan ${blobs.length} foto`;$('#receipt-save').removeAttribute('hidden');$('#receipt-cancel').removeAttribute('hidden');message('Periksa pratinjau, lalu simpan foto.');
  }catch(error){clear();message(error.message||'Foto tidak dapat dibaca.',true);}finally{if(view.isConnected)busy(false);}
 });
 $('#receipt-save')?.addEventListener('click',async()=>{
  if(loading||!selected.length||!manage())return;
  const pending=[...selected],slots=[1,2,3,4,5].filter(slot=>!photos.some(photo=>photo.slot===slot));let saved=0;
  busy(true);message('Mengunggah foto…');
  try{for(let i=0;i<pending.length;i++){await receiptRequest(tx.id,'POST',pending[i],slots[i]);saved++;}clear();await load();message(`${saved} foto bukti berhasil disimpan.`);}
  catch(error){clear();await load();message(`${saved} dari ${pending.length} foto tersimpan. ${error.message} Pilih ulang hanya foto yang belum tersimpan.`,true);}
  finally{if(view.isConnected)busy(false);}
 });
 busy(true);await load();if(view.isConnected)busy(false);
}
