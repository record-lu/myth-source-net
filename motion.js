'use strict';
// v5 动效模块（独立文件，便于以后换成 GSAP / anime.js 等库：只需保持下面这几个接口不变）
// 只用浏览器原生 Web Animations API 与 requestAnimationFrame；无网络依赖，file:// 离线可用。
// 接口：
//   Motion.reduced()                         是否应关闭动效（按模式；auto 时看 prefers-reduced-motion）
//   Motion.setMode('auto'|'on'|'off') / Motion.getMode()
//   Motion.T                                  时长与错峰参数（毫秒）
//   Motion.ease.inOutCubic(t)                 缓动函数
//   Motion.fadeOut(el, ms) -> Promise         当前不透明度 → 0
//   Motion.fadeInStagger(els, opts) -> Promise 逐个淡入（标题先、各段随后）
//   Motion.tween({from,to,ms,ease,onUpdate}) -> {promise,cancel}  数值对象补间
//   Motion.cancelAll(el)                      取消某元素及其子元素上的所有动画
const Motion=(()=>{
  const mq=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
  // 动效模式：auto＝跟随系统「减少动态效果」（Windows「动画效果」关闭时浏览器即报告 reduce）；on＝强制开；off＝强制关。存 localStorage
  const KEY='sourceNetMotion';let mode='auto';try{mode=localStorage.getItem(KEY)||'auto';}catch(e){}
  const q=new URLSearchParams(location.search).get('motion');if(q==='on'||q==='off'||q==='auto')mode=q;
  const setMode=m=>{mode=m;try{localStorage.setItem(KEY,m);}catch(e){}};
  const getMode=()=>mode;
  const reduced=()=>mode==='off'?true:mode==='on'?false:!!(mq&&mq.matches);
  // 时间轴（自点击起）：旧内容淡出 0–180ms；相机补间 100–600ms（与淡出略重叠）；新内容自 450ms 起错峰淡入（每项 260ms，间隔 70ms）
  const T={fadeOut:180,panDelay:100,pan:500,fadeInAt:450,fadeIn:260,stagger:70,maxStagger:6};
  const ease={inOutCubic:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,outCubic:t=>1-Math.pow(1-t,3)};
  function cancelAll(el){if(!el||!el.getAnimations)return;for(const a of el.getAnimations({subtree:true}))a.cancel();}
  function fadeOut(el,ms=T.fadeOut){
    if(reduced()||!el.animate){el.style.opacity=0;return Promise.resolve();}
    const from=getComputedStyle(el).opacity;cancelAll(el);el.style.opacity=from;
    const a=el.animate([{opacity:from,transform:'none'},{opacity:0,transform:'translateY(-12px)'}],{duration:Math.max(1,ms*Number(from)),easing:'ease-in',fill:'forwards'});
    return a.finished.then(()=>{el.style.opacity=0;a.cancel();return true;},()=>false);
  }
  function fadeInStagger(els,{ms=T.fadeIn,stagger=T.stagger,maxStagger=T.maxStagger,dy=8}={}){
    els=[...els];if(reduced()||!els.length||!els[0].animate){els.forEach(e=>e.style.opacity='');return Promise.resolve();}
    const anims=els.map((e,i)=>{e.style.opacity='';return e.animate([{opacity:0,transform:`translateY(${dy}px)`},{opacity:1,transform:'none'}],
      {duration:ms,delay:Math.min(i,maxStagger)*stagger,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'});});
    return Promise.all(anims.map(a=>a.finished)).then(()=>{},()=>{});
  }
  function tween({from,to,ms=T.pan,ease:e=ease.inOutCubic,onUpdate}){
    let raf=0,done=false,resolve;const promise=new Promise(r=>resolve=r);
    if(reduced()||ms<=0){onUpdate({...to},1);resolve(true);return {promise,cancel(){}};}
    const t0=performance.now(),keys=Object.keys(to);
    const step=now=>{if(done)return;const p=Math.min(1,(now-t0)/ms),k=e(p),v={};for(const key of keys)v[key]=from[key]+(to[key]-from[key])*k;onUpdate(v,p);
      if(p<1)raf=requestAnimationFrame(step);else{done=true;resolve(true);}};
    raf=requestAnimationFrame(step);
    return {promise,cancel(){if(!done){done=true;cancelAnimationFrame(raf);resolve(false);}}};
  }
  const wait=ms=>new Promise(r=>setTimeout(r,reduced()?0:ms));
  return {reduced,setMode,getMode,T,ease,cancelAll,fadeOut,fadeInStagger,tween,wait};
})();
