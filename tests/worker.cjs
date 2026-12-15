const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const base = 'https://example.test/modu-kids/';
const handlers = new Map(), stores = new Map();
let network = 'online', networkText = null, failPut = false;
class MemoryCache {
  constructor(){this.entries = new Map();}
  async addAll(requests){for (const r of requests) {
    const p = new URL(r.url).pathname.replace('/modu-kids/', '');
    this.entries.set(r.url, new Response(fs.readFileSync(path.join(root, p))));
  }}
  async match(key){return this.entries.get(typeof key === 'string' ? key : key.url)?.clone();}
  async put(key,response){if(failPut)throw new Error('Quota');this.entries.set(key,response.clone());}
}
const caches = {
  async open(name){if(!stores.has(name))stores.set(name,new MemoryCache());return stores.get(name);},
  async keys(){return [...stores.keys()];},
  async delete(name){return stores.delete(name);},
  async match(key){for (const c of stores.values()){const r=await c.match(key); if(r) return r;}}
};
let claimed = false, skipped = false, playingClients = [];
const context = {
  URL, Request, Response, Promise, Set, caches,
  self: {registration:{active:null},location:{href:base+'sw.js'},addEventListener:(n,fn)=>handlers.set(n,fn),
    skipWaiting:async()=>{skipped=true;},clients:{claim:async()=>{claimed=true;},matchAll:async()=>playingClients}},
  fetch:async request=>{
    if(network==='offline')throw new Error('Disconnected');
    if(network==='404')return new Response('Missing',{status:404});
    if(network==='503')return new Response('Unavailable',{status:503});
    return new Response(networkText || 'Online '+request.url);
  }
};
vm.runInNewContext(fs.readFileSync(path.join(root, 'sw.js'),'utf8'),context);
async function lifecycle(name){let work;handlers.get(name)({waitUntil:p=>{work=p;}});await work;}
async function request(path){let result;handlers.get('fetch')({request:new Request(new URL(path,base)),respondWith:p=>{result=p;}});return result;}
(async()=>{
  await caches.open('another-app:cache');
  await caches.open('modu-kids:/other-project/:v1');
  await caches.open('modu-kids:/modu-kids/:v0');
  await caches.open('modu-kids:/modu-kids/:v1');
  await lifecycle('install');await lifecycle('activate');
  assert(skipped && claimed);
  assert(stores.has('another-app:cache') && stores.has('modu-kids:/other-project/:v1'));
  assert(!stores.has('modu-kids:/modu-kids/:v0'));
  assert(!stores.has('modu-kids:/modu-kids/:v1'));
  assert(stores.has('modu-kids:/modu-kids/:2026.12.10.31'));
  let work,ready;
  handlers.get('message')({data:{type:'OFFLINE_STATUS'},ports:[{postMessage:v=>ready=v.ready}],waitUntil:p=>work=p});await work;assert.equal(ready,true);
  context.self.registration.active = {}; skipped = false;
  await lifecycle('install'); assert.equal(skipped,false,'updates wait for user choice');
  async function send(type){let pending,result;handlers.get('message')({data:{type},ports:[{postMessage:v=>result=v}],waitUntil:p=>pending=p});await pending;return result;}
  playingClients = [{url:base+'xmas-tree/xmas-tree.html?mode=play'}];
  assert.equal((await send('CHECK_PLAYING')).playing,true);
  assert.equal((await send('APPLY_UPDATE')).accepted,false); assert.equal(skipped,false);
  playingClients = [{url:base+'denis/summer.html?from=denis#game'}];
  assert.equal((await send('APPLY_UPDATE')).accepted,false);
  playingClients = [{url:base+'pihen/sea.html'}];
  assert.equal((await send('CHECK_PLAYING')).playing,true,'피헨 game counts as playing');
  playingClients = [{url:base+'denis/index.html'}];
  assert.equal((await send('CHECK_PLAYING')).playing,false);
  playingClients = [{url:'https://other.example/xmas-tree/xmas-tree.html'}, {url:base+'index.html'}];
  assert.equal((await send('APPLY_UPDATE')).accepted,true);assert.equal(skipped,true);
  network='offline';
  assert.match(await (await request('./')).text(),/今日|오늘은/);
  assert.match(await (await request('xmas-tree/xmas-tree.html')).text(),/반짝반짝 트리/);
  assert.match(await (await request('yogijogi/yogijogi.html')).text(),/요기조기/);
  assert.match(await (await request('language-playground/language-playground.html?from=home')).text(),/글자 놀이터/);
  assert.match(await (await request('denis/index.html')).text(),/href="\.\/summer\.html"/);
  assert.match(await (await request('denis/summer.html')).text(),/<title[^>]*>여름/);
  assert.match(await (await request('denis/summer.css')).text(),/#sea/);
  assert.match(await (await request('denis/summer.js')).text(),/sharkTimes/);
  assert.match(await (await request('pihen/index.html')).text(),/href="\.\/sea\.html"/);
  assert.match(await (await request('pihen/sea.html')).text(),/바닷속 모험/);
  assert.match(await (await request('pihen/sea.css')).text(),/sea-wrap/);
  assert.match(await (await request('pihen/sea.js')).text(),/LEVEL START/);
  // Fonts are saved in the app, so text keeps its look offline.
  const fontCss = fs.readFileSync(path.join(root, 'assets/fonts.css'), 'utf8');
  const fontNames = [...fontCss.matchAll(/url\(\.\/fonts\/([^)]+)\)/g)].map(m => m[1]);
  assert(fontNames.length > 100, 'every font piece is listed');
  for (const name of fontNames) assert(fs.existsSync(path.join(root, 'assets/fonts', name)), 'font file exists: ' + name);
  assert.equal((await request('assets/fonts.css')).status, 200);
  for (const name of [fontNames[0], fontNames.at(-1), 'jua-50.woff2']) assert.equal((await request('assets/fonts/' + name)).status, 200, name);
  assert.equal(await request('assets/fonts/missing.txt'), undefined);
  for (const page of ['index.html','xmas-tree/xmas-tree.html','yogijogi/yogijogi.html','language-playground/language-playground.html','assets/home.css'])
    assert.doesNotMatch(fs.readFileSync(path.join(root, page), 'utf8'), /fonts\.googleapis|fonts\.gstatic/, page + ' loads fonts from the app');
  // 쑥쑥 마을 is unreleased: the published app neither saves nor serves it offline.
  assert.equal(await request('ssukssuk/index.html'),undefined);
  assert.equal(await request('unknown.html'),undefined);
  assert.equal(await request('https://another.example/script.js'),undefined);
  network='online';networkText='Published revision 2';
  assert.equal(await (await request('index.html')).text(),networkText);
  network='offline';assert.equal(await (await request('index.html')).text(),networkText);
  network='503';assert.equal(await (await request('index.html')).text(),networkText);
  network='404';assert.equal((await request('index.html')).status,404);
  network='online';networkText='Published revision 3';failPut=true;
  assert.equal(await (await request('index.html')).text(),networkText);
  console.log('PASS: waiting update, explicit activation, open-game blocking, complete precache, project-scoped cleanup, all games offline, root URL/query handling, published updates, server errors, missing pages, quota fallback.');
})().catch(e=>{console.error(e);process.exitCode=1;});
