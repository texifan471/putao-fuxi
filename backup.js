/* Putao manual study snapshot v1. No browser storage, HTTP, DOM or third-party code. */
(function(root,make){
  'use strict';
  const api=make();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PutaoBackup=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const maxBytes=2*1024*1024,format='PutaoStudyBackup',version=1;
  const forbidden=new Set(['__proto__','prototype','constructor']);
  const commonViews=['plan','notes','practice','test','errors'];
  const maxQ=100;
  function fail(msg){throw new Error(msg||'存档格式不正确。');}
  function own(v,k){return Object.prototype.hasOwnProperty.call(v,k);}
  function obj(v,keys,strict){
    if(!v||typeof v!=='object'||Array.isArray(v)) fail('存档缺少有效对象。');
    const allowed=new Set(keys);
    for(const k of Object.keys(v)){
      if(forbidden.has(k))fail('存档含不安全字段，未导入。');
      if(strict&&!allowed.has(k))fail('存档含不支持的字段，未导入。');
    }
    return v;
  }
  function get(v,k,otherwise){
    if(own(v,k))return v[k];
    if(arguments.length>2)return otherwise;
    return fail('存档缺少必需字段。');
  }
  function arr(v,hi,lo=0){if(!Array.isArray(v)||v.length<lo||v.length>hi)fail('存档条目数量异常。');return v;}
  function str(v,hi,empty=false){
    if(typeof v!=='string'||v.length>hi||(!empty&&!v.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v))fail('存档文字无效或过长。');
    return v;
  }
  function int(v,lo,hi){if(!Number.isSafeInteger(v)||v<lo||v>hi)fail('存档中的数量或时间无效。');return v;}
  function bool(v){if(typeof v!=='boolean')fail('存档中的状态无效。');return v;}
  function one(v,choices){if(!choices.includes(v))fail('存档含未知题型、计划或状态。');return v;}
  function uniq(xs){if(new Set(xs).size!==xs.length)fail('存档中出现重复编号或选项。');return xs;}
  function id(v){if(typeof v!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(v)||forbidden.has(v))fail('存档题号无效。');return v;}
  function knownId(v,set){id(v);if(!set.has(v))fail('存档引用了不存在的题目。');return v;}
  function clock(options){
    return int(options&&own(options,'now')?options.now:Date.now(),0,8640000000000000);
  }
  function checkJob(value,strict){
    const j=obj(value,['school','major','course','opts'],strict);
    const o=obj(get(j,'opts'),['days','minutes','count','focus','level','goal'],strict);
    return {school:str(get(j,'school'),90),major:str(get(j,'major'),90),course:str(get(j,'course'),90),opts:{
      days:int(get(o,'days'),1,60),minutes:int(get(o,'minutes'),5,240),count:int(get(o,'count'),1,maxQ),
      level:one(get(o,'level'),['starter','steady','strong']),goal:one(get(o,'goal'),['foundation','balanced','exam']),
      focus:str(get(o,'focus',''),120,true)
    }};
  }
  function checkQuestion(x,strict){
    const q=obj(x,['id','type','prompt','answer','source','quote','topic','options','grading','sourceIndex','focusMatched','lesson'],strict);
    const type=one(get(q,'type'),['choice','cloze','open']);
    const quote=str(get(q,'quote'),4000),answer=str(get(q,'answer'),4000);
    if(type!=='open'&&!quote.includes(answer))fail('客观题答案与存档内的原文引用不一致。');
    const choices=uniq(arr(get(q,'options',[]),12).map(s=>str(s,800)));
    if(type==='choice'&&(choices.length<2||!choices.includes(answer)))fail('单选题的答案与选项不一致。');
    if(type!=='choice'&&choices.length)fail('非选择题不能附带选项。');
    const grading=type==='open'?'self':'exact';
    if(get(q,'grading',grading)!==grading)fail('存档的判分方式不适用于此题。');
    return {...(own(q,"lesson")?{lesson:str(q.lesson,800)}:{}),id:id(get(q,'id')),type,prompt:str(get(q,'prompt'),5200),answer,source:str(get(q,'source'),500),
      quote,topic:str(get(q,'topic'),800),options:choices,grading,
      sourceIndex:int(get(q,'sourceIndex',0),0,100000),focusMatched:bool(get(q,'focusMatched',false))};
  }
  function checkData(value,job,strict){
    const d=obj(value,['version','questions','plan','warnings','stats'],strict);
    const qs=arr(get(d,'questions'),Math.min(maxQ,job.opts.count),1).map(q=>checkQuestion(q,strict));
    const ids=new Set(uniq(qs.map(q=>q.id)));
    const plans=arr(get(d,'plan'),job.opts.days,job.opts.days).map((value,i)=>{
      const row=obj(value,['day','minutes','tasks','goal'],strict);
      const n=int(get(row,'day'),1,job.opts.days);
      if(n!==i+1||get(row,'minutes')!==job.opts.minutes)fail('存档每天的顺序或时间预算不一致。');
      const goal=get(row,'goal',job.opts.goal);
      if(goal!==job.opts.goal)fail('存档计划目标不一致。');
      const tasks=arr(get(row,'tasks'),24,1).map(x=>{
        const t=obj(x,['kind','title','minutes','questionIds'],strict);
        const links=uniq(arr(get(t,'questionIds'),qs.length).map(v=>knownId(v,ids)));
        return {kind:one(get(t,'kind'),['learn','practice','review','correct']),title:str(get(t,'title'),1000),
          minutes:int(get(t,'minutes'),1,job.opts.minutes),questionIds:links};
      });
      if(tasks.reduce((a,t)=>a+t.minutes,0)!==job.opts.minutes)fail('存档计划的分钟数加总不符。');
      return {day:n,minutes:job.opts.minutes,goal,tasks};
    });
    const warnings=arr(get(d,'warnings',[]),80).map(x=>str(x,800));
    const out={questions:qs,plan:plans,warnings};
    if(own(d,'version'))out.version=str(d.version,64);
    // Keep copied statistics bounded; derive displayed schedule and count from the canonical data.
    const src=own(d,'stats')?obj(d.stats,['sourceCount','characters','facts','duplicates','requested','generated','focusMatches','scheduled','days','minutes'],strict):{};
    const scheduled=new Set(plans.flatMap(day=>day.tasks.flatMap(t=>t.questionIds)));
    const stats={};
    for(const k of ['sourceCount','characters','facts','duplicates'])if(own(src,k))stats[k]=int(src[k],0,1000000000);
    Object.assign(stats,{requested:job.opts.count,generated:qs.length,focusMatches:qs.filter(q=>q.focusMatched).length,
      scheduled:scheduled.size,days:job.opts.days,minutes:job.opts.days*job.opts.minutes});
    out.stats=stats;
    return out;
  }
  function entries(xs,allowed,validate){
    const seen=new Set();
    return arr(xs,allowed.size).map(pair=>{
      arr(pair,2,2);
      const key=knownId(pair[0],allowed);
      if(seen.has(key))fail('存档含重复作答记录。');
      seen.add(key);
      return [key,validate(pair[1])];
    });
  }
  function checkExam(x,questionIds,savedAt,now,budget,strict){
    const e=obj(x,['active','end','done','answers','checked'],strict);
    let active=bool(get(e,'active')),done=bool(get(e,'done')),end=int(get(e,'end'),0,8640000000000000);
    if(active&&done)fail('自测不能既在进行又已交卷。');
    if((active||done)&&(!end||end>savedAt+budget*60000+1000))fail('存档的自测截止时间不合理。');
    const answers=entries(get(e,'answers',[]),questionIds,v=>str(v,4000,true));
    if(!active&&!done){if(answers.length)fail('未开始的自测不应带有作答。');end=0;}
    if(active&&end<=Math.max(savedAt,now)){active=false;done=true;}
    return {active,end,done,answers,checked:done&&bool(get(e,"checked",false))};
  }
  function clean(s,strict,savedAt,now){
    obj(s,['learning','job','data','view','attempts','retryAttempts','wrong','cursor','retryCursor','exam'],strict);
    const job=checkJob(get(s,'job'),strict),data=checkData(get(s,'data'),job,strict),ids=new Set(data.questions.map(q=>q.id));
    const attempt=x=>{const row=obj(x,['answer','show'],strict);return {answer:str(get(row,'answer',''),4000,true),show:bool(get(row,'show',false))};};
    const attempts=entries(get(s,'attempts',[]),ids,attempt);
    const retryAttempts=entries(get(s,'retryAttempts',[]),ids,attempt);
    const wrong=uniq(arr(get(s,'wrong',[]),ids.size).map(v=>knownId(v,ids)));
    const cursor=int(get(s,'cursor',0),0,ids.size-1);
    const retryCursor=Math.min(int(get(s,'retryCursor',0),0,Math.max(ids.size-1,0)),Math.max(wrong.length-1,0));
    const exam=checkExam(get(s,'exam',{active:false,done:false,end:0,answers:[]}),
      new Set(data.questions.slice(0,12).map(q=>q.id)),savedAt,now,Math.min(45,Math.max(10,Math.round(job.opts.minutes*.7))),strict);
    const extension={};
    if(own(s,'learning')){
      const src=obj(s.learning,['start','items'],true);
      const date=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail('无效复习日期。');return v};
      extension.learning={start:date(src.start),items:entries(src.items,ids,v=>{
        obj(v,['pass','day','due','first','reason','note','ease','gap'],true);
        return {...(own(v,"ease")?{ease:int(v.ease,130,250),gap:int(v.gap,0,365)}:own(v,"gap")?fail("缺少复习参数"):{}),pass:int(v.pass,0,5),day:date(v.day),due:date(v.due),first:one(v.first,['right','wrong','skipped']),reason:str(v.reason,40,true),note:str(v.note,240,true)};
      })};
    }
    return {...extension,job,data,view:one(get(s,'view','plan'),commonViews),attempts,retryAttempts,wrong,cursor,retryCursor,exam};
  }
  function checkBytes(txt){
    if(typeof txt!=='string')fail('请选择 Putao 导出的 JSON 存档。');
    if(txt.length>maxBytes||new TextEncoder().encode(txt).length>maxBytes)fail('存档超过 2 MiB，无法导入或导出。');
  }
  function encode(snapshot,options){
    const now=clock(options);
    const json=JSON.stringify({format,version,savedAt:now,snapshot:clean(snapshot,false,now,now)});
    checkBytes(json);
    return json;
  }
  function decode(text,options){
    checkBytes(text);const now=clock(options);
    let raw;try{raw=JSON.parse(text.charCodeAt(0)===0xFEFF?text.slice(1):text);}catch{fail('无法解析 JSON。请使用完整的 Putao 存档。');}
    const e=obj(raw,['format','version','savedAt','snapshot'],true);
    if(get(e,'format')!==format||get(e,'version')!==version)fail('不是受支持的 Putao 学习存档版本。');
    const savedAt=int(get(e,'savedAt'),0,8640000000000000);
    if(savedAt>now+5*60000)fail('存档日期在当前设备时间之后，请核对设备时钟。');
    return clean(get(e,'snapshot'),true,savedAt,now);
  }
  return Object.freeze({format,version,maxBytes,encode,decode});
});
