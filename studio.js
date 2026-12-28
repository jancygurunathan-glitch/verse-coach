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
    tx.objectStore('chapters').put(chapter);
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error);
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
    button.textContent=(takes[i]?'✓ ':'')+(i+1);
    button.className=takes[i]?'done':'';
    button.disabled=!lines.length||!!draft;
    button.setAttribute('aria-current',String(index===i && !!lines.length));
    button.onclick=()=>{index=i;message();render()};
    return button;
  }));
  $('export').disabled=kept!==count||!!draft;
  for(const id of ['chapter','add','edit'])$(id).disabled=!!draft;
  $('edit').hidden=!lines.length;
  $('label').textContent=lines.length?'VERSE '+(index+1)+' OF '+count:'CHAPTER SETUP';
  $('instruction').textContent='Paste all '+expected+' verses of '+name+' from your NKJV copy, one verse per line. Your text stays on this Mac.';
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
const analyses=new WeakMap();
let revision=0;
async function reviewWords(take){
  const ticket=++revision;
  const script=current.lines[index];
  const summary=$('comparison');
  summary.textContent='Checking words on this Mac…';
  try{
    if(!analyses.has(take))analyses.set(take,transcribe(take,rate));
    const words=await analyses.get(take);
    if(ticket!==revision||busy)return;
    if(!words.length){
      summary.textContent='No English words recognized. Replay and check your microphone.';
      return;
    }
    const flags=align(script,words);
    $('transcript').textContent=words.map(w=>w.word).join(' ');
    document.querySelector('details').hidden=false;
    summary.textContent=flags.length?'Tap a word to replay it in context. The model can mishear names and accents.':'All verse words matched in order. Listen once more to confirm.';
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
      $('flags').append(button);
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
function edit(fresh){
  $('name').value=fresh?'':current.name;
  $('name').disabled=!fresh;
  $('text').value=fresh?'':current.lines.join('\n');
  $('note').textContent=!fresh&&current.expected?'Include all '+current.expected+' verses.':'Use a unique name for each chapter.';
  $('error').textContent='';
  $('editor').showModal();
}
$('paste').onclick=$('edit').onclick=()=>edit(false);
$('add').onclick=()=>edit(true);
$('cancel').onclick=()=>$('editor').close();
$('privacy').onclick=$('about').onclick=()=>$('info').showModal();
$('close').onclick=()=>$('info').close();
$('form').onsubmit=async event=>{
  event.preventDefault();
  if(busy)return;
  try{
    const fresh=!$('name').disabled;
    const name=$('name').value.trim(),lines=verses($('text').value);
    if(!name||fresh&&chapters.some(c=>c.name===name))throw Error('Choose a unique chapter name.');
    if(!fresh&&current.expected&&lines.length!==current.expected)throw Error('Expected '+current.expected+' verses. Found '+lines.length+'.');
    if(!fresh&&current.takes.some((take,i)=>take&&lines[i]!==current.lines[i]))
      throw Error('A kept verse changed. Restore its text or create a new chapter to protect your recordings.');
    const next=fresh?{name,lines,takes:[]}:{...current,lines};
    lock(true);
    await save(next);
    if(fresh)chapters.push(next);
    else chapters[chapters.indexOf(current)]=next;
    current=next;index=0;message();$('editor').close();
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
    await save({...current,takes});
    current.takes=takes;draft=null;
    const next=current.lines.findIndex((_,i)=>i>index&&!takes[i]);
    index=next>=0?next:Math.max(0,current.lines.findIndex((_,i)=>!takes[i]));
    message(takes.filter(Boolean).length===current.lines.length?'Chapter complete. Your WAV is ready to export.':'');
  }catch{message('Could not save. Check available storage and try Keep again.')}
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
  link.download=current.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'.wav';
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
