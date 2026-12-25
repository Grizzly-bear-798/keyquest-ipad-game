// "Island Relay" — 32 bars at 120 BPM. All instruments are generated locally.
const SR=24000, step=SR/8, bar=step*16, TAU=2*Math.PI;
export const sampleRate=SR, frameCount=bar*32;
const notes=[
  [0,62,3, 4,66,1, 6,69,3, 10,71,2, 13,69,1, 14,66,2],
  [1,64,2, 4,62,3, 7,59,2, 10,62,3],
  [0,57,2, 3,62,2, 6,66,2, 8,67,3, 11,66,2, 14,64,2],
  [0,61,4, 6,59,2, 9,61,2, 12,64,3],
  [0,62,3, 4,66,1, 6,69,3, 10,73,2, 13,71,2],
  [0,69,4, 5,66,2, 8,64,2, 10,62,4, 15,61,1],
  [0,59,3, 4,62,2, 7,66,2, 10,64,2, 12,62,2, 14,59,1],
  [0,61,5, 8,57,2, 11,61,2, 14,64,2],
  [0,74,4, 6,73,2, 8,69,2, 11,66,3],
  [0,71,3, 4,69,2, 6,66,4, 12,62,3],
  [0,67,3, 4,71,1, 6,74,4, 12,76,2, 14,74,2],
  [0,73,3, 4,69,2, 8,64,3, 12,66,4],
  [0,62,1, 2,66,1, 5,69,4, 10,73,2, 14,74,2],
  [0,71,4, 6,69,2, 8,66,3, 11,64,2, 14,62,2],
  [0,67,4, 6,66,2, 8,64,3, 12,61,3],
  [0,62,7, 10,57,1, 12,61,2, 14,64,2]
];
const harmony=[
  [38,57,61,66,69],[35,54,57,62,66],[31,55,59,62,69],[33,52,57,61,64],
  [42,54,57,61,64],[35,54,59,62,69],[40,55,59,62,66],[33,52,57,61,67],
  [31,55,59,62,66],[38,54,57,62,69],[40,55,59,62,67],[35,54,57,62,66],
  [31,55,59,62,69],[42,52,57,61,66],[33,52,57,61,67],[38,54,57,62,64]
];

function sample(kind,n,len) {
  const wave=new Float32Array(Math.floor(len*SR));
  const hz=440*Math.pow(2,(n-69)/12);
  let prng=43,previous=0;
  for(let i=0;i<wave.length;i++) {
    const t=i/SR,p=t*TAU*hz;
    const env=Math.max(0,Math.min(1,t/(kind==='pad'?.12:.006),(len-t)/(kind==='pad'?.25:.041)));
    const noise=(prng=Math.imul(1664525,prng)+1013904223|0)/2147483648;
    switch(kind) {
      case 'lead':
        wave[i]=(.64*Math.sin(p+.19*Math.sin(2*p))+.26*Math.sin(p*2.002)+.11*Math.sin(p*3)+.08*Math.sin(p*5))*env*Math.exp(-2.9*t); break;
      case 'bass':
        wave[i]=(Math.sin(p)+.25*Math.sin(p*2)+.18*Math.sin(p*3))*env*Math.exp(-4*t); break;
      case 'bell':
        wave[i]=(Math.sin(p)+.24*Math.sin(p*3.01)+.13*Math.sin(p*5.03))*env*Math.exp(-8.1*t); break;
      case 'pad':
        wave[i]=(Math.sin(.995*p)+Math.sin(1.005*p)+.43*Math.sin(p*2))*.48*env; break;
      case 'kick':
        wave[i]=(Math.sin(314*t+19.6*(1-Math.exp(-48*t)))+.108*noise*Math.exp(-81*t))*Math.exp(-14*t)*Math.min(1,t*710); break;
      case 'snare':
        wave[i]=(noise*.64+.48*Math.sin(1180*t)*Math.exp(-10*t))*Math.exp(-17*t); break;
      case 'hat':
        wave[i]=(noise-previous)*Math.exp(-5*t/len)*.45; break;
    }
    previous=noise;
  }
  return wave;
}

export function composer(left,right) {
  const bank=new Map();
  function put(time,kind,n,len,volume,pan=0){
    const key=[kind,n,len].join('/');
    if(!bank.has(key))bank.set(key,sample(kind,n,len));
    const src=bank.get(key);
    let ix=Math.round(time*step)%frameCount;
    const a=volume*(1-pan),b=volume*(1+pan);
    for(let j=0;j<src.length;j++){
      left[ix]+=a*src[j]; right[ix]+=b*src[j];
      if(++ix===frameCount)ix=0;
    }
  }
  return i=>{
    const offset=i*16;
    const [root,...chord]=harmony[i%16];
    const soft=(i>=16&&i<20)||i===31;
    const final=i>=24;
    const add=(n,...rest)=>put(offset+n,...rest);
    for(const k of [0,1,2,3]) add(0,'pad',chord[k],2.16,.038,k%2?.31:-.31);
    for(const [k,rank] of [0,2,3,1,0,1,3,2].entries()){
      const key=chord[rank]+(k%2?12:0);
      add(k*2+.08,'bell',key,.47,.063,k%2?.34:-.34);
      add(k*2+3.08,'bell',key,.47,.016,k%2?-.6:.6);
    }
    for(const k of [0,6,8,11,14]) {
      if(soft&&k!==0&&k!==8)continue;
      add(k,'bass',root+(k===11?7:k===6?12:0),k%8===0?.38:.22,.19);
    }
    if(!soft) {
      for(const k of (i%4===3?[0,6,8,14]:[0,6,10]))add(k,'kick',0,.34,.34);
      for(const k of [4,12])add(k,'snare',0,.23,.175,.09);
    }
    for(let k=0;k<16;k+=2) {
      if(soft&&k%4===0)continue;
      add(k+.035,'hat',0,k===14?.156:.067,k%4?.074:.042,-.22);
    }
    if(i%8===7) for(let j=0;j<3;j++) add(13+j,'snare',0,.16,.052+j*.037,.2-j*.2);
    const lead=notes[i%16];
    for(let j=0;j<lead.length;j+=3){
      const at=lead[j], pitch=lead[j+1]+(soft?12:0), duration=lead[j+2]*.125+.025;
      add(at,soft?'bell':'lead',pitch,duration,soft?.12:.168,-.055);
      add(at+3,'lead',pitch,duration,.034,.49);
      if(final) add(at,'bell',pitch+12,duration,.039,-.25);
    }
  };
}
