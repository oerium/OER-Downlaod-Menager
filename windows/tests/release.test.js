'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const child = require('node:child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'oer-regression-'));
let output, calls, mode;
const original = child.spawn;
child.spawn = (command,args) => {
  const p = new EventEmitter();
  p.stdout = new PassThrough();
  p.stderr = new PassThrough();
  calls.push(args);
  setImmediate(() => {
    if (command === 'ffmpeg') {
      if (args.includes('-progress')) {
        fs.writeFileSync(args.at(-1),Buffer.alloc(2048));
      } else p.stderr.write('Stream #0:0: Video: vp9');
    } else if (mode === '403' && calls.length === 1) {
      p.stderr.end('HTTP Error 403: Forbidden'); p.stdout.end();
      return setImmediate(()=>p.emit('close',1));
    } else if (output) {
      p.stdout.write('OER_FINAL_');
      p.stdout.write('PATH:'+output);
    }
    p.stdout.end(); p.stderr.end();
    setImmediate(()=>p.emit('close',0));
  });
  return p;
};
const {DownloadEngine,normalizeTimestamp} = require('../engine/downloadEngine');
child.spawn = original;
const engine = new DownloadEngine({settingsGetter:()=>({autoUpdateYtDlp:false}),toolManager:{findBinary:n=>n,getEnv:()=>({})}});
engine.getTargetDir=()=>dir;
engine._pumpQueue=()=>{};
engine.getSavedCookies=()=>[];
async function run(file,opts={},scenario='') {
  calls=[];output=file;mode=scenario;
  const item={id:'test',url:'https://example.org/demo',log:'',options:opts};
  await engine._startVideoDownload(item);
  return item;
}
(async()=>{
  const unrelated = path.join(dir,'other.txt');
  const result = path.join(dir,'İçerik.webm');
  assert.equal((await run(null)).state,'failed');
  fs.writeFileSync(unrelated,'other');
  assert.equal((await run(null)).state,'failed');
  fs.writeFileSync(result,'');
  assert.equal((await run(result)).state,'failed');
  fs.writeFileSync(result,'data');
  assert.equal((await run(result)).filePath,result);
  assert.equal((await run(result,{},'403')).state,'completed');
  assert.equal(calls.length,2);
  assert(calls[1].includes('-4'));
  for(const bad of ['1::30','abc:20','1:90','-1','x']) {
    assert.equal(normalizeTimestamp(bad),'');
    assert.equal((await run(result,{trimStart:bad})).state,'failed');
    assert.equal(calls.length,0);
  }
  const video=path.join(dir,'original.mp4');
  fs.writeFileSync(video,'original');
  const rename=fs.renameSync;
  fs.renameSync=()=>{throw Error('test rename failure')};
  try { assert.equal((await run(video)).state,'failed'); }
  finally { fs.renameSync=rename; }
  assert.equal(fs.readFileSync(video,'utf8'),'original');
  assert.equal((await run(video)).state,'completed');
  assert.equal(fs.statSync(video).size,2048);
  console.log('Output identity, trim, retry, conversion and original preservation passed');
})().finally(()=>fs.rmSync(dir,{recursive:true,force:true})).catch(e=>{console.error(e);process.exitCode=1});
