/* Putao optimize: FSRS-style DSR scheduling, wrong-book mastery flow,
   chapter coverage, storage health. Method inspired by FSRS/Anki and
   wrong-notebook projects; original implementation, local-only. */
(function(root){
'use strict';
var DAY=86400000, KEY='putao.optimize.v1';
function clamp(v,a,b){return Math.min(b,Math.max(a,v))}
function ymd(t){var d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
/* DSR model: Difficulty 1-10, Stability days to 90% retention,
   Retrievability power forgetting curve R=(1+F*t/S)^-decay, F set so R(S)=0.9 */
var DECAY=0.1542, FACTOR=Math.pow(0.9,-1/DECAY)-1;
function retrievability(elapsedDays,stability){
  if(!(stability>0))return 0;
  return Math.pow(1+FACTOR*Math.max(0,elapsedDays)/stability,-DECAY);
}
function intervalFor(stability,retention){
  retention=clamp(retention||0.9,0.7,0.97);
  return clamp(Math.round(stability/FACTOR*(Math.pow(retention,-1/DECAY)-1)),1,365);
}
/* rating: 1 again, 2 hard, 3 good, 4 easy */
function schedule(prev,rating,now,retention){
  now=(now==null?Date.now():now); rating=clamp(Math.round(rating)||3,1,4);
  var initS=[0.4,1.2,3.2,8][rating-1], initD=[7.5,6,5,3.5][rating-1];
  if(!prev||!(prev.stability>0)){
    var s0=initS,d0=initD,g0=rating===1?0:intervalFor(s0,retention);
    return {difficulty:d0,stability:s0,reps:1,lapses:rating===1?1:0,
      last:now,due:rating===1?now+10*60000:now+g0*DAY,interval:g0,state:rating===1?'relearning':'review'};
  }
  var elapsed=(now-(prev.last||now))/DAY, r=retrievability(elapsed,prev.stability);
  var d=clamp(prev.difficulty+(3-rating)*0.6+(5-prev.difficulty)*0.04,1,10);
  var s;
  if(rating===1){ s=Math.max(0.3,prev.stability*0.35*(1-(d-1)/18)); }
  else{
    var growth=1+(rating-2)*0.55+(1-r)*1.1+(10-d)*0.06;
    s=clamp(prev.stability*growth,0.4,3650);
  }
  var gap=rating===1?0:intervalFor(s,retention);
  return {difficulty:Math.round(d*100)/100,stability:Math.round(s*100)/100,
    reps:(prev.reps||0)+1,lapses:(prev.lapses||0)+(rating===1?1:0),
    last:now,due:rating===1?now+10*60000:now+gap*DAY,interval:gap,
    retrievability:Math.round(r*1000)/1000,state:rating===1?'relearning':'review'};
}
/* Wrong book: mastery flow 待复习 -> 复习中 -> 已掌握 (2 straight correct) */
function load(){try{return JSON.parse(localStorage.getItem(KEY))||{cards:{},wrong:{}}}catch(e){return{cards:{},wrong:{}}}}
function save(db){try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch(e){return false}}
function recordAnswer(id,ok,meta,now){
  now=(now==null?Date.now():now); var db=load();
  db.cards[id]=schedule(db.cards[id],ok?3:1,now);
  if(!ok){var w=db.wrong[id]||{id:id,first:now,count:0,streak:0};w.count++;w.streak=0;w.last=now;w.state='待复习';if(meta)w.meta=meta;db.wrong[id]=w;}
  else if(db.wrong[id]){var w2=db.wrong[id];w2.streak=(w2.streak||0)+1;w2.last=now;
    w2.state=w2.streak>=2?'已掌握':'复习中';if(w2.state==='已掌握')delete db.wrong[id];}
  save(db);return db;
}
function dueList(now){now=(now==null?Date.now():now);var db=load();
  return Object.keys(db.cards).filter(function(id){return db.cards[id].due<=now})
    .sort(function(a,b){return db.cards[a].due-db.cards[b].due});}
function coverage(questions,records,wrong){
  var by={};
  (questions||[]).forEach(function(q){
    var k=q.source||q.topic||('材料 '+(Number(q.sourceIndex||0)+1));
    by[k]=by[k]||{total:0,done:0,wrong:0};by[k].total++;
    var r=records&&records.get?records.get(q.id):records&&records[q.id];
    if(r&&r.pass)by[k].done++;
    if(wrong&&(wrong.has?wrong.has(q.id):wrong[q.id]))by[k].wrong++;
  });
  return Object.keys(by).map(function(k){var v=by[k];
    return {chapter:k,total:v.total,done:v.done,wrong:v.wrong,
      rate:v.total?Math.round(v.done/v.total*100):0};})
    .sort(function(a,b){return a.rate-b.rate});
}
function storageHealth(){
  var used=0,n=0;
  try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);used+=k.length+(localStorage.getItem(k)||'').length;n++;}}catch(e){}
  return {keys:n,approxKB:Math.round(used*2/1024),warn:used*2>4*1024*1024};
}
var api={schedule:schedule,retrievability:retrievability,intervalFor:intervalFor,
  recordAnswer:recordAnswer,dueList:dueList,coverage:coverage,storageHealth:storageHealth,ymd:ymd};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
root.PutaoOptimize=api;
/* Panel + persistence guard (browser only) */
function panel(){
  var db=load(),due=dueList(),wrong=Object.keys(db.wrong),h=storageHealth();
  var box=document.createElement('div');box.className='po-panel';box.setAttribute('role','dialog');
  box.innerHTML='<h3>复习优化中心</h3><p>到期复习 '+due.length+' 道 · 错题待巩固 '+wrong.length+
    ' 道</p><p>本地记录约 '+h.approxKB+' KB'+(h.warn?'，接近浏览器上限，请导出备份':'，存储正常')+
    '</p><p class="po-note">调度采用 FSRS 式难度/稳定度/可提取性模型；错题连续答对 2 次自动移出待巩固。</p>';
  var close=document.createElement('button');close.textContent='关闭';close.onclick=function(){box.remove()};
  box.appendChild(close);document.body.appendChild(box);
}
document.addEventListener('DOMContentLoaded',function(){
  var b=document.createElement('button');b.className='po-fab';b.type='button';b.textContent='优化中心';
  b.setAttribute('aria-label','打开复习优化中心');b.onclick=panel;document.body.appendChild(b);
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='hidden'){var db=load();db.lastSeen=Date.now();save(db);}
  });
});
})(globalThis);
