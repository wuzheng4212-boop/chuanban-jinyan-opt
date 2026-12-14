import * as THREE from 'three';

export function rectPlanes([left,right,bottom,top]) {
  return [
    new THREE.Plane(new THREE.Vector3(1,0,0),-left),
    new THREE.Plane(new THREE.Vector3(-1,0,0),right),
    new THREE.Plane(new THREE.Vector3(0,0,-1),-bottom),
    new THREE.Plane(new THREE.Vector3(0,0,1),top)
  ];
}

// Intersect the model's triangles with the horizontal cut. Fill closed
// contours per SketchUp group so independent solids can overlap safely.
export function sectionCap(meshes, mask, plane) {
  const toCut = new THREE.Quaternion().setFromUnitVectors(plane.normal,new THREE.Vector3(0,-1,0));
  const level = plane.constant;
  const byGroup = new Map();
  const box = new THREE.Box3();
  const inst = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  const vertices = [new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  for (const [mesh,visibility] of meshes) {
    if (!(mask & visibility)) continue;
    const position = mesh.geometry.getAttribute('position');
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    for (let idx = 0; idx < count; idx++) {
      world.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(idx, inst);
        world.multiply(inst);
      }
      if(!box.copy(mesh.geometry.boundingBox).applyMatrix4(world).intersectsPlane(plane)) continue;
      const key = mesh.isInstancedMesh ? (mesh.id + ':' + idx) : mesh.parent;
      let edges = byGroup.get(key);
      if (!edges) { edges = []; byGroup.set(key, edges); }
      for (let i=0;i<position.count;i+=3) {
        vertices[0].fromBufferAttribute(position,i).applyMatrix4(world).applyQuaternion(toCut);
        vertices[1].fromBufferAttribute(position,i+1).applyMatrix4(world).applyQuaternion(toCut);
        vertices[2].fromBufferAttribute(position,i+2).applyMatrix4(world).applyQuaternion(toCut);
        const points = [];
        for (let j=0;j<3;j++) {
          const a=vertices[j], b=vertices[(j+1)%3];
          if ((a.y >= level) === (b.y >= level)) continue;
          const t=(level-a.y)/(b.y-a.y);
          points.push([a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t]);
        }
        if (points.length !== 2 || Math.abs(points[0][0]-points[1][0]) < .001) continue;
        if (points[0][0] > points[1][0]) points.reverse();
        edges.push(points);
      }
    }
  }
  const triangles = [];
  const y = level-.035;
  const at = (edge,x)=> edge[0][1]+(edge[1][1]-edge[0][1])*(x-edge[0][0])/(edge[1][0]-edge[0][0]);
  for (const edges of byGroup.values()) {
    if (!edges.length) continue;
    const stopSet = new Set();
    for (let k=0;k<edges.length;k++){
      stopSet.add(edges[k][0][0]);
      stopSet.add(edges[k][1][0]);
    }
    const stops = [...stopSet].sort((a,b)=>a-b);
    edges.sort((a,b)=>a[0][0]-b[0][0]);
    let cursor = 0;
    const active = [];
    for (let i=1;i<stops.length;i++) {
      const left=stops[i-1], right=stops[i], middle=(left+right)/2;
      while (cursor < edges.length && edges[cursor][0][0] < middle) {
        active.push(edges[cursor++]);
      }
      for (let k=active.length-1;k>=0;k--){
        if (active[k][1][0] <= middle) active.splice(k,1);
      }
      if (right-left < .005 || active.length%2 || !active.length) continue;
      active.sort((a,b)=>at(a,middle)-at(b,middle));
      for (let j=0;j<active.length;j+=2) {
        const a=active[j], b=active[j+1];
        if (at(b,middle)-at(a,middle) < .035) continue;
        const al=at(a,left), ar=at(a,right), bl=at(b,left), br=at(b,right);
        triangles.push(left,y,al,right,y,ar,left,y,bl, right,y,ar,right,y,br,left,y,bl);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(triangles,3));
  const cap = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:'#171613',side:THREE.DoubleSide}));
  cap.quaternion.copy(toCut.invert());
  return cap;
}

export function sectionEdges(meshes, mask, furniture) {
  const positions=[];
  const point=new THREE.Vector3();
  const instance=new THREE.Matrix4();
  const world=new THREE.Matrix4();
  const edgeCache=new Map();
  function append(mesh) {
    let cached=edgeCache.get(mesh.geometry);
    if(!cached){
      const geometry=new THREE.EdgesGeometry(mesh.geometry,34);
      cached={geometry,input:geometry.getAttribute('position')};
      edgeCache.set(mesh.geometry,cached);
    }
    const {input}=cached;
    for (let instanceIndex=0;instanceIndex<(mesh.isInstancedMesh?mesh.count:1);instanceIndex++) {
      world.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(instanceIndex,instance);
        world.multiply(instance);
      }
      for(let i=0;i<input.count;i++){
        point.fromBufferAttribute(input,i).applyMatrix4(world);
        positions.push(point.x,point.y,point.z);
      }
    }
  }
  for (const [mesh,visibility] of meshes) {
    if (!(mask & visibility) || mesh.material.transparent) continue;
    append(mesh);
  }
  for (const mesh of furniture.children) append(mesh);
  for (const {geometry} of edgeCache.values()) geometry.dispose();
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  return new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:'#514d46',transparent:true,opacity:.35}));
}

