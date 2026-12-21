import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import ffmpeg from 'ffmpeg-static';
const run=promisify(execFile);

test('biblioteca, streaming e playlists',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'norsk-test-'));
 const childData=path.join(dir,'MUSIC','SYML');
 await fs.mkdir(childData,{recursive:true});
 await fs.mkdir(path.join(dir,'VIDEOS','Casa'),{recursive:true});
 const wav=path.join(childData,'Teste.wav');
 await run(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=2','-y',wav]);
 await run(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=blue:s=160x120:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-shortest','-c:v','libx264','-c:a','aac','-y',path.join(dir,'VIDEOS','Casa','Video.mp4')]);
 await run(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=red:s=160x120:d=2','-c:v','libx264','-an','-y',path.join(dir,'VIDEOS','Casa','Silencioso.mp4')]);
 const server=spawn(process.execPath,['server.mjs'],{cwd:process.cwd(),env:{...process.env,SELFHOST_DIR:dir,PORT:'0'},stdio:['ignore','pipe','pipe']});
 let base;
 try{
  base=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Servidor não iniciou')),30000);
   server.stdout.on('data',b=>{const m=b.toString().match(/localhost:(\d+)/);if(m){clearTimeout(timer);resolve('http://127.0.0.1:'+m[1]);}});
   server.once('exit',code=>{clearTimeout(timer);reject(Error('Servidor terminou '+code));});
  });
  const lib=await (await fetch(base+'/api/library')).json();
  assert.equal(lib.items.length,3);
  const music=lib.items.find(x=>x.type==='music'),video=lib.items.find(x=>x.type==='video');
  assert.equal(music.artist,'SYML');assert.ok(music.genres.includes('Indie folk'));
  const part=await fetch(base+'/api/media/'+music.id,{headers:{Range:'bytes=0-99'}});
  assert.equal(part.status,206);assert.equal((await part.arrayBuffer()).byteLength,100);
  const audio=await fetch(base+'/api/audio/'+video.id+'?start=0');
  assert.equal(audio.status,200);assert.ok((await audio.arrayBuffer()).byteLength>100);
  const silent=lib.items.find(x=>x.title==='Silencioso');
  const silence=await fetch(base+'/api/audio/'+silent.id+'?start=0');
  assert.equal(silence.status,200);assert.ok((await silence.arrayBuffer()).byteLength>100);
  const created=await (await fetch(base+'/api/playlists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Teste',items:[music.id]})})).json();
  assert.equal(created.items[0],music.id);
  const updated=await fetch(base+'/api/playlists/'+created.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:[music.id,video.id]})});
  assert.equal(updated.status,200);
  assert.equal((await (await fetch(base+'/api/playlists')).json())[0].items.length,2);
  assert.equal((await fetch(base+'/api/playlists/'+created.id,{method:'DELETE'})).status,200);
  assert.equal((await (await fetch(base+'/api/playlists')).json()).length,0);
  assert.equal((await fetch(base+'/')).status,200);
 }finally{
  server.kill();await new Promise(resolve=>server.exitCode!==null?resolve():server.once('exit',resolve));
  await fs.rm(dir,{recursive:true,force:true});
 }
});
