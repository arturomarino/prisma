import {drawImported} from './imported.js';
import {models, draw as drawBuiltin} from './models.js';
function draw(canvas,id,time){
  if(id?.startsWith('asset-'))drawImported(canvas,id,time);
  else drawBuiltin(canvas,id,time);
}
const $=id=>document.getElementById(id);
const tv=location.pathname==='/tv', source=new EventSource('/events');
let selected=models[0],active=null,start=0,last=-100;
const mobileGallery = !tv && matchMedia('(pointer:coarse), (max-width:700px)').matches;
$(tv?'receiver':mobileGallery?'gallery':'controller').hidden=false;
source.onopen=()=>{$('status').textContent='● Online';$('tvStatus').textContent=active?'Modello ricevuto.':'In attesa del primo modello.'};
source.onerror=()=>{$('status').textContent='○ Riconnessione';$('tvStatus').textContent='Connessione interrotta. Riconnessione in corso…'};
source.onmessage=({data})=>{const state=JSON.parse(data);active=state.id;start=performance.now();if(active)$('tvStatus').textContent='Modello ricevuto · '+models.find(m=>m.id===active).name};
function choose(m){
  selected=m;$('name').textContent=m.name;$('category').textContent=m.type.toUpperCase();$('feedback').textContent='';
  for(const b of $('list').children)b.setAttribute('aria-pressed',String(b.dataset.id===m.id));
}
async function launch(m=selected){
  try{const response=await fetch('/launch/'+m.id,{method:'POST'});if(!response.ok)throw Error();
    $('feedback').textContent=m.name+' inviato alla proiezione.'}
  catch{const error='Invio fallito. Controlla la rete e riprova.';if(mobileGallery)alert(error);else $('feedback').textContent=error}
}
const gallery=$('gallery');
function addCard(model){
  const button=document.createElement('button');
  button.className='item';button.dataset.id=model.id;
  const canvas=document.createElement('canvas'),text=document.createElement('span');
  const name=document.createElement('b'),type=document.createElement('em');
  name.textContent=model.name;type.textContent=model.type;
  text.append(name,type);button.append(canvas,text);
  button.onclick=()=>choose(model);$('list').append(button);
}
source.addEventListener('catalog',event=>{
  for(const model of JSON.parse(event.data)){
    if(models.some(item=>item.id===model.id))continue;
    models.push(model);
    if(mobileGallery)addSlide(model);
    else if(!tv)addCard(model);
  }
});
function addSlide(model){
    const slide=document.createElement('button');
    slide.setAttribute('aria-label','Proietta '+model.name);
    const canvas=document.createElement('canvas');
    slide.append(canvas);
    slide.onclick=event=>{if(event.detail===0)launch(model)};
    gallery.append(slide);
}
if(mobileGallery){
  models.forEach(addSlide);
  let gesture;
  gallery.onpointerdown=event=>{
    if(!event.isPrimary)return;
    const slide=event.target.closest('button');
    gesture={x:event.clientX,y:event.clientY,index:[...gallery.children].indexOf(slide)};
  };
  gallery.onpointercancel=()=>{gesture=null};
  gallery.onpointerup=event=>{
    if(!gesture || !event.isPrimary)return;
    const {x,y,index}=gesture;
    gesture=null;
    const up=y-event.clientY;
    if(index>=0 && up>=48 && up>Math.abs(x-event.clientX)*1.4){
      launch(models[index]);
      gallery.children[index].firstChild.animate(
        [{transform:'translateY(0)'},{transform:'translateY(-9%)',opacity:.45},{transform:'translateY(0)'}],
        {duration:300}
      );
    }
  };
}else if(!tv){
  function thumbnails(){for(const b of $('list').children)draw(b.firstChild,b.dataset.id,850)}
  models.forEach(addCard);
  choose(selected);thumbnails();window.addEventListener('resize',thumbnails);
  $('launch').onclick=()=>launch();
  const preview=document.querySelector('.preview');let gesture;
  preview.onpointerdown=e=>{if(e.target.closest('button')||!e.isPrimary)return;gesture=[e.clientX,e.clientY];preview.setPointerCapture(e.pointerId)};
  preview.onpointercancel=()=>{gesture=null};
  preview.onpointerup=e=>{if(!gesture)return;const dy=gesture[1]-e.clientY,dx=Math.abs(gesture[0]-e.clientX);gesture=null;if(dy>45&&dy>dx*1.3)launch()};
}else{
  async function refreshAddresses(){
    try{
      const response=await fetch('/addresses',{cache:'no-store'});
      if(!response.ok)throw Error();
      const addresses=await response.json();
      const links=addresses.map(url=>{
        const link=document.createElement('a');
        link.textContent=url;
        link.href=url;
        return link;
      });
      $('urls').replaceChildren(...links);
      if(!links.length)$('urls').textContent='Collega il PC alla rete locale.';
    }catch{
      $('urls').textContent='Indirizzo non disponibile. Riconnessione in corso…';
    }
  }
  source.addEventListener('open',refreshAddresses);
  refreshAddresses();
  setInterval(()=>{if(!$('panel').hidden)refreshAddresses()},5000);
  function transform(){$('screen').style.transform='scaleX('+($('mirror').checked?-1:1)+') rotate('+$('angle').value+'deg) scale('+Number($('size').value)/100+')'}
  for(const id of ['mirror','angle','size'])$(id).oninput=transform;
  transform();
  function showPanel(open){$('panel').hidden=!open;$('settings').hidden=open;if(open)refreshAddresses()}
  $('full').onclick=async()=>{try{await document.documentElement.requestFullscreen()}catch{}showPanel(false)};
  $('settings').onclick=()=>showPanel(true);$('screen').onclick=()=>showPanel(true);
  window.addEventListener('keydown',e=>{if(e.key==='Escape')showPanel(true)});
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)showPanel(true)});
}
function animate(t){
  if(t-last>=32){
    if(mobileGallery){
      const offset=gallery.scrollLeft/gallery.clientWidth;
      models.forEach((model,i)=>{
        if(Math.abs(i-offset)<1.02)draw(gallery.children[i].firstChild,model.id,t);
      });
    }else draw($(tv?'screen':'preview'),tv?active:selected.id,t-(tv?start:0));
    if(!tv&&!mobileGallery){
      for(const button of $('list').children){
        if(button.dataset.id.startsWith('asset-')&&!button.dataset.ready){
          if(drawImported(button.firstChild,button.dataset.id,0))button.dataset.ready='1';
        }
      }
    }
    last=t;
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
