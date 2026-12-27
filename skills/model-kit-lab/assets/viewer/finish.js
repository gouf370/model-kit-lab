import {MeshStandardMaterial,DoubleSide} from 'three';

export const palette = {
  white:0xe3e9eb, graphite:0x303c4b, gunmetal:0x546370, ink:0x152634,
  gold:0xe5a43e, red:0xbc4041, mint:0x3eb9ad,
  glass:{color:0x44ccbb,roughness:.16,metalness:.02,opacity:.68,transparent:true,depthWrite:false,flatShading:true}
};

export function finish(color, decal=false){
  const cfg=color?.isColor||typeof color!=='object'?{color}:color;
  const mat=color?.isMaterial?color.clone():new MeshStandardMaterial({
    color:palette.white,metalness:decal ? .05 : .21,roughness:decal ? .54 : .38,
    side:DoubleSide, ...cfg
  });
  if(decal){
    mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-1;
  }
  mat.userData.base={opacity:mat.opacity,metalness:mat.metalness,emission:mat.emissive?.getHex()};
  return mat;
}
export function style(mesh,state,piece){
  const m=mesh.material,base=m.userData.base;
  if(m.wireframe!==state.wire){m.wireframe=state.wire;m.needsUpdate=true}
  if(m.emissive)m.emissive.set(!mesh.userData.layer&&state.selected===piece.userData.key?0x125543:base.emission);
  if(m.isMeshStandardMaterial)m.metalness=mesh.userData.layer?base.metalness:Math.min(1,base.metalness*state.metal);
  if(m.transparent && piece.userData.effect)m.opacity=Math.min(1,Math.max(.06,base.opacity*(1.5-state.clarity)));
}
