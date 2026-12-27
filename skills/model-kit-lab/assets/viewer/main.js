import meta from './model.json' with {type:'json'};
import {build} from './kit.js';
import {markNames,markingMatches} from './markings.js';
import {createKit,defaultState,currentPose,views,reveal,variantOf} from './rig.js';
import {stage,thumbnail} from './stage.js';

const $=id=>document.getElementById(id);
const small=window.matchMedia('(max-width:810px)');
const params=new URLSearchParams(location.search);
const kit=createKit(build);
const thumbs=new Map(kit.groups.map(g=>[g.userData.key,thumbnail(g)]));
const screen3d=stage(kit,$('scene'),params.get('engine')==='software');
const setText=(id,value)=>{$(id).textContent=String(value)};
const press=(id,on)=>$(id).setAttribute('aria-pressed',String(!!on));
const put=(node,tag,cls,txt)=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=txt??'';node.appendChild(el);return el;
};
const norm=t=>String(t).normalize('NFKC').replace(/\s|[-_·]/g,'').toLowerCase();
const noHidden=()=>{if(small.matches)drawer(false)};
let s=defaultState(),lastTap=null;
const group=()=>kit.byGroup.get(s.focus),part=()=>kit.lookup.get(s.selected);
const hasFx=kit.parts.some(p=>p.userData.effect);
const hasGear=kit.groups.some(g=>g.userData.gear);
const hasFrame=kit.parts.some(p=>p.userData.inside);
setText('spec',[meta.grade,meta.scale,meta.id,meta.edition].filter(Boolean).join('  /  '));
setText('note',meta.note||'');
setText('count',kit.groups.length+' 组 · '+kit.parts.length+' 单元');
setText('engine',screen3d.software?'简化显示':'WebGL 2');
$('engine').title=screen3d.software?'采用软件渲染，可检查形状和拆装。请用 WebGL 2 评估材质。':'实时三维';
$('gear').hidden=!hasGear;$('inside').hidden=!hasFrame;
$('fxlabel').hidden=!hasFx;$('clearlab').hidden=!hasFx;
$('metallabel').hidden=screen3d.software;
$('fullscreen').hidden=!document.fullscreenEnabled;
function drawer(open){
  $('drawer').hidden=!open;$('toggle').setAttribute('aria-expanded',String(open));
}
function title(){
  const p=part(),g=group(),d=g?.userData,k=p?.userData;
  $('back').hidden=!s.focus;
  setText('subject',s.solo?p.name:g?d.name:'整机');
  $('subject').title=$('subject').textContent;
  const page=k?.page??d?.page??0,step=k?.step||d?.step;
  const link=$('manual');
  link.hidden=!meta.manual;
  if(meta.manual){
    link.href=meta.manual.split('#')[0]+(page?'#page='+page:'');
    link.textContent=step?'步骤 '+step:'说明书';
    link.title=page?'PDF 第 '+page+' 页':'说明书';
  }
  $('inspection').hidden=!p;
  if(p){
    setText('identity',[k.code,p.name,...markNames(p)].filter(Boolean).join(' · '));
    $('identity').title=$('identity').textContent;
    setText('remove',s.hidden.has(k.key)?'装回':'拆下');
    setText('solo',s.solo?'返回组':'单件');
  }
  const variants=d?.variants||(g?.children.some(t=>t.userData.visibleIn)?{closed:'替换件 A',open:'替换件 B'}:null);
  $('mechanism').hidden=!!s.solo||!(variants||d?.action);
  $('movement').hidden=!d?.action;
  const sel=$('variant');sel.hidden=!variants;
  if(variants){
    sel.replaceChildren();
    for(const [value,label] of Object.entries(variants))put(sel,'option','',label).value=value;
    sel.value=variantOf(g,s);
  }
  if(d?.action){
    setText('from',d.action[0]);setText('to',d.action[1]);
    $('motion').value=Math.round((s.motion[s.focus]||0)*100);setText('degree',$('motion').value+'%');
    $('motion').disabled=!kit.parts.some(t=>t.visible&&[t.userData.motion||[]].flat()
      .some(m=>(m.driver||t.userData.group)===s.focus));
  }
  $('spread').disabled=!!s.solo;
  $('spread').value=Math.round(s.spread*100);
  setText('amount',$('spread').value+'%');
  $('restore').hidden=!s.hidden.size;
  for(const id of ['gear','wire','inside'])press(id,s[id]);
  $('effects').value=s.effects;$('decals').value=s.decals;
  $('clarity').value=Math.round(100*s.clarity);$('metal').value=Math.round(100*s.metal);
  $('lamp').value=Math.round(s.light*180/Math.PI);
  $('view').value=s.camera;
}
function catalog(){
  const list=$('catalog'),scroll=list.scrollTop,raw=$('query').value,search=norm(raw);
  list.replaceChildren();
  for(const g of kit.groups){
    const d=g.userData,groupMatch=norm(d.name+' '+(d.en||'')).includes(search);
    const rows=g.children.filter(p=>groupMatch||norm(p.name+' '+p.userData.code+' '+p.userData.key).includes(search)||markingMatches(p,raw));
    if(!rows.length)continue;
    const b=put(list,'button','group','');b.dataset.group=d.key;
    b.setAttribute('aria-pressed',String(s.focus===d.key));
    const icon=put(b,'span','thumb','');
    const thumb=thumbs.get(d.key);if(thumb)icon.appendChild(thumb);
    put(b,'span','catalog-name',d.name);put(b,'span','unit',rows.length);
    if(s.focus!==d.key&&!search)continue;
    for(const p of rows){
      const k=p.userData;
      const row=put(list,'button','piece'+(s.hidden.has(k.key)?' removed':''),'');
      row.dataset.part=k.key;
      row.setAttribute('aria-pressed',String(s.selected===k.key));
      put(row,'span','unit',k.code||'—');put(row,'strong','',p.name);
      row.title=[k.code,p.name,k.side,k.step,...markNames(p)].filter(Boolean).join(' · ');
      if(k.markings?.length)row.setAttribute('aria-label',row.title);
      if(s.hidden.has(k.key))put(row,'span','unit','已拆');
      else if(k.visibleIn&&k.visibleIn!==variantOf(g,s))put(row,'span','unit','选装');
    }
  }
  if(!list.childElementCount)put(list,'p','unit','没有匹配项，请换板号或名称');
  list.scrollTop=scroll;
}
function refresh(orientation=false,list=true){
  currentPose(kit,s);
  if(list){title();catalog()}
  $('empty').hidden=kit.parts.some(p=>p.visible);
  screen3d.light(s.light);
  if(orientation)screen3d.fit(orientation===true?null:orientation);
  screen3d.render();
}
function overview(){
  s.focus='';s.selected='';s.solo='';s.camera='oblique';
  refresh(views.oblique);
}
function chooseGroup(key){
  noHidden();s.focus=key;s.solo='';s.selected='';s.inside=false;
  if(group().userData.gear)s.gear=true;
  s.spread=0;s.effects='mount';s.camera='';
  refresh(group().userData.angle);
}
function select(key,fromMenu=false){
  const p=kit.lookup.get(key);
  if(!p)return;
  if(fromMenu){
    noHidden();reveal(p,s);s.camera='';
  }else{
    s.selected=key;
    if(!s.focus){s.focus=p.userData.group;s.camera=''}
  }
  refresh(fromMenu?group().userData.angle:true);
}
function toggleSolo(){
  if(!part())return;
  if(s.solo){s.solo='';refresh(group().userData.angle)}
  else{reveal(part(),s);s.solo=s.selected;refresh(true)}
}
function back(){
  if(s.solo){s.solo='';refresh(true)}
  else if(s.focus)overview();
}
function surface(open){
  $('surface').hidden=!open;
  $('finish').setAttribute('aria-expanded',String(open));
}
function reset(){
  s=defaultState();lastTap=null;$('query').value='';surface(false);noHidden();
  refresh(views.oblique);
}
function aim(view){
  s.camera=view;
  $('view').value=view;
  refresh(views[view],false);
}
function readLink(){
  const get=k=>params.get(k);
  const number=(k,lo,hi,initial=0)=>get(k)!==null&&get(k)!==''&&Number.isFinite(+get(k))?Math.min(hi,Math.max(lo,+get(k))):initial;
  const view=get('view'),angle=get('angle');
  if(kit.byGroup.has(view)){s.focus=view;s.camera=''}
  else if(Object.hasOwn(views,view))s.camera=view;
  if(['plain','guide','photo'].includes(get('decals')))s.decals=get('decals');
  if(['mount','off','spread'].includes(get('effects')))s.effects=get('effects');
  s.wire=get('mode')==='wire';
  s.inside=hasFrame&&get('mode')==='frame';
  s.gear=get('gear')!=='0'||!!group()?.userData.gear;
  s.spread=number('explode',0,100)/100;
  s.clarity=number('clarity',0,100,50)/100;
  // Leave the initial and reset light identical when no deep link overrides it.
  const lamp=get('lamp');
  if(lamp!==null&&lamp!==''&&Number.isFinite(+lamp))s.light=number('lamp',-180,180)*Math.PI/180;
  if(group()?.userData.variants&&Object.hasOwn(group().userData.variants,get('variant')))s.variants[s.focus]=get('variant');
  if(get('part')){
    const candidates=kit.parts.filter(p=>(!s.focus||p.userData.group===s.focus)&&
      (p.userData.key===get('part')||norm(p.userData.code)===norm(get('part'))));
    if(candidates.length===1){reveal(candidates[0],s);s.camera='';if(get('only')==='1')s.solo=s.selected}
    else $('query').value=get('part');
  }
  if(group()?.userData.action)s.motion[s.focus]=number('motion',0,100)/100;
  if(Object.hasOwn(views,angle))s.camera=angle;
  drawer(!small.matches||!!$('query').value);
  refresh(views[s.camera]||group()?.userData.angle||views.oblique);
}

$('toggle').onclick=()=>drawer($('drawer').hidden);
$('finish').onclick=()=>surface($('surface').hidden);
$('fit').onclick=()=>refresh(true,false);
$('reset').onclick=reset;$('solo').onclick=toggleSolo;$('back').onclick=back;
$('view').onchange=e=>aim(e.target.value);
$('query').oninput=catalog;
$('catalog').onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.dataset.group)chooseGroup(b.dataset.group);
  if(b.dataset.part)select(b.dataset.part,true);
};
$('cancel').onclick=()=>{s.solo='';s.selected='';refresh(true)};
$('remove').onclick=()=>{
  if(!part())return;
  if(s.hidden.has(s.selected))s.hidden.delete(s.selected);else s.hidden.add(s.selected);
  s.solo='';refresh(true);
};
$('restore').onclick=()=>{s.hidden.clear();refresh(true)};
$('variant').onchange=e=>{
  s.variants[s.focus]=e.target.value;
  if(part()?.userData.visibleIn&&part().userData.visibleIn!==e.target.value)s.selected='';
  refresh(true);
};
$('motion').oninput=e=>{
  s.motion[s.focus]=e.target.valueAsNumber/100;
  setText('degree',e.target.value+'%');refresh(true,false);
};
$('spread').oninput=e=>{
  s.spread=e.target.valueAsNumber/100;
  setText('amount',e.target.value+'%');refresh(true,false);
};
for(const key of ['metal','clarity','lamp'])$(key).oninput=e=>{
  const n=e.target.valueAsNumber;
  if(key==='lamp')s.light=n*Math.PI/180;else s[key]=n/100;
  refresh(false,false);
};
$('decals').onchange=e=>{s.decals=e.target.value;refresh(false,false)};
$('effects').onchange=e=>{
  s.effects=e.target.value;
  if(s.effects==='off'&&part()?.userData.effect){s.solo='';s.selected=''}
  refresh(true);
};
$('wire').onclick=()=>{s.wire=!s.wire;refresh()};
$('gear').onclick=()=>{
  s.gear=!s.gear;
  if(!s.gear&&group()?.userData.gear)overview();else refresh(true);
};
$('inside').onclick=()=>{
  s.inside=!s.inside;s.solo='';s.selected='';
  if(s.inside&&group()&&!group().children.some(p=>p.userData.inside)){s.focus='';s.camera='oblique'}
  refresh(true);
};
$('fullscreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{setText('tip','当前显示环境未允许全屏，可用浏览器全屏功能')}
};
const node=screen3d.node;
let down;
node.addEventListener('pointerdown',e=>{
  down=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
});
node.addEventListener('pointercancel',()=>{down=null});
node.addEventListener('pointerup',e=>{
  const start=down;down=null;
  if(!start||e.pointerId!==start.id||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)return;
  if(!$('drawer').hidden&&small.matches){drawer(false);return}
  const now=performance.now();
  const prev=lastTap&&now-lastTap.t<360&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<10;
  const hit=prev?lastTap.key:screen3d.pick(e);
  if(hit){
    if(prev&&hit===s.selected){toggleSolo();lastTap=null;return}
    lastTap={key:hit,t:now,x:e.clientX,y:e.clientY};select(hit);
  }else if(!s.solo){s.selected='';lastTap=null;refresh()}
});
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Escape'){
    if(!$('surface').hidden)surface(false);
    else if(small.matches&&!$('drawer').hidden)drawer(false);
    else back();
    return;
  }
  if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
  if(e.key==='/'){e.preventDefault();drawer(true);$('query').focus()}
  if(e.key==='0')refresh(true,false);
  if(e.key.toLowerCase()==='r')reset();
  if(e.key.toLowerCase()==='e'){s.solo='';s.spread=s.spread>0?0:1;refresh(true)}
});
small.addEventListener('change',()=>drawer(!small.matches));
new ResizeObserver(screen3d.resize).observe($('scene'));
readLink();
