import * as T from 'three';
import { OrbitControls } from './vendor/examples/jsm/controls/OrbitControls.js';
import { publicCameras,privateCameras } from './cameras.js?v=3';
import { createLayers } from './layers.js';

import {sectionCap,sectionEdges} from './section.js';
const floor=200/25.4, height=floor+2500/25.4;
const get=id=>document.getElementById(id);
import {spaces,createMask,nearestPhoto} from './zones.js?v=3';
const overview={name:'全店总览',note:'悬停预览材质，点选空间查看模型和效果图。'};
const samples={
 wood:['#79503a','胡桃木饰面'], stone:['#504d49','深灰石材'], gold:['#b18b53','黄铜'],
 cloth:['#bebbad','米色桌布'], seat:['#3e5146','墨绿座椅'], wall:['#cfbea2','米色墙面'],red:['#873e30','朱红饰面']
};
let preview;
let active=overview, photoIndex=0, focusSpace;
let panel='view', updateMode;
const cameraGroups=[['public-guide',publicCameras],['private-guide',privateCameras]];
for(const [id,entries] of cameraGroups){
  entries.forEach((item,index)=>{
    item.zoom=3.15;
    item.note='依据新版方案机位图定位。箭头方向用于设置三维俯视观察方向。';
    item.photos=[['dec14-'+item.page,item.name+' · PDF 第 '+item.page+' 页']];
    const button=document.createElement('button');
    button.type='button';button.textContent=index+1;button.title=item.name;
    button.setAttribute('aria-label',item.name+'，查看三维机位');
    button.style.left=item.x/15.36+'%';button.style.top=item.y/8.64+'%';
    button.onclick=()=>select(item,true);
    get(id).querySelector('.pins').append(button);
    const listButton=button.cloneNode(false);
    listButton.style.cssText='';
    listButton.textContent=(index+1)+' · '+item.name;
    listButton.onclick=button.onclick;
    get(id).querySelector('.camera-list').append(listButton);
  });
}
const cameras=[...publicCameras,...privateCameras];
for(const space of spaces)space.photos=space.pages.flatMap(page=>cameras.find(c=>c.page===page).photos);
for(const item of cameras){
  item.parentSpace=spaces.find(s=>s.pages.includes(item.page));
  item.box=item.parentSpace.box;
  item.note=item.parentSpace.note;
}
overview.photos=cameras.flatMap(item=>item.photos);
const directory=new Map();
for(const space of [overview,...spaces]){
  const button=document.createElement('button');button.type='button';button.textContent=space.name;
  if(space!==overview){
    button.dataset.number=String(spaces.indexOf(space)+1).padStart(2,'0');
    button.onpointerenter=()=>preview?.(space);button.onpointerleave=()=>preview?.(null);
  }
  button.onclick=()=>select(space,true);get('spaces').append(button);directory.set(space,button);
}
function select(space,focus,index=0){
  active=space;photoIndex=index;
  if(focus&&innerWidth>780&&get('view').getBoundingClientRect().top<0)
    document.querySelector('.tour-layout').scrollIntoView({block:'start'});
  get('scene').value='0';
  for(const button of directory.values())button.classList.remove('hover');
  get('reset').textContent=space===overview?'复位视角':'返回全店';
  const palette=(space.parentSpace||space).palette;
  get('swatches').replaceChildren(...(space===overview?[]:palette.split(' ').map(key=>{
    const tag=document.createElement('span');
    tag.style.setProperty('--sample',samples[key][0]);tag.textContent=samples[key][1];return tag;
  })));
  if(focus){if(panel!=='view')setPanel('view');focusSpace?.(space);}
  get('space-name').textContent=space.name;
  get('space-note').textContent=space.note;
  for(const [entry,button] of directory)button.setAttribute('aria-pressed',String(entry===(space.parentSpace||space)));
  refreshPhoto();
}
function refreshPhoto(){
  get('photos').hidden=!active.photos.length;
  if(!active.photos.length){get('photo').removeAttribute('src');return;}
  const [file,title]=active.photos[photoIndex];
  for(const id of ['photo','photo-large']){
    const img=get(id);
    if(id==='photo'||get('photo-dialog').open){img.src='./gallery/'+file+'.webp';img.alt=title;}
  }
  get('photo-count').textContent=title+' · '+(photoIndex+1)+' / '+active.photos.length;
  get('photo-prev').disabled=photoIndex===0;
  get('photo-next').disabled=photoIndex===active.photos.length-1;
}
function step(delta){photoIndex=T.MathUtils.clamp(photoIndex+delta,0,active.photos.length-1);refreshPhoto();}
get('photo-prev').onclick=()=>step(-1);
get('photo-next').onclick=()=>step(1);
get('photo-open').onclick=()=>{get('photo-dialog').showModal();refreshPhoto();};
get('photo-close').onclick=()=>get('photo-dialog').close();
get('photo-dialog').addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft')step(-1);
  if(event.key==='ArrowRight')step(1);
});
select(overview,false);
const buttons=[...document.querySelectorAll('[data-panel]')];
function setPanel(next){
  panel=next;
  get('angles').hidden=next!=='view';
  if(next==='view')get('scene').value='0';
  const model=next==='view'||next==='explode';
  for(const item of buttons)item.setAttribute('aria-pressed',String(item.dataset.panel===next));
  get('view').hidden=!model;
  for(const id of ['plan','public-guide','private-guide'])get(id).hidden=id!==next;
  get('explode-controls').hidden=next!=='explode';
  for(const id of ['reset','soft'])get(id).hidden=!model;
  updateMode?.();
}
for(const button of buttons)button.onclick=()=>setPanel(button.dataset.panel);
const mount=get('view');
try {
  await start();
  get('status').hidden=true;
} catch(error) {
  get('status').textContent='三维模型加载失败。仍可查看原方案平面和效果图。';
  console.error(error);
}

async function start(){
  const firstGeometry=fetch('./surfaces/geometry-00.bin.gz');
  const data=await (await fetch('./surfaces/manifest.json')).json();
  get('status').textContent='正在解压三维模型…';
  const buffers=await Promise.all(Array.from({length:data.chunks},async (_,i)=>{
    const response=await (i===0?firstGeometry:fetch('./surfaces/geometry-'+String(i).padStart(2,'0')+'.bin.gz'));
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }));
  const renderer=new T.WebGLRenderer({antialias:true});
  const isMobile=matchMedia('(pointer:coarse)').matches||innerWidth<=768;
  renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.25:1.7));
  renderer.localClippingEnabled=true;renderer.setClearColor('#eee8dc');
  mount.append(renderer.domElement);
  const scene=new T.Scene();
  const root=new T.Group();
  root.rotation.x=-Math.PI/2;
  root.position.set(-9575,0,5600);
  scene.add(root);
  const bounds=[8800,10495,5005,6225];
  const cut=[
    new T.Plane(new T.Vector3(0,-1,0),height),
    new T.Plane(new T.Vector3(1,0,0),9575-bounds[0]),
    new T.Plane(new T.Vector3(-1,0,0),bounds[1]-9575),
    new T.Plane(new T.Vector3(0,0,-1),5600-bounds[2]),
    new T.Plane(new T.Vector3(0,0,1),bounds[3]-5600)
  ];
  const loader=new T.TextureLoader();
  const mats=data.materials.map(({color,opacity,cutout})=>new T.MeshStandardMaterial({
    color:new T.Color().setRGB(...color.map(x=>x/255),T.SRGBColorSpace),
    opacity,transparent:opacity<.99,depthWrite:opacity>=.99,alphaTest:cutout?.4:0,
    side:T.DoubleSide,roughness:.85,clippingPlanes:cut
  }));
  let textureRedraw=0;
  function paintTexture(){
    if(!textureRedraw)textureRedraw=requestAnimationFrame(()=>{textureRedraw=0;draw();});
  }
  function loadTextures(pack){
    const shared=new Map();
    const queue=[];
    data.materials.forEach(({texture},i)=>{
      if(!texture)return;
      let map=shared.get(texture);
      if(!map){
        const entry=pack?.[0][texture];
        const url=entry?URL.createObjectURL(pack[1].slice(entry[0],entry[0]+entry[1],'image/webp')):'./surfaces/'+texture;
        const release=()=>{if(entry)URL.revokeObjectURL(url);};
        map=new T.Texture();
        map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
        shared.set(texture,map);
        queue.push({map,url,release});
      }
      mats[i].map=map;mats[i].color.setHex(0xffffff);mats[i].needsUpdate=true;
    });
    let idx=0;
    function stepBatch(){
      const end=Math.min(idx+6,queue.length);
      for(;idx<end;idx++){
        const {map,url,release}=queue[idx];
        loader.load(url,loaded=>{
          map.image=loaded.image;
          map.needsUpdate=true;
          release();paintTexture();
        },undefined,release);
      }
      if(idx<queue.length)requestAnimationFrame(stepBatch);
    }
    if(queue.length)requestAnimationFrame(stepBatch);
  }
  const cache=new Map();
  const maskAll=data.views.reduce((mask,view)=>mask|BigInt(view.mask),0n);
  const buckets=new Map();
  const tmpChild=new T.Matrix4();
  function collect(id,parentMatrix,inherited,parentMask){
    const [faces,children]=data.definitions[id];
    for(const row of faces){
      const [material,chunk,offset,count,stride]=row;
      const mask=parentMask & BigInt(row[5]);
      if(!mask)continue;
      let geom=cache.get(row);
      if(!geom){
        const packed=new T.InterleavedBuffer(new Float32Array(buffers[chunk],offset,count*stride),stride);
        geom=new T.BufferGeometry();geom.setAttribute('position',new T.InterleavedBufferAttribute(packed,3,0));
        if(stride>=5)geom.setAttribute('uv',new T.InterleavedBufferAttribute(packed,2,3));
        geom.computeVertexNormals();cache.set(row,geom);
      }
      const matIndex=material<0?inherited:material;
      const key=geom.id+':'+matIndex+':'+mask;
      let bucket=buckets.get(key);
      if(!bucket){bucket={geom,matIndex,mask,matrices:[]};buckets.set(key,bucket);}
      bucket.matrices.push(parentMatrix.clone());
    }
    for(const [cid,matrix,material,visibility] of children){
      const mask=parentMask & BigInt(visibility);
      if(!mask)continue;
      tmpChild.fromArray(matrix);
      const nextMatrix=parentMatrix.clone().multiply(tmpChild);
      collect(cid,nextMatrix,material<0?inherited:material,mask);
    }
  }
  collect(data.root,new T.Matrix4(),0,maskAll);
  for(const {geom,matIndex,mask,matrices} of buckets.values()){
    if(matrices.length===1){
      const mesh=new T.Mesh(geom,mats[matIndex]);
      mesh.matrixAutoUpdate=false;mesh.matrix.copy(matrices[0]);
      mesh.userData.mask=mask;root.add(mesh);
    }else{
      const inst=new T.InstancedMesh(geom,mats[matIndex],matrices.length);
      for(let i=0;i<matrices.length;i++)inst.setMatrixAt(i,matrices[i]);
      inst.instanceMatrix.needsUpdate=true;
      inst.userData.mask=mask;root.add(inst);
    }
  }
  const soft=buildSoft();soft.position.z=floor;root.add(soft);
  const exploded=createLayers(root,soft,cut,mats);
  exploded.update(0,false);
  scene.add(new T.HemisphereLight('#fff4e3','#827369',2.25));
  const light=new T.DirectionalLight('#fff0d9',2.25);light.position.set(-650,900,300);scene.add(light);
  const ortho=new T.OrthographicCamera(-900,900,620,-620,1,7000);
  let camera=ortho;
  const perspective=new T.PerspectiveCamera(35,1,.5,10000);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.maxPolarAngle=Math.PI*.49;
  controls.minZoom=.65;controls.maxZoom=9;
  const labels=[];
  for(const space of spaces){
    const [x,y]=space.point;
    const label=document.createElement('button');label.type='button';label.className='label';label.textContent=directory.get(space).dataset.number;label.title=space.name;
    label.onpointerenter=()=>preview(space);label.onpointerleave=()=>preview(null);
    label.onclick=()=>select(space,true,nearestPhoto(space,x,y));
    mount.append(label);labels.push([label,new T.Vector3(x-9575,62,5600-y),space]);
  }
  let showSoft=true;
  let lines=null,softLines=null;
  function syncSoft(){
    const ceiling=panel==='view'&&data.views[Number(get('scene').value)]?.name==='吊顶详图';
    soft.visible=showSoft&&!ceiling;
    if(softLines)softLines.visible=soft.visible;
    get('soft').disabled=ceiling;
    get('soft').setAttribute('aria-pressed',String(soft.visible));
  }
  const canvas=renderer.domElement;
  const meshes=[],extras=[],materials=new Set(mats);
  root.traverse(m=>{
    if(!m.isMesh)return;
    if(m.userData.mask)meshes.push([m,m.userData.mask]);
    else {extras.push([m,512n]);materials.add(m.material);}
  });
  const outlines=new T.Group();scene.add(outlines);
  const maskMap=createMask();
  for(const m of materials)maskMap.bind(m);
  let hovered=null,isolated=null;
  const caps=new Map();
  let clips=cut;
  function clearSection(){
    outlines.visible=false;
    for(const cap of caps.values())cap.visible=false;
    hovered=isolated=null;maskMap.show(null,-1);
  }
  function rectPlanes([l,r,b,t]){
    return [new T.Plane(new T.Vector3(1,0,0),9575-l),new T.Plane(new T.Vector3(-1,0,0),r-9575),
      new T.Plane(new T.Vector3(0,0,-1),5600-b),new T.Plane(new T.Vector3(0,0,1),t-5600)];
  }
  function ensureCap(mask,planes,plane){
    const key=[mask,...plane.normal.toArray(),plane.constant].join('/');
    if(!caps.has(key)){
      const cap=sectionCap(meshes,mask,plane);
      maskMap.bind(cap.material,false);scene.add(cap);caps.set(key,cap);
    }
    const cap=caps.get(key);
    cap.material.clippingPlanes=planes.filter(p=>p!==plane);cap.visible=true;
  }
  function section(mask,planes,color,deferCaps=false){
    clearSection();syncSoft();clips=planes;
    if(color===0)maskMap.show(null,0);
    if(color===2){isolated=active.parentSpace||active;maskMap.show(isolated,2);}
    for(const [m,v] of meshes)m.visible=!!(mask&v);
    outlines.visible=camera===ortho;
    for(const m of materials)m.clippingPlanes=planes;
    if(lines)lines.material.clippingPlanes=planes;
    if(softLines)softLines.material.clippingPlanes=planes;
    if(!deferCaps){
      for(const plane of planes)ensureCap(mask,planes,plane);
    }
  }
  function useCamera(c){
    if(c===ortho&&camera!==ortho){
      controls.target.copy(homeTarget);ortho.position.copy(homeTarget).add(homeOffset);ortho.zoom=1;
    }
    camera=c;controls.object=c;
    controls.maxPolarAngle=c===ortho?Math.PI*.49:Math.PI;
    controls.rotateSpeed=c===ortho?.65:.35;
  }
  const angles=[['正面',0,1],['右侧',1,0],['背面',0,-1],['左侧',-1,0]];
  for(const [i,[name]] of angles.entries())get('scene').add(new Option(name+'轴测',-i-1));
  data.views.slice(1).forEach((v,i)=>get('scene').add(new Option(v.name,i+1)));
  get('scene').onchange=()=>{
    const id=Number(get('scene').value);
    if(id<=0){
      focusSpace(active,id<0?angles[-id-1]:null);return;
    }
    const mapped=[0,1,0,7,3,10,2,5,8,0,0][id];
    const space=id>=9?overview:spaces[mapped];
    select(space,false,id===7?2:0);get('scene').value=id;
    get('reset').textContent='返回全店';
    cancelAnimationFrame(animation);
    const v=data.views[id],c=v.camera;
    const point=([x,y,z])=>new T.Vector3(x-9575,z,5600-y);
    useCamera(perspective);
    camera.position.copy(point(c.eye));controls.target.copy(point(c.target));
    camera.up.set(c.up[0],c.up[2],-c.up[1]);camera.zoom=1;
    camera.fov=c.verticalFov?c.fov:360/Math.PI*Math.atan(Math.tan(c.fov*Math.PI/360)/camera.aspect);
    camera.updateProjectionMatrix();
    const planes=v.sectionCuts?v.rootPlanes.map(([x,y,z,d])=>new T.Plane(new T.Vector3(x,z,-y),d+x*9575+y*5600)): [];
    section(BigInt(v.mask),planes,-1);
    controls.update();draw();
  };
  preview=space=>{
    if(panel!=='view'||camera!==ortho||active!==overview)return;
    if(hovered===space)return;
    hovered=space;maskMap.show(space,space?1:0);
    for(const [s,b] of directory)b.classList.toggle('hover',s===(space?.parentSpace||space));
    draw();
  };
  const ray=new T.Raycaster();
  function pick(e){
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
    return ray.intersectObject(root,true).find(hit=>hit.object.visible&&(soft.visible||hit.object.userData.mask)&&clips.every(p=>p.distanceToPoint(hit.point)>=-.01)&&
      (!isolated||maskMap.contains(isolated,hit.point.x+9575,5600-hit.point.z)));
  }
  function roomAt(e,enter=false){
    const hit=pick(e);if(!hit)return null;
    const x=hit.point.x+9575,y=5600-hit.point.z;
    const space=spaces.find(s=>maskMap.contains(s,x,y));
    if(enter&&space)select(space,true,nearestPhoto(space,x,y));
    return space||null;
  }
  // OrbitControls supplies the rotation. Translate both ends of its view axis
  // so the point under the mouse stays at its original screen coordinate.
  controls.mouseButtons.MIDDLE=T.MOUSE.PAN;
  controls.screenSpacePanning=true;
  let pivot=null;
  canvas.addEventListener('pointerdown',e=>{
    pivot=null;
    if(e.button!==0||e.pointerType!=='mouse'||panel!=='view'||e.ctrlKey||e.shiftKey||e.metaKey)return;
    const hit=pick(e);
    if(hit)pivot={point:hit.point,local:camera.worldToLocal(hit.point.clone())};
  },true);
  controls.addEventListener('end',()=>{pivot=null;});
  canvas.addEventListener('pointercancel',()=>{pivot=null;});
  let down, hoverQueued=0, lastMove=null;
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||panel!=='view'||active!==overview||camera!==ortho)return;
    if(e.buttons){preview(null);canvas.style.cursor='grabbing';return;}
    lastMove=e;
    if(!hoverQueued)hoverQueued=requestAnimationFrame(()=>{
      hoverQueued=0;
      if(!lastMove||panel!=='view'||active!==overview||camera!==ortho)return;
      const space=roomAt(lastMove);preview(space);canvas.style.cursor=space?'pointer':'grab';
    });
  });
  canvas.addEventListener('pointerleave',()=>preview(null));
  canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
  canvas.addEventListener('click',e=>{
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;
    if(panel==='view'&&active===overview&&camera===ortho)roomAt(e,true);
    else if(panel==='explode'){
      const picked=pickExploded(e);
      if(picked)showExplodeCallout(picked);
      else hideExplodeCallout();
    }
  });
  canvas.addEventListener('dblclick',e=>{if(panel==='view'&&!pick(e))select(overview,true);});

  let calloutTarget=null;
  const detailRT=new T.WebGLRenderTarget(320,220);
  const detailCam=new T.OrthographicCamera(-130,130,90,-90,1,7000);
  const detailPixels=new Uint8Array(320*220*4);
  const detailScene=new T.Scene();
  detailScene.background=new T.Color('#e9e2d4');
  detailScene.add(new T.HemisphereLight('#fff4e3','#827369',2.25));
  const detailLight=new T.DirectionalLight('#fff0d9',2.25);
  detailLight.position.set(-650,900,300);
  detailScene.add(detailLight);
  function hideExplodeCallout(){
    calloutTarget=null;
    get('explode-callout').hidden=true;
    get('callout-line').setAttribute('hidden','');
  }
  get('callout-close').onclick=hideExplodeCallout;
  function pickExploded(e){
    const rect=canvas.getBoundingClientRect();
    const ndc=new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
    let best=null;
    for(const layer of exploded.layers){
      if(!layer.visible)continue;
      ray.setFromCamera(ndc,camera);
      ray.ray.origin.y-=layer.offset.value;
      const targets=layer.meshes.filter(m=>m.mesh.visible).map(m=>m.mesh);
      const hits=ray.intersectObjects(targets,false);
      for(const hit of hits){
        if(!clips.slice(1).every(p=>p.distanceToPoint(hit.point)>=-.01))continue;
        if(!best||hit.distance<best.hit.distance){
          const explodedPoint=hit.point.clone();
          explodedPoint.y+=layer.offset.value;
          best={hit,layer,explodedPoint};
        }
        break;
      }
    }
    return best;
  }
  const srgbLUT=Uint8ClampedArray.from({length:256},(_,i)=>Math.round(Math.pow(i/255,1/2.2)*255));
  function renderCalloutPreview(hit,layer){
    const entry=layer.meshes.find(m=>m.mesh===hit.object);
    const baseMat=(entry?.original||hit.object.material).clone();
    baseMat.clippingPlanes=[];
    const solo=new T.Mesh(hit.object.geometry,baseMat);
    hit.object.updateWorldMatrix(true,false);
    solo.matrixAutoUpdate=false;
    solo.matrix.copy(hit.object.matrixWorld);
    if(hit.object.isInstancedMesh&&hit.instanceId!==undefined){
      const instM=new T.Matrix4();
      hit.object.getMatrixAt(hit.instanceId,instM);
      solo.matrix.multiply(instM);
    }
    solo.updateMatrixWorld(true);
    detailScene.add(solo);
    const box=new T.Box3().setFromObject(solo);
    const center=box.getCenter(new T.Vector3());
    const size=box.getSize(new T.Vector3());
    const span=Math.max(size.x,size.y,size.z,18);
    const aspect=320/220, halfH=span*0.72, halfW=halfH*aspect;
    detailCam.left=-halfW;detailCam.right=halfW;detailCam.top=halfH;detailCam.bottom=-halfH;
    detailCam.updateProjectionMatrix();
    const dir=camera.position.clone().sub(controls.target).normalize();
    detailCam.position.copy(center).addScaledVector(dir,1200);
    detailCam.lookAt(center);
    detailCam.updateMatrixWorld();
    const prevTarget=renderer.getRenderTarget();
    renderer.setRenderTarget(detailRT);
    renderer.clear();
    renderer.render(detailScene,detailCam);
    renderer.readRenderTargetPixels(detailRT,0,0,320,220,detailPixels);
    renderer.setRenderTarget(prevTarget);
    detailScene.remove(solo);
    baseMat.dispose();
    const cv=get('callout-canvas');
    const ctx=cv.getContext('2d');
    const img=ctx.createImageData(320,220);
    for(let y=0;y<220;y++){
      const srcRow=(219-y)*320*4, dstRow=y*320*4;
      for(let x=0;x<320*4;x+=4){
        img.data[dstRow+x]=srgbLUT[detailPixels[srcRow+x]];
        img.data[dstRow+x+1]=srgbLUT[detailPixels[srcRow+x+1]];
        img.data[dstRow+x+2]=srgbLUT[detailPixels[srcRow+x+2]];
        img.data[dstRow+x+3]=255;
      }
    }
    ctx.putImageData(img,0,0);
  }
  function showExplodeCallout({hit,layer,explodedPoint}){
    calloutTarget=explodedPoint;
    const x=hit.point.x+9575,y=5600-hit.point.z;
    let space=spaces.find(s=>maskMap.contains(s,x,y));
    if(!space){
      let minD=Infinity;
      for(const s of spaces){
        const d=Math.hypot(x-s.point[0],y-s.point[1]);
        if(d<minD){minD=d;space=s;}
      }
    }
    const title=layer.name+' · '+space.name;
    get('callout-title').textContent=title;
    renderCalloutPreview(hit,layer);
    get('callout-canvas-btn').onclick=()=>{
      const large=get('photo-large');
      large.src=get('callout-canvas').toDataURL('image/png');
      large.alt=title+' · 构件局部放大';
      get('photo-dialog').showModal();
    };
    const wrap=get('callout-photo-wrap');
    if(space.photos.length){
      const pIdx=nearestPhoto(space,x,y);
      const [file,ptitle]=space.photos[pIdx];
      get('callout-photo').src='./gallery/'+file+'.webp';
      get('callout-photo').alt=ptitle;
      get('callout-photo-cap').textContent=ptitle;
      get('callout-photo-btn').onclick=()=>{
        select(space,false,pIdx);
        get('photo-dialog').showModal();
        refreshPhoto();
      };
      wrap.hidden=false;
      get('callout-note').textContent=space.note;
    }else{
      wrap.hidden=true;
      get('callout-note').textContent=space.note;
    }
    get('explode-callout').hidden=false;
    updateCalloutLine();
  }
  function updateCalloutLine(){
    const svg=get('callout-line');
    const card=get('explode-callout');
    if(!calloutTarget||panel!=='explode'||card.hidden){svg.setAttribute('hidden','');return;}
    const q=calloutTarget.clone().project(camera);
    if(Math.abs(q.x)>1.05||Math.abs(q.y)>1.05){svg.setAttribute('hidden','');return;}
    const w=mount.clientWidth,h=mount.clientHeight;
    const x1=(q.x+1)*0.5*w, y1=(1-q.y)*0.5*h;
    const stageRect=mount.parentElement.getBoundingClientRect();
    const cardRect=card.getBoundingClientRect();
    const x2=cardRect.left-stageRect.left;
    const y2=cardRect.top-stageRect.top+cardRect.height*0.5;
    const line=svg.querySelector('line'), dot=svg.querySelector('circle');
    line.setAttribute('x1',x1.toFixed(1));line.setAttribute('y1',y1.toFixed(1));
    line.setAttribute('x2',x2.toFixed(1));line.setAttribute('y2',y2.toFixed(1));
    dot.setAttribute('cx',x1.toFixed(1));dot.setAttribute('cy',y1.toFixed(1));
    svg.removeAttribute('hidden');
  }

  let drawQueued=0;
  function scheduleDraw(){
    if(!drawQueued)drawQueued=requestAnimationFrame(()=>{drawQueued=0;draw();});
  }
  const tmpDir=new T.Vector3(), tmpProj=new T.Vector3();
  function draw(){
    if(mount.hidden || !mount.clientWidth)return;
    tmpDir.copy(camera.position).sub(controls.target).normalize();
    const straight=Math.max(Math.abs(tmpDir.x),Math.abs(tmpDir.z));
    const facing=maskMap.uniforms.facing.value;
    facing.set(0,0);
    if(isolated&&straight>.44){
      if(Math.abs(tmpDir.x)>Math.abs(tmpDir.z)*1.45)facing.x=Math.sign(tmpDir.x)*24;
      else if(Math.abs(tmpDir.z)>Math.abs(tmpDir.x)*1.45)facing.y=-Math.sign(tmpDir.z)*24;
      else if(isolated===spaces[4]||isolated===spaces[12]||isolated===spaces[2])facing.set(tmpDir.x,-tmpDir.z).normalize().multiplyScalar(24);
    }
    renderer.render(scene,camera);
    for(const [label,p,space] of labels){
      tmpProj.copy(p).project(camera);label.hidden=panel!=='view'||active!==overview||camera!==ortho||Math.abs(tmpProj.x)>.91||Math.abs(tmpProj.y)>.92;
      label.style.left=(tmpProj.x+1)*50+'%';label.style.top=(1-tmpProj.y)*50+'%';
    }
    updateCalloutLine();
  }
  function reset(){
    controls.target.set(-50,15,-18);
    camera.position.set(1060,1480,1430);camera.zoom=1;camera.updateProjectionMatrix();controls.update();draw();
  }
  const homeTarget=new T.Vector3(-50,15,-18);
  const homeOffset=new T.Vector3(1110,1465,1448);
  let animation=0;
  focusSpace=(space,angle,deferCaps=false)=>{
    cancelAnimationFrame(animation);
    useCamera(ortho);
    const box=space===overview?bounds:space.box;
    const [l,r,b,t]=box;
    const planes=space===overview?cut:[cut[0],...rectPlanes(box)];
    section(512n,planes,space===overview?0:2,deferCaps);
    const target=space===overview?homeTarget:new T.Vector3((l+r)/2-9575,48,5600-(b+t)/2);
    const offset=angle?new T.Vector3(angle[1]*1500,1180,angle[2]*1500):space===overview?homeOffset:space.direction
      ? new T.Vector3(-space.direction[1]*950,1250,space.direction[0]*950)
      :homeOffset;
    const end=target.clone().add(offset);
    if(camera.position.y<0)camera.position.copy(homeTarget).add(homeOffset);
    const zoom=space===overview?1:Math.min(6,1.86*Math.min(ortho.right,ortho.top/.83)/(Math.hypot(r-l,t-b)+65));
    const fromTarget=controls.target.clone(),fromPosition=camera.position.clone(),fromZoom=camera.zoom;
    const start=performance.now();
    function frame(now){
      const progress=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,(now-start)/420);
      const eased=1-(1-progress)**3;
      controls.target.lerpVectors(fromTarget,target,eased);
      camera.position.lerpVectors(fromPosition,end,eased);
      camera.zoom=T.MathUtils.lerp(fromZoom,zoom,eased);
      camera.updateProjectionMatrix();controls.update();draw();
      if(progress<1) animation=requestAnimationFrame(frame);
    }
    animation=requestAnimationFrame(frame);
  };
  function fitProjection(){
    if(!mount.clientWidth)return;
    const aspect=mount.clientWidth/mount.clientHeight;
    const collapsed=document.body.classList.contains('aside-collapsed');
    const half=collapsed?Math.max(510,840/aspect):Math.max(610,940/aspect);
    ortho.left=-half*aspect;ortho.right=half*aspect;ortho.top=half;ortho.bottom=-half;
    ortho.updateProjectionMatrix();perspective.aspect=aspect;perspective.updateProjectionMatrix();
    camera.updateProjectionMatrix();renderer.setSize(mount.clientWidth,mount.clientHeight,false);draw();
  }
  new ResizeObserver(fitProjection).observe(mount);
  get('toggle-aside').onclick=()=>{
    const collapsed=document.body.classList.toggle('aside-collapsed');
    const btn=get('toggle-aside');
    btn.setAttribute('aria-expanded',String(!collapsed));
    btn.textContent=collapsed?'⇤ 展开面板':'收起面板 ⇥';
    btn.title=collapsed?'展开右侧空间面板':'收起右侧空间面板';
    fitProjection();
  };
  controls.addEventListener('change',()=>{
    if(pivot){
      const shift=pivot.point.clone().sub(camera.localToWorld(pivot.local.clone()));
      camera.position.add(shift);controls.target.add(shift);
    }
    scheduleDraw();
  });
  controls.addEventListener('start',()=>cancelAnimationFrame(animation));
  get('reset').onclick=()=>{if(panel==='explode')explodeFrame();else select(overview,true);};
  get('soft').onclick=()=>{showSoft=!showSoft;syncSoft();draw();};
  let explosionValue=1, explodeGap=Number(get('explode-gap').value)||260, explodeAnimation=0;
  function explodeFrame(){
    cancelAnimationFrame(animation);
    const totalH=explosionValue*explodeGap*5;
    controls.target.set(0,Math.max(80,totalH*0.52),0);
    camera.position.copy(controls.target).add(new T.Vector3(1330,900,1520));
    camera.zoom=Math.min(.68,780/Math.max(1050,totalH+420));
    camera.updateProjectionMatrix();controls.update();draw();
  }
  function spread(value){
    explosionValue=value;
    get('explode-amount').value=Math.round(value*100);
    exploded.update(value,true,explodeGap);draw();
  }
  get('explode-amount').oninput=event=>{cancelAnimationFrame(explodeAnimation);spread(Number(event.target.value)/100);};
  get('explode-gap').oninput=event=>{
    cancelAnimationFrame(explodeAnimation);
    explodeGap=Number(event.target.value);
    spread(explosionValue);
    explodeFrame();
  };
  get('explode-play').onclick=()=>{
    cancelAnimationFrame(explodeAnimation);
    const from=explosionValue,to=from>.5?0:1,start=performance.now();
    const animate=now=>{
      const t=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,(now-start)/650);
      spread(T.MathUtils.lerp(from,to,t*t*(3-2*t)));
      if(t<1)explodeAnimation=requestAnimationFrame(animate);
    };
    explodeAnimation=requestAnimationFrame(animate);
  };
  for(const layer of exploded.layers){
    const label=document.createElement('label'),check=document.createElement('input');
    check.type='checkbox';check.checked=true;
    check.onchange=()=>{layer.visible=check.checked;spread(explosionValue);};
    label.append(check,layer.name);get('layers').append(label);
  }
  updateMode=(deferCaps=false)=>{
    cancelAnimationFrame(explodeAnimation);
    if(panel==='explode'){useCamera(ortho);clearSection();syncSoft();exploded.update(explosionValue,true,explodeGap);explodeFrame();}
    else if(panel==='view'){hideExplodeCallout();exploded.update(0,false,explodeGap);focusSpace(active,null,deferCaps);}
    else{hideExplodeCallout();}
  };
  reset();
  updateMode(true);
  if(active!==overview)focusSpace(active,null,true);
  // Let the first usable model frame reach the screen before building outlines, caps, and decoding textures.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    lines=sectionEdges(meshes,512n,{children:[]});
    softLines=sectionEdges(extras,512n,{children:[]});
    for(const m of [lines.material,softLines.material]){maskMap.bind(m,false);m.clippingPlanes=clips;}
    softLines.visible=soft.visible;
    outlines.add(lines,softLines);
    outlines.visible=panel==='view'&&camera===ortho;
    draw();
    requestAnimationFrame(()=>{
      if(panel==='view'&&camera===ortho){
        const mask=512n;
        for(const plane of clips)ensureCap(mask,clips,plane);
        draw();
      }
    });
    Promise.all([
      fetch('./surfaces/textures.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json();}),
      fetch('./surfaces/textures.bin').then(r=>{if(!r.ok)throw Error(r.status);return r.blob();})
    ]).then(loadTextures,()=>loadTextures(null));
  }));
}

function buildSoft(){
  const furniture=new T.Group(); furniture.name='补建软装';
  const box=new T.BoxGeometry(1,1,1);
  const cylinder=new T.CylinderGeometry(.5,.5,1,30).rotateX(Math.PI/2);
  const leaf=new T.SphereGeometry(.5,10,6);
  const materials=Object.fromEntries(Object.entries({cloth:'#bebbad',oak:'#57382b',seat:'#3e5146',rim:'#9e784c',porcelain:'#ede5d2',plant:'#52734b',vase:'#365951'}).map(([name,color])=>[name,new T.MeshStandardMaterial({color,roughness:.85})]));
  function part(parent,geometry,material,x,y,z,w,l,h,rotation=0){
    const mesh=new T.Mesh(geometry,materials[material]);mesh.position.set(x,y,z);mesh.scale.set(w,l,h);mesh.rotation.z=rotation;parent.add(mesh);
  }
  function dining(name,x,y,count,diameter,round,angle=0){
    const g=new T.Group();g.name=name;g.position.set(x,y,0);g.rotation.z=angle;furniture.add(g);
    const top=round?cylinder:box;
    part(g,cylinder,'oak',0,0,14,12,12,28);
    part(g,top,'oak',0,0,28,diameter,diameter,2.8);
    part(g,top,'cloth',0,0,29.9,diameter+2,diameter+2,1.2);
    if(round)part(g,cylinder,'rim',0,0,31,diameter*.49,diameter*.49,1.2);
    part(g,cylinder,'vase',0,0,33,3.5,3.5,5);
    part(g,leaf,'plant',0,0,36,7,7,2);
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count, distance=diameter/2+12;
      const c=new T.Group();c.position.set(Math.cos(a)*distance,Math.sin(a)*distance,0);c.rotation.z=a;g.add(c);
      for(const dx of [-6,6])for(const dy of [-6,6])part(c,box,'oak',dx,dy,8,1.5,1.5,16);
      part(c,box,'seat',0,0,17,15,16,3);
      part(c,box,'oak',7,0,23,2,15,13);
      part(g,cylinder,'porcelain',Math.cos(a)*(diameter/2-9),Math.sin(a)*(diameter/2-9),31,6,6,.6);
    }
  }
  const rooms=[
    [8906,5468,8,66],[9140,5236,10,78],[9341,5230,10,78],[9655,5238,12,92],
    [9690,5475,6,61],[9500,6020,8,68],[9702,5819,6,61]
  ];
  rooms.forEach(([x,y,chairs,size],i)=>dining('包间圆桌 '+(i+1),x,y,chairs,size,true));
  const a=Math.PI/4;
  for(const [u,v] of [[-47,-71],[47,-71],[-47,0],[47,0],[-47,71],[47,71]]){
    dining('中厅四人餐桌',9330+u*Math.cos(a)-v*Math.sin(a),5610+u*Math.sin(a)+v*Math.cos(a),4,36,false,a);
  }
  return furniture;
}
