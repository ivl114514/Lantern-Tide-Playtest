'use strict';
const get=id=>document.getElementById(id), game=get('game'), statusLine=get('status'),play=get('play'),meter=get('meter'),progress=meter.firstElementChild;
let ready=false,failed=false,loaded=0,total=0,timer,engine;
window.toggleView=()=>{if(document.fullscreenElement) document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{});game.focus();};
function fail(e){
 if(failed)return;failed=true;clearInterval(reportTimer);clearInterval(initWatch);clearTimeout(timer);console.error(e);
 get('intro').hidden=false;get('intro').classList.remove('out');meter.hidden=true;
 statusLine.textContent=e.message||'游戏未能启动，请刷新重试。';play.textContent='重新加载';play.hidden=false;
}
function show(){
 if(failed||ready)return;ready=true;clearInterval(initWatch);clearTimeout(timer);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{const layer=get('intro');layer.classList.add('out');game.focus({preventScroll:true});setTimeout(()=>{if(!failed){layer.hidden=true;statusLine.textContent='';get('detail').textContent=''}},520)}));
}

const counts=new Map(), retrying=new Map();
let initWatch,reportTimer,lastByte=0,started=0;
function phase(msg,hint=''){
 clearInterval(reportTimer);
 meter.hidden=false;statusLine.textContent=msg;get('detail').textContent=hint;
}
function report(){
 if(failed||ready||!total)return;
 const now=performance.now(), have=[...counts.values()].reduce((sum,v)=>sum+v,0);
 const pct=Math.min(99.9,Math.floor(1000*have/total)/10);
 progress.value=pct;
 statusLine.textContent='正在装载行囊　'+pct.toFixed(1)+'%';
 const idle=Math.floor((now-lastByte)/1000);

 const secs=Math.max(.001,(now-started)/1000),bps=have/secs;
 const eta=bps?Math.max(1,Math.ceil((total-have)/bps)):0;
 const left=eta>59?Math.floor(eta/60)+' 分 '+(eta%60)+' 秒':eta+' 秒';
 const rate=bps>=1e6?(bps/1e6).toFixed(2)+' MB/s':Math.round(bps/1e3)+' KB/s';
 const note=retrying.size?'自动重试中':idle>=5?'断流 '+idle+' 秒，将自动重试':bps?('预计剩余 '+left):'估算中…';
 get('detail').textContent=(have/1e6).toFixed(1)+' / '+(total/1e6).toFixed(1)+' MB　·　'+rate+'　·　'+note;
}
function initStep(n,txt){
 if(failed||ready)return;
 clearInterval(initWatch);clearTimeout(timer);
 const begin=performance.now();
 const paint=()=>phase('正在点亮雾港　'+n+' / 3',txt+'　·　'+Math.floor((performance.now()-begin)/1000)+' 秒');
 paint();initWatch=setInterval(paint,1000);
 timer=setTimeout(()=>fail(Error(txt+'超时，请重新加载或换用支持 WebGL 2 的浏览器。')),60000)
}
async function part([path,size,hash]){
 for(let i=0;i<3&&!failed;i++){
  const controller=new AbortController();
  let watchdog;
  const arm=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>controller.abort(),25000)};
  try{
   arm();
   const res=await fetch(path+'?v='+hash.slice(0,12),{cache:i?'reload':'default',signal:controller.signal});
   if(!res.ok)throw Error(res.status);
   const reader=res.body.getReader(),bytes=new Uint8Array(size);
   let cursor=0;
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    arm();bytes.set(value,cursor);cursor+=value.length;lastByte=performance.now();
    retrying.delete(path);
    counts.set(path,Math.max(cursor,counts.get(path)||0));
   }
   clearTimeout(watchdog);
   if(cursor!==size)throw Error('length');
   const sha=await crypto.subtle.digest('SHA-256',bytes);
   if(Array.from(new Uint8Array(sha),b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error('hash');
   loaded+=size;
   if(loaded===total&&!failed){progress.value=100;initStep(1,'下载 100% · 校验通过，解压资源')}
   return bytes.buffer
  }catch(e){
   controller.abort();
   if(i===2)throw Error('网络中断或资源不完整，自动重试两次未成功。');
   retrying.set(path,i+1);await new Promise(r=>setTimeout(r,700*(i+1)))
  }finally{clearTimeout(watchdog)}
 }
 throw Error('下载已停止');
}
async function unpack(files){
 const pieces=[];let index=0;
 async function worker(){while(index<files.length){const i=index++;pieces[i]=await part(files[i])}}
 await Promise.all([worker(),worker(),worker()]);
 return new Response(new Blob(pieces).stream().pipeThrough(new DecompressionStream('gzip')),{headers:{'Content-Type':'application/wasm'}})
}
async function launch(){
 if(failed){location.reload();return}
 window.tideRadio?.unlock();play.hidden=true;meter.hidden=false;phase('正在装载行囊　0.0%','正在获取资源清单…');
 try{
  if(!window.Engine||!window.DecompressionStream||!AbortSignal.timeout)throw Error('请用新版 Chrome 或 Edge 打开此链接。');
  if(!Engine.isWebGLAvailable(2))throw Error('没有检测到 WebGL 2，请开启浏览器硬件加速后再试。');
  const data=await fetch('data.json?v=32p',{cache:'no-cache',signal:AbortSignal.timeout(18000)}).then(r=>r.json()).catch(()=>{throw Error('无法获取资源清单，请检查网络后重试。')});
  total=[...data.wasm,...data.game].reduce((n,x)=>n+x[1],0);
  started=lastByte=performance.now();report();reportTimer=setInterval(report,130);
  engine=new Engine({canvas:game,executable:'godot',args:['--main-pack','game.pck'],canvasResizePolicy:2,
   onPrint:(...args)=>{console.log(...args);if(args.join(' ').includes('HARBOR_READY'))show()},
   onPrintError:(...args)=>{console.error(...args);if(!ready&&args.join(' ').includes('SCRIPT ERROR')) fail(Error('游戏初始化异常，请重新加载。'))},
   onExit:()=>fail(Error('游戏已关闭。'))});
  window.loadEngineBytes=()=>unpack(data.wasm);
  const [,pck]=await Promise.all([engine.init('godot'),unpack(data.game).then(r=>r.arrayBuffer())]);
  if(failed)return; initStep(2,'装入场景与字体');await new Promise(r=>setTimeout(r,340));
  await engine.preloadFile(new Uint8Array(pck),'game.pck');
  if(failed)return; initStep(3,'准备光影与主菜单');await new Promise(r=>setTimeout(r,160));
  await engine.start()
 }catch(e){fail(e)}
}
play.onclick=launch;
document.addEventListener('keydown',e=>{if(!ready&&e.key==='Enter'&&!play.hidden){e.preventDefault();launch()}});
game.addEventListener('webglcontextlost',()=>fail(Error('显卡连接中断，请重新加载。')));

game.addEventListener('pointerdown',()=>{if(ready)game.focus({preventScroll:true})});
window.addEventListener('focus',()=>{if(ready&&!failed&&(!document.activeElement||document.activeElement===document.body))game.focus({preventScroll:true})});
window.addEventListener('keydown',e=>{
 if(ready&&!failed&&e.code==='KeyB'&&!e.repeat&&!e.isComposing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&[document.body,document.documentElement,play].includes(e.target)){
  game.focus({preventScroll:true});e.preventDefault();e.stopImmediatePropagation();
  game.dispatchEvent(new KeyboardEvent('keydown',{key:'b',code:'KeyB',keyCode:66,bubbles:true,cancelable:true}));
  return
 }
 if(ready&&!failed&&document.activeElement===game&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','F1','F2','F3','F11','Tab','Backspace'].includes(e.code))e.preventDefault()
},{capture:true});
