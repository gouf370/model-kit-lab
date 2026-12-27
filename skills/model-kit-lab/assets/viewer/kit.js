// Exercise only. Replace this geometry, codes, motion and sample flag for each real product.
import {projectArt} from './markings.js';
export const sample = true;

export function build(api){
  const {module:group,piece,box,cyl,loft,pipe,facet,ink,panel,T,palette:c}=api;
  const pod=group({key:'pod',name:'勘探舱',en:'BODY',pos:[0,3,0],dir:[0,0,0],step:'示例 1'});
  let p=piece(pod,'中央内架','D-01',[0,-3.3,0],{inside:true});
  loft(p,c.graphite,0,0,0,[[-2.5,4,3],[-1.7,5,3.6],[1.5,5,3.6],[2.45,4,3]]);
  for(const sign of [-1,1]){
    const side=sign>0?'左':'右';
    p=piece(pod,side+'舷护板','D-02',[sign*3.4,0,0],{side});
    loft(p,c.white,sign*2.53,0,0,[[-1.95,.6,2.8],[-1.51,1.04,3.9],[1.53,1.04,3.9],[2.04,.67,3]]);
    cyl(p,c.gunmetal,sign*3.01,0,0,1.03,.3,'x');
    cyl(p,c.gold,sign*3.18,0,0,.76,.1,'x');
    cyl(p,c.ink,sign*3.25,0,0,.61,.08,'x');
  }
  p=piece(pod,'前舱盖','D-03',[0,0,3],{markings:[
    {number:'01',kind:'转印贴',text:'01'},{number:'02',kind:'示例加贴',layer:2}
  ]});
  loft(p,c.white,0,0,1.86,[[-1.9,3.3,.45],[-1.36,4.1,.74],[1.43,4.1,.74],[1.91,3.55,.44]]);
  const rim=new T.Shape().moveTo(-1.72,-.7).lineTo(1.72,-.7).lineTo(1.72,.7).lineTo(-1.72,.7).closePath();
  rim.holes.push(new T.Path().moveTo(-1.58,-.56).lineTo(-1.58,.56).lineTo(1.58,.56).lineTo(1.58,-.56).closePath());
  panel(p,c.ink,0,.46,2.36,rim,.26,{bevel:.025});
  box(p,c.mint,0,.46,2.32,3.14,1.1,.09);
  // The top of this extruded cross section is a ridge facing +Z after rotation.
  const profile=new T.Shape().moveTo(-1.8,0).lineTo(1.8,0).lineTo(1.8,.07)
    .lineTo(0,.4).lineTo(-1.8,.07).closePath();
  const plate=panel(p,c.white,0,-.82,2.23,profile,1.01,{bevel:.025});
  plate.rotation.x=Math.PI/2;
  // Fictional exercise artwork. Keep the counter of 0 open and the foot of 1 distinct.
  const zero=new T.Shape().absellipse(.25,.5,.215,.46,0,2*Math.PI,false);
  zero.holes.push(new T.Path().absellipse(.25,.5,.101,.355,0,2*Math.PI,true));
  const one=new T.Shape().moveTo(.55,.82).lineTo(.77,.96).lineTo(.84,.96).lineTo(.84,.14)
    .lineTo(.96,.14).lineTo(.96,.04).lineTo(.57,.04).lineTo(.57,.14).lineTo(.72,.14)
    .lineTo(.72,.76).lineTo(.55,.69).closePath();
  const paint={center:[0,-.72,2.53],size:[.89,.52,.31],color:c.red};
  projectArt(p,plate,[zero,one],paint);
  const stripe=new T.Shape().moveTo(0,1).lineTo(1,1).lineTo(.94,0).lineTo(.06,0).closePath();
  projectArt(p,plate,stripe,{...paint,center:[0,-1.12,2.53],size:[1.22,.061,.31]});
  for(const x of [-.76,.76]){
    const chevron=new T.Shape().moveTo(0,1).lineTo(.5,.47).lineTo(1,1).lineTo(1,.53)
      .lineTo(.5,0).lineTo(0,.53).closePath();
    projectArt(p,plate,chevron,{center:[x,-.74,2.48],size:[.24,.15,.14],color:c.gunmetal,layer:2});
  }

  const cap=group({key:'sensor',name:'光学组件',en:'OPTICS',pos:[0,5.48,0],dir:[0,3.5,0],
    action:['收起','张开'],variants:{closed:'整流罩',open:'两片式'},defaultVariant:'open',step:'示例 2'});
  p=piece(cap,'轴座','E-01',[0,-1.8,0],{inside:true});
  cyl(p,c.gunmetal,0,.32,0,1.92,.71,'y');
  for(const sign of [-1,1]){
    const pivot=[sign*1.3,.88,0],side=sign===1?'左':'右';
    cyl(p,c.gold,...pivot,.31,1.2,'z');
    const motion={pivot,axis:[0,0,1],angle:-sign*1.15};
    const leaf=piece(cap,side+'侧折板','E-02',[sign*2.6,1,0],{side,motion,visibleIn:'open'});
    loft(leaf,c.white,sign*1.3,.88,0,[[0,.51,.84],[.57,.76,1.26],[2.58,.35,.81],[2.9,.14,.25]]);
    box(ink(leaf,1),c.red,sign*1.3,1.5,.631,.4,.14,.02);
  }
  p=piece(cap,'整流罩','E-03',[0,2.8,0],{visibleIn:'closed'});
  loft(p,c.white,0,.64,0,[[0,4,2.5],[.7,3.6,2.1],[1.8,2.4,1.44]]);
  p=piece(cap,'透明感应簇','E-04',[0,1,2.7],{visibleIn:'open',effect:true});
  for(let j=-1;j<=1;j++)facet(p,c.glass,[j*.44,.65,0],[j*.15,1,.1],2.2-.56*Math.abs(j),.44,{roll:.22*j});

  const dock=group({key:'base',name:'支撑附件',en:'STAND',gear:true,pos:[0,0,0],dir:[0,-3,0],step:'示例 3'});
  p=piece(dock,'底板','F-01',[0,-1.6,0]);
  loft(p,c.graphite,0,0,0,[[0,6.4,5.2],[.25,6.4,5.2],[.52,5.8,4.6]]);
  for(const sign of [-1,1]){
    p=piece(dock,sign===1?'左支臂':'右支臂','F-02',[sign*2.4,0,0]);
    pipe(p,c.gunmetal,[2.66*sign,.32,0],[3.33*sign,2.95,0],.18);
    cyl(p,c.gold,3.39*sign,3,0,.3,.32,'x');
  }
}
