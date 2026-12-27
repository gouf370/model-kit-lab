// npm run proof -- cameras.json before
// npm run proof -- cameras.json after before
// Fixed orthographic crops. Keep the first run outside dist and use a new label on every pass.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {deflateSync,crc32} from 'node:zlib';
import {DirectionalLight,OrthographicCamera,Vector3} from 'three';
import {createKit,currentPose,defaultState} from './rig.js';
import {build} from './kit.js';
import {pixels} from './raster.js';

const [input,label,baseline]=process.argv.slice(2);
const validName=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(x);
assert(input&&validName(label)&&(baseline===undefined||validName(baseline)),
  '用法：node proof.mjs cameras.json 本轮名称 [基准名称]，名称使用字母、数字、短横线或下划线');
const target=path.join('artifacts','proofs',label);
assert(!fs.existsSync(target),'已有同名复核图，请为本轮另取名称');
const views=JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''));
assert(Array.isArray(views)&&views.length,'请至少指定一个复核机位');
const kit=createKit(build);
const names=new Set();
const vector=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
const fields=['name','target','span','pixels','angle','focus','solo','decals','light','motion','variants','spread','wire','metal'];
const normalized=views.map(view=>{
  for(const key of Object.keys(view))assert(fields.includes(key),'未知相机或姿态字段 '+key);
  const {name,target,span,pixels=[960,800],angle=[0,0],focus='',solo='',decals='guide',
    light=.56,motion={},variants={},spread=0,wire=false,metal=1}=view;
  assert(validName(name)&&!names.has(name.toLowerCase()),'机位名称无效或重复');
  names.add(name.toLowerCase());
  assert(vector(target,3)&&Number.isFinite(span)&&span>0&&vector(angle,2)&&Number.isFinite(light),'相机参数无效 '+name);
  assert(vector(pixels,2)&&pixels.every(n=>Number.isInteger(n)&&n>0&&n<=8192)&&pixels[0]*pixels[1]<=16777216,'图像尺寸无效');
  assert(['plain','guide','photo'].includes(decals)&&typeof wire==='boolean'&&Number.isFinite(metal)&&metal>=0,'材质参数无效');
  assert(typeof focus==='string'&&(!focus||kit.byGroup.has(focus)),'找不到分组 '+focus);
  assert(typeof solo==='string'&&(!solo||kit.lookup.has(solo)),'找不到单件 '+solo);
  const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
  assert(unit(spread)&&(!solo||!spread),'拆解程度无效，单件不使用拆解位移');
  for(const dict of [motion,variants])assert(dict&&typeof dict==='object'&&!Array.isArray(dict),'请按组键填写动作或选装状态');
  for(const [key,t] of Object.entries(motion))assert(kit.byGroup.get(key)?.userData.action&&unit(t),'未知动作或超出 0–1 范围 '+key);
  for(const [key,v] of Object.entries(variants)){
    const g=kit.byGroup.get(key);
    assert(g&&Object.hasOwn(g.userData.variants||{closed:1,open:1},v),'选装状态无效 '+key);
  }
  return {name,target,span,pixels,angle,focus,solo,decals,light,motion,variants,spread,wire,metal};
});
if(baseline){
  const dir=path.join('artifacts','proofs',baseline);
  const ref=JSON.parse(fs.readFileSync(path.join(dir,'cameras.json'),'utf8'));
  assert.deepEqual(normalized,ref,'机位、光照或状态与基准不一致。需用同一配置重拍');
  for(const v of ref)assert(fs.existsSync(path.join(dir,v.name+'.png')),'基准图缺失 '+v.name);
}

// RGBA PNG, non-interlaced, filter 0. Node 22.12+ provides crc32.
function png(w,h,rgba){
  function chunk(type,data){
    const out=Buffer.alloc(12+data.length);
    out.writeUInt32BE(data.length,0);out.write(type,4,4,'ascii');data.copy(out,8);
    out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
    return out;
  }
  const header=Buffer.alloc(13);
  header.writeUInt32BE(w,0);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;
  const scan=Buffer.alloc(h*(w*4+1));
  for(let y=0;y<h;y++)scan.set(rgba.subarray(y*w*4,(y+1)*w*4),y*(w*4+1)+1);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);
}

const lamp=new DirectionalLight(),rim=new DirectionalLight();
rim.position.set(-4,2,-5);
kit.scene.add(lamp,rim);
fs.mkdirSync(path.dirname(target),{recursive:true});
fs.mkdirSync(target);
for(const v of normalized){
  const {name,target:center,span,pixels:[w,h],angle:[yaw,pitch],light}=v;
  currentPose(kit,{...defaultState(),...v});
  const cam=new OrthographicCamera(-span*w/h/2,span*w/h/2,span/2,-span/2,.001,200);
  const axis=new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
  cam.position.fromArray(center).addScaledVector(axis,100);
  cam.lookAt(...center);
  lamp.position.set(Math.sin(light)*7,4.6,Math.cos(light)*7);
  const rgba=pixels(kit.scene,cam,w,h);
  assert(rgba.some((c,i)=>i%4===3&&c),'复核图为空，请检查取景、选装与显隐 '+name);
  fs.writeFileSync(path.join(target,name+'.png'),png(w,h,rgba),{flag:'wx'});
}
// An incomplete run never has a valid baseline manifest.
fs.writeFileSync(path.join(target,'cameras.json'),JSON.stringify(normalized,null,2)+'\n',{flag:'wx'});
console.log(target,normalized.length+' 个固定机位。软件渲染只用于检查轮廓、贴标与遮挡。');
