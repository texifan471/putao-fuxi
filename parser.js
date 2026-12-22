/* RecallForge universal courseware reader. No document data is sent to any server.
   The only requests this module initiates are fixed, same-origin parser assets. */
(function (win) {
  'use strict';
  const libraryBase = new URL('.', document.currentScript ? document.currentScript.src : location.href);
  const MAX_BYTES = 20 * 1024 * 1024, MAX_TEXT = 500000, MAX_SECTION = 36000;
  const MAX_XML = 8 * 1024 * 1024, MAX_ZIP_XML = 48 * 1024 * 1024;
  const err = m => { throw new Error(m); };
  function asset(path) { return new URL('vendor/' + path,libraryBase).href; }
  let inflater = null, pdfPromise = null, bankPromise = null;
  function loadInflater() {
    if (win.fflate && win.fflate.Inflate) return Promise.resolve(win.fflate);
    if (!inflater) inflater = new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src=asset('fflate/fflate-0.8.2.js');s.onload=()=>win.fflate?.Inflate ? resolve(win.fflate):reject(new Error('未能加载解压组件。'));s.onerror=()=>reject(new Error('解压组件未加载，请刷新重试或粘贴课件文字。'));document.head.appendChild(s);
    }).catch(e=>{inflater=null;throw e;});
    return inflater;
  }
  async function pdfLib() {
    if (!pdfPromise) pdfPromise=import(asset('pdfjs/pdf.min.mjs')).then(lib=>{
      lib.GlobalWorkerOptions.workerSrc=asset('pdfjs/pdf.worker.min.mjs');return lib;
    }).catch(()=>{pdfPromise=null;throw new Error('当前浏览器未能运行 PDF 解析组件。请用最新版系统浏览器打开，或复制课件文字。');});
    return pdfPromise;
  }
  class LocalPdfData {
    async fetch({kind,filename}) {
      if (!['cMapUrl','standardFontDataUrl'].includes(kind) || !/^[\w.-]{1,96}$/.test(filename)) throw new Error('资源不适用');
      if (!bankPromise) bankPromise=Promise.all(['data.json','data.bin'].map(async (f)=>{
        const r=await fetch(asset('pdfjs/'+f),{credentials:'omit',referrerPolicy:'no-referrer'});if (!r.ok) throw new Error('本地字符映射载入失败');
        return f.endsWith('.json')?r.json():r.arrayBuffer();
      })).catch(e=>{bankPromise=null;throw e;});
      const [index,bank]=await bankPromise; const range=Object.prototype.hasOwnProperty.call(index,filename)&&index[filename];
      if (!Array.isArray(range) || range[0]<0 || range[1]<=0 || range[0]+range[1]>bank.byteLength) throw new Error('无此字符映射');
      return new Uint8Array(bank.slice(range[0],range[0]+range[1]));
    }
  }
  function decode(bytes) {
    if(bytes[0]===0xff&&bytes[1]===0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if(bytes[0]===0xfe&&bytes[1]===0xff) return new TextDecoder('utf-16be').decode(bytes);
    try {return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
    catch {try{return new TextDecoder('gb18030',{fatal:true}).decode(bytes);}catch{throw new Error('文字编码无法识别，请另存为 UTF-8 文本或直接粘贴。');}}
  }
  const textClean=s=>String(s||'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,' ').replace(/\r\n?/g,'\n').trim();
  function collect(name){
    const sections=[],warnings=[]; let chars=0,reached=false;
    const warn=(s)=>{if(!warnings.includes(s))warnings.push(s);};
    function add(loc,raw){
      let text=textClean(raw); if (!text) return;
      const overflow=text.length>MAX_TEXT-chars;
      const large=text.length>MAX_SECTION;
      let part=1;
      while(text && chars<MAX_TEXT){
        const n=Math.min(MAX_SECTION,MAX_TEXT-chars);
        let cut=Math.min(n,text.length);
        if(cut<text.length){
          const min=Math.floor(cut*.75);
          const endLine=text.lastIndexOf('\n',cut-1);
          const endSentence=Math.max(text.lastIndexOf('。',cut-1),text.lastIndexOf('. ',cut-1));
          if(endLine>=min)cut=endLine+1;else if(endSentence>=min)cut=endSentence+1;
          if(cut>1 && /[\uD800-\uDBFF]/.test(text[cut-1]))cut--;
        }
        const st=text.slice(0,cut).trim();
        chars+=cut;
        text=text.slice(cut).trimStart();
        if(st)sections.push({label:name+' · '+loc+(large?'（分段 '+part+'）':''),text:st});
        part++;
      }
      if (overflow || text){reached=true;warn('文字较多，已达到单文件 50 万字符上限；请拆分剩余材料重新导入。');}
    }
    return {sections,warnings,warn,add,get full(){return reached||chars>=MAX_TEXT;}};
  }
  function textReader(bytes,out){
    if(bytes.length>3*1024*1024) err('纯文本请小于 3 MB，可按章节拆分。');
    const text=decode(bytes);if(/[\u0000-\u0008\u000b\u000e-\u001f]/.test(text.slice(0,256)))err('这个文件不像纯文本。请上传原格式文件或粘贴可读文字。');
    const lines=text.replace(/\r\n?/g,'\n').split('\n');let part=[],len=0,start=1;
    const flush=(end)=>{if(part.length) out.add(start===end?'第 '+start+' 行':'第 '+start+'–'+end+' 行',part.join('\n'));part=[];len=0;};
    for(let i=0;i<lines.length;i++){let l=lines[i];if(len && (len+l.length>2700 || part.length>=20)){flush(i);start=i+1;if(out.full){out.warn('剩余行未导入，请按章节拆分。');break;}}part.push(l);len+=l.length+1;if(i===lines.length-1)flush(i+1);}
  }
  function u16(v,n){return v.getUint16(n,true)} function u32(v,n){return v.getUint32(n,true)}
  const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0;});
  function crc32(data){let v=0xffffffff;for(const b of data)v=(v>>>8)^crcTable[(v^b)&255];return (v^0xffffffff)>>>0;}
  function zipEntries(data) {
    const v=new DataView(data.buffer,data.byteOffset,data.byteLength); let e=-1;
    for(let p=data.length-22;p>=Math.max(0,data.length-65557);p--)if(u32(v,p)===0x06054b50 && p+22+u16(v,p+20)===data.length){e=p;break;}
    if(e<0)err('未识别到 Office 文件结构。不要只改扩展名，请重新另存为 DOCX/PPTX。');
    if(u16(v,e+4)||u16(v,e+6)||u16(v,e+8)!==u16(v,e+10)) err('不支持分卷 Office 文件。');
    const count=u16(v,e+10),off=u32(v,e+16),clen=u32(v,e+12);
    if(count>12000||off+clen>e)err('文件结构超过浏览器处理范围。请拆分或另存为 PDF。');
    const map=new Map(); let p=off, expanded=0;
    for(let i=0;i<count;i++){
      if(p+46>off+clen||u32(v,p)!==0x02014b50)err('文件目录损坏。');
      const n=u16(v,p+28),x=u16(v,p+30),k=u16(v,p+32);if(p+46+n+x+k>off+clen)err('文件目录不完整。');
      const name=new TextDecoder().decode(data.subarray(p+46,p+46+n));
      if(map.has(name))err('文件含重复条目，请重新另存课件。');
      map.set(name,{n:name,flag:u16(v,p+8),method:u16(v,p+10),crc:u32(v,p+16),cmp:u32(v,p+20),size:u32(v,p+24),offset:u32(v,p+42)});
      p+=46+n+x+k;
    }
    return {map,read:async function(name) {
      const ent=map.get(name);if(!ent)err('缺少课件正文。');const f=ent.offset;
      if(ent.flag&1)err('不支持加密的课件，请先另存为无密码版本。');
      if(ent.size>MAX_XML || expanded+ent.size>MAX_ZIP_XML)err('解压后的课件太大，建议按章节拆分。');
      if(f+30>off||u32(v,f)!==0x04034b50)err('文件正文损坏。');
      const a=f+30+u16(v,f+26)+u16(v,f+28);if(a+ent.cmp>off)err('文件正文不完整。');
      const src=data.subarray(a,a+ent.cmp);let bytes;
      if(ent.method===0){if(src.length!==ent.size)err('文件长度不符。');bytes=src;}
      else if (ent.method===8){
        const fflate=await loadInflater(); let used=0;const buf=new Uint8Array(ent.size);
        const inf=new fflate.Inflate(chunk=>{if(used+chunk.length>ent.size)err('解压长度异常，已停止读取。');buf.set(chunk,used);used+=chunk.length;});
        for(let p=0;p<src.length;p+=1024) inf.push(src.subarray(p,p+1024),p+1024>=src.length);
        if(used!==ent.size)err('课件数据不完整。');bytes=buf;
      }else err('此 Office 压缩方式未支持，请重新另存为 PPTX/DOCX。');
      if(crc32(bytes)!==ent.crc)err('课件校验未通过，请重新下载或复制文件。');
      expanded+=bytes.length;return decode(bytes);
    }};
  }
  function xml(s){
    if(/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(s))err('文件含不受支持的 XML 类型声明。');
    const doc=new DOMParser().parseFromString(s,'application/xml');if(doc.getElementsByTagNameNS('*','parsererror').length)err('课件 XML 无法解析。');
    return doc;
  }
  function nodes(root,name){return Array.from(root.getElementsByTagNameNS('*',name));}
  const WORDML=/^(?:http:\/\/schemas\.openxmlformats\.org\/wordprocessingml\/2006\/main|http:\/\/purl\.oclc\.org\/ooxml\/wordprocessingml\/main)$/;
  const DRAWML=/^(?:http:\/\/schemas\.openxmlformats\.org\/drawingml\/2006\/main|http:\/\/purl\.oclc\.org\/ooxml\/drawingml\/main)$/;
  const OFFICE_COMPAT='http://schemas.openxmlformats.org/markup-compatibility/2006';
  const off=/^(?:0|false|off)$/i;
  const nsMatch=(node,ext)=>(ext==='docx'?WORDML:DRAWML).test(node.namespaceURI||'');
  const first=(node,name,ext)=>Array.from(node.children).find(n=>n.localName===name&&nsMatch(n,ext));
  const attr=(node,name)=>Array.from(node.attributes).find(a=>a.localName===name)?.value;
  function displayBranch(node){
    for(let n=node;n;n=n.parentElement){
      const parent=n.parentElement;
      if(n.namespaceURI!==OFFICE_COMPAT||!parent||parent.localName!=='AlternateContent')continue;
      const selected=Array.from(parent.children).find(x=>x.localName==='Choice')||Array.from(parent.children).find(x=>x.localName==='Fallback');
      if(n!==selected)return false;
    }
    return true;
  }
  function skipWord(node){
    for(let n=node;n;n=n.parentElement) if(nsMatch(n,'docx')&&['del','moveFrom'].includes(n.localName))return true;
    return false;
  }
  const MATH=/^(?:http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/math|http:\/\/purl\.oclc\.org\/ooxml\/officeDocument\/math)$/;
  function renderMath(root){
    let visits=0;
    const stop=()=>{throw Error('unsupported-math');};
    const walk=(n,d)=>{
      if(++visits>3000||d>30)stop();
      if(!MATH.test(n.namespaceURI||''))stop();
      const k=n.localName, cc=Array.from(n.children);
      if(k==='t'){if(cc.length||n.textContent.length>2400)stop();return n.textContent;}
      const val=name=>{let c=cc.filter(x=>x.localName===name&&MATH.test(x.namespaceURI||''));if(c.length!==1)stop();return walk(c[0],d+1);};
      const expected=names=>{if(cc.some(x=>!MATH.test(x.namespaceURI||'')||(!names.includes(x.localName)&&x.localName!==k+'Pr')))stop();};
      if(['r','oMath','num','den','e','sub','sup','deg'].includes(k)){
        let s='';for(const c of cc){
          if(c.localName==='rPr'&&k==='r'&&(MATH.test(c.namespaceURI||'')||WORDML.test(c.namespaceURI||'')||DRAWML.test(c.namespaceURI||''))){
            if(nodes(c,'vanish').length||nodes(c,'webHidden').length)stop();
            continue;
          }
          s+=walk(c,d+1);if(s.length>12000)stop();
        }return s;
      }
      if(k==='f'){
        expected(['num','den']);const type=nodes(n,'type').find(x=>x.parentElement?.parentElement===n);
        if(type&&!['bar','lin'].includes(attr(type,'val')))stop();
        const a=val('num'),b=val('den');if(!a||!b)stop();return '('+a+')/('+b+')';
      }
      if(['sSup','sSub','sSubSup'].includes(k)){
        const sub=k!=='sSup',sup=k!=='sSub';expected(['e',...(sub?['sub']:[]),...(sup?['sup']:[])]);
        const a=val('e'),b=sub?val('sub'):'',c=sup?val('sup'):'';if(!a||(sub&&!b)||(sup&&!c))stop();
        return '('+a+')'+(sub?'_('+b+')':'')+(sup?'^('+c+')':'');
      }
      if(k==='rad'){
        expected(['e','deg']);const a=val('e'),b=cc.some(x=>x.localName==='deg')?val('deg'):'';
        const hide=nodes(n,'degHide').find(x=>x.parentElement?.parentElement===n);
        if(!a||(hide&&!off.test(attr(hide,'val')||'true')&&b))stop();
        return b?'root('+b+', '+a+')':'sqrt('+a+')';
      }
      stop();
    };
    try{const s=walk(root,0);return s.trim()?s:null;}catch{return null;}
  }
  function mathVisible(n,p,ext){
    if(!displayBranch(n))return false;
    for(let a=n.parentElement;a&&a!==p;a=a.parentElement){
      if(nsMatch(a,ext)&&a.localName==='p')return false;
      if(ext==='docx'&&nsMatch(a,ext)){
        if(['del','moveFrom'].includes(a.localName))return false;
        if(a.localName==='r'){const pr=first(a,'rPr',ext);
          if(pr&&['vanish','webHidden'].some(k=>{const x=first(pr,k,ext);return x&&!off.test(attr(x,'val')||'');}))return false;}
      }
    }return true;
  }
  function scriptsText(n,ext){
    const run=n.parentElement, s=n.textContent;
    if(!run||run.localName!=='r'||!nsMatch(run,ext))return s;
    const prop=first(run,'rPr',ext);if(!prop)return s;
    if(ext==='docx'){const v=first(prop,'vertAlign',ext);return v&&attr(v,'val')==='superscript'?'^('+s+')':v&&attr(v,'val')==='subscript'?'_('+s+')':s;}
    const shift=Number(attr(prop,'baseline'));return shift>0?'^('+s+')':shift<0?'_('+s+')':s;
  }
  function mathWarnings(out,stats){
    if(stats.ok)out.warn('提取了 '+stats.ok+' 处可读的 Office 原生公式。分数、根式和上下标为线性转写，请对照原式确认范围、单位与符号。');
    if(stats.bad)out.warn('有 '+stats.bad+' 个段落含暂不能可靠线性转写的复杂公式，已整段跳过，避免将残缺条件用于出题。可转为 PDF 或补录并核对。');
  }
  function paragraph(p,ext,stats){
    if(!displayBranch(p)||(ext==='docx'&&skipWord(p)))return '';
    let line='';
    const memo=new WeakMap();
    for(const n of p.getElementsByTagName('*')){
      const key=n.localName;
      if(key==='oMath'&&MATH.test(n.namespaceURI||'')&&mathVisible(n,p,ext)){
        const formula=renderMath(n);if(formula===null){stats.bad++;return '';}
        stats.ok++;line+=' '+formula+' ';continue;
      }
      if(!['t','br','cr','tab','noBreakHyphen','softHyphen'].includes(key)||!nsMatch(n,ext))continue;
      let ancestor=n.parentElement,skip=!displayBranch(n);
      while(!skip&&ancestor&&ancestor!==p){
        if(nsMatch(ancestor,ext)&&ancestor.localName==='p'){skip=true;break;}
        if(ext==='docx'&&nsMatch(ancestor,ext)){
          if(['del','moveFrom'].includes(ancestor.localName)){skip=true;break;}
          if(ancestor.localName==='r'){
            if(!memo.has(ancestor)){
              const prop=first(ancestor,'rPr',ext);
              const hide=!!prop&&['vanish','webHidden'].some(k=>{const x=first(prop,k,ext);return x&&!off.test(attr(x,'val')||'');});
              memo.set(ancestor,hide);
            }
            if(memo.get(ancestor)){skip=true;break;}
          }
        }
        ancestor=ancestor.parentElement;
      }
      if(skip)continue;
      if(key==='t')line+=scriptsText(n,ext);
      else if(key==='tab')line+='\t';
      else if(key==='noBreakHyphen')line+='‑';
      else if(key!=='softHyphen')line+='\n';
    }
    return textClean(line);
  }
  function tableRows(root,ext,stats) {
    const rows=Array.from(root.children).filter(n=>n.localName==='tr'&&nsMatch(n,ext));let ri=0;
    return rows.map(row=>{
      ri++;
      const cells=Array.from(row.children).filter(n=>n.localName==='tc'&&nsMatch(n,ext));
      const text=cells.map(cell=>{
        const pars=nodes(cell,'p').filter(p=>nsMatch(p,ext));
        return pars.map(p=>paragraph(p,ext,stats)).filter(Boolean).join(' / ').replace(/\s*\n\s*/g,' / ');
      });
      return {row:ri,text:text.some(Boolean)?text.join(' │ '):''};
    });
  }
  // Keep physical section identity. Tables preserve row/cell boundaries instead of
  // making neighboring values look like unrelated paragraphs or merging facts.
  function wordBlocks(body,stats){
    const result=[];let tables=0;
    function walk(parent){
      for(const n of parent.children){
        if(!displayBranch(n)||skipWord(n))continue;
        if(nsMatch(n,'docx')&&n.localName==='tbl'){
          const t=++tables;for(const r of tableRows(n,'docx',stats))if(r.text)result.push({loc:'正文表 '+t+' · 第 '+r.row+' 行',text:r.text});
        }else if(nsMatch(n,'docx')&&n.localName==='p'){
          const text=paragraph(n,'docx',stats);
          if(text)result.push({text});
          // Text boxes may contain independent nested paragraphs with displayed text.
          for(const inset of nodes(n,'txbxContent')){
            let near=inset.parentElement;
            while(near&&near.localName!=='p')near=near.parentElement;
            if(near===n&&nsMatch(inset,'docx'))walk(inset);
          }
        }else walk(n);
      }
    }
    walk(body);return {blocks:result,tables};
  }
  function slideLines(doc,stats){
    let lines=[],tableCount=0,skipped=new Set();
    for(const n of doc.getElementsByTagName('*')){
      if(!nsMatch(n,'pptx')||!displayBranch(n))continue;
      if(n.localName==='tbl'){
        ++tableCount;
        for (const p of nodes(n,'p'))skipped.add(p);
        for(const row of tableRows(n,'pptx',stats))if(row.text)lines.push(row.text);
      }else if (n.localName==='p'&&!skipped.has(n)){
        const text=paragraph(n,'pptx',stats);if(text)lines.push(text);
      }
    }
    return {lines,tableCount};
  }
  async function officeReader(bytes,ext,out) {
    const zip=zipEntries(bytes),stats={ok:0,bad:0};if(ext==='docx'){
      const doc=xml(await zip.read('word/document.xml'));
      const body=nodes(doc,'body').find(n=>nsMatch(n,'docx'));if(!body)err('Word 文件缺少正文部分。');
      const words=wordBlocks(body,stats);let parts=[],size=0,start=1,next=1;
      const flush=()=>{
        if(!parts.length)return;
        const end=next-1;
        out.add(start===end?'正文第 '+start+' 段':'正文第 '+start+'–'+end+' 段',parts.join('\n'));parts=[];size=0;start=next;
      };
      for(const item of words.blocks){
        if(out.full){out.warn('剩余段落未导入，请按章节拆分。');break;}
        if(item.loc){flush();out.add(item.loc,item.text);continue;}
        if(size&&(size+item.text.length>2300||parts.length>=8))flush();
        parts.push(item.text);size+=item.text.length;next++;
      }
      if(!out.full)flush();mathWarnings(out,stats);
      out.warn('Word 按正文非空段落或表格行定位；不推测打印页码。隐藏文字、批注、页眉和图片文字不纳入。');
      if(words.tables)out.warn('表格同一行用 │ 分隔单元格；合并单元格及关系请对照原表。');
      return;
    }
    const files=Array.from(zip.map.keys()).filter(n=>/^ppt\/slides\/slide[1-9]\d*\.xml$/.test(n)).sort((a,b)=>Number(a.match(/slide(\d+)\.xml$/)[1])-Number(b.match(/slide(\d+)\.xml$/)[1]));
    if(!files.length)err('未找到 PPTX 幻灯片正文。');
    const hasMain=zip.map.has('ppt/presentation.xml'),hasRel=zip.map.has('ppt/_rels/presentation.xml.rels');
    if(!hasMain||!hasRel)err('演示文稿缺少顺序清单。请用 PowerPoint 或 WPS 重新另存为 PPTX。');
    let order=files.map((path)=>({path,pos:Number(path.match(/slide(\d+)\.xml$/)[1])}));
    if(hasMain){
      const pres=xml(await zip.read('ppt/presentation.xml')),rels=xml(await zip.read('ppt/_rels/presentation.xml.rels'));const byId=new Map(),allowed=new Set(files);
      for(const x of nodes(rels,'Relationship')){
        if ((x.getAttribute('TargetMode')||'').toLowerCase()==='external')continue;
        const t=x.getAttribute('Target')||'',type=x.getAttribute('Type')||'';
        if(/^[a-z][a-z0-9+.-]*:/i.test(t)||t.startsWith('//')||(type&&!type.endsWith('/slide')))continue;
        const target=new URL(t,'https://fixture.invalid/ppt/presentation.xml').pathname.slice(1);
        if(allowed.has(target))byId.set(x.getAttribute('Id'),target);
      }
      const sls=nodes(pres,'sldIdLst');
      const ids=sls[0]?Array.from(sls[0].children).filter(s=>s.localName==='sldId'):[];
      order=ids.map((row,j)=>({path:byId.get(Array.from(row.attributes).find(a=>a.localName==='id'&&/relationships/.test(a.namespaceURI||''))?.value),pos:j+1}));
      const missing=order.filter(s=>!s.path).map(s=>s.pos);
      if(!order.some(s=>s.path))err('演示文稿未提供可读的幻灯片清单，请重新另存为 PPTX。');
      if(missing.length)out.warn('演示顺序中这些位置无法读取，已跳过：'+summarizeNums(missing)+'。');
    }
    let blank=[],hidden=[],tables=0;const top=Math.min(300,order.length);
    for(let i=0;i<top;i++){
      const {path,pos}=order[i];if(!path)continue;
      const doc=xml(await zip.read(path));
      if(off.test(doc.documentElement.getAttribute('show')||'')){hidden.push(pos);continue;}
      const content=slideLines(doc,stats);tables+=content.tableCount;
      if(content.lines.length)out.add('幻灯片 '+pos,content.lines.join('\n'));else blank.push(pos);
      if(out.full){if(i<order.length-1)out.warn('达到文字上限，后续幻灯片未读取。');break;}
    }
    mathWarnings(out,stats);if(hidden.length)out.warn('隐藏幻灯片未纳入：'+summarizeNums(hidden)+'。');
    if(blank.length)out.warn('这些幻灯片没有可提取文字（可能是图片）：'+summarizeNums(blank)+'。');
    if(order.length>top)out.warn('此课件超过 300 张，仅导入前 300 张。');
    if(tables)out.warn('表格同一行用 │ 分隔单元格；合并关系请对照原表。');
    out.warn('仅读取幻灯片可提取文字；图片、批注及演讲者备注不会进入题目。');
  }
  function summarizeNums(list){
    const runs=[];let first=list[0],last=first;
    const add=()=>runs.push(first===last?String(first):first+'–'+last);
    for(let i=1;i<list.length;i++){if(list[i]===last+1)last++;else{add();first=last=list[i];}}
    if(list.length)add();
    return runs.length>10?runs.slice(0,10).join('、')+' 等（共 '+list.length+' 处）':runs.join('、');
  }
  const leadingPunct=/^[，。、：；！？）】》」』,.;:!?%)\]}]/;
  const trailingOpen=/[（【《「『(\[{]$/;
  const han=/[\u2e80-\u9fff]/;
  function pdfText(items,page,pageNumber){
    const rows=[];let row=null,prev=null,pending=false;
    const yTop=Math.max(page.view[1],page.view[3]),yBottom=Math.min(page.view[1],page.view[3]);
    function flush(){
      if(row&&row.text.trim())rows.push({...row,text:textClean(row.text)});
      row=null;prev=null;pending=false;
    }
    for(const item of items){
      if(typeof item.str!=='string')continue;
      const text=item.str.trim();
      if(!text){if(item.str.length)pending=true;if(item.hasEOL)flush();continue;}
      const tf=item.transform||[],x=tf[4],y=tf[5];
      const height=Math.max(Math.abs(item.height||0),Math.hypot(tf[1]||0,tf[3]||0),6);
      const horizontal=Math.abs(tf[1]||0)<Math.max(1,Math.abs(tf[0]||0)*.15) && tf[0]>0 && item.dir!=='ttb' && item.dir!=='rtl';
      if (prev && horizontal&&prev.horizontal && (Math.abs(y-prev.y)>Math.max(2.4,Math.min(height,prev.height)*.58) || x<prev.x-Math.max(2,height*.4)))flush();
      if(!row)row={text:'',x,y,height,right:x,horizontal,wide:false};
      if(prev){
        const gap=x-prev.right,unit=Math.min(height,prev.height);
        const separator=horizontal&&prev.horizontal&&gap>Math.max(14,unit*1.5);
        const c=row.text.slice(-1);
        const distinguish=horizontal&&prev.horizontal&&gap>Math.max(.8,unit*.115);
        if(separator){row.text+=' │ ';row.wide=true;}
        else if(!leadingPunct.test(text)&&!trailingOpen.test(c)&&(pending||/^\s/.test(item.str)||((distinguish||!horizontal||!prev.horizontal)&&!(han.test(c)&&han.test(text[0])))))row.text+=' ';
      }
      row.text+=text;
      row.right=x+Math.max(item.width||0,0);
      prev={x,y,right:row.right,height,horizontal};
      pending=/\s$/.test(item.str);
      if(item.hasEOL)flush();
    }
    flush();
    // Ignore leading/trailing literal page markers, including an isolated number
    // matching this physical page, only in a narrow top/bottom margin.
    const margin=Math.min(50,(yTop-yBottom)*.075);
    const marginal=r=>r.horizontal&&Number.isFinite(r.y)&&(r.y<=yBottom+margin||r.y>=yTop-margin);
    const trimmed=r=>r.text.replace(/^[-–—·\s]+|[-–—·\s]+$/g,'').trim();
    const pagination=/^(?:第\s*\d+\s*页|(?:page|p\.)\s*\d+(?:\s*(?:of|\/)\s*\d+)?)$/i;
    const printedNumber=/^\d{1,5}(?:\s*\/\s*\d{1,5})?$/;
    if(rows.length&&rows.every(r=>marginal(r)&&(pagination.test(trimmed(r))||printedNumber.test(trimmed(r)))))return '';
    const body=rows.filter(r=>!marginal(r)||trimmed(r)!==String(pageNumber)&&!pagination.test(trimmed(r)));
    if(!body.length)return '';
    const right=body.reduce((max,r)=>r.horizontal&&!r.wide?Math.max(r.right,max):max,-Infinity), result=[];
    const enumerated=/^(?:[-•▪◆●▶◦]|[（(]?[一二三四五六七八九十\d]{1,3}[、.）)]|第.{1,6}[章节目]|[A-Za-z][.)]\s)/;
    for(let i=0;i<body.length;i++){
      const prev=body[i-1],cur=body[i];
      const plain=r=>r.text.length>=12 && !r.wide && r.horizontal && !enumerated.test(r.text)&&!/[=≈≡√∑]/.test(r.text);
      const adjacent=prev&&plain(prev)&&plain(cur)&&Math.abs(prev.x-cur.x)<Math.max(3,prev.height*.4)&&prev.right>=right-prev.height*1.5&&prev.y-cur.y>Math.max(3,prev.height*.8)&&prev.y-cur.y<prev.height*1.6&&Math.abs(prev.height-cur.height)<prev.height*.24;
      // Join clearly wrapped same-column lines, never across pages or a table gap.
      if(adjacent&&!/[。！？；：;:?!.)）】]$/.test(prev.text)&&((han.test(prev.text.slice(-1))&&han.test(cur.text[0]))||(/[a-z,]$/.test(prev.text)&&/^[a-z]/.test(cur.text))))result[result.length-1]+=(han.test(prev.text.slice(-1))?'':' ')+cur.text;
      else result.push(cur.text);
    }
    return result.join('\n');
  }
  async function pdfReader(bytes,out){
    if(!new TextDecoder().decode(bytes.subarray(0,1024)).includes('%PDF-'))err('文件不是有效 PDF，请检查扩展名。');
    const lib=await pdfLib(),load=lib.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,useWasm:false,disableFontFace:true,useSystemFonts:false,disableRange:true,disableStream:true,disableAutoFetch:true,useWorkerFetch:false,BinaryDataFactory:LocalPdfData,cMapPacked:true,verbosity:0});
    let timer;
    try{
      await Promise.race([new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('课件较复杂，解析超时；请分章另存后再试。')),95000);}), (async()=>{
        const doc=await load.promise;const top=Math.min(240,doc.numPages),blank=[],damaged=[];
        for(let i=1;i<=top;i++){
          let page;
          try {
            page=await doc.getPage(i);
            const parsed=await page.getTextContent();
            const text=pdfText(parsed.items,page,i);
            if(text.trim())out.add('第 '+i+' 页',text);else blank.push(i);
          }catch(e){
            if(e?.name==='AbortException'||e?.name==='PasswordException')throw e;
            damaged.push(i);
          }finally{if(page)page.cleanup();}
          if(out.full){if(i<doc.numPages)out.warn('达到文字上限，剩余 PDF 页未读取。');break;}
        }
        if(doc.numPages>top)out.warn('此 PDF 超过 240 页，仅导入前 240 页。');
        if(blank.length)out.warn('这些 PDF 页没有可提取的正文：'+summarizeNums(blank)+'。可在下方「在本机识别文字」中选择这些物理页。');
        if(damaged.length)out.warn('这些 PDF 页读取失败，未凭空补全：'+summarizeNums(damaged)+'。');
        if(!out.sections.length && (blank.length||damaged.length))err('没有读到可用于复习的 PDF 正文。'+(blank.length?'无可提取正文页：'+summarizeNums(blank)+'。':'')+(damaged.length?'读取失败页：'+summarizeNums(damaged)+'。':'')+'若是扫描件，请使用下方本机 OCR 并核对文字，或直接粘贴。');
        out.warn('PDF 按物理页定位；多栏、表格、公式与上下标请对照原页。');
      })()]);
    }catch(e){if(e?.name==='PasswordException')err('这个 PDF 受密码保护，请先解锁或粘贴要复习的文字。');throw e;}
    finally{clearTimeout(timer);try{await load.destroy();}catch{}}
  }
  const formats=['txt','md','markdown','pdf','docx','pptx','srt','vtt'];
  async function parse(file) {
    if(!file||typeof file.arrayBuffer!=='function')err('请选择需要复习的课件文件。');
    let name=String(file.name||'课件').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ');
    const ext=name.split('.').pop().toLowerCase();
    if(name.length>108)name=name.slice(0,83)+'…'+name.slice(-24);
    if(!formats.includes(ext))err('暂不支持此格式。请上传 PDF、PPTX、DOCX、TXT 或 Markdown；旧版 PPT/DOC 请另存为新版。');
    if(!file.size)err('这个文件是空的。');if(file.size>MAX_BYTES)err('单个课件最多 20 MB，请按章节拆分。');
    const bytes=new Uint8Array(await file.arrayBuffer());const out=collect(name);
    if(ext==='srt'||ext==='vtt'){
      if(bytes.length>3*1024*1024)err('请分段导入字幕，每份不超过 3 MB。');
      const captions=win.PutaoStudy.subtitles(decode(bytes));
      if(!captions.length)err('没有读到字幕时间轴，请导入 SRT、VTT 文件或粘贴字幕正文。');
      for(const row of captions){if(out.full){out.warn('只读取了前 50 万字符。');break}out.add('字幕 '+row.time,row.text)}
    }else if(ext==='pdf')await pdfReader(bytes,out);else if(['docx','pptx'].includes(ext))await officeReader(bytes,ext,out);else textReader(bytes,out);
    if(!out.sections.length)err('没有读到可用于复习的正文。若为扫描件或图片课件，请做本机文字识别后核对，或粘贴文字。'+out.warnings.filter(x=>x.includes('复杂公式')).join(''));
    return {sections:out.sections,warnings:out.warnings};
  }
  win.RFParser=Object.freeze({parse,maxBytes:MAX_BYTES,accept:formats.map(s=>'.'+s).join(',')});
})(window);
