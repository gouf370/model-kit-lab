import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createKit,currentPose,defaultState} from './rig.js';
import {box,panel,put} from './mechanics.js';
import {markingMatches,project,projectArt} from './markings.js';
import {pixels} from './raster.js';

const rect=(x=0,y=0,w=1,h=1)=>new T.Shape().moveTo(x,y).lineTo(x+w,y)
  .lineTo(x+w,y+h).lineTo(x,y+h).closePath();
const opts={center:[0,0,0],size:[2,2,1],color:0xffcc22};
const nearly=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' != '+b);
function area(m){
  const u=m.geometry.attributes.uv;
  let sum=0;
  for(let i=0;i<u.count;i+=3){
    const p=j=>new T.Vector2().fromBufferAttribute(u,i+j);
    const a=p(1).sub(p(0)).cross(p(2).sub(p(0)))/2;
    assert(a>0,'出现反向或退化三角形');
    sum+=a;
  }
  return sum;
}
function make(build){
  const kit=createKit(({module,piece})=>{
    const g=module({key:'test',name:'试片',action:['合','开']});
    const left=piece(g,'左','X',[-2,0,0],{key:'left',markings:[{number:'01',kind:'转印贴',text:'TYPE AX'}],
      motion:{pivot:[0,0,0],axis:[0,1,0],angle:1.1}});
    const right=piece(g,'右','X',[2,0,0],{key:'right'});
    build(left,right);
  });
  return kit;
}

test('折脊两侧独立贴合，内孔贯通，两片法线保持不同',()=>{
  let mark;
  const kit=make(p=>{
    const surface=new T.BufferGeometry();
    const a=[-1,-1,0],b=[0,-1,.25],c=[1,-1,0],d=[-1,1,0],e=[0,1,.25],f=[1,1,0];
    surface.setAttribute('position',new T.Float32BufferAttribute([a,b,e,a,e,d,b,c,f,b,f,e].flat(),3));
    const mesh=put(p,surface,0x103870);
    const shape=rect(.1,.1,.8,.8);
    shape.holes.push(rect(.35,.3,.3,.4));
    mark=projectArt(p,mesh,shape,opts);
  });
  nearly(area(mark),.8*.8-.3*.4);
  const {position:v,normal:n}=mark.geometry.attributes;
  for(let i=0;i<v.count;i+=3){
    const xs=[0,1,2].map(k=>v.getX(i+k));
    assert(!(Math.min(...xs)<-1e-6&&Math.max(...xs)>1e-6));
    for(let j=i;j<i+3;j++){
      nearly(v.getZ(j),.25*(1-Math.abs(v.getX(j))));
      assert(n.getZ(j)>.96);
      if(Math.abs(v.getX(j))>1e-5)assert(n.getX(j)*v.getX(j)>0);
    }
  }
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20);
  camera.position.z=5;
  const draw=decals=>{
    currentPose(kit,{...defaultState(),decals});
    return pixels(kit.scene,camera,160,160);
  };
  const plain=draw('plain'),guide=draw('guide'),photo=draw('photo');
  assert.deepEqual(guide,photo);
  const red=(data,x,y)=>data[4*(160*y+x)];
  assert.equal(red(plain,80,80),red(guide,80,80));
  for(const [x,y] of [[35,80],[125,80],[79,30],[80,30]])assert(red(guide,x,y)>red(plain,x,y)+100);
});

test('薄壳滤除背面，轮廓的镂空与塑件真开孔均保留',()=>{
  make(p=>{
    const body=rect(-1,-1,2,2);
    body.holes.push(rect(-.2,-.2,.4,.4));
    const m=panel(p,0x225577,0,0,0,body,.1);
    const patch=projectArt(p,m,rect(),opts);
    nearly(area(patch),.96);
    const a=patch.geometry.attributes.position;
    for(let i=0;i<a.count;i++)nearly(a.getZ(i),.05);
    const frame=panel(p,0x225577,0,0,0,body,.16,{bevel:.02});
    frame.geometry.computeBoundingBox();
    nearly(frame.geometry.boundingBox.max.z,.08);
    nearly(frame.geometry.boundingBox.min.z,-.08);
    assert.throws(()=>panel(p,0,0,0,0,body,.16,{bevel:.08}));
  });
});

test('跨件印刷逐片裁切，隐藏、拆装、开合及复位不改变贴花与宿主的相对位置',()=>{
  let l,r,extra;
  const kit=make((left,right)=>{
    const a=box(left,0,-.51,0,-.05,.98,2,.1);
    const b=box(right,0,.51,0,-.05,.98,2,.1);
    const art=rect(.1,.35,.8,.3);
    l=projectArt(left,a,art,opts);
    r=projectArt(right,b,art,opts);
    nearly(area(l)+area(r),(.8-.04/2)*.3);
    extra=project(left,a,[-.4,0,0],[.2,.2,.02],[0,0,0],0xffff00,2);
    assert.throws(()=>projectArt(left,b,art,opts),/当前零件/);
    assert.throws(()=>projectArt(left,l,art,opts),/当前零件/);
    assert.throws(()=>projectArt(left,a,art,{...opts,center:[0,0,3]}),/未命中/);
    assert.throws(()=>projectArt(left,a,art,{...opts,layer:0}));
    assert.equal(l.userData.key,'left');
    assert.equal(r.userData.key,'right');
    assert(markingMatches(left,'转印 01'));
    assert(markingMatches(left,'贴花01'));
    assert(markingMatches(left,'type ax'));
    assert(!markingMatches(right,'转印01'));
  });
  const original=l.matrixWorld.clone(),left=kit.lookup.get('left');
  for(const t of [0,.5,1])for(const decals of ['plain','guide','photo']){
    currentPose(kit,{...defaultState(),spread:t,decals,motion:{test:t},selected:'left',metal:2});
    assert.equal(l.visible,decals!=='plain');
    assert.equal(extra.visible,decals==='photo');
    assert.equal(l.material.metalness,l.material.userData.base.metalness);
    assert.equal(l.material.emissive.getHex(),l.material.userData.base.emission);
    assert(l.matrixWorld.equals(left.matrixWorld));
    assert(r.matrixWorld.equals(kit.lookup.get('right').matrixWorld));
    if(t>0)assert(!l.matrixWorld.equals(original));
  }
  currentPose(kit,{...defaultState(),hidden:new Set(['left'])});
  const visible=[];
  kit.scene.traverseVisible(m=>visible.push(m));
  assert(!visible.includes(l)&&visible.includes(r));
  currentPose(kit,defaultState());
  assert(l.matrixWorld.equals(original));
});

test('旋转面、负缩放网格和多条曲线能保留字形方向及字腔',()=>{
  make(p=>{
    const m=box(p,0,.5,0,0,.1,2,2);
    m.scale.z=-1;
    const ring=new T.Shape().absellipse(.25,.5,.2,.4,0,Math.PI*2,false);
    ring.holes.push(new T.Path().absellipse(.25,.5,.1,.3,0,Math.PI*2,true));
    const mark=projectArt(p,m,[ring,rect(.6,.15,.1,.7)],{
      ...opts,angles:[0,Math.PI/2,0],center:[.5,0,0],offset:.0001,curveSegments:24
    });
    const verts=mark.geometry.attributes.position;
    for(let i=0;i<verts.count;i++)nearly(verts.getX(i),.5501);
    const ray=(z)=>new T.Raycaster(new T.Vector3(2,0,z),new T.Vector3(-1,0,0))
      .intersectObject(mark,false).length;
    assert.equal(ray(.5),0);
    assert(ray(.8)>0);
    assert(ray(-.3)>0);
    assert.equal(ray(-.8),0);
    assert(Math.abs(area(mark)-(.05*Math.PI+.07))<.001);
  });
});

test('完整贴纸编号区分 1、01、10 及带圈假名，正文支持分行和局部检索',()=>{
  const tag=(number,text='')=>({userData:{markings:[{number,kind:'转印贴',text}]}});
  for(const code of ['1','01','10','ア','㋐','A','AB']){
    for(const id of ['1','01','10','ア','㋐','A','AB']){
      assert.equal(markingMatches(tag(code),'转印 '+id),code===id);
      assert.equal(markingMatches(tag(code),'贴纸 '+id),code===id);
    }
  }
  assert(markingMatches(tag('A','TYPE\nROAD 15'),'road 15'));
  assert(markingMatches(tag('01'),'转印贴'));
  assert(!markingMatches(tag('A','TYPE'),'贴花 B'));
});

test('四处独立镂空在实色底板上均可见，拾取时墨层和露底都归给同一块塑件',()=>{
  let patch,body;
  const centers=[[.25,.25],[.75,.25],[.25,.75],[.75,.75]];
  const kit=make(left=>{
    body=box(left,0x132751,0,0,-.05,2,2,.1);
    const badge=rect(.05,.05,.9,.9);
    for(const [x,y] of centers)badge.holes.push(rect(x-.1,y-.12,.2,.24));
    patch=projectArt(left,body,badge,{...opts,offset:.001});
  });
  nearly(area(patch),.9*.9-4*.2*.24);
  const pick=(u,v)=>new T.Raycaster(new T.Vector3(2*u-1,2*v-1,2),new T.Vector3(0,0,-1))
    .intersectObjects([body,patch],false)[0].object;
  for(const [x,y] of centers){
    assert.equal(pick(x,y),body);
    assert.equal(pick(x+.16,y),patch);
    for(const u of [x,x+.16])assert.equal(kit.lookup.get(pick(u,y).userData.key),body.parent);
  }
});
