import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {Raster} from './raster.js';
import {views,frameBounds} from './rig.js';

function direction([yaw,pitch]){
  return new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
}
function lights(scene,soft){
  scene.add(new T.AmbientLight(0xe4eeee,soft ? .76 : .6));
  const lamp=new T.DirectionalLight(0xfff9f2,soft?1.22:2.2);
  lamp.position.set(4,5,6);scene.add(lamp);
  const rim=new T.DirectionalLight(0xaddbff,soft ? .54 : 1.45);
  rim.position.set(-4,2,-5);scene.add(rim);
  return lamp;
}
function setExtent(camera,aspect,r){
  const halfHeight=r/Math.min(1,aspect),halfWidth=aspect*halfHeight;
  camera.left=-halfWidth;camera.right=halfWidth;camera.top=halfHeight;camera.bottom=-halfHeight;
  camera.near=.001;camera.far=Math.max(300,40*r);camera.zoom=1;
  camera.updateProjectionMatrix();
}
export function stage(kit,host,preferSoftware=false){
  const scene=kit.scene;
  const camera=new T.OrthographicCamera(-1,1,1,-1,.001,1000);
  const canvas=document.createElement('canvas');
  let renderer=null;
  if(!preferSoftware)try{
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
    if(context){
      renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true});
      renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
      const env=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
      scene.environment=pmrem.fromScene(env,.04).texture;
      scene.environmentIntensity=.65;env.dispose();pmrem.dispose();
      renderer.toneMapping=T.ACESFilmicToneMapping;
    }
  }catch(err){console.warn('图形渲染不可用，启用软件模式',err.message);renderer=null}
  const software=!renderer;
  if(!renderer)renderer=new Raster();
  const lamp=lights(scene,software);
  const node=renderer.domElement;
  host.appendChild(node);node.tabIndex=0;
  node.setAttribute('aria-label','可旋转三维模型');
  const controls=new OrbitControls(camera,node);
  controls.enableDamping=false;controls.minZoom=.16;controls.maxZoom=48;
  const ray=new T.Raycaster(),pointer=new T.Vector2();
  let w=1,h=1,fitting=false;
  function render(){
    if(fitting)return;
    renderer.render(scene,camera);
    if(software)node.style.backgroundColor='transparent';
  }
  controls.addEventListener('change',render);
  function fit(pose){
    const bounds=frameBounds(kit);
    if(bounds.isEmpty())return;
    const vec=pose?direction(pose):camera.position.clone().sub(controls.target).normalize();
    if(vec.lengthSq()<.01)vec.copy(direction(views.oblique));
    const center=bounds.getCenter(new T.Vector3()),r=Math.max(.01,bounds.getSize(new T.Vector3()).length()/2);
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(vec,6*r);
    camera.up.set(0,1,0);
    camera.lookAt(center);camera.updateMatrixWorld(true);
    // Project each mesh box separately. This avoids wasting the corners of an exploded view.
    const fitBox=new T.Box3(),toCam=new T.Matrix4();
    scene.traverseVisible(m=>{
      if(!m.isMesh)return;
      toCam.multiplyMatrices(camera.matrixWorldInverse,m.matrixWorld);
      fitBox.union(m.geometry.boundingBox.clone().applyMatrix4(toCam));
    });
    const extent=Math.max(.005,Math.abs(fitBox.min.x)*h/w,Math.abs(fitBox.max.x)*h/w,Math.abs(fitBox.min.y),Math.abs(fitBox.max.y));
    const f=extent*1.12;
    setExtent(camera,w/h,f*Math.min(1,w/h));
    camera.far=Math.max(40*r,300);camera.updateProjectionMatrix();fitting=true;controls.update();fitting=false;
  }
  function resize(){
    w=Math.max(host.clientWidth,1);h=Math.max(host.clientHeight,1);
    renderer.setSize(w,h);fit();render();
  }
  function pick(event){
    const box=node.getBoundingClientRect();
    pointer.set(2*(event.clientX-box.left)/box.width-1,1-2*(event.clientY-box.top)/box.height);
    camera.updateMatrixWorld();ray.setFromCamera(pointer,camera);
    const meshes=[];scene.traverseVisible(m=>{if(m.isMesh)meshes.push(m)});
    return ray.intersectObjects(meshes,false)[0]?.object?.userData.key||'';
  }
  function light(angle){lamp.position.set(Math.sin(angle)*7,4.6,Math.cos(angle)*7)}
  resize();
  return {node,pick,software,resize,render,fit,light};
}

// Thumbnails are a single snapshot of each group's assembled geometry.
export function thumbnail(group){
  const scene=new T.Scene(),clone=group.clone();
  clone.position.set(0,0,0);scene.add(clone);lights(scene,true);
  scene.updateMatrixWorld(true);
  const box=frameBounds({scene});
  if(box.isEmpty())return null;
  const center=box.getCenter(new T.Vector3()),r=Math.max(box.getSize(new T.Vector3()).length()*.48,.01);
  const camera=new T.OrthographicCamera();
  setExtent(camera,1,r);camera.position.copy(center).addScaledVector(direction(group.userData.angle),6*r);camera.lookAt(center);
  const renderer=new Raster();renderer.setSize(92,92);
  renderer.render(scene,camera);
  const thumb=renderer.domElement;thumb.style.width='100%';thumb.style.height='auto';thumb.setAttribute('aria-hidden','true');
  return thumb;
}
