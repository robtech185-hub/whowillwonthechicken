/* menufx.js — مؤثرات القوائم: نجوم تلمع + عملات وبيض تتساقط ببطء (لا تعيق اللمس)
   الاستخدام: MenuFX.mount(عنصر_الحاوية) */
(function(){
  var css = ".mfx{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0}"
  + ".mfx .sp{position:absolute;border-radius:50%;background:radial-gradient(circle,#fff,rgba(255,220,120,.9) 40%,transparent 70%);animation:mfTw var(--d,2.4s) ease-in-out infinite;animation-delay:var(--l,0s);opacity:0}"
  + ".mfx .fall{position:absolute;top:-70px;width:var(--s,34px);height:var(--s,34px);background:var(--img) center/contain no-repeat;animation:mfFall var(--d,9s) linear infinite;animation-delay:var(--l,0s);filter:drop-shadow(0 4px 6px rgba(0,0,0,.45))}"
  + "@keyframes mfTw{0%,100%{opacity:0;transform:scale(.3)}50%{opacity:1;transform:scale(1)}}"
  + "@keyframes mfFall{0%{transform:translate3d(0,-10vh,0) rotate(0) rotateY(0);opacity:0}8%{opacity:1}100%{transform:translate3d(var(--x,30px),112vh,0) rotate(var(--r,360deg)) rotateY(720deg);opacity:.95}}"
  + "@media (prefers-reduced-motion:reduce){.mfx *{animation-duration:.001s!important;animation-iteration-count:1!important}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  window.MenuFX = { mount: function(host){
    if(!host) return;
    var fx = document.createElement("div"); fx.className = "mfx"; host.insertBefore(fx, host.firstChild);
    var R = Math.random, i, el;
    for(i=0;i<22;i++){ el = document.createElement("i"); el.className = "sp"; var z = 4 + R()*9;
      el.style.cssText = "left:"+(R()*100)+"%;top:"+(R()*100)+"%;width:"+z+"px;height:"+z+"px;--d:"+(1.6+R()*2.6)+"s;--l:"+(-R()*4)+"s"; fx.appendChild(el); }
    var imgs = ["image/coin-s.png","image/coin-s.png","image/coin-s.png","image/egg.png"];
    for(i=0;i<9;i++){ el = document.createElement("i"); el.className = "fall"; var s = 22 + R()*20;
      el.style.cssText = "left:"+(R()*96)+"%;--s:"+s+"px;--img:url('"+imgs[i%imgs.length]+"');--d:"+(8+R()*8)+"s;--l:"+(-R()*14)+"s;--x:"+((R()-.5)*90)+"px;--r:"+((R()<.5?-1:1)*(180+R()*360))+"deg"; fx.appendChild(el); }
  }};
})();
