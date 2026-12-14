import * as T from 'three';

export function createLayers(root,soft,cut,sourceMaterials){
  const labels=['楼地面','墙体与饰面','家具与软装','装饰吊顶','吊顶面','上部结构'];
  const layers=labels.map((name,index)=>({name,index,offset:{value:0},visible:true,meshes:[]}));
  const sectionMask=512n;
  const materialCache=new Map();
  const box=new T.Box3();
  const size=new T.Vector3();
  const center=new T.Vector3();
  const animatedMaterials=[];
  root.updateMatrixWorld(true);
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.geometry.computeBoundingBox();
    if(mesh.isInstancedMesh){
      mesh.computeBoundingBox();
      box.copy(mesh.boundingBox).applyMatrix4(mesh.matrixWorld);
    } else {
      box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    }
    box.getSize(size);box.getCenter(center);
    let parent=mesh.parent, added=false;
    while(parent){if(parent===soft){added=true;break;} parent=parent.parent;}
    const horizontal=size.y<Math.max(2,Math.min(size.x,size.z)*.16);
    let index=added?2:box.max.y<8?0:box.min.y>118?5:box.min.y>84?(horizontal&&size.x*size.z>5500?4:3):size.y>65?1:2;
    if(!added && center.y>146)index=5;
    const layer=layers[index];
    const original=mesh.material;
    const key=original.id+':'+index;
    if(!materialCache.has(key)){
      const mat=original.clone();
      mat.clippingPlanes=cut;
      mat.onBeforeCompile=shader=>{
        shader.uniforms.layerOffset=layer.offset;
        shader.vertexShader='uniform float layerOffset;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          mvPosition += viewMatrix * vec4(0.0,layerOffset,0.0,0.0);
          gl_Position = projectionMatrix * mvPosition;
        `);
      };
      materialCache.set(key,mat);
      animatedMaterials.push(mat);
    }
    mesh.frustumCulled=false;
    mesh.userData.layer=layer;
    layer.meshes.push({mesh,added,original,animated:materialCache.get(key)});
    if(!added)mesh.visible=(mesh.userData.mask & sectionMask)!==0n;
  });

  function update(value,exploded,gap=260){
    for(const layer of layers){
      layer.offset.value=value*layer.index*gap;
      for(const {mesh,added,original,animated} of layer.meshes){
        mesh.material=exploded?animated:original;
        mesh.visible=exploded ? layer.visible : added || Boolean(mesh.userData.mask & sectionMask);
      }
    }
    for(const mat of sourceMaterials)mat.clippingPlanes=cut;
    for(const mat of animatedMaterials)mat.clippingPlanes=cut.slice(1);
  }
  return {layers,update};
}
