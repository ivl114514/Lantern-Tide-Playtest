'use strict';
const get=id=>document.getElementById(id), game=get('game'), statusLine=get('status'),play=get('play'),meter=get('meter'),progress=meter.firstElementChild;
let ready=false,failed=false,loaded=0,total=0,timer,engine;
window.toggleView=()=>{if(document.fullscreenElement) document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{});game.focus();};
function fail(e){
 if(failed)return;failed=true;clearTimeout(timer);console.error(e);
 get('intro').classList.remove('out');meter.hidden=true;
 statusLine.textContent=e.message||'游戏未能启动，请刷新重试。';play.textContent='重新加载';play.hidden=false;
}
function show(){
 if(failed||ready)return;ready=true;clearTimeout(timer);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{get('intro').classList.add('out');game.focus()}));
}
async function part([path,size,hash]){
 for(let i=0;i<3;i++){
  try{
   const res=await fetch(path+'?v='+hash.slice(0,12),{cache:i?'reload':'default',signal:AbortSignal.timeout(90000)});
   if(!res.ok)throw Error(res.status);
   const bytes=await res.arrayBuffer();
   if(bytes.byteLength!==size)throw Error('length');
   const sha=await crypto.subtle.digest('SHA-256',bytes);
   if(Array.from(new Uint8Array(sha),b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error('hash');
   loaded+=size;progress.value=loaded/total*100;
   statusLine.textContent=loaded===total?'正在点亮雾港…':'装载行囊　'+Math.round(progress.value)+'%';
   return bytes
  }catch(e){if(i===2)throw Error('有一段资源没能下载完整，请检查网络后重试。');await new Promise(r=>setTimeout(r,500*(i+1)))}
 }
}
async function unpack(files){
 const pieces=[];let index=0;
 async function worker(){while(index<files.length){const i=index++;pieces[i]=await part(files[i])}}
 await Promise.all([worker(),worker(),worker()]);
 return new Response(new Blob(pieces).stream().pipeThrough(new DecompressionStream('gzip')),{headers:{'Content-Type':'application/wasm'}})
}
async function launch(){
 if(failed){location.reload();return}
 play.hidden=true;meter.hidden=false;statusLine.textContent='正在装载行囊…';
 try{
  if(!window.Engine||!window.DecompressionStream||!AbortSignal.timeout)throw Error('请用新版 Chrome 或 Edge 打开此链接。');
  if(!Engine.isWebGLAvailable(2))throw Error('没有检测到 WebGL 2，请开启浏览器硬件加速后再试。');
  const data=await fetch('data.json',{cache:'no-cache'}).then(r=>r.json());
  total=[...data.wasm,...data.game].reduce((n,x)=>n+x[1],0);
  engine=new Engine({canvas:game,executable:'godot',args:['--main-pack','game.pck'],canvasResizePolicy:2,
   onPrint:(...args)=>{console.log(...args);if(args.join(' ').includes('HARBOR_READY'))show()},
   onPrintError:(...args)=>{console.error(...args);if(!ready&&args.join(' ').includes('SCRIPT ERROR')) fail(Error('游戏初始化异常，请重新加载。'))},
   onExit:()=>fail(Error('游戏已关闭。'))});
  window.loadEngineBytes=()=>unpack(data.wasm);
  const [,pck]=await Promise.all([engine.init('godot'),unpack(data.game).then(r=>r.arrayBuffer())]);
  await engine.preloadFile(new Uint8Array(pck),'game.pck');
  timer=setTimeout(()=>fail(Error('场景加载超时，请刷新或更换浏览器重试。')),60000);
  await engine.start()
 }catch(e){fail(e)}
}
play.onclick=launch;
document.addEventListener('keydown',e=>{if(!ready&&e.key==='Enter'&&!play.hidden){e.preventDefault();launch()}});
game.addEventListener('webglcontextlost',()=>fail(Error('显卡连接中断，请重新加载。')));
