(()=>{
 const songs=[["海风寄来的信", "01A", -3.2], ["海风寄来的信", "01B", -2.9], ["橘子汽水码头", "02A", -2.6], ["橘子汽水码头", "02B", -2.6], ["窗台上的雨", "03A", -2.6], ["窗台上的雨", "03B", -2.9], ["请先翻牌", "04A", -3.8], ["请先翻牌", "04B", -3.0], ["风向正好", "06A", -2.6], ["风向正好", "06B", -2.4], ["低空掠潮", "07A", -3.0], ["低空掠潮", "07B", -3.3], ["别把海装满", "09A", -2.4], ["别把海装满", "09B", -2.7], ["飞过零点", "10A", -2.9], ["飞过零点", "10B", -3.4], ["留一盏小灯", "11A", -2.6], ["留一盏小灯", "11B", -3.0]];
 // One HTML audio transport. Replacing its source cancels pending fetches and playback.
 const player=new Audio();
 player.preload='none';player.volume=0;player.loop=true;
 let now=-1,next=-1,level=0,gain=0,previous=performance.now(),started=false,problem=false,requested=false;
 function switchTo(){
  player.pause();player.volume=0;gain=0;
  now=next;problem=false;
  if(now<0)return;
  player.src='radio/'+songs[now][1]+'.mp3';
  player.preload='auto';requested=true;
  player.play().catch(e=>{if(e.name!=='AbortError')problem=true});
 }
 function wake(){
  if(started&&player.paused&&now>=0&&level>0&&!document.hidden)player.play().then(()=>problem=false).catch(()=>problem=true)
 }
 function step(){
  const t=performance.now(),dt=Math.min((t-previous)/1000,.12);previous=t;
  const desired=now===next&&now>=0&&!document.hidden?level*Math.pow(10,songs[now][2]/20):0;
  gain+=Math.min(dt*(desired<gain?3.1:1.45),Math.abs(desired-gain))*Math.sign(desired-gain);
  player.volume=Math.min(1,Math.max(0,gain));
  if(gain<.001&&now!==next)switchTo();
  if(!player.paused&&level===0&&gain<.001)player.pause()
 }
 window.tideRadio={
  unlock(){started=true;player.load()},
  set(idx,value,tempo){
   next=idx;level=value;
   if(started&&now===next&&level>0&&player.paused&&!problem)wake();
   if(Math.abs(player.playbackRate-tempo)>.01)player.playbackRate=tempo;
  },
  state(){return problem?'播放失败，点击曲目重试':!requested?'':player.paused?'已暂停':player.readyState<3?'正在缓冲…':'正在播放'},
  retry(){if(problem){problem=false;switchTo()}}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)player.pause();else wake()});
 document.addEventListener('pointerdown',wake);
 document.addEventListener('keydown',wake);
 setInterval(step,40);
})();
