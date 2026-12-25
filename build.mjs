import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {badge,heart} from './art.mjs';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const dev=process.argv.includes('--serve');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,12);
const types={woff2:'font/woff2',css:'text/css',js:'application/javascript',html:'text/html',png:'image/png',webmanifest:'application/manifest+json',txt:'text/plain'};

async function buildSite() {
  const output=new Map();
  const info=[];
  const bundle=await build({entryPoints:['app.js'],write:false,bundle:true,minify:true,format:'esm',target:'safari16',legalComments:'none',charset:'utf8'});
  const js=bundle.outputFiles[0].contents;
  const script='flight-'+digest(js)+'.js';
  output.set(script,js);
  for (const [key,weight,alias] of [['chakra-petch',700,'flight'],['silkscreen',400,'pixels']]){
    const font='node_modules/@fontsource/'+key+'/files/'+key+'-latin-'+weight+'-normal.woff2';
    output.set(alias+'.woff2',await readFile(font));
  }
  for(const dir of ['three','lucide','@fontsource/chakra-petch','@fontsource/silkscreen']){
    info.push(dir+'\n'+await readFile('node_modules/'+dir+'/LICENSE','utf8'));
  }
  output.set('licenses.txt',info.join('\n\n'));
  const css=await readFile('styles.css');
  const sheet='style-'+digest(css)+'.css';
  output.set(sheet,css);
  output.set('badge.png',badge(44,true));
  output.set('heart.png',heart);
  output.set('apple-touch-icon.png',badge(180));
  output.set('icon-192.png',badge(192));
  output.set('icon-512.png',badge(512));
  output.set('manifest.webmanifest',await readFile('manifest.webmanifest'));
  const html=(await readFile('index.html','utf8')).replace('./app.js','./'+script).replace('./styles.css','./'+sheet);
  output.set('index.html',html);
  const sw=await readFile('sw.js','utf8');
  const version=digest(sw+[...output.values()].map(digest).join(''));
  const files=JSON.stringify([...output.keys()].filter(file=>file!=='licenses.txt'));
  output.set('sw.js',sw.replace('__RELEASE__',version).replace('/*PRECACHE*/[]',files));
  return {output,version};
}

const {output,version}=await buildSite();
await mkdir('dist',{recursive:true});
for(const [key,data] of output) await writeFile('dist/'+key,data);
console.log('Flight '+version+' / '+output.size+' files / '+Math.round([...output.values()].reduce((s,buf)=>s+Buffer.byteLength(buf),0)/1024)+' KiB');
if(dev) {
  let site=output;
  const port=Number(process.env.PORT)||4188;
  const server=createServer(async(req,res)=>{
    const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
    if(file==='index.html') {
      try {site=(await buildSite()).output;}
      catch(e){res.writeHead(500);res.end(e.message);return;}
    }
    if(!site.has(file)){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'content-type':types[file.split('.').pop()],'cache-control':'no-store'});
    res.end(site.get(file));
  });
  server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
}
