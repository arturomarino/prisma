import * as T from '/vendor/three.js';
const loader=new T.GLTFLoader();
loader.setDRACOLoader(new T.DRACOLoader().setDecoderPath('/vendor/'));
loader.setMeshoptDecoder(T.MeshoptDecoder);
const cache=new Map();
let renderer;
export async function prepare(bytes){
  const doc=await loader.parseAsync(bytes,'');
  const box=new T.Box3().setFromObject(doc.scene,true);
  const size=box.getSize(new T.Vector3()).length();
  if(!Number.isFinite(size)||size<=0)throw Error('La scena non contiene geometria visibile.');
  const center=box.getCenter(new T.Vector3());
  const group=new T.Group();
  group.add(doc.scene);
  group.position.copy(center).multiplyScalar(-1);
  const pivot=new T.Group();
  pivot.add(group);
  pivot.scale.setScalar(2/size);
  const scene=new T.Scene();
  scene.add(pivot,new T.AmbientLight(0xffffff,1.8));
  const light=new T.DirectionalLight(0xffffff,2.4);
  light.position.set(3,5,4);
  scene.add(light);
  const mixer=new T.AnimationMixer(doc.scene);
  if(doc.animations.length)mixer.clipAction(doc.animations[0]).play();
  return {scene,pivot,mixer};
}
export function render(canvas,model,time){
  renderer??=new T.WebGLRenderer({alpha:true,antialias:true});
  const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
  const density=Math.min(devicePixelRatio,1.6);
  const width=Math.round(w*density),height=Math.round(h*density);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  renderer.setSize(width,height,false);
  const camera=new T.PerspectiveCamera(35,w/h,.01,100);
  camera.position.z=3.55*Math.max(1,h/w);
  model.pivot.rotation.y=time*.00023;
  model.mixer.setTime(time/1000);
  renderer.render(model.scene,camera);
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,width,height);
  ctx.drawImage(renderer.domElement,0,0);
}
export function drawImported(canvas,id,time){
  if(!cache.has(id)){
    cache.set(id,null);
    fetch('/model/'+id).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
      .then(prepare).then(model=>cache.set(id,model)).catch(()=>cache.set(id,false));
  }
  const model=cache.get(id);
  if(model){render(canvas,model,time);return true}
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if(model===false){ctx.fillStyle='white';ctx.textAlign='center';ctx.fillText('Modello non disponibile',canvas.width/2,canvas.height/2)}
}
