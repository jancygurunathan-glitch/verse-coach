'use strict';
function verses(input) {
  const lines = input.trim().split(/\n/).map(s=>s.trim()).filter(Boolean);
  if (!lines.length) throw Error('Paste the chapter first.');
  return lines.map((line,i)=>{
    const match=line.match(/^(?:\[(\d+)\]|(\d+)[.:)]?)\s*/);
    if(match && Number(match[1]||match[2])!==i+1)
      throw Error('Check verse '+(i+1)+'. Start at 1 and put one verse on each line.');
    const words=line.slice(match?.[0].length||0).trim();
    if(!words) throw Error('Verse '+(i+1)+' is empty.');
    return words;
  });
}
function tokens(s){return s.toLowerCase().replace(/[’']/g,'').match(/[\p{L}\p{N}]+/gu)||[]}
function missing(script,heard){
  const a=tokens(script), b=tokens(heard);
  const lengths=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)
    lengths[i][j]=a[i-1]===b[j-1]?1+lengths[i-1][j-1]:Math.max(lengths[i-1][j],lengths[i][j-1]);
  let i=a.length,j=b.length, skipped=[];
  while(i){
    if(j && a[i-1]===b[j-1]){i--;j--}
    else if(j && lengths[i][j-1]>lengths[i-1][j])j--;
    else skipped.unshift(a[--i]);
  }
  return skipped;
}
function assess(samples,rate,script,target){
  const step=Math.round(rate*.03), levels=[];
  let clipped=0;
  for(let i=0;i<samples.length;i+=step){
    let sum=0;
    for(let k=i;k<Math.min(i+step,samples.length);k++){
      sum+=samples[k]**2;
      if(Math.abs(samples[k])>.985)clipped++;
    }
    levels.push(Math.sqrt(sum/step));
  }
  const loud=levels.reduce((a,b)=>Math.max(a,b),0);
  const audible=v=>v>Math.max(.004,loud*.065);
  const start=levels.findIndex(audible), end=levels.findLastIndex(audible);
  if(start<0 || end-start<5)return ['No clear signal','Check the microphone and record again.'];
  const speed=Math.round(tokens(script).length*60/((end-start+1)*step/rate));
  const pace=speed>target*1.15?'Fast':speed<target*.85?'Slow':'On pace';
  const tip=clipped>samples.length*.001?'Possible distortion. Move back slightly.':
    loud<.05?'Low volume. Listen for muffled words or move closer.':
    speed>target*1.35?'Check for skipped words on replay.':'Replay to check soft endings and missed words.';
  return [pace+' · ~'+speed+' wpm',tip];
}
function wav(parts,rate,gap=.55){
  const pad=Math.round(gap*rate);
  const size=parts.reduce((n,p)=>n+p.length,0)+pad*(parts.length-1);
  const data=new DataView(new ArrayBuffer(44+size*2));
  function label(i,str){[...str].forEach((c,k)=>data.setUint8(i+k,c.charCodeAt(0)))}
  function int(i,n){data.setUint32(i,n,true)}
  label(0,'RIFF');int(4,36+size*2);label(8,'WAVEfmt ');int(16,16);
  data.setUint16(20,1,true);data.setUint16(22,1,true);int(24,rate);int(28,rate*2);
  data.setUint16(32,2,true);data.setUint16(34,16,true);label(36,'data');int(40,size*2);
  let pos=44;
  for(const part of parts){
    for(const v of part){data.setInt16(pos,Math.round(Math.max(-1,Math.min(1,v))*32767),true);pos+=2}
    pos+=pad*2;
  }
  return data.buffer;
}
if(typeof module!=='undefined')module.exports={verses,tokens,missing,assess,wav};

// Align by edit distance, preserving the position of repeated words.
function align(script,words){
  const expected=[...script.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)];
  const a=expected.map(m=>tokens(m[0])[0]), b=words.map(w=>tokens(w.word)[0]);
  if(a.length*b.length>4000000)throw Error('Verse too long');
  const cost=Array.from({length:a.length+1},(_,i)=>{
    const row=new Uint32Array(b.length+1);row[0]=i;return row;
  });
  for(let j=1;j<=b.length;j++)cost[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)
    cost[i][j]=Math.min(cost[i-1][j]+1,cost[i][j-1]+1,cost[i-1][j-1]+Number(a[i-1]!==b[j-1]));
  let i=a.length,j=b.length;
  const flags=[];
  while(i){
    const match=j>0&&a[i-1]===b[j-1];
    const paired=match||(j>0&&cost[i][j]===cost[i-1][j-1]+1);
    if(!paired&&j&&cost[i][j]===cost[i][j-1]+1){j--;continue}
    const m=expected[--i];
    const end=j;
    const heard=paired?words[--j]:null;
    // A single name often decodes as several words. Include insertions
    // immediately before a substitution, without consuming an exact match.
    if(heard&&!match){
      while(j && end-j<5 && cost[i][j]===cost[i][j-1]+1 && a[i-1]!==b[j-1])j--;
    }
    if(!match||heard.conf<.78){
      flags.unshift({text:m[0],offset:m.index,kind:!heard?'Possible skip':match?'Unclear':'Check pronunciation',
        heard:heard?words.slice(j,end).map(w=>w.word).join(' '):undefined,
        time:Math.max(0,((heard?words[j].start:words[j-1]?.end)??0)-.6)});
    }
  }
  return flags;
}
if(typeof module!=='undefined')module.exports.align=align;

// A correction only covers this written word and this recognizer output.
// A deletion has no acoustic evidence, so it can never acquire a rule.
function pronunciationKey(flag){
  if(!flag.heard)return null;
  const actual=tokens(flag.heard);
  if(!actual.length)return null;
  return JSON.stringify([tokens(flag.text).join(' '),actual.join(' ')]);
}
function personalReview(flags,known){
  return flags.filter(flag=>{
    const key=pronunciationKey(flag);
    return key===null||!known.has(key);
  });
}
if(typeof module!=='undefined')Object.assign(module.exports,{pronunciationKey,personalReview});
