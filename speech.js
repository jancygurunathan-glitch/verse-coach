'use strict';
// Script parts allow the same model to load from a local file or GitHub Pages.
const parts=[];
function speechPart(i,data){
  parts[i]=Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) : Uint8Array.from(atob(data),c=>c.charCodeAt(0));
}
function asset(src){
  return new Promise((resolve,reject)=>{
    const el=document.createElement('script');
    el.onload=resolve;
    el.onerror=reject;
    el.src=src;
    document.head.append(el);
  });
}
async function loadEnglish(){
  await Promise.all(['vosk.js',...[0,1,2,3].map(i=>'english-'+i+'.js')].map(asset));
  if(parts.filter(Boolean).length!==4)throw Error('Incomplete speech files');
  const url=new Blob(parts,{type:'application/gzip'});
  parts.length=0;
  return new Promise((resolve,reject)=>{
    const model=new Vosk.Model(url,-1);
    model.on('load',event=>event.result?resolve(model):reject(Error('Load failed')));
    model.on('error',reject);
  });
}
function timeout(task,ms){
  let id;
  return Promise.race([task,new Promise((_,reject)=>{id=setTimeout(()=>reject(Error('Timed out')),ms)})])
    .finally(()=>clearTimeout(id));
}
const english=timeout(loadEnglish(),180000).then(model=>{
  document.getElementById('engine').textContent='English word check ready';
  return model;
}).catch(()=>{
  document.getElementById('engine').textContent='Word check unavailable. Reload with all app files.';
  return null;
});
async function transcribe(samples,rate){
  const model=await english;
  if(!model)throw Error('Model unavailable');
  const audio=new OfflineAudioContext(1,Math.ceil(samples.length*16000/rate),16000);
  const source=audio.createBufferSource();
  source.buffer=audio.createBuffer(1,samples.length,rate);
  source.buffer.copyToChannel(samples,0);
  source.connect(audio.destination);
  source.start();
  const data=(await audio.startRendering()).getChannelData(0);
  const rec=new model.KaldiRecognizer(16000);
  try{
    rec.setWords(true);
    return await timeout(new Promise((resolve,reject)=>{
      const words=[];
      // One response per chunk, plus one final result to flush trailing speech.
      let remaining=Math.ceil(data.length/8000)+1;
      function receive({result}){
        if(result?.result)words.push(...result.result);
        if(--remaining===0)resolve(words);
      }
      rec.on('result',receive);
      rec.on('partialresult',receive);
      rec.on('error',reject);
      for(let i=0;i<data.length;i+=8000)rec.acceptWaveformFloat(data.subarray(i,i+8000),16000);
      rec.retrieveFinalResult();
    }),90000);
  }finally{rec.remove()}
}
