/* coinbar.js — شريط الرصيد (صورة العملة + الرقم) يُستخدم في أكثر من صفحة
   الاستخدام: CoinBar.mount(عنصر)  — أو CoinBar.mount() لتثبيته أعلى الصفحة
   CoinBar.set(رقم) لتحديث الرقم بحركة عدّ. القيمة تُقرأ من Store (نفس مفتاح coins). */
(function(){
  var css = ".cbar{display:inline-flex;align-items:center;gap:8px;direction:ltr;padding:4px 16px 4px 5px;border-radius:999px;"
  + "background:linear-gradient(180deg,rgba(60,32,6,.92),rgba(24,12,2,.92));border:2px solid #ffc83d;"
  + "box-shadow:0 0 0 2px rgba(0,0,0,.35),0 4px 14px rgba(0,0,0,.5),0 0 18px rgba(255,190,40,.45);"
  + "color:#ffe27a;font-weight:bold;font-size:22px;line-height:1;position:relative;overflow:hidden;min-width:104px;font-family:'MyFont',sans-serif}"
  + ".cbar img{width:38px;height:38px;object-fit:contain;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6));animation:cbSpin 4s ease-in-out infinite}"
  + ".cbar b{text-shadow:0 2px 0 #7a3d00,0 0 10px rgba(255,200,60,.55);min-width:40px;text-align:center;flex:1}"
  + ".cbar::after{content:'';position:absolute;top:0;bottom:0;width:40%;left:-60%;background:linear-gradient(110deg,transparent,rgba(255,255,255,.45),transparent);animation:cbShine 3.2s ease-in-out infinite}"
  + ".cbar.bump img{animation:cbBump .5s ease}"
  + ".cbar.fixed{position:fixed;top:calc(10px + env(safe-area-inset-top));left:12px;z-index:900}"
  + "@keyframes cbSpin{0%,70%,100%{transform:rotate(0) scale(1)}80%{transform:rotate(-12deg) scale(1.12)}90%{transform:rotate(10deg) scale(1.12)}}"
  + "@keyframes cbShine{0%,55%{left:-60%}100%{left:130%}}"
  + "@keyframes cbBump{0%{transform:scale(1)}40%{transform:scale(1.45) rotate(-12deg)}100%{transform:scale(1)}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var bars = [], shown = 0;
  function cur(){ try{ return Math.floor(Store.num("coins",0)); }catch(e){ return 0; } }
  function fmt(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g,","); }
  function paint(n){ for(var i=0;i<bars.length;i++){ bars[i].v.textContent = fmt(n); } }
  var anim = null;
  function set(n){
    n = Math.floor(+n || 0);
    var from = shown; if(from === n){ paint(n); return; }
    if(anim) cancelAnimationFrame(anim);
    if(n > from) for(var i=0;i<bars.length;i++){ var b=bars[i].el; b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
    var t0 = performance.now(), dur = Math.min(900, 250 + Math.abs(n-from)*3);
    (function step(t){
      var k = Math.min(1,(t-t0)/dur); shown = Math.round(from + (n-from)*(1-Math.pow(1-k,3)));
      paint(shown);
      if(k<1) anim = requestAnimationFrame(step); else { shown = n; paint(n); }
    })(t0);
  }
  function mount(host){
    var el = document.createElement("div"); el.className = "cbar" + (host ? "" : " fixed"); el.setAttribute("aria-label","الرصيد");
    el.innerHTML = '<img src="image/coin-s.png" alt=""><b>0</b>';
    (host || document.body).appendChild(el);
    bars.push({el:el, v:el.querySelector("b")});
    shown = cur(); paint(shown);
    return el;
  }
  window.addEventListener("storage", function(e){ if(e.key==="coins") set(cur()); });
  document.addEventListener("visibilitychange", function(){ if(!document.hidden) set(cur()); });
  window.CoinBar = { mount: mount, set: set, refresh: function(){ set(cur()); } };
})();
