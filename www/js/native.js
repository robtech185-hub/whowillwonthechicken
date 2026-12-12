/* native.js — جسر Capacitor (المرحلة 2)
   خارج التطبيق (متصفح عادي) لا يفعل شيئًا: كل الدوال تعود false والصفحات تعمل كما هي. */
(function(){
  var C = window.Capacitor;
  var isNative = !!(C && typeof C.isNativePlatform === "function" && C.isNativePlatform());
  window.IS_NATIVE = isNative;
  window.nativeDownload = function(){ return false; };
  if(!isNative) return;

  var P = C.Plugins || {};

  // حفظ/مشاركة صورة (بديل <a download> الذي لا يعمل داخل WebView)
  window.nativeDownload = function(url, filename){
    if(!P.Filesystem || !P.Share) return false;
    fetch(url).then(function(r){ return r.blob(); }).then(function(blob){
      return new Promise(function(res, rej){
        var fr = new FileReader();
        fr.onload = function(){ res(String(fr.result).split(",")[1]); };
        fr.onerror = rej;
        fr.readAsDataURL(blob);
      });
    }).then(function(b64){
      return P.Filesystem.writeFile({ path: filename, data: b64, directory: "CACHE" });
    }).then(function(f){
      return P.Share.share({ title: "جائزتي من اللعبة", files: [f.uri], dialogTitle: "حفظ الجائزة" });
    }).catch(function(e){ console.log("download failed", e); });
    return true;
  };

  // زر الرجوع في Android
  if(P.App && P.App.addListener){
    P.App.addListener("backButton", function(){
      var page = (location.pathname.split("/").pop() || "index.html");
      if(page === "index.html"){ P.App.exitApp(); return; }
      if(page === "tournament.html" && typeof tBack === "function"){ tBack(); return; }
      if(page !== "game.html"){ location.href = "index.html"; return; }

      var shop = document.getElementById("shop");
      var overlay = document.getElementById("overlay");
      var shown = function(el){ return el && getComputedStyle(el).display !== "none"; };
      if(shown(shop) && typeof closeShop === "function"){ closeShop(); return; }
      if(shown(overlay) && typeof mainMenu === "function"){ mainMenu(); return; }
      if(typeof running !== "undefined" && running && typeof mainMenu === "function"){ mainMenu(); return; }
      if(typeof goBack === "function"){ goBack(); } else { location.href = "index.html"; }
    });
  }
})();
