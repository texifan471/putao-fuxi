/* RecallForge student adapter: evidence-first, extractive practice. No network or model calls. */
(function(root,factory){
  var api=factory(); if(typeof module==='object' && module.exports) module.exports=api;
  if(root) root.StudyGen=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
var VERSION='2.1.0';
function text(x){return typeof x==='string'?x:'';}
function num(x,def,lo,hi){if(x===''||x==null||!Number.isFinite(+x))return def;return Math.max(lo,Math.min(hi,Math.floor(+x)));}
function squish(s){return s.replace(/\s+/g,' ').trim();}
function key(s){return squish(s.normalize('NFKC')).toLowerCase().replace(/\s+/g,'').replace(/[。.!?？！;；]+$/,'');}
function fingerprint(s){var h=2166136261;for(var i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(36);}
function han(s){return /[\u3400-\u9fff]/.test(s);}
function norm(s){return squish(text(s)).normalize('NFKC').toLowerCase();}
function unique(a){return Array.from(new Set(a));}
var stopEN=new Set(('this that those these their there they then will shall when what also should could would which where because however between through chapter course section students study learning lecture about three first second third common another example important following meaning means defined include includes complex usually using used consists with from therefore during shall should result results figure table under based often must may such more most much than been were have into only can every for and the of how thus after before often several different distinct two any each exercise might what called purpose').split(' '));
var stopZH=new Set(('可以 一个 一种 一般 通常 主要 比较 从而 当中 这个 那个 本文 本章 学生 可能 本节 课程 内容 复习 通过 相关 研究 影响 以下 方法 其中 这些 这种 以及 如果 例如 学习 使用 能够 需要 不同 在于 实现 之间 中的 相应 应当 本次 分为 包括 根据 具有 指的是 总结 知识 课件 重要 特点 作用 练习 称为 对于 结果 因此 从而 自己 所以 分别 是指 意味着 定义 考试 核心 一些 表示 方面 有关 特别 之一 采用 的是 分析 原因 举例 特征 过程 情况 相同 设置 有效 内容 进行 状态 作用 学习 目标 要求').split(' '));
// Words useful for rendering text but too broad to function as stand-alone question answers.
var lowCN=new Set(('示范 方案 部分 情况 步骤 环节 问题 现象 位置 中间 文件 文字 文本 材料 资料 本章 文档 素材 系统 相关 信息 领域 界面 实际 常见 事物 对象 项目 资源 综合 专业 学校 老师 教师 教学 说明 讲义 手册 讲解 课堂 教程 讲课 同学 软件 内容 目的 经验 选择 决定 设计 事情 方式 规则 操作 处理 使用 应用 应对 工作 时长 时间 阶段 组织 过程 结构 环境 日常 阶段 最后 适当 完成 演示 开始 作者 输入 输出 引用 学期 名称 标题 名词 性质 程度 需要 重点 章节 通知 注意 注意事项 示例 答案 题目 类别 等级 水平 简介 背景 知识点 具体 测试 效果 使用者 应用者 任务 操作方法 技术方法 作业').split(' '));
var lowEN=new Set(('demo demonstrations demonstration demoing example examples scheme schemes solution solutions plan plans principle principles method methods mechanism mechanisms thing things work process processes processing system systems subject subjects class classes material materials document documents file files scenario scenarios case cases data figure figures item items paper papers problem problems practice practices approach approaches options techniques factors section passages chapter page slides reading subject textbook objectives learning syllabus course coursework outcome outcomes description descriptions content point points reason reasons today notes note stage stages video videos main information topics topic object subject exercise homework assignment teacher lecturer presentation lectures notice content practice slides details sample samples typical general specific real most some merely whole part aspects component terms question questions term context feature features input output larger smaller explain apply primarily secondary digital analog').split(' '));
function vague(x){
 var t=norm(x);
 return !t||lowCN.has(t)||stopZH.has(t)||lowEN.has(t)||stopEN.has(t)||/^(?:本|该|此|这|那)(?:章节?|课时?|部分|软件|种|次|处|个|里|段|方案|项目|系统|示范|资料|材料|方法|研究|步骤|现象|设备|文档|讲义|规则|说明|内容|操作|案例|任务|实验|说明)$/.test(t)||/^(?:the|a|an|this|that|some|our|your|my|each)\s+(?:[a-z]+\s+)?(?:example|assignment|task|question|slide|part|passage|unit|classroom|homework|section|course|class|presentation|lecturer|demo|demonstration|paragraph|textbook|topic|worksheet|heading|lesson|report|notes|chapter)$/.test(t);
}
function administrative(x){
 return /^(?:[#*_–—>\s]*)(?:(?:温馨提示|联系(?:老师|教师|助教|方式)|课件下载|文档说明|课件来源|演示文稿|教学示范|教学活动安排|课程介绍|本节小结|未经许可|仅供(?:学习|交流|课堂|教学|个人)|供(?:学习|内部|教学|课堂)使用|禁止(?:传播|发布|抄袭|上传)|请勿(?:上传|分享|转载)|讲师(?:简介|联系方式|姓名)?[：:]|主讲(?:人|教师)?[：:]|版权所有|意见反馈|制作人[：:]|授课教师[：:])|(?:本章|本节|本单元|本课程|这份课件)\s*(?:将|旨在|主要介绍|的要求[：:]|的目标[：:]|通过|安排|我们会|我们将|分为以下)|(?:请|需要请|欢迎|感谢)(?:各位|全体)?(?:同学们?|大家|学生|提交|完成|关注|扫码|学习|阅读|参阅|按时|自行下载|保存课件|交作业)|(?:课前|课后|下节课|下周)(?:阅读|预习|复习|自测|小练习|讨论题|思考题|作业|请)|(?:示范|案例演示|思考题|复习题|课堂练习|讨论题|请思考|课堂提问|小组讨论)\s*[：:、])/.test(x)
 || /^(?:(?:in this (?:class|unit|lecture|chapter|course|lesson|module)|today we|welcome to|thank you|assignment due|class schedule|please (?:read|submit|download|email|complete|refer|view|answer|contact|follow|turn in|check)|how to use these slides|lecturer contact|for educational use)\b|(?:homework|instructor|lecturer|teaching assistant|suggested reading|discussion question|question|disclaimer|headings|copyright|learning objectives|presentation title|due date)\s*:)/i.test(x)
 || /^(?:教学方案|内容说明|项目模板|课程材料|课件示例|练习材料|流程示范)\s*[：:]\s*(?:这份|本份|本示范|该示例|这里|下面|请|用于核对|为了测试)/.test(x)
  || /^(?:the (?:course|teacher|lesson|lecturer|lecture|class|instructor|presentation|document|slide)(?:s)? (?:will |is going to |today )|notes\s*[:：]\s*(?:type|write|add|insert|paste|press|enter|fill)\b)/i.test(x)
 || /^(?:此处|这里|下面|以下)?\s*(?:插入|添加|粘贴|替换|填写)\s*(?:图片|课件|正文|文字|说明|标题|内容|备注|链接|视频)[。!！\s]*$/.test(x)
 || /^\s*(?:placeholder|lorem ipsum|insert (?:text|title|image) here|sample content)[.!\s]*$/i.test(x);
}
var RE_HEADER=/^(?:目录|课程目标|学习目标|参考文献|教学目标|作业要求|课后作业|版权声明|谢谢(?:大家)?|Thank you|Contents|References|Bibliography|Copyright|https?:\/\/|www\.|ISBN\b|doi:|第\s*\d+\s*页\s*(?:\/|$)|Slide\s+\d+\s*(?:\/|$))/i;
var RE_JUNK=/(?:https?:\/\/|www\.|ISBN[\s:-]*\d|All rights reserved|版权所有|保留所有权利|如有侵权|禁止转载|仅供内部|@[\w.-]+\.(?:com|edu|cn)\b|_{4,}|\uFFFD{2})/i;
var segmenter=null; try {if(typeof Intl!=='undefined' && Intl.Segmenter)segmenter=new Intl.Segmenter('zh',{granularity:'word'});}catch(e){}
function cleared(s){return s.replace(/^(?:[ \t]*[-•·▪◆●▶◦*][ \t]*|[ \t]*[（(]?(?:\d{1,2}|[一二三四五六七八九十]{1,3})(?:[）)、]|[.．](?!\d))[ \t]*)/,'').trim();}
function formula(s){
 s=s.replace(/^[\u3400-\u9fff]{1,18}[：:\s]*/,'');var a=/^([A-Za-z\u0370-\u03ff\u2100-\u214f][A-Za-z0-9_\u0370-\u03ff\u2070-\u209f'′″.()\[\]|,]{0,27})\s*(=|＝|≈|≡)\s*(.{1,96}?)\s*[。;；]?$/.exec(s.trim());
 if(!a || !/^[A-Za-z0-9\u00aa-\u00ff\u0370-\u03ff\u2070-\u209f\u2100-\u22ff\s.+\-−–*×÷/(){}\[\]^_|′″'%,!√π·°℃]+$/.test(a[3]))return null;
 var rhs=a[3].replace(/\.$/,'').trim();if(!rhs||!/[A-Za-z0-9\u0370-\u03ff\u2100-\u214f]/.test(rhs))return null;
 return {lhs:a[1],rhs:rhs,op:a[2]};
}
function informative(s){if(RE_HEADER.test(s)||RE_JUNK.test(s)||administrative(s))return false;if(formula(s))return true;var cn=(s.match(/[\u3400-\u9fff]/g)||[]).length,en=(s.match(/[A-Za-z\u00C0-\u024F]{2,}/g)||[]).length;return (cn>=8||en>=4||(cn>=3&&en>=2)||((cn>=3||en>=2)&&/\S\s*[=＝≤≥]\s*\S/.test(s))) && s.length<=820 && !/^[\d\s，,.:：;；/()%-]+$/.test(s);}
function splitText(input){
 var lines=[],start=0; function emit(end){var sl=input.slice(start,end).trim();if(sl && sl.length<=820)lines.push(sl); else if(sl){var pcs=sl.match(/[^;；，,]{1,400}(?:[;；，,]|$)/g)||[];for(var j=0;j<pcs.length;j++){if(pcs[j].length>10 && sl.includes(pcs[j]))lines.push(pcs[j].trim());}}}
 for(var i=0;i<input.length;i++){var c=input[i],p=input[i-1],n=input[i+1];var split=c==='\n'||c==='\r'||c==='。'||c==='！'||c==='？'||(/[!?]/.test(c)&&(!n||/\s/.test(n)));
 if(c==='.'&&(!n||/\s/.test(n)) && !/\b(?:e\.g|i\.e|Fig|No|Dr|Prof|vs|Mr|Ms)$/i.test(input.slice(Math.max(start,i-9),i)) && !/\b[A-Z]$/.test(input.slice(Math.max(start,i-3),i)))split=true;
 if(split){var end=(c==='\r'||c==='\n')?i:i+1;while(end<input.length&&/[”」’)]/.test(input[end]))end++;emit(end);i=end>i?end-1:i;start=i+1;}
 } if(start<input.length)emit(input.length);return lines;
}
function tidyTopic(s){return cleared(s).replace(/^(?:在本节中[，,]?|所谓|the term\s+)/i,'').replace(/[\s:：，,；;、。.!?？！]+$/,'').trim();}
function cleanSubject(s,isCN){
 s=tidyTopic(s);if(isCN)s=s.replace(/(?:通常|一般|有时|有时也|往往|通常可|一般可|可以|可|往往可|经常|通常会|会)$/,'').trim();
 if(s.length<2||s.length>(isCN?34:75)||RE_HEADER.test(s)||vague(s)||administrative(s))return '';
 if(/^(?:用来|主要用于|可用于|还应当|接下来|由此可见|由图可知|据此|这段|这个例子|结合上文|该例|既可以|又可以|其主要|其一|其二|二者)/.test(s))return '';
 if(/^(?:is |are |can |should |and |whether |those |there |so |hence |after |before |for example|in this example|as discussed |as previously |as follows|with these )/i.test(s))return '';
 if(isCN&&/[，,；;。!?？！]/.test(s))return '';
 if(!isCN&&s.split(/\s+/).length>9)return '';
 if(isCN&&/^(?:由于|因此|为了|这是|这里|例如|下列|当|如果|常见的有|对应的|我们|你们)$/.test(s))return '';
 if(!isCN&&/^(?:It|This|They|There|These|Those|We|You|He|She|The following)$/i.test(s))return '';
 return s;
}
function structure(q){
 var zh=han(q), s=cleared(squish(q)); var rules=zh?[
 ['definition',/^(.{2,34}?)(?:是指|系指|指的是|是指的|定义为|指由|可定义为|是用于|指在)(.{4,})$/],
 ['list',/^(.{2,34}?)(?:主要包括|通常包括|可分为|分为|分别为|由以下部分组成|包括|包含|分成)(.{4,})$/],
 ['role',/^(.{2,30}?)(?:的作用是|的主要作用是|用于|用来|的功能是)(.{4,})$/],
 ['cause',/^(.{2,30}?)(?:的原因是|的根本原因是|是因为)(.{4,})$/],
 ['definition',/^(.{2,25}?)(?:是一种|是一类|是一个|是指|指的是|是)(.{5,})$/],
 ['relation',/^(.{2,29}?)(?:要求|常用|取决于|依赖于|强调|可以改变|以[^，,。]{2,13}为|能够纠正|有助于|通常设置为|反映|改变|随)(.{4,})$/],
 ['label',/^(.{2,27}?)[：:]\s*(.{5,})$/]
 ]:[
 ['definition',/^(.{2,74}?)\s+(?:is defined as|refers to|means|is called|describes|is a type of|is an?|are)\s+(.{4,})$/i],
 ['list',/^(.{2,74}?)\s+(?:consists? of|includes?|contains?|is composed of|can be divided into)\s+(.{4,})$/i],
 ['role',/^(.{2,70}?)\s+(?:is used to|serves to|enables?|helps?)\s+(.{5,})$/i],
 ['cause',/^(.{2,70}?)\s+(?:is caused by|occurs because|results from)\s+(.{5,})$/i],
 ['relation',/^(.{2,65}?)\s+(?:affects|depends on|is associated with|varies with|determines|increases with|decreases with|differs from|is characterised by|is characterized by)\s+(.{4,})$/i],
 ['label',/^(.{2,55}?):\s*(.{6,})$/]
 ];
 for(var i=0;i<rules.length;i++){var m=rules[i][1].exec(s);if(m){var topic=cleanSubject(m[1],zh);if(topic)return {kind:rules[i][0],topic:topic};}}
 return null;
}
function technicalToken(w){
 return !vague(w)&&(w.length>=3||/^[A-Z][A-Z0-9]{1,10}$/.test(w));
}
function contextualTerms(s){
 // Use suffixes for compact concepts, but cut at verbs and punctuation before ranking.
 var out=[],m,known=/[\u3400-\u9fff]{1,7}(?:敏感性|特异度|自由度|离群值|显著性|因果关系|法定代理|抑制剂|反馈环|调节器|相位裕度|静差系数|系数|模型|定律|理论|方程|矩阵|算子|检验|估计量|分布|样本|中位数|均值|方差|误差|概率|认同感|契约|规则|病变|细胞|算法|常数|成本|表达式)/g;
 while((m=known.exec(s))){
  var v=m[0].split(/(?:从而|因此|依据|称为|当中|当时|通过|根据|导致|说明|表示|描述|判断|体现|属于|包括|反映|选取|使用|影响|比较|检验出|处理|假设|估计|采用|对|较|向|在|与|的|将|和|是|为|或|及|按|这|有|需|用)/).pop();
  v=v.replace(/^(?:若|在|对|该|将|以|用|仅|其)/,'');
  if(v&&technicalToken(v)&&v.length<=13)out.push(v);
 }
 return out;
}
function terms(s){
 var arr=[],z=han(s),m;var named=/[“「《]([^”」》\n]{2,25})[”」》]/g;while((m=named.exec(s)))arr.push(m[1]);
 var digits=/[+-]?\d+(?:\.\d+)?\s*(?:%|％|°C|℃|mmol\/L|mg\/L|kg|km|cm|mm|ml|mL|Hz|MHz|kPa|MPa|秒钟?|分钟|小时|年|倍|种|项|个|天)(?![a-zA-Z])/g;while((m=digits.exec(s)))arr.push(m[0]);
 if(z&&segmenter){var it=segmenter.segment(s);for(var g of it){var w=g.segment;if(g.isWordLike&&/^[\u3400-\u9fff]{2,12}$/.test(w)&&!stopZH.has(w))arr.push(w);}}
 if(z&&!segmenter){var pieces=s.split(/(?:是指|是|的|指|可|应|由|与|和|将|为|，|。|、|在|对|或|中|：|；|包括|通过|因此)/);pieces.forEach(function(w){if(/^[\u3400-\u9fff]{2,9}$/.test(w)&&!stopZH.has(w))arr.push(w);});}
 var words=/\b[A-Za-z][A-Za-z0-9_-]{2,27}\b/g;while((m=words.exec(s)))if(!stopEN.has(m[0].toLowerCase()))arr.push(m[0]);
  return unique(contextualTerms(s).concat(arr)).filter(function(w){return /[a-zA-Z\u3400-\u9fff\d]/.test(w)&&w.length<40&&!vague(w);});
}
function facts(chunks,warnings){
 var chunksSeen=0,charTotal=0,dupes=0,limited=false,out=[];var seen=new Set(),maxChars=3000000,maxUnits=10000,maxChunk=300000;
 for(var i=0;i<Math.min(chunks.length,3000);i++){
  var c=chunks[i];if(!c||!text(c.text).trim())continue;
  var original=c.text, room=maxChars-charTotal;if(room<=0||out.length>=maxUnits){limited=true;break;}
  var buf=original.slice(0,Math.min(room,maxChunk)),cut=buf.length!==original.length;if(cut)limited=true;charTotal+=buf.length;chunksSeen++;
  var src=text(c.label).slice(0,160)||('材料 '+(i+1)); if(!c.label && (c.page||c.slide))src+=' · '+(c.page?'第 '+c.page+' 页':'第 '+c.slide+' 张');
  var lines=splitText(buf),heading=''; if(cut&&lines.length)lines.pop();
  lines.forEach(function(x,j){
   if(out.length>=maxUnits){limited=true;return;}
   var line=cleared(x),compact=squish(line);
   if(!line||!informative(compact)){if(!RE_HEADER.test(compact)&&!RE_JUNK.test(compact)&&!vague(compact)&&!administrative(compact)&&compact.length>=3&&compact.length<=32&&!/[。!?？！]/.test(compact))heading=compact;return;}
   if(!formula(compact)&&/^(?:用于|用来|主要用于|表明|说明了|从而|进而|故而|也可|可以看出|如图所示|例如如下)(?:[^，。]{1,30})/.test(compact)&&!heading)return;
   if(/[?？]$/.test(compact)||/^第\s*[\d一二三四五六七八九十]+\s*[章节目]/.test(compact)&&compact.length<26)return;
   var k=key(compact);if(!k)return;if(seen.has(k)){dupes++;return;}seen.add(k);
   var eq=formula(compact),st=eq?null:structure(compact), ts=terms(compact);
   if(!st&&!ts.length&&!heading&&!eq)return;
   out.push({quote:line,source:src,index:i,order:j,zh:han(compact),st:st,terms:ts,head:heading,eq:eq});
  });
 }
 if(limited||chunks.length>3000)warnings.push('材料较大，本次仅处理限额内的内容；请分章导入，以免遗漏。');
 return {list:out,chunks:chunksSeen,chars:charTotal,dupes:dupes};
}
function chooseTerm(f,df){
 var opts=f.terms.slice(),labels=contextualTerms(squish(f.quote));if(f.st&&f.quote.includes(f.st.topic))opts.unshift(f.st.topic);
 var best='',value=-Infinity;opts.forEach(function(w,i){
  if(vague(w)||!f.quote.includes(w)||w.length>55||!(f.quote.length-w.length>=6)||/^[\s.,，。:：]+$/.test(w))return;
  var freq=df[norm(w)]||1,isCN=han(w);
  var score=(f.st&&w===f.st.topic?15:0)+(isCN?Math.min(w.length,7):Math.min(w.length/2,6))+(freq>1&&freq<12?1.5:0)+(i<2?1:0)+(labels.includes(w)?6:0)+(/^[\-+−]?\d+(?:\.\d+)?\s*[a-zA-Z%％℃\u3400-\u9fff]+$/.test(w)?6:0);
  if(/^第[一二三四五六七八九十\d]+/.test(w)||/^(?:研究|教学|学习|课堂|主讲|本章|这个|学生|汇总|因此|进行|这里|工作)[方案方法文件内容示范资料方式过程过程实验]{1,4}$/.test(w))score-=9;
  if(score>value){best=w;value=score;}
 });return value>=3?best:'';
}
function mayCloze(f,a){
 if(!a||vague(a)||f.quote.indexOf(a)!==f.quote.lastIndexOf(a))return false;
 return !!(f.st&&a===f.st.topic&&(f.st.kind==='definition'||f.st.kind==='label'))||
  /^[\-+−]?\d+(?:\.\d+)?\s*[a-zA-Z%％℃\u3400-\u9fff]+$/.test(a)||
  /[“「《][^”」》]+[”」》]/.test(f.quote)&&['“'+a+'”','「'+a+'」','《'+a+'》'].some(function(q){return f.quote.includes(q);});
}
function openPrompt(f,anchor){
 var t=f.st&&f.st.topic,zh=f.zh,k=f.st&&f.st.kind;
 if(t){if(zh){if(k==='list')return '按课件，'+t+'可以分成哪些部分或类别？请列出原文涉及的要点。';
  if(k==='role')return '根据课件，'+t+'有什么用途或作用？';if(k==='relation')return '根据原文，说明“'+t+'”所涉及的关系或条件。';if(k==='cause')return '课件将“'+t+'”归因于什么？';return '用自己的话解释“'+t+'”，并与课件的表述核对。';}
  if(k==='list')return 'According to the material, what are the components or categories of '+t+'?';
  if(k==='role')return 'What function does the material attribute to '+t+'?';
  if(k==='cause')return 'How does the material explain the cause of '+t+'?';
  if(k==='relation')return 'What relationship or condition does the material describe for '+t+'?';
  return 'Explain '+t.replace(/^(A|An|The) /,function(m){return m.toLowerCase();})+' in your own words. Check your explanation against the source.';}
 if(zh&&/(?:相较|相比|而|比|区别|相同|差异|不同|[，,].*较)/.test(f.quote))return '围绕“'+anchor+'”，复述原文比较的对象和结论。';
 return zh?'围绕“'+anchor+'”，回忆原文的一条要点；答完后核对出处。':'Using “'+anchor+'” as a cue, recall one point from the source, then check it against the passage.';
}
function focusTerms(v){
 var raw=Array.isArray(v)?v.join(' '):text(v);
 return unique(raw.slice(0,280).toLowerCase().split(/[\s,，;；、|/]+/).map(squish).filter(function(x){return x.length>=2;})).slice(0,12);
}
function definitionCore(x){return norm(x).replace(/^(?:is defined as|is an?\b|are|refers to|means|is called|是指|是一种|是一类|是一项|是一个|是|指的是|系指|定义为|指)/,'').replace(/[^\p{Letter}\p{Number}]/gu,'');}
function similar(a,b){
 if(!a||!b)return false;
 if(a===b)return true;
 if(Math.min(a.length,b.length)<5)return false;
 var A=new Set(Array.from({length:a.length-1},function(_,i){return a.slice(i,i+2);}));
 var B=new Set(Array.from({length:b.length-1},function(_,i){return b.slice(i,i+2);}));
 var shared=0;A.forEach(function(x){if(B.has(x))shared++;});
 return shared/Math.max(A.size,B.size)>=.75;
}
function makeChoice(f,fs,i){
 if(!f.st||f.st.kind!=='definition'||!f.quote.startsWith(f.st.topic)||/\n/.test(f.quote))return null;
 var term=f.st.topic,tail=f.quote.slice(term.length).trim();
 if(tail.length<5 || norm(tail).includes(norm(term)) || /(?:又名|又称|也称|也叫|简称|同义|also (?:known|called)|aka\b)/i.test(tail))return null;
 var same=fs.filter(function(g){if(g===f||g.index!==f.index||g.zh!==f.zh||!g.st||g.st.kind!=='definition')return false;
  var t=g.st.topic;if(t===term||norm(f.quote).includes(norm(t))||norm(t).includes(norm(term))||norm(g.quote.slice(t.length)).includes(norm(term)))return false;
  return !/[，。？！;:：]/.test(t) && t.length>=2&&t.length<=Math.max(12,Math.min(60,term.length*3)) && !/(?:又名|又称|也称|也叫|简称|同义|also (?:known|called)|aka\b)/i.test(g.quote.slice(t.length)) && !similar(definitionCore(g.quote.slice(t.length)),definitionCore(tail));
 });
 var distract=unique(same.map(function(g){return g.st.topic;})).slice(0,3);
 if(distract.length<2)return null;
 var opts=[term].concat(distract),seed=parseInt(fingerprint(f.quote),36)>>>0;
 for(var j=opts.length-1;j>0;j--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;var p=seed%(j+1),tmp=opts[p];opts[p]=opts[j];opts[j]=tmp;}
 return {options:opts,answer:term,prompt:(f.zh?'哪一个原文术语可填入空格？\n':'Which term from this passage completes the blank?\n')+'〔　　　〕'+f.quote.slice(term.length)};
}
function richer(f,q,opts){
 const s=f.quote.replace(/[。；.]$/,'').trim();
 const modify=(topic,prompt,answer,lesson)=>Object.assign(q,{topic,prompt,answer,lesson,type:'open',options:[],grading:'self'});
 const monomial=s.replace(/\s/g,'').match(/^f\(x\)[=＝]([1-9]\d?)?[·*×]?x(?:\^([2-8])|([²³⁴⁵⁶⁷⁸]))$/);
 if(monomial&&opts.powerRule){
  const k=Number(monomial[1]||1),n=Number(monomial[2]||monomial[3].normalize('NFKC')),point=2;
  const exp=n===2?'x':'x^'+(n-1),derivative=k*n+exp;
  const val=k*n*point**(n-1);
  return modify('幂函数求导','【公式应用】已知 '+s+'，求 f′(x) 和 x = 2 处的导数，并解释这个值的几何意义。','先求导（2分） f′(x) = '+k+' × '+n+' × x^('+n+'−1) = '+derivative+'。\n再代入（2分） f′(2) = '+k*n+' × 2^'+(n-1)+' = '+val+'。\n几何意义（1分） 曲线在 x = 2 处的切线斜率为 '+val+'。','先乘原指数，再将指数减 1，常数系数保留。x = 2 为自拟条件。');
 }
 const parts=s.match(/^(.{2,18}?)(?:主要包括|通常包括|通常分为|主要分为|通常由|主要由|由|包括|分为)([^，。；]+?)(?:构成|组成)?$/);
 if(parts&&!/[：:，,]/.test(parts[1])&&parts[2].includes('、')){
  const list=parts[2].split(/、/),tail=list.pop();
  const out=list.concat(tail.split(/以及|和|与/));
  if(out.length>=3&&out.length<=10&&out.every(x=>x.length>=1&&x.length<=25)){
   const mid=Math.floor(out.length/2),hole=out[mid];
   return modify(parts[1],'【查漏】请补全“'+parts[1]+'”的类别清单，然后尝试完整复述。\n'+out.map((x,i)=>i===mid?'〔　　　〕':x).join('、'),'缺少「'+hole+'」（2分）。\n完整清单（3分） '+out.join('、')+'。','回想这 '+out.length+' 项之间的区别，根据原文逐项核对。');
  }
 }
 const compare=s.match(/^([^，；]{2,23})(?:时|中)?[，,]([^，,；]{2,42})[；;]([^，；]{2,23})(?:时|中)?[，,]([^，,；]{2,42})$/);
 if(compare&&compare[1]!==compare[3]){
  const [,first,left,second,right]=compare;
  return modify(first+' / '+second,'【对照】分别说明“'+first+'”和“'+second+'”两种情况。','① '+first+'，'+left+'。\n② '+second+'，'+right+'。','先分别回忆两种情形，再核对有没有把结论张冠李戴。');
 }
 const paired=s.match(/^(.{2,24}?)的(作用|功能|目的|原因|意义|原理|优点|特点|条件)是(.{4,140})$/);
 if(paired&&!/[，；：]/.test(paired[1]))return modify(paired[1],paired[1]+'的'+paired[2]+'是什么？请结合课件说明。',paired[3]+'。','先明确题目问的是“'+paired[2]+'”，再核对原文中的限定词。');
 const eq=s.match(/^(?:[\u3400-\u9fff]{1,18}[：:\s]*)?([a-zA-Z])\s*[=＝]\s*([a-zA-Z])\s*([×*·÷/+−-])\s*([a-zA-Z])$/);
 if(eq&&new Set([eq[1],eq[2],eq[4]]).size===3){
  const [,y,a,op,b]=eq,kind='×*·'.includes(op)?0:'÷/'.includes(op)?1:op==='+'?2:3;
  const x=12,z=3,r=[36,4,15,9][kind],sign=['×','÷','+','−'][kind],inv=['÷','×','−','+'][kind];
  const hard=opts.level==='strong'||opts.goal==='exam';
  const relation=y+' = '+a+' '+sign+' '+b,reverse=a+' = '+y+' '+inv+' '+b;
  const sub=x+' '+sign+' '+z+' = '+r,back=r+' '+inv+' '+z+' = '+x;
  return modify(relation,'【公式应用】按 '+relation+'，假设各量单位相容。给定 '+(hard?y+' = '+r:a+' = '+x)+'，'+b+' = '+z+'，求 '+(hard?a:y)+' 并反向验算。',(hard?a+' = '+x:y+' = '+r)+'\n列式（2分） '+(hard?reverse:relation)+'\n代入（2分） '+(hard?back:sub)+'\n验算（1分） '+(hard?sub:back),'先标出待求量。已知 '+b+' 非零时，可由 '+relation+' 反解为 '+reverse+'。用原式回代检查运算方向。练习数值为自拟。');
 }
 const contrast=s.match(/^(.{2,20}?)取决于(.{2,28}?)而不是(.{2,28})$/);
 if(contrast){
  const [,t,a,b]=contrast;
  return modify(t,'【辨析】有人只根据“'+b+'”判断“'+t+'”。这个依据是否充分？请指出应考察的因素。','不充分（1分）。应考察'+a+'（2分），不能把'+b+'当作判断依据（2分）。','判断'+t+'时，注意区分“'+a+'”与“'+b+'”。');
 }
 const cond=s.match(/^(?:若|如果|当)([^，]{3,55}?)时?[，,](?:则|那么)?(.{4,80})$/);
 if(cond&&!/[；]/.test(s))return modify(cond[1],'【条件判断】假设'+cond[1]+'，根据材料可得出什么结论？说明推断的前提。',cond[2]+'（3分）。\n前提（2分） '+cond[1]+'。','先找条件，再判断结论。原文只凭这一句不能保证逆命题成立。');
 if(f.st?.kind==='definition'&&f.zh&&q.type==='open'&&!/不是|并非|并不|而是/.test(s)){
  const t=f.st.topic,body=s.slice(s.indexOf(t)+t.length).replace(/^(?:是指|指的是|定义为|是)/,'');
  if(s.startsWith(t)&&body.length>5&&!body.includes(t)&&!body.startsWith('的'))return modify(t,'【概念辨认】“'+body+'”描述的是哪个概念？指出判断依据。',t+'（2分）。\n依据（3分） '+body+'。','识别“'+t+'”时，抓住定义中的限定条件，再尝试用自己的话复述。');
 }
 return q;
}
function makeQuestions(fs,count,options,focus){
 var df=Object.create(null);fs.forEach(function(f){unique(f.terms.map(norm)).forEach(function(t){df[t]=(df[t]||0)+1;});});
 var buckets=new Map();fs.forEach(function(f){var anchor=f.eq?f.eq.rhs:chooseTerm(f,df);if(!anchor&&!f.st&&!f.head)return;
 var hay=norm(f.quote+' '+f.source+' '+f.head);f.hits=focus.reduce(function(n,k){return n+(hay.includes(k)?1:0);},0);
 var b=buckets.get(f.index)||[];f.anchor=anchor;f.score=f.hits*24+(f.st||f.eq?4:0)+(anchor?2:0)+(f.quote.length>14?2:0)-(f.quote.length>260?3:0);b.push(f);buckets.set(f.index,b);});
 var groups=Array.from(buckets.values());groups.forEach(function(g){g.sort(function(a,b){return b.score-a.score||a.order-b.order;});});
 // Stratify by source segment; when more segments than slots, spread over the whole stack.
 if(focus.length)groups.sort(function(a,b){return b[0].hits-a[0].hits;});
 if(groups.length>count){
  var hit=groups.filter(function(g){return g[0].hits>0;}), rest=groups.filter(function(g){return !g[0].hits;});
  function spread(g,n){return n<=0?[]:g.length<=n?g.slice():Array.from({length:n},function(_,i){return g[n===1?0:Math.round(i*(g.length-1)/(n-1))];});}
  if(hit.length){var hn=Math.min(hit.length,count);groups=spread(hit,hn).concat(spread(rest,count-hn));}else groups=spread(groups,count);
 }
 var ordered=[],level=0;while(ordered.length<count){var moved=false;for(var i=0;i<groups.length&&ordered.length<count;i++){if(groups[i][level]){ordered.push(groups[i][level]);moved=true;}}if(!moved)break;level++;}
 return ordered.map(function(f,i){
   var a=f.anchor||f.head||(f.st&&f.st.topic),topic=f.eq?f.eq.lhs:(f.st&&f.st.topic)||a;
   var lv=options.level==='starter'?'starter':options.level==='strong'?'strong':'steady';
   var open=!f.anchor||(lv==='starter'?i%4===3:lv==='strong'?i%4!==0:i%2===1)||!!(f.st&&f.st.kind==='list'&&lv!=='starter');
   if(!mayCloze(f,a))open=true;
   if(f.eq)open=false;
   var ch=(i%3===0||lv==='starter'&&i%3===1)?makeChoice(f,fs,i):null;
   var qtxt=open?openPrompt(f,a):(f.zh?'按原文补全：':'Complete the source statement: ')+f.quote.split(a).join('〔　　　〕');
   if(f.eq){var off=f.quote.indexOf(f.eq.op)+f.eq.op.length; qtxt='按课件补全公式，不做额外推导：'+f.quote.slice(0,off)+f.quote.slice(off).replace(f.eq.rhs,'〔　　　〕');}
   var id='q'+fingerprint(f.source+'\u241f'+f.quote)+'-'+fingerprint(f.quote+'\u241e'+f.source);
   return richer(f,{id:id,type:ch?'choice':open?'open':'cloze',prompt:ch?ch.prompt:qtxt,answer:ch?ch.answer:open?f.quote:a,source:f.source,quote:f.quote,topic:topic,
     options:ch?ch.options:[],grading:ch?'exact':open?'self':'exact',sourceIndex:f.index,focusMatched:f.hits>0},options);
 });}
function allocate(tasks,qs){
 let spare=0;
 for(const t of tasks){
 const cap=t.questionIds.reduce((sum,id)=>{const q=qs.get(id);return sum+(t.kind==='correct'?3:q.lesson?9:q.type==='open'?5:2)},0);
 if(cap>0&&cap<t.minutes){spare+=t.minutes-cap;t.minutes=cap}
 }
 if(spare)tasks.push({kind:'review',minutes:spare,questionIds:[],title:'机动时间 · 可提前结束，或补充下一章课件'});
 return tasks;
}
function makePlan(questions,opts){
 opts=opts||{};var qs=(Array.isArray(questions)?questions:[]).filter(function(q){return q&&typeof q.id==='string';});
 if(!qs.length)return [];
 var days=num(opts.days,7,1,180),mins=num(opts.minutes,30,1,480),wr=new Set(Array.isArray(opts.wrongIds)?opts.wrongIds:[]);
 var goal=['foundation','balanced','exam'].includes(opts.goal)?opts.goal:'balanced';
 var qmap=new Map(qs.map(function(q){return [q.id,q];})),ids=unique(qs.map(function(q){return q.id;})),wrong=ids.filter(function(id){return wr.has(id);});
 var newIds=ids.filter(function(id){return !wr.has(id);}),introduced=[],seenAt=new Map(),reviewAt=new Map(),result=[];
 var shortSeen=new Set(),shortWrong=0,shortOld=0,tinyReview=false;
 function rotate(a,n){if(!a.length)return [];n=n%a.length;return a.slice(n).concat(a.slice(0,n));}
 function pick(a,n){return unique(a).slice(0,n);}
 function topicLabel(ids){return unique(ids.map(function(id){var q=qmap.get(id);return q?String(q.topic||q.source||'').slice(0,20):'';}).filter(Boolean)).slice(0,2).join('、');}
 function markNew(card,day){introduced.push(card);seenAt.set(card,day);}
 for(var d=1;d<=days;d++){
   var newAvailable=newIds.length>0, rev=wrong.length>0||introduced.length>0;
   var tasks=[];function add(kind,n,title,arr){if(n<=0||!arr.length)return;tasks.push({kind:kind,title:title,minutes:n,questionIds:arr});}
   if(mins<=2){
     // A one-minute session is one brief recall + source check, not a full mock item.
     // Alternate new material with real revisions only when a revision has a chance.
     var useOld=rev&&(!newAvailable||(wrong.length>0&&d===1)||tinyReview);
     var id;
     if(useOld) {
       var untried=wrong.find(function(x){return !shortSeen.has(x);});
       var dueShort=introduced.filter(function(x){var age=d-(seenAt.get(x)||d);return [1,3,7].includes(age);});
       dueShort.sort(function(a,b){return (reviewAt.get(a)||0)-(reviewAt.get(b)||0);});
       var both=unique(dueShort.concat(rotate(introduced,shortOld++),rotate(wrong,shortWrong++)));
       id=untried||both[0];
       tinyReview=false;reviewAt.set(id,d);
     } else {
       id=newIds.shift();markNew(id,d);
       tinyReview=shortSeen.size===0||wrong.length>0&&wrong.some(function(x){return !shortSeen.has(x);})||d%3===0;
     }
     shortSeen.add(id);
     var caption=(useOld?(wr.has(id)?'只重做一道错题':'只回忆一道旧题'):goal==='foundation'?'只记一道题的关键词':'只快速尝试一道题')+'：'+topicLabel([id]);
     if(mins===1)add(useOld?'review':goal==='exam'?'practice':'learn',1,caption+'；用最后约 20 秒核对原文', [id]);
     else {
       add(useOld?'review':goal==='exam'?'practice':'learn',1,caption,[id]);
       add('correct',1,'核对同一道题的出处，记一个遗漏点：'+topicLabel([id]),[id]);
     }
     result.push({day:d,minutes:mins,tasks:allocate(tasks,qmap),goal:goal});
     continue;
   }
   var portion=Math.max(1,Math.round(mins*(wrong.length ? (goal==='exam' ? .35:goal==='foundation' ? .24:.28) : (goal==='exam' ? .22:goal==='foundation' ? .18:.16))));
   var remain=mins-portion;var review=(rev&&remain>=2)?Math.max(1,Math.floor(remain*(newAvailable ? (goal==='exam' ? .48 : goal==='foundation' ? .25 : .35) : (goal==='exam' ? .62 : goal==='foundation' ? .82 : .74)))):0;
   var fresh=remain-review;
   var due=introduced.filter(function(id){var age=d-(seenAt.get(id)||d);return [1,3,7].includes(age)||d-(reviewAt.get(id)||seenAt.get(id)||d)>=7;});
   var reviewCap=Math.max(1,Math.floor(review/2));
   // Reserve some slots for due new material, not just old errors. With one slot,
   // prioritise unseen wrong answers first, then alternate when both pools remain.
   var wPrior=wrong.slice().sort(function(a,b){return (reviewAt.get(a)||0)-(reviewAt.get(b)||0);});
   var reviewSet=[];
   if(review&&due.length&&wPrior.length){
     var nw=reviewCap>1?Math.min(wPrior.length,Math.ceil(reviewCap/2)):(d%2===0&&!wPrior.some(function(x){return !reviewAt.has(x);})?0:1);
     reviewSet=pick(wPrior.slice(0,nw).concat(due,wPrior,rotate(introduced,d-1)),reviewCap);
   }else if(review)reviewSet=pick(wPrior.concat(due,rotate(introduced,d-1)),reviewCap);
   if(review>0&&reviewSet.length){add('review',review,'闭卷重做'+(reviewSet.some(function(id){return wr.has(id);})?'错题／到期题':'前几天的题')+'：'+topicLabel(reviewSet),reviewSet);reviewSet.forEach(function(id){reviewAt.set(id,d);});}
   else {fresh+=review;review=0;}
   var newSet=[];
   if(fresh>0&&newAvailable){
     var capacity=Math.max(1,Math.floor(fresh/(goal==='exam'?2:goal==='foundation'?4:3))),pace=Math.max(1,Math.ceil(newIds.length/(days-d+1)));
     newSet=newIds.splice(0,Math.min(capacity,pace));
     newSet.forEach(function(id){markNew(id,d);});
     if(goal==='exam'){add('practice',fresh,'计时尝试新题，暂不翻资料：'+topicLabel(newSet),newSet);}
     else if(goal==='foundation'&&fresh>=8){var guided=Math.max(1,Math.floor(fresh*.65));add('learn',guided,'回读定义，整理个人术语卡：'+topicLabel(newSet),newSet);add('practice',fresh-guided,'合上材料，用自己的话复述：'+topicLabel(newSet),newSet);}
     else add('learn',fresh,(goal==='foundation'?'先读出处再复述：':'先回忆再查原文：')+topicLabel(newSet),newSet);
   }else if(fresh>0){var cross=pick(rotate(introduced.concat(wrong),d),Math.max(1,Math.floor(fresh/3)));
     add('practice',fresh,'混合自测，先遮住答案：'+topicLabel(cross),cross);}
   var fix=pick((goal==='foundation'?newSet.concat(reviewSet):reviewSet.concat(newSet)).concat(rotate(wrong,d-1),rotate(introduced,d-1)),Math.max(1,Math.floor(portion/2)));
   add('correct',portion,'对照出处订正，标记漏掉的要点'+(fix.length?'：'+topicLabel(fix):''),fix);
   result.push({day:d,minutes:mins,tasks:allocate(tasks,qmap),goal:goal});
 }
 return result;
}
function generate(chunks,opts){
 opts=opts||{};var req=num(opts.count,12,1,100),warnings=[];var ing=facts(Array.isArray(chunks)?chunks:[],warnings);
 var powerRule=ing.list.some(x=>/幂函数求导法则/.test(x.quote)&&x.quote.includes('nx^(n−1)'))&&ing.list.some(x=>x.quote.includes('切线的斜率'));
 var focus=focusTerms(opts.focus);var qs=makeQuestions(ing.list,req,{...opts,powerRule},focus),plan=makePlan(qs,opts);
 if(focus.length&&!ing.list.some(function(f){return f.hits>0;}))warnings.push('资料中没有匹配到填写的重点词，已按完整材料出题。');
 if(!qs.length)warnings.push('没有读到足够完整的知识陈述。请添加有正文的课件、粘贴段落，或先把扫描件转成可选文字。');
 else if(qs.length<req)warnings.push('提取了 '+qs.length+' 个不同的知识点，没有为凑题数添加课外内容。');
 var scheduled=new Set();plan.forEach(function(day){day.tasks.forEach(function(t){t.questionIds.forEach(function(i){scheduled.add(i);});});});
 if(qs.length>scheduled.size)warnings.push('当前时间预算可安排 '+scheduled.size+'/'+qs.length+' 道题；可增加天数或每日时长，其余题仍可在练习中做。');
 return {version:VERSION,questions:qs,plan:plan,warnings:warnings,stats:{sourceCount:ing.chunks,characters:ing.chars,facts:ing.list.length,duplicates:ing.dupes,requested:req,generated:qs.length,focusMatches:qs.filter(function(q){return q.focusMatched;}).length,scheduled:scheduled.size,days:plan.length,minutes:plan.reduce(function(s,d){return s+d.minutes;},0)}};
}
return Object.freeze({version:VERSION,generate:generate,makePlan:makePlan});
});

