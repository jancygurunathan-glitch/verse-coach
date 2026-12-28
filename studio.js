'use strict';
const $=id=>document.getElementById(id);
const player=document.querySelector('audio');
const rate=24000;
let db, chapters, current, index=0, draft, url, timer, recorder, context, busy=false;
const presets=[22,11].map((expected,id)=>({name:'Revelation '+(9+id),expected,lines:[],takes:[]}));
function message(s=''){$('status').textContent=s}
function save(chapter){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('chapters','readwrite');
    const store=tx.objectStore('chapters');
    const request=store.get(chapter.name);
    const nextVersion=(chapter.version||0)+1;
    let conflict=false;
    request.onsuccess=()=>{
      const prior=request.result;
      if((prior?.version||0)!==(chapter.version||0)||
         (prior&&!chapters.some(c=>c.name===chapter.name&&c.lines.length))){
        conflict=true;
        tx.abort();
        return;
      }
      store.put({...chapter,version:nextVersion});
    };
    tx.oncomplete=()=>{chapter.version=nextVersion;resolve()};
    tx.onabort=()=>reject(conflict?Error('This chapter changed in another tab. Copy your edits before reopening the app.'):tx.error);
  });
}
function lock(on){
  busy=on;
  document.querySelectorAll('main button,select,#target,#privacy,#form button').forEach(el=>el.disabled=on);
  if(!on)render();
}
function render(){
  const {lines,takes,name,expected}=current;
  const count=lines.length||expected;
  const kept=takes.filter(Boolean).length;
  $('title').textContent=name;
  $('chapter').replaceChildren(...chapters.map(c=>new Option(c.name,c.name,false,current===c)));
  $('count').textContent=kept+' / '+count+' kept';
  $('progress').max=count;
  $('progress').value=kept;
  $('list').replaceChildren(...Array.from({length:count},(_,i)=>{
    const button=document.createElement('button');
    button.textContent=(takes[i]?'✓ ':'')+(current.numbers?.[i]??i+1);
    button.className=takes[i]?'done':'';
    button.disabled=!lines.length||!!draft;
    button.setAttribute('aria-current',String(index===i && !!lines.length));
    button.onclick=()=>{index=i;message();render()};
    return button;
  }));
  const partial=expected&&lines.length&&count<expected;
  $('export').textContent=partial?'↓  Export passage WAV':'↓  Export chapter WAV';
  $('export').disabled=kept!==count||!!draft;
  for(const id of ['chapter','add','edit'])$(id).disabled=!!draft;
  $('edit').hidden=!lines.length;
  $('label').textContent=lines.length?'VERSE '+(current.numbers?.[index]??index+1)+' · '+count+' IMPORTED':'CHAPTER SETUP';
  $('instruction').textContent='Paste a few verses or all '+expected+' from your copy of '+name+'. Check the preview before saving. Your text stays on this Mac.';
  $('empty').hidden=!!lines.length;
  $('controls').hidden=!lines.length;
  $('script').textContent=lines[index]||'';
  const take=draft||takes[index];
  $('review').hidden=!take;
  $('record').className='primary';
  $('record').textContent=take?'●   Retry verse':'●   Record verse';
  $('discard').hidden=$('keep').hidden=!draft;
  $('keep').textContent=kept+(takes[index]?0:1)===count?'Keep take':'Keep & next →';
  player.pause();
  if(url)URL.revokeObjectURL(url);
  player.removeAttribute('src');
  revision++;
  $('flags').replaceChildren();
  $('transcript').textContent=$('comparison').textContent='';
  document.querySelector('details').hidden=true;
  document.querySelector('details').open=false;
  clock(take?take.length/rate:0);
  if(take){
    url=URL.createObjectURL(new Blob([wav([take],rate)],{type:'audio/wav'}));
    player.src=url;
    coach();
    reviewWords(take);
  }
}
function coach(){
  const take=draft||current.takes[index];
  if(take && !busy){
    const [pace,tip]=assess(take,rate,current.lines[index],Number($('target').value));
    $('pace').textContent=pace;
    $('tip').textContent=tip;
  }
}
$('target').onchange=()=>{
  if(!$('target').value||!$('target').checkValidity())$('target').value=130;
  coach();
};
const storageKey='verse-coach.pronunciations.v1';
let known=new Map();
let storageReady=true;
try{
  known=new Map(JSON.parse(localStorage.getItem(storageKey)||'[]'));
}catch{storageReady=false}
function dictionary(){
  $('manage').textContent='My pronunciations · '+known.size;
  const list=$('entries');
  list.textContent=storageReady?(known.size?'':'No saved pronunciations yet.'):'Local preferences unavailable.';
  for(const [key,entry] of known){
    const row=document.createElement('div');
    row.className='entry';
    const label=document.createElement('span');
    label.textContent=entry.text+(entry.kind==='Unclear'?' · low confidence':' · heard “'+entry.heard+'”');
    const forget=document.createElement('button');
    forget.textContent='Forget';
    forget.setAttribute('aria-label','Forget '+entry.text+' heard as '+entry.heard);
    forget.onclick=()=>changeRule(key,null);
    row.append(label,forget);
    list.append(row);
  }
}
function changeRule(key,entry){
  if(!key||busy)return;
  const next=new Map(known);
  if(entry)next.set(key,entry);else next.delete(key);
  try{
    if(!storageReady)throw Error();
    localStorage.setItem(storageKey,JSON.stringify([...next]));
  }catch{
    if($('dictionary').open)$('dictionary').close();
    message('Could not update pronunciations. Check browser storage.');
    return;
  }
  known=next;
  dictionary();
  const take=draft||current.takes[index];
  if(take)reviewWords(take);
}
$('manage').onclick=()=>$('dictionary').showModal();
$('done').onclick=()=>$('dictionary').close();
dictionary();
const analyses=new WeakMap();
let revision=0;
async function reviewWords(take){
  const ticket=++revision;
  const script=current.lines[index];
  const summary=$('comparison');
  $('learned').textContent='';
  $('flags').replaceChildren();
  summary.textContent='Checking words on this Mac…';
  try{
    if(!analyses.has(take))analyses.set(take,transcribe(take,rate));
    const words=await analyses.get(take);
    if(ticket!==revision||busy)return;
    if(!words.length){
      summary.textContent='No English words recognized. Replay and check your microphone.';
      return;
    }
    const raw=align(script,words);
    const flags=personalReview(raw,known);
    const accepted=raw.length-flags.length;
    if(accepted)$('learned').textContent=accepted+' matched your saved pronunciations. Manage them under My pronunciations.';
    $('transcript').textContent=words.map(w=>w.word).join(' ');
    document.querySelector('details').hidden=false;
    summary.textContent=flags.length?'Tap a word to replay it in context. The model can mishear names and accents.':accepted?'No other words to check.':'All verse words matched in order. Listen once more to confirm.';
    let start=0;
    $('script').replaceChildren();
    for(const flag of flags){
      const mark=document.createElement('mark');
      mark.textContent=flag.text;
      mark.title=flag.kind;
      $('script').append(script.slice(start,flag.offset),mark);
      start=flag.offset+flag.text.length;
      const button=document.createElement('button');
      const different=flag.kind==='Check pronunciation';
      button.textContent='▶ '+flag.text+' · '+flag.kind+(different?' (heard “'+flag.heard+'”)':'');
      button.onclick=()=>{player.currentTime=flag.time;player.play().catch(()=>message('Use the audio controls to replay.'))};
      const row=document.createElement('div');
      row.className='entry';
      row.append(button);
      const key=pronunciationKey(flag);
      if(key&&storageReady){
        const accept=document.createElement('button');
        accept.className='remember';
        accept.textContent='I said it correctly';
        accept.title='Remember this reading of '+flag.text+' across chapters in this browser';
        accept.setAttribute('aria-label','I said it correctly: '+flag.text);
        accept.onclick=()=>changeRule(key,{text:flag.text,heard:flag.heard,kind:flag.kind});
        row.append(accept);
      }
      $('flags').append(row);
    }
    $('script').append(script.slice(start));
  }catch{
    analyses.delete(take);
    if(ticket===revision)summary.textContent='Offline word check unavailable. Replay to review. No audio was sent.';
  }
}
function clock(seconds){
  $('timer').textContent=[Math.floor(seconds/60),Math.floor(seconds%60)].map(n=>String(n).padStart(2,'0')).join(':');
}
let clipboardText=null;
const pending=new Map();
function options(){
  const m=$('name').value.trim().match(/^Revelation (9|10)$/i);
  return {chapter:m?Number(m[1]):undefined,limit:m?(m[1]==='9'?22:11):undefined,
    mode:$('format').value,start:Number($('start').value)};
}
function preview(){
  $('preview').replaceChildren();
  $('error').textContent=$('note').textContent='';
  $('startLabel').hidden=true;
  const raw=$('text').value;
  if(!raw.trim())return null;
  try{
    const opt=options();
    const source=clipboardText&&opt.mode==='auto'&&raw===clipboardText.raw?clipboardText.clean:raw;
    if(!opt.start&&opt.mode==='auto')opt.start=1;
    if($('name').disabled)opt.existing=current.numbers;
    const {rows,numbered}=parsePassage(source,opt);
    $('startLabel').hidden=numbered;
    $('note').textContent=rows.length+(rows.length===1?' verse':' verses')+
      (numbered?' detected.':' from plain lines. Add numbers to split a paragraph.')+
      (source!==raw?' Using copied formatting.':'')+
      ($('name').disabled&&current.lines.length?' Other saved verses stay in place.':'');
    for(const {n,line} of rows){
      const item=document.createElement('div');
      const badge=document.createElement('b');
      badge.textContent=n;
      const words=document.createElement('span');
      words.textContent=line;
      item.append(badge,words);
      $('preview').append(item);
    }
    return rows;
  }catch(e){
    $('startLabel').hidden=false;
    $('error').textContent=e.message;
    return null;
  }
}
$('text').onpaste=event=>{
  const input=$('text');
  const raw=event.clipboardData?.getData('text/plain').replace(/\r\n?/g,'\n');
  if(!raw||input.selectionStart!==0||input.selectionEnd!==input.value.length)return;
  const clean=gatewayText(event.clipboardData.getData('text/html'));
  clipboardText=clean?{raw,clean}:null;
};
$('text').oninput=$('name').oninput=$('start').oninput=$('format').onchange=preview;
function draftKey(){return $('name').disabled?current.name:null}
function rememberEditor(){
  pending.set(draftKey(),{name:$('name').value,text:$('text').value,mode:$('format').value,start:$('start').value,clipboardText});
}
function edit(fresh){
  $('name').disabled=!fresh;
  const prior=pending.get(draftKey());
  $('name').value=prior?.name??(fresh?'':current.name);
  $('text').value=prior?.text??(fresh?'':chapterRows(current).map(r=>'['+r.n+'] '+r.line).join('\n'));
  $('format').value=prior?.mode||'auto';
  $('start').value=prior?.start||1;
  clipboardText=prior?.clipboardText||null;
  preview();
  $('editor').showModal();
  $(fresh?'name':'text').focus();
  $('editor').scrollTop=0;
}
$('paste').onclick=$('edit').onclick=()=>edit(false);
$('add').onclick=()=>edit(true);
$('editor').oncancel=event=>{if(busy)event.preventDefault();else rememberEditor()};
$('cancel').onclick=()=>{rememberEditor();$('editor').close()};
$('privacy').onclick=$('about').onclick=()=>$('info').showModal();
$('close').onclick=()=>$('info').close();
$('form').onsubmit=async event=>{
  event.preventDefault();
  if(busy)return;
  const rows=preview();
  if(!rows){
    if(!$('error').textContent)$('error').textContent='Paste a passage before saving.';
    return;
  }
  try{
    const fresh=!$('name').disabled;
    const name=$('name').value.trim();
    if(!name||fresh&&chapters.some(c=>c.name===name))throw Error('Choose a unique chapter name.');
    const next=combinePassage(fresh?{name,lines:[],takes:[]}:current,rows);
    lock(true);
    await save(next);
    pending.delete(draftKey());
    if(fresh)chapters.push(next);
    else chapters[chapters.indexOf(current)]=next;
    current=next;index=next.numbers.indexOf(rows[0].n);message();$('editor').close();
  }catch(e){$('error').textContent=e.message}
  finally{lock(false)}
};
$('chapter').onchange=event=>{
  current=chapters[event.target.selectedIndex];index=0;message();render();
};
$('discard').onclick=()=>{draft=null;message();render()};
$('keep').onclick=async()=>{
  lock(true);
  const takes=current.takes.slice();
  takes[index]=draft;
  try{
    const updated={...current,takes};
    await save(updated);
    current.version=updated.version;
    current.takes=takes;draft=null;
    const next=current.lines.findIndex((_,i)=>i>index&&!takes[i]);
    index=next>=0?next:Math.max(0,current.lines.findIndex((_,i)=>!takes[i]));
    message(takes.filter(Boolean).length===current.lines.length?'All imported verses kept. Your WAV is ready to export.':'');
  }catch(e){message(e.message||'Could not save. Check storage and try Keep again.')}
  finally{lock(false)}
};
$('record').onclick=async()=>{
  if(recorder?.state==='recording'){
    $('record').disabled=true;
    recorder.stop();
    return;
  }
  if(busy)return;
  revision++;
  $('script').textContent=current.lines[index];
  player.pause();lock(true);message('Waiting for microphone…');
  let stream;
  const release=()=>stream?.getTracks().forEach(t=>t.stop());
  try{
    context??=new AudioContext({sampleRate:rate});
    await context.resume();
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
    const chunks=[];
    recorder=new MediaRecorder(stream);
    recorder.ondataavailable=e=>chunks.push(e.data);
    recorder.onstop=async()=>{
      clearInterval(timer);release();message('Preparing replay…');
      try{
        const buffer=await context.decodeAudioData(await new Blob(chunks).arrayBuffer());
        draft=buffer.getChannelData(0).slice();
        message();
      }catch{message('No playable audio. Try a longer take.')}
      finally{recorder=null;lock(false)}
    };
    recorder.start();
    $('review').hidden=true;
    message();clock(0);
    const start=performance.now();
    timer=setInterval(()=>clock((performance.now()-start)/1000),250);
    $('record').textContent='■   Stop & review';
    $('record').classList.add('live');
    $('record').disabled=false;
  }catch{
    release();lock(false);message('Microphone unavailable. Allow microphone access in your browser and Mac settings, then try again.');
  }
};
$('export').onclick=()=>{
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([wav(current.takes,rate)],{type:'audio/wav'}));
  const suffix=current.expected&&current.lines.length<current.expected?' verses '+current.numbers.join('-'):'';
  link.download=(current.name+suffix).replace(/[^\p{L}\p{N} _-]/gu,'_')+'.wav';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
};
window.onbeforeunload=e=>{if(busy||draft){e.preventDefault();e.returnValue=true}};
lock(true);
const openDB=indexedDB.open('verse-coach',1);
openDB.onupgradeneeded=()=>openDB.result.createObjectStore('chapters',{keyPath:'name'});
openDB.onerror=()=>message('Browser storage unavailable. Open in a regular Chrome window with local storage enabled.');
openDB.onsuccess=()=>{
  db=openDB.result;
  const request=db.transaction('chapters').objectStore('chapters').getAll();
  request.onsuccess=()=>{
    const all=new Map(presets.map(c=>[c.name,c]));
    request.result.forEach(c=>all.set(c.name,c));
    chapters=[...all.values()];current=chapters[0];lock(false);
  };
  request.onerror=()=>message('Unable to read saved chapters. Reopen the app.');
};
