/* Putao local, opt-in optical character recognition; no network requests for user content. */
(function (w) {
'use strict';
const $=id=>document.getElementById(id), MAX_FILE=20*1024*1024, MAX_PAGES=6, MAX_INPUT_PIXELS=25e6, MAX_RENDER_PIXELS=3.5e6;
const base=new URL('.',document.currentScript?.src||location.href), path=x=>new URL(x,base).href;
const fail=m=>{throw new Error(m)}, safeName=n=>String(n||'未命名材料').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,140);
let libLoad, pdfLoad, reading=false;
function ranges(value){
 const s=String(value??'').trim().replaceAll('，',',').replace(/[–—～]/g,'-');
 if(!s||s.length>80)fail('请填写需要识别的 PDF 物理页码，例如 1 或 2-4,6。');
 const pages=[];
 for(const raw of s.split(',')){const m=raw.trim().match(/^([1-9]\d{0,5})(?:\s*-\s*([1-9]\d{0,5}))?$/);if(!m)fail('页码格式应为 1 或 2-4,6。');const a=+m[1],b=+(m[2]||m[1]);if(b<a||b-a+1>MAX_PAGES)fail('每批限 1–6 页，页码请从小到大写。');for(let i=a;i<=b;i++){if(pages.includes(i))fail('选定页码包含重复页。');pages.push(i);if(pages.length>MAX_PAGES)fail('一批最多识别 6 页。其余页请另选一批。');}}
 return pages.sort((a,b)=>a-b);
}
function guardSize(f){if(!f||typeof f.arrayBuffer!=='function'||!f.size)fail('请选择非空的图片或扫描 PDF。');if(f.size>MAX_FILE)fail('每个文件最多 20 MiB，请降低分辨率或拆分 PDF。');}
function dimensions(data){
 const b=new Uint8Array(data),d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(b.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)&&String.fromCharCode(...b.slice(12,16))==='IHDR')return [d.getUint32(16),d.getUint32(20)];
 if(b.length>4&&b[0]===255&&b[1]===216){for(let n=2;n+3<b.length;){if(b[n++]!==255)break;let m=b[n++];while(m===255&&n<b.length)m=b[n++];if(m===0xd9||m===0xda)break;if(m===0x01||m>=0xd0&&m<=0xd7)continue;if(n+2>b.length)break;let len=d.getUint16(n);if(len<2||n+len>b.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)&&len>=8)return [d.getUint16(n+5),d.getUint16(n+3)];n+=len;}}
 fail('图片需为有效 PNG 或 JPEG；手机 HEIC 可先导出为 JPEG。');
}
function canvasSize(width,height,scale=1){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)fail('页面尺寸无效。');
 const k=Math.min(scale,2400/Math.max(width,height),Math.sqrt(MAX_RENDER_PIXELS/(width*height)));
 return [Math.max(1,Math.floor(width*k)),Math.max(1,Math.floor(height*k)),k];
}
function canvas(width,height){const c=document.createElement('canvas');c.width=width;c.height=height;return c;}
function needLib(){
 if(!libLoad)libLoad=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=path('vendor/ocr/tesseract.min.js');s.onload=()=>w.Tesseract?resolve(w.Tesseract):reject(Error('本地识别组件不完整。'));s.onerror=()=>reject(Error('OCR 组件无法下载，请稍后再试，或使用系统识别后粘贴。'));document.head.append(s);
 }).catch(e=>{libLoad=null;throw e;});return libLoad;
}
async function pdfLib(){if(!pdfLoad)pdfLoad=import(path('vendor/pdfjs/pdf.min.mjs')).then(m=>{m.GlobalWorkerOptions.workerSrc=path('vendor/pdfjs/pdf.worker.min.mjs');return m;}).catch(e=>{pdfLoad=null;throw e});return pdfLoad;}
function race(op,ms,signal){
 return new Promise((resolve,reject)=>{let done=false;const end=(fn,x)=>{if(done)return;done=true;clearTimeout(t);signal?.removeEventListener('abort',abort);fn(x);};const abort=()=>end(reject,Error('识别已取消。'));const t=setTimeout(()=>end(reject,Error('本机识别超时；请裁剪图片、减少页数，或改用系统识别后粘贴。')),ms);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();Promise.resolve(op).then(x=>end(resolve,x),e=>end(reject,e));});
}
async function imageCanvas(file,signal){
 const dims=dimensions(await file.arrayBuffer());if(!dims[0]||!dims[1]||dims[0]*dims[1]>MAX_INPUT_PIXELS||Math.max(...dims)>20000)fail('原图尺寸过大。请将长边缩到 4000 像素左右再选择。');
 const u=URL.createObjectURL(file),img=new Image();
 try{await race(new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(Error('浏览器无法读取这张图片。'));img.src=u;}),20000,signal);
 const [a,b]=canvasSize(img.naturalWidth,img.naturalHeight);const c=canvas(a,b),ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,a,b);ctx.drawImage(img,0,0,a,b);return c;
 }finally{img.removeAttribute('src');URL.revokeObjectURL(u);}
}
async function recognize(file,opt={}){
 guardSize(file);if(location.protocol==='file:')fail('单文件离线版未内嵌 OCR 字库。请在网页版识别，或先用设备识别后粘贴文字。');
 if(opt.ocr!==true)fail('请先确认在本机进行文字识别。');
 const isPDF=/\.pdf$/i.test(file.name), pages=isPDF?ranges(Array.isArray(opt.pages)?opt.pages.join(','):opt.pages??'1'):[1];
 if(!isPDF&&!/\.(?:jpe?g|png)$/i.test(file.name))fail('本地 OCR 支持 PNG、JPEG 和扫描 PDF。');
 if(reading)fail('另一批材料正在识别，请等待或取消。');
 reading=true;let worker,task,img,ended=false,current,canvasNow;
 const signal=opt.signal,notify=s=>{if(!ended&&!signal?.aborted&&typeof opt.onStatus==='function')opt.onStatus(s);},items=[];let pageCount=1;
 try{
 if(isPDF){notify('正在检查 PDF 页数…');const pdf=await race(pdfLib(),25000,signal);task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,enableXfa:false,disableAutoFetch:true,useWasm:false,useWorkerFetch:false,useSystemFonts:false,disableFontFace:true,verbosity:0});current=await race(task.promise,30000,signal);pageCount=current.numPages;if(pages.some(p=>p>pageCount))fail('这份 PDF 共 '+pageCount+' 页，所选页码超出范围。');}
 else img=await imageCanvas(file,signal);
 notify('准备本机中英文 OCR（首次约 10 MB）…');const lib=await race(needLib(),30000,signal);
 const pending=lib.createWorker('chi_sim+eng',1,{workerPath:path('vendor/ocr/worker.min.js'),corePath:path('vendor/ocr/tesseract-core-lstm.js'),langPath:path('vendor/ocr'),workerBlobURL:false,gzip:false,cacheMethod:'none',errorHandler:()=>{}});
 pending.then(x=>{if(ended)x.terminate().catch(()=>{});},()=>{});
 worker=await race(pending,95000,signal);
 for(const i of pages){
  notify('正在本机识别'+(isPDF?'第 '+i+' / '+pageCount+' 页':'图片')+'…');
  let pg;
  try{
   if(isPDF){pg=await race(current.getPage(i),20000,signal);const view=pg.getViewport({scale:1}),[a,b,k]=canvasSize(view.width,view.height,2.6);canvasNow=canvas(a,b);await race(pg.render({canvasContext:canvasNow.getContext('2d'),viewport:pg.getViewport({scale:k}),background:'white'}).promise,35000,signal);}
   else canvasNow=img;
   const {data}=await race(worker.recognize(canvasNow),95000,signal);const t=String(data.text||'').trim();
   if(t.length>24000)fail('单页识别文字超过 2.4 万字符。请按区域裁图后逐份导入。');
   const blob=await race(new Promise((res,rej)=>canvasNow.toBlob(b=>b?res(b):rej(Error('无法准备预览。')),'image/jpeg',.82)),12000,signal);
   items.push({page:i,label:safeName(file.name)+' · '+(isPDF?'第 '+i+' 页':'图 1')+'（OCR 校订）',text:t,preview:blob,confidence:Math.round(Number(data.confidence)||0)});
  }finally{pg?.cleanup();if(canvasNow){canvasNow.width=1;canvasNow.height=1;canvasNow=null;}}
 }
 const warnings=['OCR 仅提取可识别文字，公式、图形、单位、表格次序需对照原页。'];if(isPDF)warnings.push('原件共 '+pageCount+' 页，本批仅处理物理页 '+pages.join('、')+'。');
 return {items,sections:items.map(x=>({label:x.label,text:x.text,page:x.page})),warnings,pages,pageCount};
 }catch(e){if(e?.name==='PasswordException')fail('PDF 已加密，请先解锁。');throw e;}
 finally{ended=true;reading=false;if(img){img.width=1;img.height=1;}try{await worker?.terminate();}catch{}try{await task?.destroy();}catch{}}
}
function mount(){
 const anchor=$('pastebox');if(!anchor||$('pt-ocr'))return;
 const make=(t,s)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;return n;};
 const block=make('details');block.id='pt-ocr';block.hidden=true;block.open=true;block.className='pastebox';block.append(make('summary','图片或扫描 PDF？在本机识别文字'));
 const intro=make('p','中文简体和英文印刷体。首次加载约 10 MB 的识别资源。识别后请对照原件核对数字和公式。');block.append(intro);
 anchor.before(block);
 if(location.protocol==='file:'){block.append(make('p','单文件离线版不含字库。可用设备自带文字识别，核对后粘贴；网页版则可直接识别。'));return;}
 const form=make('div'),pick=make('input');pick.id='pt-ocr-source';pick.type='file';pick.accept='.pdf,.png,.jpg,.jpeg';const lbl=make('label','选取 PNG、JPEG 或扫描 PDF（一次一份）');lbl.htmlFor=pick.id;
 const paging=make('div'),range=make('input');range.id='pt-ocr-pages';range.type='text';range.value='1';range.maxLength=80;const pl=make('label','PDF 物理页码（最多 6 页，例如 1-3,5）');pl.htmlFor=range.id;paging.append(pl,range);paging.hidden=true;
 const row=make('div');row.className='actions';
 const start=make('button','开始本机识别'),stop=make('button','取消识别');for(const b of [start,stop]){b.className='secondary';b.type='button';}stop.hidden=true;row.append(start,stop);
 const status=make('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');const review=make('div');review.id='pt-ocr-review';form.append(lbl,pick,paging,row,status,review);block.append(form);
 let ctrl=null,urls=[],ticket=0;
 const erase=()=>{review.replaceChildren();for(const u of urls)URL.revokeObjectURL(u);urls=[];};
 const enable=busy=>{start.disabled=busy||!pick.files?.length;pick.disabled=busy;range.disabled=busy;stop.hidden=!busy;};enable(false);
 function reset(){ticket++;ctrl?.abort();erase();pick.value='';range.value='1';paging.hidden=true;status.textContent='';enable(false);block.open=true;}
 w.addEventListener('putao:clear-ocr',reset);
 pick.onchange=()=>{erase();status.textContent='';paging.hidden=!/\.pdf$/i.test(pick.files[0]?.name||'');enable(false);};
 range.oninput=()=>{erase();status.textContent='';};
 stop.onclick=()=>{ctrl?.abort();};
 start.onclick=async()=>{
  if(ctrl)return;const f=pick.files[0];if(!f)return;const run=++ticket;erase();ctrl=new AbortController();enable(true);
  try{
   const result=await recognize(f,{ocr:true,pages:range.value,signal:ctrl.signal,onStatus:s=>{if(run===ticket)status.textContent=s;}});
   if(run!==ticket)return;const fields=[];
   review.append(make('p','请逐页对照预览，修正错字、数字和上下标。表格结构与图中的关系不会自动还原，需要时请写成文字。未点击确认前不会用于出题。'));
   for(const item of result.items){
    const box=make('details'),sum=make('summary','对照预览 · '+item.label);box.append(sum);const image=make('img'),url=URL.createObjectURL(item.preview);urls.push(url);image.src=url;image.alt=item.label+' 原图预览';image.width=320;image.className='pt-ocr-preview';box.append(image);review.append(box);
    const input=make('textarea');input.id='pt-ocr-text-'+item.page;input.rows=5;input.maxLength=24000;input.value=item.text;let lab=make('label',item.label+(item.confidence<65?' · 低置信度，请重点核对':''));lab.htmlFor=input.id;review.append(lab,input);fields.push([item,input]);
   }
   const add=make('button','已对照原件，加入复习材料');add.className='primary';add.type='button';review.append(add);
   add.onclick=()=>{const sections=[];for(const [item,input] of fields){let text=input.value.trim();if(text.length<16){status.textContent='第 '+item.page+' 页不足 16 个字符，请补录完整知识点或重新选择页码。';input.focus();return;}sections.push({label:item.label,text,page:item.page});}
    const name=safeName(f.name)+'（OCR '+result.pages.join(',')+'）';const sourceKey='ocr:'+safeName(f.name)+':'+f.size+':'+f.lastModified;const detail={name,sourceKey,key:sourceKey+':'+result.pages.join(','),sections,warnings:[...result.warnings,'已由使用者对照原件确认。'],added:false};
    w.dispatchEvent(new CustomEvent('putao:reviewed-material',{detail}));if(!detail.added){status.textContent=detail.error||'尚未加入材料。请重试，或将校正文字复制到下方粘贴框。';return;}
    erase();status.textContent='已加入 '+sections.length+' 页校订材料。'+(result.pageCount>result.pages.length?' 要识别其他页，请修改页码后再选「开始本机识别」。':'');};
   status.textContent=result.warnings.join(' ');
  }catch(e){if(run===ticket)status.textContent=String(e?.message||'无法识别该文件。请检查网络或复制文字。');}
  finally{ctrl=null;if(run===ticket)enable(false);}
 };
 block.hidden=document.querySelector('[data-mode=photo]')?.getAttribute('aria-pressed')!=='true';
}
w.PutaoImport=Object.freeze({parse:recognize,ranges,dimensions,maxPages:MAX_PAGES,mount});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(window);

