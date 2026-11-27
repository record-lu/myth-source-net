'use strict';
// v3：文化分区面板 + 同神分面总框 + 双向箭头关系句（数据由 expand_data.py 生成）
const data=JSON.parse(document.querySelector('#graph-data').textContent);
const svg=document.querySelector('#graph'),viewport=document.querySelector('#viewport');
const zoneLayer=document.querySelector('#zones'),edgeLayer=document.querySelector('#edges'),itemLayer=document.querySelector('#items'),labelLayer=document.querySelector('#labels');
const category=document.querySelector('#category'),culture=document.querySelector('#culture'),search=document.querySelector('#search'),detail=document.querySelector('#detail');
const byId=new Map(data.nodes.map(n=>[n.id,n]));
const NS='http://www.w3.org/2000/svg';
function el(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
const ZONES=[['希腊',8,'#e7eee9'],['罗马',2,'#efe7df'],['近东与埃及',2,'#f1ead9'],['凯尔特',1,'#e4ecdf'],['亚伯拉罕宗教',2,'#ebe6ef'],['北欧与日耳曼',3,'#e2e8ef'],['中国',5,'#f0e4e1'],['小说器物与神号待消歧',4,'#ececec']];
const CATORDER=['神祇','神兽与相关存在','神器','英雄与待消歧','中国传统','其它传统','神号与待消歧'];
const colors={'神祇':'#255b65','神兽与相关存在':'#736047','神器':'#9b7136','中国传统':'#8a3f36','其它传统':'#6b587b','英雄与待消歧':'#666f75','神号与待消歧':'#85645e'};
const CW=236,CH=58,GW=330,GHEAD=44,FH=72,FG=8,PAD=14,COLW=GW,COLGAP=190,ROWGAP=100,ZPAD=70;
let wheelTimer=0,wheelFrame=0,hoverPoint=null,focused=null;
let camera={x:0,y:0,k:1},drag=null,suppressClick=false,selEdge=null;
// ---- 分组：每个主条目＋其分面 = 一个“神明总框” ----
const groups=new Map();
for(const n of data.nodes){if(!groups.has(n.group))groups.set(n.group,[]);groups.get(n.group).push(n);}
for(const [g,ms] of groups)ms.sort((a,b)=>(a.id===g?-1:b.id===g?1:0));
const items=[...groups.entries()].map(([g,ms])=>({id:g,members:ms,isGroup:ms.length>1,culture:byId.get(g).culture,cat:byId.get(g).category}));
for(const it of items){if(it.isGroup){it.w=GW;it.h=GHEAD+PAD+it.members.length*(FH+FG)-FG+PAD;}else{it.w=CW;it.h=CH;}}
const itemPos=new Map(),cardOff=new Map(),cardSize=new Map(),zoneRects=new Map();
// ---- 文化区内瀑布流排版，区之间三列排布 ----
const CLUSTERS={cyclopes:['brontes','steropes','arges','cyclopes_tribe','polyphemus','thoosa','galatea','odysseus'],hecatoncheires:['briareus','cottus','gyges'],gorgons:['medusa','stheno','euryale','phorcys','ceto'],
  horae:['eunomia'],erinyes:['alecto','tisiphone','megaera'],aloadae:['otus','ephialtes']};
const zoneSize=new Map();
for(const [z,cols] of ZONES){
  let list=items.filter(i=>i.culture===z).sort((a,b)=>CATORDER.indexOf(a.cat)-CATORDER.indexOf(b.cat)||(b.isGroup-a.isGroup));
  // 集体名与其拆分出的成员组成一个“集体区块”（两列小网格），跨两列摆放，便于对照
  for(const [root,ms] of Object.entries(CLUSTERS)){
    const r=list.find(i=>i.id===root);if(!r)continue;const mem=ms.map(m=>list.find(i=>i.id===m)).filter(Boolean);if(!mem.length)continue;
    const k=list.indexOf(r);list=list.filter(i=>i!==r&&!mem.includes(i));
    const sub=[0,0],IG=60,SG=30;r.cx=(COLW-r.w)/2;r.cy=0;sub[0]=r.h+SG;
    for(const m of mem){const c=sub[0]<=sub[1]?0:1;m.cx=c*(COLW+IG)+(COLW-m.w)/2;m.cy=sub[c];sub[c]+=m.h+SG;}
    list.splice(k,0,{id:'cl-'+root,isComp:true,root:r,subs:[r,...mem],span:2,w:2*COLW+IG,h:Math.max(...sub)-SG+48});
  }
  const hs=Array(cols).fill(0);
  for(const it of list){
    if(it.span===2&&cols>1){let best=0;for(let c=0;c<cols-1;c++)if(Math.max(hs[c],hs[c+1])<Math.max(hs[best],hs[best+1]))best=c;const y=Math.max(hs[best],hs[best+1]);it.zx=best*(COLW+COLGAP);it.zy=y;hs[best]=hs[best+1]=y+it.h+ROWGAP;continue;}
    const c=hs.indexOf(Math.min(...hs));it.zx=c*(COLW+COLGAP)+(COLW-it.w)/2;it.zy=hs[c];hs[c]+=it.h+ROWGAP;}
  zoneSize.set(z,{w:cols*COLW+(cols-1)*COLGAP+ZPAD*2,h:Math.max(...hs)-ROWGAP+ZPAD*2+40,list});
}
const clusterRects=[];
const LAYOUT=[[['希腊']],[['罗马'],['近东与埃及'],['凯尔特'],['亚伯拉罕宗教']],[['北欧与日耳曼'],['中国'],['小说器物与神号待消歧']]];
let X=0;
for(const column of LAYOUT){let Y=0,maxW=0;for(const [z] of column){const s=zoneSize.get(z);zoneRects.set(z,{x:X,y:Y,w:s.w,h:s.h});for(const it of s.list){const bx=X+ZPAD+it.zx,by=Y+ZPAD+40+it.zy;if(it.isComp){clusterRects.push({root:it.root,x:bx-22,y:by-6,w:it.w+44,h:it.h+12});for(const m of it.subs)itemPos.set(m.id,{x:bx+m.cx,y:by+48+m.cy});}else itemPos.set(it.id,{x:bx,y:by});}Y+=s.h+260;maxW=Math.max(maxW,s.w);}X+=maxW+320;}
for(const it of items){
  if(it.isGroup)it.members.forEach((n,i)=>{cardOff.set(n.id,{x:(GW-(GW-2*PAD))/2,y:GHEAD+PAD+i*(FH+FG)});cardSize.set(n.id,{w:GW-2*PAD,h:FH});});
  else{cardOff.set(it.id,{x:0,y:0});cardSize.set(it.id,{w:CW,h:CH});}
}
function cardRect(id){const n=byId.get(id),p=itemPos.get(n.group),o=cardOff.get(id),s=cardSize.get(id);return {x:p.x+o.x,y:p.y+o.y,w:s.w,h:s.h};}
// ---- 区面板 ----
for(const [z,r] of zoneRects){const col=ZONES.find(x=>x[0]===z)[2],cnt=data.nodes.filter(n=>n.culture===z).length;
  const g=el('g',{class:'zone','data-zone':z});g.append(el('rect',{x:r.x,y:r.y,width:r.w,height:r.h,rx:28,fill:col}),el('text',{x:r.x+34,y:r.y+62,class:'zone-label'},z+' · '+cnt));zoneLayer.append(g);culture.add(new Option(z,z));}
for(const c of clusterRects){const g=el('g',{class:'cluster','data-cluster':c.root.id});g.append(el('rect',{x:c.x,y:c.y,width:c.w,height:c.h,rx:20}),el('text',{x:c.x+22,y:c.y+34,class:'cluster-label'},'集体名「'+byId.get(c.root.id).label_name+'」与拆分出的个体'));zoneLayer.append(g);}
CATORDER.forEach(c=>{if(data.nodes.some(n=>n.category===c))category.add(new Option(c,c));});
// ---- 节点：神明总框与分面卡 ----
const nodeEls=new Map(),itemEls=new Map();
function trunc(s,n){s=s||'';return [...s].length>n?[...s].slice(0,n).join('')+'…':s;}
function showNode(n){detail.innerHTML='';setDetailBg(n);const h=document.createElement('p');h.innerHTML='<b></b>';h.firstChild.textContent=n.face_book?('在'+n.face_book+'中：'+n.face_id):n.name;detail.append(h);
  const es=data.edges.filter(e=>e.a===n.id||e.b===n.id);
  for(const e of es){const p=document.createElement('p');p.textContent='→ '+(e.a===n.id?e.label:e.rev);const m=document.createElement('small');m.className='muted';m.textContent='　'+e.kind+'｜'+e.source;p.append(document.createElement('br'),m);detail.append(p);}
  const s=document.createElement('p');s.className='muted';s.textContent='出处：'+n.source;detail.append(s);
  const a=document.createElement('p');a.innerHTML='<a></a>';a.firstChild.href='research.html#'+n.id;a.firstChild.textContent='打开考据条目 →（双击卡片也可）';detail.append(a);
  if(n.img){const c=document.createElement('p');c.className='imgcredit';const l=document.createElement('a');l.href=n.img.page;l.target='_blank';l.rel='noopener noreferrer';l.textContent='背景图：'+n.img.file;c.append(l,'｜'+n.img.license);detail.append(c);}}
// v6：侧栏背景＝该人物本身的浅色形象（无可靠形象则不配图）
function setDetailBg(n){if(n&&n.img){detail.classList.add('has-img');detail.style.setProperty('--bg',`url("${n.img.src}")`);}else{detail.classList.remove('has-img');detail.style.removeProperty('--bg');}}
function facet(n){const parts=n.name.split(' · ');return parts.length>1?parts.slice(1).join(' · '):'主条目';}
// v6：框／卡背景图。裁剪到圆角矩形，低不透明度；href 延迟到进入视口才设置（见 loadVisibleImages）
const svgDefs=svg.querySelector('defs'),lazyImgs=[];
function bgImage(n,cid,w,h,rx,op){
  const cp=el('clipPath',{id:'clip-'+cid});cp.append(el('rect',{width:w,height:h,rx}));svgDefs.append(cp);
  const im=el('image',{class:'bgimg',width:w,height:h,preserveAspectRatio:'xMidYMin slice','clip-path':`url(#clip-${cid})`,opacity:op,decoding:'async'});
  im.dataset.src=n.img.src;lazyImgs.push({im,item:n.group,w,h,ox:0,oy:0,card:cid.startsWith('c-')?n.id:null});return im;}
function makeCard(n,inGroup){
  const s=cardSize.get(n.id),o=cardOff.get(n.id);
  const g=el('g',{class:'node'+(inGroup?' face':''),'data-id':n.id,transform:`translate(${o.x} ${o.y})`,tabindex:0,role:'link','aria-label':n.name});
  g.append(el('rect',{width:s.w,height:s.h,rx:9,fill:colors[n.category]||'#555'}));
  if(!inGroup&&n.img)g.append(bgImage(n,'c-'+n.id,s.w,s.h,9,.24));
  if(inGroup){
    g.append(el('text',{x:12,y:22,class:'ftitle'},trunc('在'+n.face_book+'中：',23)));
    const chars=[...n.face_id],L1=chars.slice(0,22).join(''),L2=chars.length>22?trunc(chars.slice(22).join(''),21):'';
    g.append(el('text',{x:12,y:44,class:'fid'},L1));if(L2)g.append(el('text',{x:12,y:63,class:'fid'},L2));
  }else{
    g.append(el('text',{x:s.w/2,y:23,'text-anchor':'middle',class:'title'},trunc(n.name,14)));
    g.append(el('text',{x:s.w/2,y:43,'text-anchor':'middle',class:'subtitle'},trunc(n.trad,22)));
  }
  g.append(el('title',{},(inGroup?'在'+n.face_book+'中：'+n.face_id+'\n':'')+n.name+'｜'+n.trad+'｜'+n.source+'｜单击看考据，按住拖动'));
  g.addEventListener('pointerenter',()=>{if(wheelTimer||selected||drag)return;focusRelations(n.id);if(!selEdge)showNode(n);});
  g.addEventListener('pointerleave',()=>{if(!wheelTimer&&!selected)focusRelations(null);});
  g.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();selectNode(n.id);}});
  nodeEls.set(n.id,g);return g;
}
for(const it of items){
  const p=itemPos.get(it.id),g=el('g',{class:'item'+(it.isGroup?' group':''),'data-item':it.id,transform:`translate(${p.x} ${p.y})`});
  if(it.isGroup){const root=byId.get(it.id);
    g.append(el('rect',{class:'groupbox',width:it.w,height:it.h,rx:14}));
    if(root.img)g.append(bgImage(root,'g-'+it.id,it.w,it.h,14,.22));
    const t=el('g',{class:'gtitle','data-group':it.id,role:'link',tabindex:0});t.append(el('rect',{width:it.w,height:GHEAD,rx:14,class:'ghead'}),el('text',{x:16,y:30,class:'gname'},trunc(root.label_name,12)),el('text',{x:it.w-14,y:29,'text-anchor':'end',class:'gcount'},it.members.length+' 种典籍'),el('title',{},'单击看「'+root.name.split(' · ')[0]+'」总框条目（各面孔一览）'));
    g.append(t);it.members.forEach(n=>g.append(makeCard(n,true)));}
  else g.append(makeCard(it.members[0],false));
  itemLayer.append(g);itemEls.set(it.id,g);
}
// ---- 关系：一条关系 = 两支方向相反的平行箭头，各带一句有主语的关系句 ----
const edgeEls=[];
for(const e of data.edges){if(e.intra)continue;
  const cls=e.cross?'cross':e.kind==='记载'?'rec':e.kind==='研究解释'?'int':'cmp';
  const g=el('g',{class:'edge '+cls,'data-a':e.a,'data-b':e.b});
  const f=el('path',{class:'fwd','marker-end':`url(#m-${cls})`}),r=el('path',{class:'rev','marker-end':`url(#m-${cls})`});
  const tail='（'+e.trad+'｜'+e.kind+'）';
  const lf=el('text',{class:'elabel fwd','text-anchor':'middle'},e.label),lr=el('text',{class:'elabel rev','text-anchor':'middle'},e.rev);
  const gl=el('g',{class:'edge elabels '+cls,'data-a':e.a,'data-b':e.b});const tt=e.label+tail+'\n'+e.rev+tail+'\n出处：'+e.source;
  g.append(f,r,el('title',{},tt));gl.append(lf,lr,el('title',{},tt));
  const show=()=>{interruptDetail();setDetailBg(null);detail.innerHTML='';for(const s of [e.label,e.rev]){const p=document.createElement('p');p.textContent='→ '+s;detail.append(p);}const m=document.createElement('p');m.className='muted';m.textContent='出处：'+e.source+'｜'+e.trad+'｜'+e.kind+(e.cross?'｜跨文化':'');detail.append(m);};
  const both=(fn)=>{fn(g);fn(gl);};
  for(const t of [g,gl]){
    t.addEventListener('pointerenter',()=>{if(!wheelTimer&&selected&&!selEdge)show();});
    t.addEventListener('pointerleave',()=>{if(!wheelTimer&&selected&&!selEdge)showNode(byId.get(selected));});
    t.addEventListener('click',ev=>{ev.stopPropagation();if(selEdge){selEdge.classList.remove('hot','sel');selEdge._gl.classList.remove('hot','sel');}selEdge=g;both(x=>x.classList.add('hot','sel'));show();});}
  g._gl=gl;edgeLayer.append(g);labelLayer.append(gl);edgeEls.push({e,g,gl,f,r,lf,lr});
}
function exitT(r,c,dx,dy){const hw=r.w/2+6,hh=r.h/2+6;return Math.min(dx?hw/Math.abs(dx):Infinity,dy?hh/Math.abs(dy):Infinity);}
function updateEdges(){
  for(const {e,f,r,lf,lr} of edgeEls){
    const A=cardRect(e.a),B=cardRect(e.b),ca={x:A.x+A.w/2,y:A.y+A.h/2},cb={x:B.x+B.w/2,y:B.y+B.h/2};
    let dx=cb.x-ca.x,dy=cb.y-ca.y;const len=Math.hypot(dx,dy)||1,px=-dy/len*7,py=dx/len*7;
    const tA=exitT(A,ca,dx,dy),tB=exitT(B,cb,dx,dy);
    const s1={x:ca.x+dx*tA+px,y:ca.y+dy*tA+py},e1={x:cb.x-dx*tB+px,y:cb.y-dy*tB+py};
    const s2={x:cb.x-dx*tB-px,y:cb.y-dy*tB-py},e2={x:ca.x+dx*tA-px,y:ca.y+dy*tA-py};
    f.setAttribute('d',`M${s1.x},${s1.y} L${e1.x},${e1.y}`);r.setAttribute('d',`M${s2.x},${s2.y} L${e2.x},${e2.y}`);
    edgeSeg.set(f,{s1,e1,s2,e2,nx:px/7,ny:py/7});
  }
  placeLabels();
}
// 关系句避让：不压节点卡片与总框标题，也不互相重叠；放不下的句子隐藏，悬停节点或箭头时优先放置并显示
const edgeSeg=new Map();
function textW(s,fs){let w=0;for(const ch of s)w+=ch.charCodeAt(0)>255?fs:fs*.56;return w;}
function placeLabels(){
  if(!focused)return;
  const obs=[];nodeEls.forEach((g,id)=>{if(visible.has(id)){const r=cardRect(id);obs.push({x:r.x-4,y:r.y-4,w:r.w+8,h:r.h+8});}});
  for(const it of items)if(it.isGroup&&visible.has(it.id)){const p=itemPos.get(it.id);obs.push({x:p.x,y:p.y,w:it.w,h:GHEAD});}
  const placed=[],hit=(r,l)=>l.some(o=>r.x<o.x+o.w&&r.x+r.w>o.x&&r.y<o.y+o.h&&r.y+r.h>o.y);
  const T=[.5,.4,.6,.3,.7,.2,.8],O=[16,32];
  const order=edgeEls.filter(o=>o.g.style.display!=='none').sort((a,b)=>b.g.classList.contains('hot')-a.g.classList.contains('hot'));
  for(const o of order){const hot=o.g.classList.contains('hot'),sg0=edgeSeg.get(o.f);
    for(const [lab,a,b,sg] of [[o.lf,sg0.s1,sg0.e1,1],[o.lr,sg0.s2,sg0.e2,-1]]){
      const w=textW(lab.textContent,hot?14:12.5)+10,h=hot?20:18;let best=null,free=null;
      for(const t of T){for(const off of O){const x=a.x+(b.x-a.x)*t+sg0.nx*off*sg,y=a.y+(b.y-a.y)*t+sg0.ny*off*sg,r={x:x-w/2,y:y-h/2,w,h};
        if(!hit(r,obs)){if(!free)free=r;if(!hit(r,placed)){best=r;break;}}}if(best)break;}
      if(!best&&hot)best=free||{x:a.x+(b.x-a.x)*.5-w/2,y:a.y+(b.y-a.y)*.5-h/2,w,h};
      if(best){lab.setAttribute('x',best.x+w/2);lab.setAttribute('y',best.y+h/2+4.5);placed.push(best);lab.classList.remove('clash');}else lab.classList.add('clash');
    }}
}
function focusRelations(id){
  focused=id;
  const nb=new Set([id]);
  edgeEls.forEach(({e,g,gl})=>{
    const on=!!id&&(e.a===id||e.b===id)&&visible.has(e.a)&&visible.has(e.b);
    if(on){nb.add(e.a);nb.add(e.b);}
    g.style.display=gl.style.display=on?'':'none';
    g.classList.toggle('hot',on);gl.classList.toggle('hot',on);
  });
  nodeEls.forEach((g,k)=>g.classList.toggle('dim',!!id&&!nb.has(k)));
  placeLabels();
}
// ---- 相机 ----
// 只在框／卡在屏幕上宽 ≥70px 且在视口附近时才设置 href（全图概览时不加载，放大后按需加载）
let lazyT=0;function loadVisibleImages(){lazyT=0;if(!lazyImgs.length)return;const R=svg.getBoundingClientRect(),a=world(-200,-200),b=world(R.width+200,R.height+200);
  for(let i=lazyImgs.length-1;i>=0;i--){const L=lazyImgs[i],p=itemPos.get(L.item);if(!p)continue;let x=p.x,y=p.y;if(L.card){const o=cardOff.get(L.card);x+=o.x;y+=o.y;}
    if(L.w*camera.k>=70&&x+L.w>=a.x&&x<=b.x&&y+L.h>=a.y&&y<=b.y){L.im.setAttribute('href',L.im.dataset.src);lazyImgs.splice(i,1);}}}
function scheduleImages(){if(!lazyT)lazyT=setTimeout(loadVisibleImages,140);}
function applyCamera(){scheduleImages();viewport.setAttribute('transform',`translate(${camera.x} ${camera.y}) scale(${camera.k})`);document.querySelector('#zoom').textContent=Math.round(camera.k*100)+'%';svg.classList.toggle('low',camera.k<.6);}
function world(x,y){return {x:(x-camera.x)/camera.k,y:(y-camera.y)/camera.k};}
let visible=new Set(data.nodes.map(n=>n.id)),matches=new Set(),hasFilter=false;
updateEdges();
function fit(ids,withZones){stopCamera();if(!ids){ids=visible;}if(withZones===undefined)withZones=(ids===visible&&!hasFilter);
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;const add=r=>{minX=Math.min(minX,r.x);maxX=Math.max(maxX,r.x+r.w);minY=Math.min(minY,r.y);maxY=Math.max(maxY,r.y+r.h);};
  for(const id of ids)add(cardRect(id));
  if(withZones)for(const r of zoneRects.values())add(r);
  if(!isFinite(minX))return;
  const R=svg.getBoundingClientRect(),pad=30;
  camera.k=Math.max(.01,Math.min((R.width-pad*2)/(maxX-minX||1),(R.height-pad*2)/(maxY-minY||1),1.6));
  camera.x=R.width/2-(minX+maxX)/2*camera.k;camera.y=R.height/2-(minY+maxY)/2*camera.k;applyCamera();
}
function zoomAt(f,x,y,defer=false){stopCamera();const p=world(x,y);camera.k=Math.max(.01,Math.min(6,camera.k*f));camera.x=x-p.x*camera.k;camera.y=y-p.y*camera.k;if(!defer)applyCamera();}
// ---- v5：单击节点 = 侧栏「滚动卡片」式切换 + 相机缓动居中（动效原语在 motion.js，可整体替换为动画库） ----
let selected=null,selGen=0,camTween=null,lastTap={id:null,t:0};// 双击卡片＝打开考据（指针捕获下原生 dblclick 目标是 svg，故自行判定）
function stopCamera(){if(camTween){camTween.cancel();camTween=null;}}
function interruptDetail(){selGen++;Motion.cancelAll(detail);detail.style.opacity='';}
function clearSelected(){selected=null;nodeEls.forEach(g=>g.classList.remove('sel'));}
// 把卡片中心补间到画布正中；补间的是「视野中心的世界坐标 + 缩放」，保证终点精确居中、路径不弯
function centerOn(id,ms){
  const r=cardRect(id),R=svg.getBoundingClientRect(),c0=world(R.width/2,R.height/2);
  const to={cx:r.x+r.w/2,cy:r.y+r.h/2,k:Math.max(.9,Math.min(camera.k,1.6))};
  stopCamera();
  const t=Motion.tween({from:{cx:c0.x,cy:c0.y,k:camera.k},to,ms,onUpdate:v=>{camera.k=v.k;camera.x=R.width/2-v.cx*v.k;camera.y=R.height/2-v.cy*v.k;applyCamera();}});
  camTween=t;return t.promise.then(ok=>{if(camTween===t)camTween=null;if(ok)placeLabels();return ok;});
}
// 时间轴见 motion.js 的 Motion.T；连续快速单击：每次 selGen+1，旧的淡出／补间／换内容一律作废，只有最后一次落地
function selectNode(id){
  const n=byId.get(id);if(!n)return Promise.resolve(false);
  const gen=++selGen;
  if(selEdge){selEdge.classList.remove('hot','sel');selEdge._gl.classList.remove('hot','sel');selEdge=null;}
  selected=id;nodeEls.forEach((g,k)=>g.classList.toggle('sel',k===id));focusRelations(id);
  const aside=document.querySelector('#detailpane');
  const swap=()=>{if(gen!==selGen)return false;showNode(n);if(aside)aside.scrollTop=0;detail.style.opacity='';return true;};
  if(Motion.reduced()){Motion.cancelAll(detail);centerOn(id,0);swap();return Promise.resolve(true);}
  const T=Motion.T,out=Motion.fadeOut(detail,T.fadeOut);
  setTimeout(()=>{if(gen===selGen)centerOn(id,T.pan);},T.panDelay);
  return Promise.all([out,Motion.wait(T.fadeInAt)]).then(()=>{if(!swap())return false;
    const kids=[...detail.children];return Motion.fadeInStagger(kids,{ms:T.fadeIn,stagger:T.stagger}).then(()=>gen===selGen);});
}
// ---- 搜索与筛选 ----
function filter(){
  const q=search.value.trim().toLowerCase();hasFilter=!!q||category.value!=='all'||culture.value!=='all';matches=new Set();
  for(const n of data.nodes){const text=[n.name,n.label_name,n.original,n.trad,n.culture,...n.aliases].join(' ').toLowerCase();
    if((category.value==='all'||n.category===category.value)&&(culture.value==='all'||n.culture===culture.value)&&(!q||text.includes(q)))matches.add(n.id);}
  visible=new Set(matches);
  if(q)data.edges.forEach(e=>{if(matches.has(e.a))visible.add(e.b);if(matches.has(e.b))visible.add(e.a);});
  nodeEls.forEach((g,id)=>{g.style.display=visible.has(id)?'':'none';g.classList.toggle('match',!!q&&matches.has(id));});
  itemEls.forEach((g,id)=>g.style.display=groups.get(id).some(n=>visible.has(n.id))?'':'none');
  if(selected&&!visible.has(selected)){clearSelected();selEdge=null;}
  focusRelations(wheelTimer?null:selected);
  zoneLayer.style.opacity=hasFilter?.35:1;
  const res=document.querySelector('#results');res.replaceChildren();
  for(const n of data.nodes.filter(n=>matches.has(n.id))){const li=document.createElement('li'),a=document.createElement('a'),b=document.createElement('button');a.href='research.html#'+n.id;a.textContent=n.name+'（'+n.culture+'）';b.textContent='定位';b.onclick=()=>selectNode(n.id);li.append(b,a);res.append(li);}
  if(!matches.size)res.textContent='没有匹配项。清除搜索／筛选可回到全图。';else fit(visible);
}
search.addEventListener('input',filter);category.addEventListener('change',filter);culture.addEventListener('change',filter);
document.querySelector('#clear').onclick=()=>{search.value='';category.value='all';culture.value='all';filter();};
document.querySelector('#fit').onclick=()=>{search.value='';category.value='all';culture.value='all';filter();};
document.querySelector('#zoomIn').onclick=()=>zoomAt(1.3,svg.clientWidth/2,svg.clientHeight/2);
document.querySelector('#zoomOut').onclick=()=>zoomAt(1/1.3,svg.clientWidth/2,svg.clientHeight/2);
svg.addEventListener('wheel',e=>{
  e.preventDefault();
  if(!wheelTimer&&focused)focusRelations(null);
  clearTimeout(wheelTimer);hoverPoint=[e.clientX,e.clientY];
  wheelTimer=setTimeout(()=>{
    wheelTimer=0;
    const id=hoverPoint&&document.elementFromPoint(...hoverPoint)?.closest('#graph .node')?.dataset.id;
    focusRelations(selected||id||null);
    if(id&&!selected&&!selEdge)showNode(byId.get(id));
  },140);
  const r=svg.getBoundingClientRect();
  zoomAt(Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top,true);
  if(!wheelFrame)wheelFrame=requestAnimationFrame(()=>{wheelFrame=0;applyCamera();});
},{passive:false});
svg.addEventListener('pointerleave',()=>{hoverPoint=null;});
// ---- 拖动：拖空白=平移；拖总框或卡片=移动整个条目框；单击卡片=分面条目；单击框标题=总框条目 ----
svg.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('.edge'))return;const item=e.target.closest('.item'),card=e.target.closest('.node'),gt=e.target.closest('.gtitle');
  const iid=item?.dataset.item,p=iid?itemPos.get(iid):null;
  drag={pointer:e.pointerId,iid,card:card?.dataset.id,gt:gt?.dataset.group,sx:e.clientX,sy:e.clientY,x:camera.x,y:camera.y,px:p?.x,py:p?.y,k:camera.k,moved:false};
  suppressClick=false;if(!item)stopCamera();svg.setPointerCapture(e.pointerId);
});
svg.addEventListener('pointermove',e=>{
  if(wheelTimer)hoverPoint=[e.clientX,e.clientY];
  if(!drag||e.pointerId!==drag.pointer)return;const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;if(Math.hypot(dx,dy)>5)drag.moved=true;if(!drag.moved)return;
  svg.classList.add('dragging');suppressClick=true;
  if(drag.iid){const p={x:drag.px+dx/drag.k,y:drag.py+dy/drag.k};itemPos.set(drag.iid,p);itemEls.get(drag.iid).setAttribute('transform',`translate(${p.x} ${p.y})`);updateEdges();}
  else{camera.x=drag.x+dx;camera.y=drag.y+dy;applyCamera();}
});
svg.addEventListener('pointerup',e=>{
  if(!drag||e.pointerId!==drag.pointer)return;const d=drag;drag=null;svg.classList.remove('dragging');svg.releasePointerCapture(e.pointerId);
  if(!d.moved){if(d.card){suppressClick=true;const now=performance.now();if(lastTap.id===d.card&&now-lastTap.t<450){location.href='research.html#'+d.card;return;}lastTap={id:d.card,t:now};selectNode(d.card);}else if(d.gt){suppressClick=true;location.href='research.html#g-'+d.gt;}
    else if(!e.target.closest('.edge')){if(selEdge){selEdge.classList.remove('hot','sel');selEdge._gl.classList.remove('hot','sel');selEdge=null;}if(!d.iid){clearSelected();focusRelations(null);}}}
});
svg.addEventListener('pointercancel',()=>{drag=null;suppressClick=true;svg.classList.remove('dragging');});
svg.addEventListener('click',e=>{if(suppressClick){e.preventDefault();e.stopPropagation();suppressClick=false;}},true);
new ResizeObserver(()=>fit(visible)).observe(svg);
filter();
// 从研究页「在网络中定位」链接（index.html#id）进入，或页内改 hash：同样走缓动居中 + 侧栏淡出淡入
function selectFromHash(){const id=decodeURIComponent(location.hash.slice(1));if(byId.has(id))selectNode(id);}
window.addEventListener('hashchange',selectFromHash);
{const mm=document.querySelector('#motionMode');if(mm){mm.value=Motion.getMode();mm.addEventListener('change',()=>Motion.setMode(mm.value));}}
if(location.hash)requestAnimationFrame(()=>requestAnimationFrame(selectFromHash));
