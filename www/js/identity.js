/* identity.js — هوية الضيف (المرحلة 3)
   - تسجيل دخول مجهول تلقائي (بلا بريد ولا كلمة مرور)
   - نسخة سحابية من التقدم للاستعادة فقط (اللعبة تعمل محليًا دائمًا)
   - رمز استعادة لنقل الهوية إلى جهاز جديد
   كل شيء هنا يعمل في الخلفية ولا يعطّل اللعبة أبدًا: أي فشل = وضع بلا اتصال. */
(function(){
  var CFG = window.APP_CONFIG || {};
  var client = null, profile = null, state = "disabled"; // disabled | connecting | offline | ready
  var lastError = null, step = "";
  function note(e){ lastError = { step: step, message: String((e && e.message) || e || ""), status: (e && (e.status || e.code)) || "" }; }
  var timer = null, syncing = false, again = false;

  function enabled(){
    return !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase && window.supabase.createClient && window.Store);
  }
  function getClient(){
    if(client) return client;
    if(!enabled()) return null;
    client = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "faroja-auth" }
    });
    return client;
  }

  // ---------- لقطة التقدم ----------
  function snapshot(){
    return {
      coins: Math.floor(Store.num("coins", 0)),
      ownedSkins: Store.arr("ownedSkins", ["red"]),
      playerSpeed: Store.num("playerSpeed", 4) || 4,
      skin: Store.get("skin") || "red",
      ownedRewards: Store.arr("ownedRewards", [])
    };
  }
  function union(a, b){
    var out = Array.isArray(a) ? a.slice() : [];
    (Array.isArray(b) ? b : []).forEach(function(x){ if(out.indexOf(x) < 0) out.push(x); });
    return out;
  }
  // دمج لقطة بعيدة في التقدم المحلي: اتحاد القوائم، والأكبر للأرقام (لا يخسر اللاعب شيئًا)
  function mergeInto(remote){
    if(!remote || typeof remote !== "object") return;
    var l = snapshot();
    var skins = union(l.ownedSkins, remote.ownedSkins);
    var rewards = union(l.ownedRewards, remote.ownedRewards);
    var skin = (remote.skin && skins.indexOf(remote.skin) >= 0) ? remote.skin : l.skin;
    Store.set("coins", Math.max(l.coins, Math.floor(+remote.coins || 0)));
    Store.set("playerSpeed", Math.max(l.playerSpeed, +remote.playerSpeed || 0) || 4);
    Store.set("ownedSkins", JSON.stringify(skins));
    Store.set("ownedRewards", JSON.stringify(rewards));
    Store.set("skin", skin);
  }

  // ---------- الجلسة ----------
  async function ensureSession(){
    var c = getClient();
    var s = await c.auth.getSession();
    if(s && s.data && s.data.session) return s.data.session;
    var r = await c.auth.signInAnonymously();
    if(r.error) throw r.error;
    return r.data.session;
  }
  function isAuthError(e){
    return !!e && (e.status === 401 || /jwt|not authenticated|refresh token/i.test(String(e.message || "")));
  }

  async function init(retried){
    if(!enabled()){ state = "disabled"; return null; }
    state = "connecting"; lastError = null;
    try{
      step = "auth";
      await ensureSession();
      step = "ensure_profile";
      var r = await getClient().rpc("ensure_profile");
      if(r.error) throw r.error;
      profile = r.data; state = "ready";
      try{ Store.set("profileCache", JSON.stringify({display_name: profile.display_name, friend_code: profile.friend_code, has_recovery: !!profile.has_recovery})); }catch(e){}
      if(!Store.get("progressVersion")) Store.set("progressVersion", String(Date.now()));
      sync();
      return profile;
    }catch(e){
      if(!retried && isAuthError(e)){
        try{ await getClient().auth.signOut(); }catch(_){}
        return init(true);
      }
      note(e); state = "offline";
      return null;
    }
  }

  // ---------- المزامنة ----------
  function scheduleSync(){
    if(!enabled()) return;
    clearTimeout(timer);
    timer = setTimeout(sync, 5000);
  }
  async function sync(){
    if(!enabled()) return;
    if(syncing){ again = true; return; }
    syncing = true;
    try{
      step = "auth";
      await ensureSession();
      step = "save_progress";
      var ver = Math.floor(+Store.get("progressVersion") || Date.now());
      var r = await getClient().rpc("save_progress", { p_progress: snapshot(), p_version: ver });
      if(r.error) throw r.error;
      profile = r.data; state = "ready";
    }catch(e){
      note(e); state = "offline";
    }finally{
      syncing = false;
      if(again){ again = false; scheduleSync(); }
    }
  }

  // ---------- استدعاء عام + ساعة الخادم (للمرحلة 4) ----------
  var offsetMs = 0, bestRtt = Infinity;
  function setOffset(v){ offsetMs = +v || 0; bestRtt = Infinity; }
  async function rpc(name, args){
    if(!enabled()) throw new Error("disabled");
    await ensureSession();
    var t0 = Date.now();
    var r = await getClient().rpc(name, args || {});
    var t1 = Date.now();
    if(r.error) throw r.error;
    var d = r.data;
    if(d && typeof d === "object" && d.server_now_ms){
      var rtt = t1 - t0;
      if(rtt <= bestRtt){ bestRtt = rtt; offsetMs = d.server_now_ms - (t0 + t1) / 2; }
    }
    return d;
  }
  function serverNow(){ return Date.now() + offsetMs; }

  // ---------- الاستعادة ----------
  async function createRecoveryCode(){
    if(!enabled()) throw new Error("disabled");
    await ensureSession();
    var r = await getClient().rpc("create_recovery_code");
    if(r.error) throw r.error;
    if(profile) profile.has_recovery = true;
    return r.data;
  }
  async function recover(code){
    if(!enabled()) throw new Error("disabled");
    await ensureSession();
    var r = await getClient().rpc("recover_identity", { p_code: code });
    if(r.error) throw r.error;
    var d = r.data || { ok:false, error:"unknown" };
    if(!d.ok) return d;
    profile = d.profile; state = "ready";
    mergeInto(profile.progress);
    await sync();
    return d;
  }
  async function deleteMyData(){
    if(!enabled()) throw new Error("disabled");
    await ensureSession();
    var r = await getClient().rpc("delete_my_data");
    if(r.error) throw r.error;
    try{ await getClient().auth.signOut(); }catch(e){}
    profile = null; state = "offline";
    try{ Store.set("profileCache", "{}"); }catch(e){}
    return true;
  }

  window.Identity = {
    init: init,
    sync: sync,
    scheduleSync: scheduleSync,
    createRecoveryCode: createRecoveryCode,
    recover: recover,
    deleteMyData: deleteMyData,
    enabled: enabled,
    rpc: rpc,
    client: getClient,
    serverNow: serverNow,
    getOffset: function(){ return offsetMs; },
    setOffset: setOffset,
    getState: function(){ return state; },
    getLastError: function(){ return lastError; },
    getProfile: function(){ return profile; },
    getCachedProfile: function(){ return Store.getJSON("profileCache", {}) || {}; }
  };

  // تشغيل تلقائي في الخلفية + حفظ فوري عند خروج التطبيق للخلفية
  function boot(){ if(enabled()) state = "connecting"; init(); }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  document.addEventListener("visibilitychange", function(){
    if(document.hidden && enabled()){ clearTimeout(timer); sync(); }
  });
})();
