import {prepare,render} from './imported.js';
import {unzipSync} from './vendor/zip.js';
const $=id=>document.getElementById(id);
const limit=64*1024*1024;
let bytes,version=0;
function inlineResource(entry,files,uri){
  if(!uri||uri.startsWith('data:'))return uri;
  const path=decodeURIComponent(new URL(uri,new URL(entry,'https://archive.invalid/')).pathname.slice(1));
  const data=files[path];
  if(!data)throw Error('Risorsa mancante nello ZIP: '+uri);
  const mime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'}[path.split('.').pop().toLowerCase()]||'application/octet-stream';
  let binary='';
  for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
  return 'data:'+mime+';base64,'+btoa(binary);
}
function unpack(data){
  let total=0;
  const files=unzipSync(new Uint8Array(data),{filter:file=>{
    if(file.name.startsWith('__MACOSX/'))return false;
    total+=file.originalSize;
    if(total>limit)throw Error('Lo ZIP decompresso supera 64 MiB.');
    return true;
  }});
  const entries=Object.keys(files).filter(k=>/\.(glb|gltf)$/i.test(k));
  if(entries.length!==1)throw Error('Lo ZIP deve contenere una sola scena GLB o glTF.');
  const entry=entries[0];
  if(/\.glb$/i.test(entry))return files[entry].slice().buffer;
  const doc=JSON.parse(new TextDecoder().decode(files[entry]));
  for(const item of [...doc.buffers||[],...doc.images||[]])if(item.uri)item.uri=inlineResource(entry,files,item.uri);
  const json=new TextEncoder().encode(JSON.stringify(doc));
  const len=Math.ceil(json.length/4)*4,buffer=new ArrayBuffer(20+len);
  const view=new DataView(buffer);
  [0x46546c67,2,buffer.byteLength,len,0x4e4f534a].forEach((v,i)=>view.setUint32(i*4,v,true));
  const chunk=new Uint8Array(buffer,20);chunk.fill(32);chunk.set(json);
  return buffer;
}
function validate(bytes){
  const view=new DataView(bytes);
  if(bytes.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)throw Error('Serve un modello glTF 2.0.');
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,view.getUint32(12,true))));
  if([...doc.buffers||[],...doc.images||[]].some(item=>item.uri&&!item.uri.startsWith('data:')))throw Error('Il GLB deve includere tutte le risorse.');
}
$('file').onchange=async()=>{
  const token=++version,file=$('file').files[0];
  bytes=null;$('save').disabled=true;$('sample').hidden=true;$('result').textContent='';
  if(!file)return;
  $('title').value=file.name.replace(/\.(glb|zip)$/i,'').slice(0,80);
  try{
    if(file.size>limit)throw Error('Il file supera 64 MiB.');
    $('result').textContent='Preparazione anteprima…';
    let data=await file.arrayBuffer();
    if(/\.zip$/i.test(file.name))data=unpack(data);
    if(data.byteLength>limit)throw Error('Il modello convertito supera 64 MiB.');
    validate(data);
    const model=await prepare(data);
    if(token!==version)return;
    $('sample').hidden=false;render($('sample'),model,0);
    bytes=data;$('save').disabled=false;$('result').textContent='';
  }catch(e){if(token===version){$('sample').hidden=true;$('result').textContent='Importazione non riuscita. '+e.message}}
};
$('importForm').onsubmit=async e=>{
  e.preventDefault();if(!bytes)return;
  $('save').disabled=true;$('file').disabled=true;
  try{
    const response=await fetch('/import?name='+encodeURIComponent($('title').value.trim()),{method:'POST',body:bytes});
    if(!response.ok)throw Error(await response.text());
    $('result').textContent='Modello disponibile nel catalogo del telefono.';
    bytes=null;
  }catch(e){$('result').textContent=e.message;$('save').disabled=false}
  finally{$('file').disabled=false}
};
