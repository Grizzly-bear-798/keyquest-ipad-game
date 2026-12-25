import { Mesh, PlaneGeometry, ShaderMaterial, Color } from 'three';
import {randomFrom} from './game.js';

// World-space bands keep their scale as the camera moves through the archipelago.
export function ocean() {
  const material = new ShaderMaterial({
    uniforms: {
      clock:{value:0}, offset:{value:0}, horizon:{value:new Color(0xaaeeed)},
      waterTint:{value:new Color(0xffffff)}, sunColor:{value:new Color(0xfff6bf)}
    },
    vertexShader:`
      varying vec3 p;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        p=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }
    `,
    fragmentShader:`
      varying vec3 p;
      uniform float clock,offset;
      uniform vec3 waterTint,horizon,sunColor;
      float hash(vec2 p) {
        vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float noise(vec2 p){
        vec2 g=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(g),hash(g+vec2(1.,0.)),f.x),mix(hash(g+vec2(0.,1.)),hash(g+vec2(1.,1.)),f.x),f.y);
      }
      void main(){
        float depth=length(p-cameraPosition);
        vec2 q=p.xz-vec2(0.,offset);
        vec2 v=(p.xz-cameraPosition.xz)/depth;
        float mixFar=smoothstep(40.,290.,depth);
        float light=1.-smoothstep(.005,.18,abs(v.x+.335));
        float patches=noise(q*.060)+.24*noise(q*.142+5.);
        float shoal=smoothstep(.55,1.,patches);
        float ripples=noise(q*vec2(.26,.99)+vec2(clock*.21,clock*.42));
        float crests=noise(q*vec2(.37,1.16)+vec2(-clock*.28,clock*.18));
        float crest=ripples*.68+crests*.32;
        float bands=floor(crest*6.)/6.;
        vec3 c=mix(vec3(.004,.258,.569),vec3(.0,.682,.698),shoal);
        c+=vec3(-.01,.08,.07)*smoothstep(15.,58.,depth);
        c=c*(.78+.39*bands);
        c+=vec3(.016,.086,.07)*step(.67,crest);
        c+=vec3(.01,.099,.08)*smoothstep(.69,.72,patches)*step(.42,ripples);
        float sparkle=step(.82-.19*light,crest)*smoothstep(.16,.81,crests);
        c+=vec3(.64,.62,.42)*sparkle*(1.-smoothstep(55.,120.,depth));
        c*=waterTint;
        c+=sunColor*light*(.075+step(.64,ripples)*.58)*smoothstep(21.,83.,depth);
        c=mix(c,horizon,mixFar*.96);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const sea=new Mesh(new PlaneGeometry(2300,950),material);
  sea.rotation.x=-Math.PI/2;
  sea.position.z=-448;
  return sea;
}

// Raster clouds with sunlit edges, painted at the same resolution as the world.
function bank(seed, width, height) {
  const image=document.createElement('canvas');
  image.width=width; image.height=height;
  const c=image.getContext('2d'), rnd=randomFrom(seed);
  const lumps=[];
  for(let i=0;i<30;i++) {
    const x=.1+.8*rnd();
    const r=Math.min(x,1-x)*(.08+rnd()*.28);
    lumps.push([x,.76-rnd()*.098,r*1.65,r*1.24]);
  }
  for(let i=0;i<8;i++){
    const x=.16+.68*rnd(),h=Math.sin(Math.PI*x);
    lumps.push([x,.75-(.09+.21*rnd())*h,.055+.081*rnd(),.132+.223*rnd()*h]);
  }
  lumps.push([.49,.414,.144,.35],[.59,.509,.169,.306],[.36,.6,.158,.258]);
  function cloudPass(dx,dy,col,shrink) {
    c.fillStyle=col;
    for (const [x,y,rx,ry] of lumps) {
      const r=rx*width*shrink,s=ry*height*shrink;
      for (let k=-Math.floor(s);k<=s;k++){
        const rw=Math.round(r*Math.sqrt(1-k*k/(s*s)));
        c.fillRect(Math.round(x*width+dx)-rw,Math.round(y*height+dy)+k,2*rw,1);
      }
    }
  }
  cloudPass(0,0,'#9bdbee',1);
  cloudPass(-1,-height*.055,'#ceeff4',.99);
  cloudPass(-width*.016,-height*.105,'#fffef2',.88);
  for(let i=0;i<25;i++){
    c.fillStyle=i%3?'#dff5f7':'#fbfff7';
    c.fillRect(Math.round(width*(.16+random()* .61)),Math.round(height*(.55+random()*.32)),Math.round(random()*width*.14),1);
  }
  function random(){return rnd();}
  return image;
}

export class Skies {
  constructor(canvas) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.banks=Array.from({length:7},(_,i)=>bank(316+i,200,84));
    this.randoms = Array.from({length:80}, (_,i) => randomFrom('sky'+i)());
  }

  resize(width,height) {
    this.canvas.width=width;
    this.canvas.height=Math.floor(height*.52);
    this.height=height;
    this.ctx.imageSmoothingEnabled=false;
    this.lastFrame=-1;
  }

  draw(time,offset,pitch,pan,sun) {
    if (Math.floor(time*18)===this.lastFrame) return;
    this.lastFrame=Math.floor(time*18);
    const c=this.ctx, w=c.canvas.width,h=this.height;
    const horizon=Math.round(h*(.5+Math.tan(pitch)/1.019));
    const gy=c.createLinearGradient(0,0,0,horizon);
    const rgb=(a,b)=>'rgb('+a.map((v,i)=>Math.round(v+sun*(b[i]-v))).join(',')+')';
    gy.addColorStop(0,rgb([46,172,244],[89,109,213]));
    gy.addColorStop(.56,rgb([122,219,249],[245,149,151]));
    gy.addColorStop(1,rgb([212,248,239],[255,221,155]));
    c.fillStyle=gy;
    c.fillRect(0,0,w,c.canvas.height);
    const sunX=Math.floor(.5*w-Math.min(.34*h,.204*w)-pan*h),sunY=Math.floor(horizon-h*(.224-.062*sun));
    const r=Math.floor(.042*h);
    c.fillStyle='#fffbc0';
    for(let i=-r;i<=r;i++){
      const width=Math.floor(Math.sqrt(r*r-i*i));
      c.fillRect(sunX-width,sunY+i,width*2,1);
    }
    const cloud=(idx,x,y,s,opacity)=>{
      const a=this.banks[idx],cw=Math.floor(Math.min(h,w*.91)*s),ch=Math.floor(cw*.42);
      c.globalAlpha=opacity;
      c.drawImage(a,Math.round(x*w-pan*h+Math.sin(time*.04+idx)*.015*h-cw/2),Math.floor(horizon+h*y-ch),cw,ch);
    };
    for(let i=0;i<12;i++) cloud(i%7,i/11,.019,.21+this.randoms[i]*.29,.6);
    cloud(5,.76,-.105,.32,.74);
    cloud(4,.235,-.089,.24,.79);
    cloud(3,.41,-.19,.205,.59);
    cloud(2,.693,-.227,.164,.63);
    cloud(1,.951,-.047,.69,.97);
    cloud(0,.018,-.025,.87,1);
    cloud(6,.809,-.03,.41,1);
    cloud(3,.107,-.054,.45,.98);
    c.globalAlpha=1;
    // Hazy mountain ridges, stepped on the pixel grid.
    for(let k=0;k<2;k++) {
      c.fillStyle=k===0?'#91d7e0':'#71c9d1';
      for(let i=0;i<w;i++){
        const x=i/h+pan*.45+offset*.00014+k*3;
        const a=Math.max(0,Math.sin(x*8)+.36*Math.sin(x*21)+.13*Math.sin(x*61)+.058*Math.sin(x*110));
        const high=Math.max(0,Math.round(a*h*(k?.034:.059)));
        c.fillRect(i,horizon-high,1,high+1);
      }
    }
    if(sun>0.001) {
      c.fillStyle='rgba(255,158,112,'+sun*.165+')';
      c.fillRect(0,0,w,c.canvas.height);
    }
    // A loose flock crosses high above the targets.
    c.fillStyle='#36789a';
    for(let i=0;i<5;i++){
      const x=Math.round((time*.018+.17+(i-2)*.017)%1.2*w-.04*w);
      const y=Math.round(h*.205+Math.abs(i-2)*.01*h+Math.sin(time*1.3+i)*1.6);
      const dy=Math.round(Math.sin(time*5+i*.7));
      c.fillRect(x,y,2,1); c.fillRect(x-2,y-1-dy,2,1); c.fillRect(x+2,y-1-dy,2,1);
    }
  }
}
