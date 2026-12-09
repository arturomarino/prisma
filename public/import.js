import {prepare,render} from './imported.js';
import {maxModelBytes,modelLimitLabel} from './import-limits.mjs';
const $=id=>document.getElementById(id);
const previewLimit=64*1024*1024;
let bytes,version=0,worker;
function unpack(file){
  worker=new Worker('/unpack.js',{type:'module'});
  return new Promise((resolve,reject)=>{
    worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.blob);
    worker.onerror=()=>reject(Error('Impossibile decomprimere lo ZIP.'));
    worker.postMessage(file);
  });
}
async function validate(blob){
  const header=new DataView(await blob.slice(0,20).arrayBuffer());
  if(header.byteLength<20||header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||
    header.getUint32(8,true)!==blob.size||header.getUint32(16,true)!==0x4e4f534a)throw Error('Serve un file GLB 2.0 valido.');
  const end=20+header.getUint32(12,true);
  if(end>blob.size)throw Error('File GLB incompleto.');
  const doc=JSON.parse(await blob.slice(20,end).text());
  if(!doc.meshes?.length)throw Error('La scena deve contenere geometria.');
  if([...doc.buffers||[],...doc.images||[]].some(item=>item.uri&&!item.uri.startsWith('data:')))throw Error('Il GLB deve includere tutte le risorse.');
}
$('file').onchange=async()=>{
  const token=++version,file=$('file').files[0];
  worker?.terminate();worker=null;
  bytes=null;$('save').disabled=true;$('sample').hidden=true;$('result').textContent='';
  if(!file)return;
  $('title').value=file.name.replace(/\.(glb|zip)$/i,'').slice(0,80);
  try{
    if(file.size>maxModelBytes)throw Error('Il file supera '+modelLimitLabel+'.');
    $('result').textContent='Preparazione del modello…';
    const data=/\.zip$/i.test(file.name)?await unpack(file):file;
    if(token!==version)return;
    if(data.size>maxModelBytes)throw Error('Il modello convertito supera '+modelLimitLabel+'.');
    await validate(data);
    if(token!==version)return;
    if(data.size<=previewLimit){
      const model=await prepare(await data.arrayBuffer());
      if(token!==version)return;
      $('sample').hidden=false;render($('sample'),model,0);
      $('result').textContent='';
    }else{
      $('result').textContent='Modello pronto per il catalogo. Per file grandi l’anteprima è disattivata.';
    }
    bytes=data;$('save').disabled=false;
  }catch(e){if(token===version){$('sample').hidden=true;$('result').textContent='Importazione non riuscita. '+e.message}}
  finally{if(token===version){worker?.terminate();worker=null}}
};
$('importForm').onsubmit=async e=>{
  e.preventDefault();if(!bytes)return;
  $('save').disabled=true;$('file').disabled=true;
  try{
    $('result').textContent='Salvataggio del modello…';
    const response=await fetch('/import?name='+encodeURIComponent($('title').value.trim()),{method:'POST',body:bytes});
    if(!response.ok)throw Error(await response.text());
    $('result').textContent='Modello disponibile nel catalogo del telefono.';
    bytes=null;
  }catch(e){$('result').textContent=e.message;$('save').disabled=false}
  finally{$('file').disabled=false}
};
