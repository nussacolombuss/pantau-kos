/* ══ Efek gerak default (Khalid) ══
   GSAP + ScrollTrigger: judul muncul per kata saat discroll.
   Motion: card masuk, hover (mouse), tekan (sentuh).
   Lenis: smooth scroll roda mouse/trackpad (sentuhan di HP tetap scroll bawaan).
   Pasang SETELAH gsap.min.js, ScrollTrigger.min.js, motion.min.js, lenis.min.js (urutan itu), di akhir <body>.
   Atur lewat window.GERAK_CONFIG sebelum skrip ini. Semua opsi opsional.
   Aman: mati otomatis kalau "kurangi gerakan" aktif atau localStorage[killKey]="0"; elemen tidak pernah tertinggal tersembunyi (pengaman waktu);
   kalau pustaka tidak ada, tidak melakukan apa-apa. Tidak menyentuh angka atau data. */
(function(){"use strict";
  const C=Object.assign({
    titles:"h2,h3",                      /* judul yang dipecah per kata. Hanya teks murni, maksimal 80 huruf */
    cards:".card",                       /* blok yang masuk dengan animasi. Boleh banyak selektor, pisah koma */
    skip:".modal,.sheet,dialog,.toast,nav,header",  /* di dalam ini tidak dianimasikan */
    locks:".modal:not([hidden]),.sheet:not([hidden]),dialog[open]", /* selektor yang kalau ada = smooth scroll utama dihentikan */
    lockClass:"",                        /* kelas di <html> yang berarti halaman penuh/overlay terbuka (opsional) */
    navClick:"nav a,nav button,[role=tab]", /* klik di sini = pindah halaman: animasi boleh jalan lagi untuk yang sudah terlihat */
    innerScroller:null,                  /* fungsi () => elemen yang scroll sendiri (halaman penuh) atau null. Dapat instance Lenis sendiri */
    killKey:"gerak-off",
    wordFilter:"",                       /* kalau teks judul cocok regex ini, jangan dipecah (mis. nominal uang) */
    hoverLift:3,pressScale:.975,ease:[.23,1,.32,1]
  },window.GERAK_CONFIG||{});
  try{if(localStorage.getItem(C.killKey)==="0")return}catch(e){}
  const RMQ=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)");if(RMQ&&RMQ.matches)return;
  const G=window.gsap,ST=window.ScrollTrigger,M=window.Motion,L=window.Lenis,root=document.documentElement;
  const hasG=!!(G&&ST),hasM=!!(M&&M.animate&&M.inView);
  if(!hasG&&!hasM&&!L)return;
  if(hasG){try{G.registerPlugin(ST);ST.config({ignoreMobileResize:true})}catch(e){console.warn(e)}}
  const vh=()=>window.innerHeight||root.clientHeight,vis=el=>el.getClientRects().length>0;
  let navUntil=performance.now()+3800;const navOpen=()=>performance.now()<navUntil,nav=()=>{navUntil=performance.now()+900};
  const wf=C.wordFilter?new RegExp(C.wordFilter):null;

  /* ---------- Lenis ---------- */
  const lenisOpts=wrapper=>{const o={duration:1.05,easing:t=>Math.min(1,1.001-Math.pow(2,-10*t)),smoothWheel:true,syncTouch:false,wheelMultiplier:1,allowNestedScroll:true,autoRaf:!hasG,respectReducedMotion:true};if(wrapper){o.wrapper=wrapper;o.content=wrapper}return o};
  let lenis=null,locked=false,pageL=null;
  if(L){try{lenis=new L(lenisOpts());if(hasG){lenis.on("scroll",ST.update);G.ticker.add(t=>lenis.raf(t*1000));G.ticker.lagSmoothing(0)}}catch(e){lenis=null;console.warn(e)}}
  const lockNow=()=>(C.lockClass&&root.classList.contains(C.lockClass))||!!(C.locks&&document.querySelector(C.locks));
  const syncLock=()=>{if(!lenis)return;const l=lockNow();if(l===locked)return;locked=l;try{l?lenis.stop():lenis.start()}catch(e){}};
  const dropPage=()=>{if(!pageL)return;try{if(pageL.__tick)G.ticker.remove(pageL.__tick);pageL.destroy()}catch(e){}pageL=null};
  const syncPage=()=>{if(!L||!C.innerScroller)return;let fp=null;try{fp=C.innerScroller()}catch(e){}
    if(pageL&&pageL.__fp!==fp)dropPage();
    if(fp&&!pageL){try{pageL=new L(lenisOpts(fp));pageL.__fp=fp;if(hasG){pageL.__tick=t=>pageL&&pageL.raf(t*1000);G.ticker.add(pageL.__tick)}}catch(e){pageL=null;console.warn(e)}}};

  /* ---------- judul per kata ---------- */
  const pending=new Map();let safeT=0;
  function playWords(el,spans){if(el.dataset.swp==="1")return;el.dataset.swp="1";pending.delete(el);
    G.to(spans,{opacity:1,y:0,filter:"blur(0px)",duration:.62,ease:"power3.out",stagger:.055,onComplete:()=>G.set(spans,{clearProps:"opacity,transform,filter"})})}
  function failsafe(){if(safeT||!pending.size)return;safeT=setInterval(()=>{pending.forEach((f,el)=>{if(!el.isConnected){pending.delete(el);return}const r=el.getBoundingClientRect();if(r.bottom>0&&r.top<vh()*.92&&vis(el))f()});if(!pending.size){clearInterval(safeT);safeT=0}},1200)}
  function titleDo(el){
    if(!hasG||el.dataset.sw||(C.skip&&el.closest(C.skip))||!vis(el))return;
    const txt=el.textContent.trim();if(!txt||txt.length>80||el.children.length||(wf&&wf.test(txt)))return;
    const r=el.getBoundingClientRect();
    if(r.bottom<0){el.dataset.sw="0";return}
    if(r.top<vh()*.88&&!navOpen()){el.dataset.sw="0";return}       /* sudah terlihat dan bukan karena pindah halaman: biarkan, jangan berkedip saat data diperbarui */
    el.dataset.sw="1";el.setAttribute("aria-label",txt);el.textContent="";
    const spans=[];txt.split(/\s+/).forEach((w,i)=>{if(i)el.appendChild(document.createTextNode(" "));const s=document.createElement("span");s.className="sw-w";s.setAttribute("aria-hidden","true");s.textContent=w;el.appendChild(s);spans.push(s)});
    G.set(spans,{opacity:0,y:14,filter:"blur(5px)"});
    const play=()=>playWords(el,spans);pending.set(el,play);failsafe();
    const fp=C.innerScroller?(()=>{try{const s=C.innerScroller();return s&&s.contains(el)?s:null}catch(e){return null}})():null;
    try{ST.create({trigger:el,start:"top 90%",once:true,scroller:fp||window,onEnter:play})}catch(e){play()}}

  /* ---------- card masuk, hover, tekan ---------- */
  const canHover=!!(window.matchMedia&&matchMedia("(hover:hover) and (pointer:fine)").matches);
  let batch=0,batchT=0;
  const clean=el=>{el.style.removeProperty("opacity");el.style.removeProperty("transform");el.style.removeProperty("will-change")};
  function hoverSet(el){if(!hasM||el.dataset.mh)return;el.dataset.mh="1";
    const to=(tf,d)=>{try{M.animate(el,{transform:tf},{duration:d,ease:C.ease})}catch(e){}};  /* PAKAI string transform, bukan y/scale: properti independen tidak jalan di Motion ini */
    if(canHover&&M.hover){M.hover(el,()=>{el.style.transition="none";to("translateY(-"+C.hoverLift+"px) scale(1.012)",.25);return ()=>to("translateY(0px) scale(1)",.32)})}
    if((el.tagName==="BUTTON"||el.tagName==="A"||el.getAttribute("role")==="button")&&M.press){M.press(el,()=>{el.style.transition="none";to("translateY(0px) scale("+C.pressScale+")",.1);return ()=>to("translateY(0px) scale(1)",.3)})}}
  function cardDo(el){
    if(!hasM||el.dataset.mo||(C.skip&&el.closest(C.skip))||!vis(el))return;
    if(el.parentElement&&el.parentElement.closest('[data-mo="1"]'))return;
    const r=el.getBoundingClientRect();if(r.height<28||r.width<120)return;
    if(r.bottom<0){el.dataset.mo="0";hoverSet(el);return}
    if(r.top<vh()*.9&&!navOpen()){el.dataset.mo="0";hoverSet(el);return}   /* sudah terlihat saat data diperbarui: jangan animasikan ulang */
    el.dataset.mo="1";el.style.opacity="0";el.style.transform="translateY(18px) scale(.985)";
    const delay=r.top<vh()?Math.min(batch++,6)*.06:0;clearTimeout(batchT);batchT=setTimeout(()=>{batch=0},120);
    let done=false,stop=null;
    const finish=()=>{if(done)return;done=true;el.dataset.mo="2";clean(el);hoverSet(el)};
    const go=()=>{if(done)return;try{if(stop)stop();const a=M.animate(el,{opacity:[0,1],transform:["translateY(18px) scale(0.985)","translateY(0px) scale(1)"]},{duration:.55,delay,ease:C.ease});const p=a.finished||a;p&&p.then?p.then(finish,finish):setTimeout(finish,900)}catch(e){finish()}};
    stop=M.inView(el,go,{amount:.12});
    setTimeout(()=>{if(!done)finish()},delay*1000+(r.top<vh()?1800:60000))}   /* pengaman: kalau tidak jalan, tampilkan saja */

  /* ---------- pemindai ---------- */
  const SEL_T=C.titles,SEL_C=C.cards;
  function scan(nodes){const T=[],Cc=[],add=n=>{if(n.nodeType!==1)return;if(SEL_T&&n.matches(SEL_T))T.push(n);if(SEL_T)n.querySelectorAll(SEL_T).forEach(x=>T.push(x));if(SEL_C&&n.matches(SEL_C))Cc.push(n);if(SEL_C)n.querySelectorAll(SEL_C).forEach(x=>Cc.push(x))};
    nodes.forEach(add);Cc.forEach(cardDo);T.forEach(titleDo);if(hasG&&(T.length||Cc.length))refreshSoon()}
  let rT=0;function refreshSoon(){clearTimeout(rT);rT=setTimeout(()=>{try{ST.refresh()}catch(e){}},600)}
  const mo=new MutationObserver(ms=>{const a=[];for(const m of ms){if(m.type==="childList")m.addedNodes.forEach(n=>{if(n.nodeType===1&&!(n.classList&&n.classList.contains("sw-w")))a.push(n)})}if(a.length)scan(a)});
  mo.observe(document.body,{childList:true,subtree:true});
  const rescanAll=()=>{try{scan([document.body])}catch(e){console.warn(e)}};
  let aT=0;const mo2=new MutationObserver(()=>{clearTimeout(aT);aT=setTimeout(()=>{syncLock();syncPage();if(!lockNow()){nav();setTimeout(rescanAll,50);setTimeout(rescanAll,450)}},30)});
  mo2.observe(root,{attributes:true,attributeFilter:["class"]});
  mo2.observe(document.body,{attributes:true,subtree:true,attributeFilter:["hidden","open"]});
  document.addEventListener("click",e=>{if(C.navClick&&e.target.closest&&e.target.closest(C.navClick)){nav();if(lenis)try{lenis.scrollTo(0,{immediate:true,force:true})}catch(_){}setTimeout(rescanAll,60);setTimeout(rescanAll,500)}},true);
  [0,300,900,2000,3600].forEach(t=>setTimeout(()=>{rescanAll();syncLock();syncPage()},t));
  window.addEventListener("pagehide",()=>{try{lenis&&lenis.destroy()}catch(e){}dropPage()});
  window.__gerak={lenis:()=>lenis,off:()=>{try{localStorage.setItem(C.killKey,"0")}catch(e){}location.reload()},on:()=>{try{localStorage.removeItem(C.killKey)}catch(e){}location.reload()}};
})();
