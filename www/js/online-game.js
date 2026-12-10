/* online-game.js — الوضع الأونلاين داخل game.html (المرحلة 4)
   المحرك الأصلي لا يتغير: يضيف فقط منافسًا بشريًا بدل الذكاء الاصطناعي.
   - كل لاعب يشغّل جولته محليًا بسرعة موحّدة ومجال لعب ثابت 360×640 (عدالة بين الأجهزة).
   - يرى كل لاعب منافسه عبر Realtime (تجميلي فقط).
   - الفائز والمكافأة يحددهما الخادم وحده (report_deposit / match_state / claim_reward). */
(function(){
  var M = null;                       // بيانات المباراة من اللوبي
  var ended = false, waiting = false, pumping = false;
  var reported = 0, lastTs = 0, failCount = 0;
  var chan = null, sendT = null, pollT = null, cdEl = null, msgEl = null;
  var lastSent = "", lastSentAt = 0;
  var oppX = 80, oppY = 250, oppTX = 80, oppTY = 250, oppCarry = false, oppPicked = 0;

  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function $(id){ return document.getElementById(id); }
  function pickedCount(){ return eggsHuman.filter(function(e){ return e.taken; }).length; }
  function setAs(){ var e = $("as"); if(e) e.textContent = as; }

  // ---------- يستدعيها المحرك ----------
  window.onlineK = function(ts){
    ts = ts || performance.now();
    var dt = lastTs ? (ts - lastTs) : 16.667;
    lastTs = ts;
    return Math.max(0.2, Math.min(dt / 16.667, 3));   // تطبيع السرعة على 60 إطارًا/ثانية
  };
  window.onlinePicked = function(){ sendPos(true); };
  window.onlineDeposited = function(n){
    sendPos(true);
    if(n >= 8){
      running = false; waiting = true;
      showMsg("⏳ جارٍ تأكيد النتيجة...");
    }
    pump();
  };
  window.onlineOpponentStep = function(K){
    var f = Math.min(1, 0.3 * K);
    oppX += (oppTX - oppX) * f;
    oppY += (oppTY - oppY) * f;
    ax = FW - oppX - 60; ay = oppY;                    // انعكاس أفقي: المنافس يظهر على اليمين
    ai.style.left = ax + "px"; ai.style.top = ay + "px";
    aiCarry.style.left = (ax + 15) + "px"; aiCarry.style.top = (ay - 25) + "px";
    aiCarry.style.display = oppCarry ? "block" : "none";
    for(var i = 0; i < eggsAI.length; i++){
      var t = i < oppPicked;
      eggsAI[i].taken = t;
      eggsAI[i].el.style.display = t ? "none" : "block";
    }
  };
  window.onlineExit = function(){
    stopAll();
    try{ if(M) Identity.rpc("leave_room", { p_room: M.roomId }).catch(function(){}); }catch(e){}
    setTimeout(function(){ location.href = "index.html"; }, 500);
  };

  // ---------- واجهة ----------
  function layout(){
    SC = Math.min(innerWidth / FW, innerHeight / FH);
    OX = (innerWidth - FW * SC) / 2; OY = (innerHeight - FH * SC) / 2;
    var g = $("game");
    g.style.position = "absolute"; g.style.left = OX + "px"; g.style.top = OY + "px";
    g.style.width = FW + "px"; g.style.height = FH + "px";
    g.style.transform = "scale(" + SC + ")"; g.style.transformOrigin = "0 0"; g.style.overflow = "hidden";
    document.body.style.background = "#000"; document.body.style.overflow = "hidden";
  }
  function bigText(){
    var d = document.createElement("div");
    d.style.cssText = "position:absolute;left:0;right:0;top:35%;text-align:center;font-size:72px;font-weight:bold;color:#fff;text-shadow:0 4px 12px #000;z-index:4000;pointer-events:none";
    $("game").appendChild(d); return d;
  }
  function showMsg(t){
    if(!msgEl){
      msgEl = document.createElement("div");
      msgEl.style.cssText = "position:absolute;left:10px;right:10px;top:45%;text-align:center;font-size:26px;color:#fff;background:rgba(0,0,0,.65);border-radius:14px;padding:14px;z-index:4000;pointer-events:none";
      $("game").appendChild(msgEl);
    }
    msgEl.textContent = t; msgEl.style.display = t ? "block" : "none";
  }

  // ---------- الشبكة ----------
  function openChannel(){
    try{
      var c = Identity.client();
      if(!c || !c.channel) return;
      chan = c.channel("room:" + M.roomId, { config: { broadcast: { self: false } } });
      chan.on("broadcast", { event: "p" }, function(msg){
        var d = (msg && msg.payload) || {};
        oppTX = +d.x || 0; oppTY = +d.y || 0; oppCarry = !!d.c;
        if(d.p > oppPicked) oppPicked = d.p;
        if(d.d > as){ as = Math.min(8, d.d); setAs(); effect(FW - 70, FH - 100); }
      });
      chan.subscribe();
    }catch(e){}
  }
  function sendPos(force){
    if(!chan || ended) return;
    var p = { x: Math.round(hx), y: Math.round(hy), c: carryingH ? 1 : 0, p: pickedCount(), d: hs };
    var j = JSON.stringify(p), now = Date.now();
    if(!force && j === lastSent && now - lastSentAt < 1500) return;
    lastSent = j; lastSentAt = now;
    try{ chan.send({ type: "broadcast", event: "p", payload: p }); }catch(e){}
  }

  function applyState(st){
    if(!st || ended) return;
    if(st.ok === false){
      if(st.error === "no_match" || st.error === "not_member") endOnline("void");
      return;
    }
    if(st.opp && st.opp.deposits > as){ as = Math.min(8, st.opp.deposits); setAs(); }
    if(st.status === "finished"){
      endOnline(st.winner === M.me.profile_id ? "win" : (st.winner ? "lose" : "void"), !!st.forfeit);
    }
  }
  async function poll(){
    if(ended) return;
    try{
      var st = await Identity.rpc("match_state", { p_match: M.matchId });
      failCount = 0; applyState(st);
    }catch(e){
      failCount++;
      if(failCount >= 5 && !ended) showMsg("⚠️ الاتصال ضعيف... جارٍ إعادة المحاولة");
    }
    if(!ended){
      if(failCount === 0 && msgEl && !waiting) showMsg("");
      pollT = setTimeout(poll, waiting ? 1000 : 2000);
    }
  }
  async function pump(){
    if(pumping) return; pumping = true;
    try{
      while(reported < hs && !ended){
        var n = reported + 1;
        try{
          var r = await Identity.rpc("report_deposit", { p_match: M.matchId, p_n: n });
          if(r && r.ok){
            applyState(r);
            if(r.accepted){ reported = n; }
            else if(r.status === "finished"){ break; }
            else { await sleep(1200); }
          } else { await sleep(1200); }
        }catch(e){ await sleep(1200); }
      }
    } finally { pumping = false; }
  }

  function stopAll(){
    clearInterval(sendT); clearTimeout(pollT);
    try{ if(chan){ var c = Identity.client(); if(c && c.removeChannel) c.removeChannel(chan); } }catch(e){}
    chan = null;
  }

  async function endOnline(result, forfeit){
    if(ended) return; ended = true; running = false;
    stopAll(); showMsg("");
    var s7 = $("sound7"); if(s7){ s7.pause(); s7.volume = 0; }
    human.style.display = "none"; ai.style.display = "none"; aiCarry.style.display = "none"; humanCarry.style.display = "none";
    document.querySelectorAll(".egg").forEach(function(e){ e.style.display = "none"; });
    $("hud").style.display = "none";

    var text;
    if(result === "win"){ celebrate(); text = forfeit ? "🏆 فزت! انسحب المنافس" : "🏆 مبروك فزت!"; }
    else if(result === "lose"){ safePlay($("sound3")); text = "😞 فاز المنافس"; }
    else { text = "انتهت المباراة"; }

    var panel = document.querySelector("#overlay .panel");
    panel.textContent = "";
    var h = document.createElement("h1"); h.id = "result"; h.textContent = text; panel.appendChild(h);
    var rw = document.createElement("div"); rw.style.cssText = "font-size:24px;margin:10px 0;min-height:30px"; panel.appendChild(rw);
    var b1 = document.createElement("button"); b1.textContent = "🔁 العودة للغرفة";
    b1.onclick = function(){ location.href = "lobby.html?room=" + encodeURIComponent(M.roomId); };
    var b2 = document.createElement("button"); b2.textContent = "🏠 الرئيسية"; b2.style.marginInlineStart = "8px";
    b2.onclick = function(){ location.href = "index.html"; };
    panel.appendChild(b1); panel.appendChild(document.createElement("br")); panel.appendChild(document.createElement("br")); panel.appendChild(b2);
    $("overlay").style.display = "flex";

    if(result !== "void"){
      for(var i = 0; i < 4; i++){
        try{
          var c = await Identity.rpc("claim_reward", { p_match: M.matchId });
          if(c && c.ok){
            if(c.amount > 0 && !c.already){ coins += c.amount; updateCoins(); }
            rw.textContent = c.amount > 0 ? ("+" + c.amount + " 🐔") : "";
            if(c.capped) rw.textContent += " (وصلت للحد اليومي)";
            break;
          }
        }catch(e){}
        await sleep(1000);
      }
    }
  }

  // ---------- التشغيل ----------
  async function boot(){
    var raw = null;
    try{ raw = JSON.parse(sessionStorage.getItem("onlineMatch") || "null"); }catch(e){}
    if(!raw || !raw.matchId || !raw.me || !raw.opp || !Identity.enabled()){ location.replace("lobby.html"); return; }
    M = raw;
    if(typeof M.offsetMs === "number") Identity.setOffset(M.offsetMs);

    FW = 360; FH = 640; layout();
    $("menu").style.display = "none"; $("game").style.display = "block";

    var d = document.querySelector("#hud > div:first-child");
    d.textContent = "👥 " + (M.opp.name || "المنافس") + " ";
    var sp = document.createElement("span"); sp.id = "as"; sp.textContent = "0"; d.appendChild(sp); d.appendChild(document.createTextNode("/8"));

    ai.style.backgroundImage = "url('" + skinImg(M.opp.skin) + "')";
    ai.style.backgroundSize = "cover"; ai.style.backgroundPosition = "center"; ai.innerHTML = "";

    $("overlay").style.display = "none"; $("hud").style.display = "flex";
    human.style.display = "block"; ai.style.display = "block";
    hx = 80; hy = 250; tx = hx; ty = hy; ax = FW - 140; ay = 250;
    hs = 0; as = 0; carryingH = false; carryingA = false;
    $("hs").textContent = 0; $("as").textContent = 0;
    createEggs();
    humanCarry.style.display = "none"; aiCarry.style.display = "none";
    human.style.left = hx + "px"; human.style.top = hy + "px";
    ai.style.left = ax + "px"; ai.style.top = ay + "px";

    openChannel();
    cdEl = bigText();
    poll();                                  // يحدّث الحضور من الآن

    var s5 = $("sound5"); s5.currentTime = 0; safePlay(s5);
    while(true){
      var left = M.startAtMs - Identity.serverNow();
      if(left <= 0) break;
      cdEl.textContent = Math.max(1, Math.ceil(left / 1000));
      await sleep(100);
      if(ended) return;
    }
    cdEl.textContent = "انطلق!"; setTimeout(function(){ if(cdEl) cdEl.remove(); }, 700);

    var s7 = $("sound7"); s7.currentTime = 0; s7.volume = 0.3; safePlay(s7);
    running = true; lastTs = 0;
    requestAnimationFrame(loop);
    sendT = setInterval(function(){ sendPos(false); }, 170);
  }

  if(typeof ONLINE !== "undefined" && ONLINE){ boot(); }
})();
