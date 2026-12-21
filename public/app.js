const $=id=>document.getElementById(id);
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 all:'M4 5h16v3H4zM4 11h16v3H4zM4 17h16v3H4z',
 music:'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3c1 0 2 .5 3 1M20 16a3 3 0 1 1-3-3c1 0 2 .5 3 1',
 video:'M3 6h13v12H3zM16 10l5-3v10l-5-3z',
 folder:'M3 6h7l2 3h9v10H3z',
 artist:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-5 3-7 8-7s8 2 8 7',
 genre:'M4 12h3l3-7 4 14 3-7h3',
 playlist:'M3 6h13M3 11h13M3 16h8M18 13v8M14 17h8',
 plus:'M12 4v16M4 12h16'
};
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const nav=[['all','Tudo'],['music','Músicas'],['video','Vídeos'],['folder','Pastas'],['artist','Artistas'],['genre','Gêneros'],['playlist','Playlists']];
let items=[],lists=[],view='all',selected=null,kind='all',query='',current=null,queue=[],position=0,videoVisible=false,dialogMode=null,toastTimer;
const audio=$('audio'),video=$('video');
async function api(url,options={}){const r=await fetch(url,{...options,headers:{'Content-Type':'application/json',...options.headers}});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Falha na comunicação com o servidor.');return r.json();}
function toast(msg){$('toast').textContent=msg;$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',3000);}
function color(s){let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))|0;const colors=[['#3e6364','#1b353c'],['#735940','#30343a'],['#465a73','#202c3b'],['#655269','#292b38'],['#576348','#29362e']];return colors[Math.abs(h)%colors.length];}
function artStyle(s){const [a,b]=color(s);return '--c1:'+a+';--c2:'+b;}
function cover(item){return '<span class="cover" style="'+artStyle(item.title)+'">'+(item.art?'<img alt="" src="'+escapeHTML(item.art)+'" style="width:100%;height:100%;object-fit:cover">':item.type==='video'?'▷':'ᛟ')+'</span>';}
function navigate(v,s=null){view=v;selected=s;kind='all';query='';$('search').value='';render();window.scrollTo({top:0,behavior:'smooth'});}
function renderNav(){$('side-nav').innerHTML=nav.map(([key,label])=>'<button class="nav-item '+(view===key?'active':'')+'" data-nav="'+key+'">'+icon(key)+'<span>'+label+'</span></button>').join('');}
function matching(){
 let a=items.filter(x=>view==='music'?x.type==='music':view==='video'?x.type==='video':true);
 if(selected!==null){
  if(view==='folder')a=a.filter(x=>x.type+' / '+x.folder===selected);
  if(view==='artist')a=a.filter(x=>x.artist===selected);
  if(view==='genre')a=a.filter(x=>(x.genres.length?x.genres:['Sem gênero']).includes(selected));
  if(view==='playlist'){const p=lists.find(l=>l.id===selected);a=(p?.items||[]).map(id=>items.find(x=>x.id===id)).filter(Boolean);}
 }
 if(kind!=='all')a=a.filter(x=>x.type===kind);
 if(query){const q=query.toLocaleLowerCase();a=a.filter(x=>[x.title,x.artist,x.album,x.folder,...x.genres].join(' ').toLocaleLowerCase().includes(q));}
 return a.sort((a,b)=>view==='playlist'&&selected?0:a.title.localeCompare(b.title,'pt-BR'));
}
function groups(){
 if(view==='playlist')return lists.filter(l=>!query||l.name.toLowerCase().includes(query.toLowerCase())).map(l=>({key:l.id,label:l.name,count:l.items.length}));
 const map=new Map();
 for(const x of items){
  if(view!=='folder'&&x.type!=='music')continue;
  const keys=view==='folder'?[x.type+' / '+x.folder]:view==='artist'?[x.artist]:x.genres.length?x.genres:['Sem gênero'];
  for(const key of keys)map.set(key,(map.get(key)||0)+1);
 }
 return [...map].filter(([k])=>!query||k.toLowerCase().includes(query.toLowerCase())).sort(([a],[b])=>a.localeCompare(b,'pt-BR')).map(([key,count])=>({key,label:key,count}));
}
function render(){
 renderNav();
 const groupView=['folder','artist','genre','playlist'].includes(view)&&selected===null&&!query;
 const titles={all:'Todas as mídias',music:'Músicas',video:'Vídeos',folder:'Pastas',artist:'Artistas',genre:'Gêneros',playlist:'Playlists'};
 const selectedLabel=view==='playlist'?lists.find(l=>l.id===selected)?.name:selected;
 $('view-title').textContent=query?'Resultados da busca':selected!==null?(selectedLabel||titles[view]):titles[view];
 $('filters').innerHTML=(selected!==null?'<button class="filter-btn" data-back="1">← Voltar</button>':'')+
 (view==='all'?['all','music','video'].map((v,i)=>'<button class="filter-btn '+(kind===v?'active':'')+'" data-kind="'+v+'">'+['Tudo','Músicas','Vídeos'][i]+'</button>').join(''):'')+
 (view==='playlist'&&selected!==null?'<button class="filter-btn" data-edit-list="1">Editar playlist</button><button class="filter-btn" data-delete-list="1">Excluir playlist</button>':'');
 if(groupView){
  const gs=groups();
  $('content').innerHTML=gs.length?'<div class="groups">'+gs.map(g=>'<button class="group-card" data-group="'+escapeHTML(g.key)+'"><div class="group-art" style="'+artStyle(g.label)+'">'+({folder:'▱',artist:'ᛟ',genre:'ᛉ',playlist:'≋'}[view])+'</div><strong>'+escapeHTML(g.label)+'</strong><small>'+g.count+' itens</small></button>').join('')+'</div>':'<div class="empty">Nenhum item encontrado.'+(view==='playlist'?' Crie uma playlist para começar.':'')+'</div>';
  return;
 }
 const a=matching();
 $('content').innerHTML=a.length?'<div class="track-list">'+a.map(x=>'<div class="track '+(current?.id===x.id?'current':'')+'">'+cover(x)+'<button class="track-main" data-play="'+x.id+'"><strong>'+escapeHTML(x.title)+'</strong><small>'+escapeHTML(x.artist)+(x.type==='video'?' · Vídeo':'')+'</small></button><span class="track-album">'+escapeHTML(x.album||x.folder)+'</span><span class="track-time">'+time(x.duration)+'</span><button class="row-icon" data-add="'+x.id+'" title="Adicionar à playlist" aria-label="Adicionar à playlist">'+icon('plus')+'</button></div>').join('')+'</div>':'<div class="empty">Nenhuma mídia encontrada. Confira as pastas do servidor ou atualize o acervo.</div>';
}
function time(n){if(!Number.isFinite(n)||n<=0)return '0:00';return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');}
function active(){return audio;}
function mediaUrl(x){return '/api/media/'+x.id;}
function updatePlayer(){
 $('player').classList.toggle('hidden',!current);if(!current)return;
 $('now-title').textContent=current.title;$('now-artist').textContent=current.artist;
 $('now-cover').style.cssText=artStyle(current.title)+(current.art?';background-image:url('+current.art+')':'');
 $('now-cover').textContent=current.art?'':current.type==='video'?'▷':'ᛟ';
 $('video-open').classList.toggle('hidden',current.type!=='video');
 const el=active();$('toggle').textContent=el.paused?'▶':'Ⅱ';$('toggle').setAttribute('aria-label',el.paused?'Reproduzir':'Pausar');
 const t=position+el.currentTime;
 const dur=current.duration||(current.type==='video'?video.duration:el.duration)||0;
 $('elapsed').textContent=time(t);$('duration').textContent=time(dur);
 $('seek').value=dur?Math.min(100,t/dur*100):0;
 if('mediaSession' in navigator)navigator.mediaSession.playbackState=el.paused?'paused':'playing';
}
async function playItem(id,source=null){
 const item=items.find(x=>x.id===id);if(!item)return;
 audio.pause();video.pause();audio.removeAttribute('src');video.removeAttribute('src');audio.load();video.load();
 if(source)queue=source.map(x=>x.id);
 if(!queue.includes(id))queue=[id];
 current=item;position=0;background=false;
 videoVisible=item.type==='video';
 $('video').classList.toggle('hidden',!videoVisible);
 const el=active();
 if(item.type==='video'){video.src=mediaUrl(item);video.muted=true;el.src='/api/audio/'+item.id+'?start=0';}
 else el.src=mediaUrl(item);
 if('mediaSession' in navigator && 'MediaMetadata' in window)navigator.mediaSession.metadata=new MediaMetadata({title:item.title,artist:item.artist,album:item.album||'Norsk Player',artwork:[{src:item.art||'/icon.svg'}]});
 render();updatePlayer();
 try{const playing=el.play();if(videoVisible)video.play().catch(()=>{});await playing;}catch{toast('Não foi possível reproduzir este formato no navegador.');}updatePlayer();
}
function step(d){if(!current||!queue.length)return;let i=queue.indexOf(current.id);i=(i+d+queue.length)%queue.length;playItem(queue[i]);}
function toggle(){if(!current)return;const el=active();if(el.paused)el.play().catch(()=>toast('Falha ao reproduzir.'));else el.pause();updatePlayer();}
function seekTo(t){
 if(!current)return;
 if(current.type==='video'){const was=!audio.paused;position=Math.max(0,t);audio.src='/api/audio/'+current.id+'?start='+position;try{video.currentTime=position;}catch{}if(was)audio.play().catch(()=>{});}
 else if(Number.isFinite(active().duration))active().currentTime=Math.max(0,Math.min(t,active().duration));
 updatePlayer();
}
function showVideo(show){
 if(current?.type!=='video')return;
 videoVisible=show;video.classList.toggle('hidden',!show);
 if(show){try{video.currentTime=position+audio.currentTime;}catch{}if(!audio.paused)video.play().catch(()=>{});}
 else video.pause();
}
function syncVideo(){
 if(current?.type!=='video'||!videoVisible)return;
 const t=position+audio.currentTime;
 if(Math.abs(video.currentTime-t)>0.6)try{video.currentTime=t;}catch{}
 if(audio.paused){if(!video.paused)video.pause();}
 else if(video.paused)video.play().catch(()=>{});
}
for(const el of [audio,video]){
 for(const event of ['timeupdate','play','pause','loadedmetadata','durationchange'])el.addEventListener(event,updatePlayer);
 el.addEventListener('ended',()=>{if(el===active())step(1);});
 el.addEventListener('error',()=>{if(el===active()&&current)toast('Formato indisponível neste navegador.');});
}
if('mediaSession' in navigator){
 const handlers={play:()=>active().play().catch(()=>{}),pause:()=>active().pause(),previoustrack:()=>step(-1),nexttrack:()=>step(1),seekto:e=>seekTo(e.seekTime),seekbackward:e=>seekTo(position+audio.currentTime-(e.seekOffset||10)),seekforward:e=>seekTo(position+audio.currentTime+(e.seekOffset||10))};
 for(const [k,v] of Object.entries(handlers))try{navigator.mediaSession.setActionHandler(k,v);}catch{}
}
audio.addEventListener('timeupdate',syncVideo);
audio.addEventListener('pause',()=>{if(current?.type==='video')video.pause();});
document.addEventListener('visibilitychange',()=>{if(current?.type==='video'){if(document.hidden){video.pause();video.classList.add('hidden');}else if(videoVisible)showVideo(true);}});
$('video-open').onclick=()=>showVideo(!videoVisible);
$('toggle').onclick=toggle;$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('seek').oninput=()=>{if(current?.duration)seekTo(current.duration*Number($('seek').value)/100);};
$('shuffle').onclick=()=>{const a=matching();if(!a.length){toast('Nenhuma mídia para reproduzir.');return;}for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}playItem(a[0].id,a);};
$('search').oninput=e=>{query=e.target.value.trim();if(query&&selected!==null){selected=null;view='all';}if(query&&['folder','artist','genre','playlist'].includes(view)){view='all';selected=null;}render();};
$('refresh').onclick=async()=>{try{await api('/api/scan',{method:'POST'});await load();toast('Acervo atualizado.');}catch(e){toast(e.message);}};
async function load(){const [lib,pl]=await Promise.all([api('/api/library'),api('/api/playlists')]);items=lib.items;lists=pl;render();}
function openDialog(mode,id=null){
 dialogMode={mode,id};const d=$('dialog');$('playlist-name').classList.toggle('hidden',mode==='add');
 $('playlist-name').value=mode==='edit'?(lists.find(x=>x.id===id)?.name||''):'';
 $('dialog-title').textContent=mode==='add'?'Adicionar à playlist':mode==='edit'?'Editar playlist':'Nova playlist';
 const box=$('dialog-items');
 if(mode==='add')box.innerHTML=lists.length?lists.map(l=>'<label class="choice"><input type="checkbox" value="'+escapeHTML(l.id)+'" '+(l.items.includes(id)?'checked':'')+'>'+escapeHTML(l.name)+'</label>').join(''):'<p class="empty">Crie uma playlist primeiro.</p>';
 else if(mode==='edit'){const l=lists.find(x=>x.id===id);box.innerHTML=items.map(x=>'<label class="choice"><input type="checkbox" value="'+x.id+'" '+(l.items.includes(x.id)?'checked':'')+'>'+escapeHTML(x.title)+'</label>').join('');}
 else box.innerHTML='';
 d.showModal();
}
$('new-playlist').onclick=()=>openDialog('new');
$('cancel').onclick=()=>$('dialog').close();
$('dialog-form').onsubmit=async e=>{
 e.preventDefault();if(!dialogMode)return;
 const {mode,id}=dialogMode;const checked=[...$('dialog-items').querySelectorAll('input:checked')].map(x=>x.value);
 try{
  if(mode==='new'){const name=$('playlist-name').value.trim();if(!name){toast('Informe um nome.');return;}await api('/api/playlists',{method:'POST',body:JSON.stringify({name})});}
  else if(mode==='edit')await api('/api/playlists/'+id,{method:'PUT',body:JSON.stringify({name:$('playlist-name').value,items:checked})});
  else for(const list of lists){const has=list.items.includes(id),want=checked.includes(list.id);if(has!==want)await api('/api/playlists/'+list.id,{method:'PUT',body:JSON.stringify({items:want?[...list.items,id]:list.items.filter(x=>x!==id)})});}
  $('dialog').close();await load();toast('Playlist salva.');
 }catch(err){toast(err.message);}
};
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.nav)navigate(d.nav);
 else if(d.group!==undefined){selected=d.group;kind='all';render();}
 else if(d.back)navigate(view);
 else if(d.kind){kind=d.kind;render();}
 else if(d.play)playItem(d.play,matching());
 else if(d.add)openDialog('add',d.add);
 else if(d.editList)openDialog('edit',selected);
 else if(d.deleteList&&confirm('Excluir esta playlist?')){try{await api('/api/playlists/'+selected,{method:'DELETE'});await load();navigate('playlist');}catch(err){toast(err.message);}}
});
load().catch(e=>{renderNav();$('content').innerHTML='<div class="empty">Servidor indisponível. Tente atualizar.</div>';toast(e.message);});
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('/sw.js').catch(()=>{});
