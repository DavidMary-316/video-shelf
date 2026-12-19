/* Browser check of every look on phone and computer sizes: add, play, next, star, remove, undo, filter, Manage, switching looks.
   YouTube and Vimeo are stand-ins, so this does not prove real playback. Run: PLAYWRIGHT=/path/to/node_modules/playwright node tests/looks.cjs */
const {chromium}=require(process.env.PLAYWRIGHT||'playwright');const http=require('http'),fs=require('fs'),path=require('path');
const R=path.join(__dirname,'..'),OUT=fs.mkdtempSync(path.join(require('os').tmpdir(),'video-shelf-')),T={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const ch=['Quiet Kitchen','Field Notes','Synth Lab','Long Walks','Type & Press','Quiet Kitchen','Field Notes'],tt=['How to sharpen a kitchen knife properly on a whetstone','Night train across the mountains, full journey','Building a modular synth from scratch, part 4: filters','Letterpress basics','Slow bread'];
const mk=n=>Array.from({length:n},(_,i)=>({kind:i%9==8?'vimeo':'yt',ref:i%9==8?String(1000000+i):'vid'+String(i).padStart(8,'0'),start:0,title:tt[i%5]+' '+(i+1),channel:i==3?'One Off':i==4?'':ch[i%7],added:1,fav:i%6==0?true:undefined}));
(async()=>{const srv=http.createServer((q,r)=>{const p=path.join(R,q.url==='/'?'index.html':q.url);fs.readFile(p,(e,d)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(p)]||'text/plain'});r.end(d)})}).listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));
const base='http://127.0.0.1:'+srv.address().port+'/',b=await chromium.launch(),fails=[],info=[];
const run=async(vn,vp,look,dark,n)=>{const tag=`${vn}-${look||'classic'}${dark?'-dark':''}-${n}`,ok=(c,m)=>{if(!c)fails.push(tag+': '+m)};
const c=await b.newContext({viewport:vp,colorScheme:dark?'dark':'light',isMobile:vn=='phone',hasTouch:vn=='phone',reducedMotion:'reduce'});
await c.route(u=>!u.href.startsWith(base),r=>{const u=r.request().url();if(/ytimg/.test(u))return r.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="hsl(${(u.match(/(\d\d)\/mq/)||[0,0])[1]*47},40%,50%)"/></svg>`});if(/embed|player\./.test(u))return r.fulfill({contentType:'text/html',body:'<body style="background:#333">'});return r.abort()});
const p=await c.newPage();p.on('pageerror',e=>fails.push(tag+' '+e.message));
await p.addInitScript(([x,l])=>{if(!localStorage.getItem('video-shelf-v1')){localStorage.setItem('video-shelf-v1',x);localStorage.setItem('video-shelf-look-v1',l);localStorage.setItem('video-shelf-backup-v1','{"last":9999999999999}')}},[JSON.stringify(mk(n)),look]);
await p.goto(base);const side=()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
ok(await side()<=0,'sideways idle '+await side());
const cnt=()=>p.locator('#list .row').count();ok(await cnt()==n,'rows '+await cnt());
const first=n?await p.evaluate(()=>Math.round(document.querySelector('#list .row').getBoundingClientRect().top)):null;
await p.screenshot({path:`${OUT}/${tag}-idle.png`});
if(!n){info.push([tag,first]);await c.close();return}
await p.locator('#list .pick').nth(Math.min(n-1,9)).click();await p.waitForTimeout(80);
const vis=await p.evaluate(()=>{const r=document.querySelector('#screen').getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight+1});if(look)ok(vis,'player not visible after tap');
ok(await side()<=0,'sideways playing '+await side());await p.screenshot({path:`${OUT}/${tag}-play.png`});
if(look&&vn=='phone'){await p.evaluate(()=>scrollTo(0,1500));ok(await p.evaluate(()=>document.querySelector('#screen').getBoundingClientRect().bottom<0),'player sticks on phone');await p.waitForTimeout(60);ok(await p.locator('#toPlayer').isVisible(),'Player button missing')}
// switching look keeps the same iframe
await p.evaluate(()=>{window.__f=document.querySelector('#screen iframe');window.__l=0;window.__f.addEventListener('load',()=>window.__l++)});await p.waitForTimeout(50);await p.evaluate(()=>window.__l=0);
for(const l of ['side','library','shelves','',look]){await p.selectOption('#look',l);ok(await side()<=0,'sideways after switch '+l)}
ok(await p.evaluate(()=>window.__f===document.querySelector('#screen iframe')&&window.__l===0),'iframe reloaded on switch');
const t=()=>p.locator('#nowTitle').textContent(),t0=await t();await p.evaluate(()=>scrollTo(0,0));await p.locator('#next').click();ok(await t()!=t0,'next');await p.locator('#prev').click();ok(await t()==t0,'prev');
// star, remove, undo
await p.locator('#list .star').nth(1).click();await p.locator('#list .x').nth(0).click();ok(await cnt()==n-1,'remove');await p.locator('.toast button').click();ok(await cnt()==n,'undo');
await p.fill('#filter','synth');const f=await cnt();ok(f>0&&f<n,'filter');await p.fill('#filter','');
if(look=='library'){await p.locator('.chips button',{hasText:'Quiet Kitchen'}).click();ok(await cnt()<n,'chip');ok(await p.locator('.chips [aria-pressed=true]').count()==1,'chip state');await p.locator('.chips button').first().click()}
if(look=='shelves'){const s=await p.locator('.shelf').count();ok(s>1,'shelves');await p.getByRole('button',{name:/See all/}).first().click();ok(await cnt()<n&&await p.locator('.shelf').count()==0,'see all');await p.selectOption('#chan','')}
// manage select mode
await p.locator('.listhead button',{hasText:'Manage'}).click();await p.getByRole('button',{name:'Select videos'}).click();await p.locator('.pickbox').nth(1).click();await p.screenshot({path:`${OUT}/${tag}-select.png`});ok(/1 selected/.test(await p.locator('.selcount').textContent()),'select');await p.locator('.selbar button',{hasText:'Done'}).click();
if(look=='library'||look=='shelves'){await p.evaluate(()=>scrollTo(0,0));await p.getByRole('button',{name:/Back to library|Close player/}).click();ok(await p.locator('#screen iframe').count()==0,'close');ok(await p.locator('#empty button').isVisible(),'resume')}
if(look){await p.locator('.more summary').click();ok(await p.locator('#exportBtn').isVisible(),'menu');await p.locator('#themeBtn').click();ok(await p.evaluate(()=>!!document.documentElement.dataset.theme),'theme')}else ok(await p.locator('#exportBtn').isVisible(),'export classic');
// add
await p.evaluate(()=>scrollTo(0,0));await p.fill('#url','https://youtu.be/abcdefghijk');ok(await p.locator('#ttl').isVisible(),'title box');await p.locator('#addForm button').click();ok(await cnt()==n+1,'add');
await p.reload();ok(await p.locator('#look').inputValue()==look&&await cnt()==n+1,'remembered');
info.push([tag,first]);await c.close()};
const D={width:1280,height:800},P={width:390,height:844},jobs=[];
for(const l of ['','side','library','shelves'])jobs.push(['desk',D,l,0,24],['phone',P,l,0,24],['desk',D,l,1,24],['phone',{width:320,height:640},l,1,30],['desk',{width:861,height:700},l,0,23],['phone',P,l,0,0]);
while(jobs.length)await Promise.all(jobs.splice(0,6).map(j=>run(...j).catch(e=>fails.push(j[0]+j[2]+j[3]+j[4]+' '+e.message.slice(0,300)))));
console.log(info.map(i=>i.join(' first row ')).join('\n'));console.log('Screenshots in '+OUT);console.log('FAILS',fails);if(fails.length)process.exitCode=1;await b.close();srv.close()})().catch(e=>{console.error(e);process.exit(1)});
