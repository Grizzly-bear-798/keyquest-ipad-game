import {composer,frameCount,sampleRate} from './score.js';

export const defaults={mute:false,music:65,sfx:60,voice:65};

export class AudioDeck {
  constructor(prefs) {
    this.prefs=prefs;
    this.onAir=false;
    this.nextAnnouncement=0;
    this.sources=new Set();
    this.speech=window.speechSynthesis;
  }

  unlock() {
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    try {
      if(!this.ctx){
        this.ctx=new Audio({latencyHint:'interactive'});
        this.master=this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.musicBus=this.ctx.createGain();
        this.musicBus.connect(this.master);
        this.sfxBus=this.ctx.createGain();
        this.sfxBus.connect(this.master);
        this.mix(true);
        this.buildTrack();
      }
      if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
    } catch { /* Input stays available when the system restricts audio. */ }
  }

  buildTrack() {
    const ctx=this.ctx;
    this.song=ctx.createBuffer(2,frameCount,sampleRate);
    const write=composer(this.song.getChannelData(0),this.song.getChannelData(1));
    let bar=0;
    const batch=()=>{
      write(bar++);
      if(bar<32) setTimeout(batch,0);
      else {
        const loop=ctx.createBufferSource();
        loop.buffer=this.song;
        loop.loop=true;
        loop.connect(this.musicBus);
        this.loop=loop;
        loop.start();
      }
    };
    batch();
  }

  mix(instant=false) {
    const {mute,music,voice,sfx}=this.prefs;
    if((mute||!voice)&&this.speech)this.speech.cancel();
    if(!this.ctx)return;
    const now=this.ctx.currentTime;
    const update=(param,value,fade)=>{
      param.cancelScheduledValues(now);
      if(instant) param.setValueAtTime(value,now);
      else param.setTargetAtTime(value,now,fade);
    };
    update(this.master.gain,mute?0:.86,.012);
    update(this.musicBus.gain,this.onAir?music/100:0,.034);
    update(this.sfxBus.gain,sfx/100,.012);
  }

  start() {
    this.onAir=true;
    this.unlock();
    this.mix();
    this.nextAnnouncement=0;
  }

  pause() {
    this.onAir=false;
    this.speech?.cancel();
    this.mix();
    if(this.ctx?.state==='running') this.ctx.suspend().catch(()=>{});
  }

  speak(text,english=false,priority=false) {
    if(!this.speech||!window.SpeechSynthesisUtterance||!this.prefs.voice||this.prefs.mute) return;
    if(!priority && performance.now()<this.nextAnnouncement) return;
    this.speech.cancel();
    const line=new SpeechSynthesisUtterance(text);
    line.lang=english?'en-US':'zh-CN';
    const voice=this.speech.getVoices?.().find(v=>v.lang.replace('_','-')===line.lang&&v.localService);
    if(voice)line.voice=voice;
    line.volume=this.prefs.voice/100;
    line.pitch=1.06;
    line.rate=1.08;
    this.speech.speak(line);
    this.nextAnnouncement=performance.now()+(english?1050:2400);
  }

  tone(from,to,duration,volume,type='triangle',delay=0) {
    if(!this.ctx||this.prefs.mute||this.sources.size>24) return;
    const ctx=this.ctx;
    const t=ctx.currentTime+delay;
    const osc=ctx.createOscillator(),env=ctx.createGain();
    osc.frequency.setValueAtTime(from,t);
    osc.frequency.exponentialRampToValueAtTime(to,t+duration);
    osc.type=type;
    env.gain.setValueAtTime(.0001,t);
    env.gain.linearRampToValueAtTime(volume,t+.006);
    env.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(env);
    env.connect(this.sfxBus);
    osc.onended=()=>{this.sources.delete(osc);osc.disconnect();env.disconnect();};
    this.sources.add(osc);
    osc.start(t);
    osc.stop(t+duration+.015);
  }

  hit(result,g) {
    if(result.miss){
      this.tone(176,54,.24,.22,'sawtooth');
      if(g.lives===1) this.speak('注意，最后一颗心');
      return;
    }
    this.tone(1040,258,.11,.19);
    if(result.kill){
      this.tone(312,104,.185,.28,'sine',.046);
      this.tone(584,980,.18,.19,'triangle',.077);
      if(result.power){
        this.tone(780,1560,.36,.19,'triangle',.145);
        this.speak('护盾就绪，火力全开',false,true);
      }
      else if(result.word.length>1)this.speak(result.word.toLowerCase(),true);
      else if(g.combo===3)this.speak('连续命中');
    }
  }

  end(reason){
    this.onAir=false;
    this.mix();
    const lost=reason==='damage';
    [0,.09,.18,.33].forEach((d,i)=>{
      const freq=(lost?[392,330,294,220]:[294,370,440,588])[i];
      this.tone(freq,freq,.4,.24,'triangle',d);
    });
    this.speak(lost?'返航，重新集结':'航线完成',false,true);
  }
}
