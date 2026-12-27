import {Euler,Vector3} from 'three';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';
import {ink,put,box} from './mechanics.js';

// Center, width, height, depth and orientation use the finished model's coordinates.
// Project onto a single mesh in its assembled pose and retain the owning piece.
export function project(piece,mesh,center,size,angles=[0,0,0],color=0xb23932,layer=1){
  if(mesh.userData.key!==piece.userData.key)throw Error('贴花跨越了分件');
  piece.updateWorldMatrix(true,true);
  const pos=piece.localToWorld(new Vector3(...center));
  const frame=new Euler(...angles);
  const geom=new DecalGeometry(mesh,pos,frame,new Vector3(...size));
  if(!geom.attributes.position.count)throw Error('贴花未命中目标表面');
  geom.applyMatrix4(piece.matrixWorld.clone().invert());
  return put(ink(piece,layer),geom,color);
}
export function warning(piece,center,width,color=0xc84640,layer=1){
  const g=ink(piece,layer);
  g.position.set(...center);
  box(g,color,-.31*width,0,0,.36*width,.105*width,.001);
  box(g,color,.22*width,0,0,.55*width,.105*width,.001);
  return g;
}
