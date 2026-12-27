import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import * as assembly from './kit.js';
import {createKit,currentPose,defaultState,reveal,frameBounds,variantOf} from './rig.js';
const info=JSON.parse(fs.readFileSync('model.json','utf8'));
const release=process.argv.includes('--release');
const kit=createKit(assembly.build);
const triple=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
assert.ok(kit.groups.length&&kit.parts.length,'模型缺少分件');
for(const g of kit.groups){
  const d=g.userData;
  assert.ok(d.name&&g.children.length&&triple(d.pos)&&triple(d.dir),'组信息不全 '+d.key);
  assert.ok(d.angle.length===2&&d.angle.every(Number.isFinite),'相机参数 '+d.key);
  if(d.action)assert.ok(Array.isArray(d.action)&&d.action.length===2,'机构动作两端 '+d.key);
}
let faces=0,meshes=0;
for(const p of kit.parts){
  const d=p.userData;
  assert.ok(d.key&&typeof d.key==='string'&&p.name&&typeof d.code==='string'&&triple(d.dir),'零件错误 '+d.key);
  assert.ok(Number.isInteger(d.page)&&d.page>=0,'文件页错误 '+d.key);
  for(const m of [d.motion||[]].flat()){
    assert.ok(kit.byGroup.get(m.driver||d.group)?.userData.action,'机构缺少对应的动作 '+d.key);
    if(m.angle!==undefined)assert.ok(Number.isFinite(m.angle)&&triple(m.pivot)&&triple(m.axis)&&Math.hypot(...m.axis)>1e-9,'轴心或方向错误 '+d.key);
    if(m.shift)assert.ok(triple(m.shift),'平移错误 '+d.key);
  }
  if(d.visibleIn)assert.ok(Object.hasOwn(p.parent.userData.variants||{open:'',closed:''},d.visibleIn),'未知选装件 '+d.key);
  let count=0;
  const layers=new Set();
  p.traverse(m=>{
    if(!m.isMesh)return;
    assert.equal(m.userData.key,d.key,'网格和零件关联不一致');
    assert.ok([0,1,2].includes(m.userData.layer),'贴纸层错误');
    const geom=m.geometry, a=geom.attributes;
    assert.ok(a.position.count>=3&&a.normal?.count===a.position.count,'顶点或法线错误 '+d.key);
    for(const attr of Object.values(a))assert.ok(attr.array.every(Number.isFinite),'网格值非有限 '+d.key);
    if(geom.index)assert.ok(geom.index.array.every(i=>i<a.position.count),'越界索引 '+d.key);
    const n=(geom.index?.count||a.position.count)/3;
    assert.ok(Number.isInteger(n)&&n>0,'三角面不完整 '+d.key);
    if(!m.userData.layer)count++;
    else layers.add(m.userData.layer);
    faces+=n;meshes++;
  });
  assert.ok(count,'缺少本体 '+d.key);
  if(d.markings!==undefined){
    assert.ok(Array.isArray(d.markings),'贴花索引需为数组 '+d.key);
    for(const mark of d.markings){
      assert.ok(mark&&[mark.number,mark.text].some(x=>typeof x==='string'&&x.trim()),'缺少贴花编号或字样 '+d.key);
      for(const k of ['number','kind','text'])if(mark[k]!==undefined)assert.equal(typeof mark[k],'string','贴花字段需保留原字串 '+d.key);
      assert.ok(layers.has(mark.layer??1),'贴花索引没有对应的可见层 '+d.key);
    }
  }
}
for(const decals of ['plain','guide','photo']){
  currentPose(kit,{...defaultState(),decals});
  for(const part of kit.parts)part.traverse(m=>{
    if(!m.isMesh)return;
    const layer=m.userData.layer;
    const expected=layer===0||(layer===1?decals!=='plain':decals==='photo');
    assert.equal(m.visible,expected,'贴花显隐错误 '+part.userData.key+' '+decals);
  });
}
const s=defaultState();
currentPose(kit,s);
const original=kit.parts.map(p=>p.matrixWorld.clone());
const size=frameBounds(kit).getSize(new Vector3());
assert.ok(size.toArray().every(n=>Number.isFinite(n)&&n>0),'主体边界异常');
let positions=0,inspected=0;
for(const g of kit.groups.filter(g=>g.userData.action)){
  for(let step=0;step<=100;step++){
    const probe=defaultState();
    probe.motion[g.userData.key]=step/100;
    currentPose(kit,probe);
    for(const p of kit.parts){
      assert.ok(p.matrixWorld.elements.every(Number.isFinite),'姿态错误 '+p.name);
      assert.ok(Math.abs(p.matrixWorld.determinant()-1)<1e-6,'发生缩放 '+p.name);
      const m=p.userData.motion;
      if(!m||Array.isArray(m)||!m.pivot||m.shift)continue;
      const pin=new Vector3(...m.pivot);
      assert.ok(pin.clone().applyMatrix4(p.matrix).distanceTo(pin)<1e-6,'转轴漂移 '+p.name);
      const tip=pin.add(new Vector3(...m.axis).normalize());
      assert.ok(tip.clone().applyMatrix4(p.matrix).distanceTo(tip)<1e-6,'轴向漂移 '+p.name);
    }
    positions++;
  }
}
for(const t of [0,.5,1]){
  const probe=defaultState();probe.spread=t;
  currentPose(kit,probe);
  assert.ok(!frameBounds(kit).isEmpty());
}
for(const p of kit.parts){
  const probe=defaultState();
  reveal(p,probe);
  probe.solo=p.userData.key;
  currentPose(kit,probe);
  assert.deepEqual(kit.parts.filter(q=>q.visible).map(q=>q.userData.key),[probe.solo]);
  probe.solo='';currentPose(kit,probe);
  for(const q of p.parent.children)if(q.userData.visibleIn)assert.equal(q.visible,q.userData.visibleIn===variantOf(p.parent,probe));
  probe.hidden.add(p.userData.key);currentPose(kit,probe);assert.ok(!p.visible);
  probe.hidden.clear();currentPose(kit,probe);assert.ok(p.visible);
  inspected++;
}
currentPose(kit,s);
kit.parts.forEach((p,i)=>assert.ok(p.matrixWorld.equals(original[i]),'复位漂移 '+p.name));
if(info.manual){
  const url=new URL(info.manual);
  assert.ok(/^https?:$/.test(url.protocol)&&!url.username&&!url.password,'手册链接应为公开地址');
}
assert.ok(info.copyrightOwner&&info.name,'请核实产品和权利人');
const demo=assembly.sample===true||[info.name,info.id,info.grade,...kit.groups.map(g=>g.name)].some(n=>/勘探舱|探测舱|^(D-01|DEMO|待核实套件)$/i.test(n));
if(release){
  assert.ok(!demo,'还存在练习模型。请替换 kit.js 和相关元数据后再交付');
  assert.ok(!kit.parts.some(p=>/^(?:D-01|E-02)$/.test(p.userData.code)&&/中央内架|侧折板/.test(p.name)),'仍有练习件');
}else if(demo)console.warn('仅供开发的练习件，请勿发布。');
console.log(JSON.stringify({groups:kit.groups.length,parts:inspected,meshes,faces,actionSamples:positions,worldSize:size.toArray().map(n=>+n.toFixed(3))}));
console.log('仅核查几何数据、刚体变换与可见性状态。仍需实拍比对、表面交叉和实际点选验证。');
