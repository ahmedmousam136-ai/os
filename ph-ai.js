/* AuraScale Pharmacy AI assistant, step 2: questions + orders, refills, bills, discount, supplier list by voice.
   Every action shows a preview first and runs only after the shop taps Yes, through the shop's existing
   functions (cart + Bill button, pharmacy-order-send, ph_set_whatsapp).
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
    + '#phai .card{border:1px solid #d9e2ec;border-radius:12px;padding:10px;margin:6px 0}#phai .card h4{margin:0 0 6px;font-size:14px}#phai .row{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}#phai .row button{border:0;border-radius:10px;padding:8px 12px;font:600 13px system-ui;cursor:pointer;background:#0f766e;color:#fff}#phai .row button.no{background:#f0f4f8;color:#1f2933}#phai .row button:disabled{opacity:.5}#phai .warn{color:#b45309;font-size:13px}#phai .ok{color:#0f766e;font-weight:600}'
    + '#phai .ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}#phai .ex button{border:1px solid #cbd2d9;background:#fff;border-radius:14px;padding:4px 10px;font:12px system-ui;cursor:pointer}#phai .er{color:#c81e1e}#phai .mt{height:4px;background:#eef2f6}#phai .mt i{display:block;height:4px;background:#0f766e}';
  function el(t, a, h) { var e = document.createElement(t); if (a) for (var k in a) e.setAttribute(k, a[k]); if (h != null) e.innerHTML = h; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var EX = ['কোন ওষুধ কম আছে?', 'আজকের বিক্রি কত?', 'ডিস্ট্রিবিউটরের লিস্ট দাও', 'কম স্টকের অর্ডার বানাও'];
  function build() {
    var st = el('style', null, css); document.head.appendChild(st);
    var btn = el('button', { id: 'phai-btn', type: 'button', title: 'AuraScale AI' }, '✦ AI সহকারী'); document.body.appendChild(btn);
    var p = el('div', { id: 'phai', role: 'dialog', 'aria-label': 'AuraScale AI' });
    p.innerHTML = '<div class="hd"><span>AuraScale AI <small id="phai-use"></small></span><button type="button" class="b" id="phai-x" style="background:#fff;color:#52606d;padding:2px 8px">✕</button></div><div class="mt"><i id="phai-mt" style="width:0"></i></div>'
      + '<div class="bd" id="phai-bd"><div class="a">বাংলা বা ইংরেজিতে লিখুন, অথবা 🎤 চেপে ধরে বলুন। স্টক, মেয়াদ, বিক্রি জানতে পারেন; অর্ডার, বিল, ডিসকাউন্ট আর রিফিলও বলতে পারেন। কিছু পাঠানো বা বদলানোর আগে আপনাকে দেখিয়ে জিজ্ঞেস করবে।<div class="ex" id="phai-ex"></div></div></div>'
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
      meter(Number(d.used_paise), Number(d.cap_paise));
      if (d.parsed && ACT[d.intent]) { w.innerHTML = ''; try { await ACT[d.intent](d.parsed, w); } catch (e) { w.innerHTML = '<div class="a er">' + esc('এটা করা গেল না: ' + (e && e.message || e)) + '</div>'; } return; }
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

  /* ---------- step 2: actions. Each one shows a preview; nothing happens until Yes. ---------- */
  function has(f) { return typeof window[f] === 'function'; }
  function meds() { return (window.MEDS || []).filter(function (m) { return m.is_active !== false; }); }
  function per(m) { return /^(tab|tablet|cap|capsule)$/i.test(m.unit || '') ? Math.max(1, Number(m.pack_size) || 10) : 1; }
  function units(m, it) { var p = per(m), q = Number(it.qty) || 1; return p > 1 && it.unit !== 'tablet' ? q * p : q; }
  function human(m, q) { var p = per(m); return p > 1 ? (q % p === 0 ? (q / p) + ' পাতা' : q + ' ' + m.unit) : q + ' ' + (m.unit || ''); }
  function money(n) { return '₹' + (Math.round(n * 100) / 100).toLocaleString('en-IN'); }
  /* match each spoken item to the shop's own medicine; unclear ones are asked, never guessed */
  function matchItems(items, box, done) {
    var out = [], pending = items.slice();
    function next() {
      if (!pending.length) return done(out);
      var it = pending.shift(), c = has('mBest') ? mBest(it.name, meds(), 4) : [];
      if (c.length && c[0].s >= 0.75 && (!c[1] || c[1].s < c[0].s - 0.1)) { out.push({ m: c[0].x, it: it }); return next(); }
      var card = el('div', { class: 'card' }, '<h4>"' + esc(it.name) + '" কোনটা?</h4>' + (c.length ? '' : '<div class="warn">স্টকের তালিকায় এই নামে কিছু পাওয়া গেল না।</div>'));
      var row = el('div', { class: 'row' }); card.appendChild(row);
      c.forEach(function (o) { var b = el('button', { type: 'button' }, esc(o.x.name)); b.onclick = function () { card.remove(); out.push({ m: o.x, it: it }); next(); }; row.appendChild(b); });
      var sk = el('button', { type: 'button', class: 'no' }, 'বাদ দিন'); sk.onclick = function () { card.remove(); next(); }; row.appendChild(sk);
      box.appendChild(card); bd().scrollTop = 1e9;
    }
    next();
  }
  function confirmCard(box, title, bodyHtml, yesText, onYes) {
    var card = el('div', { class: 'card' }, '<h4>' + title + '</h4>' + bodyHtml), row = el('div', { class: 'row' });
    var y = el('button', { type: 'button' }, yesText), n = el('button', { type: 'button', class: 'no' }, 'বাতিল');
    n.onclick = function () { card.innerHTML = '<div class="tiny">বাতিল করা হয়েছে।</div>'; };
    y.onclick = async function () { y.disabled = n.disabled = true; y.textContent = 'হচ্ছে…'; try { var msg = await onYes(); card.innerHTML = '<div class="ok">' + msg + '</div>'; } catch (e) { y.disabled = n.disabled = false; y.textContent = yesText; card.insertAdjacentHTML('beforeend', '<div class="er">' + esc(e && e.message || e) + '</div>'); } bd().scrollTop = 1e9; };
    row.appendChild(y); row.appendChild(n); card.appendChild(row); box.appendChild(card); bd().scrollTop = 1e9; return card;
  }
  function phones() { return (has('ppLS') && ppLS('sup-phones')) || {}; }
  function supKey(s) { return has('roSupKey') ? roSupKey(s) : String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  async function supList() {
    var list = {}, P = phones(), N = window.SUP_NAMES || {};
    try { var r = await _supa.rpc('ph_supplier_list', { p_clinic_id: _clinicId }); (r.data || []).forEach(function (x) { list[x.key || supKey(x.name)] = { name: x.name || N[x.key] || x.key, phone: x.phone || '' }; }); } catch (e) {}
    Object.keys(P).forEach(function (k) { if (!list[k]) list[k] = { name: N[k] || k, phone: P[k] }; else if (!list[k].phone) list[k].phone = P[k]; });
    try { var b = await _supa.from('ph_batches').select('supplier').eq('clinic_id', _clinicId).not('supplier', 'is', null).order('created_at', { ascending: false }).limit(2000);
      (b.data || []).forEach(function (x) { var k = supKey(x.supplier); if (k && !list[k]) list[k] = { name: String(x.supplier).trim(), phone: '' }; }); } catch (e) {}
    return Object.keys(list).map(function (k) { return { key: k, name: list[k].name, phone: has('roPh10') ? roPh10(list[k].phone) : String(list[k].phone || '').replace(/\D/g, '').slice(-10) }; });
  }
  function findSup(list, said) {
    var w = supKey(said); if (!w) return null;
    var hit = list.filter(function (s) { return s.key.indexOf(w) >= 0 || w.indexOf(s.key) >= 0; });
    if (!hit.length && has('mScore')) hit = list.map(function (s) { return { s: s, v: mScore(said, s.name) }; }).filter(function (o) { return o.v >= 0.6; }).sort(function (a, b) { return b.v - a.v; }).map(function (o) { return o.s; });
    return hit[0] || null;
  }
  function rateOf(m) { return has('roRate') ? Number(roRate(m)) || 0 : 0; }
  function gstOf(m) { return Number(m.gst_rate) || 0; }
  async function sendOrder(sup, lines) {
    var key = 'order:' + supKey(sup.name) + ':' + lines.map(function (l) { return l.name + 'x' + l.qty; }).join('|') + ':' + new Date().toISOString().slice(0, 13);
    var c = await _supa.functions.invoke('ph-assistant', { body: { action: 'claim', clinic_id: _clinicId, key: key, kind: 'order' } });
    if (c.error) { var cd = null; try { cd = await c.error.context.json(); } catch (e) {} if (cd && cd.reason === 'already_done') throw new Error('এই অর্ডার আগেই পাঠানো হয়েছে, আবার পাঠানো হলো না।'); throw new Error('অর্ডার পাঠানো গেল না, আবার চেষ্টা করুন।'); }
    var r = await _supa.functions.invoke('pharmacy-order-send', { body: { clinic_id: _clinicId, supplier: { name: sup.name, phone: sup.phone }, lines: lines } });
    var d = r.data; if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = null; } }
    if (!d || !d.ok) throw new Error('পাঠানো গেল না: ' + ((d && (d.message || d.reason)) || 'Re-order স্ক্রিন থেকে চেষ্টা করুন'));
    return 'অর্ডার ' + esc(d.order_no || '') + ' পাঠানো হয়েছে ' + esc(sup.name) + '-এর WhatsApp-এ (' + esc(d.sent_to || sup.phone) + ')।';
  }
  function orderPreview(box, sup, rows) {
    var lines = rows.map(function (r) { var q = units(r.m, r.it), rt = rateOf(r.m), g = gstOf(r.m); return { m: r.m, name: r.m.name, qty: q, unit: r.m.unit, rate: rt, gst: g, amount: q * rt * (1 + g / 100) }; });
    var tot = lines.reduce(function (a, l) { return a + l.amount; }, 0);
    var body = lines.map(function (l) { return '<div class="it"><span>' + esc(l.name) + '</span><span>' + esc(human(l.m, l.qty)) + (l.rate ? ' · ' + money(l.amount) : '') + '</span></div>'; }).join('')
      + '<div class="it"><b>আনুমানিক মোট</b><b>' + (tot ? money(tot) : 'দাম জানা নেই') + '</b></div>';
    if (!/^[6-9]\d{9}$/.test(sup.phone || '')) { box.appendChild(el('div', { class: 'card' }, '<h4>' + esc(sup.name) + '</h4>' + body + '<div class="warn">এই ডিস্ট্রিবিউটরের WhatsApp নম্বর সেভ নেই। Re-order স্ক্রিনে নম্বর দিন, তারপর আবার বলুন।</div>')); return; }
    confirmCard(box, esc(sup.name) + ' · WhatsApp ' + esc(sup.phone), body, '✓ অর্ডার পাঠাও', function () { return sendOrder(sup, lines.map(function (l) { return { name: l.name, qty: l.qty, unit: l.unit, rate: l.rate, gst: l.gst }; })); });
  }
  var ACT = {
    suppliers: async function (p, box) {
      var L = await supList();
      box.innerHTML = '<div class="a">' + L.length + ' জন ডিস্ট্রিবিউটর:' + L.map(function (s) { return '<div class="it"><span>' + esc(s.name) + '</span><span>' + (s.phone ? esc(s.phone) : 'নম্বর নেই') + '</span></div>'; }).join('') + '</div>';
    },
    order: async function (p, box) {
      if (!p.items || !p.items.length) { box.innerHTML = '<div class="a">কোন ওষুধ কতটা অর্ডার করবেন বলুন, যেমন "রাজা ফার্মাকে ১০ পাতা Dolo 650"।</div>'; return; }
      var L = await supList(), sup = p.supplier ? findSup(L, p.supplier) : null;
      box.innerHTML = '<div class="a">অর্ডারের খসড়া। দেখে নিয়ে পাঠান:</div>';
      matchItems(p.items, box, function (rows) {
        if (!rows.length) { box.appendChild(el('div', { class: 'a' }, 'কোনো ওষুধ বাছা হয়নি।')); return; }
        if (sup) return orderPreview(box, sup, rows);
        if (p.supplier) box.appendChild(el('div', { class: 'warn' }, '"' + esc(p.supplier) + '" নামে কোনো ডিস্ট্রিবিউটর পাওয়া গেল না।'));
        var card = el('div', { class: 'card' }, '<h4>কাকে পাঠাবেন?</h4>'), row = el('div', { class: 'row' }); card.appendChild(row);
        L.filter(function (s) { return s.phone; }).slice(0, 12).forEach(function (s) { var b = el('button', { type: 'button' }, esc(s.name)); b.onclick = function () { card.remove(); orderPreview(box, s, rows); }; row.appendChild(b); });
        if (!row.children.length) card.insertAdjacentHTML('beforeend', '<div class="warn">WhatsApp নম্বর সহ কোনো ডিস্ট্রিবিউটর সেভ নেই। Re-order স্ক্রিনে নম্বর দিন।</div>');
        box.appendChild(card);
      });
    },
    low_stock_order: async function (p, box) {
      if (!has('roLoad')) throw new Error('Re-order অংশ লোড হয়নি।');
      box.innerHTML = '<div class="a">কম স্টক দেখে অর্ডার তৈরি হচ্ছে…</div>';
      await roLoad();
      var rows = (window.RO && RO.rows || []).filter(function (r) { return r.on && Number(r.qty) > 0 && window.MEDMAP && MEDMAP[r.id]; });
      if (!rows.length) { box.innerHTML = '<div class="a">এখন কিছু অর্ডার করার দরকার নেই, সব স্টক ঠিক আছে।</div>'; return; }
      var L = await supList(), by = {};
      rows.forEach(function (r) { var k = supKey(r.supplier); (by[k] = by[k] || { name: r.supplier, rows: [] }).rows.push({ m: MEDMAP[r.id], it: { qty: Number(r.qty), unit: 'tablet' } }); });
      box.innerHTML = '<div class="a">' + rows.length + 'টা ওষুধ, ' + Object.keys(by).length + ' জন ডিস্ট্রিবিউটর। প্রতিটা দেখে নিয়ে আলাদা করে পাঠান:</div>';
      Object.keys(by).forEach(function (k) { var s = L.filter(function (x) { return x.key === k; })[0] || { name: by[k].name, phone: '' }; orderPreview(box, s, by[k].rows); });
    },
    bill: async function (p, box) {
      if (!has('cartAdd') || !has('posRender')) throw new Error('বিলিং অংশ লোড হয়নি।');
      if (!p.items || !p.items.length) { if (p.discount_pct != null) return ACT.discount(p, box); box.innerHTML = '<div class="a">কোন ওষুধ কতটা বিল করবেন বলুন।</div>'; return; }
      box.innerHTML = '<div class="a">বিলের খসড়া:</div>';
      matchItems(p.items, box, function (rows) {
        if (!rows.length) return;
        var body = rows.map(function (r) { var q = units(r.m, r.it), ok = q <= Number(r.m.stock || 0); return '<div class="it"><span>' + esc(r.m.name) + '</span><span>' + esc(human(r.m, q)) + (ok ? '' : ' · <b class="warn">স্টকে ' + esc(human(r.m, Number(r.m.stock || 0))) + '</b>') + '</span></div>'; }).join('')
          + (p.discount_pct != null ? '<div class="it"><span>ডিসকাউন্ট</span><span>' + p.discount_pct + '%</span></div>' : '');
        confirmCard(box, 'কার্টে বসাব?', body, '✓ কার্টে দাও', function () {
          var short = [];
          rows.forEach(function (r) { var res = cartAdd(r.m.id, units(r.m, r.it)); if (res && res.short > 0) short.push(r.m.name); });
          if (p.discount_pct != null && document.getElementById('c-disc') && !document.getElementById('c-disc').disabled) document.getElementById('c-disc').value = p.discount_pct;
          posRender(); if (has('dTab')) dTab('pos');
          return 'কার্টে বসানো হয়েছে। কাস্টমারের নাম আর পেমেন্ট দেখে <b>Bill</b> চাপুন।' + (short.length ? '<br><span class="warn">স্টক কম, পুরোটা বসেনি: ' + esc(short.join(', ')) + '</span>' : '');
        });
      });
    },
    discount: async function (p, box) {
      var d = document.getElementById('c-disc'); if (!d || p.discount_pct == null) { box.innerHTML = '<div class="a">কত শতাংশ ডিসকাউন্ট দেবেন বলুন, যেমন "১০% ডিসকাউন্ট দাও"।</div>'; return; }
      if (d.disabled) { box.innerHTML = '<div class="a warn">ভর্তি রোগীর (IPD) বিলে ডিসকাউন্ট দেওয়া যায় না।</div>'; return; }
      box.innerHTML = '';
      confirmCard(box, 'এখনকার বিলে ' + p.discount_pct + '% ডিসকাউন্ট দেব?', '', '✓ দাও', function () { d.value = p.discount_pct; if (has('posRender')) posRender(); if (has('dTab')) dTab('pos'); return p.discount_pct + '% ডিসকাউন্ট বসানো হয়েছে।'; });
    },
    refill: async function (p, box) {
      var days = Number(p.days) || 0;
      if (!p.customer && !p.phone) { box.innerHTML = '<div class="a">কোন কাস্টমার আর কত দিন পরে বলুন, যেমন "রহিম আলীকে ৩০ দিন পরে রিফিল দাও"।</div>'; return; }
      if (!days) { box.innerHTML = '<div class="a">কত দিন পরে রিফিল মেসেজ যাবে বলুন (৫, ৭, ১০, ১৫, ৩০, ৬০ বা ৯০ দিন)।</div>'; return; }
      var q = _supa.from('ph_sales').select('id,bill_no,patient_name,patient_phone,created_at').eq('clinic_id', _clinicId).eq('cancelled', false).not('patient_phone', 'is', null).order('created_at', { ascending: false }).limit(5);
      q = p.phone ? q.like('patient_phone', '%' + p.phone) : q.ilike('patient_name', '%' + String(p.customer).replace(/[%_]/g, '') + '%');
      var r = await q; var L = r.data || [];
      if (!L.length) { box.innerHTML = '<div class="a">মোবাইল নম্বর সহ এই নামে কোনো বিল পাওয়া গেল না। রিফিলের জন্য বিলে নম্বর থাকা দরকার।</div>'; return; }
      box.innerHTML = '<div class="a">কোন বিলে রিফিল বসাবেন?</div>';
      L.forEach(function (s) {
        var due = new Date(Date.now() + days * 864e5).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        confirmCard(box, esc(s.patient_name || '') + ' · ' + esc(String(s.patient_phone).slice(-10)), '<div class="tiny">বিল ' + esc(s.bill_no || '') + ' · ' + new Date(s.created_at).toLocaleDateString('en-IN') + '</div><div>' + due + ' তারিখে WhatsApp-এ রিফিল মেসেজ যাবে।</div>', '✓ রিফিল সেট করো', async function () {
          var w = await _supa.rpc('ph_set_whatsapp', { p_sale_id: s.id, p_ok: true, p_refill_days: days });
          if (w.error) throw new Error('সেট করা গেল না: ' + w.error.message);
          return 'রিফিল সেট হয়েছে। ' + due + ' তারিখে নিজে থেকে মেসেজ যাবে।';
        });
      });
    }
  };
  function boot() { if (typeof _supa === 'undefined' || !window._clinicId && !(typeof _clinicId !== 'undefined' && _clinicId)) return setTimeout(boot, 800); build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
