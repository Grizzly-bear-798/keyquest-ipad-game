import {createElement, Volume2, VolumeX, Music2, Timer, Pause, Play, Settings, Zap, Trophy, X, House, AudioLines, Mic, RotateCcw} from 'lucide';
import {Run, letterFor, modes, drills, hull, dailyGoal, localDay} from './game.js';
import {World} from './world.js';
import {AudioDeck, defaults} from './sound.js';

const $=id=>document.getElementById(id);
const icons={Volume2, VolumeX, Music2, Timer, Pause, Play, Settings, Zap, Trophy, X, House, AudioLines, Mic, RotateCcw};
function icon(name){
  const svg=createElement(icons[name]);
  svg.setAttribute('aria-hidden','true');
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(el=>el.replaceWith(icon(el.dataset.icon)));
const storageKey='keyquest-air-2';
const prefs={...defaults,mode:'rush',drill:'mixed',best:{}};
try{
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved){
    if(Object.hasOwn(modes,saved.mode))prefs.mode=saved.mode;
    if(Object.hasOwn(drills,saved.drill))prefs.drill=saved.drill;
    if(saved.best && typeof saved.best==='object') prefs.best=saved.best;
    prefs.mute=!!saved.mute;
    for(const k of ['music','sfx','voice']) if(Number.isFinite(saved[k]))prefs[k]=Math.max(0,Math.min(100,saved[k]));
  }
}catch {}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(prefs));}catch {}}
const pad=(n,length=6)=>String(n).padStart(length,'0');
const now=()=>performance.now()/1000;
const dialog=$('options'),labels=[...document.querySelectorAll('.enemy')];
const audio=new AudioDeck(prefs);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const world=new World($('flight'),$('sky'),$('effects'),labels,reduced);
let run, lastTime, dirty=true, versionPending=false;
const hearts=Array.from({length:hull},()=>$('hearts').appendChild(document.createElement('i')));
const modeButtons=[...document.querySelectorAll('[data-mode]')];
const drillButtons=[...document.querySelectorAll('[data-drill]')];
const best=()=>Number(prefs.best[run.recordKey])||0;

function write(id,value){
  const el=$(id);
  if(el.textContent!==String(value))el.textContent=value;
}
function clock(){
  const sec=run.mode==='rush'?Math.ceil(run.time):Math.floor(run.time);
  const burst=Math.ceil(run.burst);
  const state=[sec,burst,run.correct,run.wpm,run.takedowns].join('/');
  if(state===lastTime)return;
  lastTime=state;
  write('timer',pad(Math.floor(sec/60),2)+':'+pad(sec%60,2));
  $('timerBar').style.transform='scaleX('+run.progress+')';
  $('counter').hidden=run.mode!=='daily';
  $('timerBar').parentElement.hidden=run.mode==='daily'||run.mode==='endless';
  write('counter',run.takedowns+'/'+dailyGoal);
  $('arena').classList.toggle('lowTime',run.mode==='rush'&&sec<=10);
  write('wpm',run.wpm);
  $('power').hidden=!burst;
  if(burst)$('power').querySelector('span').textContent=burst+'s';
}
function showTargets(){
  for(let i=0;i<labels.length;i++){
    const tag=labels[i], target=run.targets[i], text=tag.firstElementChild;
    tag.hidden=!target;
    if(!target) continue;
    tag.classList.toggle('lock',run.lock===i);
    tag.dataset.length=target.text.length===1?'single':target.text.length<5?'short':'long';
    if(target.index){
      const done=document.createElement('b'), next=document.createElement('u');
      done.textContent=target.text.slice(0,target.index);
      next.textContent=target.text[target.index];
      text.replaceChildren(done,next,target.text.slice(target.index+1));
    }else if(text.textContent!==target.text||text.childElementCount) text.textContent=target.text;
    if(tag.dataset.id!==String(target.id)){
      tag.dataset.id=target.id;
      if(!reduced.matches&&run.phase==='flying') text.animate([{transform:'scale(.43)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:190,easing:'ease-out'});
    }
  }
  write('targetLine',run.targets.filter(Boolean).map(t=>t.text.slice(t.index)).join(' '));
}
function render(){
  dirty=true;
  const ready=run.phase==='ready';
  $('arena').dataset.phase=run.phase;
  $('launch').hidden=!ready;
  $('record').hidden=!ready||!best();
  $('runLabel').hidden=ready;
  write('runLabel',modes[run.mode]);
  write('bestScore',pad(best()));
  write('stageNumber',pad(Math.min(99,run.level),2));
  write('score',pad(run.score));
  write('combo',run.combo);
  write('accuracy',run.accuracy+'%');
  hearts.forEach((p,i)=>p.classList.toggle('lost',i>=run.lives));
  $('hearts').setAttribute('aria-label','生命值 '+run.lives+' / '+hull);
  $('hearts').classList.toggle('shield',!!run.shields);
  tool('pauseButton',ready?'飞行设置':'暂停任务',ready?'Settings':'Pause');
  modeButtons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===run.mode));
  drillButtons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.drill===run.drill));
  clock();
  showTargets();
}

function tool(id,title,glyph) {
  const btn=$(id);
  if(btn.dataset.glyph!==glyph){
    btn.dataset.glyph=glyph;
    btn.title=title;
    btn.setAttribute('aria-label',title);
    btn.replaceChildren(icon(glyph));
  }
}

function feedback(text,lane){
  const el=$('feedback'),pos=world.lanes[lane];
  const x=pos?.x??.5, y=pos?.y??.43;
  el.style.left=(x*100)+'%';
  el.style.top=((y+.087)*100)+'%';
  el.textContent=text;
  el.getAnimations().forEach(a=>a.cancel());
  el.animate([{opacity:1,transform:'translate(-50%,0)'},{opacity:1,offset:.55},{opacity:0,transform:'translate(-50%,-60%)'}],{duration:reduced.matches?360:590,easing:'ease-out',fill:'forwards'});
}

function enter(){
  if(run.phase!=='ready'&&run.phase!=='paused')return;
  const first=run.phase==='ready';
  if(first&&run.day!==localDay())reset();
  run.start(now());
  $('arena').focus({preventScroll:true});
  render();
  audio.start();
  if(first){
    audio.tone(196,588,.42,.18);
    audio.speak('起飞，航线已锁定',false,true);
  }
}

function reset(){
  run=new Run(prefs.mode,prefs.drill);
  lastTime=null;
  world.turn=world.sway=world.bank=world.shock=world.kick=world.speed=0;
  world.bursts.length=0;
  world.lastHit.fill(-4);
  $('feedback').textContent='';
  render();
}

function result(){
  if(dialog.open)return;
  const record=run.score>best();
  if(record) {
    for(const k of Object.keys(prefs.best))if(k.startsWith('daily-')&&k!==run.recordKey) delete prefs.best[k];
    prefs.best[run.recordKey]=run.score;
    save();
  }
  audio.end(run.reason);
  render();
  write('resultScore',pad(run.score));
  write('personalBest',record?'刷新个人最佳':'个人最佳 '+pad(best()));
  const stats=$('resultStats');
  stats.replaceChildren();
  const elapsed=pad(Math.floor(run.elapsed/60),2)+':'+pad(Math.floor(run.elapsed%60),2);
  for(const [caption,value] of [['击落',run.takedowns],['最高连击',run.peak],['准确率',run.accuracy+'%'],['WPM',run.wpm],['飞行时间',elapsed],['航程',Math.floor(world.travel-startDistance)+' m']]){
    const pair=document.createElement('div');
    pair.append(document.createElement('dt'),document.createElement('dd'));
    pair.firstChild.textContent=caption;
    pair.lastChild.textContent=value;
    stats.append(pair);
  }
  panel('result');
}

function soundControls(){
  $('soundSwitch').setAttribute('aria-checked',!prefs.mute);
  tool('soundButton','声音设置',prefs.mute?'VolumeX':'Volume2');
  for(const k of ['music','sfx','voice']) {
    $(k).value=prefs[k];
    $(k).nextElementSibling.value=prefs[k]+'%';
    $(k).disabled=prefs.mute;
  }
}

function panel(type){
  if(dialog.open)return;
  if(run.phase==='flying'){
    run.pause(now());
    if(run.phase==='over')return result();
    audio.pause();
    render();
  }
  const final=type==='result', paused=run.phase==='paused';
  const title=final?({time:'冲刺结束',complete:'今日航线完成',damage:'巡航结束'})[run.reason]:paused?'巡航暂停':type==='sound'?'声音设置':'飞行设置';
  write('optionsTitle',title);
  $('difficulty').hidden=paused||final||type==='sound'||run.mode==='daily';
  $('mixer').hidden=final;
  $('summary').hidden=!final;
  $('backButton').hidden=!paused&&!final;
  $('resumeButton').replaceChildren(...(final?[icon('RotateCcw'),'再飞一局']:paused?[icon('Play'),'继续巡航']:['完成']));
  soundControls();
  dialog.showModal();
  $('resumeButton').focus({preventScroll:true});
}

function dismiss(replay=false,home=false){
  dialog.close();
  audio.speech?.cancel();
  if(run.phase==='over'||home) {
    audio.pause();
    if(versionPending)return location.reload();
    reset();
    if(replay)return begin();
  } else if(run.phase==='paused')enter();
  else audio.pause();
  $('arena').focus({preventScroll:true});
}

let startDistance=0;
function begin(){
  startDistance=world.travel;
  enter();
}
modeButtons.forEach(b=>b.addEventListener('click',()=>{
  prefs.mode=b.dataset.mode;
  save();
  reset();
  $('arena').focus({preventScroll:true});
}));
drillButtons.forEach(b=>b.addEventListener('click',()=>{
  prefs.drill=b.dataset.drill;
  save();
  reset();
}));
$('startButton').addEventListener('click',begin);
$('pauseButton').addEventListener('click',()=>panel('options'));
$('soundButton').addEventListener('click',()=>panel('sound'));
$('backButton').addEventListener('click',()=>dismiss(false,true));
$('resumeButton').addEventListener('click',()=>dismiss(true));
$('closeDialog').addEventListener('click',()=>dismiss());
dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();
});
$('soundSwitch').addEventListener('click',()=>{
  prefs.mute=!prefs.mute;
  audio.mix();
  soundControls();
  save();
});
for(const channel of ['music','voice','sfx']){
  $(channel).addEventListener('input',e=>{
    prefs[channel]=Number(e.target.value);
    audio.mix();
    soundControls();
    save();
  });
  $(channel).addEventListener('change',()=>{
    if(prefs.mute||channel==='music')return;
    audio.unlock();
    if(channel==='voice')audio.speak('巡航准备就绪',false,true);
    else audio.tone(550,720,.2,.25);
  });
}

document.addEventListener('keydown',e=>{
  if(dialog.open||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.repeat)return;
  if(e.key==='Escape'){
    if(run.phase==='flying'){e.preventDefault();panel('options');}
    return;
  }
  if(e.key==='Enter'&&run.phase==='ready'&&!e.target.closest('button')){
    e.preventDefault();begin();return;
  }
  const key=letterFor(e);
  if(!key)return;
  if(run.phase==='ready'&&run.targets.some(t=>t?.text[0]===key)) begin();
  if(run.phase!=='flying')return;
  e.preventDefault();
  const oldLevel=run.level;
  const event=run.input(key,now());
  if(event){
    world.hit(event);
    const note=event.miss?(event.blocked?'护盾抵挡':'-1'):oldLevel!==run.level?'LEVEL '+pad(run.level,2):'+'+event.points;
    feedback(note,event.lane);
    audio.hit(event,run);
  }
  if(run.phase==='over') result();
  else render();
});

function autoPause(){
  if(run.phase==='flying')panel('options');
}
window.addEventListener('blur',autoPause);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) autoPause();
  else if(run.phase==='ready'&&run.day!==localDay())reset();
});
window.addEventListener('pagehide',()=>{autoPause();audio.pause();});
window.addEventListener('resize',()=>{world.resize();dirty=true;});
let last=now();
function frame(){
  const time=now();
  const dt=time-last;
  if(run.phase==='flying'){
    run.advance(time);
    if(run.phase==='over')result();
    else clock();
  }
  const still=run.phase==='paused'||run.phase==='over'||(run.phase==='ready'&&reduced.matches);
  const frameInterval=run.phase==='ready'||world.renderer.software ? .032 : .015;
  if(dirty||(!still&&dt>=frameInterval)) {
    world.step(Math.min(dt,.1),run);
    dirty=false;
    last=time;
  }
  requestAnimationFrame(frame);
}
reset();
soundControls();
frame();
if('serviceWorker' in navigator&&location.protocol==='https:'){
  const controlled=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!controlled)return;
    if(run.phase==='ready'&&!dialog.open)location.reload();
    else versionPending=true;
  });
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
}
