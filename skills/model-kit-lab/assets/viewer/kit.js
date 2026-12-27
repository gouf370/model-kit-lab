// Exercise only. Replace this geometry, codes, motion and sample flag for each real product.
import {warning} from './markings.js';
export const sample = true;

export function build(api){
  const {module:group,piece,box,cyl,loft,pipe,facet,ink,palette:c}=api;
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
  p=piece(pod,'前舱盖','D-03',[0,0,3]);
  loft(p,c.white,0,0,1.86,[[-1.9,3.3,.45],[-1.36,4.1,.74],[1.43,4.1,.74],[1.91,3.55,.44]]);
  box(p,c.ink,0,.46,2.26,3.5,1.45,.18);
  box(p,c.mint,0,.46,2.37,3.14,1.1,.09);
  box(ink(p,1),c.red,0,-.73,2.24,2.4,.13,.028);
  warning(p,[0,-1.05,2.241],1.75,c.gunmetal,2);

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
