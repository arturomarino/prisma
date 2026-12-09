import {unzipSync} from './vendor/zip.js';
import {maxModelBytes, modelLimitLabel} from './import-limits.mjs';

async function unpack(file){
  let expanded=0;
  const files=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    if(entry.name.startsWith('__MACOSX/'))return false;
    expanded+=entry.originalSize;
    if(expanded>maxModelBytes)throw Error('Lo ZIP decompresso supera '+modelLimitLabel+'.');
    return true;
  }});
  const scenes=Object.keys(files).filter(name=>/\.(glb|gltf)$/i.test(name));
  if(scenes.length!==1)throw Error('Lo ZIP deve contenere una sola scena GLB o glTF.');
  const entry=scenes[0];
  if(/\.glb$/i.test(entry))return new Blob([files[entry]]);
  const doc=JSON.parse(new TextDecoder().decode(files[entry]));
  const parts=[];
  let length=0;
  function append(data){
    const offset=length;
    const padding=(4-data.byteLength%4)%4;
    length+=data.byteLength+padding;
    if(length>maxModelBytes)throw Error('Il modello convertito supera '+modelLimitLabel+'.');
    parts.push(data,new Uint8Array(padding));
    return offset;
  }
  async function resource(uri){
    if(uri.startsWith('data:'))return new Uint8Array(await (await fetch(uri)).arrayBuffer());
    const path=decodeURIComponent(new URL(uri,new URL(entry,'https://archive.invalid/')).pathname.slice(1));
    const data=files[path];
    if(!data)throw Error('Risorsa mancante nello ZIP: '+uri);
    return data;
  }
  const offsets=[];
  for(const buffer of doc.buffers||[]){
    if(buffer.byteLength>maxModelBytes-length)throw Error('Buffer troppo grande.');
    const data=buffer.uri?await resource(buffer.uri):new Uint8Array(buffer.byteLength);
    offsets.push(append(data));
  }
  function relocate(view){
    view.byteOffset=offsets[view.buffer]+(view.byteOffset||0);
    view.buffer=0;
  }
  doc.bufferViews??=[];
  for(const view of doc.bufferViews){
    relocate(view);
    for(const key of ['EXT_meshopt_compression','KHR_meshopt_compression']){
      if(view.extensions?.[key])relocate(view.extensions[key]);
    }
  }
  for(const image of doc.images||[]){
    if(!image.uri)continue;
    const data=await resource(image.uri);
    const extension=image.uri.split('.').pop().toLowerCase();
    image.mimeType??=image.uri.match(/^data:([^;,]+)/)?.[1]||
      {png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',ktx2:'image/ktx2',avif:'image/avif'}[extension];
    image.bufferView=doc.bufferViews.length;
    doc.bufferViews.push({buffer:0,byteOffset:append(data),byteLength:data.byteLength});
    delete image.uri;
  }
  doc.buffers=[{byteLength:length}];
  const json=new TextEncoder().encode(JSON.stringify(doc));
  const pad=new Uint8Array((4-json.length%4)%4).fill(32);
  const size=28+json.length+pad.length+length;
  function words(values){
    const bytes=new ArrayBuffer(values.length*4),view=new DataView(bytes);
    values.forEach((value,i)=>view.setUint32(i*4,value,true));
    return bytes;
  }
  return new Blob([words([0x46546c67,2,size,json.length+pad.length,0x4e4f534a]),json,pad,words([length,0x004e4942]),...parts]);
}
self.onmessage=async({data})=>{
  try{self.postMessage({blob:await unpack(data)})}
  catch(error){self.postMessage({error:error.message})}
};
