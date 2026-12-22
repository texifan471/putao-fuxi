/* Putao: a browser-local, source-checked study reader and agent handoff. */
'use strict';
(()=>{
const by=id=>document.getElementById(id), E=(tag,text,cl)=>{let x=document.createElement(tag);if(text!=null)x.textContent=String(text);if(cl)x.className=cl;return x;};
const button=(s,fn,cl='secondary',id)=>{const b=E('button',s,cl);b.type='button';if(id)b.id=id;b.addEventListener('click',()=>{try{const r=fn();if(r&&typeof r.catch==='function')r.catch(showError)}catch(e){showError(e)}});return b};
const pid=(e,id)=>{e.id=id;return e}, P=(s,c='v6-note')=>E('p',s,c);
const field=(label,child)=>{const d=E('div',null,'field'),l=E('label',label);l.htmlFor=child.id;d.append(l,child);return d};
const inp=(id,type,val,min,max)=>{const n=pid(E('input'),id);n.type=type;if(val!=null)n.value=val;if(min!=null)n.min=min;if(max!=null)n.max=max;return n};
const chosen=(id,opts)=>{const n=pid(E('select'),id);opts.forEach(([v,t])=>{let o=E('option',t);o.value=v;n.append(o)});return n};
const labels={choice:'选择题',calculation:'计算题',analysis:'分析题',case:'案例题',essay:'论述题',short:'简答题'};
const str=(v)=>typeof v==='string'?v:'';
const list=(xs)=>Array.isArray(xs)?xs:[];
const sum=(q)=>list(q.rubric).reduce((a,r)=>a+Number(r.points),0);
const div=(cl,...kids)=>{const e=E('div',null,cl);e.append(...kids);return e};
const det=(title,...kids)=>{const d=E('details',null,'v6-details');d.append(E('summary',title),...kids);return d};
const bullets=(items,ordered=false)=>{let ul=E(ordered?'ol':'ul');items.forEach(s=>ul.append(E('li',s)));return ul};
const now=()=>new Date(),dateStr=(d)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),addDay=(d,n)=>{let k=new Date(d);k.setDate(k.getDate()+n);return k};
const daynum=(s)=>{let [y,m,d]=String(s).split('-').map(Number);return Date.UTC(y,m-1,d)/864e5};
function scroll(el){el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:'start'})}
const ai=()=>{if(!window.PutaoAI)throw Error('课程包校验模块尚未加载。请刷新后再试。');return window.PutaoAI};
let blind=null,req=null,pack=null,review=null,flow='start',chosenSources=[],ticks=null,roomOpen=false,tab='lesson',draftBad=null,seq=0,dirty=false,exam=null,answers=new Map(),wrong=new Set(),done=new Set(),practice=new Map(),retries=new Map(),mistakeNotes=new Map(),plannerDate='',plannerMin=45,planLevel='',returnAnchor=null,feedback=null,markedDates=new Set(),retakeMode=null;
let setup,stage,panel,room,pane,notice,roomNotice,stageMsg,sourceBoxes,sourceSummary,knobs,choiceBox,returnButton;
const msg=(s,err=false)=>{const n=roomOpen?roomNotice:(setup?.isConnected&&setup.offsetParent!==null||!by('v6-home-status')?stageMsg:by('v6-home-status'));n.textContent=s;n.dataset.error=err?'1':'0';n.hidden=!s};
const showError=e=>msg(String(e?.message||'无法完成，请重试。'),true);
function clean(){return !(dirty||exam?.state==='active')||confirm('要离开本次深度学习吗？未保存的作答不会保留。')}
function stopTick(){if(ticks!=null)clearInterval(ticks);ticks=null}
function wipe(){seq++;stopTick();blind=req=pack=review=draftBad=null;
 for(const id of ['v6-home-status','v6-title','v6-reading-meta','v6-archive-txt']){let n=by(id);if(n){if(n.tagName==='TEXTAREA')n.value='';else n.textContent=''}}
 if(by('v6-studiohost'))by('v6-studiohost').hidden=true;
 if(setup&&panel)panel.append(setup);returnAnchor=null;retakeMode=feedback=exam=null;answers.clear();wrong.clear();done.clear();practice.clear();retries.clear();mistakeNotes.clear();markedDates.clear();dirty=false;flow='start';plannerDate='';roomOpen=false;document.body.classList.remove('v6-reading');if(room){room.hidden=true;pane.replaceChildren();roomNotice.textContent='';roomNotice.hidden=true}if(setup){setup.hidden=true;stage.replaceChildren();stageMsg.textContent='';stageMsg.hidden=true;chosenSources=[];choiceBox.replaceChildren();sourceBoxes=[];for(const id of ['v6-consent-file'])if(by(id))by(id).checked=false}clearPrint();if(returnButton)returnButton.hidden=true}
function clearPrint(){const p=by('v6-print');if(p)p.remove();document.body.classList.remove('v6-printing')}
function saveFile(s,name,mime){const url=URL.createObjectURL(new Blob([s],{type:mime})),a=E('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),90000)}
function copyTask(title,getText){
 const target=E('div',null,'v6-copybox');target.hidden=true;
 const b=button(title,async()=>{const txt=getText();try{await navigator.clipboard.writeText(txt);msg('已复制任务文字。请只粘贴到有权使用的 AI 对话。');return;}catch{}
  target.replaceChildren(P('不能自动复制。请在下面长按全选、复制；这些文字含你选中的课件正文。'));
  const ta=E('textarea');ta.rows=6;ta.readOnly=true;ta.setAttribute('aria-label','可手动复制的任务全文');ta.value=txt;target.append(ta);target.hidden=false;ta.focus();ta.select();
 });return div('v6-copytask',b,target);
}
function safeName(s){return String(s||'课程').replace(/[^\p{L}\p{N}._-]/gu,'_').slice(0,40)}
function fileButton(name,id,fn){const row=E('div',null,'v6-file');const i=inp(id,'file');i.accept='.json,application/json';const l=E('label',name,'secondary');l.htmlFor=id;i.className='visually-hidden';row.append(i,l);
i.onchange=async()=>{const f=i.files?.[0],token=seq;i.value='';if(!f)return;try{if(f.size>2800000)throw Error('文件太大，单个 JSON 上限 2.8 MB。');const raw=await f.text();if(token!==seq)return;await fn(parseText(raw));}catch(e){showError(e)}};
return row}
function parseText(s){let t=String(s).trim().replace(/^\uFEFF/,'');const m=t.match(/^```(?:json)?\s*\n([\s\S]*)\n```\s*$/i);if(m)t=m[1];if(t.length>1800000)throw Error('数据太大，请缩小复习范围。');try{return JSON.parse(t)}catch{throw Error('读不到 JSON。请只保存 AI 返回的完整 JSON 对象，不要夹带对话或说明。')}}
function pasteGate(name,id,fn){const t=pid(E('textarea'),id);t.rows=5;t.maxLength=1800000;t.spellcheck=false;return det(name,field('粘贴完整 JSON',t),button('读取粘贴内容',()=>{const v=parseText(t.value);fn(v);t.value=''}))}
function apiCheck(ver){if(!ver?.ok){const issues=Array.isArray(ver?.issues)?ver.issues:[];throw Error(issues.slice(0,8).join('；')||'核验未通过。')}}
function getCourse(){const fn=window.PutaoCourseInput;if(typeof fn!=='function')throw Error('取不到当前课程。请先选择课程并导入材料。');return fn()}
function material(c){let out=[],seq=0;for(const file of list(c.files)){for(const sec of list(file.sections)){const text=String(sec.text||'').trim();if(!text)continue;const l=String(sec.label||'未标页码'),nm=String(file.name||'课件');const tag=l.includes(nm)?l:nm+' · '+l;let off=0;
while(off<text.length){let end=Math.min(off+10000,text.length);if(end<text.length){const p=text.lastIndexOf('\n',end);if(p>off+6800)end=p;else if(/[\uD800-\uDBFF]/.test(text[end-1]))end--}
const slice=text.slice(off,end).trim();if(slice){const id='S'+String(++seq).padStart(3,'0');out.push({id,label:tag+(text.length>10000?' · 字符 '+(off+1)+'–'+end:''),text:slice})}off=end}
}}return out}
function knobsUI(c){knobs=E('div',null,'v6-grid');let n=inp('v6-count','number',6,1,20),pts=inp('v6-points','number',60,1,500),time=inp('v6-timelimit','number',45,1,360),lv=chosen('v6-diff',['混合','基础','巩固','提高','综合'].map(v=>[v,v])),day=inp('v6-date','date',by('date')?.value||dateStr(addDay(now(),Math.min(59,Math.max(0,c.days||7)))),dateStr(now()),dateStr(addDay(now(),59)));for(const [l,v] of [['题数（1–20）',n],['总分（1–500）',pts],['考试时长（分钟）',time],['题目难度',lv],['考试日期',day]])knobs.append(field(l,v));return knobs}
function showSetup(){
 const c=getCourse();if(!str(c.course).trim())throw Error('请先填写课程名称。');
 if(!setup.hidden){setup.hidden=true;return}
 if(req){setup.hidden=false;scroll(stage);return}
 chosenSources=material(c);sourceBoxes=[];choiceBox.replaceChildren();let running=0,bytes=0;
 chosenSources.forEach((s,i)=>{const tooShort=s.text.length<8,blocked=tooShort||running>=120||bytes+s.text.length>60000;const box=inp('v6-src-'+i,'checkbox');box.checked=!blocked;box.disabled=tooShort;if(box.checked){running++;bytes+=s.text.length}
 const l=E('label',null,'v6-sourcepick');l.append(box,E('span',s.label+' · '+s.text.length+' 字'+(tooShort?'（不足 8 字）':'')));box.addEventListener('change',sourceStats);sourceBoxes.push(box);choiceBox.append(l)});
 const warn=E('label',null,'v6-sourcepick'),ck=inp('v6-consent-file','checkbox');warn.append(ck,E('span','我已检查所选范围；任务文件含原文，只交给我有权使用的 AI，不发到班群。'));
 const starter=button('保存 AI 教学任务',prepare,'primary','v6-prepare');
 setup.replaceChildren(E('h4','为这门课配置教学任务'),P('Putao 会把所选材料、页码和质量要求整理成任务。你将文件交给自己的 AI；本站不要求密钥，不会替你发送。'),knobsUI(c),det('选择允许放入任务的原文章节',sourceSummary,choiceBox),warn,starter,stageMsg,stage);
 setup.hidden=false;sourceStats();scroll(setup)}
function sourceStats(){let n=0,ch=0;(sourceBoxes||[]).forEach((b,i)=>{if(b.checked){n++;ch+=chosenSources[i].text.length}});sourceSummary.textContent='已选 '+n+' / '+chosenSources.length+' 段，'+ch.toLocaleString('zh-CN')+' 字。上限 120 段、60,000 字。'+(n<chosenSources.length?' 未选段落不会发送给 AI 或纳入学习包。':'')}
function makeDate(){const i=by('v6-date');if(!i?.value||!i.checkValidity())throw Error('请选择今天至未来 59 天内的考试日期。');return i.value}
function prepare(){if(!by('v6-consent-file').checked)throw Error('请先确认你有权把所选正文交给自己的 AI。');const c=getCourse(),sources=chosenSources.filter((_,i)=>sourceBoxes[i].checked);for(const id of ['v6-count','v6-points','v6-timelimit']){if(!by(id).value||!by(id).checkValidity())throw Error('请检查题数、总分和考试时长的范围。')}
 const date=makeDate();if(!Number.isInteger(c.minutes)||c.minutes<5||c.minutes>240)throw Error('每天学习时间须在 5–240 分钟内。');
 const {request}=ai().prepare({course:c.course,sources,questionCount:+by('v6-count').value,totalPoints:+by('v6-points').value,minutes:+by('v6-timelimit').value,level:by('v6-diff').value,focus:[c.focus,'学习基础：'+({starter:'刚起步',steady:'学过一遍',strong:'比较熟悉'}[c.level]||'未指定'),'目标：'+({foundation:'先懂基础',balanced:'均衡复习与练习',exam:'多做自测和订正'}[c.goal]||'未指定'),'考试日期：'+date].filter(Boolean).join('；'),dailyMinutes:c.minutes});
 const markdown=ai().assignment(request);saveFile(markdown,safeName(c.course)+'-AI教学任务.md','text/markdown;charset=utf-8');
 req=request;pack=review=draftBad=null;plannerDate=date;plannerMin=c.minutes;planLevel=c.level||'steady';dirty=true;flow='draft';renderFlow();msg('任务文件已准备。现在把它交给自己的 AI，完成后取回 JSON。')}
function taskReq(){return {format:'putao-ai-receipt-v1',request:req,settings:{examDate:plannerDate,planLevel}}}
function checkedRequest(r){if(!r||typeof r!=='object'||!Array.isArray(r.sources)||r.sources.length>120)throw Error('没有有效任务记录，不能核对原文。');const rebuilt=ai().prepare(r).request;if(rebuilt.requestId!==r.requestId)throw Error('任务编号与材料不符。请不要改动任务记录。');return rebuilt}
function openReceipt(obj){if(obj?.format!=='putao-ai-receipt-v1')throw Error('这不是 AI 教学任务记录文件。');const r=checkedRequest(obj.request);if(!clean())return;wipe();req=r;plannerDate=validDate(obj.settings?.examDate)?obj.settings.examDate:dateStr(addDay(now(),7));plannerMin=r.dailyMinutes;planLevel=str(obj.settings?.planLevel);dirty=false;flow='draft';openStudio();renderFlow();scroll(stage);msg('已恢复任务，可导入 AI 初稿。')}
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const n=daynum(s);return Number.isFinite(n)&&new Date(n*864e5).toISOString().slice(0,10)===s}
function checkDraft(obj){blind=null;if(!req)throw Error('请先创建或恢复这门课的任务。');if(obj?.refusal)throw Error('AI 未生成课程包：'+String(obj.refusal).slice(0,350));let v=ai().validate(obj,req);if(!v.ok){draftBad={draft:obj,issues:v.issues};flow='draft';pack=null;review=null;renderFlow();apiCheck(v)}else{pack=obj;draftBad=null;review=null;flow='review';renderFlow();msg('初稿已通过本地结构、原文与分值检查。下一步请独立复核。');scroll(stage)}}
function checkBlind(o){apiCheck(ai().validateBlind(o,pack,req));blind={requestId:o.requestId,packDigest:o.packDigest,solutions:o.solutions.map(v=>({questionId:v.questionId,solution:v.solution,ambiguity:v.ambiguity}))};renderFlow();msg('盲解已与当前题面逐题绑定。请下载新复核任务交给其他对话。')}
function checkReview(o){if(!req||!pack)throw Error('请先导入通过结构检查的初稿。');if(o?.requestId!==req.requestId||o?.packDigest!==ai().digest(pack))throw Error('复核不属于本次课包，已保留当前初稿和盲解。请选对应文件。');let v=ai().validateReview(o,pack,req);if(o.verdict!=='revise'&&!v.ok){apiCheck(v);}if(o.verdict==='revise'){let issues=[...(v.issues||[]),...list(o.issues).filter(x=>typeof x==='string'),...list(o.checks).filter(x=>x?.verdict==='revise').map(x=>x.questionId+': '+String(x.reason))];draftBad={draft:pack,issues:issues.slice(0,40)};flow='draft';pack=null;review=null;renderFlow();throw Error('复核未通过。'+issues.slice(0,4).join('；'))}
review=o;draftBad=null;flow='ready';dirty=true;renderFlow();openRoom();msg('已校验返回报告与课程包匹配。是否确由独立模型复核，本站无法认证。')}
function renderFlow(){if(!req)return;clearPrint();setup.hidden=false;const n=safeName(req.course),r=taskReq();setup.replaceChildren(stageMsg,stage);
 const actions=div('v6-actions',button('再存一次教学任务',()=>saveFile(ai().assignment(req),n+'-AI教学任务.md','text/markdown;charset=utf-8')),button('保存任务记录（下次接着做）',()=>saveFile(JSON.stringify(r),n+'-任务记录.json','application/json')),button('重新选择材料',()=>{if(!clean())return;wipe();if(list(window.PutaoCourseInput?.().files).length)showSetup();else{by('v6-restorebox').open=true;msg('请从第一步重新选择课程。')}}));
 stage.replaceChildren(E('div','教学任务 / '+req.course,'v6-kicker'),P('任务和记录含所选原文；下载后请私下保存。只有把任务主动交给外部 AI 时，材料才会离开这台设备。'),actions);
 if(returnButton){returnButton.hidden=false;returnButton.textContent=flow==='ready'?'返回已打开的深度学习包':'继续这次 AI 教学任务';}if(flow==='ready'){stage.append(button('进入已核对学习包',openRoom,'primary'));return}
 const s1=E('section',null,'v6-phase');s1.append(E('h4','01　生成初稿'),P('把「AI 教学任务.md」附在你自己的 AI 对话中，让它按文件要求返回 JSON。文件里已有要求，不用自己编提示词。手机不方便传文件时，也可以复制任务文字。'),copyTask('复制初稿任务',()=>ai().assignment(req)),fileButton('导入 AI 初稿 JSON','v6-draft',checkDraft),pasteGate('或粘贴初稿','v6-draft-txt',checkDraft));
 stage.append(s1);
 if(draftBad){s1.append(P('退回修改：'+list(draftBad.issues).slice(0,5).join('；'),'v6-alert'),button('下载修订任务',()=>saveFile(ai().revisionAssignment(req,draftBad.draft,draftBad.issues),n+'-请修订.md','text/markdown;charset=utf-8')))}
 if(pack){const s2=E('section',null,'v6-phase');s2.append(E('h4','02　换一个新对话复核'),P('建议分两步：先在新对话中只给题目、不让 AI 看答案；再把盲解结果和原答案交给复核者逐题对照。未附盲解也可复核，但不能称为盲解。'),
 button('① 保存无答案盲解任务',()=>saveFile(ai().blindAssignment(req,pack),n+'-盲解任务.md','text/markdown;charset=utf-8'),'secondary','v6-blindtask'),
 copyTask('复制盲解任务',()=>ai().blindAssignment(req,pack)),fileButton('导入盲解 JSON','v6-blind',checkBlind),pasteGate('或粘贴盲解结果','v6-blind-txt',checkBlind),P(blind?'已加入 '+blind.solutions.length+' 道题的盲解记录。':'暂未加入盲解记录。'),
 button('② 保存独立复核任务',()=>saveFile(ai().reviewAssignment(req,pack,blind||undefined),n+'-独立复核.md','text/markdown;charset=utf-8'),'primary','v6-reviewtask'),copyTask('复制复核任务',()=>ai().reviewAssignment(req,pack,blind||undefined)),fileButton('导入复核报告 JSON','v6-review',checkReview),pasteGate('或粘贴复核报告','v6-review-txt',checkReview));stage.append(s2)}
}
function openStudio(){roomOpen=false;setup.hidden=false;by('v6-studiohost').hidden=false;by('v6-studiohost').append(setup);document.body.classList.add('v6-reading');room.hidden=true}
function startSetup(){try{roomOpen=false;panel.append(setup);showSetup()}catch(e){setup.hidden=false;setup.append(stageMsg);showError(e)}}
function archive(){return {format:'putao-study-archive-v1',request:req,pack,review,settings:{examDate:plannerDate,planLevel}}}
function adopt(o){if(!o||o.format!=='putao-study-archive-v1')throw Error('请选择 Putao 深度学习包，或在「接续 AI 任务」中载入任务记录。');const r=checkedRequest(o.request);apiCheck(ai().validate(o.pack,r));apiCheck(ai().validateReview(o.review,o.pack,r));if(o.review?.verdict!=='pass')throw Error('学习包复核结果未通过。');if(!clean())return false;wipe();req=r;pack=o.pack;review=o.review;plannerMin=r.dailyMinutes;plannerDate=validDate(o.settings?.examDate)?o.settings.examDate:dateStr(addDay(now(),7));planLevel=str(o.settings?.planLevel);flow='ready';dirty=false;openRoom()}
function openRoom(){roomOpen=true;by('v6-studiohost').hidden=true;room.hidden=false;document.body.classList.add('v6-reading');returnAnchor=returnAnchor||by('v6-start');returnButton.hidden=false;tab=exam?.state==='active'?'test':'lesson';renderRoom();scroll(by('v6-title'));window.dispatchEvent(new Event('putao:coursepack'))}
function leaveRoom(){if(exam?.state==='active'&&!confirm('返回首页后计时仍会继续。确定暂时离开？'))return;roomOpen=false;room.hidden=true;by('v6-studiohost').hidden=true;document.body.classList.remove('v6-reading');returnButton.hidden=!req;panel.append(setup);if(req)renderFlow();const e=returnAnchor?.offsetParent!==null?returnAnchor:by('v6-return');if(e&&!e.hidden&&e.offsetParent!==null)scroll(e);else{const here=document.querySelector('.workspace section.panel:not([hidden]) h2');if(here)scroll(here)}}
const sourceMap=()=>new Map(req.sources.map(s=>[s.id,s]));
function refs(items){const sm=sourceMap(),nodes=list(items).map(c=>{const s=sm.get(c.sourceId), cite=E('blockquote',c.quote);return div('v6-cite',E('strong',s?.label||c.sourceId),cite)});return det('核对课件原文 · '+nodes.length+' 处',...nodes)}
function ccard(c,i){const node=E('article',null,'v6-sheet'), h=E('h4',c.name);node.id='v6-concept-'+i;node.append(E('p','知识点 '+String(i+1).padStart(2,'0'),'v6-kicker'),h,E('p',c.explain));
 const note=(a,b)=>div('v6-aside',E('strong',a),E('p',b));
 node.append(note('用一个例子理解',c.example),note('容易在哪一步想错',c.pitfall),det('为什么这样安排重点',P(String(c.priority)+' · '+c.basis)),refs(c.citations));return node}
function conceptView(){const l=E('div');l.append(E('h3','从一个概念开始'),P('先读解释和例子，再展开原文核对。重点依据来自这次材料，不等于老师划定的考点。'));
 list(pack.concepts).forEach((c,i)=>l.append(ccard(c,i)));return l}
function graphView(){const el=E('div'), cs=pack.concepts;el.append(E('h3','知识之间怎样相连'),P('点知识点名称可跳回讲义。只展示课程包给出的联系，不把相邻章节当成因果关系。'));const mp=new Map(cs.map((c,i)=>[c.id,{c,i}]));const visit=id=>{tab='lesson';renderRoom();const c=mp.get(id);if(c)scroll(by('v6-concept-'+c.i))};
 if(!pack.links.length)el.append(P('这份材料暂未建立可核对的知识联系。'));
 for(const r of pack.links){const a=mp.get(r.from),b=mp.get(r.to);if(a&&b)el.append(div('v6-edge',button(a.c.name,()=>visit(r.from),'v6-chip'),E('span',r.relation+' →'),button(b.c.name,()=>visit(r.to),'v6-chip')))}
 return el}
function solution(q){const s=E('div',null,'v6-solution');s.append(E('h5','参考答案'),E('p',q.answer),E('h5','解题过程'),bullets(q.steps,true),E('h5','怎样给分'),bullets(q.rubric.map(r=>r.criterion+'（'+r.points+' 分）')),E('h5','常见误区'),E('p',q.pitfall),refs(q.citations));return s}
function qHeader(q,i){return div('v6-qhead',E('span',String(i+1).padStart(2,'0')+' / '+(labels[q.type]||q.type),'v6-kicker'),E('span',q.level+' · '+sum(q)+' 分','v6-small'))}
function answerSpace(q,tag,saved,change){
 const g=E('fieldset',null,'v6-response');g.append(E('legend',q.type==='choice'?'选择你的答案':'写下解题过程或答题要点'));
 if(q.type==='choice'){q.options.forEach((o,i)=>{const label=E('label',null,'v6-option'),r=inp(tag+'-'+i,'radio');r.name=tag;r.value=String(i);r.checked=saved===o;r.onchange=()=>change(o);label.append(r,E('span',String.fromCharCode(65+i)+'. '+o));g.append(label)})}else{const ta=pid(E('textarea'),tag);ta.rows=3;ta.maxLength=6000;ta.value=saved||'';ta.setAttribute('aria-label','作答：'+q.stem.slice(0,78));ta.oninput=()=>change(ta.value);g.append(ta)}return g}
function setWrong(q,b){dirty=true;if(b){if(!wrong.has(q.id))retries.delete(q.id);wrong.add(q.id);done.delete(q.id)}else{done.add(q.id);wrong.delete(q.id)}}
const causes=[['','未分类'],['concept','概念混淆'],['condition','漏看条件'],['calculation','运算或单位'],['reading','审题或表述'],['memory','记忆不牢'],['other','其他']];
function mistakeEditor(q,i){
 const prev=mistakeNotes.get(q.id)||{kind:'',text:''};
 const kind=chosen('v6-cause-'+i,causes),text=inp('v6-note-'+i,'text',prev.text),box=E('div',null,'v6-aside');
 kind.value=prev.kind;text.maxLength=300;text.placeholder='例如：把“销售量”读成了“需求量”。';text.autocomplete='off';
 const sync=()=>{const current={kind:kind.value,text:text.value.trim()};if(current.kind||current.text)mistakeNotes.set(q.id,current);else mistakeNotes.delete(q.id);dirty=true;};
 kind.onchange=sync;text.oninput=sync;
 box.append(E('strong','这题为什么错？（自己标记）'),div('v6-grid',field('错因分类',kind),field('下次提醒（可不填）',text)));return box;
}
function work(q,i,redo=false){const bucket=redo?retries:practice;let state=bucket.get(q.id);if(!state){state={answer:'',revealed:false,status:''};bucket.set(q.id,state)} const n=E('article',null,'v6-sheet');n.append(qHeader(q,i),E('h4',q.stem));
 const reveal=E('div');const redraw=()=>{reveal.replaceChildren();if(!state.revealed){reveal.append(button('核对这一题',()=>{if(!state.answer.trim())throw Error('先写下答案，再进行核对。');state.revealed=true;if(q.type==='choice'){const correct=state.answer===q.answer;setWrong(q,!correct);state.status=correct?'已自动核对：答对':'已自动核对：答错，加入错题本'}dirty=true;redraw();scroll(reveal)},'secondary'));return}
 if(state.status)reveal.append(P(state.status,'v6-resultmsg'));reveal.append(solution(q));if(q.type!=='choice'){reveal.append(P('主观题与计算过程不自动判分。请按上方评分点自行核对。'),div('v6-actions',button('我能独立答出',()=>{setWrong(q,false);state.status='已自评掌握';redraw()}),button('还需复习',()=>{setWrong(q,true);state.status='已自评加入错题本';redraw()})))}
 reveal.append(button('遮住答案再做',()=>{state.answer='';state.revealed=false;state.status='';n.replaceWith(work(q,i,redo))}))};
 if(redo)n.append(mistakeEditor(q,i));
 n.append(answerSpace(q,'v6-prac-'+i,state.answer,v=>{state.answer=v;state.revealed=false;state.status='';dirty=true;redraw()}),reveal);redraw();return n}
function practiceView(redo=false){const e=E('div');e.append(E('h3',redo?'错题重练':'边练边核对'),P(redo?'选择题答错或自评未掌握的题会到这里。重做正确后移出；不会据此推断整章已掌握。':'先作答再看解析。选择题自动核对，其他题对照评分点自评。'));
 const qs=pack.questions.filter(q=>!redo||wrong.has(q.id));if(!qs.length)e.append(P('暂时没有错题。'));qs.forEach((q,i)=>e.append(work(q,i,redo)));return e}
function orderedConcepts(){let weak=new Set(pack.questions.filter(q=>wrong.has(q.id)).flatMap(q=>q.conceptIds)), mastered=new Set(pack.questions.filter(q=>done.has(q.id)).flatMap(q=>q.conceptIds));return pack.concepts.map((c,i)=>({c,i,weak:weak.has(c.id),master:mastered.has(c.id)})).sort((a,b)=>Number(b.weak)-Number(a.weak)||Number(a.master)-Number(b.master)||a.i-b.i)}
function sprintView(order){
 const n=chosen('v6-sprint-time',[['10','10 分钟'],['20','20 分钟'],['30','30 分钟']]);n.value='30';
 const tasks=E('ol',null,'v6-sprint-items'),note=P('');const show=()=>{
  const t=Number(n.value),a=Math.floor(t*.3),b=Math.floor(t*.5),c=t-a-b;
  const names=order.slice(0,t===10?1:3).map(x=>x.c.name).join('、');
  const qs=pack.questions.map((q,i)=>({q,i})).filter(x=>wrong.has(x.q.id)).slice(0,t===10?1:2);
  note.textContent=qs.length?'先做你已经错过的题；下列顺序不代表老师划重点。':'目前没有可用错题，先回忆课包的基础概念。不据此假设你掌握了或没掌握。';
  const labels=[
   a+' 分钟｜遮住讲义，口头说明 '+names+' 的定义和一个适用条件。',
   b+' 分钟｜'+(qs.length?'不看答案重做第 '+qs.map(x=>x.i+1).join('、')+' 题，并写出理由。':'从练习挑一道没有练熟的题，先独立作答再核对。'),
   c+' 分钟｜只核对刚才答错的条件、单位或关键词，各写一条提醒。做到这里就停，不临时开启新章节。'
  ];
  tasks.replaceChildren(...labels.map(x=>E('li',x)));
 };n.onchange=show;show();
 return det('考前冲刺清单（10 / 20 / 30 分钟）',field('现在还剩多久',n),note,tasks,button('去重练',()=>{tab=wrong.size?'wrong':'practice';renderRoom();scroll(by('v6-reader-title'))}));
}
function planView(){const e=E('div');e.append(E('h3','到考试前，先复习什么'),P('错题关联知识点排在前面；已答对且没有相关错题的知识点排在后面。以下是本机排程，不预测考试概率。'));
 const date=inp('v6-study-date','date',plannerDate,dateStr(now()),dateStr(addDay(now(),59))), mins=inp('v6-study-min','number',plannerMin,5,240),level=chosen('v6-study-level',[['starter','刚起步'],['steady','已学过'],['strong','准备冲刺']]);level.value=planLevel||'steady';
 e.append(div('v6-grid',field('考试日期',date),field('每天可用分钟',mins),field('当前基础',level)),button('按新条件排程',()=>{if(!date.value||!date.checkValidity()||!mins.checkValidity()||!(+mins.value))throw Error('请检查日期和时间：每天 5–240 分钟，考试日在 60 天范围内。');plannerDate=date.value;plannerMin=+mins.value;planLevel=level.value;markedDates.clear();dirty=true;renderRoom();msg('已按新条件和当前错题调整。')}));
 const days=Math.min(60,Math.max(1,daynum(plannerDate)-daynum(dateStr(now())))),order=orderedConcepts();if(daynum(plannerDate)<=daynum(dateStr(now())))e.append(P('考试日已到或已过：以下仅列出今天的复习安排。'));
 e.append(sprintView(order));
 if(pack.plan.length)e.append(det('出题时建议的任务',...pack.plan.map(x=>P(x.task+'（'+x.minutes+' 分钟） · 验收：'+x.check))));
 const classes=planLevel==='starter'?[.52,.32]:planLevel==='strong'?[.20,.56]:[.34,.45];const L=Math.max(1,Math.floor(plannerMin*classes[0])),T=Math.max(1,Math.floor(plannerMin*classes[1])),R=plannerMin-L-T;
 for(let i=0;i<days;i++){const names=order.filter((_,j)=>j%days===i);if(!names.length&&order.length)names.push(order[i%order.length]);let co=names.map(x=>x.c.name).join('、'),ids=new Set(names.map(x=>x.c.id));let qs=pack.questions.filter(q=>q.conceptIds.some(x=>ids.has(x)));qs.sort((a,b)=>Number(wrong.has(b.id))-Number(wrong.has(a.id)));const date=dateStr(addDay(now(),i));let row=E('article',null,'v6-day');row.append(E('strong',(i===0?'今天 · ':'')+date+'　'+plannerMin+' 分钟'),E('p',co+(names.some(x=>x.weak)?'（含错题重点）':'')),E('p','读讲义 '+L+' 分钟 → '+(qs.length?'做 '+qs.slice(0,2).map(q=>'第 '+(pack.questions.indexOf(q)+1)+' 题').join('、'):'闭卷回忆并举例')+' '+T+' 分钟 → 回看原文订正 '+R+' 分钟。'));
 const ck=inp('v6-planday-'+i,'checkbox');ck.checked=markedDates.has(date);ck.onchange=()=>{ck.checked?markedDates.add(date):markedDates.delete(date);dirty=true};const lab=E('label',null,'v6-sourcepick');lab.append(ck,E('span','已完成这天的任务'));row.append(lab);e.append(row)}return e}
function scoreRows(){return exam.ids.map(id=>pack.questions.find(q=>q.id===id)).filter(Boolean)}
function finish(auto){if(exam?.state!=='active')return;const rem=scoreRows().filter(q=>!String(answers.get(q.id)||'').trim()).length;
 if(!auto&&!confirm('提交本次模拟卷？'+(rem?'还有 '+rem+' 道未答，未答记 0 分。':'提交后不能更改作答。')))return;
 exam.state='done';exam.auto=!!auto;dirty=true;stopTick();for(const q of scoreRows()){const a=answers.get(q.id)||'';if(!a.trim()||q.type==='choice'){const ok=q.type==='choice'&&a===q.answer;setWrong(q,!ok)}}
 if(roomOpen){renderRoom();msg(auto?'时间到，试卷已自动提交。':'已交卷。客观题已核对，主观题请按评分点自评。')}}
function tick(){if(exam?.state!=='active')return;const left=Math.ceil((exam.end-Date.now())/1000);if(left<=0){finish(true);return}const n=by('v6-clock');if(n)n.textContent='剩余 '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')}
function testView(){
 const e=E('div');e.append(E('h3','限时模拟卷'));
 if(!exam){const chosen=pack.questions.map(q=>q.id),w=E('div',null,'v6-picks'),once=inp('v6-exam-min','number',req.minutes,1,360),status=P('');eachChoice();
 function eachChoice(){pack.questions.forEach((q,i)=>{const ck=inp('v6-bank-'+i,'checkbox');ck.checked=true;ck.onchange=()=>{if(ck.checked){if(!chosen.includes(q.id))chosen.push(q.id)}else{let j=chosen.indexOf(q.id);if(j>=0)chosen.splice(j,1)}stats()};const lab=E('label',null,'v6-sourcepick');lab.append(ck,E('span','第 '+(i+1)+' 题 · '+(labels[q.type]||q.type)+' · '+q.level+' · '+sum(q)+' 分'));w.append(lab)});stats()}
 function stats(){status.textContent='已选 '+chosen.length+' 题，共 '+pack.questions.filter(q=>chosen.includes(q.id)).reduce((a,q)=>a+sum(q),0)+' 分。'}
 e.append(P('题量、总分、难度由教学任务确定；也可以从本包缩小范围。计时开始后只显示题面，不显示答案或原文。'),det('选择本场题目',w),status,field('本场时长（分钟）',once),button('开始本次模考',()=>{if(!chosen.length||!once.value||!once.checkValidity())throw Error('至少选一道题，时长为 1–360 分钟。');exam={state:'active',ids:pack.questions.map(q=>q.id).filter(id=>chosen.includes(id)),minutes:+once.value,end:Date.now()+60000*(+once.value),self:Object.create(null)};answers.clear();dirty=true;stopTick();ticks=setInterval(tick,500);renderRoom();tick();scroll(by('v6-reader-title'))},'primary','v6-begin'));return e}
 const qs=scoreRows();if(exam.state==='active'){e.append(pid(E('p','','v6-clock'),'v6-clock'),P(qs.length+' 题 · 共 '+qs.reduce((a,q)=>a+sum(q),0)+' 分。到时自动交卷。要换设备或刷新，请先保存私人进度文件。'));qs.forEach((q,i)=>{const n=E('article',null,'v6-sheet');n.append(qHeader(q,i),E('h4',q.stem),answerSpace(q,'v6-test-'+i,answers.get(q.id),s=>{if(exam.state!=='active'||Date.now()>=exam.end){finish(true);return}answers.set(q.id,s);dirty=true}));e.append(n)});e.append(button('提交试卷',()=>finish(Date.now()>=exam.end),'primary','v6-submit'),button('保存私人进度',saveProgress));return e}
 let objective=0,objMax=0,self=0,subMax=0,pending=0;for(const q of qs){if(q.type==='choice'){objMax+=sum(q);if(answers.get(q.id)===q.answer)objective+=sum(q)}else{subMax+=sum(q);if(!String(answers.get(q.id)||'').trim())continue;const n=exam.self[q.id];if(Number.isInteger(n))self+=n;else pending++}}
 e.append(P('客观自动判分：'+objective+' / '+objMax+'；主观自评：'+self+' / '+subMax+(pending?'（尚有 '+pending+' 题待自评）':'')+'。','v6-resultmsg'));
 for(const [i,q] of qs.entries()){const a=answers.get(q.id)||'',n=E('article',null,'v6-sheet');n.append(qHeader(q,i),E('h4',q.stem),P('我的作答：'+(a||'未答')),solution(q));if(q.type!=='choice'&&a.trim()){const f=inp('v6-self-'+i,'number',Number.isInteger(exam.self[q.id])?exam.self[q.id]:'',0,sum(q));n.append(field('自评分（0–'+sum(q)+' 分）',f),button('记录这题自评',()=>{if(!f.value||!f.checkValidity())throw Error('请按评分点输入 0–'+sum(q)+' 的整数。');exam.self[q.id]=+f.value;setWrong(q,+f.value<sum(q));renderRoom();msg('已记录自评；未得满分的题已进入错题本。')}))}e.append(n)}
 e.append(button('重新组卷',()=>{if(!confirm('重新组卷将清除本场作答和自评分，错题记录会保留。继续？'))return;exam=null;answers.clear();renderRoom()}));return e}
function snapshot(){return {...archive(),progress:{version:1,mistakeNotes:Object.fromEntries(mistakeNotes),practice:Object.fromEntries([...practice].map(([id,s])=>[id,{answer:s.answer,revealed:!!s.revealed}])),retries:Object.fromEntries([...retries].map(([id,s])=>[id,{answer:s.answer,revealed:!!s.revealed}])),wrong:[...wrong],done:[...done],markedDates:[...markedDates],exam:exam?{...exam,answers:Object.fromEntries(answers)}:null,dailyMinutes:plannerMin}}}
function saveProgress(){saveFile(JSON.stringify(snapshot()),safeName(req.course)+'-私人学习进度.json','application/json');msg('已生成私人进度文件，包含课件原文、答案和作答；不要发同学。')}
function restoreProg(o){const p=o.progress;if(!p||p.version!==1)return;const bank=new Map(pack.questions.map(q=>[q.id,q]));const ids=x=>list(x).filter(v=>typeof v==='string'&&bank.has(v));wrong=new Set(ids(p.wrong));done=new Set(ids(p.done).filter(x=>!wrong.has(x)));markedDates=new Set(list(p.markedDates).filter(validDate).slice(0,60));if(Number.isInteger(p.dailyMinutes)&&p.dailyMinutes>=5&&p.dailyMinutes<=240)plannerMin=p.dailyMinutes;
 for(const [id,v] of Object.entries(p.mistakeNotes||{})){if(bank.has(id)&&typeof v?.text==='string'&&causes.some(([k])=>k===v.kind))mistakeNotes.set(id,{kind:v.kind,text:v.text.slice(0,300)});}
 for(const [bucket,fields] of [[practice,p.practice],[retries,p.retries]])for(const [id,v] of Object.entries(fields||{})){const q=bank.get(id);if(!q||typeof v?.answer!=='string'||v.answer.length>6000||(q.type==='choice'&&v.answer&&!q.options.includes(v.answer)))continue;const revealed=!!v.revealed&&!!v.answer.trim();const status=!revealed?'':q.type==='choice'?(v.answer===q.answer?'已自动核对：答对':'已自动核对：答错，加入错题本'):(wrong.has(id)?'已自评加入错题本':done.has(id)?'已自评掌握':'');bucket.set(id,{answer:v.answer,revealed,status})}
 const x=p.exam;if(!x||!['active','done'].includes(x.state)||!Array.isArray(x.ids)||!x.ids.length||x.ids.length>bank.size||new Set(x.ids).size!==x.ids.length||!x.ids.every(v=>bank.has(v))||!Number.isInteger(x.minutes)||x.minutes<1||x.minutes>360||!Number.isSafeInteger(x.end)||x.end<=0||x.end>Date.now()+x.minutes*60000+60000)return;
 exam={state:x.state,end:x.end,minutes:x.minutes,ids:x.ids.slice(),self:Object.create(null),auto:!!x.auto};answers.clear();for(const id of exam.ids){let q=bank.get(id),a=str(x.answers?.[id]).slice(0,6000);if(q.type!=='choice'||q.options.includes(a))answers.set(id,a);const n=x.self?.[id];if(q.type!=='choice'&&Number.isInteger(n)&&n>=0&&n<=sum(q))exam.self[id]=n}
 if(exam.state==='active'){stopTick();ticks=setInterval(tick,500);tab='test';if(exam.end<=Date.now())finish(true)}}
function deliver(kind){const exp=window.PutaoExport;if(typeof exp?.download!=='function')throw Error('导出工具尚未加载。请用「打印 / 存为 PDF」。');const chosen=exam?.ids?scoreRows():pack.questions;return exp.download(kind,pack,req.sources,chosen,{course:req.course,examLabel:exam?.minutes?exam.minutes+' 分钟':req.minutes+' 分钟'})}
function printPart(mode){if(exam?.state==='active')throw Error('先交卷，再导出答案。');clearPrint();const area=pid(E('section'),'v6-print');area.append(E('h1',req.course+' · '+({paper:'模拟试卷（空白）',answers:'参考答案与评分细则',lesson:'复习讲义',sprint:'考前速查页'})[mode]));
 if(mode==='sprint'){
  const short=(x,n)=>{const letters=Array.from(String(x||'').replace(/\s+/gu,' ').trim());return letters.length>n?letters.slice(0,n).join('')+'…':letters.join('')};
  area.classList.add('v6-sprint-print');area.append(P('仅供考前复习，不是考试范围预测，也不代表允许带进考场。高校规定以实际考试要求为准。'));
  const map=sourceMap(), cards=orderedConcepts().slice(0,3).map(({c,weak})=>{
   const article=E('article',null,'v6-sprint-paper-card'),cite=c.citations[0];
   article.append(E('h3',short(c.name,48)+(weak?'（含错题）':'')),P(short(c.explain,115)),P('易错提醒：'+short(c.pitfall,105)),P('原文位置：'+short(map.get(cite?.sourceId)?.label,65)));return article;});
  area.append(...cards);
  const qs=pack.questions.map((q,i)=>({q,i,n:mistakeNotes.get(q.id)})).filter(x=>wrong.has(x.q.id)&&x.n&&(x.n.kind||x.n.text)).slice(0,2);
  if(qs.length)area.append(E('h3','自己记过的错因'),bullets(qs.map(({i,n})=>'第 '+(i+1)+' 题：'+[causes.find(([k])=>k===n.kind)?.[1],short(n.text,90)].filter(Boolean).join('｜'))));
 }else if(mode==='lesson'){pack.concepts.forEach((c,i)=>{const a=ccard(c,i);a.removeAttribute('id');a.querySelectorAll('details').forEach(d=>d.open=true);area.append(a)})}else{const qs=exam?scoreRows():pack.questions;area.append(P(qs.length+' 题　'+qs.reduce((a,q)=>a+sum(q),0)+' 分　'+(exam?.minutes||req.minutes)+' 分钟'));qs.forEach((q,i)=>{const n=E('article');n.append(E('h3',(i+1)+'. '+q.stem+'（'+sum(q)+' 分）'));if(mode==='paper'){if(q.type==='choice')n.append(bullets(q.options.map((s,j)=>String.fromCharCode(65+j)+'. '+s)));else n.append(E('p','作答：','v6-lines'))}else{const so=solution(q);so.querySelectorAll('details').forEach(d=>d.open=true);n.append(so)}area.append(n)})}document.body.append(area);document.body.classList.add('v6-printing');window.print()}
function exportView(){let e=E('div');e.append(E('h3','带走这份学习包'),P('发同学只分享首页。下面的文件都可能包含课程原文、题目或答案，请自行保管。'));
 e.append(div('v6-sheet',E('h4','继续学习'),P('学习包带原文、任务和完整核对记录；私人进度还包含作答、计时与错题。'),div('v6-actions',button('保存完整学习包',()=>saveFile(JSON.stringify(archive()),safeName(req.course)+'-学习包.json','application/json')),button('保存私人进度',saveProgress),button('下载离线复习包',()=>deliver('offline')))));
 e.append(div('v6-sheet',E('h4','打印或另存为 PDF'),P('三份分开导出。空白试卷不会附解析；微信若不显示系统打印，请用电脑浏览器。'),div('v6-actions',button('打印讲义',()=>printPart('lesson')),button('打印空白卷',()=>printPart('paper')),button('打印答案册',()=>printPart('answers')),button('打印考前速查页',()=>printPart('sprint')))));
 e.append(div('v6-sheet',E('h4','可编辑文件'),div('v6-actions',button('讲义 Word',()=>deliver('lesson')),button('空白卷 Word',()=>deliver('paper')),button('答案册 Word',()=>deliver('answers')),button('Anki 卡片',()=>deliver('anki')))));return e}
const tabs=[['lesson','讲义'],['map','知识联系'],['plan','每日安排'],['practice','练习'],['test','模拟卷'],['wrong','错题本'],['export','导出']];
function renderRoom(){if(!req||!pack||!review)return;const head=by('v6-title'),summary=by('v6-reading-meta'),nav=by('v6-tabs');
 head.textContent=pack.title;summary.textContent=req.course+'　/　'+pack.concepts.length+' 个知识点　·　'+pack.questions.length+' 道题　·　'+req.sources.length+' 个原文片段';
 nav.replaceChildren();tabs.forEach(([id,name])=>{const b=button(name+(id==='wrong'&&wrong.size?' ('+wrong.size+')':''),()=>{if(exam?.state==='active'&&id!=='test')return;tab=id;msg('');renderRoom();scroll(by('v6-reader-title'))},'v6-tab','v6-tab-'+id);b.setAttribute('aria-pressed',String(id===tab));b.disabled=exam?.state==='active'&&id!=='test';nav.append(b)});
 const views={lesson:conceptView,map:graphView,plan:planView,practice:()=>practiceView(),wrong:()=>practiceView(true),test:testView,export:exportView};pane.replaceChildren(views[tab]());const h=pane.querySelector('h3');if(h)h.id='v6-reader-title';if(exam?.state==='active')tick();
 if(tab==='lesson'){const g=typeof ai().coverage==='function'?ai().coverage(pack,req):null;if(g){const remaining=list(g.notCited).map(x=>x.label||x.id);pane.prepend(det('材料覆盖 · '+g.cited.length+' / '+req.sources.length+' 段有引文',
 P('引用覆盖不等于教学上的完整覆盖。题目难度：'+list(g.levels).join('、')+'。'),
 remaining.length?div('v6-aside',E('strong','未直接引用的材料段'),bullets(remaining)):P('本任务的每一段材料至少有一处引用。'),
 list(g.notAssessed).length?P('本包未考查的难度层次：'+list(g.notAssessed).join('、')):P('四个难度层次均有题目。')))}
 if(pack.limitations?.length)pane.append(det('本包没有覆盖什么',bullets(pack.limitations)))}
}
function vetProgress(o){if(o.progress==null)return;const p=o.progress;if(p.version!==1||!Array.isArray(p.wrong)||!Array.isArray(p.done))throw Error('进度数据格式不受支持；原学习状态未更改。');const x=p.exam;if(!x)return;const ids=new Set(list(o.pack?.questions).map(q=>q?.id));if(!['active','done'].includes(x.state)||!Array.isArray(x.ids)||!x.ids.length||x.ids.length>ids.size||new Set(x.ids).size!==x.ids.length||!x.ids.every(id=>ids.has(id))||!Number.isInteger(x.minutes)||x.minutes<1||x.minutes>360||!Number.isSafeInteger(x.end)||x.end<=0||x.end>Date.now()+x.minutes*60000+60000)throw Error('存档中的模考截止时间或题号异常，未覆盖原学习状态。')}
function importAny(o){if(o?.format==='putao-ai-receipt-v1')return openReceipt(o);if(o?.format!=='putao-study-archive-v1')throw Error('请选择「任务记录」或含任务和复核报告的「学习包」。单独的初稿请在导回步骤打开。');vetProgress(o);if(adopt(o)===false)return;restoreProg(o);renderRoom();msg(o.progress?'学习包已核验，已恢复可用的本地进度。':'学习包和复核记录已核验。')}
function install(){if(!by('step-3')||!by('step-1')||by('v6-room'))return;
 const oldStart=by('v6-start'),oldArc=by('v6-archive');if(oldStart)oldStart.id='v6-starthost';if(oldArc)oldArc.id='v6-archivehost';
 panel=E('section',null,'v6-gateway');setup=E('section',null,'v6-setup');setup.hidden=true;stage=E('div',null,'v6-stage');stageMsg=P('','v6-feedback');stageMsg.setAttribute('role','status');stageMsg.hidden=true;sourceSummary=P('');choiceBox=E('div',null,'v6-picks');const st=button('配置 AI 教学任务',startSetup,'primary','v6-start');
 panel.append(E('p','深度复习 / 自带 AI','v6-kicker'),E('h3','把这门课变成一套讲义和模拟卷'),P('生成由你选择的 AI 完成，独立复核后回到这里学习。不需要编写提示词。'),st,setup);
 if(oldStart)oldStart.append(panel);else by('step-3').insertBefore(panel,by('step-3').querySelector('.diag'));
 room=pid(E('section',null,'v6-room'),'v6-room');room.hidden=true;const roomHead=E('header',null,'v6-roomhead');
 roomHead.append(E('p','PUTAO　/　我的学习空间','v6-kicker'),pid(E('h2'),'v6-title'),pid(P(''),'v6-reading-meta'),button('回到课程首页',leaveRoom,'secondary','v6-back'));roomNotice=pid(P('','v6-feedback'),'v6-reader-status');roomNotice.hidden=true;roomNotice.setAttribute('role','status');
 const nav=pid(E('nav',null,'v6-tabs'),'v6-tabs');nav.setAttribute('aria-label','深度学习内容');pane=pid(E('div',null,'v6-pane'),'v6-content');room.append(roomHead,nav,roomNotice,pane);const studio=pid(E('div',null,'v6-studiohost'),'v6-studiohost');studio.hidden=true;studio.append(button('返回课程首页',()=>{roomOpen=false;document.body.classList.remove('v6-reading');studio.hidden=true;panel.append(setup);{const here=document.querySelector('.workspace section.panel:not([hidden]) h2');if(here)scroll(here)}}));
 by('main').append(room,studio);const archivePanel=det('已有教学任务或学习包？在这里打开',P('只在本机读取。选择之前下载的任务记录、学习包或私人进度文件；没有课件也能接着学。'),fileButton('选择 Putao 文件','v6-archive',importAny),pasteGate('无法选文件？粘贴完整学习包','v6-archive-txt',importAny));archivePanel.id='v6-restorebox';if(oldArc)oldArc.append(archivePanel);else by('step-1').insertBefore(archivePanel,by('restore-status'));
 returnButton=button('返回已打开的深度学习包',()=>{if(pack&&review)openRoom();else if(req){openStudio();renderFlow();scroll(stage)}},'secondary','v6-return');returnButton.hidden=true;archivePanel.before(returnButton);
 const erase=button('清空深度学习记录',()=>{if(!confirm('清空本页深度学习包、课件副本、作答与计时？已下载的文件不会被删除。'))return;wipe();by('v6-restorebox').open=true;by('v6-home-status').textContent='已清空深度学习记录。本机导入的原始资料未修改。';{const here=document.querySelector('.workspace section.panel:not([hidden]) h2');if(here)scroll(here)}});by('v6-room').append(erase);
 const sharedStatus=pid(P('','v6-feedback'),'v6-home-status');sharedStatus.setAttribute('role','status');archivePanel.append(sharedStatus);
 by('home-link')?.addEventListener('click',e=>{if(!document.body.classList.contains('v6-reading'))return;e.preventDefault();e.stopImmediatePropagation();leaveRoom()},{capture:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});window.addEventListener('focus',tick);window.addEventListener('afterprint',clearPrint);
 window.addEventListener('putao:reset',wipe);window.addEventListener('beforeunload',ev=>{if(dirty||exam?.state==='active'){ev.preventDefault();ev.returnValue=''}});
 window.PutaoCourseUI=Object.freeze({leaveRoom,hasTask:()=>!!req,reset:()=>{if(!clean())return false;wipe();return true},openArchive:importAny,getCurrent:()=>pack&&review?{request:req,pack,review,selected:exam?scoreRows():pack.questions,meta:{course:req.course,examLabel:req.minutes+' 分钟'}}:null});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();
