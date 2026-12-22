/* Portable domain logic. All links contain only previewed excerpts, never state. */
(function(root,build){
 const api=build();if(typeof module==='object'&&module.exports)module.exports=api;else root.PutaoStudy=api;
})(globalThis,()=>{
'use strict';
const day=86400000;
function ymd(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function plus(start,n){let d=new Date(start+'T12:00:00');d.setDate(d.getDate()+n);return ymd(d)}
function delta(a,b){return Math.round((Date.parse(a)-Date.parse(b))/day)}
function prioritized(qs,wrong,records,today){
 const score=q=>{const r=records.get(q.id);return wrong.has(q.id)?0:!r?.pass?1:r.due<=today?2:3};
 const sorted=qs.slice().sort((a,b)=>score(a)-score(b)||Number(b.focusMatched)-Number(a.focusMatched));
 // Within each priority band interleave the original sections.
 const out=[];
 while(sorted.length){
  const s=score(sorted[0]),i=out.length?sorted.findIndex(q=>score(q)===s&&q.sourceIndex!==out[out.length-1].sourceIndex):-1;
  out.push(...sorted.splice(Math.max(i,0),1))
 }
 return out;
}
// Putao's day-level adaptation of SM-2. Ease is in hundredths.
function record(prev,ok,today,first,lastDay){
 const base={first:prev?.first||first||(ok?'right':'wrong'),reason:prev?.reason||'',note:prev?.note||''};
 const ease=prev?.ease??250;
 if(!ok)return {...base,pass:0,day:today,due:today,ease:Math.max(130,ease-(prev?.day===today&&!prev.pass?0:first==='skipped'?54:32)),gap:0};
 if(prev?.pass&&prev.day===today)return {...prev};
 if(prev?.pass&&prev.due>today)return {...prev};
 const pass=Math.min(5,(prev?.pass||0)+1);
 const previous=prev?.gap??(prev?Math.max(1,delta(prev.due,prev.day)):0);
 const gap=pass===1?1:pass===2?6:Math.min(365,Math.ceil(previous*ease/100));
 const natural=plus(today,gap);
 return {...base,pass,day:today,gap,ease,due:lastDay>today&&lastDay<natural?lastDay:natural};
}
function roundPool(qs,records,wrong,today,filter){
 const term=filter.term.trim().toLowerCase();
 const pool=qs.filter(q=>{
  if(filter.kind&&q.type!==filter.kind)return false;
  const rec=records.get(q.id);
  if(filter.range==='new'&&(rec||wrong.has(q.id)))return false;
  if(filter.range==='weak'&&!wrong.has(q.id))return false;
  if(filter.range==='due'&&!(rec?.pass&&rec.due<=today))return false;
  return !term||[q.source,q.topic,q.quote].some(t=>String(t||'').toLowerCase().includes(term))
 });
 if(filter.order==='priority')return prioritized(pool,wrong,records,today);
 if(filter.order==='random'){
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
 }else pool.sort((a,b)=>a.sourceIndex-b.sourceIndex);
 return pool
}
function reviewGroups(qs,records,wrong,today){
 const dates=new Map(),causes=new Map();
 function add(map,key,q){if(!map.has(key))map.set(key,[]);map.get(key).push(q)}
 for(const q of qs){
  const r=records.get(q.id);
  if(wrong.has(q.id))add(causes,r?.reason||'未标注',q);
  else if(r?.pass)add(dates,r.due<today?today:r.due,q);
 }
 return {dates:[...dates].sort(([a],[b])=>a.localeCompare(b)),causes:[...causes].sort((a,b)=>b[1].length-a[1].length)}
}
function sprint(qs,budget){
 const check=Math.max(1,Math.round(budget*.2)),read=Math.max(1,Math.floor(budget*.25)),practice=budget-read-check;
 let remaining=practice,group=[];
 for(const q of qs){let cost=q.lesson?4:q.type==='open'?3:1;if(remaining<cost&&group.length)continue;group.push(q);remaining-=cost;if(remaining<=0)break;}
 return {read,practice,check,group}
}
function subtitles(text){
 const blocks=text.replace(/\r\n?/g,'\n').split(/\n[ \t]*\n/);
 const sections=[];
 let words=[],stamp='',last='';
 const flush=()=>{if(words.length)sections.push({time:stamp,text:words.join(' ')});words=[]};
 for(const block of blocks){
  const lines=block.trim().split('\n'),at=lines.findIndex(l=>l.includes('-->'));
  if(at<0)continue;
  const start=lines[at].trim().match(/^((?:\d{1,3}:)?[0-5]\d:[0-5]\d)(?:[.,]\d{1,3})?\s+-->/);
  if(!start)continue;
  const caption=lines.slice(at+1).join(' ').replace(/<[^>]{1,200}>/g,'').trim();
  if(!caption||last===caption)continue;
  if(!words.length)stamp=start[1];
  words.push(caption);last=caption;
  if(words.length>=12||words.join('').length>=260||/[。？！!?]$/.test(caption))flush();
 }
 flush();return sections
}
function lessonCode(arr){
 const quotes=[...new Set(arr)];
 if(!quotes.length||quotes.length>5||quotes.some(t=>typeof t!=='string'||!t.trim()||t.length>820))throw Error('请选择 1–5 段较短的原文。');
 const raw=new TextEncoder().encode(JSON.stringify(quotes));
 if(raw.length>1200)throw Error('内容较长，请减少勾选的片段再分享。');
 return 'pt1-'+btoa(String.fromCharCode(...raw)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
}
function readCode(raw){
 try{
  const match=String(raw).trim().match(/(?:^|#)(pt1-([a-zA-Z0-9_-]{1,1600}))$/);
  if(!match)throw Error();
  const bytes=Uint8Array.from(atob(match[2].replace(/-/g,'+').replace(/_/g,'/')),s=>s.charCodeAt(0));
  const q=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!Array.isArray(q)||lessonCode(q)!==match[1]||q.some(t=>/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(t)))throw Error();
  return q;
 }catch{throw Error('练习码不完整，请让同学重新复制全部内容。');}
}
function variant(q,n){
 const eq=q.quote.match(/^(?:[\u3400-\u9fff]{1,18}[：:\s]*)?([a-zA-Z])\s*[=＝]\s*([a-zA-Z])\s*([×*·÷/+−-])\s*([a-zA-Z])[。；.]?$/);
 if(!eq||new Set([eq[1],eq[2],eq[4]]).size<3)return null;
 const [,y,a,s,b]=eq,i='×*·'.includes(s)?0:'÷/'.includes(s)?1:s==='+'?2:3;
 const z=[2,4,5,6][n%4],x=z*(3+(n%7)),result=[x*z,x/z,x+z,x-z][i];
 const sym=['×','÷','+','−'][i],inv=['÷','×','−','+'][i],answer=n%2===0?a:y;
 const sub=x+' '+sym+' '+z+' = '+result,check=result+' '+inv+' '+z+' = '+x;
 return {...q,type:'open',grading:'self',options:[],prompt:'【自拟变式】使用 '+y+' = '+a+' '+sym+' '+b+'，已知 '+(answer===a?y+' = '+result:a+' = '+x)+'，'+b+' = '+z+'。各量单位相容，求 '+answer+'，并回代验算。',answer:answer+' = '+(answer===a?x:result)+'\n代入　'+(answer===a?check:sub)+'\n验算　'+(answer===a?sub:check)};
}
return Object.freeze({ymd,plus,delta,prioritized,record,roundPool,reviewGroups,sprint,subtitles,lessonCode,readCode,variant});
});
