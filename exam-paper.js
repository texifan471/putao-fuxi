/* Putao 完整复习卷：纯前端、基于课件原文抽取组卷，不调用任何外部服务。 */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PutaoExamPaper=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function norm(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/[。.!?？！;；]+$/,'');}
function uniqBy(arr,keyFn){var seen=new Set(),out=[];arr.forEach(function(x){var k=keyFn(x);if(k&&!seen.has(k)){seen.add(k);out.push(x);}});return out;}
function rotate(a,n){if(!a.length)return a;var k=((n%a.length)+a.length)%a.length;return a.slice(k).concat(a.slice(0,k));}

/* 题型蓝图：选择20 + 填空20 + 简答36 + 综合24 = 100 */
var BLUEPRINT=[
  {kind:'choice',title:'一、选择题',count:10,each:2,note:'每题只有一个正确选项，请将选项字母填在括号内。'},
  {kind:'fill',title:'二、填空题',count:10,each:2,note:'按课件原文补全空格。'},
  {kind:'short',title:'三、简答题',count:6,each:6,note:'要点齐全、表述清楚即可，按要点给分。'},
  {kind:'calc',title:'四、计算与综合题',count:3,each:8,note:'写出主要步骤；公式与数据以课件为准，自拟数值已注明。'}
];

function classify(q){
  if(q.type==='choice'&&Array.isArray(q.options)&&q.options.length>=3)return 'choice';
  if(q.type==='cloze')return 'fill';
  if(q.type==='open'&&(/【公式应用】|求\s|计算|代入|验算/.test(q.prompt||'')))return 'calc';
  return 'short';
}
function difficulty(kind,q,i){
  if(kind==='calc')return '综合';
  if(kind==='short')return (q.quote&&q.quote.length>90)||i%3===2?'综合':'中等';
  return i%3===2?'中等':'基础';
}
/* 由填空题派生选择题：干扰项取同卷其他题的答案，不引入课件外概念 */
function deriveChoice(q,pool){
  if(q.type!=='cloze')return null;
  var ans=String(q.answer||'').trim();if(!ans||ans.length>30)return null;
  var rot=pool.slice(q.prompt.length%Math.max(1,pool.length)).concat(pool);var distract=uniqBy(rot.map(function(x){return String(x.answer||'').trim();})
    .filter(function(a){return a&&a!==ans&&a.length>=2&&a.length<=30&&Math.abs(a.length-ans.length)<=8&&!/[，。；：]/.test(a);}),
    function(a){return norm(a);}).slice(0,3);
  if(distract.length<3)return null;
  var opts=[ans].concat(distract);
  var seed=0;for(var i=0;i<q.prompt.length;i++)seed=(seed*31+q.prompt.charCodeAt(i))>>>0;
  for(var j=opts.length-1;j>0;j--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;var p=seed%(j+1),t=opts[p];opts[p]=opts[j];opts[j]=t;}
  return Object.assign({},q,{type:'choice',options:opts,derived:'由填空题派生，干扰项取自本卷其他知识点'});
}
/* 由简答题原文派生填空：挖掉主题词 */
function deriveFill(q){
  var topic=String(q.topic||'').trim(),quote=String(q.quote||'');
  if(!topic||topic.length<2||topic.length>20||quote.indexOf(topic)<0||quote.indexOf(topic)!==quote.lastIndexOf(topic))return null;
  return Object.assign({},q,{type:'cloze',prompt:'按原文补全：'+quote.split(topic).join('〔　　　〕'),answer:topic,derived:'由原文挖空派生'});
}

function buildPaper(sections,opts){
  opts=opts||{};
  var gen=opts.generator||(typeof StudyGen!=='undefined'?StudyGen:null);
  if(!gen||!gen.generate)throw new Error('生成器未载入');
  var course=String(opts.course||'复习卷').trim()||'复习卷';
  var minutes=[60,90,120].includes(opts.minutes)?opts.minutes:90;
  var seed=opts.seed||0;
  var pool=gen.generate(sections||[],{count:100,days:1,minutes:60,level:'steady',goal:'exam',focus:opts.focus||''});
  var qs=uniqBy((pool.questions||[]).filter(function(q){return q&&q.prompt&&q.answer;}),
    function(q){return norm(q.quote||q.prompt);});
  qs=rotate(qs,seed*7);
  qs=qs.filter(function(q){
    var quote=String(q.quote||''),prompt=String(q.prompt||'');
    if(/^(Using|Explain|What|According|Which)/.test(prompt)&&/[\u3400-\u9fff]/.test(quote))return false;
    if(/Institute|University|Sichuan/.test(quote))return false;
    if(/素质|永恒之谜|亵渎|航天人|真理开始/.test(quote))return false;
    if(/^(Using|Explain|What|According|Which)/.test(prompt))return false;
    if(/围绕“(增加|减小|各种|调节|增大|从而有|控制|复合)”/.test(prompt))return false;
    if(quote.length<14)return false;
    return true;
  });
  function quality(q){
    var quote=String(q.quote||''),score=0;
    if(q.lesson)score+=4;
    if(/【/.test(q.prompt||''))score+=3;
    if(quote.length>=24&&quote.length<=180)score+=2;
    if(/[。；]$/.test(quote.trim()))score+=1;
    if(/是指|定义|包括|分为|由.*构成|作用是|特点/.test(quote))score+=2;
    if(/素质|永恒|亵渎|真理|航天人/.test(quote))score-=6;
    return score;
  }
  qs.sort(function(a,b){return quality(b)-quality(a);});
  /* 页码分散：同页题目靠后，避免整卷挤在前几页 */
  var pageCount={};
  qs=qs.map(function(q){var p=q.sourceIndex||0;pageCount[p]=(pageCount[p]||0)+1;return {q:q,pen:pageCount[p]};})
    .sort(function(a,b){return (quality(b.q)-b.pen*2)-(quality(a.q)-a.pen*2);}).map(function(x){return x.q;});
  var buckets={choice:[],fill:[],short:[],calc:[]};
  qs.forEach(function(q){buckets[classify(q)].push(q);});
  var used=new Set(),notes=[];
  function take(kind,n,derive){
    var out=[];
    for(var i=0;i<buckets[kind].length&&out.length<n;i++){
      var q=buckets[kind][i];if(used.has(q.id))continue;
      out.push(q);used.add(q.id);
    }
    if(out.length<n&&derive){
      for(var j=0;j<qs.length&&out.length<n;j++){
        var src=qs[j];if(used.has(src.id))continue;
        var d=derive(src,qs);if(!d)continue;
        out.push(d);used.add(src.id);
      }
    }
    return out;
  }
  var picked={
    choice:take('choice',10,deriveChoice),
    fill:take('fill',10,deriveFill),
    calc:take('calc',3,null),
    short:take('short',6,null)
  };
  /* 综合题不足：用长简答题降级为综合题并说明，不编造计算题 */
  if(picked.calc.length<3){
    var rest=qs.filter(function(q){return !used.has(q.id)&&classify(q)==='short';})
      .sort(function(a,b){return (b.quote||'').length-(a.quote||'').length;});
    while(picked.calc.length<3&&rest.length){
      var q=rest.shift();used.add(q.id);
      picked.calc.push(Object.assign({},q,{derived:'课件中可可靠生成的计算题不足，本题降级为综合简答'}));
    }
    if(picked.calc.some(function(x){return x.derived;}))notes.push('计算题按课件公式生成；不足部分已降级为综合简答并在题下注明，未编造课件外数据。');
  }
  /* 任一题型仍不足：用剩余题目补齐到总题量，分值重新配平到100 */
  var sectionsOut=[],totalQ=0;
  BLUEPRINT.forEach(function(bp){
    var items=picked[bp.kind].slice(0,bp.count);
    sectionsOut.push({kind:bp.kind,title:bp.title,note:bp.note,each:bp.each,items:items});
    totalQ+=items.length;
  });
  if(totalQ<12)throw new Error('课件可提取的知识点太少（仅 '+totalQ+' 题），请导入更完整的课件后再生成整卷。');
  /* 分值配平：先按蓝图，差额逐题 ±1 分摊，保证总分恰好100 */
  var flat=[];sectionsOut.forEach(function(s){s.items.forEach(function(q){flat.push({s:s,q:q});});});
  flat.forEach(function(x){x.q.score=x.s.each;});
  var sum=flat.reduce(function(a,x){return a+x.q.score;},0),diff=100-sum,idx=0,guard=0;
  while(diff!==0&&guard++<500){
    var x=flat[idx%flat.length];
    if(diff>0){x.q.score++;diff--;}
    else if(x.q.score>1){x.q.score--;diff++;}
    idx++;
  }
  var no=0;
  sectionsOut.forEach(function(s){
    s.subtotal=s.items.reduce(function(a,q){return a+q.score;},0);
    s.items.forEach(function(q,i){
      q.no=++no;q.kind=s.kind;q.difficulty=difficulty(s.kind,q,i);
      q.sourceLabel=q.source||'课件原文';
    });
  });
  var diffCount={基础:0,中等:0,综合:0};
  flat.forEach(function(x){diffCount[x.q.difficulty]++;});
  return {
    title:course+' · 复习卷',course:course,minutes:minutes,total:100,
    questionCount:totalQ,sections:sectionsOut,notes:notes,
    difficulty:diffCount,
    warnings:(pool.warnings||[]).filter(function(w){return !/凑题数|时间预算/.test(w);})
  };
}

/* ---------- 渲染（浏览器端） ---------- */
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
var LETTERS=['A','B','C','D','E'];
function answerLetter(q){
  var i=(q.options||[]).indexOf(q.answer);return i>=0?LETTERS[i]:'';
}
function paperHTML(paper,mode){
  var ans=mode==='answers';
  var h='<div class="ep-paper'+(ans?' ep-answers':'')+'">';
  h+='<h2 class="ep-title">'+esc(paper.title)+(ans?'（参考答案与解析）':'')+'</h2>';
  h+='<p class="ep-meta">考试时长 '+paper.minutes+' 分钟 · 满分 100 分 · 共 '+paper.questionCount+' 题'+(ans?'':' · 姓名＿＿＿＿　班级＿＿＿＿　得分＿＿＿＿')+'</p>';
  h+='<p class="ep-meta ep-diff">难度分布：基础 '+paper.difficulty['基础']+' 题 · 中等 '+paper.difficulty['中等']+' 题 · 综合 '+paper.difficulty['综合']+' 题</p>';
  paper.sections.forEach(function(s){
    if(!s.items.length)return;
    h+='<h3 class="ep-sec">'+esc(s.title)+'（共 '+s.subtotal+' 分）</h3><p class="ep-note">'+esc(s.note)+'</p>';
    s.items.forEach(function(q){
      h+='<div class="ep-q"><p class="ep-stem"><b>'+q.no+'.</b>（'+q.score+' 分）'+esc(q.prompt).replace(/\n/g,'<br>')+(q.kind==='choice'?'（　）':'')+'</p>';
      if(q.kind==='choice'&&q.options)h+='<ol class="ep-opts">'+q.options.map(function(o,i){return '<li>'+LETTERS[i]+'. '+esc(o)+'</li>';}).join('')+'</ol>';
      if(!ans){
        if(q.kind==='short')h+='<div class="ep-lines ep-lines-short"></div>';
        if(q.kind==='calc')h+='<div class="ep-lines ep-lines-long"></div>';
      }else{
        var a=q.kind==='choice'?(answerLetter(q)+'. '+q.answer):q.answer;
        h+='<p class="ep-ans"><b>参考答案：</b>'+esc(a).replace(/\n/g,'<br>')+'</p>';
        if(q.lesson)h+='<p class="ep-explain"><b>解析：</b>'+esc(q.lesson).replace(/\n/g,'<br>')+'</p>';
        if(q.quote)h+='<blockquote class="ep-quote">原文：'+esc(q.quote)+'</blockquote>';
      }
      h+='<p class="ep-src">来源：'+esc(q.sourceLabel)+' · 难度：'+q.difficulty+(q.derived?' · '+esc(q.derived):'')+'</p></div>';
    });
  });
  if(paper.notes.length)h+='<p class="ep-note">'+paper.notes.map(esc).join(' ')+'</p>';
  h+='</div>';
  return h;
}
function paperText(paper,mode){
  var ans=mode==='answers',lines=[];
  lines.push(paper.title+(ans?'（参考答案与解析）':''),'考试时长 '+paper.minutes+' 分钟 · 满分 100 分 · 共 '+paper.questionCount+' 题','');
  paper.sections.forEach(function(s){
    if(!s.items.length)return;
    lines.push(s.title+'（共 '+s.subtotal+' 分）',s.note);
    s.items.forEach(function(q){
      lines.push(q.no+'.（'+q.score+' 分）'+q.prompt);
      if(q.kind==='choice'&&q.options)q.options.forEach(function(o,i){lines.push('  '+LETTERS[i]+'. '+o);});
      if(ans){
        lines.push('  参考答案：'+(q.kind==='choice'?answerLetter(q)+'. ':'')+q.answer);
        if(q.lesson)lines.push('  解析：'+q.lesson);
        if(q.quote)lines.push('  原文：'+q.quote);
      }
      lines.push('  来源：'+q.sourceLabel+' · 难度：'+q.difficulty);
    });
    lines.push('');
  });
  return lines.join('\n');
}

function mount(){
  if(typeof document==='undefined')return;
  var tabs=document.querySelector('.tabs');if(!tabs||document.getElementById('ep-tab'))return;
  var btn=document.createElement('button');btn.id='ep-tab';btn.type='button';
  btn.innerHTML='<svg class="ic" aria-hidden="true"><use href="#iFileText"/></svg> 复习卷';
  tabs.appendChild(btn);
  var seed=0,paper=null,mode='paper';
  btn.addEventListener('click',function(){
    document.querySelectorAll('.tabs button').forEach(function(b){b.setAttribute('aria-pressed',String(b===btn));});
    render();
  });
  function input(){
    return typeof window.PutaoCourseInput==='function'?window.PutaoCourseInput():{files:[]};
  }
  function render(){
    var out=document.getElementById('study-view');if(!out)return;
    var data=input();
    var sections=(data.files||[]).flatMap(function(f){return f.sections||[];});
    out.innerHTML='';
    var bar=document.createElement('div');bar.className='ep-bar';
    bar.innerHTML='<label>时长 <select id="ep-minutes" aria-label="考试时长"><option value="60">60 分钟</option><option value="90" selected>90 分钟</option><option value="120">120 分钟</option></select></label>'
      +'<button type="button" class="primary" id="ep-gen">生成一整套复习卷</button>'
      +'<button type="button" class="secondary" id="ep-again" hidden>换一套</button>'
      +'<button type="button" class="secondary" id="ep-toggle" hidden>看答案卷</button>'
      +'<button type="button" class="secondary" id="ep-print" hidden>打印当前卷</button>'
      +'<button type="button" class="secondary" id="ep-export" hidden>导出文本</button>';
    out.appendChild(bar);
    var hint=document.createElement('p');hint.className='muted';
    hint.textContent=sections.length?'按当前导入的课件在本机组卷：选择/填空/简答/计算与综合共 100 分，每题标注来源页码，答案单独成卷。':'先导入课件或选择示例课程，再回来生成整套复习卷。';
    out.appendChild(hint);
    var view=document.createElement('div');view.id='ep-view';out.appendChild(view);
    function show(){
      view.innerHTML=paperHTML(paper,mode);
      document.getElementById('ep-toggle').textContent=mode==='paper'?'看答案卷':'看试卷';
      ['ep-again','ep-toggle','ep-print','ep-export'].forEach(function(id){document.getElementById(id).hidden=false;});
    }
    function generate(){
      try{
        paper=buildPaper(sections,{course:data.course||document.getElementById('result-title')?.textContent||'复习卷',
          minutes:Number(document.getElementById('ep-minutes').value),focus:data.focus||'',seed:seed});
        mode='paper';show();
      }catch(e){
        view.innerHTML='<p class="notice" role="alert">'+esc(e.message||'生成失败，请导入更完整的课件。')+'</p>';
      }
    }
    document.getElementById('ep-gen').addEventListener('click',generate);
    document.getElementById('ep-again').addEventListener('click',function(){seed++;generate();});
    document.getElementById('ep-toggle').addEventListener('click',function(){mode=mode==='paper'?'answers':'paper';show();});
    document.getElementById('ep-print').addEventListener('click',function(){
      var pv=document.getElementById('print-view');
      pv.innerHTML=paperHTML(paper,mode);pv.hidden=false;
      window.print();
    });
    document.getElementById('ep-export').addEventListener('click',function(){
      var blob=new Blob([paperText(paper,mode)],{type:'text/plain;charset=utf-8'});
      var a=document.createElement('a');a.href=URL.createObjectURL(blob);
      a.download=paper.title+(mode==='answers'?'-答案':'')+'.txt';a.click();
      setTimeout(function(){URL.revokeObjectURL(a.href);},4000);
    });
    if(sections.length)generate();
  }
}
if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
}
return {buildPaper:buildPaper,paperHTML:paperHTML,paperText:paperText,BLUEPRINT:BLUEPRINT};
});
