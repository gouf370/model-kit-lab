import * as T from 'three';
import * as shapes from './mechanics.js';
import {palette,style} from './finish.js';

export const views={front:[0,0],side:[Math.PI/2,0],right:[-Math.PI/2,0],rear:[Math.PI,0],oblique:[.53,.24],top:[0,1.5707],bottom:[0,-1.5707]};
const v=(q=[0,0,0])=>new T.Vector3(...q);
export function createKit(build){
  const scene=new T.Scene(),groups=[],parts=[],lookup=new Map(),byGroup=new Map();
  function module(cfg){
    if(!/^[a-z][a-z0-9-]*$/.test(cfg.key)||Object.hasOwn(views,cfg.key)||byGroup.has(cfg.key)||cfg.key==='gear')throw Error('无效组键 '+cfg.key);
    const g=new T.Group();
    g.userData={name:'',page:0,step:'',pos:[0,0,0],dir:[0,0,0],angle:views.oblique,...cfg};
    g.name=cfg.name;
    scene.add(g);groups.push(g);byGroup.set(cfg.key,g);
    return g;
  }
  function piece(g,name,code='',dir=[0,0,0],meta={}){
    if(!groups.includes(g))throw Error('未知组');
    const p=new T.Group(),group=g.userData.key;
    const key=meta.key||group+'-'+(g.children.length+1);
    if(lookup.has(key))throw Error('重复键 '+key);
    p.name=name;
    p.userData={page:g.userData.page,step:g.userData.step,...meta,key,group,piece:true,name,code,dir};
    g.add(p);parts.push(p);lookup.set(key,p);
    return p;
  }
  build({module,piece,T,palette,...shapes});
  const kit={scene,groups,parts,lookup,byGroup};
  currentPose(kit,defaultState());
  return kit;
}
export function defaultState(){
  return {focus:'',solo:'',selected:'',spread:0,hidden:new Set(),motion:{},variants:{},camera:'oblique',gear:true,
    wire:false,inside:false,effects:'mount',decals:'guide',metal:1,light:.56,clarity:.5};
}
export function variantOf(g,s){
  return s.variants[g.userData.key]||g.userData.defaultVariant||'closed';
}
export function relevant(p,s){
  const c=p.userData,g=p.parent.userData;
  return (!s.focus||g.key===s.focus)&&(!s.solo||c.key===s.solo)&&
    (!g.gear||s.gear)&&(!s.inside||c.inside)&&
    (!c.visibleIn||c.visibleIn===variantOf(p.parent,s))&&(!c.effect||s.effects!=='off');
}
export function reveal(p,s){
  const d=p.userData;
  if(d.visibleIn)s.variants[d.group]=d.visibleIn;
  if(p.parent.userData.gear)s.gear=true;
  if(d.effect&&s.effects==='off')s.effects='mount';
  if(s.inside&&!d.inside)s.inside=false;
  s.focus=d.group;s.selected=d.key;s.solo='';
  s.hidden.delete(d.key);
}
// A point x on the part follows pivot + Q(x-pivot) + shift. Reset on every sample.
export function currentPose(kit,s){
  const spread=s.solo?0:s.spread;
  for(const g of kit.groups){
    const d=g.userData;
    g.position.copy(v(d.pos)).addScaledVector(v(d.dir),s.focus?0:spread);
  }
  for(const p of kit.parts){
    const d=p.userData;
    p.visible=!!(relevant(p,s)&&!s.hidden.has(d.key));
    p.position.set(0,0,0);p.quaternion.identity();
    const t=s.motion[d.group]??0;
    // For a linkage, list transforms from the innermost joint to the outermost.
    for(const m of [d.motion||[]].flat()){
      const f=m.driver?(s.motion[m.driver]??0):t;
      const axis=v(m.axis||[0,1,0]).normalize(),pivot=v(m.pivot);
      const q=new T.Quaternion().setFromAxisAngle(axis,(m.angle||0)*f);
      p.position.sub(pivot).applyQuaternion(q).add(pivot).addScaledVector(v(m.shift),f);
      p.quaternion.premultiply(q);
    }
    const dist=d.effect&&s.effects==='spread'&&!s.solo?Math.max(.85,spread):spread;
    p.position.addScaledVector(v(d.dir),dist);
    p.traverse(m=>{
      if(!m.isMesh)return;
      const layer=m.userData.layer;
      m.visible=!layer||(layer===1&&s.decals!=='plain')||(layer===2&&s.decals==='photo');
      style(m,s,p);
    });
  }
  kit.scene.updateMatrixWorld(true);
}
export function frameBounds(kit){
  const box=new T.Box3();
  kit.scene.traverseVisible(m=>{
    if(!m.isMesh)return;
    if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
  });
  return box;
}
