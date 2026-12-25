import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3, DoubleSide } from 'three';
import { randomFrom } from './game.js';

const TAU = Math.PI * 2;
const cream = 0xfff9da, white = 0xf8ffff, navy = 0x183452, red = 0xf44447, gold = 0xffbb2d;
const material = new MeshBasicMaterial({vertexColors:true, side:DoubleSide});
const sun = new Vector3(-0.48, 0.85, 0.32).normalize();
const va = new Vector3(), vb = new Vector3(), paint = new Color();

// Bake flat lighting into vertex colours. One draw per island, boat or aircraft.
class Model {
  constructor() {
    this.vertices = [];
    this.colors = [];
  }

  face(points, color, center = null) {
    let light = 1;
    if (center) {
      const [p,q,r] = points;
      va.set(q[0]-p[0],q[1]-p[1],q[2]-p[2]);
      vb.set(r[0]-p[0],r[1]-p[1],r[2]-p[2]);
      va.cross(vb).normalize();
      vb.set(p[0]-center[0],p[1]-center[1],p[2]-center[2]);
      if (va.dot(vb) < 0) va.negate();
      light = 0.6 + 0.5*Math.max(0,va.dot(sun)) + va.y*0.08;
    }
    paint.set(color);
    const R=paint.r*light, G=paint.g*(0.14+light*0.86), B=paint.b*(0.35+light*0.65);
    for (let i=1;i<points.length-1;i++) {
      this.vertices.push(...points[0],...points[i],...points[i+1]);
      this.colors.push(R,G,B,R,G,B,R,G,B);
    }
  }

  solid(rings, color) {
    const center=[0,0,0];
    for (const ring of rings) for (const p of ring) {
      for(let a=0;a<3;a++) center[a]+=p[a]/(ring.length*rings.length);
    }
    this.face(rings[0], color, center);
    this.face(rings[rings.length-1],color,center);
    for (let i=1;i<rings.length;i++) {
      const r=rings[i-1], s=rings[i];
      for(let j=0;j<r.length;j++) {
        const k=(j+1)%r.length;
        this.face([r[j],r[k],s[k],s[j]],color,center);
      }
    }
  }

  box(x,y,z,w,h,d,c) {
    this.solid([-1,1].map(s=>[
      [x-w/2,y+s*h/2,z-d/2],[x+w/2,y+s*h/2,z-d/2],
      [x+w/2,y+s*h/2,z+d/2],[x-w/2,y+s*h/2,z+d/2]
    ]),c);
  }

  cone(x,y,z,r,top,h,c,n=10) {
    this.solid([this.ring(x,y,z,r,r,n),this.ring(x,y+h,z,top,top,n)],c);
  }

  ring(x,y,z,w,d,n,fringe) {
    return Array.from({length:n},(_,i)=>{
      const a=i*TAU/n, f=fringe?.[i] ?? 1;
      return [x+w*f*Math.cos(a),y,z+d*f*Math.sin(a)];
    });
  }

  disk(x,y,z,w,d,c,n=12) {
    this.face(this.ring(x,y,z,w,d,n),c);
  }

  // [longitudinal position, height, half-width, half-height]
  hull(x,rings,c,sides=10) {
    this.solid(rings.map(([z,y,r,h])=>Array.from({length:sides},(_,i)=>{
      const a=i*TAU/sides;
      return [x+Math.cos(a)*r,y+Math.sin(a)*h,z];
    })),c);
  }

  slab(corners,h,c) {
    this.solid([corners,corners.map(([x,y,z])=>[x,y+h,z])],c);
  }

  make() {
    const geo = new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(this.vertices,3));
    geo.setAttribute('color',new Float32BufferAttribute(this.colors,3));
    geo.computeBoundingSphere();
    return new Mesh(geo,material);
  }
}

export function interceptor(enemy = false) {
  const m=new Model();
  const accent=enemy?0xf94741:0x04c7b2, trim=enemy?0x8d2542:0x007887;
  const main=enemy?0xff6947:white;
  // Narrow waist, forward canopy and layered exhaust nozzle.
  m.hull(0,[[-1.58,-.01,.024,.04],[-.88,.06,.186,.2],[-.18,.048,.228,.222],
    [.74,.01,.164,.162],[1.17,.02,.124,.127]],main);
  m.hull(0,[[-1,.192,.025,.03],[-.54,.212,.149,.164],[-.13,.17,.135,.105],[.04,.14,.075,.03]],0x123751);
  m.hull(0,[[-.98,.213,.02,.02],[-.57,.24,.14,.152],[-.2,.22,.111,.078]],0x23bad7);
  m.hull(-.051,[[-.84,.306,.014,.018],[-.62,.37,.038,.026],[-.45,.358,.025,.019]],0xbaffff);
  m.hull(0,[[.73,0,.165,.15],[1.04,0,.16,.15],[1.26,0,.135,.138]],trim);
  m.hull(0,[[1.15,0,.15,.153],[1.34,0,.129,.12]],navy);
  m.hull(0,[[1.34,0,.106,.098],[1.36,0,.101,.095]],0x46ffff);
  m.hull(0,[[1.361,0,.066,.064],[1.38,0,.055,.053]],white);
  for (const side of [-1,1]) {
    // Wing panels run along the spar. Their coloured stripes follow the sweep.
    const profile = (t,z) => [side*t,0.02 + t*.038, -.85 + t*.536 + z*(1.32-t*.32)];
    const strip = (a,b,u,v,h,c) => m.slab([profile(a,u),profile(b,u),profile(b,v),profile(a,v)],h,c);
    strip(.075,2.36,0,1,.056,trim);
    strip(.086,2.33,.02,.88,.078,enemy?red:white);
    strip(1.45,1.6,.01,.96,.092,enemy?cream:gold);
    strip(1.65,2.26,0,1,.096,enemy?cream:accent);
    strip(1.93,2.03,0,.54,.109,white);
    strip(.76,1.48,.72,.81,.087,0xaac9d5);
    strip(.33,.68,.89,1,.09,accent);
    strip(.96,1.14,.24,.52,.101,accent);
    strip(.899,1.204,.336,.423,.113,accent);
    strip(.1,.45,.08,.22,.097,accent);
    m.box(side*.58,.091,.363,.268,.19,.18,trim);
    m.hull(side*2.32,[[.41,.146,.03,.02],[.6,.15,.065,.061],[1.12,.16,.054,.04]],trim,6);
    m.box(side*2.32,.173,1.12,.085,.055,.075,side<0?0xff6061:0x8effd2);
    m.hull(side*.59,[[-.57,.038,.07,.06],[-.37,.035,.115,.108],[.62,.02,.102,.117]],main,8);
    m.hull(side*.59,[[.44,.019,.11,.121],[.69,.02,.099,.114]],navy,8);
    m.hull(side*.59,[[.686,.019,.09,.097],[.72,.02,.08,.087]],0x11eaff,8);
    m.hull(side*.59,[[.72,.02,.067,.07],[.74,.02,.056,.063]],0xf9ffff,8);
    // Rudders and horizontal tailplanes
    m.slab([[side*.1,.04,.49],[side*.91,.125,1.09],[side*.91,.135,1.27],[side*.1,.03,1.1]],.042,main);
    m.slab([[side*.66,.147,.925],[side*.91,.13,1.09],[side*.91,.14,1.27],[side*.66,.135,1.219]],.046,accent);
  }
  m.solid([-1,1].map(s=>[[s*.046,.124,.13],[s*.022,.636,.87],[s*.022,.639,1.08],[s*.051,.112,1.02]]),accent);
  m.solid([-1,1].map(s=>[[s*.024,.57,.742],[s*.025,.667,.87],[s*.025,.667,1.096],[s*.025,.57,1.081]]),gold);
  m.box(0,.49,.993,.054,.058,.078,white);
  return m.make();
}

function palm(m,x,y,z,size,random) {
  const dx=(random()-.5)*.9, dz=(random()-.5)*.7;
  const height=size*(1.6+.68*random());
  const top=y+height;
  m.solid([m.ring(x,y,z,.105*size,.105*size,5),
    m.ring(x+dx*.33,y+height*.57,z+dz*.35,.089*size,.089*size,5),
    m.ring(x+dx,top,z+dz,.07*size,.07*size,5)],0xb66736);
  x+=dx; z+=dz;
  m.cone(x,top-.18*size,z,.23*size,.18*size,.24*size,0xb18b2b,7);
  for (let i=0;i<9;i++) {
    const a=i*2.4+random()*.25, l=(1.08+random()*.42)*size;
    const tilt=(i%3)*.24;
    const p=(t,s,h)=>[x+l*(Math.cos(a)*t-Math.sin(a)*s),top+l*(h+tilt*t),z+l*(Math.sin(a)*t+Math.cos(a)*s)];
    const green=[0x11aa58,0x64d441,0xb1ed44,0x13ad52][i%4];
    for(const side of [-1,1]) {
      m.face([p(0,0,0),p(.46,.18*side,.06),p(1,0,-.32),p(.52,0,.16)],side===1?green:0x10945a);
    }
  }
}

function cabin(m,x,y,z,k,roof) {
  m.box(x,y+.54*k,z,1.76*k,1.08*k,1.56*k,cream);
  m.solid([-1,1].map(s=>[[x-k,y+k,z+s*k],[x+k,y+k,z+s*k],[x,y+1.63*k,z+s*k]]),roof);
  m.box(x-.28*k,y+.37*k,z+.787*k,.38*k,.74*k,.045*k,0x246183);
  m.box(x+.4*k,y+.61*k,z+.788*k,.45*k,.44*k,.046*k,0x34bbc3);
  m.box(x+.55*k,y+1.42*k,z-.14*k,.24*k,.74*k,.25*k,0xcd7347);
}

function lighthouse(m,x,y,z,s) {
  m.cone(x,y,z,1.45*s,1.32*s,.41*s,0x717884,12);
  for(let i=0;i<5;i++) {
    m.cone(x,y+s*(.4+i*1.08),z,s*(1.025-.085*i),s*(.94-.085*i),1.084*s,i%2?red:white,12);
    if(i%2===0) m.box(x,y+s*(.89+i*1.08),z+s*(.978-.085*i),.25*s,.47*s,.08*s,navy);
  }
  m.cone(x,y+5.8*s,z,.77*s,1.09*s,.3*s,navy,12);
  m.cone(x,y+6.1*s,z,1.1*s,1.1*s,.12*s,white,12);
  m.cone(x,y+6.2*s,z,.62*s,.62*s,.92*s,0xffe063,10);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    m.box(x+.622*Math.cos(a)*s,y+6.66*s,z+.622*Math.sin(a)*s,.072*s,.962*s,.072*s,navy);
    m.box(x+Math.cos(a)*s,y+6.37*s,z+Math.sin(a)*s,.054*s,.4*s,.054*s,navy);
  }
  m.cone(x,y+7.11*s,z,1.03*s,.15*s,.77*s,red,12);
  m.cone(x,y+7.86*s,z,.078*s,.055*s,.74*s,navy,6);
  m.box(x+.36*s,y+8.45*s,z,.7*s,.37*s,.046*s,red);
}

function landing(m,x,z,d) {
  for(let i=0;i<12;i++) {
    m.box(x, .55,z+i*d/12,1.36,.13,d/13,i%3?0xd3904d:0xffbd6d);
    if(i%4===0||i===11) for(const s of [-1,1]) m.box(x+.67*s,.39,z+i*d/12,.12,1.04,.12,0x82513a);
  }
}

export function island(type, seed) {
  const random=randomFrom(seed);
  const m=new Model();
  const rocky=type==='ridge', large=rocky||type==='village';
  const n=22;
  const f=Array.from({length:n},()=>.91+random()*.17);
  const ring=(r,y)=>m.ring(0,y,0,r*1.22,r*.9,n,f);
  for(const [r,y,c] of [[10.8,.012,0x18b7c4],[9.4,.021,0x20d8ce],[8.5,.032,0x59efd4],[7.6,.044,0xdbfff1]]) m.face(ring(r,y),c);
  m.solid([ring(7.13,.03),ring(6.38,.47),ring(5.7,.53)],0xffdf91);
  const hill=large ? 1.75 : .88;
  m.solid([ring(5.24,.47),ring(4.38,hill)],rocky?0x788077:0x99da43);
  m.face(ring(4.4,hill+.017),0x91df4c);
  for(let i=0;i<18;i++) {
    const a=random()*TAU, d=6.2+random()*1.65;
    const x=d*1.23*Math.cos(a), z=d*.91*Math.sin(a), k=.17+random()*.56;
    m.disk(x,.06,z,k*1.65,k*1.11,0xdbfff2);
    m.cone(x,.054,z,k,k*.47,k*.69,i%2?0x887f79:0xb9a07a,6);
  }
  if(rocky) {
    for(let i=0;i<5;i++){
      const x=(i-2)*1.68, z=-2+3*random(), r=1.5+1.5*random(), h=3.7+random()*6;
      m.cone(x,.9,z,r,r*.57,h,0x53768a,7);
      m.cone(x,.89+h,z,r*.69,r*.42,.95,0x49bb62,7);
    }
  }
  if(type==='beacon') {
    lighthouse(m,-.65,hill,-.65,1.03);
    cabin(m,1.65,hill,1.24,1.16,0xeb5639);
    landing(m,2.92,3.11,5.75);
  }
  if(type==='village') {
    for(let i=0;i<5;i++) cabin(m,(i%3-1)*2.45,hill,i<3?1.31:-1.59,.81+random()*.35,[0xff6843,0x039997,0xec373b][i%3]);
    landing(m,-.51,4.29,5.41);
  }
  if(type==='cove'){
    for (let i=0;i<4;i++) {
      const x=1.3*i-2, z=4.32+random()*.49;
      m.cone(x,.13,z,.05,.049,1.4,cream,5);
      m.cone(x,1.53,z,.76,.06,.4,i%2?red:gold,8);
      m.box(x,.53,z+.57,.5,.06,.82,white);
    }
  }
  const count=rocky?5:type==='cove'?14:8;
  for(let i=0;i<count;i++){
    const t=TAU*(i+random()*.32)/count;
    const x=4.56*Math.cos(t),z=3.12*Math.sin(t);
    if(z>1.4&&Math.abs(x)<3.3&&type!=='palm') continue;
    m.disk(x+.22,hill+.036,z+.14,1.03,.62,0x54b84d,8);
    palm(m,x,hill-.18,z,.86+random()*.89,random);
  }
  for(let i=0;i<13;i++) {
    const t=TAU*random(),r=.48+.54*random();
    m.cone(4.39*Math.cos(t),hill-.19,2.84*Math.sin(t),r,r*.4,r*.89,i%2?0x2fb655:0x76ce32,6);
  }
  return m.make();
}

export function vessel(type, color) {
  const m=new Model();
  const large=type==='carrier'||type==='liner';
  const w=large?1.18:.64,d=large?4.6:1.9;
  m.disk(.08,.023,.13,w*1.3,d*1.14,0x078aa8);
  const deck=(y,s)=>[[-w*s,y,d],[w*s,y,d],[w*s,y,-d*.61],[w*.47*s,y,-d],[0,y,-1.13*d],[-w*.47*s,y,-d],[-w*s,y,-d*.61]];
  m.solid([deck(.03,.75),deck(.38,.94)],large?navy:color);
  m.solid([deck(.38,.94),deck(large?.93:.56,1)],large?color:white);
  m.box(0,large?.92:.56,0,w*1.6,.04,d*1.59,0xdeae76);
  if(type==='sail'){
    m.cone(0,.55,0,.05,.023,4.9,navy,6);
    m.face([[0,5.21,.1],[.65,.85,1.62],[.4,.75,.08]],cream);
    m.face([[0,4.45,-.06],[-.42,.77,-1.7],[0,.77,-.12]],color);
    m.face([[0,5.54,0],[.28,5.24,.79],[0,5.08,0]],red);
  }else if(type==='carrier') {
    m.box(0,1.66,3,1.97,1.47,1.56,cream);
    m.box(0,2.2,3,2,.29,1.62,navy);
    m.box(.31,2.73,3,.57,.77,.67,red);
    for (let i=0;i<4;i++) for (const s of [-1,1])
      m.box(s*.53,1.4,-3.05+1.41*i,.97,.91,1.34,[0xf05b31,0x038aa8,0xffbd44,0xef3b4d,0x008978][i+(s>0?1:0)]);
  }else{
    const levels=large?3:1;
    for(let i=0;i<levels;i++){
      m.box(0,1.08+.74*i,.24,w*1.76,.91,d*(1.43-i*.16),white);
      m.box(0,1.26+.74*i,.24,w*1.8,.28,d*(1.46-i*.16),0x135071);
    }
    m.box(0,1.57+.74*(levels-1),.24,w*1.7,.16,d*(1.48-.16*(levels-1)),color);
    if(large) for(const z of [-.41,1.2]) m.cone(0,3.04,z,.48,.39,1.18,red,8);
  }
  const len=large?8:4.7;
  for(const side of [-1,1]) for(let i=0;i<2;i++) {
    const a=w+.16*i, b=w+len*(.22-i*.084);
    m.face([[side*a,.042,-d*.66],[side*(a+.16),.042,-d*.33],[side*(b+.14),.042,d+len*.7],[side*b,.042,d+len]],0xbafff4);
  }
  m.face([[-w*.79,.038,d*.86],[w*.79,.038,d*.86],[0,.038,d+len]],0xd4fffc);
  return m.make();
}

export function buoy(color) {
  const m=new Model();
  m.disk(0,.07,0,.84,.84,0xaefdf2);
  m.cone(0,0,0,.5,.32,.51,color,8);
  m.cone(0,.51,0,.29,.19,.31,white,8);
  m.cone(0,.82,0,.18,.084,.53,color,8);
  m.box(0,1.46,0,.24,.28,.24,0xffea62);
  return m.make();
}

export function whale() {
  const m = new Model();
  m.hull(0,[[-3,.03,.18,.13],[-2.6,.12,.76,.62],[-1,.22,1.03,.88],[1.17,.18,.77,.61],[2.36,.54,.36,.36],[2.91,1.06,.2,.19]],0x284870);
  for(const s of [-1,1]){
    m.slab([[0,1.06,2.6],[s*1.5,1.41,3.39],[s*1.13,1.28,3.61],[0,1,3.21]],.103,0x173b63);
    m.slab([[s*.78,.39,-1.17],[s*1.63,.16,.48],[s*.78,.19,-.16]],.08,0x335581);
    m.hull(s*.8,[[-1.95,.52,.06,.07],[-1.7,.57,.08,.12],[-1.47,.58,.066,.03]],white,6);
  }
  m.disk(0,.043,0,1.33,3.19,0xbaffef,18);
  m.disk(0,.053,0,1.26,3.1,0x1aacbe,18);
  return m.make();
}
