import http from 'node:http';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {readFile, mkdir, readdir, writeFile, rename, rm} from 'node:fs/promises';
const clients = new Set();
const ids = ['orbita','robot','cristallo','razzo'];
let scene = {id:null, revision:0};
const port = Number(process.env.PORT || 8080);
const assets = {'/':'index.html','/tv':'index.html','/style.css':'style.css','/app.js':'app.js','/models.js':'models.js'};
Object.assign(assets,{'/import':'import.html','/import.js':'import.js','/imported.js':'imported.js'});
for(const file of await readdir(new URL('./public/vendor/',import.meta.url)))assets['/vendor/'+file]='vendor/'+file;
const library=new URL('./library/',import.meta.url);
await mkdir(library,{recursive:true});
const catalog=new Map();
for(const file of await readdir(library)){
  const match=/^(asset-[a-f0-9-]+)_([A-Za-z0-9_-]+)\.glb$/.exec(file);
  if(match)catalog.set(match[1],{id:match[1],name:Buffer.from(match[2],'base64url').toString(),file});
}
function catalogFrame(){
  const entries=Array.from(catalog.values(),({id,name})=>({id,name,type:'Modello importato'}));
  return 'event: catalog\ndata: '+JSON.stringify(entries)+'\n\n';
}
const types = {html:'text/html',css:'text/css',js:'text/javascript',wasm:'application/wasm',txt:'text/plain'};
const urls = () => Object.values(os.networkInterfaces()).flat().filter(a=>a && a.family==='IPv4' && !a.internal).map(a=>'http://'+a.address+':'+port);
const frame = () => 'data: '+JSON.stringify(scene)+'\n\n';
http.createServer(async(req,res)=>{
  const path = req.url.split('?')[0];
  const finish = (status, data) => {res.writeHead(status); res.end(data)};
  if(req.method==='GET' && path==='/events'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});
    res.write(catalogFrame());res.write(frame()); clients.add(res);
    const heartbeat = setInterval(()=>res.write(': ping\n\n'),15000);
    res.on('close',()=>{clearInterval(heartbeat);clients.delete(res)});
    return;
  }
  if(req.method==='POST' && path.startsWith('/launch/')){
    const id = path.slice(8);
    if(req.headers.origin && req.headers.origin !== 'http://'+req.headers.host) return finish(403,'Origine non valida');
    if(!ids.includes(id)&&!catalog.has(id)) return finish(400,'Modello sconosciuto');
    scene = {id,revision:scene.revision+1};
    for(const client of clients) client.write(frame());
    return finish(200,JSON.stringify(scene));
  }
  if(req.method==='POST' && path==='/import'){
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))return finish(403,'Apri la pagina sul PC tramite localhost.');
    if(req.headers.origin!=='http://'+req.headers.host)return finish(403,'Origine non valida.');
    const name=new URL(req.url,'http://localhost').searchParams.get('name')?.trim();
    if(!name||name.length>80)return finish(400,'Inserisci un nome di massimo 80 caratteri.');
    const id='asset-'+randomUUID();
    const file=id+'_'+Buffer.from(name).toString('base64url')+'.glb';
    if(Buffer.byteLength(file)>255)return finish(400,'Scegli un nome più breve.');
    const temp=new URL(id+'.tmp',library);
    try{
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>64*1024*1024)return finish(413,'Il modello supera 64 MiB.');chunks.push(chunk)}
      const data=Buffer.concat(chunks);
      if(data.length<20||data.toString('ascii',0,4)!=='glTF'||data.readUInt32LE(4)!==2||data.readUInt32LE(8)!==data.length||data.toString('ascii',16,20)!=='JSON')return finish(400,'File GLB non valido.');
      let doc;
      try{doc=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)))}catch{return finish(400,'Scena non valida.')}
      if(!doc.meshes?.length||[...(doc.buffers||[]),...(doc.images||[])].some(item=>item.uri&&!item.uri.startsWith('data:')))return finish(400,'Serve una scena con geometria e risorse incorporate.');
      await writeFile(temp,data);await rename(temp,new URL(file,library));
      catalog.set(id,{id,name,file});
      for(const client of clients)client.write(catalogFrame());
      return finish(201,id);
    }catch{await rm(temp,{force:true});return finish(500,'Salvataggio non riuscito.')}
  }
  if(req.method==='GET'&&path.startsWith('/model/')){
    const model=catalog.get(path.slice(7));
    if(!model)return finish(404,'Modello assente');
    try{const data=await readFile(new URL(model.file,library));res.setHeader('Content-Type','model/gltf-binary');return finish(200,data)}
    catch{return finish(404,'File assente')}
  }
  if(req.method==='GET' && path==='/addresses') return finish(200,JSON.stringify(urls()));
  if(req.method!=='GET' || !Object.hasOwn(assets,path)) return finish(404,'Pagina assente');
  try {
    const file = assets[path];
    const data = await readFile(new URL('./public/'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=utf-8'});res.end(data);
  } catch {finish(500,'File non disponibile')}
}).listen(port,'0.0.0.0',()=>console.log('PC: http://localhost:'+port+'/tv\nTelefono: '+urls().join(' oppure ')));
