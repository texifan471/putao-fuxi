'use strict';
/* AGPL-3.0. Browser-local, data-only exports. No fetch except loading the vendored ZIP library. */
(() => {
  const esc = (s) => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/gu,'').replace(/[&<>"']/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const arr = x=>Array.isArray(x)?x:[];
  const figure = c => [c?.sourceId, c?.label, c?.quote].filter(Boolean).join('｜');
  const label = (a,b)=> b ? a+'：'+b : '';
  const rows = (pack,sources=[],chosen,meta={})=>{
    const sourceNames = new Map(arr(sources).map(x=>[x.id,x.label||x.id]));
    const citations = x=> arr(x?.citations).map(c=>'课件出处：'+figure({...c,label:sourceNames.get(c.sourceId)||c.label})).join('\n');
    const qs=arr(chosen??pack.questions), points=q=>arr(q.rubric).reduce((a,r)=>a+(Number.isFinite(r.points)?r.points:0),0), concepts=arr(pack.concepts), title=String(pack.title||meta.course||'课程复习');
    function read(part){
      if(part==='paper')return [
        [title+' · 模拟试卷','title'],[[meta.examLabel,'全卷 '+qs.reduce((n,q)=>n+points(q),0)+' 分','先完成全部题目，再打开独立答案文件。'].filter(Boolean).join('｜'),'note'],
        ...qs.flatMap((q,i)=>[[`${i+1}. ${q.stem}${points(q)>0?'（'+points(q)+' 分）':''}`,'head'],
          ...arr(q.options).map((o,k)=>[(String.fromCharCode(65+k))+'. '+(typeof o==='string'?o:o.text??o.label??''),'normal']),
          ['作答：________________________________________________','normal'],
          ...Array.from({length:q.type==='choice'?0:3},()=>['　　　________________________________________________','normal'])])];
      if(part==='answers')return [
        [title+' · 答案与评分','title'],['含答案，请先完成作答。开放题应按评分项人工核对。','note'],
        ...qs.flatMap((q,i)=>[[`${i+1}. ${q.stem}`,'head'],[label('参考答案',q.answer),'normal'],
          ...arr(q.steps).map((o,k)=>[`${k+1}）${typeof o==='string'?o:o.text??''}`,'normal']),
          ...arr(q.rubric).map(r=>[`评分 · ${r.criterion}（${r.points} 分）`,'normal']),
          [label('易错原因',q.pitfall),'note'],[citations(q),'note']])];
      return [[title+' · 复习讲义','title'],[label('使用提示','按课件出处核对；重点依据不等于老师划定范围。'),'note'],
        ...concepts.flatMap(c=>[[c.name,'head'],[c.explain,'normal'],[label('例子',c.example),'normal'],[label('易错点',c.pitfall),'normal'],[label('关注依据',c.basis),'note'],[citations(c),'note']]),
        ...arr(pack.links).filter(l=>l.relation).flatMap((l,i)=>i===0?[['知识关联','head'],[`${concepts.find(c=>c.id===l.from)?.name||l.from} → ${concepts.find(c=>c.id===l.to)?.name||l.to}：${l.relation}`,'normal']]:[[`${concepts.find(c=>c.id===l.from)?.name||l.from} → ${concepts.find(c=>c.id===l.to)?.name||l.to}：${l.relation}`,'normal']]),
        ...arr(pack.limitations).map(l=>[String(l),'note'])];
    }
    return read;
  };
  const xmlHead='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const wordns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const types='http://schemas.openxmlformats.org/package/2006/content-types';
  const rels='http://schemas.openxmlformats.org/package/2006/relationships';
  function paragraph([s,kind]){
    if(!s)return '';
    const sizes={title:42,head:29,normal:22,note:20};
    const bold=(kind==='title'||kind==='head'), sz=sizes[kind]||22;
    const runs=String(s).split(/\r?\n/u).map((line,i)=>(i?'<w:br/>':'')+`<w:t xml:space="preserve">${esc(line)}</w:t>`).join('');
    return `<w:p><w:pPr>${bold?'<w:keepNext/>':''}<w:spacing w:before="${kind==='head'?200:0}" w:after="130" w:line="310" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="宋体"/>${bold?'<w:b/>':''}<w:sz w:val="${sz}"/><w:color w:val="${kind==='note'?'475569':'172B37'}"/></w:rPr>${runs}</w:r></w:p>`;
  }
  function docx(items,zip){
    const xml=(v)=>zip.strToU8(xmlHead+v);
    return zip.zipSync({
      '[Content_Types].xml':xml(`<Types xmlns="${types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
      '_rels/.rels':xml(`<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="word/document.xml"/></Relationships>`),
      'word/document.xml':xml(`<w:document xmlns:w="${wordns}"><w:body>${items.map(paragraph).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1134" w:bottom="1080" w:left="1134" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`)},{level:6});
  }
  function html(items){
    const tags={title:'h1',head:'h2',normal:'p',note:'aside'};
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;"><title>Putao 离线复习</title><style>body{font:16px/1.75 system-ui,sans-serif;margin:auto;max-width:49rem;padding:1.25rem;color:#173039}h2{margin-top:1.3em;break-after:avoid}p,aside{white-space:pre-wrap;overflow-wrap:anywhere;margin:.5em 0}aside{background:#f3f7f7;padding:.6em;color:#374954}@media print{@page{size:A4;margin:16mm}body{padding:0}}</style></head><body>'+items.map(([s,k])=>s?`<${tags[k]}>${esc(s)}</${tags[k]}>`:'').join('')+'</body></html>';
  }
  function anki(pack,sources){
    const names=new Map(arr(sources).map(x=>[x.id,x.label||x.id]));
    const field=s=>String(s??'').replace(/[\t\r\n\f]+/gu,' ').trim().replace(/^#/u,'＃');
    return '#separator:tab\n#html:false\n#columns:正面\t背面\n'+arr(pack.concepts).map(c=>[
      field('如何理解「'+c.name+'」？'),
      field([c.explain,label('例子',c.example),label('易错点',c.pitfall),...arr(c.citations).map(x=>label('课件出处',figure({...x,label:names.get(x.sourceId)||x.label})))].filter(Boolean).join('；'))
    ].join('\t')).join('\n')+'\n';
  }
  let zipLoading;
  function ziplib(){
    if(window.fflate)return Promise.resolve(window.fflate);
    if(!zipLoading)zipLoading=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='./vendor/fflate/fflate-0.8.2.js';
      s.onload=()=>window.fflate?resolve(window.fflate):reject(new Error('打包组件未加载'));
      s.onerror=()=>{reject(new Error('打包组件未加载，请刷新再试'));zipLoading=null;};document.head.append(s);
    });
    return zipLoading;
  }
  function save(data,filename,type){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));
    a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function download(kind,pack,sources,chosen,meta){
    const read=rows(pack,sources,chosen,meta);
    if(kind==='anki'){save(anki(pack,sources),'Putao-Anki.txt','text/plain;charset=utf-8');return;}
    const zip=await ziplib();
    const map={lesson:'复习讲义',paper:'模拟试卷',answers:'答案与评分'};
    const wordType='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if(Object.hasOwn(map,kind)){save(docx(read(kind),zip),'Putao-'+map[kind]+'.docx',wordType);return;}
    if(kind!=='offline')throw new Error('未知导出格式');
    const files={};
    for(const [key,name] of Object.entries(map)){
      files[name+'.html']=zip.strToU8(html(read(key)));
      files[name+'.docx']=docx(read(key),zip);
    }
    files['Anki.txt']=zip.strToU8(anki(pack,sources));
    files['请先阅读.txt']=zip.strToU8('这是静态离线复习包。解压后可断网阅读和打印，不含在线批改、作答记录或 AI 连接。先打开试卷，做完再打开答案；Anki.txt 请以 Tab 分隔、UTF-8 导入。含课件原文节选，请勿未经授权转发。');
    save(zip.zipSync(files,{level:6}),'Putao-离线复习包.zip','application/zip');
  }
  window.PutaoExport=Object.freeze({download,rows,docx,html,anki});
})();
