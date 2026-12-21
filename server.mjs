import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { parseFile } from 'music-metadata';
import ffmpegPath from 'ffmpeg-static';

const here = path.dirname(fileURLToPath(import.meta.url));
const base = process.env.SELFHOST_DIR || path.join(os.homedir(), 'Desktop', 'SELFHOST');
const port = Number(process.env.PORT || 4173);
const roots = [{dir:path.join(base,'MUSIC'),type:'music'}, {dir:path.join(base,'VIDEOS'),type:'video'}];
const types = {'.mp3':'audio/mpeg','.m4a':'audio/mp4','.aac':'audio/aac','.flac':'audio/flac','.wav':'audio/wav','.ogg':'audio/ogg','.opus':'audio/ogg','.mp4':'video/mp4','.m4v':'video/mp4','.webm':'video/webm','.mov':'video/quicktime','.mkv':'video/x-matroska','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.css':'text/css','.js':'text/javascript','.html':'text/html','.json':'application/json','.webmanifest':'application/manifest+json'};
const musicExt = new Set(['.mp3','.m4a','.aac','.flac','.wav','.ogg','.opus']);
const videoExt = new Set(['.mp4','.m4v','.webm','.mov','.mkv']);
let overrides={};
try {overrides=JSON.parse(await fsp.readFile(path.join(here,'library-overrides.json'),'utf8'));} catch {}
let catalog = new Map(), revision = 0, scanning = null;
const videoInfo=new Map();
function inspectVideo(item) {
 if(videoInfo.has(item.id))return videoInfo.get(item.id);
 const result=new Promise(resolve=>{
  const proc=spawn(ffmpegPath,['-hide_banner','-i',item.file],{windowsHide:true});
  let info='';proc.stderr.on('data',b=>{info+=b.toString();});
  proc.on('error',()=>resolve({audio:false,duration:0}));
  proc.on('close',()=>{
   const m=/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(info);
   resolve({audio:/Stream[^\n]*Audio:/.test(info),duration:m?Number(m[1])*3600+Number(m[2])*60+Number(m[3]):0});
  });
 });
 videoInfo.set(item.id,result);return result;
}
const idFor = p => crypto.createHash('sha256').update(p).digest('hex').slice(0,32);
async function walk(dir) {
  let entries; try { entries = await fsp.readdir(dir,{withFileTypes:true}); } catch { return []; }
  const files=[];
  for (const e of entries) {
    const p=path.join(dir,e.name);
    if(e.isDirectory()) files.push(...await walk(p));
    else if(e.isFile()) files.push(p);
  }
  return files;
}
async function scan() {
  if(scanning) return scanning;
  scanning=(async()=>{
    const next=new Map();
    for(const root of roots) for(const file of await walk(root.dir)) {
      const ext=path.extname(file).toLowerCase();
      if(!(root.type==='music'?musicExt:videoExt).has(ext)) continue;
      const rel=path.relative(root.dir,file);
      const parts=rel.split(path.sep);
      const stat=await fsp.stat(file).catch(()=>null); if(!stat) continue;
      const id=idFor(root.type+':'+rel);
      const old=catalog.get(id);
      if(old && old.size===stat.size && old.mtime===stat.mtimeMs) {next.set(id,old);continue;}
      let common={}, format={};
      if(root.type==='music') try {({common,format}=await parseFile(file,{skipCovers:false,duration:true}));} catch {}
      const filename=path.basename(file,ext);
      const clean=filename.replace(/\(MP3[_ ]\d+K\)$/i,'').trim();
      const split=clean.match(/^(.+?)\s+-\s+(.+)$/);
      const folderArtist=parts.length>1 && !['INDIE','SEPARAR'].includes(parts[0].toUpperCase()) ? parts[0] : '';
      const artist=(root.type==='music' && folderArtist) || common.artist || (parts.length>1?parts[0]:(split?split[1]:'Artista desconhecido'));
      const fallbackGenres=overrides[artist.toLowerCase()] || [];
      const title=common.title || (split && split[0].toLowerCase().startsWith(artist.toLowerCase())?split[2]:clean);
      const cover=common.picture?.[0];
      next.set(id,{id,file,type:root.type,title,artist,album:common.album || '',genres:common.genre?.length?common.genre:fallbackGenres,
        folder:parts.length>1?parts.slice(0,-1).join('/'):'.',filename,ext,size:stat.size,mtime:stat.mtimeMs,
        duration:format.duration || 0,cover:cover?{data:cover.data,format:cover.format}:null});
    }
    catalog=next; revision++;
  })().finally(()=>{scanning=null;});
  return scanning;
}
function publicItem({file,cover,mtime,...item}) {return {...item,art:cover?'/api/art/'+item.id:null};}
function json(res, status, value) {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));}
function streamFile(req,res,file,contentType) {
  const stat=fs.statSync(file), size=stat.size;
  let start=0,end=size-1,status=200;
  const headers={'Content-Type':contentType,'Accept-Ranges':'bytes'};
  if(req.headers.range) {
    const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if(!match || (!match[1]&&!match[2]) || !size) {res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
    if(!match[1]) start=Math.max(0,size-Number(match[2]));
    else {start=Number(match[1]); if(match[2])end=Math.min(end,Number(match[2]));}
    if(start>end || start>=size) {res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
    status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
  }
  headers['Content-Length']=Math.max(0,end-start+1);
  res.writeHead(status,headers);
  if(req.method==='HEAD'||!size)return res.end();
  const s=fs.createReadStream(file,{start,end});s.on('error',()=>res.destroy());s.pipe(res);
}
const dataDir=path.join(here,'data');
const playlistsPath=path.join(dataDir,'playlists.json');
let playlists=[];
try {playlists=JSON.parse(await fsp.readFile(playlistsPath,'utf8'));}catch{}
let saveQueue=Promise.resolve();
function saveLists() {const snapshot=JSON.stringify(playlists,null,2);saveQueue=saveQueue.catch(()=>{}).then(async()=>{await fsp.mkdir(dataDir,{recursive:true});await fsp.writeFile(playlistsPath+'.tmp',snapshot);await fsp.rename(playlistsPath+'.tmp',playlistsPath);});return saveQueue;}
async function body(req) {
  let s='';for await(const c of req){s+=c;if(s.length>100000)throw Error('Pedido muito grande');}
  return JSON.parse(s||'{}');
}
const server=http.createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://localhost'), p=url.pathname;
  if(p==='/api/library' && req.method==='GET') {if(!revision)await scan();return json(res,200,{revision,items:[...catalog.values()].map(publicItem)});}
  if(p==='/api/scan' && req.method==='POST') {await scan();return json(res,200,{revision,count:catalog.size});}
  if(p==='/api/playlists') {
    if(req.method==='GET')return json(res,200,playlists);
    if(req.method==='POST') {
      const b=await body(req),name=String(b.name||'').trim().slice(0,80);
      if(!name)return json(res,400,{error:'Informe um nome.'});
      const entry={id:crypto.randomUUID(),name,items:[...new Set(Array.isArray(b.items)?b.items:[])].filter(id=>catalog.has(id))};
      playlists.push(entry);await saveLists();return json(res,201,entry);
    }
  }
  const pl=/^\/api\/playlists\/([^/]+)$/.exec(p);
  if(pl && ['PUT','DELETE'].includes(req.method)){
    const index=playlists.findIndex(x=>x.id===pl[1]);if(index<0)return json(res,404,{error:'Playlist não encontrada.'});
    if(req.method==='DELETE')playlists.splice(index,1);
    else {const b=await body(req);if(typeof b.name==='string'&&b.name.trim())playlists[index].name=b.name.trim().slice(0,80);
      if(Array.isArray(b.items))playlists[index].items=[...new Set(b.items)].filter(id=>catalog.has(id));}
    await saveLists();return json(res,200,{ok:true});
  }
  const media=/^\/api\/(media|art|audio)\/([a-f0-9]{32})$/.exec(p);
  if(media && ['GET','HEAD'].includes(req.method)){
    if(!revision)await scan();
    const item=catalog.get(media[2]);if(!item)return json(res,404,{error:'Arquivo não encontrado.'});
    if(media[1]==='art'){if(!item.cover){res.writeHead(404);return res.end();}res.writeHead(200,{'Content-Type':item.cover.format});return res.end(item.cover.data);}
    if(media[1]==='audio' && item.type==='video') {
      if(!ffmpegPath){return json(res,503,{error:'FFmpeg indisponível.'});}
      const offset=Math.max(0,Number(url.searchParams.get('start'))||0);
      const info=await inspectVideo(item);
      const input=info.audio?['-ss',String(offset),'-i',item.file,'-vn']:
        ['-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-t',String(Math.max(0.01,info.duration-offset))];
      res.writeHead(200,{'Content-Type':'audio/mpeg','Cache-Control':'no-store'});
      const proc=spawn(ffmpegPath,[...input,'-f','mp3','-b:a','192k','pipe:1'],{windowsHide:true});
      proc.stdout.pipe(res);proc.stderr.resume();proc.on('error',()=>res.destroy());res.on('close',()=>proc.kill());return;
    }
    return streamFile(req,res,item.file,types[item.ext]||'application/octet-stream');
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return json(res,405,{error:'Método inválido.'});
  const assets={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/fjord.svg':'fjord.svg','/icon.svg':'icon.svg','/icon-192.png':'icon-192.png','/icon-512.png':'icon-512.png','/manifest.webmanifest':'manifest.webmanifest','/sw.js':'sw.js'};
  if(!assets[p]){res.writeHead(404);return res.end();}
  const file=path.join(here,'public',assets[p]);
  return streamFile(req,res,file,types[path.extname(file)]||'application/octet-stream');
 }catch(e){console.error(e.message);if(!res.headersSent)json(res,500,{error:'Não foi possível concluir a operação.'});else res.destroy();}
});
console.log('Lendo o acervo de músicas e vídeos…');
await scan();
server.listen(port,'0.0.0.0',()=>{
 console.log('Norsk Player em http://localhost:'+server.address().port+'\nAcervo: '+base);
 for(const entries of Object.values(os.networkInterfaces()))for(const a of entries||[])
  if(!a.internal && a.family==='IPv4')console.log('Endereço local: http://'+a.address+':'+server.address().port);
});
