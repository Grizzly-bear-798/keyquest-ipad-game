import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { composer, frameCount, sampleRate } from '../score.js';

const read = name=>readFileSync(new URL('../dist/'+name,import.meta.url));
const html = read('index.html').toString();

test('production shell omits both guide buttons and the dialog',()=>{
  const js = read(html.match(/src="\.\/(flight-[^"]+\.js)"/)[1]).toString();
  assert.doesNotMatch(html+js,/installButton|installHint|installModal|openInstall|closeInstall|安装到|装到 iPad|装进主屏幕|SETUP GUIDE|·/i);
  assert.match(html,/apple-touch-icon/);
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url,'./');
  assert.equal(manifest.display,'standalone');
  for(const [name,size] of [['apple-touch-icon.png',180],['icon-192.png',192],['icon-512.png',512]]){
    const png=read(name);
    assert.equal(png.readUInt32BE(16),size);
    assert.equal(png.readUInt32BE(20),size);
  }
});

test('install and serve offline under a Pages subdirectory without touching other applications',async ()=>{
  const scope='https://host.test/keyquest-ipad-game/';
  const hooks={}, entries=new Map(), dropped=[];
  const cache={
    addAll:async requests=>{
      for(const req of requests) {
        assert(req.url.startsWith(scope));
        entries.set(req.url,read(req.url.slice(scope.length)));
      }
    },
    match:url=>entries.get(url)
  };
  const caches={
    open:async()=>cache, keys:async()=>['other-app','keyquest-v5','keyquest-flight-previous'],
    delete:async key=>dropped.push(key)
  };
  const self={
    registration:{scope}, addEventListener:(hook,fn)=>{hooks[hook]=fn;},
    clients:{claim:async()=>{}},skipWaiting:async()=>{}
  };
  const fetch=()=>{throw Error('no network');};
  runInNewContext(read('sw.js').toString(),{URL,Request,fetch,caches,self});
  for(const operation of ['install','activate']){
    const tasks=[];
    hooks[operation]({waitUntil:p=>tasks.push(p)});
    await Promise.all(tasks);
  }
  assert.deepEqual(dropped,['keyquest-v5','keyquest-flight-previous']);
  const request=async(path,method='GET')=>{
    let result;
    hooks.fetch({request:{method,url:new URL(path,scope).href},respondWith:p=>{result=p;}});
    return result;
  };
  assert.equal((await request('./?v=5')).toString(),html);
  assert.equal((await request('index.html')).toString(),html);
  assert.equal(await request('../other/'),undefined);
  assert.equal(await request('./','POST'),undefined);
  const files=[...html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)].map(m=>m[1]);
  const css=read(files.find(f=>f.endsWith('.css'))).toString();
  for(const m of css.matchAll(/url\('\.\/([^']+)'\)/g)) files.push(m[1]);
  files.push(...JSON.parse(read('manifest.webmanifest')).icons.map(i=>i.src));
  for(const file of files) assert((await request(file)).length>100,file);
});

test('original stereo loop has headroom and no silent sections',()=>{
  const l=new Float32Array(frameCount), r=new Float32Array(frameCount);
  const write=composer(l,r);
  for(let bar=0;bar<32;bar++)write(bar);
  assert.equal(frameCount/sampleRate,64);
  for(const channel of [l,r]){
    assert(Math.abs(channel.at(-1)-channel[0])<.02);
    for(let sec=0;sec<64;sec++){
      const samples=channel.subarray(sec*sampleRate,(sec+1)*sampleRate);
      assert(samples.every(v=>Math.abs(v)<.98));
      assert(samples.reduce((total,v)=>total+v*v,0) > 0.0008*sampleRate);
    }
  }
});
