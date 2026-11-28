// Detour — app code ported as-is from the claude.ai artifact (vanilla JS, one IIFE).
// Phase 1 of docs/PLAN.md splits this into typed modules. Do not add features here first.
import * as d3 from 'd3';
import * as topojson from 'topojson-client';
import './style.css';

(function(){
'use strict';
const $=(s,r)=>(r||document).querySelector(s);
const $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const TIERS=[{id:'layover',label:'Layover',rank:1},{id:'day',label:'Day trip',rank:2},{id:'stay',label:'Stayed',rank:3},{id:'live',label:'Lived',rank:4}];
const RANK={layover:1,day:2,stay:3,live:4};
const TLABEL={want:'Want to go',layover:'Layover',day:'Day trip',stay:'Stayed',live:'Lived'};
const CATS=['Food','Hike','Museum','Sacred site','Disc golf','Event','People','Transit','Stay','Other'];
const DEFAULT_AXES=[{id:'food',name:'Food'},{id:'walk',name:'Walkability'},{id:'scenery',name:'Scenery'},{id:'vibes',name:'Vibes'},{id:'value',name:'Value for money'},{id:'safety',name:'Felt safe'},{id:'people',name:'People'},{id:'lang',name:'Language ease'},{id:'return',name:'Would return'}];

let S={places:[],exps:[],trips:[],marks:{id:'marks',type:'marks',countries:{},regions:{}},cfg:{id:'cfg',type:'cfg',axes:DEFAULT_AXES.slice(),currency:'USD'}};
let D={cty:{},reg:{},cReg:{}};
const Geo={a0:[],a1:[],a0ByC:new Map(),a1ByC:new Map(),a1ByK:new Map(),cname:new Map(),cities:[],ready:false,sov:0};
let tab='map';

/* ---------- storage ---------- */
function snapDocs(snap){const out=[];const push=d=>{if(!d)return;let data=typeof d.data==='function'?d.data():(d.data&&typeof d.data==='object'?d.data:d);if(data&&data.id)out.push(JSON.parse(JSON.stringify(data)))};
  if(snap&&Array.isArray(snap.docs))snap.docs.forEach(push);else if(Array.isArray(snap))snap.forEach(push);else if(snap&&typeof snap.forEach==='function')snap.forEach(push);return out}
const Store={col:null,mode:'init',pending:0,chain:new Map(),deleted:new Map(),
  async init(){
    this.loadLocal();
    let db=null;try{if(typeof claude!=='undefined')db=await claude.use('db')}catch(e){}
    if(!db){this.mode='local';status();return}
    this.col=db.collection('detour');this.mode='cloud';status();
    let first=true;
    const timer=setTimeout(()=>{if(first){this.mode='slow';status()}},10000);
    try{this.col.onSnapshot(snap=>{first=false;clearTimeout(timer);this.mode='cloud';this.ingest(snapDocs(snap));status()},err=>{this.mode='slow';status();console.warn(err)})}
    catch(e){this.mode='local';this.col=null;status()}
  },
  loadLocal(){try{const j=JSON.parse(localStorage.getItem('detour.v1')||'null');if(j&&j.places){S=Object.assign(S,j);fixS()}}catch(e){}},
  mirror(){try{localStorage.setItem('detour.v1',JSON.stringify(S))}catch(e){}},
  ingest(docs){
    const now=Date.now();
    const loc=new Map();[].concat(S.places,S.exps,S.trips,[S.marks,S.cfg]).forEach(o=>{if(o&&o.id)loc.set(o.id,o)});
    const hasLocal=S.places.length||S.exps.length||S.trips.length||Object.keys(S.marks.regions).length||Object.keys(S.marks.countries).length;
    if(!docs.length&&this.pending===0&&hasLocal){this.pushAll();changed();return}
    const seen=new Set(),all=[];
    docs.forEach(d=>{seen.add(d.id);const dt=this.deleted.get(d.id);if(dt&&now-dt<30000)return;const l=loc.get(d.id);all.push(l&&(l._t||0)>(d._t||0)?l:d)});
    loc.forEach((o,id)=>{if(!seen.has(id)&&o._t&&now-o._t<30000)all.push(o)});
    const n={places:[],exps:[],trips:[],marks:{id:'marks',type:'marks',countries:{},regions:{}},cfg:S.cfg};
    all.forEach(d=>{if(d.type==='place')n.places.push(d);else if(d.type==='exp')n.exps.push(d);else if(d.type==='trip')n.trips.push(d);else if(d.type==='marks')n.marks=Object.assign({countries:{},regions:{}},d);else if(d.type==='cfg')n.cfg=d});
    S=n;fixS();this.mirror();changed();
  },
  pushAll(){const all=[].concat(S.places,S.exps,S.trips,[S.marks,S.cfg]);all.forEach(o=>this.put(o,true))},
  put(obj,skipMirror){
    obj._t=Date.now();
    if(!skipMirror)this.mirror();
    if(!this.col)return;
    this.pending++;status();
    const body=JSON.parse(JSON.stringify(obj));
    const prev=this.chain.get(obj.id)||Promise.resolve();
    const p=prev.then(()=>this.col.doc(obj.id).set(body)).catch(e=>{console.warn(e);toast('Save failed: '+((e&&e.message)||e))}).then(()=>{this.pending--;status()});
    this.chain.set(obj.id,p);
  },
  del(id){
    this.deleted.set(id,Date.now());
    this.mirror();if(!this.col)return;
    this.pending++;status();
    const prev=this.chain.get(id)||Promise.resolve();
    const p=prev.then(()=>this.col.doc(id).delete()).catch(e=>{console.warn(e);toast('Delete failed')}).then(()=>{this.pending--;status()});
    this.chain.set(id,p);
  }
};
function fixS(){S.places=S.places||[];S.exps=S.exps||[];S.trips=S.trips||[];S.marks=S.marks||{};S.marks.id='marks';S.marks.type='marks';S.marks.countries=S.marks.countries||{};S.marks.regions=S.marks.regions||{};
  S.cfg=S.cfg||{};S.cfg.id='cfg';S.cfg.type='cfg';if(!S.cfg.axes||!S.cfg.axes.length)S.cfg.axes=DEFAULT_AXES.slice();S.cfg.currency=S.cfg.currency||'USD'}
function status(){const el=$('#status');let t='',w=false;
  if(Store.mode==='cloud')t=Store.pending?'Saving…':'Saved';
  else if(Store.mode==='slow'){t='Storage is slow, showing cached data';w=true}
  else if(Store.mode==='local'){t='Local mode: saved in this browser only';w=true}
  el.textContent=t;el.className=w?'warn':''}
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2800)}
function upsert(kind,obj){const a=S[kind];const i=a.findIndex(x=>x.id===obj.id);if(i>=0)a[i]=obj;else a.push(obj);Store.put(obj);changed()}
function removeItem(kind,id){S[kind]=S[kind].filter(x=>x.id!==id);Store.del(id);changed()}
function saveMarks(){Store.put(S.marks);changed()}
function saveCfg(){Store.put(S.cfg);changed()}

/* ---------- derived geography ---------- */
function derive(){
  const reg={},cty={},cReg={};
  const bump=(m,key,tier)=>{if(!key||!tier)return;const cur=m[key]||(m[key]={rank:0,want:false});if(tier==='want')cur.want=true;else cur.rank=Math.max(cur.rank,RANK[tier]||0)};
  S.places.forEach(p=>{bump(reg,p.regionKey,p.tier);bump(cty,p.country,p.tier)});
  Object.keys(S.marks.regions).forEach(k=>{const t=S.marks.regions[k];bump(reg,k,t);const f=Geo.a1ByK.get(k);if(f)bump(cty,f.properties.c,t)});
  Object.keys(S.marks.countries).forEach(c=>bump(cty,c,S.marks.countries[c]));
  Object.keys(reg).forEach(k=>{if(reg[k].rank>0){const f=Geo.a1ByK.get(k);if(f)cReg[f.properties.c]=(cReg[f.properties.c]||0)+1}});
  D={cty,reg,cReg};
}
function changed(){derive();if(Geo.ready){Map_.draw();Map_.panelRefresh();Map_.legend()}renderTab()}

/* ---------- helpers ---------- */
const fmtDate=d=>{if(!d)return'';const x=new Date(d+'T12:00:00');return isNaN(x)?d:x.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'})};
const yearOf=d=>d?String(d).slice(0,4):'';
const axes=()=>S.cfg.axes;
const overall=r=>{const v=Object.keys(r||{}).map(k=>r[k]).filter(x=>x>0);return v.length?v.reduce((a,b)=>a+b,0)/v.length:0};
const placeById=id=>S.places.find(p=>p.id===id);
const livedStr=p=>{const y=+p.years||0,m=+p.months||0;return p.tier==='live'&&(y||m)?(y?y+' yr ':'')+(m?m+' mo':''):''};
const cn=c=>Geo.cname.get(c)||c||'';
const days=(a,b)=>{if(!a||!b)return 0;const n=Math.round((new Date(b)-new Date(a))/864e5)+1;return n>0?n:0};
function modal(html,mount){$('#mbox').innerHTML=html;$('#modal').classList.add('on');if(mount)mount($('#mbox'))}
function closeModal(){$('#modal').classList.remove('on');$('#mbox').innerHTML=''}
$('#modal').addEventListener('mousedown',e=>{if(e.target.id==='modal')closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});

/* ---------- map ---------- */
const Map_={W:0,H:0,dpr:1,t:d3.zoomIdentity,proj:null,sel:{c:null,r:null,pt:null},hover:null,raf:0,view:{mode:'regions',tiers:new Set(['layover','day','stay','live','want'])},C:{},zoom:null,ctx:null,
  async load(){
    const base=import.meta.env.BASE_URL;const get=f=>fetch(base+'data/'+f).then(r=>{if(!r.ok)throw new Error(f+' '+r.status);return r.json()});const [t0,t1,cities]=await Promise.all([get('a0.topo.json'),get('a1.topo.json'),get('cities.json')]);
    Geo.a0=topojson.feature(t0,t0.objects[Object.keys(t0.objects)[0]]).features.filter(f=>f.geometry&&f.properties.c!=='ATA');
    Geo.a1=topojson.feature(t1,t1.objects[Object.keys(t1.objects)[0]]).features.filter(f=>f.geometry);
    Geo.cities=cities;
    Geo.a0.concat(Geo.a1).forEach(f=>{if(!f.properties.n)f.properties.n=f.properties.k||'Unnamed'});
    Geo.a0.forEach(f=>{Geo.a0ByC.set(f.properties.c,f);Geo.cname.set(f.properties.c,f.properties.n);if(f.properties.s)Geo.sov++});
    Geo.a1.forEach(f=>{const c=f.properties.c;if(!Geo.a1ByC.has(c))Geo.a1ByC.set(c,[]);Geo.a1ByC.get(c).push(f);if(!Geo.a1ByK.has(f.properties.k))Geo.a1ByK.set(f.properties.k,f)});
    [].concat(Geo.a0,Geo.a1).forEach(f=>{f._geo=d3.geoBounds(f);f._main=mainPoly(f)});
    Geo.ready=true;
  },
  init(){
    const cv=$('#map');this.ctx=cv.getContext('2d');
    this.zoom=d3.zoom().scaleExtent([1,160]).on('zoom',e=>{this.t=e.transform;this.sched()});
    d3.select(cv).call(this.zoom).on('dblclick.zoom',null);
    let down=null;
    cv.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
    cv.addEventListener('click',e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;const r=cv.getBoundingClientRect();this.click(e.clientX-r.left,e.clientY-r.top)});
    cv.addEventListener('mousemove',e=>{const r=cv.getBoundingClientRect();this.move(e.clientX-r.left,e.clientY-r.top)});
    cv.addEventListener('mouseleave',()=>{$('#tip').style.display='none'});
    new ResizeObserver(()=>{clearTimeout(this.rt);this.rt=setTimeout(()=>this.resize(),120)}).observe($('#mapbox'));
    matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{this.readColors();this.draw()});
    this.readColors();
    try{const v=JSON.parse(localStorage.getItem('detour.view')||'null');if(v&&(v.mode==='regions'||v.mode==='countries')&&Array.isArray(v.tiers)){this.view.mode=v.mode;this.view.tiers=new Set(v.tiers)}}catch(e){}
    this.renderView();
    $('#vbar').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;const V=this.view,a=b.dataset.v;
      if(a==='mode')V.mode=b.dataset.m;
      else if(a==='tier'){const t=b.dataset.t;if(V.tiers.has(t))V.tiers.delete(t);else V.tiers.add(t)}
      else if(a==='all')['layover','day','stay','live','want'].forEach(t=>V.tiers.add(t));
      this.renderView();this.draw()});
  },
  renderView(){
    const V=this.view;
    $('#vbar').innerHTML='<div class="seg2">'+[['regions','Regions'],['countries','Countries']].map(m=>'<button data-v="mode" data-m="'+m[0]+'" class="'+(V.mode===m[0]?'on':'')+'">'+m[1]+'</button>').join('')+'</div><div class="vchips">'
      +['layover','day','stay','live','want'].map(t=>'<button class="chip'+(V.tiers.has(t)?' on':'')+'" data-v="tier" data-t="'+t+'"><i class="sw" style="background:'+(t==='want'?'var(--want)':'var(--r'+RANK[t]+')')+'"></i>'+TLABEL[t]+'</button>').join('')+'<button class="chip" data-v="all">All</button></div>';
    try{localStorage.setItem('detour.view',JSON.stringify({mode:V.mode,tiers:Array.from(V.tiers)}))}catch(e){}
  },
  readColors(){const cs=getComputedStyle(document.documentElement);const g=n=>cs.getPropertyValue(n).trim();
    this.C={ocean:g('--ocean'),land:g('--land'),partial:g('--partial'),border:g('--border'),want:g('--want'),wantline:g('--wantline'),accent:g('--accent'),ink:g('--ink'),muted:g('--muted'),panel:g('--panel'),tier:[null,g('--r1'),g('--r2'),g('--r3'),g('--r4')]}},
  resize(){
    if(!Geo.ready)return;
    const box=$('#mapbox');const W=box.clientWidth,H=box.clientHeight;if(W<50||H<50)return;
    this.W=W;this.H=H;this.dpr=window.devicePixelRatio||1;
    const cv=$('#map');cv.width=Math.round(W*this.dpr);cv.height=Math.round(H*this.dpr);
    this.proj=d3.geoNaturalEarth1().fitExtent([[8,8],[W-8,H-8]],{type:'Sphere'});
    const gp=d3.geoPath(this.proj);
    [].concat(Geo.a0,Geo.a1).forEach(f=>{const p=new Path2D();d3.geoPath(this.proj,p)(f);f._p=p;f._b=gp.bounds(f);
      if(f._main){f._bm=gp.bounds(f._main);f._c=gp.centroid(f._main)}});
    this.zoom.extent([[0,0],[W,H]]).translateExtent([[0,0],[W,H]]);
    this.draw();
  },
  sched(){if(this.raf)return;this.raf=requestAnimationFrame(()=>{this.raf=0;this.draw()})},
  draw(){
    if(!this.proj||!Geo.ready)return;
    const ctx=this.ctx,{W,H,dpr,t,C}=this;const k=t.k;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle=C.ocean;ctx.fillRect(0,0,W,H);
    ctx.setTransform(dpr*k,0,0,dpr*k,dpr*t.x,dpr*t.y);
    const vx0=-t.x/k,vy0=-t.y/k,vx1=(W-t.x)/k,vy1=(H-t.y)/k;
    const vis=f=>{const b=f._b;return b[1][0]>=vx0&&b[0][0]<=vx1&&b[1][1]>=vy0&&b[0][1]<=vy1};
    ctx.lineJoin='round';
    // countries
    const V=this.view,showReg=V.mode==='regions';
    ctx.lineWidth=.6/k;ctx.strokeStyle=C.border;
    for(const f of Geo.a0){if(!vis(f))continue;const c=f.properties.c;const st=D.cty[c];let fill=C.land;
      if(st){
        if(showReg){if(st.rank>0)fill=C.partial;else if(st.want&&V.tiers.has('want'))fill=C.want}
        else{if(st.rank>0){if(V.tiers.has(TIERS[st.rank-1].id))fill=C.tier[st.rank]}else if(st.want&&V.tiers.has('want'))fill=C.want}}
      ctx.fillStyle=fill;ctx.fill(f._p);ctx.stroke(f._p)}
    // regions
    const regFill=st=>{if(!st)return null;if(st.rank>0)return V.tiers.has(TIERS[st.rank-1].id)?C.tier[st.rank]:null;return st.want&&V.tiers.has('want')?C.want:null};
    const showAll=k>=2.6;
    if(showAll){ctx.lineWidth=.4/k;ctx.strokeStyle=C.border;
      for(const f of Geo.a1){if(!vis(f))continue;const col=showReg?regFill(D.reg[f.properties.k]):null;
        if(col){ctx.fillStyle=col;ctx.fill(f._p)}
        ctx.stroke(f._p)}}
    else if(showReg){for(const key in D.reg){const col=regFill(D.reg[key]);if(!col)continue;const f=Geo.a1ByK.get(key);if(!f||!f._p||!vis(f))continue;
      ctx.fillStyle=col;
      for(const g of (Geo.a1ByC.get(f.properties.c)||[])){if(g.properties.k===key&&g._p&&vis(g))ctx.fill(g._p)}}}
    // country borders above
    ctx.lineWidth=.9/k;ctx.strokeStyle=C.border;ctx.globalAlpha=.9;
    for(const f of Geo.a0){if(vis(f))ctx.stroke(f._p)}
    ctx.globalAlpha=1;
    // selection + hover
    const outline=(f,w,col)=>{if(!f||!f._p)return;ctx.lineWidth=w/k;ctx.strokeStyle=col;ctx.stroke(f._p)};
    if(this.sel.r)outline(this.sel.r,2.2,C.accent);else if(this.sel.c)outline(this.sel.c,2.2,C.accent);
    if(this.hover&&this.hover!==this.sel.r&&this.hover!==this.sel.c)outline(this.hover,1.4,C.ink);
    // screen-space overlays
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.textAlign='center';ctx.textBaseline='middle';
    const label=(f,txt,minW,size,alpha)=>{if(!f._bm||!f._c||!vis(f))return;const w=(f._bm[1][0]-f._bm[0][0])*k;if(w<minW)return;
      const x=t.x+f._c[0]*k,y=t.y+f._c[1]*k;if(x<0||y<0||x>W||y>H)return;
      ctx.font='500 '+size+'px "DM Sans",sans-serif';ctx.lineWidth=3;ctx.strokeStyle=C.panel;ctx.globalAlpha=alpha;ctx.strokeText(txt,x,y);ctx.fillStyle=C.ink;ctx.fillText(txt,x,y);ctx.globalAlpha=1};
    if(k<3.2){for(const f of Geo.a0)label(f,f.properties.n,k<1.6?70:56,11,.75)}
    if(k>=3.2){for(const f of Geo.a1)label(f,f.properties.n,64,11,.8)}
    // places pins
    for(const p of S.places){if(p.lon==null||p.lat==null)continue;if(p.tier&&!this.view.tiers.has(p.tier))continue;const q=this.proj([p.lon,p.lat]);if(!q)continue;
      const x=t.x+q[0]*k,y=t.y+q[1]*k;if(x<-10||y<-10||x>W+10||y>H+10)continue;
      const want=p.tier==='want';ctx.beginPath();ctx.arc(x,y,want?4:4.5,0,6.283);
      ctx.fillStyle=want?C.want:(C.tier[RANK[p.tier]]||C.accent);ctx.fill();ctx.lineWidth=want?2:1.6;ctx.strokeStyle=want?C.wantline:C.ink;ctx.stroke();
      if(k>=5){ctx.textAlign='left';ctx.font='700 12px "DM Sans",sans-serif';ctx.lineWidth=3;ctx.strokeStyle=C.panel;ctx.strokeText(p.name,x+8,y);ctx.fillStyle=C.ink;ctx.fillText(p.name,x+8,y);ctx.textAlign='center'}}
    if(this.sel.pt){const q=this.proj(this.sel.pt);if(q){const x=t.x+q[0]*k,y=t.y+q[1]*k;ctx.beginPath();ctx.arc(x,y,7,0,6.283);ctx.lineWidth=2;ctx.strokeStyle=C.accent;ctx.stroke()}}
  },
  hit(px,py){
    if(!this.proj)return{};
    const [bx,by]=this.t.invert([px,py]);const ctx=this.ctx;ctx.setTransform(1,0,0,1,0,0);
    let reg=null,cty=null;
    const inb=f=>{const b=f._b;return bx>=b[0][0]&&bx<=b[1][0]&&by>=b[0][1]&&by<=b[1][1]};
    for(const f of Geo.a0){if(inb(f)&&ctx.isPointInPath(f._p,bx,by)){cty=f;break}}
    if(this.t.k>=2.2){for(const f of Geo.a1){if(inb(f)&&ctx.isPointInPath(f._p,bx,by)){reg=f;break}}}
    if(reg&&!cty)cty=Geo.a0ByC.get(reg.properties.c)||null;
    if(!cty&&!reg){/* tiny countries: nearest region */ if(this.t.k<2.2){for(const f of Geo.a1){if(inb(f)&&ctx.isPointInPath(f._p,bx,by)){reg=f;cty=Geo.a0ByC.get(f.properties.c)||null;break}}}}
    const ll=this.proj.invert([bx,by]);
    return{reg,cty,ll};
  },
  move(px,py){
    if(this.mv)return;this.mv=requestAnimationFrame(()=>{this.mv=0;
      const h=this.hit(px,py);const f=h.reg||h.cty;const tip=$('#tip');
      if(f!==this.hover){this.hover=f||null;this.sched()}
      if(f){tip.textContent=h.reg?h.reg.properties.n+', '+cn(h.reg.properties.c):f.properties.n;tip.style.display='block';tip.style.left=Math.min(px+14,this.W-160)+'px';tip.style.top=(py+14)+'px'}else tip.style.display='none'})
  },
  click(px,py){
    const h=this.hit(px,py);
    if(!h.cty&&!h.reg){this.sel={c:null,r:null,pt:null};$('#panel').classList.remove('on');this.draw();return}
    this.sel={c:h.cty,r:h.reg,pt:h.ll};this.panel();this.draw();
  },
  select(cf,rf){this.sel={c:cf,r:rf||null,pt:null};this.panel();this.draw()},
  zoomTo(f){
    const b=f._bm||f._b;if(!b)return;const [x0,y0]=b[0],[x1,y1]=b[1];
    const k=Math.max(1,Math.min(60,.8/Math.max((x1-x0)/this.W,(y1-y0)/this.H)));
    const tr=d3.zoomIdentity.translate(this.W/2-k*(x0+x1)/2,this.H/2-k*(y0+y1)/2).scale(k);
    d3.select($('#map')).transition().duration(700).call(this.zoom.transform,tr);
  },
  tierSeg(cur,act,key){
    return '<div class="seg">'+['','want','layover','day','stay','live'].map(t=>'<button data-act="'+act+'" data-key="'+esc(key)+'" data-tier="'+t+'" class="'+(t===(cur||'')?'on':'')+(t==='want'?' w':'')+'">'+(t===''?'None':TLABEL[t])+'</button>').join('')+'</div>'},
  panel(){
    const el=$('#panel');const {c,r}=this.sel;if(!c&&!r){el.classList.remove('on');return}
    const cf=c||Geo.a0ByC.get(r.properties.c);const ca=cf.properties.c;
    const st=D.cty[ca]||{rank:0};const regs=(Geo.a1ByC.get(ca)||[]);
    const seen=new Set();const uniq=regs.filter(f=>{if(seen.has(f.properties.k))return false;seen.add(f.properties.k);return true}).sort((a,b)=>a.properties.n.localeCompare(b.properties.n));
    const vis=uniq.filter(f=>(D.reg[f.properties.k]||{}).rank>0).length;
    let h='<div style="display:flex;justify-content:space-between;gap:8px"><div><h3>'+esc(cf.properties.n)+'</h3><div class="sub">'+esc(cf.properties.ct||'')+(st.rank?' · '+esc(TIERS[st.rank-1].label):'')+'</div></div><button class="btn ghost sm" data-act="closePanel" style="align-self:flex-start">Close</button></div>';
    if(r){const rk=r.properties.k;const rt=S.marks.regions[rk]||'';const d=D.reg[rk];
      h+='<div class="lbl">Region: '+esc(r.properties.n)+'</div>'+this.tierSeg(rt,'setR',rk)+(d&&d.rank&&!rt?'<div class="sub" style="margin-top:-8px">Shaded from a place you logged here.</div>':'')}
    h+='<div class="lbl">Whole country</div>'+this.tierSeg(S.marks.countries[ca]||'','setC',ca);
    h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px"><button class="btn sm" data-act="zoomC">Zoom to country</button>';
    if(this.sel.pt)h+='<button class="btn accent sm" data-act="addHere">Add a place here</button>';
    h+='</div>';
    if(uniq.length){h+='<div class="lbl">Regions: '+vis+' of '+uniq.length+'</div><div class="prog"><i style="width:'+(100*vis/uniq.length)+'%"></i></div>';
      h+=uniq.map(f=>{const k=f.properties.k;const cur=S.marks.regions[k]||'';const d=D.reg[k];const eff=cur||(d&&d.rank?TIERS[d.rank-1].id:(d&&d.want?'want':''));
        return '<div class="rg"><span data-act="pickR" data-key="'+esc(k)+'" style="cursor:pointer;'+(d&&d.rank?'font-weight:700':'')+'">'+esc(f.properties.n)+'</span><select data-act="selR" data-key="'+esc(k)+'">'+['','want','layover','day','stay','live'].map(t=>'<option value="'+t+'"'+(t===eff?' selected':'')+'>'+(t?TLABEL[t]:'—')+'</option>').join('')+'</select></div>'}).join('')}
    const ps=S.places.filter(p=>p.country===ca);
    if(ps.length){h+='<div class="lbl">Your places here</div>'+ps.map(p=>'<div class="rg" style="grid-template-columns:1fr auto"><span data-act="editPlace" data-id="'+p.id+'" style="cursor:pointer;font-weight:700">'+esc(p.name)+'</span><span class="s" style="color:var(--muted);font-size:12px">'+esc(TLABEL[p.tier]||'')+'</span></div>').join('')}
    el.innerHTML=h;el.classList.add('on');
  },
  panelRefresh(){if($('#panel').classList.contains('on')){const sc=$('#panel').scrollTop;this.panel();$('#panel').scrollTop=sc}},
  legend(){
    const nC=Object.keys(D.cty).filter(c=>D.cty[c].rank>0&&(Geo.a0ByC.get(c)||{properties:{}}).properties.s).length;
    const nAll=Object.keys(D.cty).filter(c=>D.cty[c].rank>0).length;
    const nR=Object.keys(D.reg).filter(k=>D.reg[k].rank>0).length;
    $('#legend').innerHTML='<div class="row">'+TIERS.map(t=>'<span><i class="sw" style="background:var(--r'+t.rank+')"></i>'+t.label+'</span>').join('')+'<span><i class="sw" style="background:var(--want);border-color:var(--wantline)"></i>Want</span></div><div class="nums mono">'+nC+' of '+Geo.sov+' countries · '+nR+' states/provinces · '+S.places.length+' places'+(nAll>nC?' <span style="color:var(--muted);font-weight:400">(+'+(nAll-nC)+' territories)</span>':'')+'</div>';
  }
};
function mainPoly(f){const g=f.geometry;if(g.type==='Polygon')return f;if(g.type!=='MultiPolygon')return f;let best=null,ba=-1;g.coordinates.forEach(c=>{const a=d3.geoArea({type:'Polygon',coordinates:c});if(a>ba){ba=a;best=c}});return{type:'Feature',properties:f.properties,geometry:{type:'Polygon',coordinates:best}}}

$('#panel').addEventListener('click',e=>{try{panelClick(e)}catch(err){console.error(err);toast('Error: '+((err&&err.message)||err))}});
function panelClick(e){
  const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,key=b.dataset.key,tier=b.dataset.tier;
  if(a==='closePanel'){Map_.sel={c:null,r:null,pt:null};$('#panel').classList.remove('on');Map_.draw()}
  else if(a==='setR'){if(tier)S.marks.regions[key]=tier;else delete S.marks.regions[key];saveMarks()}
  else if(a==='setC'){if(tier)S.marks.countries[key]=tier;else delete S.marks.countries[key];saveMarks()}
  else if(a==='zoomC'){const f=Map_.sel.c||Geo.a0ByC.get(Map_.sel.r.properties.c);Map_.zoomTo(f)}
  else if(a==='pickR'){const f=Geo.a1ByK.get(key);Map_.sel.r=f;Map_.sel.pt=null;Map_.panel();Map_.draw();Map_.zoomTo(f)}
  else if(a==='addHere'){const h=Map_.sel;const cf=h.c||Geo.a0ByC.get(h.r.properties.c);placeModal(null,{country:cf.properties.c,regionKey:h.r?h.r.properties.k:'',regionName:h.r?h.r.properties.n:'',lon:+h.pt[0].toFixed(4),lat:+h.pt[1].toFixed(4)})}
  else if(a==='editPlace'){placeModal(placeById(b.dataset.id))}
}
$('#panel').addEventListener('change',e=>{const s=e.target.closest('select[data-act="selR"]');if(!s)return;const k=s.dataset.key,v=s.value;
  if(v)S.marks.regions[k]=v;else delete S.marks.regions[k];saveMarks()});
// map search
const msq=$('#msq');
msq.addEventListener('input',()=>{const q=msq.value.trim().toLowerCase();const box=$('#sugg');if(q.length<2){box.innerHTML='';return}
  const res=[];Geo.a0.forEach(f=>{if(f.properties.n.toLowerCase().includes(q))res.push({t:'c',f})});
  Geo.a1.forEach(f=>{if(res.length<40&&f.properties.n.toLowerCase().includes(q))res.push({t:'r',f})});
  res.sort((a,b)=>(a.f.properties.n.toLowerCase().startsWith(q)?0:1)-(b.f.properties.n.toLowerCase().startsWith(q)?0:1));
  window._sugg=res.slice(0,8);box.innerHTML=window._sugg.map((r,i)=>'<div data-i="'+i+'">'+esc(r.f.properties.n)+(r.t==='r'?' <small>'+esc(cn(r.f.properties.c))+'</small>':' <small>country</small>')+'</div>').join('')});
$('#sugg').addEventListener('click',e=>{const d=e.target.closest('[data-i]');if(!d)return;const r=window._sugg[+d.dataset.i];
  if(r.t==='c'){Map_.select(r.f,null);Map_.zoomTo(r.f)}else{Map_.select(Geo.a0ByC.get(r.f.properties.c),r.f);Map_.zoomTo(r.f)}
  msq.value='';$('#sugg').innerHTML=''});

/* ---------- tag suggestions ---------- */
function allTags(){const c={};S.places.concat(S.exps).forEach(o=>(o.tags||[]).forEach(t=>{c[t]=(c[t]||0)+1}));return Object.keys(c).sort((a,b)=>c[b]-c[a]||a.localeCompare(b))}
function tagPicker(inp){
  const box=document.createElement('div');box.className='chips';box.style.marginTop='6px';inp.insertAdjacentElement('afterend',box);
  const draw=()=>{const parts=inp.value.split(',');const frag=parts[parts.length-1].trim().toLowerCase();const have=new Set(parts.slice(0,-1).map(x=>x.trim().toLowerCase()));
    const opts=allTags().filter(t=>{const l=t.toLowerCase();return !have.has(l)&&l!==frag&&(!frag||l.includes(frag))}).slice(0,14);
    box.innerHTML=opts.map(t=>'<button type="button" class="chip" data-tag="'+esc(t)+'">'+esc(t)+'</button>').join('')};
  inp.addEventListener('input',draw);
  box.addEventListener('mousedown',e=>e.preventDefault());
  box.addEventListener('click',e=>{const b=e.target.closest('[data-tag]');if(!b)return;const parts=inp.value.split(',');parts[parts.length-1]=b.dataset.tag;inp.value=parts.map(x=>x.trim()).filter(Boolean).join(', ')+', ';inp.focus();draw()});
  draw();
}

/* ---------- radar ---------- */
function radar(vals,size){
  const ax=axes(),n=ax.length;if(n<3)return'';const R=size/2-30,cx=size/2,cy=size/2;
  const pt=(i,v)=>{const a=-Math.PI/2+i*2*Math.PI/n;return[cx+Math.cos(a)*R*v/10,cy+Math.sin(a)*R*v/10]};
  let s='<svg viewBox="-60 0 '+(size+120)+' '+size+'" width="100%" style="max-width:'+(size+120)+'px;display:block;margin:0 auto;overflow:visible" role="img" aria-label="Rating radar">';
  [2.5,5,7.5,10].forEach(l=>{s+='<polygon points="'+ax.map((_,i)=>pt(i,l).join(',')).join(' ')+'" fill="none" stroke="var(--line)" stroke-width="1"/>'});
  ax.forEach((a,i)=>{const p=pt(i,10);s+='<line x1="'+cx+'" y1="'+cy+'" x2="'+p[0]+'" y2="'+p[1]+'" stroke="var(--line)"/>';const q=pt(i,11.9);
    s+='<text x="'+q[0]+'" y="'+q[1]+'" font-size="10.5" fill="var(--muted)" text-anchor="'+(Math.abs(q[0]-cx)<6?'middle':q[0]>cx?'start':'end')+'" dominant-baseline="middle">'+esc(a.name.length>14?a.name.slice(0,13)+'…':a.name)+'</text>'});
  const pts=ax.map((a,i)=>pt(i,vals[a.id]||0));
  if(pts.some((p,i)=>(vals[ax[i].id]||0)>0)){s+='<polygon points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="var(--r3)" fill-opacity=".28" stroke="var(--r3)" stroke-width="2" stroke-linejoin="round"/>';
    pts.forEach((p,i)=>{if((vals[ax[i].id]||0)>0)s+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3.5" fill="var(--r3)" stroke="var(--panel)" stroke-width="2"/>'})}
  return s+'</svg>';
}

/* ---------- places ---------- */
const pf={q:'',tier:'',sort:'recent'};
function renderPlaces(){
  const el=$('#c-places');
  let list=S.places.slice();
  if(pf.tier)list=list.filter(p=>p.tier===pf.tier);
  if(pf.q){const q=pf.q.toLowerCase();list=list.filter(p=>(p.name+' '+p.regionName+' '+cn(p.country)).toLowerCase().includes(q))}
  const cmp={recent:(a,b)=>(b.lastVisit||b.firstVisit||'').localeCompare(a.lastVisit||a.firstVisit||''),rating:(a,b)=>overall(b.ratings)-overall(a.ratings),name:(a,b)=>a.name.localeCompare(b.name)};
  list.sort(cmp[pf.sort]);
  el.innerHTML='<div class="bar"><h2>Places</h2><input type="search" id="pq" placeholder="Search" value="'+esc(pf.q)+'" style="width:180px"><select id="ps" style="width:130px"><option value="recent">Most recent</option><option value="rating">Top rated</option><option value="name">A to Z</option></select><button class="btn accent" data-act="newPlace">+ Add place</button></div>'
   +'<div class="chips" style="margin-bottom:14px">'+['','want','layover','day','stay','live'].map(t=>'<button class="chip'+(pf.tier===t?' on':'')+'" data-act="ptier" data-tier="'+t+'">'+(t?TLABEL[t]:'All')+'</button>').join('')+'</div>'
   +(list.length?list.map(p=>{const o=overall(p.ratings);return '<div class="card" data-act="editPlace" data-id="'+p.id+'"><div class="grow"><div class="t">'+esc(p.name)+'</div><div class="s">'+esc([p.regionName,cn(p.country)].filter(Boolean).join(', '))+(p.firstVisit?' · '+esc(fmtDate(p.firstVisit)):'')+(livedStr(p)?' · '+esc(livedStr(p)):'')+'</div></div><span class="pill '+(p.tier==='want'?'want':'t-'+p.tier)+'">'+esc(TLABEL[p.tier]||'')+'</span><div class="score mono">'+(o?o.toFixed(1):'–')+'</div></div>'}).join(''):'<div class="empty">No places yet. Add one here, or tap the map and shade a country or state to start.</div>');
  $('#pq').oninput=e=>{pf.q=e.target.value;const pos=e.target.selectionStart;renderPlaces();const n=$('#pq');n.focus();n.setSelectionRange(pos,pos)};
  $('#ps').value=pf.sort;$('#ps').onchange=e=>{pf.sort=e.target.value;renderPlaces()};
}
function regionFor(lon,lat,c){
  const list=Geo.a1ByC.get(c)||[];const pt=[lon,lat];
  for(const f of list){const b=f._geo;if(lon<b[0][0]||lon>b[1][0]||lat<b[0][1]||lat>b[1][1])continue;if(d3.geoContains(f,pt))return f}
  return null}
function placeModal(p,prefill){
  const isNew=!p;
  p=JSON.parse(JSON.stringify(p||Object.assign({id:uid(),type:'place',name:'',country:'',regionKey:'',regionName:'',lon:null,lat:null,tier:'stay',firstVisit:'',lastVisit:'',nights:'',ratings:{},notes:'',tags:[],elo:1500,matches:0},prefill||{})));
  const countries=Geo.a0.slice().sort((a,b)=>a.properties.n.localeCompare(b.properties.n));
  modal('<h2>'+(isNew?'Add a place':'Edit place')+'</h2>'
   +(isNew?'<div class="f"><label>Find a city</label><input type="search" id="pcity" placeholder="Start typing a city, e.g. Marrakesh" autocomplete="off"><div class="sl" id="pcs" style="display:none"></div></div>':'')
   +'<div class="f"><label>Name</label><input type="text" id="pname" value="'+esc(p.name)+'"></div>'
   +'<div class="two"><div class="f"><label>Country</label><select id="pcountry"><option value="">Choose…</option>'+countries.map(f=>'<option value="'+f.properties.c+'">'+esc(f.properties.n)+'</option>').join('')+'</select></div>'
   +'<div class="f"><label>State / province</label><select id="pregion"></select></div></div>'
   +'<div class="two"><div class="f"><label>Status</label><select id="ptier">'+['want','layover','day','stay','live'].map(t=>'<option value="'+t+'">'+TLABEL[t]+'</option>').join('')+'</select></div>'
   +'<div><div class="f" id="pnwrap"><label>Nights</label><input type="number" id="pnights" min="0" value="'+esc(p.nights)+'"></div><div class="f" id="pywrap" style="display:none"><label>Time lived</label><div class="two"><input type="number" id="pyears" min="0" placeholder="Years" value="'+esc(p.years||'')+'"><input type="number" id="pmonths" min="0" max="11" placeholder="Months" value="'+esc(p.months||'')+'"></div></div></div></div>'
   +'<div class="two"><div class="f"><label>First visit</label><input type="date" id="pfirst" value="'+esc(p.firstVisit)+'"></div><div class="f"><label>Last visit</label><input type="date" id="plast" value="'+esc(p.lastVisit)+'"></div></div>'
   +'<div class="f" id="ppin" style="font-size:13px;color:var(--muted)"></div>'
   +'<div class="lbl">Ratings (0 = not rated)</div><div id="prad"></div><div id="pax"></div>'
   +'<div class="f" style="margin-top:10px"><label>Notes</label><textarea id="pnotes">'+esc(p.notes)+'</textarea></div>'
   +'<div class="f"><label>Tags (comma separated)</label><input type="text" id="ptags" value="'+esc((p.tags||[]).join(', '))+'"></div>'
   +'<div class="acts">'+(isNew?'':'<button class="btn danger" id="pdel">Delete</button>')+'<span class="sp"></span><button class="btn ghost" id="pcancel">Cancel</button><button class="btn accent" id="psave">Save</button></div>',
  box=>{
    const g=id=>$('#'+id,box);
    const fillRegions=()=>{const c=g('pcountry').value;const list=(Geo.a1ByC.get(c)||[]);const seen=new Set();const u=list.filter(f=>!seen.has(f.properties.k)&&seen.add(f.properties.k)).sort((a,b)=>a.properties.n.localeCompare(b.properties.n));
      g('pregion').innerHTML='<option value="">Whole country (no specific region)</option>'+u.map(f=>'<option value="'+esc(f.properties.k)+'">'+esc(f.properties.n)+'</option>').join('');g('pregion').value=p.regionKey&&Geo.a1ByK.has(p.regionKey)&&Geo.a1ByK.get(p.regionKey).properties.c===c?p.regionKey:''};
    const pin=()=>{g('ppin').innerHTML=(p.lon!=null?'Pinned at '+p.lat+', '+p.lon+' <button class="btn ghost sm" id="unpin">clear pin</button>':'No map pin. Pick a city from search, or add a place from the map, to drop one.');const u=g('unpin');if(u)u.onclick=()=>{p.lon=null;p.lat=null;pin()}};
    g('pcountry').value=p.country;fillRegions();g('ptier').value=p.tier;pin();const tg=()=>{const l=g('ptier').value==='live';g('pnwrap').style.display=l?'none':'';g('pywrap').style.display=l?'':'none'};tg();g('ptier').onchange=tg;
    g('pcountry').onchange=()=>{p.regionKey='';fillRegions()};
    const ax=()=>{g('pax').innerHTML=axes().map(a=>'<div class="ax"><span>'+esc(a.name)+'</span><input type="range" min="0" max="10" step="1" data-ax="'+a.id+'" value="'+(p.ratings[a.id]||0)+'"><b>'+(p.ratings[a.id]||'–')+'</b></div>').join('');
      g('prad').innerHTML=radar(p.ratings,300)};
    ax();
    g('pax').addEventListener('input',e=>{const r=e.target.closest('[data-ax]');if(!r)return;p.ratings[r.dataset.ax]=+r.value;r.nextElementSibling.textContent=r.value>0?r.value:'–';g('prad').innerHTML=radar(p.ratings,300)});
    if(isNew){const inp=g('pcity'),sl=g('pcs');
      inp.oninput=()=>{const q=inp.value.trim().toLowerCase();if(q.length<2){sl.style.display='none';return}
        const res=[];for(const c of Geo.cities){if(c[0].toLowerCase().startsWith(q)){res.push(c);if(res.length>=8)break}}
        if(res.length<8)for(const c of Geo.cities){if(res.length>=8)break;if(!c[0].toLowerCase().startsWith(q)&&c[0].toLowerCase().includes(q))res.push(c)}
        window._cres=res;sl.style.display=res.length?'block':'none';sl.innerHTML=res.map((c,i)=>'<div data-i="'+i+'">'+esc(c[0])+' <small style="color:var(--muted)">'+esc(c[2]?c[2]+', ':'')+esc(cn(c[1]))+'</small></div>').join('')};
      sl.onclick=e=>{const d=e.target.closest('[data-i]');if(!d)return;const c=window._cres[+d.dataset.i];
        g('pname').value=c[0];p.lon=c[3];p.lat=c[4];g('pcountry').value=c[1];
        const f=regionFor(c[3],c[4],c[1])||(Geo.a1ByC.get(c[1])||[]).find(x=>x.properties.n===c[2]);p.regionKey=f?f.properties.k:'';fillRegions();pin();sl.style.display='none';inp.value=''}}
    g('pcancel').onclick=closeModal;tagPicker(g('ptags'));
    if(!isNew)g('pdel').onclick=()=>{if(g('pdel').dataset.sure){removeItem('places',p.id);closeModal()}else{g('pdel').dataset.sure=1;g('pdel').textContent='Tap again to delete'}};
    g('psave').onclick=()=>{
      const name=g('pname').value.trim();if(!name){toast('Give it a name');return}
      if(!g('pcountry').value){toast('Pick a country');return}
      p.name=name;p.country=g('pcountry').value;p.regionKey=g('pregion').value;p.regionName=p.regionKey?Geo.a1ByK.get(p.regionKey).properties.n:'';
      p.tier=g('ptier').value;p.nights=g('pnights').value;p.years=g('pyears').value;p.months=g('pmonths').value;p.firstVisit=g('pfirst').value;p.lastVisit=g('plast').value;p.notes=g('pnotes').value;
      p.tags=g('ptags').value.split(',').map(s=>s.trim()).filter(Boolean);
      Object.keys(p.ratings).forEach(k=>{if(!p.ratings[k])delete p.ratings[k]});
      if(!p.regionKey&&p.tier!=='want'){const cur=RANK[S.marks.countries[p.country]]||0;if(RANK[p.tier]>cur){S.marks.countries[p.country]=p.tier;Store.put(S.marks)}}upsert('places',p);closeModal();toast('Saved '+p.name)}
  });
}

/* ---------- experiences ---------- */
const ef={cat:'',q:''};
function renderLog(){
  const el=$('#c-log');let list=S.exps.slice();
  if(ef.cat)list=list.filter(x=>x.cat===ef.cat);
  if(ef.q){const q=ef.q.toLowerCase();list=list.filter(x=>(x.title+' '+(x.notes||'')+' '+(x.tags||[]).join(' ')).toLowerCase().includes(q))}
  list.sort((a,b)=>((b.date||'')+(b.time||'')).localeCompare((a.date||'')+(a.time||'')));
  let h='<div class="bar"><h2>Experience log</h2><input type="search" id="eq" placeholder="Search" value="'+esc(ef.q)+'" style="width:180px"><button class="btn accent" data-act="newExp">+ Log experience</button></div>'
   +'<div class="chips" style="margin-bottom:14px"><button class="chip'+(ef.cat===''?' on':'')+'" data-act="ecat" data-cat="">All</button>'+CATS.map(c=>'<button class="chip'+(ef.cat===c?' on':'')+'" data-act="ecat" data-cat="'+esc(c)+'">'+esc(c)+'</button>').join('')+'</div>';
  if(!list.length)h+='<div class="empty">Nothing logged yet. Meals, hikes, rounds of disc golf, strangers who changed your day, all of it goes here.</div>';
  let last='';
  list.forEach(x=>{const g=x.date?new Date(x.date+'T12:00:00').toLocaleDateString(undefined,{month:'long',year:'numeric'}):'No date';if(g!==last){h+='<div class="grp">'+esc(g)+'</div>';last=g}
    const pl=placeById(x.placeId);
    h+='<div class="card" data-act="editExp" data-id="'+x.id+'"><div class="grow"><div class="t">'+esc(x.title)+'</div><div class="s">'+esc(x.cat)+(pl?' · '+esc(pl.name):'')+(x.date?' · '+esc(fmtDate(x.date)):'')+(x.time?' '+esc(x.time):'')+(x.score?' · '+esc(x.score):'')+'</div></div><div class="score mono">'+(x.rating?x.rating:'–')+'</div></div>'});
  el.innerHTML=h;
  $('#eq').oninput=e=>{ef.q=e.target.value;const pos=e.target.selectionStart;renderLog();const n=$('#eq');n.focus();n.setSelectionRange(pos,pos)};
}
function expModal(x,prefill){
  const isNew=!x;x=JSON.parse(JSON.stringify(x||Object.assign({id:uid(),type:'exp',title:'',cat:'Food',placeId:'',date:new Date().toISOString().slice(0,10),time:'',rating:0,score:'',notes:'',tags:[]},prefill||{})));
  const ps=S.places.slice().sort((a,b)=>a.name.localeCompare(b.name));
  modal('<h2>'+(isNew?'Log an experience':'Edit experience')+'</h2>'
   +'<div class="f"><label>What happened</label><input type="text" id="xt" value="'+esc(x.title)+'" placeholder="Best shawarma of my life"></div>'
   +'<div class="two"><div class="f"><label>Type</label><select id="xc">'+CATS.map(c=>'<option>'+esc(c)+'</option>').join('')+'</select></div>'
   +'<div class="f"><label>Place</label><select id="xp"><option value="">None</option>'+ps.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></div></div>'
   +'<div class="two"><div class="f"><label>Date</label><input type="date" id="xd" value="'+esc(x.date)+'"></div><div class="f"><label>Time</label><input type="time" id="xtm" value="'+esc(x.time)+'"></div></div>'
   +'<div class="f"><label>Rating</label><div class="ax" style="grid-template-columns:1fr 28px"><input type="range" min="0" max="10" step="1" id="xr" value="'+(x.rating||0)+'"><b id="xrv">'+(x.rating||'–')+'</b></div></div>'
   +'<div class="f"><label id="xdl">Details</label><input type="text" id="xs" value="'+esc(x.score)+'" placeholder="Score, distance, price, anything short"></div>'
   +'<div class="f"><label>Notes</label><textarea id="xn">'+esc(x.notes)+'</textarea></div>'
   +'<div class="f"><label>Tags (comma separated)</label><input type="text" id="xtg" value="'+esc((x.tags||[]).join(', '))+'"></div>'
   +'<div class="acts">'+(isNew?'':'<button class="btn danger" id="xdel">Delete</button>')+'<span class="sp"></span><button class="btn ghost" id="xcancel">Cancel</button><button class="btn accent" id="xsave">Save</button></div>',
  box=>{const g=id=>$('#'+id,box);g('xc').value=x.cat;g('xp').value=x.placeId||'';
    const lab=()=>{g('xdl').textContent=g('xc').value==='Disc golf'?'Score (e.g. -4 or 54)':'Details';};lab();g('xc').onchange=lab;
    g('xr').oninput=()=>{g('xrv').textContent=g('xr').value>0?g('xr').value:'–'};
    g('xcancel').onclick=closeModal;tagPicker(g('xtg'));
    if(!isNew)g('xdel').onclick=()=>{if(g('xdel').dataset.sure){removeItem('exps',x.id);closeModal()}else{g('xdel').dataset.sure=1;g('xdel').textContent='Tap again to delete'}};
    g('xsave').onclick=()=>{const t=g('xt').value.trim();if(!t){toast('Give it a title');return}
      x.title=t;x.cat=g('xc').value;x.placeId=g('xp').value;x.date=g('xd').value;x.time=g('xtm').value;x.rating=+g('xr').value;x.score=g('xs').value.trim();x.notes=g('xn').value;x.tags=g('xtg').value.split(',').map(s=>s.trim()).filter(Boolean);
      upsert('exps',x);closeModal();toast('Logged')}});
}

/* ---------- trips ---------- */
function renderTrips(){
  const el=$('#c-trips');const list=S.trips.slice().sort((a,b)=>(b.start||'').localeCompare(a.start||''));
  let h='<div class="bar"><h2>Trips</h2><button class="btn accent" data-act="newTrip">+ New trip</button></div>';
  if(!list.length)h+='<div class="empty">No trips yet. A trip groups places, dates, spending, languages used and a journal.</div>';
  list.forEach(t=>{const d=days(t.start,t.end);const names=(t.placeIds||[]).map(id=>(placeById(id)||{}).name).filter(Boolean);
    h+='<div class="card" data-act="editTrip" data-id="'+t.id+'"><div class="grow"><div class="t">'+esc(t.name)+'</div><div class="s">'+esc(fmtDate(t.start))+(t.end?' to '+esc(fmtDate(t.end)):'')+(d?' · '+d+' day'+(d>1?'s':''):'')+(names.length?' · '+esc(names.slice(0,3).join(', '))+(names.length>3?' +'+(names.length-3):''):'')+'</div></div>'+(t.cost?'<div class="s mono">'+esc(t.currency||'')+' '+Number(t.cost).toLocaleString()+'</div>':'')+'</div>'});
  el.innerHTML=h;
}
function tripModal(t){
  const isNew=!t;t=JSON.parse(JSON.stringify(t||{id:uid(),type:'trip',name:'',start:'',end:'',placeIds:[],transport:'',cost:'',currency:S.cfg.currency,languages:[],words:'',notes:''}));
  const ps=S.places.slice().sort((a,b)=>a.name.localeCompare(b.name));
  modal('<h2>'+(isNew?'New trip':'Edit trip')+'</h2>'
   +'<div class="f"><label>Name</label><input type="text" id="tn" value="'+esc(t.name)+'" placeholder="Morocco, summer 2027"></div>'
   +'<div class="two"><div class="f"><label>Start</label><input type="date" id="ts" value="'+esc(t.start)+'"></div><div class="f"><label>End</label><input type="date" id="te" value="'+esc(t.end)+'"></div></div>'
   +'<div class="f"><label>Places on this trip</label>'+(ps.length?'<div class="checks" id="tp">'+ps.map(p=>'<label><input type="checkbox" value="'+p.id+'"'+((t.placeIds||[]).includes(p.id)?' checked':'')+'>'+esc(p.name)+' <small style="color:var(--muted)">'+esc(cn(p.country))+'</small></label>').join('')+'</div>':'<div class="s" style="color:var(--muted)">Add places first, then link them here.</div>')+'</div>'
   +'<div class="two"><div class="f"><label>Total cost</label><input type="number" id="tc" min="0" step="any" value="'+esc(t.cost)+'"></div><div class="f"><label>Currency</label><input type="text" id="tcur" value="'+esc(t.currency)+'"></div></div>'
   +'<div class="f"><label>Transport</label><input type="text" id="tt" value="'+esc(t.transport)+'" placeholder="Flights, trains, rental car…"></div>'
   +'<div class="f"><label>Languages used (comma separated)</label><input type="text" id="tl" value="'+esc((t.languages||[]).join(', '))+'"></div>'
   +'<div class="f"><label>Words and phrases picked up</label><textarea id="tw">'+esc(t.words)+'</textarea></div>'
   +'<div class="f"><label>Journal</label><textarea id="tj" style="min-height:120px">'+esc(t.notes)+'</textarea></div>'
   +'<div id="tx"></div>'
   +'<div class="acts">'+(isNew?'':'<button class="btn danger" id="tdel">Delete</button>')+'<span class="sp"></span><button class="btn ghost" id="tcancel">Cancel</button><button class="btn accent" id="tsave">Save</button></div>',
  box=>{const g=id=>$('#'+id,box);
    const during=()=>{const a=g('ts').value,b=g('te').value;if(!a||!b){g('tx').innerHTML='';return}const l=S.exps.filter(x=>x.date>=a&&x.date<=b).sort((p,q)=>p.date.localeCompare(q.date));
      g('tx').innerHTML=l.length?'<div class="lbl">Logged during these dates</div>'+l.map(x=>'<div style="font-size:14px;margin:3px 0">'+esc(fmtDate(x.date))+' · '+esc(x.title)+(x.rating?' ('+x.rating+')':'')+'</div>').join(''):''};
    during();g('ts').onchange=during;g('te').onchange=during;
    g('tcancel').onclick=closeModal;
    if(!isNew)g('tdel').onclick=()=>{if(g('tdel').dataset.sure){removeItem('trips',t.id);closeModal()}else{g('tdel').dataset.sure=1;g('tdel').textContent='Tap again to delete'}};
    g('tsave').onclick=()=>{const n=g('tn').value.trim();if(!n){toast('Name the trip');return}
      t.name=n;t.start=g('ts').value;t.end=g('te').value;t.placeIds=g('tp')?$$('input:checked',g('tp')).map(i=>i.value):[];t.cost=g('tc').value;t.currency=g('tcur').value.trim();t.transport=g('tt').value;
      t.languages=g('tl').value.split(',').map(s=>s.trim()).filter(Boolean);t.words=g('tw').value;t.notes=g('tj').value;
      upsert('trips',t);closeModal();toast('Saved '+n)}});
}

/* ---------- rank (head to head) ---------- */
let duel=null;
function pickDuel(){
  const ps=S.places.filter(p=>p.tier!=='want');if(ps.length<2){duel=null;return}
  const w=ps.slice().sort((a,b)=>(a.matches||0)-(b.matches||0)+(Math.random()-.5)*2);
  const a=w[0];const rest=ps.filter(p=>p!==a);
  const near=rest.sort((x,y)=>Math.abs((x.elo||1500)-(a.elo||1500))-Math.abs((y.elo||1500)-(a.elo||1500))+(Math.random()-.5)*60)[0];
  duel=Math.random()<.5?[a,near]:[near,a];
}
function vote(winId){
  const [a,b]=duel;const w=a.id===winId?a:b,l=a.id===winId?b:a;
  const ew=w.elo||1500,el=l.elo||1500,exp=1/(1+Math.pow(10,(el-ew)/400));
  w.elo=Math.round(ew+32*(1-exp));l.elo=Math.round(el-32*(1-exp));w.matches=(w.matches||0)+1;l.matches=(l.matches||0)+1;
  Store.put(w);Store.put(l);Store.mirror();pickDuel();renderRank();
}
function renderRank(){
  const el=$('#c-rank');const ps=S.places.filter(p=>p.tier!=='want');
  if(!duel||!ps.find(p=>p.id===duel[0].id)||!ps.find(p=>p.id===duel[1].id))pickDuel();
  let h='<div class="bar"><h2>Head to head</h2></div>';
  if(!duel)h+='<div class="empty">Log at least two visited places, then come back to fight them against each other.</div>';
  else h+='<div class="s" style="color:var(--muted)">Which one was better overall? Go with your gut. Your ranking builds itself.</div><div class="vs">'+duel.map(p=>'<button data-act="vote" data-id="'+p.id+'">'+esc(p.name)+'<small>'+esc([p.regionName,cn(p.country)].filter(Boolean).join(', '))+'</small></button>').join('')+'</div><div style="text-align:center"><button class="btn ghost sm" data-act="skipDuel">Can\'t compare these</button></div>';
  const rk=ps.filter(p=>p.matches>0).sort((a,b)=>b.elo-a.elo);
  if(rk.length){h+='<div class="grp">Your ranking</div>'+rk.map((p,i)=>'<div class="card" data-act="editPlace" data-id="'+p.id+'"><div class="score mono" style="text-align:left;min-width:34px">'+(i+1)+'</div><div class="grow"><div class="t">'+esc(p.name)+'</div><div class="s">'+esc(cn(p.country))+' · '+p.matches+' match'+(p.matches>1?'es':'')+'</div></div><div class="s mono">'+p.elo+'</div></div>').join('')+'<div style="margin-top:10px"><button class="btn ghost sm" data-act="resetRank">Reset ranking</button></div>'}
  el.innerHTML=h;
}

/* ---------- stats ---------- */
let sy='all';
function hbars(rows,max){const m=max||Math.max.apply(null,rows.map(r=>r[1]).concat([1]));return rows.map(r=>'<div class="hb"><span>'+esc(r[0])+'</span><i style="width:'+Math.max(0,100*r[1]/m)+'%"></i><em class="mono">'+esc(r[2]!=null?r[2]:r[1])+'</em></div>').join('')}
function renderStats(){
  const el=$('#c-stats');
  const years=Array.from(new Set([].concat(S.places.map(p=>yearOf(p.firstVisit)),S.exps.map(x=>yearOf(x.date)),S.trips.map(t=>yearOf(t.start))).filter(Boolean))).sort().reverse();
  const inY=d=>sy==='all'||yearOf(d)===sy;
  const P=S.places.filter(p=>p.tier!=='want'&&inY(p.firstVisit)),X=S.exps.filter(x=>inY(x.date)),T=S.trips.filter(t=>inY(t.start));
  const nC=Object.keys(D.cty).filter(c=>D.cty[c].rank>0&&(Geo.a0ByC.get(c)||{properties:{}}).properties.s).length;
  const nR=Object.keys(D.reg).filter(k=>D.reg[k].rank>0).length;
  const tripDays=T.reduce((a,t)=>a+days(t.start,t.end),0);
  const spend=T.reduce((a,t)=>a+(+t.cost||0),0);
  let h='<div class="bar"><h2>Stats</h2><select id="sy" style="width:130px"><option value="all">All time</option>'+years.map(y=>'<option>'+y+'</option>').join('')+'</select></div>'
   +'<div class="grid"><div class="kpi"><b>'+nC+'</b><span>countries of '+Geo.sov+' (all time)</span></div><div class="kpi"><b>'+nR+'</b><span>states / provinces (all time)</span></div>'
   +'<div class="kpi"><b>'+P.length+'</b><span>places visited'+(sy==='all'?'':' in '+sy)+'</span></div><div class="kpi"><b>'+X.length+'</b><span>experiences logged</span></div>'
   +'<div class="kpi"><b>'+T.length+'</b><span>trips</span></div><div class="kpi"><b>'+tripDays+'</b><span>days on the road</span></div>'
   +(spend?'<div class="kpi"><b>'+Math.round(spend).toLocaleString()+'</b><span>spent'+(tripDays?' · '+Math.round(spend/tripDays).toLocaleString()+' per day':'')+'</span></div>':'')+'</div>';
  const top=S.places.filter(p=>overall(p.ratings)>0&&inY(p.firstVisit)||(sy==='all'&&overall(p.ratings)>0)).sort((a,b)=>overall(b.ratings)-overall(a.ratings)).slice(0,6);
  if(top.length)h+='<div class="sec"><h3>Top rated places</h3>'+hbars(top.map(p=>[p.name,overall(p.ratings),overall(p.ratings).toFixed(1)]),10)+'</div>';
  const av=axes().map(a=>{const v=S.places.map(p=>p.ratings&&p.ratings[a.id]).filter(Boolean);return[a.name,v.length?v.reduce((x,y)=>x+y,0)/v.length:0,v.length?(v.reduce((x,y)=>x+y,0)/v.length).toFixed(1):'–']}).filter(r=>r[1]>0);
  if(av.length)h+='<div class="sec"><h3>Average rating by trait (all places)</h3>'+hbars(av,10)+'</div>';
  if(sy==='all'&&years.length){const yr=years.slice().reverse().map(y=>[y,S.trips.filter(t=>yearOf(t.start)===y).reduce((a,t)=>a+days(t.start,t.end),0)]);h+='<div class="sec"><h3>Days on the road by year</h3>'+hbars(yr)+'</div>'}
  const cc={};X.forEach(x=>cc[x.cat]=(cc[x.cat]||0)+1);const cr=Object.keys(cc).sort((a,b)=>cc[b]-cc[a]).map(k=>[k,cc[k]]);
  if(cr.length)h+='<div class="sec"><h3>Experiences by type</h3>'+hbars(cr)+'</div>';
  const lc={};T.forEach(t=>(t.languages||[]).forEach(l=>lc[l]=(lc[l]||0)+1));const lr=Object.keys(lc).sort((a,b)=>lc[b]-lc[a]).map(k=>[k,lc[k]]);
  if(lr.length)h+='<div class="sec"><h3>Languages used (trips)</h3>'+hbars(lr)+'</div>';
  const ct={};S.places.filter(p=>p.tier!=='want').forEach(p=>ct[p.country]=(ct[p.country]||0)+1);const cr2=Object.keys(ct).sort((a,b)=>ct[b]-ct[a]).slice(0,8).map(k=>[cn(k),ct[k]]);
  if(cr2.length)h+='<div class="sec"><h3>Most places by country</h3>'+hbars(cr2)+'</div>';
  if(!S.places.length&&!S.exps.length&&!S.trips.length)h+='<div class="empty">Stats show up once you log some places, experiences and trips.</div>';
  el.innerHTML=h;$('#sy').value=sy;$('#sy').onchange=e=>{sy=e.target.value;renderStats()};
}

/* ---------- settings ---------- */
function renderConfig(){
  const el=$('#c-config');
  el.innerHTML='<div class="bar"><h2>Settings</h2></div>'
   +'<div class="sec"><h3>Rating traits</h3><div class="s" style="color:var(--muted);margin-bottom:8px">These are the sliders on every place. Rename them, add your own, or drop ones you never use. Old ratings stay saved even if a trait is hidden.</div><div id="axl">'
   +axes().map((a,i)=>'<div class="rg" style="grid-template-columns:1fr auto"><input type="text" data-i="'+i+'" value="'+esc(a.name)+'"><button class="btn ghost sm" data-act="delAx" data-i="'+i+'">Remove</button></div>').join('')
   +'</div><div style="display:flex;gap:8px;margin-top:8px"><input type="text" id="newax" placeholder="New trait, e.g. Nightlife"><button class="btn sm" data-act="addAx">Add</button></div></div>'
   +'<div class="sec"><h3>Default currency</h3><input type="text" id="cur" value="'+esc(S.cfg.currency)+'" style="max-width:120px"></div>'
   +'<div class="sec"><h3>Backup</h3><div class="s" style="color:var(--muted);margin-bottom:10px">Your data is saved automatically. A backup file is still worth having.</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="export">Download backup (JSON)</button><button class="btn ghost" data-act="copyJson">Copy JSON</button><label class="btn ghost" style="cursor:pointer">Restore from file<input type="file" id="imp" accept=".json,application/json" style="display:none"></label></div></div>'
   +'<div class="sec"><h3>Storage</h3><div class="s" id="stinfo" style="color:var(--muted)"></div></div>';
  $('#stinfo').textContent=Store.mode==='cloud'?'Synced to your account storage for this artifact. '+S.places.length+' places, '+S.exps.length+' experiences, '+S.trips.length+' trips.':'Not connected to account storage right now. Data is kept in this browser only until it reconnects.';
  $('#axl').oninput=e=>{const i=e.target.dataset.i;if(i==null)return;S.cfg.axes[+i].name=e.target.value;clearTimeout(renderConfig.t);renderConfig.t=setTimeout(()=>Store.put(S.cfg),500)};
  $('#cur').onchange=e=>{S.cfg.currency=e.target.value.trim()||'USD';Store.put(S.cfg)};
  $('#imp').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>importJson(r.result);r.readAsText(f)};
}
function exportData(){return JSON.stringify({app:'detour',version:1,exported:new Date().toISOString(),places:S.places,exps:S.exps,trips:S.trips,marks:S.marks,cfg:S.cfg},null,1)}
async function doExport(){
  const text=exportData();const fn='detour-backup-'+new Date().toISOString().slice(0,10)+'.json';
  if(typeof claude==='undefined'){const u=URL.createObjectURL(new Blob([text],{type:'application/json'}));const l=document.createElement('a');l.href=u;l.download=fn;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);return}
  try{const dl=await claude.use('downloads');if(dl){try{await dl.save({filename:fn,data:new Blob([text],{type:'application/json'})});return}catch(e1){try{await dl.save({filename:fn,data:text});return}catch(e2){}}}}catch(e){}
  modal('<h2>Backup</h2><div class="s" style="color:var(--muted);margin-bottom:8px">Downloads are blocked here. Copy this text and save it as a .json file.</div><textarea id="bk" style="min-height:240px;font-family:monospace;font-size:12px">'+esc(text)+'</textarea><div class="acts"><span class="sp"></span><button class="btn ghost" id="bkc">Close</button></div>',b=>{$('#bkc',b).onclick=closeModal;$('#bk',b).select()})}
function importJson(txt){
  let j;try{j=JSON.parse(txt)}catch(e){toast('That file is not valid JSON');return}
  if(!j||!Array.isArray(j.places)){toast('Not a Detour backup');return}
  modal('<h2>Restore backup</h2><div class="s">This file has '+j.places.length+' places, '+(j.exps||[]).length+' experiences and '+(j.trips||[]).length+' trips.</div><div class="acts"><button class="btn ghost" id="rc">Cancel</button><span class="sp"></span><button class="btn" id="rm">Merge into current</button><button class="btn danger" id="rr">Replace everything</button></div>',b=>{
    $('#rc',b).onclick=closeModal;
    const apply=replace=>{
      const mergeK=(k,t)=>{const inc=(j[k]||[]).map(o=>Object.assign({},o,{type:t}));if(replace){S[k].forEach(o=>Store.del(o.id));S[k]=[]}inc.forEach(o=>{const i=S[k].findIndex(x=>x.id===o.id);if(i>=0)S[k][i]=o;else S[k].push(o);Store.put(o,true)})};
      mergeK('places','place');mergeK('exps','exp');mergeK('trips','trip');
      if(j.marks){if(replace){S.marks={id:'marks',type:'marks',countries:j.marks.countries||{},regions:j.marks.regions||{}}}else{Object.assign(S.marks.countries,j.marks.countries||{});Object.assign(S.marks.regions,j.marks.regions||{})}Store.put(S.marks,true)}
      if(j.cfg&&replace){S.cfg=Object.assign({id:'cfg',type:'cfg'},j.cfg);Store.put(S.cfg,true)}
      fixS();Store.mirror();closeModal();changed();toast('Restored')};
    $('#rm',b).onclick=()=>apply(false);$('#rr',b).onclick=()=>apply(true)})}

/* ---------- global events ---------- */
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b||b.closest('#panel'))return;const a=b.dataset.act;
  if(a==='newPlace')placeModal();else if(a==='editPlace')placeModal(placeById(b.dataset.id));
  else if(a==='ptier'){pf.tier=b.dataset.tier;renderPlaces()}
  else if(a==='newExp')expModal();else if(a==='editExp')expModal(S.exps.find(x=>x.id===b.dataset.id));
  else if(a==='ecat'){ef.cat=b.dataset.cat;renderLog()}
  else if(a==='newTrip')tripModal();else if(a==='editTrip')tripModal(S.trips.find(x=>x.id===b.dataset.id));
  else if(a==='vote')vote(b.dataset.id);
  else if(a==='skipDuel'){pickDuel();renderRank()}
  else if(a==='resetRank'){S.places.forEach(p=>{p.elo=1500;p.matches=0;Store.put(p)});duel=null;renderRank()}
  else if(a==='delAx'){S.cfg.axes.splice(+b.dataset.i,1);Store.put(S.cfg);renderConfig()}
  else if(a==='addAx'){const v=$('#newax').value.trim();if(!v)return;S.cfg.axes.push({id:'ax'+uid(),name:v});Store.put(S.cfg);renderConfig()}
  else if(a==='export')doExport();
  else if(a==='copyJson'){const t=exportData();(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Copied'),()=>doExportModal(t))}
});
function doExportModal(t){modal('<h2>Backup</h2><textarea id="bk" style="min-height:240px;font-family:monospace;font-size:12px">'+esc(t)+'</textarea><div class="acts"><span class="sp"></span><button class="btn ghost" id="bkc">Close</button></div>',b=>{$('#bkc',b).onclick=closeModal;$('#bk',b).select()})}

/* ---------- tabs ---------- */
const TABS=[['map','Map'],['places','Places'],['log','Log'],['trips','Trips'],['rank','Rank'],['stats','Stats'],['config','Settings']];
$('#nav').innerHTML=TABS.map(t=>'<button data-tab="'+t[0]+'">'+t[1]+'</button>').join('');
$('#nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)go(b.dataset.tab)});
function go(t){tab=t;try{history.replaceState(null,'','#'+t)}catch(e){location.hash=t}render()}
function render(){
  $$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  $$('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+tab));
  if(tab==='map'&&Geo.ready){requestAnimationFrame(()=>{if(!Map_.proj||Map_.W!==$('#mapbox').clientWidth)Map_.resize();else Map_.draw()});Map_.legend()}
  renderTab();
}
function renderTab(){
  if(tab==='places')renderPlaces();else if(tab==='log')renderLog();else if(tab==='trips')renderTrips();
  else if(tab==='rank')renderRank();else if(tab==='stats')renderStats();else if(tab==='config')renderConfig();
}
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h)&&h!==tab){tab=h;render()}});

/* ---------- boot ---------- */
(async function(){
  const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h))tab=h;
  Store.loadLocal();status();
  try{await Map_.load();Map_.init();}catch(e){console.error(e);$('#v-map').insertAdjacentHTML('afterbegin','<div class="empty" style="position:relative;z-index:3">Map failed to load: '+esc((e&&e.message)||e)+'</div>')}
  derive();render();Map_.resize();Map_.legend();
  Store.init();
})();
})();
