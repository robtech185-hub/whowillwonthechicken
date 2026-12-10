/* storage.js — طبقة تخزين آمنة (المرحلة 1)
   تحافظ على نفس مفاتيح localStorage القديمة تمامًا (coins, ownedSkins, playerSpeed, skin, ownedRewards)
   فلا يفقد أي لاعب حالي تقدمه. في مرحلة لاحقة تُضاف خلفية Capacitor Preferences دون تغيير باقي الكود. */
(function(){
  var SCHEMA_KEY = "schemaVersion", SCHEMA = 1;
  var mem = {};
  function ls(){ try { return window.localStorage; } catch(e){ return null; } }
  var Store = {
    get: function(k){
      try { var s = ls(); if(s){ var v = s.getItem(k); return v; } } catch(e){}
      return Object.prototype.hasOwnProperty.call(mem,k) ? mem[k] : null;
    },
    set: function(k,v){
      v = String(v); mem[k] = v;
      try { var s = ls(); if(s) s.setItem(k,v); } catch(e){}
    },
    getJSON: function(k, def){
      try { var v = Store.get(k); return v==null ? def : JSON.parse(v); } catch(e){ return def; }
    }
  };
  // تحقق من صلاحية القيم المخزنة (يمنع انهيار اللعبة لو تلفت قيمة)
  function num(k, def){ var n = parseFloat(Store.get(k)); return isFinite(n) && n>=0 ? n : def; }
  function arr(k, def){ var a = Store.getJSON(k, def); return Array.isArray(a) ? a : def; }
  Store.num = num; Store.arr = arr;
  if(Store.get(SCHEMA_KEY) == null){ Store.set(SCHEMA_KEY, SCHEMA); }
  window.Store = Store;

  // تشغيل صوت آمن: لا يرمي خطأ إن رُفض التشغيل أو كان الملف ناقصًا
  window.safePlay = function(a){
    try { var p = a && a.play && a.play(); if(p && p.catch) p.catch(function(){}); } catch(e){}
  };
})();
