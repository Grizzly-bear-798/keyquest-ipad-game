import { WebGLRenderer, Scene, PerspectiveCamera, Fog, Vector3, Color, Euler } from 'three';
import { ocean, Skies } from './ocean.js';
import { interceptor, island, vessel, buoy, whale } from './models.js';
import { randomFrom } from './game.js';

const TAU=Math.PI*2, normalFov=54, groundHeight=9;
const ease=(v,t,k,dt)=>v+(t-v)*(1-Math.exp(-k*dt));
const wrap=(v,period)=>v-Math.floor(v/period)*period;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const worldLength=484;
const project=new Vector3(), rotate=new Euler();
const tintDay=new Color(0xc3f6ef), tintWarm=new Color(0xffd8b1);
const oceanDay=new Color(0xffffff), oceanWarm=new Color(0xffc1c2);

export class World {
  constructor(view, sky, effects, labels, reduced) {
    this.view=view;
    this.sky=new Skies(sky);
    this.fx=effects.getContext('2d');
    this.labels=labels;
    this.reduced=reduced;
    this.scene=new Scene();
    this.scene.fog=new Fog(0xc3f6ef,43,233);
    this.camera=new PerspectiveCamera(normalFov,1,.2,720);
    this.time=0;
    this.travel=0;
    this.speed=0;
    this.bank=0;
    this.sway=0;
    this.turn=0;
    this.kick=0;
    this.shock=0;
    this.bursts=[];
    this.lastHit=[-4,-4,-4];
    this.lanes=[];
    this.items=[];
    this.player=interceptor();
    const npc=interceptor(true);
    this.planes=[npc,npc.clone(),npc.clone()];
    this.scene.add(this.player,...this.planes);
    this.sea=ocean();
    this.scene.add(this.sea);
    this.populate();
    this.createRenderer();
    this.resize();
  }

  createRenderer() {
    const gl=this.view.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
    if(gl) {
      this.renderer=new WebGLRenderer({canvas:this.view,context:gl,alpha:true,antialias:false});
      this.renderer.setClearColor(0,0);
      this.view.addEventListener('webglcontextrestored',()=>{this.resize();});
    } else {
      this.renderer=new SoftwareView(this.view,this.sea);
    }
  }

  populate() {
    const rng=randomFrom('azure');
    const add=(model,x,dist,scale,angle=0,motion='still',velocity=0)=>{
      model.scale.setScalar(scale);
      this.scene.add(model);
      this.items.push({model,x,dist,scale,angle,motion,velocity,rand:rng()*TAU});
    };
    const types=['beacon','cove','palm','village','ridge','palm','cove','village','palm','ridge','beacon','palm','village','ridge','cove','palm'];
    const shapes=['beacon','cove','palm','village','ridge'].map((type,i)=>island(type,10+i));
    types.forEach((type,i)=>{
      const side=i%2===0?-1:1;
      const x=i===0?-21:i===1?24:(15+rng()*16)*side;
      const depth=i===0?41:i===1?54:36+worldLength*i/types.length;
      const scale=i<2?1:0.78+rng()*.52;
      add(shapes[['beacon','cove','palm','village','ridge'].indexOf(type)].clone(),x,depth,scale, (rng()-.5)*1.2);
    });
    for(let i=0;i<15;i++) add(shapes[i%2?4:2].clone(),(i%2?1:-1)*(52+rng()*25),i*worldLength/15,1.55+rng()*.91,rng()*TAU);
    const fleet=[vessel('sail',0xff733e),vessel('liner',0xf04646),vessel('sail',0xffb92b),vessel('tug',0xf65833),vessel('carrier',0xe9493c)];
    for (let i=0;i<22;i++) {
      const side=i%2?-1:1;
      const x=side*(6.8+rng()*2.08),depth=73+i*18.45;
      const pick=i===0?4:Math.floor(rng()*5);
      add(fleet[pick].clone(),x,depth,.61+rng()*.24,side*(.3+rng()*.8),'boat',1.19);
    }
    add(fleet[0].clone(),12,26,.99,-.85,'boat',1.19);
    add(fleet[1].clone(),-12.5,22,.8,1.11,'boat',1.19);
    add(fleet[2].clone(),-9,48,.72,.86,'boat',1.19);
    add(fleet[3].clone(),7,33,.89,-.67,'boat',1.19);
    const marker=[buoy(0xff5c37),buoy(0xffcb34)];
    for(let i=0;i<21;i++){
      for(const side of [-1,1]) add(marker[+(side===1)].clone(),side*4.1,17+worldLength*i/21,.81,0,'buoy');
    }
    const cetacean=whale();
    for(let i=0;i<6;i++) add(cetacean.clone(),i%2?6.82:-6.27,28+i*worldLength/6,.8+rng()*.29,i%2?2:-2,'whale',1.15);
  }

  resize() {
    const w=this.view.clientWidth, h=this.view.clientHeight;
    if(!h||!w) return;
    this.width=w; this.height=h;
    const pixels = this.renderer.software ? 321 : 476;
    const t=Math.min(pixels/h,940/w,1);
    const rw=Math.round(w*t),rh=Math.round(h*t);
    this.renderer.setSize(rw,rh,false);
    this.fx.canvas.width=rw;
    this.fx.canvas.height=rh;
    this.sky.resize(rw,rh);
    this.camera.aspect=w/h;
    this.camera.updateProjectionMatrix();
    this.mini=w<630||h<470;
    this.trackWidth=clamp(w/h*.69,.58,1.28);
  }

  hit(event) {
    if (event.miss) {
      this.shock=1;
      this.turn=0;
      return;
    }
    const lane=event.lane;
    this.turn=lane-1;
    this.kick=1;
    if(event.kill) this.lastHit[lane]=this.time;
    const point=this.lanes[lane];
    if(point) this.bursts.push({x:point.x,y:point.y,age:0,kill:event.kill});
    if(this.bursts.length>12) this.bursts.shift();
  }

  step(dt,run) {
    const game=run.phase==='flying';
    const stop=run.phase==='paused'||run.phase==='over';
    if(stop) dt=0;
    const reduced=this.reduced.matches, h=this.height, w=this.width;
    this.time+=dt;
    const t=this.time;
    this.speed=ease(this.speed,game?(run.burst?21:11.5+Math.min(3,run.level*.45)):0,2.8,dt);
    this.travel+=dt*this.speed*(reduced?.48:1);
    const distance=this.travel;
    const lift=Math.min(1,this.speed/11);
    const glow=run.burst>0;
    this.shock=Math.max(0,this.shock-dt*3.3);
    this.kick=Math.max(0,this.kick-dt*2.14);
    this.turn=ease(this.turn,0,2.04,dt);
    this.bank=ease(this.bank,this.turn,11,dt);
    this.sway=ease(this.sway,this.bank,5.2,dt);
    const day=Math.max(0,Math.sin((distance-396)*.0041));
    const shake=reduced?0:this.shock*.006*Math.sin(t*72);
    const camera=this.camera;
    camera.fov=normalFov+(reduced?0:lift*1.4+Math.max(0,this.speed-15)*.74);
    camera.updateProjectionMatrix();
    const pitch=-.083+shake+(reduced?0:Math.sin(t*.61)*.005);
    const drift=lift*1.46*Math.sin(distance*.022);
    const pan=lift*Math.sin(distance*.022+.67)*.024;
    camera.position.set(drift,groundHeight+lift*.26*Math.sin(t*1.09),0);
    camera.rotation.set(pitch,pan,0,'YXZ');
    camera.updateMatrixWorld();
    const f=2*Math.tan(camera.fov*Math.PI/360);
    this.sky.draw(t,distance,pitch,pan,day);
    this.scene.fog.color.copy(tintDay).lerp(tintWarm,day);
    const sea=this.sea.material.uniforms;
    sea.clock.value=t;
    sea.offset.value=distance;
    sea.horizon.value.copy(this.scene.fog.color);
    sea.waterTint.value.copy(oceanDay).lerp(oceanWarm,day);

    for(const item of this.items) {
      const {model,x,dist,angle,motion,velocity,rand,scale}=item;
      const depth=wrap(dist-distance+velocity*12*Math.sin(t*.061)*lift+24,worldLength)-24;
      const margin=scale*15;
      const mobile=motion!=='still';
      const lateral=mobile?Math.sin(t*.23+rand)*velocity*.44:0;
      const xpos=x*this.trackWidth+lateral*(motion==='buoy'?0:1);
      model.visible=depth+margin>1 && depth-margin<226 && Math.abs(xpos-drift)<depth*(w/h*.59+.06)+margin;
      if(!model.visible) continue;
      const bob=mobile?Math.sin(t*2.15+rand):0;
      const y=motion==='whale'?Math.sin(t*1.45+rand)*.55-.04:bob*.052;
      model.position.set(xpos,y,-depth);
      model.rotation.set(bob*(motion==='whale'?.127:.026),angle,bob*.034,'YXZ');
      const s=motion==='still'?scale*clamp(this.trackWidth*1.09,.69,1):scale*clamp(this.trackWidth*1.3,.79,1);
      model.scale.setScalar(s);
    }

    // Position the chase camera in flight coordinates, keeping the runway visible
    // across iPad portrait, landscape and narrow split-screen windows.
    const speedRatio=clamp(this.speed/21,0,1);
    const aspect=w/h;
    const pScale=clamp(aspect*.74,.40,1.04);
    const bank=(reduced?.22:1)*(.32*this.bank+.062*Math.sin(t*1.52));
    const yBase=.701;
    const readyY=clamp((h-(this.mini?104:135))/h-.135*pScale,.50,.673);
    const py=(1-lift)*readyY+lift*yBase+(reduced?0:.009*Math.sin(t*2.07)-.02*this.kick);
    const px=.5+(reduced?.2:1)*(.068*this.sway+.01*Math.cos(t*1.28));
    const planeZ=7.85+speedRatio*.55;
    this.place(this.player,px,py,planeZ,f);
    this.player.scale.setScalar(pScale);
    rotate.set(.224+.026*lift-.017*Math.cos(t*1.73),-this.bank*.205,-bank,'YXZ');
    this.player.quaternion.copy(camera.quaternion).multiply(this.tempQuat().setFromEuler(rotate));
    this.player.updateMatrixWorld();

    const gap=this.mini?.274:clamp(.285/aspect,.19,.273);
    const labelHeight=this.mini?36:50;
    for(let i=0;i<3;i++) {
      const side=i-1, tgt=run.targets[i], plane=this.planes[i], label=this.labels[i];
      const fade=clamp((t-this.lastHit[i]-.055)*5.65,0,1);
      const motion=reduced?0:1;
      const bob=motion*(.009*Math.sin(t*(1.41+i*.04)+i*1.2));
      const tx=.5+side*gap+motion*(.01*Math.sin(t*.92+i*.69)+.013*Math.cos(t*.62)*lift);
      const base=(side?.355:.438)-(h<520?.045:0);
      const ty=Math.max((this.mini?56:76)/h+(labelHeight+13)/h,base+(aspect<1?.012:0))+bob + (reduced?0:.017*Math.cos(t*1.34+i)*lift);
      const age=ty-(1-fade)*.065;
      const z=side?25:21;
      this.lanes[i]={x:tx,y:age};
      const available=gap*w*.92;
      const textWidth=20+(tgt?.text.length||1)*(this.mini?11:15);
      const fit=Math.min(1,available/textWidth);
      label.style.transform='translate3d('+Math.round(tx*w)+'px,'+Math.round(age*h-Math.min(.037*h,30)-7)+'px,0) translate(-50%,-100%) scaleX('+fit+')';
      plane.visible=!!tgt;
      if(!plane.visible) continue;
      this.place(plane,tx,age,z,f);
      const span=clamp((i===1?.15:.121)*h,44,w*.153);
      plane.scale.setScalar(span/h*z*f/4.72*(.24+.76*fade));
      rotate.set(-.32+.047*Math.cos(t*1.5+i),Math.PI+side*.23,.16*Math.sin(t*1.31+i*.96)-side*.18,'YXZ');
      plane.quaternion.copy(camera.quaternion).multiply(this.tempQuat().setFromEuler(rotate));
    }

    this.renderer.render(this.scene,camera);
    this.drawEffects(dt,glow,run.shields,reduced,lift);
  }

  tempQuat() { return this.scratch || (this.scratch=this.camera.quaternion.clone()); }

  place(model,x,y,z,f) {
    model.position.set((x-.5)*f*z*this.camera.aspect,(.5-y)*f*z,-z);
    model.position.applyQuaternion(this.camera.quaternion).add(this.camera.position);
  }

  project(x,y,z) {
    project.set(x,y,z).applyMatrix4(this.player.matrixWorld).project(this.camera);
    return {x:(1+project.x)*.5, y:(1-project.y)*.5};
  }

  drawEffects(dt,glow,shield,reduced,lift) {
    const c=this.fx,w=c.canvas.width,h=c.canvas.height;
    c.clearRect(0,0,w,h);
    const size=clamp(h/440,.6,1.14);
    const bar=(x,y,width,height,color)=>{
      c.fillStyle=color;
      c.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(width)),Math.max(1,Math.round(height)));
    };
    const streak=(p,q,color,width)=>{
      c.strokeStyle=color;
      c.lineWidth=width;
      c.beginPath();
      c.moveTo(p.x*w,p.y*h);
      c.lineTo(q.x*w,q.y*h);
      c.stroke();
    };
    const t=this.time;
    const tail=this.project(0,0,1.38);
    const exhaust=[this.project(-.59,0,.74),tail,this.project(.59,0,.74)];
    const unit=clamp(this.width/this.height,.6,1);
    const engines=glow?'#ffe577':'#72fcff';
    for(const [i,p] of exhaust.entries()){
      const x=p.x*w,y=p.y*h;
      const stretch=unit*(i===1?1.2:.79)*size;
      const len=Math.round(stretch*(9+27*lift+4*Math.sin(t*26+i)+this.kick*7));
      const plume=glow?'#ff8538':'#12ebff';
      for(let j=0;j<len;j++){
        const radius=Math.max(.8,(1-j/len)*(6+lift*1.9)*stretch);
        const drift=j*.18*this.bank;
        c.globalAlpha=.88*(1-j/len);
        bar(x-radius+drift,y+j,radius*2,1,plume);
        c.globalAlpha=1;
        if(j<len*.68) bar(x-radius*.53+drift,y+j,radius*1.13,1,engines);
        if(j<len*.38) bar(x-radius*.33+drift,y+j,radius*.73,1,'#fff');
      }
      c.globalAlpha=.33;
      bar(x-10*stretch,y-1,20*stretch,2,'#fff');
      c.globalAlpha=1;
    }
    if(lift>.05&&!reduced){
      for(const side of [-1,1]){
        const p=this.project(2.32*side,.16,1.12);
        const q={x:p.x+side*.089*unit+this.bank*.053,y:p.y+.207};
        for(let i=0;i<10;i++){
          c.globalAlpha=lift*(1-i/10)*.68;
          const line=s=>({x:p.x+(q.x-p.x)*s,y:p.y+(q.y-p.y)*s});
          streak(line(i/10),line((i+1)/10),glow?'#fff685':'#fff',1.55*size);
        }
      }
      c.globalAlpha=1;
      const speed=glow?1.45:1;
      for(let i=1;i<39;i++){
        const a=i*2.399, u=wrap(t*speed*.61+i*.734,1);
        const p=k=>({x:.5+Math.cos(a)*(.21+k*k*.72)*unit,y:.41+Math.sin(a)*(.15+k*k*.61)});
        c.globalAlpha=lift*u*.5;
        streak(p(u),p(u+.034*speed),'#fff',1.2*size);
      }
      c.globalAlpha=1;
    }
    if (shield) {
      c.strokeStyle='rgba(194,255,255,.73)';
      c.lineWidth=2;
      c.beginPath();
      c.ellipse(tail.x*w,(tail.y-.043)*h,h*.159*unit,h*.087*unit,0,0,TAU);
      c.stroke();
    }
    for(const blast of this.bursts){
      blast.age+=dt;
      const a=blast.age;
      if(a<.124){
        for(const side of [-1,1]){
          const p=this.project(side*.67,.04,-.74);
          const ray=k=>({x:p.x+(blast.x-p.x)*k,y:p.y+(blast.y-p.y)*k});
          const start=ray(clamp(a*11-.26,0,1)),end=ray(Math.min(a*11+.25,1));
          streak(start,end,'#ff983f',5*size); streak(start,end,'#fffada',2*size);
        }
      }
      const ratio=Math.min(1,Math.max(0,(a-.052)/.48));
      if(!ratio) continue;
      const count=blast.kill?25:10;
      for(let i=0;i<count;i++){
        const theta=i*2.399, length=(reduced?11:(blast.kill?44:18))*(.5+.5*Math.sin(i*13))*size;
        const r=length*Math.sqrt(ratio), scale=1-ratio;
        const bx=blast.x*w+r*Math.cos(theta);
        const by=blast.y*h+r*Math.sin(theta)+(reduced?0:18*ratio*ratio);
        bar(bx,by,(3+i%5)*scale,(2+i%5)*scale,['#fc5527','#ffd23b','#fffdd6','#ffffff'][i%4]);
      }
    }
    this.bursts=this.bursts.filter(b=>b.age<.53);
    if(this.shock>0){
      c.strokeStyle='rgba(255,73,52,'+this.shock*.785+')';
      c.lineWidth=14;
      c.strokeRect(0,0,w,h);
    }
  }
}

// Keep geometry, projection and timing consistent even if WebGL is disabled.
class SoftwareView {
  constructor(canvas, sea) {
    this.ctx=canvas.getContext('2d');
    this.software=true;
    this.sea=sea;
    this.matrix=sea.matrixWorld.clone();
    this.palette=Float32Array.from({length:1024},(_,i)=>Math.min(255,255*Math.pow(i/900,.45455)));
  }
  setSize(w,h) {
    this.ctx.canvas.width=w; this.ctx.canvas.height=h;
    this.image=this.ctx.createImageData(w,h);
    this.pixels=new Uint32Array(this.image.data.buffer);
    this.depth=new Float32Array(w*h);
  }
  render(scene, camera) {
    scene.updateMatrixWorld();
    const w=this.image.width,h=this.image.height;
    this.depth.fill(-1);
    this.pixels.fill(0);
    const horizon=Math.round(h*(.5+Math.tan(camera.rotation.x)/1.019));
    const move=this.sea.material.uniforms.offset.value,t=this.sea.material.uniforms.clock.value;
    for(let y=horizon;y<h;y++){
      const z=9*h/(y-horizon+.5);
      const bar=.53+.47*Math.cos(z*.94+move-.4*t);
      const fog=clamp((z-40)/230,0,1);
      const r=15+167*fog,g=161+12*bar+60*fog,b=208+9*bar+28*fog;
      this.pixels.fill(0xff000000|b<<16|g<<8|r,y*w,y*w+w);
    }
    for(let i=0;i<850;i++){
      const z=wrap(i*.831-move,100)+9;
      const x=Math.round(w*.5+Math.sin(i*2.4)*54*h/z);
      const y=Math.round(horizon+9*h/z);
      if(x<0||x>w||y>=h)continue;
      this.pixels.fill(i%3?0xffe1c433:0xfffbf7c9,y*w+x,y*w+Math.min(w,x+Math.ceil(h*.74/z)));
    }
    const vp=this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    for(const obj of scene.children){
      if(!obj.visible||obj===this.sea)continue;
      const matrix=obj.modelViewMatrix.multiplyMatrices(vp,obj.matrixWorld).elements;
      const {position,color}=obj.geometry.attributes;
      const v=position.array, cols=color.array;
      const fog=clamp((-obj.position.z-43)/184,0,1);
      const srgb=this.palette;
      const channel=i=>srgb[Math.max(0,Math.min(1023,Math.floor(cols[i]*900)))]*(1-fog);
      for(let k=0;k<v.length;k+=9){
        let ok=true;
        for(let j=0;j<3;j++){
          const i=k+j*3, x=v[i], y=v[i+1], z=v[i+2];
          const depth=x*matrix[3]+y*matrix[7]+z*matrix[11]+matrix[15];
          if(depth<.2){ok=false;break;}
          const p=j*3;
          tmp[p]=w*.5*(1+(x*matrix[0]+y*matrix[4]+z*matrix[8]+matrix[12])/depth);
          tmp[p+1]=h*.5*(1-(x*matrix[1]+y*matrix[5]+z*matrix[9]+matrix[13])/depth);
          tmp[p+2]=1/depth;
        }
        if(!ok)continue;
        const x0=tmp[0], y0=tmp[1], x1=tmp[3], y1=tmp[4], x2=tmp[6], y2=tmp[7];
        const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),right=Math.min(w-1,Math.max(x0,x1,x2));
        if(right<left)continue;
        const top=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),bottom=Math.min(h-1,Math.max(y0,y1,y2));
        if(bottom<top)continue;
        const den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
        if(Math.abs(den)<1e-5)continue;
        const pixel=0xff000000|(channel(k+2)+240*fog)<<16|(channel(k+1)+241*fog)<<8|(channel(k)+180*fog);
        for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++){
          const a=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/den;
          const b=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/den;
          if(a<0||b<0||a+b>1)continue;
          const index=y*w+x, z=a*tmp[2]+b*tmp[5]+(1-a-b)*tmp[8];
          if(z>=this.depth[index]){this.depth[index]=z;this.pixels[index]=pixel;}
        }
      }
    }
    this.ctx.putImageData(this.image,0,0);
  }
}
const tmp=new Float32Array(9);
