'use strict';

function parsePassage(raw,{chapter,limit,existing,mode='auto',start=1}={}){
  if(!raw.trim())throw Error('Paste a passage to see the verses here.');
  if(raw.length>150000)throw Error('Paste one chapter at a time.');
  const clean=s=>s.replace(/\s+/g,' ').trim();
  let base=raw.replace(/\r\n?|\u2028|\u2029/g,'\n').replace(/[\u200B-\u200F\uFEFF\u00AD]/g,'')
    .replace(/[\t\u00a0\u202f]/g,' ');
  const rows=[];
  function add(n,text){
    const line=clean(text);
    if(!line)throw Error('Verse '+n+' has no text. Add the words after its number.');
    if(n<1||n>(limit||999))throw Error('Verse '+n+' is outside this chapter. Check the chapter or edit the number.');
    if(rows.length&&n!==rows.at(-1).n+1&&!(n>rows.at(-1).n&&existing?.includes(n)))
      throw Error('Expected verse '+(rows.at(-1).n+1)+' but found '+n+'. Check for a missing or repeated number.');
    rows.push({n,line});
  }
  function fallback(text){
    if(!Number.isInteger(start)||start<1)throw Error('Enter a starting verse of 1 or higher.');
    for(const line of text.split('\n').filter(s=>s.trim()))add(start+rows.length,line);
    if(!rows.length)throw Error('No verse text found. Check the passage or use plain lines.');
    return {rows,numbered:false};
  }
  if(mode==='lines')return fallback(base);
  const heading=/^(?:Revelation|Rev\.?)\s+(\d+)(?::(\d+)(?:\s*[–—-]\s*\d+)?)?(?:\s*\(?NKJV\)?)?(?:\s*[-–—|]\s*Bible Gateway)?$/i;
  let first,headerChapter;
  const kept=[];
  for(let line of base.split('\n')){
    line=line.trim();
    if(!line)continue;
    if(/^(?:footnotes|cross references|references|read full chapter|copyright|scripture taken from|new king james version®|<< previous)\b|^©/i.test(line))break;
    line=line.replace(/^(Revelation\s+\d+(?::\d+(?:[–-]\d+)?)?)\s+New King James Version(?:\s*\(NKJV\))?$/i,'$1');
    const ref=line.match(heading);
    if(ref){
      headerChapter=Number(ref[1]);
      if(chapter&&headerChapter!==chapter)throw Error('This looks like Revelation '+headerChapter+'. Choose that chapter or correct the heading.');
      if(ref[2])first=Number(ref[2]);
      continue;
    }
    if(/^(?:New King James Version(?:®)?(?:\s*\(NKJV\))?|NKJV|Bible Gateway|Passage Resources|Listen to .*|Bible Book List)$/i.test(line))continue;
    if(/^(?:(?:The )?(?:Fifth|Sixth|Seventh) Trumpet\b|The (?:Mighty )?Angel (?:and|with) the (?:Little|Small) (?:Book|Scroll)|John Eats (?:the )?Little Book|The Seven Thunders|The Two Witnesses|The Locusts from the Bottomless Pit|The Angels at the Euphrates|Chapter \d+$)/i.test(line)&&!/\d+\s+\w/.test(line))continue;
    kept.push(line);
  }
  chapter=chapter||headerChapter;
  base=kept.join('\n')
    .replace(/(?:^|\s)(?:Footnotes|Cross References|Read full chapter)\s*:?\s*(?:\n|$)[\s\S]*/i,'')
    .replace(/\[[a-z]{1,3}\]|\([A-Z]{1,3}\)|[†‡]/g,'')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,s=>' ['+[...s].map(c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')+'] ')
    .replace(/(?:Revelation|Rev\.?)\s+(\d+):(\d+)/gi,'$1:$2')
    .replace(/(\p{L}|[.!?,”’;)])(\d{1,3})(?=[“‘"'\p{L}])/gu,'$1 $2')
    .trim();
  const marker=/(?:^|(?<=[\s.!?;,”’—]))(?:\[(\d{1,3})\]|(\d{1,3}):(\d{1,3})|(\d{1,3})[.):]?)(?=\s|[“‘"'(\p{L}]|$)/gu;
  const marks=[];
  for(const m of base.matchAll(marker)){
    let n=Number(m[1]||m[3]||m[4]);
    if(m[2]&&chapter&&Number(m[2])!==chapter)throw Error('Check the chapter number in '+m[0]+'. Import one chapter at a time.');
    if(m[2])chapter=Number(m[2]);
    marks.push({n,pos:m.index,end:m.index+m[0].length,plain:!!m[4]});
  }
  if(!marks.length){
    if(first&&start===1)start=first;
    return fallback(base);
  }
  // Bible Gateway often uses the large chapter numeral in place of verse 1.
  const head=marks[0],second=marks[1];
  if(head.plain&&head.n===chapter&&(!second||second.n<=2)&&first!==chapter){
    if(second&&second.n===1&&!base.slice(head.end,second.pos).trim())marks.shift();
    else if(second?.n===2||first===1||headerChapter&&!first)head.n=1;
  }
  const prefix=base.slice(0,marks[0].pos).trim();
  if(prefix&&marks[0].n===1&&!base.slice(0,marks[0].pos).includes('\n'))
    throw Error('There is extra text before verse 1. Remove the heading or use plain lines.');
  if(prefix&&marks[0].n>1){
    if(first&&first!==marks[0].n-1)throw Error('Check the first verse number against the passage heading.');
    add(marks[0].n-1,prefix);
  }
  if(first&&(rows[0]?.n??marks[0].n)!==first)throw Error('The first verse does not match the passage heading. Check the numbers.');
  for(const [i,m] of marks.entries())add(m.n,base.slice(m.end,marks[i+1]?.pos));
  return {rows,numbered:true};
}

// Read only structural hints in inert clipboard markup. Never attach it to the page.
function gatewayText(html){
  if(!html||html.length>2000000)return '';
  const template=document.createElement('template');
  template.innerHTML=html;
  const root=template.content;
  if(!root.querySelector('.versenum,.chapternum,sup[data-verse]'))return '';
  const chapter=root.querySelector('.chapternum')?.textContent.trim();
  const reference=root.querySelector('.passage-display-bcv')?.textContent.trim();
  root.querySelectorAll('h2,h3,h4,script,style,.footnotes,.crossrefs,.crossreference,.footnote,.publisher-info,.passage-other-trans,.passage-display-bcv,.passage-display-version').forEach(el=>el.remove());
  for(const el of root.querySelectorAll('.versenum,.chapternum,sup[data-verse]')){
    const n=el.textContent.trim();
    if(/^\d+$/.test(n))el.replaceWith(el.matches('.chapternum')?' [1] ':' ['+n+'] ');
  }
  for(const el of root.querySelectorAll('br,p,div,li'))el.after('\n');
  const prefix=reference&&/^Revelation\s+\d+/i.test(reference)?reference:
    (chapter==='9'||chapter==='10'?'Revelation '+chapter:'');
  return (prefix+'\n'+root.textContent).trim();
}
function chapterRows(c){
  return c.lines.map((line,i)=>({line,n:c.numbers?.[i]??i+1,take:c.takes[i]}));
}
function combinePassage(c,rows){
  const saved=new Map(chapterRows(c).map(r=>[r.n,r]));
  for(const {n,line} of rows){
    const old=saved.get(n);
    if(old?.take&&old.line.replace(/\s+/g,' ').trim()!==line)
      throw Error('Verse '+n+' has a kept recording. Restore its wording or use New chapter for a separate reading.');
    saved.set(n,{n,line,take:old?.take});
  }
  const all=[...saved.values()].sort((a,b)=>a.n-b.n);
  return {...c,lines:all.map(r=>r.line),numbers:all.map(r=>r.n),takes:all.map(r=>r.take)};
}
if(typeof module!=='undefined')module.exports={parsePassage,combinePassage};
