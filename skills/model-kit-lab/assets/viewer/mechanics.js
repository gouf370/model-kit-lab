import * as T from 'three';
import {finish} from './finish.js';
const vec=a=>new T.Vector3(...a);
export function ink(p,layer=1){
  const child=new T.Group();
  child.userData.layer=layer;
  p.add(child);
  return child;
}
export function put(p,geometry,color,x=0,y=0,z=0){
  if(!geometry.attributes.normal)geometry.computeVertexNormals();
  let parent=p,layer=0;
  while(parent&&!parent.userData.piece){
    layer=layer||parent.userData.layer||0;
    parent=parent.parent;
  }
  if(!parent)throw Error('造型必须关联一个零件');
  const mesh=new T.Mesh(geometry,finish(color,!!layer));
  mesh.userData.key=parent.userData.key;
  mesh.userData.layer=layer;
  mesh.position.set(x,y,z);
  mesh.renderOrder=layer?4+layer:(mesh.material.transparent?2:0);
  p.add(mesh);
  return mesh;
}
export function box(p,color,x,y,z,w,h,d){
  return put(p,new T.BoxGeometry(w,h,d),color,x,y,z);
}
export function cyl(p,color,x,y,z,r,h,axis='y',segments=24){
  const m=put(p,new T.CylinderGeometry(r,r,h,segments),color,x,y,z);
  const axisVec=typeof axis==='string'?{x:[1,0,0],y:[0,1,0],z:[0,0,1]}[axis]:axis;
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vec(axisVec).normalize());
  return m;
}
export function pipe(p,color,from,to,r,segments=12){
  const a=vec(from),b=vec(to),mid=a.clone().lerp(b,.5);
  return cyl(p,color,...mid.toArray(),r,a.distanceTo(b),b.sub(a).toArray(),segments);
}
export function poly(p,color,x,y,z,points,depth){
  const path=new T.Shape(points.map(v=>new T.Vector2(...v)));
  const geometry=new T.ExtrudeGeometry(path,{depth,bevelEnabled:false}).translate(0,0,-depth/2);
  return put(p,geometry,color,x,y,z);
}
// XY profile and cutouts define the end faces. The bevel expands the outside
// and narrows openings at the middle. The requested depth includes both bevels.
export function panel(p,color,x,y,z,shape,depth,{bevel=0,curveSegments=16}={}){
  if(shape?.type!=='Shape'||!Number.isFinite(depth)||!Number.isFinite(bevel)||bevel<0||
     depth<=2*bevel||!Number.isInteger(curveSegments)||curveSegments<1)
    throw Error('开孔面板需要闭合轮廓、正厚度和小于半厚的倒角');
  const slab=depth-2*bevel;
  const geometry=new T.ExtrudeGeometry(shape,{
    depth:slab,curveSegments,bevelEnabled:bevel>0,bevelSegments:1,
    bevelThickness:bevel,bevelSize:bevel
  });
  geometry.translate(0,0,-slab/2);
  return put(p,geometry,color,x,y,z);
}
export function loft(p,color,x,y,z,rows){
  if(rows.length<2)throw Error('loft 需要至少两个截面');
  const rings=rows.map(([yy,w,d,dz=0,dx=0,ch=.14])=>{
    const a=w/2,b=d/2,c=Math.min(w,d)*Math.max(.001,Math.min(ch,.499));
    if(!(w>0&&d>0))throw Error('截面的宽度和深度应大于零');
    return [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]
      .map(([u,v])=>[u+dx,yy,v+dz]);
  });
  const pos=[],tri=(a,b,c)=>pos.push(...a,...b,...c);
  const bottom=rings[0],top=rings.at(-1);
  for(let j=1;j<7;j++){tri(bottom[0],bottom[j],bottom[j+1]);tri(top[0],top[j+1],top[j])}
  for(let i=1;i<rings.length;i++){
    if(rows[i][0]<=rows[i-1][0])throw Error('loft 截面应按高度递增');
    const a=rings[i-1],b=rings[i];
    for(let j=0;j<8;j++){
      const k=(j+1)%8;
      tri(a[j],b[j],b[k]);tri(b[k],a[k],a[j]);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.computeVertexNormals();
  return put(p,g,color,x,y,z);
}
// Generate an inclined cap in a single plane and align it to a local growth direction.
export function facet(p,color,root,direction,length,radius,{sides=6,slope=.22,taper=.72,roll=0}={}){
  if(!(vec(direction).lengthSq()>0&&length>0&&radius>0&&taper>0&&Number.isInteger(sides)&&sides>=3))throw Error('无效晶柱');
  const ring=(end)=>Array.from({length:sides},(_,j)=>{
    const a=2*Math.PI*j/sides+roll,r=radius*(end?taper:1),u=r*Math.cos(a),v=r*Math.sin(a);
    return [u,end?length+slope*u:0,v];
  });
  const a=ring(false),b=ring(true),pos=[];
  for(let j=0;j<sides;j++){
    const k=(j+1)%sides;
    pos.push(...a[j],...b[j],...b[k],...b[k],...a[k],...a[j]);
    if(j>0&&k!==0)pos.push(...a[0],...a[j],...a[k],...b[0],...b[k],...b[j]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.computeVertexNormals();
  const m=put(p,g,color,...root);
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vec(direction).normalize());
  return m;
}
