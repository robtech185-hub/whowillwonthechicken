/* push.js — إشعارات Firebase (المرحلة 5)
   خارج التطبيق (متصفح) لا يفعل شيئًا. يُحمَّل بعد identity.js.
   - يطلب إذن الإشعارات ويسجّل رمز الجهاز على الخادم (register_device)
   - عند وصول إشعار والتطبيق مفتوح يظهر شريط صغير في أعلى الشاشة
   - الضغط على الإشعار يفتح مركز الإشعارات */
(function(){
  var C = window.Capacitor;
  var PN = (C && C.Plugins && C.Plugins.PushNotifications) || null;
  var native = !!(window.IS_NATIVE && PN);
  var ready = false, lastToken = null, toastEl = null, toastT = null;

  function whenReady(cb){
    var n = 0;
    (function t(){
      if(window.Identity && Identity.getState() === "ready"){ cb(); }
      else if(++n < 60){ setTimeout(t, 500); }
    })();
  }

  function saveToken(tok){
    if(!tok) return;
    lastToken = tok;
    whenReady(function(){
      Identity.rpc("register_device", { p_token: tok, p_platform: "android" }).catch(function(){});
    });
  }

  function toast(title, body){
    try{
      if(!toastEl){
        toastEl = document.createElement("div");
        toastEl.style.cssText = "position:fixed;left:10px;right:10px;top:10px;z-index:99999;background:#3b2a0a;color:#fff;" +
          "border-radius:14px;padding:12px 14px;box-shadow:0 6px 18px rgba(0,0,0,.45);font-size:17px;line-height:1.5;" +
          "cursor:pointer;display:none;border:2px solid #E04A3A;direction:rtl";
        toastEl.onclick = function(){ location.href = "notifications.html"; };
        document.body.appendChild(toastEl);
      }
      toastEl.textContent = "";
      var t = document.createElement("div"); t.style.fontWeight = "bold"; t.textContent = title || "إشعار جديد";
      var b = document.createElement("div"); b.textContent = body || "";
      toastEl.appendChild(t); toastEl.appendChild(b);
      toastEl.style.display = "block";
      clearTimeout(toastT);
      toastT = setTimeout(function(){ toastEl.style.display = "none"; }, 5000);
    }catch(e){}
  }

  function setup(){
    if(ready || !native) return;
    ready = true;
    PN.addListener("registration", function(t){ saveToken(t && t.value); });
    PN.addListener("registrationError", function(e){ console.log("push registration error", e); });
    PN.addListener("pushNotificationReceived", function(n){
      toast(n && n.title, n && n.body);
      try{ window.dispatchEvent(new Event("faroja-push")); }catch(e){}
    });
    PN.addListener("pushNotificationActionPerformed", function(){
      var page = (location.pathname.split("/").pop() || "index.html");
      if(page === "notifications.html"){ try{ window.dispatchEvent(new Event("faroja-push")); }catch(e){} }
      else { location.href = "notifications.html"; }
    });
    try{
      PN.createChannel({ id: "faroja", name: "إشعارات اللعبة", description: "الأصدقاء والدعوات والتحديات",
        importance: 4, visibility: 1, vibration: true }).catch(function(){});
    }catch(e){}
  }

  // حالة الإذن: granted | denied | prompt | unsupported
  function perm(){
    if(!native) return Promise.resolve("unsupported");
    return PN.checkPermissions().then(function(r){
      var s = r && r.receive;
      return (s === "prompt-with-rationale") ? "prompt" : (s || "prompt");
    }).catch(function(){ return "unsupported"; });
  }

  // يطلب الإذن (إن لزم) ثم يسجّل الجهاز
  function enable(){
    if(!native) return Promise.resolve("unsupported");
    setup();
    return perm().then(function(s){
      if(s === "granted" || s === "denied") return s;
      return PN.requestPermissions().then(function(x){ return (x && x.receive === "granted") ? "granted" : "denied"; });
    }).then(function(s){
      if(s === "granted"){ return PN.register().then(function(){ return s; }); }
      return s;
    }).catch(function(){ return "error"; });
  }

  // يُستدعى من الصفحة الرئيسية: يجدد الرمز، ويسأل عن الإذن مرة واحدة فقط
  function boot(){
    if(!native) return;
    setup();
    perm().then(function(s){
      if(s === "granted"){ PN.register().catch(function(){}); return; }
      if(s === "prompt" && !Store.get("pushAsked")){
        Store.set("pushAsked", "1");
        setTimeout(enable, 1500);
      }
    });
  }

  window.Push = { supported: native, perm: perm, enable: enable, boot: boot, toast: toast, whenReady: whenReady };
})();
