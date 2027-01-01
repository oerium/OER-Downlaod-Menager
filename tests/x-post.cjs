// Run with jsdom 26 on NODE_PATH. No live requests or browser profile needed.
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict'),fs=require('node:fs');
const dom=new JSDOM('<main><article><video></video><a href="/demo/status/123">19:45</a><div role="group"></div></article></main>',{url:'https://x.com/demo/status/123',runScripts:'outside-only'});
const w=dom.window,d=w.document, sent=[];
w.chrome={i18n:{getUILanguage:()=> 'tr'},runtime:{id:'test',sendMessage(m,cb){sent.push(m);cb?.({ok:true})}}};
const button=()=>d.querySelector('.oer-x-post-btn');
async function settle(){await new Promise(r=>setTimeout(r,270))}
(async()=>{
 for(const f of ['oer-helpers','content']) w.eval(fs.readFileSync('Extension/'+f+'.js','utf8'));
 assert.ok(button(),'status link without nested time');
 button().click();
 d.querySelector('.oer-opt-btn').click();
 assert.equal(sent.find(m=>m.type==='download').url,'https://x.com/demo/status/123');
 const a=d.querySelector('article');
 a.innerHTML='<video></video><a href="/other/status/789"><time></time></a>';
 await settle();
 assert.ok(button(),'no toolbar');
 a.querySelector('a').href='/other/status/999';
 await settle();
 assert.equal(d.querySelectorAll('.oer-x-post-btn').length,1);
 button().click();d.querySelector('.oer-opt-btn').click();
 assert.equal(sent.filter(m=>m.type==='download').at(-1).url,'https://x.com/other/status/999');
 a.innerHTML='<a href="/other/status/999">text</a>';
 await settle();assert.equal(button(),null);
 a.innerHTML='<video></video><span data-testid="promotedIndicator"></span><a href="/demo/status/123">ad</a>';
 await settle();assert.equal(button(),null);
 a.innerHTML='<div data-testid="tweet"><video></video><a href="/demo/status/123">date</a><div role="group"><button>Like</button></div></div>';
 await settle();
 assert.equal(d.querySelectorAll('.oer-x-post-btn').length,1);
 assert.equal(button().nextElementSibling.getAttribute('role'),'group');
 button().after(button().cloneNode(true));
 await settle();
 assert.equal(d.querySelectorAll('.oer-x-post-btn').length,1);
 console.log('X tests passed');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
