// Small orthographic fallback and thumbnail renderer. Test opacity and
// draw order separately. Quantitative finish checks still use the main renderer.
import {Matrix3,Matrix4,Vector3} from 'three';
const srgb=t=>Math.round(255*Math.min(1,t<=.0031308?12.92*t:1.055*t**(1/2.4)-.055));
const xyz=new Vector3(),a3=new Vector3(),b3=new Vector3(),c3=new Vector3();
const facenormal=new Vector3(),transform=new Matrix4(),normalTransform=new Matrix3();
export class Raster{
  constructor(){
    this.domElement=document.createElement('canvas');
    this.context=this.domElement.getContext('2d',{alpha:true});
    if(!this.context)throw new Error('需要浏览器支持 Canvas 2D');
  }
  setSize(w,h){
    const d=Math.min(1.5,window.devicePixelRatio||1,Math.sqrt(1550000/(w*h)));
    const n=this.domElement;
    n.style.width=w+'px';n.style.height=h+'px';
    const W=Math.max(1,Math.round(w*d)),H=Math.max(1,Math.round(h*d));
    if(this.frame&&n.width===W&&n.height===H)return;
    n.width=W;n.height=H;
    this.frame=this.context.createImageData(W,H);
    this.depth=new Float32Array(W*H);
    this.background=new Uint8ClampedArray(W*H*4);
  }
  render(scene,camera){
    draw(scene,camera,this.frame,this.depth,this.background);
    this.context.putImageData(this.frame,0,0);
  }
}

// Same depth, lighting and decal rules as the fallback, with no DOM or automatic fit.
export function pixels(scene,camera,width,height){
  const n=width*height;
  if(![width,height].every(x=>Number.isInteger(x)&&x>0)||n>16777216)throw Error('复核图尺寸无效');
  const frame={width,height,data:new Uint8ClampedArray(n*4)};
  draw(scene,camera,frame,new Float32Array(n),new Uint8ClampedArray(n*4));
  return frame.data;
}

function draw(scene,camera,frame,zbuf,bg){
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    const view=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const eye=camera.getWorldDirection(new Vector3()).negate();
    const lights=scene.children.filter(m=>m.isDirectionalLight).map(m=>m.position.clone().normalize());
    const light=lights[0]||new Vector3(.4,.6,.7).normalize();
    const rim=lights[1]||new Vector3(-.6,.3,-.7).normalize();
    const half=eye.clone().add(light).normalize();
    const {width:W,height:H,data:rgba}=frame;
    zbuf.fill(Infinity);rgba.fill(0);
    const opaque=[],tinted=[];
    scene.traverseVisible(m=>{if(m.isMesh)(m.material.transparent?tinted:opaque).push(m)});
    function draw(mesh){
      const geom=mesh.geometry,mat=mesh.material,pos=geom.attributes.position,ii=geom.index?.array;
      const shade=mat.color,em=mat.emissive,wire=mat.wireframe;
      const metal=mat.metalness||0,roughness=mat.roughness??.6;
      const alpha=mat.transparent?Math.min(1,mat.opacity):1;
      if(!alpha)return;
      transform.multiplyMatrices(view,mesh.matrixWorld);
      normalTransform.getNormalMatrix(mesh.matrixWorld);
      const projected=new Float32Array(pos.count*3);
      for(let i=0;i<pos.count;i++){
        xyz.fromBufferAttribute(pos,i).applyMatrix4(transform);
        projected[i*3]=(xyz.x+1)*W*.5;
        projected[i*3+1]=(1-xyz.y)*H*.5;
        projected[i*3+2]=xyz.z;
      }
      for(let f=0,n=ii?.length||pos.count;f<n;f+=3){
        const A=ii?ii[f]:f,B=ii?ii[f+1]:f+1,C=ii?ii[f+2]:f+2;
        const x0=projected[3*A],y0=projected[3*A+1],x1=projected[3*B],y1=projected[3*B+1],x2=projected[3*C],y2=projected[3*C+1];
        const dx=x1-x0,dy=y1-y0,ex=x2-x0,ey=y2-y0,det=dx*ey-dy*ex;
        if(Math.abs(det)<1e-6)continue;
        const left=Math.max(0,Math.floor(Math.min(x0,x1,x2))),right=Math.min(W-1,Math.ceil(Math.max(x0,x1,x2)));
        const top=Math.max(0,Math.floor(Math.min(y0,y1,y2))),bottom=Math.min(H-1,Math.ceil(Math.max(y0,y1,y2)));
        if(left>right||top>bottom)continue;
        const z0=projected[3*A+2],zd=projected[3*B+2]-z0,ze=projected[3*C+2]-z0;
        a3.fromBufferAttribute(pos,A);b3.fromBufferAttribute(pos,B);c3.fromBufferAttribute(pos,C);
        const normal=facenormal.crossVectors(b3.sub(a3),c3.sub(a3)).applyMatrix3(normalTransform).normalize();
        if(normal.dot(eye)<0)normal.negate();
        const diffuse=.32+.62*Math.max(0,normal.dot(light))+.21*Math.max(0,normal.dot(rim));
        const spec=(.13+.72*metal+(mat.transparent ? .46:0))*Math.pow(Math.max(0,normal.dot(half)),Math.max(5,104-roughness*119));
        const fresnel=(.04+.16*metal)*(1-Math.max(0,normal.dot(eye)))**4;
        const paint=c=>srgb(shade[c]*diffuse*(1-metal*.14)+(em?.[c]||0)+spec+fresnel);
        const red=paint('r'),green=paint('g'),blue=paint('b');
        const wa=wire ? .63*Math.hypot(ex-dx,ey-dy)/Math.abs(det):0;
        const wb=wire ? .63*Math.hypot(ex,ey)/Math.abs(det):0,wc=wire ? .63*Math.hypot(dx,dy)/Math.abs(det):0;
        for(let y=top;y<=bottom;y++){
          const ry=y+.5-y0;
          for(let x=left;x<=right;x++){
            const rx=x+.5-x0;
            const b=(rx*ey-ry*ex)/det,c=(ry*dx-rx*dy)/det,a=1-b-c;
            if(a<-.000001||b<-.000001||c<-.000001||(wire&&a>wa&&b>wb&&c>wc))continue;
            const z=z0+b*zd+c*ze-(mesh.userData.layer||0)*1e-6;
            const i=y*W+x;
            if(z<=-1||z>=1||z>=zbuf[i])continue;
            zbuf[i]=z;
            const k=4*i;
            if(alpha===1){
              rgba[k]=red;rgba[k+1]=green;rgba[k+2]=blue;rgba[k+3]=255;
            }else{
              // Composite the nearest transparent fragment against a fixed opaque pass.
              const t=(1-alpha)*bg[k+3]/255,combined=alpha+t;
              rgba[k]=(red*alpha+t*bg[k])/combined;
              rgba[k+1]=(green*alpha+t*bg[k+1])/combined;
              rgba[k+2]=(blue*alpha+t*bg[k+2])/combined;
              rgba[k+3]=255*combined;
            }
          }
        }
      }
    }
    opaque.forEach(draw);
    if(tinted.length){bg.set(rgba);tinted.forEach(draw)}
}
