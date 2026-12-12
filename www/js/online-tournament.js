/* online-tournament.js — دوري الفروجة أونلاين
   - الخادم (ملف online_tournament.sql) هو الحَكَم: القرعة، الشجرة، الفائز، المهلة، المكافأة.
   - هذا الملف يعرض الحالة فقط ويرسل: جاهز / إيداع بيضة / انسحاب.
   - ميدان اللعب ثابت 360×640 ويُكبَّر ليناسب الشاشة (عدالة بين الأجهزة).
   يعتمد على متغيرات tournament.html العامة (S, PID, cur, show, beginMatch ...) ويُحمَّل قبل سكربتها. */
(function(){
  "use strict";
  var OT = window.OT = { active:false, view:false, id:null, st:null, inMatch:false, mid:null };
  var pollT = null, polling = false, fails = 0, claiming = false, busy = false;
  var chan = null, sendT = null, msgEl = null;
  var oppX = 80, oppY = 250, oppTX = 80, oppTY = 250, oppCarry = false, oppPicked = 0;
  var reported = 0, pumping = false, ended = false, lastSent = "", lastSentAt = 0, olSize = 4;

  var ERR = {
    not_found:"الرمز غير صحيح أو الدوري انتهى", full:"الدوري ممتلئ", started:"بدأ هذا الدوري بالفعل",
    already_in:"أنت مشارك في دوري آخر", bad_size:"عدد غير صحيح", no_auth:"تعذر تسجيل الدخول، حاول مرة أخرى",
    not_member:"لم تعد في هذا الدوري", not_champion:"لا توجد مكافأة"
  };
  function g(id){ return document.getElementById(id); }
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function profName(){
    var p = Identity.getProfile && Identity.getProfile();
    return (p && p.display_name) || ((Identity.getCachedProfile && Identity.getCachedProfile()) || {}).display_name || "لاعب";
  }
  function say(t, cls){ var e = g("olMsg"); if(!e) return; e.textContent = t || ""; e.className = "olmsg " + (cls || ""); }
  function status(t){ var e = g("olStatus"); if(e) e.textContent = t; }
  function lock(v){ busy = v; ["olQuick","olCreate","olJoin"].forEach(function(id){ var b = g(id); if(b) b.disabled = v; }); }
  function rpc(n, a){ return Identity.rpc(n, a || {}); }

  /* ---------------- الدخول والخروج ---------------- */
  OT.open = async function(){
    snd("aClick"); OT.view = true; show("sOnline"); renderOnlineHome(); say("");
    if(!Identity.enabled()){ status("⚠️ الخدمة السحابية غير مفعّلة في هذه النسخة"); lock(true); return; }
    status("⏳ جارٍ الاتصال..."); lock(true);
    var prof = (Identity.getProfile && Identity.getProfile()) || await Identity.init();
    if(!prof){ status("📴 لا يوجد اتصال — اللعب الأونلاين يحتاج إنترنت"); return; }
    status("✅ متصل — أنت: " + prof.display_name); lock(false);
    if(OT.active && OT.id){ await OT.resume(true); return; }
    try{ var a = await rpc("ft_active"); if(a && a.ok && a.id){ await attach(a.id); } }catch(e){}
  };
  OT.resume = async function(quiet){
    if(!quiet) snd("aClick");
    OT.view = true;
    if(!OT.id){ OT.open(); return; }
    if(cur === "home"){ show("sOnline"); }
    await attach(OT.id);
  };
  // يُستدعى من الصفحة الرئيسية لإظهار زر «العودة لدوريّ الجاري»
  OT.check = async function(){
    var b = g("btnOtResume"); if(!b) return;
    b.style.display = (OT.active && OT.id) ? "block" : "none";
    if(OT.active || !Identity.enabled()) return;
    try{
      var a = await rpc("ft_active");
      if(a && a.ok && a.id){ OT.id = a.id; OT.active = true; b.style.display = "block"; startPoll(); }
    }catch(e){}
  };
  async function attach(id){
    OT.id = id; OT.active = true;
    try{
      var st = await rpc("ft_state", { p_id: id });
      if(st && st.ok){ startPoll(); apply(st); }
      else { drop(ERR[st && st.error] || "تعذر فتح الدوري"); }
    }catch(e){ say("تعذر الاتصال. حاول مرة أخرى.", "bad"); }
  }
  function adopt(st){ OT.id = st.t.id; OT.active = true; OT.view = true; startPoll(); apply(st); }

  async function submit(p){
    if(busy) return; lock(true); say("");
    try{
      var r = await p();
      if(r && r.ok){ adopt(r); }
      else if(r && r.error === "already_in" && r.id){ await attach(r.id); }
      else say(ERR[r && r.error] || "تعذر تنفيذ الطلب", "bad");
    }catch(e){ say("تعذر الاتصال. حاول مرة أخرى.", "bad"); }
    lock(false);
  }
  OT.quick  = function(){ snd("aClick"); submit(function(){ return rpc("ft_quick",  { p_size: olSize, p_name: profName(), p_skin: myChar }); }); };
  OT.create = function(){ snd("aClick"); submit(function(){ return rpc("ft_create", { p_size: olSize, p_name: profName(), p_skin: myChar, p_public: false }); }); };
  OT.joinCode = function(){
    snd("aClick");
    var code = (g("olCode").value || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if(code.length !== 6){ say("الرمز يتكون من 6 خانات", "bad"); return; }
    submit(function(){ return rpc("ft_join", { p_code: code, p_name: profName(), p_skin: myChar }); });
  };
  OT.confirmLeave = function(){
    snd("aClick");
    ask("مغادرة الدوري تُحتسب خسارة لباقي مبارياتك. هل أنت متأكد؟", function(){ OT.doLeave(); });
  };
  OT.doLeave = async function(){
    var id = OT.id; stopMatch();
    try{ if(id) await rpc("ft_leave", { p_id: id }); }catch(e){}
    drop("");
  };
  function drop(msg){
    OT.active = false; OT.id = null; OT.st = null; OT.inMatch = false; stopPoll(); stopMatch();
    running = false; cancelAnimationFrame(frameReq); try{ g("aCrowd").pause(); }catch(e){}
    ["mVs","mEnd","mDlg"].forEach(function(m){ g(m).classList.remove("on"); });
    var b = g("btnOtResume"); if(b) b.style.display = "none";
    if(OT.view){ show("sOnline"); renderOnlineHome(); say(msg || "", msg ? "bad" : ""); }
  }
  OT.share = async function(){
    var t = OT.st && OT.st.t; if(!t) return;
    var text = "تعال العب «دوري الفروجة» أونلاين! رمز الدوري: " + t.code;
    try{
      var P = (window.Capacitor && Capacitor.Plugins) || {};
      if(P.Share && window.IS_NATIVE){ await P.Share.share({ text: text, dialogTitle: "مشاركة رمز الدوري" }); return; }
      if(navigator.share){ await navigator.share({ text: text }); return; }
      if(navigator.clipboard){ await navigator.clipboard.writeText(text); g("lbHint").textContent = "تم نسخ الرمز ✅"; }
    }catch(e){}
  };

  /* ---------------- الاستعلام الدوري ---------------- */
  function startPoll(){
    stopPoll();
    (function tick(){
      pollT = setTimeout(async function(){
        if(!OT.active || !OT.id) return;
        await refresh();
        tick();
      }, cur === "match" ? 1500 : 2000);
    })();
  }
  function stopPoll(){ clearTimeout(pollT); pollT = null; }
  async function refresh(){
    if(polling || !OT.id) return; polling = true;
    try{ var st = await rpc("ft_state", { p_id: OT.id }); fails = 0; apply(st); }
    catch(e){ fails++; if(fails >= 4 && cur === "match") showMsg("⚠️ الاتصال ضعيف... جارٍ إعادة المحاولة"); }
    polling = false;
  }

  /* ---------------- تطبيق الحالة ---------------- */
  function apply(st){
    if(!st || !st.ok){
      if(st && (st.error === "not_member" || st.error === "not_found")) drop(ERR[st.error]);
      return;
    }
    OT.st = st;
    var t = st.t;
    if(t.status === "cancelled"){ drop("أُلغي هذا الدوري"); return; }
    var b = g("btnOtResume"); if(b) b.style.display = "block";
    if(t.status === "open"){
      if(OT.view){ renderLobby(); if(cur === "online" || cur === "lobby") show("sLobby"); }
      return;
    }
    if(!OT.view){ updateResumeLabel(); return; }
    buildS(st);
    if(cur === "lobby" || cur === "online"){ showBracket(); }
    else if(cur === "bracket"){ renderBracket(); renderBar(); }
    if(cur === "bracket") maybeEnter();
    if(cur === "match" && OT.inMatch) matchSync(st);
    autoClaim();
  }
  function updateResumeLabel(){
    var b = g("btnOtResume"), st = OT.st; if(!b || !st) return;
    var m = myOpenMatch(st), hot = m && (m.status === "ready" || m.status === "playing");
    b.textContent = hot ? "⚠️ مباراتك جاهزة! العودة للدوري الأونلاين" : "▶ العودة إلى دوري الأونلاين الجاري";
  }

  // تحويل حالة الخادم إلى بنية S التي تعرضها لوحة الدوري الحالية
  function buildS(st){
    var ps = st.players.slice().sort(function(a, b){ return (a.seat == null ? 99 : a.seat) - (b.seat == null ? 99 : b.seat); });
    var idx = {};
    var teams = ps.map(function(p, i){
      idx[p.id] = i;
      return { ch: p.skin, isPlayer: p.id === st.me, tag: "", name: p.name };
    });
    var rounds = [];
    st.matches.forEach(function(m){
      var live = m.status === "done" || m.status === "playing";
      var fa = m.status === "done" && m.forfeit && m.winner === m.a, fb = m.status === "done" && m.forfeit && m.winner === m.b;
      (rounds[m.round] = rounds[m.round] || [])[m.slot] = {
        id: m.id, a: m.a ? idx[m.a] : null, b: m.b ? idx[m.b] : null,
        sa: live ? (fa ? 8 : m.a_dep) : null, sb: live ? (fb ? 8 : m.b_dep) : null,
        w: m.status === "done" ? idx[m.winner] : null
      };
    });
    var pid = idx[st.me];
    var out = false, outAt = "";
    st.matches.forEach(function(m){
      if(m.status === "done" && (m.a === st.me || m.b === st.me) && m.winner !== st.me){
        out = true; outAt = ROUND_NAME(rounds[m.round].length);
      }
    });
    var me = ps.filter(function(p){ return p.id === st.me; })[0];
    S = { size: st.t.size, teams: teams, rounds: rounds, round: st.t.round, done: st.t.status === "finished",
          out: out || !!(me && me.left), champion: st.t.champion ? idx[st.t.champion] : null, outAt: outAt, online: true };
    PID = pid == null ? 0 : pid;
    myChar = teams[PID] ? teams[PID].ch : myChar;
  }
  function myOpenMatch(st){
    var found = null;
    (st.matches || []).forEach(function(m){
      if(!found && m.status !== "done" && (m.a === st.me || m.b === st.me)) found = m;
    });
    return found;
  }

  /* ---------------- شاشة الأونلاين الرئيسية + الغرفة ---------------- */
  function renderOnlineHome(){
    var c = C(myChar);
    g("olImg").src = c.img; g("olName").textContent = c.name;
    document.querySelectorAll("#olSizes .size").forEach(function(el){
      el.classList.toggle("sel", +el.getAttribute("data-s") === olSize);
    });
  }
  document.addEventListener("DOMContentLoaded", function(){
    document.querySelectorAll("#olSizes .size").forEach(function(el){
      el.onclick = function(){ snd("aClick"); olSize = +el.getAttribute("data-s"); renderOnlineHome(); };
    });
    var ci = g("olCode"); if(ci) ci.addEventListener("input", function(){ ci.value = ci.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
  });
  function renderLobby(){
    var st = OT.st; if(!st) return;
    g("lbCode").textContent = st.t.code;
    g("lbTitle").textContent = "اللاعبون (" + st.players.length + "/" + st.t.size + ")";
    g("lbHint").textContent = "يبدأ الدوري تلقائيًا عند اكتمال العدد — شارك الرمز مع أصدقائك" + (st.t["public"] ? " أو انتظر لاعبين عشوائيين." : ".");
    var box = g("lbSlots"); box.textContent = "";
    for(var i = 0; i < st.t.size; i++){
      var p = st.players[i], d = document.createElement("div");
      if(!p){ d.className = "olslot empty"; d.textContent = "⏳ في انتظار لاعب..."; }
      else {
        d.className = "olslot" + (p.id === st.me ? " me" : "");
        var im = document.createElement("img"); im.src = C(p.skin).img; d.appendChild(im);
        var nm = document.createElement("span"); nm.className = "nm"; nm.textContent = p.name + (p.id === st.me ? " (أنت)" : ""); d.appendChild(nm);
      }
      box.appendChild(d);
    }
  }

  /* ---------------- شريط لوحة الدوري ---------------- */
  OT.renderBar = function(){
    var b = g("bar"), h = "", m = myOpenMatch(OT.st);
    var leaveBtn = '<button class="btn gray" onclick="OT.confirmLeave()">🚪 مغادرة</button>';
    if(S.done){
      h += S.champion === PID
        ? '<div class="endNote">🏆 أنت بطل دوري الفروجة! مبروك 🎉</div>'
        : '<div class="endNote">انتهى الدوري<br>🏆 البطل: <b style="color:var(--gold)">' + tn(S.champion) + '</b></div>';
      h += '<div class="btnRow"><button class="btn gold" onclick="OT.finish()">🌐 دوري جديد</button><button class="btn gray" onclick="location.href=\'index.html\'">🏠 الرئيسية</button></div>';
    } else if(S.out){
      h += '<div class="endNote">خرجت من <b style="color:var(--gold)">' + esc(S.outAt || "الدوري") + '</b> — يمكنك متابعة بقية الدوري 👀</div>';
      h += '<div class="btnRow">' + leaveBtn + '</div>';
    } else if(m && m.a && m.b){
      var meA = m.a === OT.st.me, oid = null;
      S.teams.forEach(function(t, i){ if(OT.st.players[i] && OT.st.players[i].id === (meA ? m.b : m.a)) oid = i; });
      var o = C(S.teams[oid].ch), me = C(S.teams[PID].ch);
      h += '<div class="nextBox"><div class="av me"><img src="' + me.img + '" alt="">أنت</div><div class="vs">⚔</div>'
         + '<div class="av"><img src="' + o.img + '" alt="">' + tn(oid) + '</div></div>';
      var mine = meA ? m.a_ready : m.b_ready;
      if(m.status === "ready"){
        var left = Math.max(0, Math.ceil((m.ready_by_ms - Identity.serverNow()) / 1000));
        h += '<div class="endNote" style="font-size:15px;margin-bottom:6px">' + (mine ? "⏳ بانتظار جاهزية المنافس" : "اضغط «جاهز» عندما تكون مستعدًا")
           + ' — باقي ' + left + ' ث وإلا تُحتسب خسارة</div>';
        h += '<div class="btnRow">' + leaveBtn + '<button class="btn green" style="flex:2" ' + (mine ? 'disabled' : 'onclick="OT.ready()"') + '>' + (mine ? "✅ أنت جاهز" : "▶ أنا جاهز") + '</button></div>';
      } else {
        h += '<div class="endNote">🚀 المباراة تبدأ الآن...</div>';
      }
    } else {
      h += '<div class="endNote">⏳ بانتظار انتهاء المباريات الأخرى لتحديد منافسك...</div><div class="btnRow">' + leaveBtn + '</div>';
    }
    b.innerHTML = h;
  };
  setInterval(function(){ if(OT.view && cur === "bracket" && OT.st && window.S && !S.done) OT.renderBar(); }, 1000);

  OT.ready = async function(){
    snd("aClick");
    var m = myOpenMatch(OT.st); if(!m) return;
    try{ apply(await rpc("ft_ready", { p_match: m.id })); }catch(e){ say("تعذر الاتصال", "bad"); }
  };
  OT.finish = async function(){ // بعد انتهاء الدوري: العودة لشاشة الأونلاين لبدء دوري جديد
    snd("aClick"); var id = OT.id;
    try{ if(id) await rpc("ft_leave", { p_id: id }); }catch(e){}
    drop("");
  };

  /* ---------------- الدخول إلى المباراة ---------------- */
  function maybeEnter(){
    if(!OT.view || cur !== "bracket" || OT.inMatch) return;
    var m = myOpenMatch(OT.st);
    if(m && m.status === "playing" && m.start_ms) OT.enterMatch(m);
  }
  OT.enterMatch = async function(m){
    if(OT.inMatch) return;
    OT.inMatch = true; OT.mid = m.id; ended = false;
    var st = OT.st, meA = m.a === st.me, oppUid = meA ? m.b : m.a, oppIdx = 0;
    st.players.forEach(function(p, i){ if(p.id === oppUid) oppIdx = i; });
    var me = C(S.teams[PID].ch), o = C(S.teams[oppIdx].ch);
    g("vsRound").textContent = "⚔ " + ROUND_NAME(S.rounds[m.round].length);
    g("vsRow").innerHTML = '<div class="av me"><img src="' + me.img + '" alt=""><br>أنت</div><div class="vs">VS</div><div class="av"><img src="' + o.img + '" alt=""><br>' + tn(oppIdx) + '</div>';
    g("mVs").classList.add("on"); cur = "vs"; g("count").textContent = "";
    var my = ++token;
    while(true){
      if(my !== token || !OT.inMatch) return;
      var left = m.start_ms - Identity.serverNow();
      if(left <= 0) break;
      g("count").textContent = Math.max(1, Math.ceil(left / 1000));
      await sleep(100);
    }
    g("count").textContent = "انطلق!"; snd("aPow", .25);
    await sleep(350);
    if(my !== token || !OT.inMatch) return;
    g("mVs").classList.remove("on");
    var mine = meA ? m.a_dep : m.b_dep;
    beginMatch(oppIdx, { id: m.id, dep: mine });
  };

  /* ---------------- أثناء المباراة (يستدعيها المحرك) ---------------- */
  OT.matchBegan = function(om){
    reported = om.dep | 0; ended = false; oppX = 80; oppY = 250; oppTX = 80; oppTY = 250; oppCarry = false; oppPicked = 0;
    lastSent = ""; lastSentAt = 0; showMsg("");
    openChannel();
    clearInterval(sendT); sendT = setInterval(function(){ sendPos(false); }, 170);
  };
  OT.step = function(K){
    var f = Math.min(1, 0.3 * K);
    oppX += (oppTX - oppX) * f; oppY += (oppTY - oppY) * f;
    ax = FW - oppX - 60; ay = oppY;                       // انعكاس أفقي: المنافس على اليمين
    aiEl.style.left = ax + "px"; aiEl.style.top = ay + "px";
    aiCarry.style.left = (ax + 15) + "px"; aiCarry.style.top = (ay - 25) + "px";
    aiCarry.style.display = oppCarry ? "block" : "none";
    for(var i = 0; i < eggsA.length; i++){
      var t = i < oppPicked;
      eggsA[i].taken = t; eggsA[i].el.style.display = t ? "none" : "block";
    }
  };
  OT.picked = function(){ sendPos(true); };
  OT.deposited = function(n){ sendPos(true); pump(); };
  OT.finishWait = function(){ sendPos(true); showMsg("⏳ جارٍ تأكيد النتيجة..."); pump(); };

  function pickedCount(){ return eggsH.filter(function(e){ return e.taken; }).length; }
  function openChannel(){
    stopChannel();
    try{
      var c = Identity.client(); if(!c || !c.channel) return;
      chan = c.channel("ftm:" + OT.mid, { config: { broadcast: { self: false } } });
      chan.on("broadcast", { event: "p" }, function(msg){
        var d = (msg && msg.payload) || {};
        oppTX = +d.x || 0; oppTY = +d.y || 0; oppCarry = !!d.c;
        if(d.p > oppPicked) oppPicked = Math.min(8, d.p);
        if(d.d > as_){ as_ = Math.min(8, d.d); g("as").textContent = as_; fx(FW - 70, FH - 100); }
      });
      chan.subscribe();
    }catch(e){ chan = null; }
  }
  function stopChannel(){
    clearInterval(sendT); sendT = null;
    try{ if(chan){ var c = Identity.client(); if(c && c.removeChannel) c.removeChannel(chan); } }catch(e){}
    chan = null;
  }
  function stopMatch(){ stopChannel(); showMsg(""); }
  function sendPos(force){
    if(!chan || ended) return;
    var p = { x: Math.round(hx), y: Math.round(hy), c: carH ? 1 : 0, p: pickedCount(), d: hs };
    var j = JSON.stringify(p), now = Date.now();
    if(!force && j === lastSent && now - lastSentAt < 1500) return;
    lastSent = j; lastSentAt = now;
    try{ chan.send({ type: "broadcast", event: "p", payload: p }); }catch(e){}
  }
  function showMsg(t){
    if(!msgEl){
      msgEl = document.createElement("div");
      msgEl.style.cssText = "position:absolute;left:10px;right:10px;top:42%;text-align:center;font-size:24px;color:#fff;background:rgba(0,0,0,.7);border-radius:14px;padding:14px;z-index:4000;pointer-events:none;display:none";
      g("mGame").appendChild(msgEl);
    }
    msgEl.textContent = t || ""; msgEl.style.display = t ? "block" : "none";
  }

  // إبلاغ الخادم بالإيداعات بالترتيب (يعيد المحاولة عند ضعف الشبكة)
  async function pump(){
    if(pumping) return; pumping = true;
    try{
      while(reported < hs && OT.inMatch && !ended){
        var n = reported + 1;
        try{
          var r = await rpc("ft_report", { p_match: OT.mid, p_n: n });
          if(r && r.ok){
            apply(r);
            if(r.accepted){ reported = n; }
            else {
              var mm = (r.matches || []).filter(function(x){ return x.id === OT.mid; })[0];
              if(!mm || mm.status === "done") break;
              await sleep(1000);
            }
          } else { await sleep(1200); }
        }catch(e){ await sleep(1200); }
      }
    } finally { pumping = false; }
  }

  function matchSync(st){
    var m = null; st.matches.forEach(function(x){ if(x.id === OT.mid) m = x; });
    if(!m || ended) return;
    var oppDep = m.a === st.me ? m.b_dep : m.a_dep;
    if(oppDep > as_){ as_ = Math.min(8, oppDep); g("as").textContent = as_; }
    if(m.status === "done") matchOver(m);
  }

  OT.forfeit = async function(){
    if(!OT.inMatch || ended) return;
    try{ apply(await rpc("ft_forfeit", { p_match: OT.mid })); }
    catch(e){ showMsg("⚠️ تعذر الانسحاب، تحقق من الاتصال"); setTimeout(function(){ showMsg(""); }, 2500); }
  };

  function matchOver(m){
    if(ended) return; ended = true; OT.inMatch = false;
    running = false; cancelAnimationFrame(frameReq); stopMatch(); try{ g("aCrowd").pause(); }catch(e){}
    var st = OT.st, win = m.winner === st.me, meA = m.a === st.me;
    var ms = meA ? m.a_dep : m.b_dep, os = meA ? m.b_dep : m.a_dep;
    if(m.forfeit){ if(win) ms = 8; else os = 8; }
    var roundName = ROUND_NAME(S.rounds[m.round].length), final = m.round === S.rounds.length - 1, h = "";
    var oppIdx = 0; st.players.forEach(function(p, i){ if(p.id === (meA ? m.b : m.a)) oppIdx = i; });
    var how = m.forfeit ? (win ? " (انسحب المنافس)" : " (خسارة بالانسحاب)") : "";
    if(win && final){
      h = '<img class="trophy" src="image/prize3.png" alt=""><h3>🏆 أنت بطل دوري الفروجة!</h3>'
        + '<p>فزت في النهائي ' + ms + ' - ' + os + how + '<br>مكافأة البطل: <b style="color:var(--gold)">+' + st.t.reward + ' 🐔</b></p>';
      snd("aFw", .26); snd("aWin"); celebrate(40);
    } else if(win){
      var nxt = ROUND_NAME(S.rounds[m.round + 1].length);
      h = '<h3>✅ فزت ' + ms + ' - ' + os + '</h3><p>' + how + ' تأهلت إلى <b style="color:var(--gold)">' + nxt + '</b> 🎉<br>أمام ' + tn(oppIdx) + ' ضمن ' + roundName + ' ✔</p>';
      snd("aFw", .2); snd("aWin"); celebrate(18);
    } else {
      h = '<h3>💔 خسرت ' + ms + ' - ' + os + '</h3><p>خرجت من <b style="color:var(--gold)">' + roundName + '</b> أمام ' + tn(oppIdx) + '.' + how + '<br>يمكنك متابعة بقية الدوري.</p>';
      snd("aBad");
    }
    h += '<button class="btn gold" onclick="afterEnd()">عرض لوحة الدوري ▶</button>';
    g("endBox").innerHTML = h; g("mEnd").classList.add("on");
  }

  // مكافأة البطل: مرة واحدة يضمنها الخادم
  async function autoClaim(){
    var st = OT.st;
    if(claiming || !st || st.t.status !== "finished" || st.t.champion !== st.me || st.t.reward_claimed) return;
    claiming = true;
    try{
      var r = await rpc("ft_claim", { p_id: st.t.id });
      if(r && r.ok && r.amount > 0 && !r.already){
        Store.set("coins", Math.floor(Store.num("coins", 0)) + r.amount);
        bumpStats(function(s){ s.titles++; });
      }
      if(r && r.ok && OT.st) OT.st.t.reward_claimed = true;
    }catch(e){}
    claiming = false;
  }
})();
