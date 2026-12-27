import {BufferGeometry, Euler, Float32BufferAttribute, Matrix4, ShapeGeometry, Vector3} from 'three';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';
import {ink,put,box} from './mechanics.js';

function checkTarget(piece,mesh,center,size,angles,layer){
  let owner=mesh;
  while(owner&&!owner.userData.piece)owner=owner.parent;
  if(!piece?.userData.piece||!mesh?.isMesh||owner!==piece||mesh.userData.key!==piece.userData.key||mesh.userData.layer)
    throw Error('请只向当前零件的本体网格投影');
  const triple=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
  const rotation=triple(angles)||(Array.isArray(angles)&&angles.length===4&&triple(angles.slice(0,3))&&['XYZ','XZY','YXZ','YZX','ZXY','ZYX'].includes(angles[3]));
  if(!triple(center)||!triple(size)||size.some(x=>x<=0)||!rotation||![1,2].includes(layer))
    throw Error('请核对投影中心、正尺寸、欧拉角与贴花层');
  piece.updateWorldMatrix(true,true);
}

// Rectangular patches. Keep the original API: center in piece space, angles in world space.
export function project(piece,mesh,center,size,angles=[0,0,0],color=0xb23932,layer=1){
  checkTarget(piece,mesh,center,size,angles,layer);
  const pos=piece.localToWorld(new Vector3(...center));
  const geom=new DecalGeometry(mesh,pos,new Euler(...angles),new Vector3(...size));
  if(!geom.attributes.position.count)throw Error('贴花未命中目标表面');
  geom.applyMatrix4(piece.matrixWorld.clone().invert());
  return put(ink(piece,layer),geom,color);
}

// Vertices carry [u,v, x,y,z, nx,ny,nz]. Cut in the artwork plane, interpolating
// positions and normals on one receiving triangle at a time, including at a crease.
const side=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const bounds=t=>[Math.min(...t.map(p=>p[0])),Math.max(...t.map(p=>p[0])),
                 Math.min(...t.map(p=>p[1])),Math.max(...t.map(p=>p[1]))];
function clip(poly,a,b){
  const result=[];
  let v=poly.at(-1),d=side(a,b,v);
  for(const w of poly){
    const e=side(a,b,w);
    if((d<0&&e>0)||(d>0&&e<0)){
      const t=d/(d-e);
      result.push(v.map((x,i)=>x+(w[i]-x)*t));
    }
    if(e>=0)result.push(w);
    v=w;d=e;
  }
  return result;
}
function artwork(shapes,segments){
  const paths=Array.isArray(shapes)?shapes:[shapes];
  if(!paths.length||paths.some(p=>!p?.isShape&&p?.type!=='Shape'))throw Error('图案需使用 THREE.Shape');
  const geom=new ShapeGeometry(paths,segments),pos=geom.attributes.position;
  const triangles=[];
  for(let j=0;j<geom.index.count;j+=3){
    const t=[0,1,2].map(k=>{
      const i=geom.index.getX(j+k);
      return [pos.getX(i),pos.getY(i)];
    });
    if(!t.flat().every(Number.isFinite))throw Error('图案含无效坐标');
    const area=side(...t);
    if(Math.abs(area)<1e-12)continue;
    if(area<0)t.reverse();
    triangles.push({t,box:bounds(t)});
  }
  geom.dispose();
  if(!triangles.length)throw Error('图案没有可填充的轮廓');
  return triangles;
}

// Artwork uses [0,1]² with +Y up. All projector parameters are in piece space.
// Use a narrow depth and one receiving mesh. This does not perform a visibility
// pass through multiple overlapping shells. Clip the same art to each part in turn.
export function projectArt(piece,mesh,shapes,{
  center,size,angles=[0,0,0],color=0xb23932,layer=1,curveSegments=12,offset=0
}={}){
  checkTarget(piece,mesh,center,size,angles,layer);
  if(!Number.isInteger(curveSegments)||curveSegments<1||!Number.isFinite(offset)||offset<0)
    throw Error('请核对曲线采样和表面偏移');
  const art=artwork(shapes,curveSegments);
  const relative=new Matrix4().copy(piece.matrixWorld).invert().multiply(mesh.matrixWorld);
  const frame=new Euler(...angles);
  const patch=new DecalGeometry({geometry:mesh.geometry,matrixWorld:relative},
    new Vector3(...center),frame,new Vector3(...size));
  const {position,normal,uv}=patch.attributes;
  const outward=new Vector3(0,0,1).applyEuler(frame);
  const bias=outward.clone().multiplyScalar(offset);
  const pa=new Vector3(),pb=new Vector3(),pc=new Vector3();
  const winding=relative.determinant()<0?-1:1;
  const points=[],normals=[],coords=[];
  const vertex=i=>[uv.getX(i),uv.getY(i),position.getX(i),position.getY(i),position.getZ(i),
                   normal.getX(i),normal.getY(i),normal.getZ(i)];
  for(let i=0;i<position.count;i+=3){
    const facet=[vertex(i),vertex(i+1),vertex(i+2)];
    if(winding<0)facet.reverse();
    // Ignore back walls and edge-on faces, even when the projector spans the whole part.
    if(side(...facet)<=1e-12)continue;
    const [x0,x1,y0,y1]=bounds(facet);
    for(const {t,box} of art){
      if(x1<=box[0]||x0>=box[1]||y1<=box[2]||y0>=box[3])continue;
      let poly=facet;
      for(let k=0;k<3&&poly.length>=3;k++)poly=clip(poly,t[k],t[(k+1)%3]);
      for(let j=2;j<poly.length;j++){
        // A sliver at a shared edge can collapse when written to Float32 buffers.
        const tri=[poly[0],poly[j-1],poly[j]].map(([u,v,x,y,z,nx,ny,nz])=>[
          Math.fround(u),Math.fround(v),Math.fround(x+bias.x),Math.fround(y+bias.y),Math.fround(z+bias.z),nx,ny,nz
        ]);
        if(side(...tri)<=1e-12)continue;
        pa.fromArray(tri[0],2);pb.fromArray(tri[1],2);pc.fromArray(tri[2],2);
        if(pb.sub(pa).cross(pc.sub(pa)).dot(outward)<=0)continue;
        for(const [u,v,x,y,z,nx,ny,nz] of tri){
          coords.push(u,v);
          points.push(x,y,z);
          const len=Math.hypot(nx,ny,nz);
          if(!(len>0))throw Error('投影目标法线无效');
          normals.push(nx/len,ny/len,nz/len);
        }
      }
    }
  }
  patch.dispose();
  if(!points.length)throw Error('图案未命中正向表面，请检查投影方向、深度与轮廓');
  const geom=new BufferGeometry();
  geom.setAttribute('position',new Float32BufferAttribute(points,3));
  geom.setAttribute('normal',new Float32BufferAttribute(normals,3));
  geom.setAttribute('uv',new Float32BufferAttribute(coords,2));
  return put(ink(piece,layer),geom,color);
}

// For explicitly unresolved microprint only. Never substitute these bars for a wordmark.
export function warning(piece,center,width,color=0xc84640,layer=1){
  const g=ink(piece,layer);
  g.position.set(...center);
  box(g,color,-.31*width,0,0,.36*width,.105*width,.001);
  box(g,color,.22*width,0,0,.55*width,.105*width,.001);
  return g;
}

// Numbers are strings: "01", "1" and a circled kana can denote different prints.
// Look up each occurrence on its actual carrier, including split markings.
export function markNames(piece){
  return (piece.userData.markings||[]).map(({number,kind,text})=>
    [kind||'贴花',number,text===number?'':text].filter(Boolean).join(' '));
}
export function markingMatches(piece,query){
  const norm=s=>String(s).normalize('NFC').toLowerCase().replace(/[\s·_-]/gu,'');
  const q=norm(query);
  return (piece.userData.markings||[]).some(({number,kind,text})=>{
    const labels=['贴花','贴纸',kind];
    if(kind?.includes('转印'))labels.push('转印');
    // A prefixed ID is exact. Keep leading zeroes and circled kana distinct.
    if(labels.some(prefix=>prefix&&(norm(prefix)===q||(number&&norm(prefix+number)===q))))return true;
    return (number&&norm(number)===q)||(text&&norm(text).includes(q));
  });
}
