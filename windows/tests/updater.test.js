'use strict';
// Exercise the real update controller with synthetic releases and no external processes.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),vm=require('node:vm');
const {Readable}=require('node:stream');
const source=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8');
const code=source.slice(source.indexOf('function computeFileSha256'),source.indexOf('// ---------- Window & Tray'));
async function test(portable,scenario) {
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'oer-update-'));
  try {
    const asset=portable?'OER-Download-Manager-1.3.14-Portable.exe':'OER-Download-Manager-Setup-1.3.14.exe';
    const bytes=Buffer.from('test release'),sha=crypto.createHash('sha256').update(bytes).digest('hex');
    let launches=0,requested=0;
    const context={fs,crypto,path,console,encodeURIComponent,decodeURIComponent,appDataDir:tmp,updatesDir:tmp,
      process:{env:portable?{PORTABLE_EXECUTABLE_FILE:'portable.exe'}:{},execPath:'app.exe',pid:1},
      app:{getVersion:()=> '1.3.13'},settings:{},bootstrapState:{active:false},toolManager:{_installing:new Map()},
      updateState:{status:'idle'},engine:{downloads:[{state:'downloading'}],activeControllers:new Map()},
      resolveUpdateRepo:()=> 'test/app',broadcastState:()=>{},BrowserWindow:{getFocusedWindow:()=>null,getAllWindows:()=>[]},
      clipboardTimer:null,updateCheckTimer:null,bridgeServer:null,tray:null,setTimeout:()=>{},
      updateWorker:{prepare:async (_root, job)=>{
        launches++;
        assert.equal(job.sha,sha);
        assert.equal(job.relaunch,true);
        assert.equal(job.file,path.join(tmp,asset));
      }},
      httpRequest:async url=>{
        if(url.endsWith('/latest'))return {res:Readable.from([]),finalUrl:'https://github.com/test/app/releases/tag/v1.3.14'};
        if (url.endsWith('SHA256SUMS.txt')) {
          const line = sha + '  ' + asset;
          const text = scenario === 'missing' ? '' : scenario === 'duplicate' ? [line,line].join('\n') : line;
          const res = Readable.from([text]);
          res.statusCode = scenario === 'httpError' ? 503 : 200;
          return {res};
        }
        assert(url.endsWith('/'+asset));requested++;
        const res=Readable.from([scenario==='bad'?Buffer.from('wrong'):bytes]);
        res.statusCode=200;res.headers={};return {res};
      }};
    vm.runInNewContext(code,context);
    const state=await context.checkForUpdates(false);
    assert.equal(launches,0);
    assert.equal(requested,['missing','duplicate','httpError'].includes(scenario)?0:1);
    if(['bad','missing','duplicate','httpError'].includes(scenario)){assert.equal(state.status,'error');return;}
    assert.equal(state.status,'ready',state.error);
    context.engine.downloads=[];
    context.engine.conversions=1;await context.installReadyUpdateAndQuit();
    context.engine.conversions=0;context.settings.autoUpdateApp=false;
    await context.installReadyUpdateAndQuit();assert.equal(launches,0);
    context.settings.autoUpdateApp=true;
    if(scenario==='changed')fs.writeFileSync(state.installerPath,'tampered');
    await context.installReadyUpdateAndQuit();
    assert.equal(launches,scenario==='changed'?0:1);
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
(async()=>{for(const portable of [true,false])for(const scenario of ['ok','missing','bad','changed','duplicate','httpError'])await test(portable,scenario);
console.log('Setup and portable: twelve idle/verification scenarios passed');})().catch(e=>{console.error(e);process.exitCode=1});
