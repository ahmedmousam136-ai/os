/* AuraScale Pharmacy AI assistant, step 1 (questions only).
   A floating button at the bottom-right of pharmacy.html opens a panel: type or hold the mic and speak
   (Bengali, English or mixed). Answers come from the shop's own data through the Edge Function ph-assistant.
   Needs: SQL ph-ai-1.sql, Edge Function ph-assistant, secret SARVAM_API_KEY. Uses _supa and _clinicId from the page. */
(function () {
  if (window.__phAI) return; window.__phAI = true;
  var S = { open: false, rec: null, chunks: [], t0: 0, timer: null, busy: false };
  var css = '#phai-btn{position:fixed;right:18px;bottom:18px;z-index:900;border:0;border-radius:28px;padding:12px 18px;background:#0f766e;color:#fff;font:600 15px system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.18);cursor:pointer}'
    + '#phai{position:fixed;right:18px;bottom:76px;z-index:901;width:min(380px,calc(100vw - 32px));max-height:min(560px,calc(100vh - 110px));display:none;flex-direction:column;background:#fff;color:#1f2933;border:1px solid #d9e2ec;border-radius:16px;box-shadow:0 12px 32px rgba(0,0,0,.18);font:14px/1.45 system-ui,sans-serif;overflow:hidden}'
    + '#phai.on{display:flex}#phai .hd{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #eef2f6;font-weight:700}#phai .hd small{font-weight:500;color:#52606d}'
    + '#phai .bd{flex:1;overflow:auto;padding:12px 14px}#phai .q{background:#f0f4f8;border-radius:10px;padding:8px 10px;margin:8px 0 4px;align-self:flex-end}#phai .a{padding:4px 2px 8px}#phai .it{display:flex;justify-content:space-between;gap:10px;border-bottom:1px dashed #e4e7eb;padding:3px 0;font-size:13px}#phai .it span:last-child{color:#52606d;text-align:right}'
    + '#phai .ft{display:flex;gap:8px;padding:10px;border-top:1px solid #eef2f6}#phai input{flex:1;min-width:0;border:1px solid #cbd2d9;border-radius:10px;padding:9px 10px;font:inherit}#phai button.b{border:0;border-radius:10px;padding:0 12px;background:#0f766e;color:#fff;font:inherit;font-weight:600;cursor:pointer}#phai button.mic{background:#e6fffa;color:#0f766e;border:1px solid #99e2d6}#phai button.mic.rec{background:#c81e1e;color:#fff;border-color:#c81e1e}'
    + '#phai .ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}#phai .ex button{border:1px solid #cbd2d9;background:#fff;border-radius:14px;padding:4px 10px;font:12px system-ui;cursor:pointer}#phai .er{color:#c81e1e}#phai .mt{height:4px;background:#eef2f6}#phai .mt i{display:block;height:4px;background:#0f766e}';
  function el(t, a, h) { var e = document.createElement(t); if (a) for (var k in a) e.setAttribute(k, a[k]); if (h != null) e.innerHTML = h; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var EX = ['কোন ওষুধ শেষ হয়ে গেছে?', 'আজকের বিক্রি কত?', '৩০ দিনে কোন ওষুধের মেয়াদ শেষ?', 'Low stock list'];
  function build() {
    var st = el('style', null, css); document.head.appendChild(st);
    var btn = el('button', { id: 'phai-btn', type: 'button', title: 'AuraScale AI' }, '✦ AI সহকারী'); document.body.appendChild(btn);
    var p = el('div', { id: 'phai', role: 'dialog', 'aria-label': 'AuraScale AI' });
    p.innerHTML = '<div class="hd"><span>AuraScale AI <small id="phai-use"></small></span><button type="button" class="b" id="phai-x" style="background:#fff;color:#52606d;padding:2px 8px">✕</button></div><div class="mt"><i id="phai-mt" style="width:0"></i></div>'
      + '<div class="bd" id="phai-bd"><div class="a">বাংলা বা ইংরেজিতে লিখুন, অথবা 🎤 চেপে ধরে বলুন। স্টক, মেয়াদ আর বিক্রি নিয়ে জিজ্ঞেস করতে পারেন।<div class="ex" id="phai-ex"></div></div></div>'
      + '<div class="ft"><button type="button" class="b mic" id="phai-mic" title="চেপে ধরে বলুন">🎤</button><input id="phai-in" placeholder="যেমন: কোন ওষুধ কম আছে?" maxlength="300"/><button type="button" class="b" id="phai-go">পাঠান</button></div>';
    document.body.appendChild(p);
    var ex = p.querySelector('#phai-ex'); EX.forEach(function (t) { var b = el('button', { type: 'button' }, esc(t)); b.onclick = function () { ask({ text: t }, t); }; ex.appendChild(b); });
    btn.onclick = function () { S.open = !S.open; p.classList.toggle('on', S.open); if (S.open) { status(); setTimeout(function () { p.querySelector('#phai-in').focus(); }, 50); } };
    p.querySelector('#phai-x').onclick = btn.onclick;
    p.querySelector('#phai-go').onclick = send;
    p.querySelector('#phai-in').addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
    var mic = p.querySelector('#phai-mic');
    mic.addEventListener('pointerdown', function (e) { e.preventDefault(); startRec(); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { mic.addEventListener(n, stopRec); });
  }
  function bd() { return document.getElementById('phai-bd'); }
  function add(html) { var d = el('div', null, html); bd().appendChild(d); bd().scrollTop = 1e9; return d; }
  function meter(used, cap) {
    var pct = cap ? Math.min(100, used / cap * 100) : 0;
    document.getElementById('phai-mt').style.width = pct + '%';
    document.getElementById('phai-mt').style.background = pct >= 80 ? '#c81e1e' : '#0f766e';
    document.getElementById('phai-use').textContent = '· এই মাসে ' + Math.round(pct) + '% ব্যবহার';
  }
  async function status() {
    try { var r = await _supa.rpc('ph_ai_status', { p_clinic: _clinicId }); if (!r.error && r.data) meter(Number(r.data.used_paise), Number(r.data.cap_paise)); } catch (e) {}
  }
  function send() { var i = document.getElementById('phai-in'), t = i.value.trim(); if (!t) return; i.value = ''; ask({ text: t }, t); }
  async function ask(body, shown) {
    if (S.busy) return; S.busy = true;
    if (shown) add('<div class="q">' + esc(shown) + '</div>');
    var w = add('<div class="a">…</div>');
    try {
      body.clinic_id = _clinicId;
      var r = await _supa.functions.invoke('ph-assistant', { body: body });
      var d = r.data; if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = null; } }
      if (!d || !d.ok) {
        var why = d && d.reason, msg = { monthly_limit: 'এই মাসের AI ব্যবহারের সীমা শেষ। অ্যাপের বাকি সব আগের মতো চলবে; পরের মাসে আবার চালু হবে।', sarvam_key_not_set: 'AI এখনও চালু হয়নি (সার্ভারে key বসানো বাকি)।', stt_failed: 'কথাটা বোঝা গেল না। আবার একটু স্পষ্ট করে বলুন।', audio_too_long: '৩০ সেকেন্ডের মধ্যে বলুন।', not_allowed: 'এই দোকানের AI ব্যবহারের অনুমতি নেই।' }[why] || 'এখন উত্তর দেওয়া গেল না। একটু পরে আবার চেষ্টা করুন।';
        w.innerHTML = '<div class="a er">' + esc(msg) + '</div>'; return;
      }
      if (!shown && d.transcript) w.insertAdjacentHTML('beforebegin', '<div class="q">🎤 ' + esc(d.transcript) + '</div>');
      w.innerHTML = '<div class="a">' + esc(d.answer) + (d.items && d.items.length ? '<div style="margin-top:6px">' + d.items.map(function (x) { return '<div class="it"><span>' + esc(x.name) + '</span><span>' + esc(x.detail) + '</span></div>'; }).join('') + '</div>' : '') + '</div>';
      meter(Number(d.used_paise), Number(d.cap_paise));
    } catch (e) { w.innerHTML = '<div class="a er">এখন উত্তর দেওয়া গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।</div>'; }
    finally { S.busy = false; bd().scrollTop = 1e9; }
  }
  async function startRec() {
    if (S.rec || S.busy) return;
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      var type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].filter(function (t) { return window.MediaRecorder && MediaRecorder.isTypeSupported(t); })[0] || '';
      S.chunks = []; S.rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      S.rec.ondataavailable = function (e) { if (e.data.size) S.chunks.push(e.data); };
      S.rec.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var ms = Date.now() - S.t0, blob = new Blob(S.chunks, { type: S.rec.mimeType || 'audio/webm' }); S.rec = null;
        document.getElementById('phai-mic').classList.remove('rec');
        if (ms < 700) return;
        var fr = new FileReader(); fr.onload = function () { ask({ audio_base64: String(fr.result), mime: blob.type, duration_ms: ms }, null); }; fr.readAsDataURL(blob);
      };
      S.t0 = Date.now(); S.rec.start(); document.getElementById('phai-mic').classList.add('rec');
      S.timer = setTimeout(stopRec, 30000);
    } catch (e) { add('<div class="a er">মাইক্রোফোন চালু করা গেল না। ব্রাউজারে মাইকের অনুমতি দিন।</div>'); }
  }
  function stopRec() { clearTimeout(S.timer); if (S.rec && S.rec.state === 'recording') S.rec.stop(); }
  function boot() { if (typeof _supa === 'undefined' || !window._clinicId && !(typeof _clinicId !== 'undefined' && _clinicId)) return setTimeout(boot, 800); build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
