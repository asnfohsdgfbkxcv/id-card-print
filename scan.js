'use strict'
const types={doc:['整页扫描','第 1 页'],biz:['名片识别','名片正面'],identity:['身份证正反面打印','人像面','国徽面'],bank:['银行卡正反面打印','银行卡正面','银行卡背面（选填）']}
function initialize(){
 resetRead()
 sides.forEach(clearSide)
 main.replaceChildren()
 sides.length=0
 for(const name of types[kind].slice(1))sides.push(mount(name))
 q('#toolName').textContent=types[kind][0]
 document.body.classList.toggle('sheet',!isCard())
 swap.hidden=!isCard()
 paper.hidden=kind!=='doc'
 q('nav').hidden=kind==='biz'
 q('#contact').hidden=kind!=='biz'
 q('#notice').hidden=!bankMode
 q('#both').textContent=kind==='doc'?'添加照片':'选择照片'
 go.textContent=kind==='doc'?'打开 PDF 打印':'打印'
 msg.textContent=kind==='doc'?'自动裁边并校正透视，每张照片一页。可多选或拖入，按导入顺序合成 PDF。':kind==='biz'?'导入一张名片自动识别，请核对后复制。':'按原尺寸排版在一张 A4 纸上。'
 update()
}
for(const id in types)q('#'+id).onclick=()=>{
 if((loading&&main.inert)||kind===id||((loading||sides.some(s=>s.src))&&!confirm('切换模式会清空照片和调整记录，继续吗？')))return
 epoch++;loading=false;kind=id;bankMode=id==='bank'
 for(const t in types)q('#'+t).setAttribute('aria-pressed',t===kind)
 initialize()
}
paper.onchange=mode.onchange
function magnify(s,e){
 const [x,y]=s.p[s.drag],k=s.canvas.width/s.canvas.getBoundingClientRect().width*30
 const ctx=lens.getContext('2d')
 ctx.fillStyle='#172638';ctx.fillRect(0,0,244,244)
 ctx.drawImage(s.src,x-k/2,y-k/2,k,k,0,0,244,244)
 ctx.beginPath();ctx.moveTo(122,0);ctx.lineTo(122,244);ctx.moveTo(0,122);ctx.lineTo(244,122)
 ctx.strokeStyle='#102030';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#ffbd38';ctx.lineWidth=2;ctx.stroke()
 lens.style.left=clamp(e.clientX-61,innerWidth-124)+'px'
 lens.style.top=clamp(e.clientY>170?e.clientY-160:e.clientY+54,innerHeight-124)+'px'
 lens.hidden=false
}
function sheet(s){
 const [a,b,c,d]=s.p
 const mm={A3:[297,420],A4:[210,297],A5:[148,210]}[paper.value]
 return dist(a,b)+dist(c,d)>dist(a,d)+dist(b,c)?mm.reverse():mm
}
function preview(s){
 if(isCard())return profile(+mode.value)
 const [x,y]=kind==='biz'?[90,54]:sheet(s)
 s.el.querySelector('fieldset small').textContent=kind==='biz'?'识别预览':'打印预览 · '+x+' × '+y+' mm'
 const k=(kind==='biz'?1600:850)/Math.max(x,y)
 return {w:Math.round(x*k),h:Math.round(y*k)}
}
function renumber(){
 sides.forEach((s,i)=>s.el.querySelector('h2').textContent='第 '+(i+1)+' 页')
}
async function loadDocs(files,target){
 if(loading||!files.length)return
 const ticket=++epoch
 loading=true;update()
 let failed=0
 try{
 for(const [i,file] of files.entries()){
 msg.textContent='正在识别文档 '+(i+1)+' / '+files.length
 let src
 try{src=await decode(file,1100)}catch{failed++;continue}
 if(ticket!==epoch)return
 let t=i===0&&target||sides.find(s=>!s.src)
 if(!t){t=mount('');sides.push(t)}
 clearSide(t);Object.assign(t,{src,file,rotation:0})
 t.el.classList.add('ready');t.el.querySelector('.empty').hidden=true
 t.el.querySelectorAll('.grid,.replace,.remove').forEach(e=>e.hidden=false)
 locate(t,true);renumber()
 }
 msg.textContent=failed?failed+' 张无法读取，请检查文件并重新添加。':'请核对每页边缘。拖动四角时可放大查看，松开后更新预览。'
 }finally{if(ticket===epoch){loading=false;update()}}
}
function writePages(images,obj){
 const ids=images.map((_,i)=>3+i*2)
 obj(2,'/Type /Pages /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] /Count '+images.length)
 let next=3+2*images.length
 images.forEach(({mm,tiles,h},i)=>{
 const [W,H]=mm.map(v=>v*72/25.4)
 let refs='',ops=''
 tiles.forEach(({bytes,w,rows,y},j)=>{
 refs+=' /T'+j+' '+next+' 0 R'
 ops+='q '+W+' 0 0 '+H*rows/h+' 0 '+(h-y-rows)*H/h+' cm /T'+j+' Do Q\n'
 obj(next++,'/Type /XObject /Subtype /Image /Width '+w+' /Height '+rows+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',bytes)
 })
 obj(ids[i],'/Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject <<'+refs+' >> >> /Contents '+(ids[i]+1)+' 0 R')
 obj(ids[i]+1,'',ops)
 })
}
// Map preview corners back to the original orientation. Rasterize in bands for A3 at 600 dpi.
async function renderPage(s){
 const mm=sheet(s),[w,h]=mm.map(v=>Math.round(v*mode.value/25.4))
 const src=await decode(s.file,Math.min(5400,Math.max(w,h)*1.4))
 const pts=s.p.map(([a,b])=>{
 let x=a/(s.src.width-1),y=b/(s.src.height-1)
 for(let i=0;i<s.rotation;i++) [x,y]=[y,1-x]
 return [x*(src.width-1),y*(src.height-1)]
 })
 const pixels=src.getContext('2d').getImageData(0,0,src.width,src.height).data
 const W=src.width,H=src.height,map=table(s.values),tiles=[],c=create(w,1)
 src.width=1
 for(let y=0;y<h;y+=512){
 const rows=Math.min(512,h-y)
 const data=warp(pixels,W,H,pts,w,h,y,rows)
 for(let i=0;i<data.length;i+=4)for(let j=0;j<3;j++)data[i+j]=map[data[i+j]]
 c.height=rows;c.getContext('2d').putImageData(new ImageData(data,w,rows),0,0)
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.93))
 tiles.push({bytes:new Uint8Array(await blob.arrayBuffer()),w,rows,y})
 }
 c.width=1
 return {mm,h,tiles}
}
async function exportDocs(print){
 if(loading)return
 const win=print?window.open('about:blank','_blank'):null
 if(win){win.opener=null;win.document.body.textContent='正在生成打印文件…'}
 loading=true;main.inert=q('header').inert=true
 try{
 const images=[]
 for(const s of sides){
 msg.textContent='正在生成第 '+(images.length+1)+' / '+sides.length+' 页…'
 images.push(await renderPage(s))
 }
 const url=URL.createObjectURL(packPDF(images))
 if(win)win.location.replace(url)
 else{const a=document.createElement('a');a.download='扫描王子_'+paper.value+'.pdf';a.href=url;a.click()}
 setTimeout(()=>URL.revokeObjectURL(url),180000)
 msg.textContent='已生成 '+images.length+' 页 PDF。'+(print&&!win?'请打开下载的文件打印。':'')
 }catch(e){win?.close();msg.textContent='生成失败，请降低分辨率或减少单次页数。';console.error(e)}
 finally{loading=false;main.inert=q('header').inert=false;update()}
}

const box=q('textarea'),statusLine=q('#status')
let worker,revision=0,delay
function resetRead(){
 revision++;clearTimeout(delay);box.value=q('pre').textContent=statusLine.textContent=''
}
async function engine(){
 if(!window.Tesseract)await new Promise((ok,fail)=>{
 const el=document.createElement('script');el.onload=ok;el.onerror=fail;el.src='ocr/tesseract.min.js';document.head.append(el)
 })
 const root=new URL('ocr/',location.href).href
 const w=await Tesseract.createWorker(['chi_sim','eng'],1,{workerPath:root+'worker.min.js',langPath:root.slice(0,-1),corePath:root+'tesseract-core-lstm.wasm.js',workerBlobURL:false})
 await w.setParameters({tessedit_pageseg_mode:'6'})
 return w
}
function parseCard(raw){
 const text=raw.replace(/(?<=[\u3400-\u9fff\d]) +(?=[\u3400-\u9fff\d])/g,'').replace(/[：:]\s*/g,':')
 const lines=text.split('\n').map(s=>s.trim()).filter(Boolean)
 const field=(labels)=>text.match(new RegExp('(?:^|\\s)(?:'+labels+')\\s*:?\\s*([^\\n]+)','im'))?.[1]?.trim()
 const phone=[...new Set(text.match(/(?:\+?86[- ]?)?1[3-9]\d{9}|(?:\(?0\d{2,3}\)?[- ]?)\d{7,8}(?:-\d+)?/g)||[])]
 const company=field('公司名称|公司|单位')||lines.find(l=>/公司|集团|研究院|事务所|有限责任|Ltd\b|Inc\b/i.test(l))
 const dept=field('部门|科室')||text.match(/[\u3400-\u9fff]{1,8}(?:部|中心|科|处)(?=\s|$|经理|总监|主管)/m)?.[0]
 const role=field('职位|职务')||text.match(/(?:副|高级)?(?:董事长|总经理|经理|总监|工程师|主管|主任|顾问|部长|设计师|总裁|销售代表|CEO|CTO|Director|Manager)/i)?.[0]
 const name=field('姓名|联系人|Name')||lines.map(l=>l.replace(role||'','').replace(dept||'','').trim()).find(l=>l!==company&&/^(?:[\u3400-\u9fff]{2,4}|[A-Za-z]+ [A-Za-z]+)$/.test(l))
 return Object.entries({姓名:name,联系电话:phone.join(' / ')||field('电话|手机|Tel'),公司:company,部门:dept,职务:role}).map(([k,v])=>k+'：'+(v||'')).join('\n')
}
function queueRead(s){
 resetRead()
 const id=revision
 statusLine.textContent='正在本机识别，首次需加载中英文模型…'
 delay=setTimeout(async()=>{
 try{
 const w=await (worker??=engine())
 if(id!==revision)return
 const {data}=await w.recognize(s.out)
 if(id!==revision||kind!=='biz'||!s.src)return
 q('pre').textContent=data.text;box.value=parseCard(data.text)
 statusLine.textContent='请对照原图核实姓名和号码，可直接编辑。'
 }catch(e){worker=null;if(id===revision)statusLine.textContent='识别失败，请检查模型是否加载成功后重试。';console.error(e)}
 },350)
}
q('#read').onclick=()=>{if(sides[0].src)queueRead(sides[0])}
q('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(box.value);statusLine.textContent='已复制联系人信息。'}
 catch{box.select();statusLine.textContent='文本已选中，请手动复制。'}
}
q('#doc').click()
