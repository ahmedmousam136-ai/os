/* AuraScale Wholesale AI assistant (wholesale.html), v1.
   Same way of working as the pharmacy assistant: type or speak (Bengali, English or mixed), or send a photo.
   The Edge Function wh-assistant only understands the sentence; every answer here comes from the business's own
   data read with the user's own login, and every action (invoice, payment, purchase order, reminder, statement,
   new party) is shown first and runs only after Yes, through the page's own screens and functions
   (sellAddQty + sellSave, paySave, woSend, remind, ledgerPdf, partyEdit, inboxUse, scanReview).
   Needs: SQL wh-ai-1.sql, Edge Function wh-assistant, secret SARVAM_API_KEY. */
(function () {
  if (window.__whAI) return; window.__whAI = true;
  var LASTI = '';
  var HIST = [];
  function histKey() { try { return 'whai-h-' + _clinicId; } catch (e) { return 'whai-h'; } }
  function histLoad() { try { var o = JSON.parse(localStorage.getItem(histKey()) || 'null'); HIST = o && (Date.now() - o.at < 3 * 3600e3) && Array.isArray(o.h) ? o.h : []; } catch (e) { HIST = []; } }
  function histSave() { try { localStorage.setItem(histKey(), JSON.stringify({ at: Date.now(), h: HIST.slice(-12) })); } catch (e) {} }
  function histAdd(r, t) { t = String(t || '').replace(/\s+/g, ' ').trim(); if (!t) return; HIST.push({ r: r, t: t.slice(0, 300) }); if (HIST.length > 12) HIST = HIST.slice(-12); histSave(); }
  function histClear() { HIST = []; LASTI = ''; try { localStorage.removeItem(histKey()); } catch (e) {} }
  var S = { open: false, busy: false };
  var css = '#whai-btn{position:fixed;left:18px;bottom:18px;z-index:900;border:0;border-radius:28px;padding:12px 18px;background:#0f766e;color:#fff;font:600 15px system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.18);cursor:pointer}'
    + '#whai{position:fixed;left:18px;bottom:76px;z-index:901;width:min(380px,calc(100vw - 32px));max-height:min(560px,calc(100vh - 110px));display:none;flex-direction:column;background:#fff;color:#1f2933;border:1px solid #d9e2ec;border-radius:16px;box-shadow:0 12px 32px rgba(0,0,0,.18);font:15px/1.5 system-ui,sans-serif;overflow:hidden}'
    + '#whai.on{display:flex}#whai .hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid #eef2f6;font-weight:700}#whai .hd>span:first-child{min-width:0}#whai .hd>span:last-child{display:flex;flex-shrink:0;white-space:nowrap}#whai .hd small{display:block;font-weight:500;color:#52606d;font-size:12px}'
    + '#whai .bd{flex:1;overflow:auto;padding:12px 14px}#whai .q{background:#f0f4f8;border-radius:10px;padding:8px 10px;margin:8px 0 4px;align-self:flex-end}#whai .a{padding:4px 2px 8px}#whai .it{display:flex;justify-content:space-between;gap:10px;border-bottom:1px dashed #e4e7eb;padding:3px 0;font-size:13px}#whai .it span:last-child{color:#52606d;text-align:right}'
    + '#whai .ft{display:flex;gap:8px;padding:10px;border-top:1px solid #eef2f6}#whai input{flex:1;min-width:0;border:1px solid #cbd2d9;border-radius:10px;padding:9px 10px;font:inherit}#whai button.b{border:0;border-radius:10px;padding:0 12px;background:#0f766e;color:#fff;font:inherit;font-weight:600;cursor:pointer}#whai button.mic{background:#e6fffa;color:#0f766e;border:1px solid #99e2d6}#whai button.mic.rec{background:#c81e1e;color:#fff;border-color:#c81e1e}'
    + '#whai .card{border:1px solid #d9e2ec;border-radius:12px;padding:10px;margin:6px 0}#whai .card h4{margin:0 0 6px;font-size:14px}#whai .row{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}#whai .row button{border:0;border-radius:10px;padding:8px 12px;font:600 13px system-ui;cursor:pointer;background:#0f766e;color:#fff}#whai .row button.no{background:#f0f4f8;color:#1f2933}#whai .row button:disabled{opacity:.5}#whai .warn{color:#b45309;font-size:13px}#whai .ok{color:#0f766e;font-weight:600}'
    + '#whai .ft{flex-direction:column}#whai .ft .r1{display:flex;gap:8px;align-items:flex-end}#whai .ft .r1 button{height:40px}#whai .vb{display:none;align-items:center;gap:8px}#whai .ft.voice .vb{display:flex}#whai .ft.voice .r1 .mic,#whai .ft.voice .r1 #whai-go{display:none}#whai .vb canvas{flex:1;height:34px;min-width:0}#whai .vb .tm{font:12px system-ui;color:#52606d;min-width:34px;text-align:right}#whai .cb{width:36px;height:36px;border-radius:50%;border:1px solid #cbd2d9;background:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;color:#1f2933}#whai .cb.send{background:#1f2933;border-color:#1f2933;color:#fff}#whai .set{border:1px solid #d9e2ec;border-radius:12px;padding:10px;margin-bottom:8px;font-size:13px}#whai .set label{display:flex;gap:8px;align-items:flex-start}'
    + 'body.whai-r #whai-btn,body.whai-r #whai{left:auto;right:18px}'
    /* v18: anchored top AND bottom, so the head (with ✕) can never go off screen; the inside scrolls, not the page */
    + '#whai{top:16px;max-height:none;height:auto}#whai .hd,#whai .ft{flex-shrink:0}#whai .bd{min-height:0;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}'
    + '@media(max-width:899px){#whai{top:8px;bottom:8px;left:8px;right:8px;width:auto;height:auto;border-radius:14px}body.whai-r #whai{left:8px;right:8px}body.whai-lock{overflow:hidden;touch-action:none}#whai{touch-action:auto}}'
    + '@media(min-width:900px){#whai{width:min(1180px,76vw);max-width:none;top:12px;bottom:72px;height:auto;max-height:none}}'
    + '#whai .qb input,#whai .qb select{font:inherit;padding:8px 10px;border:1px solid #cbd2d9;border-radius:9px;width:100%;box-sizing:border-box}#whai .qb label{display:block;font-size:12px;color:#52606d;margin-top:8px}'
    + '#whai .qg{display:grid;grid-template-columns:1.4fr 1fr;gap:8px}#whai .sug{border:1px solid #d9e2ec;border-radius:10px;margin-top:4px;overflow:hidden;display:none}#whai .sug.on{display:block}'
    + '#whai .sg{display:flex;align-items:center;gap:10px;padding:7px 10px;cursor:pointer;border-bottom:1px solid #f0f4f8}#whai .sg:last-child{border-bottom:0}#whai .sg.hi,#whai .sg:hover{background:#e6fffa}'
    + '#whai .sg .ph{width:34px;height:34px;border-radius:8px;flex-shrink:0;background:#e6fffa;color:#0f766e;display:flex;align-items:center;justify-content:center;font-weight:700;overflow:hidden}#whai .sg .ph img{width:100%;height:100%;object-fit:cover}'
    + '#whai .sg .t{flex:1;min-width:0}#whai .sg .t b{font-weight:600}#whai .sg .t mark{background:#fef3c7;color:inherit;padding:0}#whai .sg .t small{display:block;color:#52606d;font-size:12px}'
    + '#whai .qr{border:1px solid #d9e2ec;border-radius:12px;padding:10px;margin-top:8px;background:#fafcfd}#whai .qr .top{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:600}'
    + '#whai .ch{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center}#whai .ch span.l{font-size:12px;color:#52606d;min-width:52px}'
    + '#whai .ch button{border:1px solid #cbd2d9;background:#fff;color:#1f2933;border-radius:999px;padding:5px 11px;font:13px system-ui;cursor:pointer}#whai .ch button.on{background:#0f766e;border-color:#0f766e;color:#fff}'
    + '#whai .ch input{width:70px;padding:5px 8px}#whai .qty{display:inline-flex;align-items:center;gap:6px}#whai .qty button{width:28px;height:28px;border-radius:8px;border:1px solid #cbd2d9;background:#fff;font-weight:700;cursor:pointer}'
    + '#whai-ac{display:none;border:1px solid #d9e2ec;border-radius:12px;max-height:46vh;overflow:auto;background:#fff;box-shadow:0 -6px 18px rgba(0,0,0,.06)}#whai-ac .gh{font-size:11px;color:#52606d;padding:6px 10px 2px;font-weight:700;letter-spacing:.02em}#whai-ac .tip{font-size:11px;color:#7b8794;padding:4px 10px 6px}'
    + '#whai .qb .go{width:100%;margin-top:12px;padding:12px;border:0;border-radius:12px;background:#0f766e;color:#fff;font:700 15px system-ui;cursor:pointer}#whai .qb .go:disabled{background:#9fb3c8;cursor:not-allowed}'
    + '#whai textarea{flex:1;min-width:0;border:1px solid #cbd2d9;border-radius:10px;padding:9px 10px;font:inherit;line-height:1.4;resize:none;height:52px;max-height:180px;overflow-y:auto;font-size:15px}'
    + '#whai .ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}#whai .ex button{border:1px solid #cbd2d9;background:#fff;border-radius:14px;padding:4px 10px;font:12px system-ui;cursor:pointer}#whai .er{color:#c81e1e}#whai .mt{height:4px;background:#eef2f6}#whai .mt i{display:block;height:4px;background:#0f766e}'
    /* v20: the assistant takes 85% of the screen on a computer (centred), full screen on a phone */
    + '@media(min-width:900px){#whai,body.whai-r #whai{left:7.5vw;right:7.5vw;top:7.5vh;bottom:7.5vh;width:auto;height:auto;max-height:none}}'
    + '#whai{font-size:16px}#whai .bd{padding:16px 20px}#whai textarea{font-size:16px}#whai .it{font-size:14px;padding:5px 0}'
    + '#whai-att{display:none;gap:8px;flex-wrap:wrap;align-items:center;padding:2px 0}#whai-att.on{display:flex}#whai-att .th{position:relative;width:64px;height:64px;border-radius:10px;border:1px solid #d9e2ec;overflow:hidden;background:#f0f4f8;display:flex;align-items:center;justify-content:center;font-size:12px;color:#52606d}'
    + '#whai-att .th img{width:100%;height:100%;object-fit:cover}#whai-att .th button{position:absolute;top:2px;right:2px;width:22px;height:22px;border-radius:11px;border:0;background:rgba(0,0,0,.6);color:#fff;font-size:12px;line-height:22px;padding:0;cursor:pointer}#whai-att .tip{font-size:12px;color:#52606d;flex:1;min-width:160px}'
    + '#whai-am{display:none;flex-direction:column;gap:2px;border:1px solid #d9e2ec;border-radius:12px;background:#fff;box-shadow:0 -6px 18px rgba(0,0,0,.08);padding:6px;max-width:360px}#whai-am.on{display:flex}#whai-am button{display:flex;gap:10px;align-items:center;text-align:left;border:0;background:#fff;border-radius:8px;padding:10px 12px;font:15px system-ui;cursor:pointer;color:#1f2933}#whai-am button:hover{background:#e6fffa}#whai-am small{display:block;color:#52606d;font-size:12px}'
    + '#whai .q .qi{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px}#whai .q .qi img{width:54px;height:54px;object-fit:cover;border-radius:8px}'
    + '#whai .lx{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}#whai .lx button{border:1px solid #cbd2d9;background:#fff;border-radius:10px;padding:6px 12px;font:600 13px system-ui;cursor:pointer;color:#1f2933}';
  function el(t, a, h) { var e = document.createElement(t); if (a) for (var k in a) e.setAttribute(k, a[k]); if (h != null) e.innerHTML = h; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var EX = ['কোন প্রোডাক্ট কম আছে?', 'আজকের বিক্রি কত?', 'কার কাছে কত টাকা বাকি?', 'আজ কত টাকা আদায় হলো?', 'কোন দোকান অর্ডার পাঠিয়েছে?', 'কম স্টকের অর্ডার বানাও', 'এই মাসে সবচেয়ে বেশি কী বিক্রি হলো?', '৯০ দিনের মধ্যে কোন ব্যাচের মেয়াদ শেষ?', 'যাদের মেয়াদ পেরিয়েছে তাদের রিমাইন্ডার পাঠাও', 'আজ কোন স্টাফ আসেনি?'];
  function build() {
    var st = el('style', null, css); document.head.appendChild(st);
    var btn = el('button', { id: 'whai-btn', type: 'button', title: 'AuraScale AI' }, '✦ AI সহকারী'); document.body.appendChild(btn);
    var p = el('div', { id: 'whai', role: 'dialog', 'aria-label': 'AuraScale AI' });
    p.innerHTML = '<div class="hd"><span>AuraScale AI · হোলসেল <span style="font-size:11px;color:#7b8794;font-weight:500">v1</span> <small id="whai-use"></small></span><span><button type="button" class="b" id="whai-new" title="নতুন কথা শুরু (আগের কথা ভুলে যাবে, মনে রাখা জিনিস থাকবে)" style="background:#fff;color:#52606d;border:1px solid #d9e2ec;padding:3px 8px;margin-right:6px;font-size:13px">＋ নতুন</button><button type="button" class="b" id="whai-side" title="প্যানেল অন্য পাশে সরান" style="background:#fff;color:#52606d;border:1px solid #d9e2ec;padding:3px 8px;margin-right:6px;font-size:13px">⇆</button><button type="button" class="b" id="whai-x" style="background:#fff;color:#52606d;padding:2px 8px">✕</button></span></div><div class="mt"><i id="whai-mt" style="width:0"></i></div>'
      + '<div class="bd" id="whai-bd"><div class="a">বাংলা বা ইংরেজিতে লিখুন, অথবা 🎤 চেপে বলুন, শেষ হলে ↑ চাপুন। স্টক, মেয়াদ, বিক্রি, কেনা, কার কাছে কত বাকি, আদায়, বেশি বিক্রি, বড় কাস্টমার, কোন দোকান অর্ডার দিল, স্টাফের হাজিরা জিজ্ঞেস করুন। বলতে পারেন: <b>"রায় মেডিকেলকে Dolo 650 ১০ বক্স, Pan 40 ৫ বক্স বিল করো"</b>, <b>"কম স্টকের অর্ডার বানাও"</b>, <b>"রায় মেডিকেল ৫০০০ টাকা দিল UPI-তে"</b>, <b>"রায় মেডিকেলের খতিয়ান পাঠাও"</b>, <b>"বাকি থাকা সবাইকে রিমাইন্ডার"</b>। 📎 চেপে কেনার বিল, দোকানের অর্ডার বা টাকার রসিদের ছবি দিন। কিছু সেভ বা পাঠানোর আগে আপনাকে দেখিয়ে জিজ্ঞেস করবে।<div class="ex" id="whai-ex"></div></div></div>'
      + '<div class="ft" id="whai-ft"><div class="r1"><button type="button" class="b mic" id="whai-mic" title="বলুন">🎤</button><button type="button" class="b mic" id="whai-cam" title="ছবি বা PDF যোগ করুন">📎</button><textarea id="whai-in" rows="1" placeholder="যেমন: কার কাছে কত টাকা বাকি?" maxlength="500"></textarea><button type="button" class="b" id="whai-go">পাঠান</button></div>'
      + '<div class="vb"><button type="button" class="cb" id="whai-vx" title="বাতিল"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><canvas id="whai-wave" width="400" height="68"></canvas><span class="tm" id="whai-tm">0:00</span><button type="button" class="cb" id="whai-vp" title="থামান"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg></button><button type="button" class="cb send" id="whai-vs" title="পাঠান"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></div></div>';
    document.body.appendChild(p);
    p.querySelector('#whai-new').onclick = function () { histClear(); add('<div class="a" style="color:#52606d">নতুন কথা শুরু। আগের কথোপকথন মুছে গেল; যা মনে রাখতে বলেছিলেন সেগুলো থাকবে।</div>'); };
    var ex = p.querySelector('#whai-ex'); EX.forEach(function (t) { var b = el('button', { type: 'button' }, esc(t)); b.onclick = function () { ask({ text: t }, t); }; ex.appendChild(b); });
    btn.onclick = function () { S.open = !S.open; p.classList.toggle('on', S.open); lockPage(); if (S.open) { status(); setTimeout(function () { p.querySelector('#whai-in').focus(); }, 50); } };
    p.querySelector('#whai-x').onclick = btn.onclick;
    p.querySelector('#whai-go').onclick = send;
    p.querySelector('#whai-in').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    p.querySelector('#whai-in').addEventListener('input', grow);
    p.querySelector('#whai-mic').onclick = startRec;
    p.querySelector('#whai-cam').onclick = attMenu;
    p.querySelector('#whai-in').addEventListener('paste', function (e) { var fs = [].filter.call((e.clipboardData && e.clipboardData.files) || [], function (f) { return /^image\/|pdf$/.test(f.type); }); if (fs.length) { e.preventDefault(); attAdd(fs); } });
    p.addEventListener('dragover', function (e) { e.preventDefault(); });
    p.addEventListener('drop', function (e) { var fs = [].filter.call((e.dataTransfer && e.dataTransfer.files) || [], function (f) { return /^image\/|pdf$/.test(f.type) || /\.pdf$/i.test(f.name); }); if (fs.length) { e.preventDefault(); attAdd(fs); } });
    p.querySelector('#whai-vx').onclick = function () { voiceEnd(false); };
    p.querySelector('#whai-vp').onclick = voicePause;
    p.querySelector('#whai-vs').onclick = function () { voiceEnd(true); };
    p.querySelector('#whai-side').onclick = function () { var r = !document.body.classList.contains('whai-r'); document.body.classList.toggle('whai-r', r); try { localStorage.setItem('whai-side', r ? 'r' : 'l'); } catch (e) {} };
    try { if (localStorage.getItem('whai-side') === 'r') document.body.classList.add('whai-r'); } catch (e) {}
  }
  function bd() { return document.getElementById('whai-bd'); }
  function add(html) { var d = el('div', null, html); bd().appendChild(d); bd().scrollTop = 1e9; return d; }
  function meter(used, cap) {
    if (!(cap > 0)) return;
    var pct = Math.min(100, used / cap * 100);
    document.getElementById('whai-mt').style.width = pct + '%';
    document.getElementById('whai-mt').style.background = pct >= 80 ? '#c81e1e' : '#0f766e';
    document.getElementById('whai-use').textContent = '· এই মাসে ' + Math.round(pct) + '% ব্যবহার';
  }
  async function status() {
    try { var r = await _supa.rpc('ph_ai_status', { p_clinic: _clinicId }); if (!r.error && r.data && r.data.cap_paise != null) meter(Number(r.data.used_paise), Number(r.data.cap_paise)); } catch (e) {}
  }
  function voiceLocked() { return false; }
  function lockCard() {}
  function autoOn() { return false; }
  function send() { var i = document.getElementById('whai-in'), t = i.value.trim(); if (ATT.length) { i.value = ''; grow(); attSend(t); return; } if (!t) return; i.value = ''; grow(); ask({ text: t }, t); }
  var ATT = [];
  function attAdd(files) {
    var max = (window.AuraPages && AuraPages.MAX) || 10;
    files.forEach(function (f) { if (ATT.length < max) ATT.push(f); });
    attPaint(); var t = inp(); if (t) t.focus();
  }
  function attPaint() {
    var a = document.getElementById('whai-att');
    if (!a) { a = el('div', { id: 'whai-att' }); var ft = document.getElementById('whai-ft'); ft.insertBefore(a, ft.querySelector('.r1')); }
    a.classList.toggle('on', ATT.length > 0);
    a.innerHTML = ATT.map(function (f, i) { var isImg = /^image\//.test(f.type); return '<div class="th">' + (isImg ? '<img alt="" src="' + URL.createObjectURL(f) + '">' : 'PDF') + '<button type="button" data-i="' + i + '" aria-label="সরান">✕</button></div>'; }).join('')
      + (ATT.length ? '<div class="tip">লিখুন কী করবেন, যেমন "স্টকে তোলো" / "অর্ডারের বিল বানাও" / "টাকা জমা", তারপর ↑ চাপুন।</div>' : '');
    [].forEach.call(a.querySelectorAll('.th button'), function (b) { b.onclick = function () { ATT.splice(+b.getAttribute('data-i'), 1); attPaint(); }; });
  }
  function listTools(box, title, items) {
    if (!items || items.length < 3) return;
    var lx = el('div', { class: 'lx' }, '<button type="button" data-k="p">🖨 প্রিন্ট / PDF</button><button type="button" data-k="c">⬇ Excel (CSV)</button>');
    lx.querySelector('[data-k="p"]').onclick = function () {
      var w = window.open('', '_blank'); if (!w) return;
      w.document.write('<!doctype html><meta charset="utf-8"><title>' + esc(title) + '</title><style>body{font:14px system-ui,sans-serif;margin:24px}h3{margin:0 0 12px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 8px;text-align:left}</style><h3>' + esc(title) + '</h3><table><tr><th>#</th><th>নাম</th><th>বিবরণ</th></tr>'
        + items.map(function (x, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(x.name) + '</td><td>' + esc(x.detail) + '</td></tr>'; }).join('') + '</table>');
      w.document.close(); setTimeout(function () { w.print(); }, 300);
    };
    lx.querySelector('[data-k="c"]').onclick = function () {
      var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
      var csv = '\ufeff' + [q('#'), q('নাম'), q('বিবরণ')].join(',') + '\n' + items.map(function (x, i) { return [i + 1, q(x.name), q(x.detail)].join(','); }).join('\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'aurascale-list.csv'; document.body.appendChild(a); a.click(); a.remove();
    };
    box.appendChild(lx);
  }
  /* ---------- suggestions while typing in the chat box: "if" → Iftikar Ahmed · 9123308625, "amo" → Amoxicillin …
     A customer or medicine picked here opens / fills the typed bill card (dose, days, before/after, discount, refill as buttons). */
  var SRC = window.SpeechRecognition || window.webkitSpeechRecognition;
  var V = null;
  function inp() { return document.getElementById('whai-in'); }
  /* the box grows to 4 lines; after that the oldest words scroll up and the newest stay in sight */
  function grow() { var t = inp(); if (!t) return; t.style.height = '52px'; t.style.height = Math.min(180, Math.max(52, t.scrollHeight + 2)) + 'px'; t.scrollTop = t.scrollHeight; }
  function fmt(ms) { var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  async function startRec() {
    if (V || S.busy) return;
    if (voiceLocked()) { lockCard(); return; }
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { add('<div class="a er">মাইক্রোফোন চালু করা গেল না। ব্রাউজারে মাইকের অনুমতি দিন।</div>'); return; }
    V = { stream: stream, chunks: [], levels: [], finalTxt: '', paused: false, t0: Date.now(), acc: 0, live: !!SRC };
    document.getElementById('whai-ft').classList.add('voice'); inp().value = ''; inp().placeholder = 'বলুন… কথাগুলো এখানে উঠবে';
    try {
      var type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].filter(function (t) { return window.MediaRecorder && MediaRecorder.isTypeSupported(t); })[0] || '';
      V.rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      V.rec.ondataavailable = function (e) { if (e.data.size) V && V.chunks.push(e.data); };
      V.rec.start(250);
    } catch (e) {}
    try {
      var ac = new (window.AudioContext || window.webkitAudioContext)(), src = ac.createMediaStreamSource(stream), an = ac.createAnalyser();
      an.fftSize = 512; src.connect(an); V.ac = ac; V.an = an; V.buf = new Uint8Array(an.fftSize); draw();
    } catch (e) {}
    if (SRC) srStart();
    V.tick = setInterval(function () {
      if (!V) return; var ms = V.acc + (V.paused ? 0 : Date.now() - V.t0);
      document.getElementById('whai-tm').textContent = fmt(ms);
      if (ms >= 30000) voiceEnd(true);
    }, 250);
  }
  function srStart() {
    try {
      var r = new SRC(); r.lang = 'bn-IN'; r.continuous = true; r.interimResults = true;
      r.onresult = function (e) {
        if (!V) return; var interim = '';
        for (var i = e.resultIndex; i < e.results.length; i++) { var t = e.results[i][0].transcript; if (e.results[i].isFinal) V.finalTxt += (V.finalTxt ? ' ' : '') + t.trim(); else interim += t; }
        inp().value = V.lastLive = (V.finalTxt + (interim ? ' ' + interim : '')).trim(); grow();
      };
      r.onerror = function (e) { if (V && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) V.live = false; };
      r.onend = function () { if (V && !V.paused && V.live && V.sr === r) { try { r.start(); } catch (x) {} } };
      V.sr = r; r.start();
    } catch (e) { if (V) V.live = false; }
  }
  function draw() {
    if (!V || !V.an) return;
    var c = document.getElementById('whai-wave'); if (!c) return; var g = c.getContext('2d');
    if (!V.paused) {
      V.an.getByteTimeDomainData(V.buf); var peak = 0;
      for (var i = 0; i < V.buf.length; i++) { var d = Math.abs(V.buf[i] - 128); if (d > peak) peak = d; }
      V.frame = (V.frame || 0) + 1; if (V.frame % 3 === 0) { V.levels.push(Math.min(1, peak / 60)); if (V.levels.length > 80) V.levels.shift(); }
    }
    g.clearRect(0, 0, c.width, c.height); g.fillStyle = V.paused ? '#9aa5b1' : '#1f2933';
    var n = V.levels.length, bw = 3, gap = 2, x0 = c.width - n * (bw + gap);
    for (var k = 0; k < n; k++) { var h = Math.max(4, V.levels[k] * (c.height - 8)); g.fillRect(x0 + k * (bw + gap), (c.height - h) / 2, bw, h); }
    V.raf = requestAnimationFrame(draw);
  }
  function voicePause() {
    if (!V) return; var b = document.getElementById('whai-vp');
    if (!V.paused) {
      V.paused = true; V.acc += Date.now() - V.t0; try { V.rec && V.rec.state === 'recording' && V.rec.pause(); } catch (e) {} try { V.sr && V.sr.stop(); } catch (e) {}
      b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg>'; b.title = 'আবার বলুন';
    } else {
      V.paused = false; V.t0 = Date.now(); try { V.rec && V.rec.state === 'paused' && V.rec.resume(); } catch (e) {} if (V.live) srStart();
      b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'; b.title = 'থামান';
    }
  }
  function voiceEnd(send) {
    if (!V) return; var v = V; V = null;
    clearInterval(v.tick); cancelAnimationFrame(v.raf);
    try { v.sr && (v.sr.onend = null, v.sr.stop()); } catch (e) {}
    try { v.ac && v.ac.close(); } catch (e) {}
    var ms = v.acc + (v.paused ? 0 : Date.now() - v.t0);
    document.getElementById('whai-ft').classList.remove('voice'); inp().placeholder = 'যেমন: কার কাছে কত টাকা বাকি?';
    var b = document.getElementById('whai-vp'); b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
    var finish = function () {
      v.stream.getTracks().forEach(function (t) { t.stop(); });
      if (!send) { inp().value = ''; grow(); return; }
      var t = inp().value.trim(), live = String(v.lastLive || '').trim();
      inp().value = ''; grow();
      /* the shop corrected the words by hand: send exactly that */
      if (t && t !== live) { ask({ text: t, voice_text: true }, '🎤 ' + t); return; }
      /* otherwise Sarvam hears the recording (with the shop's medicine names), the live words are only a back-up */
      if (ms >= 700 && v.chunks.length && ms <= 30000) {
        var blob0 = new Blob(v.chunks, { type: (v.rec && v.rec.mimeType) || 'audio/webm' }), fr0 = new FileReader();
        fr0.onload = function () { ask({ audio_base64: String(fr0.result), mime: blob0.type, duration_ms: ms, hint_text: t }, null); }; fr0.readAsDataURL(blob0); return;
      }
      if (t) { ask({ text: t, voice_text: true }, '🎤 ' + t); return; }
      if (ms < 700 || !v.chunks.length) { add('<div class="a er">কিছু শোনা যায়নি। আবার 🎤 চেপে বলুন।</div>'); return; }
      var blob = new Blob(v.chunks, { type: (v.rec && v.rec.mimeType) || 'audio/webm' });
      var fr = new FileReader(); fr.onload = function () { ask({ audio_base64: String(fr.result), mime: blob.type, duration_ms: Math.min(ms, 30000) }, null); }; fr.readAsDataURL(blob);
    };
    if (v.rec && v.rec.state !== 'inactive') { v.rec.onstop = finish; try { v.rec.stop(); } catch (e) { finish(); } } else finish();
  }
  function stopRec() { voiceEnd(true); }
  function lockPage() { var on = !!(document.getElementById('whai') || {}).classList && document.getElementById('whai').classList.contains('on'); document.body.classList.toggle('whai-lock', on && innerWidth < 900); }
  setTimeout(function () { var pp = document.getElementById('whai'); if (pp && window.MutationObserver) new MutationObserver(lockPage).observe(pp, { attributes: true, attributeFilter: ['class'] }); }, 0);
  function confirmCard(box, title, bodyHtml, yesText, onYes, noAuto) {
    var card = el('div', { class: 'card' }, '<h4>' + title + '</h4>' + bodyHtml), row = el('div', { class: 'row' });
    var y = el('button', { type: 'button' }, yesText), n = el('button', { type: 'button', class: 'no' }, 'বাতিল');
    n.onclick = function () { card.innerHTML = '<div class="tiny">বাতিল করা হয়েছে।</div>'; };
    y.onclick = async function () { y.disabled = n.disabled = true; y.textContent = 'হচ্ছে…'; try { var msg = await onYes(); card.innerHTML = '<h4>' + title + '</h4><div class="ok">' + msg + '</div>'; } catch (e) { y.disabled = n.disabled = false; y.textContent = yesText; card.insertAdjacentHTML('beforeend', '<div class="er">' + esc(e && e.message || e) + '</div>'); } bd().scrollTop = 1e9; };
    row.appendChild(y); row.appendChild(n); card.appendChild(row); box.appendChild(card); bd().scrollTop = 1e9;
    if (autoOn() && !noAuto) { card.insertAdjacentHTML('beforeend', '<div class="tiny">⚡ সরাসরি মোড চালু, নিজে থেকে হচ্ছে…</div>'); setTimeout(function () { y.click(); }, 300); }
    return card;
  }
  /* ======================= wholesale: helpers on the page's own data ======================= */
  function has(f) { return typeof window[f] === 'function'; }
  function G(n) { return window[n]; }
  function money(n) { return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
  function money2(n) { return '₹' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN'); }
  function tdy() { return new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); }
  function addD(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function bnD(iso) { try { return new Date(iso + 'T00:00:00Z').toLocaleDateString('bn-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' }); } catch (e) { return iso; } }
  function dto(iso) { return iso ? iso.split('-').reverse().join('/') : ''; }
  function istFrom(iso) { return new Date(Date.parse(iso + 'T00:00:00+05:30')).toISOString(); }
  function nkey(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9ঀ-৿ ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function mobile(p) { return has('dMobile') ? dMobile(p) : String(p || '').replace(/\D/g, '').slice(-10); }
  /* the window a question asks about; exact dates win over a named period. f / t are ISO days (inclusive), null = all time */
  function rangeOf(p, dflt) {
    var t0 = tdy();
    if (p.date_from) { var f = p.date_from, t = p.date_to || f; return { f: f, t: t, label: f === t ? bnD(f) : bnD(f) + ' – ' + bnD(t) }; }
    var k = p.period || dflt;
    if (k === 'all') return { f: null, t: null, label: 'শুরু থেকে আজ পর্যন্ত' };
    var mStart = t0.slice(0, 8) + '01', lmEnd = addD(mStart, -1), lmStart = lmEnd.slice(0, 8) + '01';
    var R = { today: [t0, t0, 'আজ'], yesterday: [addD(t0, -1), addD(t0, -1), 'গতকাল'], last_7_days: [addD(t0, -6), t0, 'গত ৭ দিনে'], this_month: [mStart, t0, 'এই মাসে'], last_month: [lmStart, lmEnd, 'গত মাসে'] };
    var r = R[k] || R[dflt] || R.today; return { f: r[0], t: r[1], label: r[2] };
  }
  async function allRows(q) {   /* pages of 1000 */
    var out = [];
    for (var i = 0; i < 20; i++) { var r = await q(i * 1000, i * 1000 + 999); if (r.error) throw new Error(r.error.message); out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) break; }
    return out;
  }
  async function ensureItems() { if (!(G('ITEMS') || []).length && has('loadItems')) await loadItems(); return G('ITEMS') || []; }
  async function ensureParties() { if (!(G('PARTIES') || []).length && has('loadParties')) await loadParties(); return G('PARTIES') || []; }
  async function balances() { if (has('loadBalances')) { var r = await loadBalances(); if (Array.isArray(r)) return r; } return Object.keys(G('BAL') || {}).map(function (k) { return G('BAL')[k]; }); }
  function isCust(p) { return p.party_type === 'customer' || p.party_type === 'both'; }
  function isSup(p) { return p.party_type === 'supplier' || p.party_type === 'both'; }
  function score(q, name) { return has('mScore') ? mScore(q, name) : (nkey(name).indexOf(nkey(q)) >= 0 ? 0.9 : 0); }
  /* best matches of a said name in a list; sure = one clear winner */
  function best(q, list, nameOf, n) {
    if (!q) return { sure: null, top: [] };
    var c = has('mBest') ? mBest(q, list, nameOf, n || 6) : list.map(function (x) { return { x: x, s: score(q, nameOf(x)) }; }).filter(function (c) { return c.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, n || 6);
    var exact = list.filter(function (x) { return nkey(nameOf(x)) === nkey(q); });
    if (exact.length === 1) return { sure: exact[0], top: c };
    var sure = c.length && c[0].s >= 0.55 && (!c[1] || c[0].s - c[1].s >= 0.08) ? c[0].x : null;
    return { sure: sure, top: c.filter(function (x) { return x.s >= 0.35; }) };
  }
  async function partyPick(p, box, kind, go) {
    var L = (await ensureParties()).filter(function (x) { return x.is_active !== false && (!kind || (kind === 'customer' ? isCust(x) : isSup(x))); });
    if (!p.party) { box.innerHTML = '<div class="a">কোন পার্টি? নামটা বলুন বা লিখুন।</div>'; return; }
    var m = best(p.party, L, function (x) { return x.name; }, 6);
    if (m.sure) return go(m.sure);
    if (!m.top.length) {
      box.innerHTML = '<div class="a">"' + esc(p.party) + '" নামে কোনো ' + (kind === 'supplier' ? 'সাপ্লায়ার' : kind === 'customer' ? 'কাস্টমার' : 'পার্টি') + ' পাওয়া গেল না।</div>';
      if (kind !== 'supplier' || true) { var nb = el('div', { class: 'row' }); var b = el('button', { type: 'button' }, '➕ নতুন পার্টি: ' + esc(p.party)); b.onclick = function () { ACT.new_party({ party: p.party, party_type: kind || 'customer' }, box); }; nb.appendChild(b); box.appendChild(nb); }
      return;
    }
    box.innerHTML = '<div class="a">কোন পার্টি? চাপুন:</div>';
    var row = el('div', { class: 'row' });
    m.top.slice(0, 6).forEach(function (c) { var b = el('button', { type: 'button', class: 'no' }, esc(c.x.name) + (c.x.phone ? ' · ' + esc(String(c.x.phone).slice(-4)) : '')); b.onclick = function () { row.remove(); go(c.x); }; row.appendChild(b); });
    box.appendChild(row);
  }
  function balTxt(b) { if (!b) return 'কোনো বাকি নেই'; var v = Number(b.balance); return v > 0 ? 'পাওনা ' + money(v) + (Number(b.overdue) > 0 ? ' (মেয়াদ পেরোনো ' + money(b.overdue) + ')' : '') : v < 0 ? 'আপনি দেবেন ' + money(-v) : 'কোনো বাকি নেই'; }
  function itemsShow(list) { return '<div style="margin-top:6px">' + list.map(function (x) { return '<div class="it"><span>' + esc(x.name) + '</span><span>' + esc(x.detail) + '</span></div>'; }).join('') + '</div>'; }
  function answer(box, text, items, title) {
    box.innerHTML = '<div class="a">' + esc(text) + (items && items.length ? itemsShow(items) : '') + '</div>';
    listTools(box, title || text, items);
    histAdd('a', text + (items && items.length ? ' ' + items.slice(0, 8).map(function (x) { return x.name + ': ' + x.detail; }).join('; ') : ''));
  }
  function closePanel() { S.open = false; var pp = document.getElementById('whai'); if (pp) pp.classList.remove('on'); lockPage(); }
  function stockTxt(it, q) { return (q == null ? it.stock : q) + ' ' + (it.unit || ''); }
  async function claim(kind, key) {
    try { var r = await _supa.functions.invoke('wh-assistant', { body: { clinic_id: _clinicId, action: 'claim', kind: kind, key: key } }); var d = r.data; if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = null; } } return !!(d && d.ok); } catch (e) { return false; }
  }
  function hkey(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length; }

  /* ======================= questions: answered here from the business's own data ======================= */
  var Q = {
    out_of_stock: async function (p, box) {
      var L = (await ensureItems()).filter(function (it) { return it.is_active && it.stock <= 0 && (it.batches || []).length; });
      answer(box, L.length + 'টা প্রোডাক্টের স্টক শেষ।' + (L.length ? ' অর্ডার বানাতে বলুন "কম স্টকের অর্ডার বানাও"।' : ''), L.slice(0, 300).map(function (it) { return { name: it.name, detail: it.expiredQty > 0 ? 'শুধু মেয়াদ পেরোনো ' + it.expiredQty + ' ' + it.unit : 'স্টক শেষ' }; }), 'স্টক শেষ');
    },
    low_stock: async function (p, box) {
      var L = (await ensureItems()).filter(function (it) { return it.is_active && it.stock <= it.lowAt && (it.stock > 0 || (it.batches || []).length); }).sort(function (a, b) { return a.stock - b.stock; });
      answer(box, L.length + 'টা প্রোডাক্ট কম বা শেষ।', L.slice(0, 300).map(function (it) { return { name: it.name, detail: stockTxt(it) + ' · সীমা ' + it.lowAt }; }), 'কম স্টক');
    },
    expiring: async function (p, box, expired) {
      var days = Math.min(365, p.days || 90), until = addD(tdy(), days), out = [];
      (await ensureItems()).forEach(function (it) { (it.batches || []).forEach(function (b) { if (Number(b.qty) > 0 && b.expiry && (expired ? b.expiry < tdy() : b.expiry >= tdy() && b.expiry <= until)) out.push({ it: it, b: b }); }); });
      out.sort(function (a, b) { return a.b.expiry < b.b.expiry ? -1 : 1; });
      var val = out.reduce(function (s, x) { return s + Number(x.b.qty) * Number(x.b.purchase_rate || 0); }, 0);
      answer(box, expired ? out.length + 'টা ব্যাচের মেয়াদ শেষ (কেনা দামে ' + money(val) + ')। এগুলো বিক্রি হয় না; কোম্পানিকে ফেরত (Purchase → Return) দিন।' : 'আগামী ' + days + ' দিনে ' + out.length + 'টা ব্যাচের মেয়াদ শেষ হবে (কেনা দামে ' + money(val) + ')।',
        out.slice(0, 300).map(function (x) { return { name: x.it.name, detail: 'ব্যাচ ' + (x.b.batch_no || '') + ' · ' + x.b.expiry.slice(0, 7) + ' · ' + x.b.qty + ' ' + x.it.unit }; }), expired ? 'মেয়াদ শেষ' : 'মেয়াদ শেষ হবে');
    },
    expired: function (p, box) { return Q.expiring(p, box, true); },
    item_stock: async function (p, box) {
      var L = (await ensureItems()).filter(function (it) { return it.is_active; }), m = best(p.item, L, function (x) { return x.name; }, 6);
      var hits = m.sure ? [m.sure] : m.top.slice(0, 5).map(function (c) { return c.x; });
      if (!hits.length) { answer(box, '"' + (p.item || '') + '" নামে কোনো প্রোডাক্ট পাওয়া গেল না।'); return; }
      answer(box, 'স্টকে যা আছে:', hits.map(function (it) { var b = (it.sellable || [])[0]; return { name: it.name + (it.pack ? ' (' + it.pack + ')' : ''), detail: stockTxt(it) + (b ? ' · MRP ' + money2(b.mrp) + (b.ptr ? ' · PTR ' + money2(b.ptr) : '') + (it.nearestExp ? ' · মেয়াদ ' + String(it.nearestExp).slice(0, 7) : '') : '') }; }));
    },
    sales: async function (p, box) {
      var rg = rangeOf(p, 'today'), party = null;
      if (p.party) { var L = (await ensureParties()).filter(isCust), m = best(p.party, L, function (x) { return x.name; }); party = m.sure || (m.top[0] && m.top[0].x) || null; if (!party) { answer(box, '"' + p.party + '" নামে কাস্টমার পাওয়া গেল না।'); return; } }
      var rows = await allRows(function (a, b) { var q = _supa.from('wh_sales').select('id,total,taxable,cost_total,customer_id,inv_date').eq('clinic_id', _clinicId).eq('status', 'posted'); if (rg.f) q = q.gte('inv_date', rg.f).lte('inv_date', rg.t); if (party) q = q.eq('customer_id', party.id); return q.order('id').range(a, b); });
      var sum = rows.reduce(function (s, r) { return s + Number(r.total || 0); }, 0), tx = rows.reduce(function (s, r) { return s + Number(r.taxable || 0); }, 0), cost = rows.reduce(function (s, r) { return s + Number(r.cost_total || 0); }, 0);
      answer(box, rg.label + (party ? ' ' + party.name + '-কে' : '') + ' বিক্রি ' + money(sum) + ', মোট ' + rows.length + 'টা ইনভয়েস।' + (G('CAN') && CAN.owner && rows.length ? ' লাভ (GST বাদে) প্রায় ' + money(tx - cost) + '।' : ''));
    },
    purchases: async function (p, box) {
      var rg = rangeOf(p, 'this_month'), party = null;
      if (p.party) { var L = (await ensureParties()).filter(isSup), m = best(p.party, L, function (x) { return x.name; }); party = m.sure || (m.top[0] && m.top[0].x) || null; }
      var rows = await allRows(function (a, b) { var q = _supa.from('wh_purchases').select('id,total,supplier_id,bill_date').eq('clinic_id', _clinicId).eq('status', 'posted'); if (rg.f) q = q.gte('bill_date', rg.f).lte('bill_date', rg.t); if (party) q = q.eq('supplier_id', party.id); return q.order('id').range(a, b); });
      answer(box, rg.label + (party ? ' ' + party.name + ' থেকে' : '') + ' কেনা ' + money(rows.reduce(function (s, r) { return s + Number(r.total || 0); }, 0)) + ', ' + rows.length + 'টা বিল।');
    },
    invoices: async function (p, box) {
      var rg = rangeOf(p, 'today'), party = null;
      if (p.party) { var L = (await ensureParties()).filter(isCust), m = best(p.party, L, function (x) { return x.name; }); party = m.sure || (m.top[0] && m.top[0].x) || null; }
      var q = _supa.from('wh_sales').select('id,inv_no,inv_date,total,pay_mode,buyer,customer_id,status').eq('clinic_id', _clinicId).eq('status', 'posted');
      if (rg.f) q = q.gte('inv_date', rg.f).lte('inv_date', rg.t); if (party) q = q.eq('customer_id', party.id);
      var r = await q.order('inv_date', { ascending: false }).limit(300); if (r.error) throw new Error(r.error.message);
      var L = r.data || [];
      answer(box, rg.label + (party ? ' · ' + party.name : '') + ': ' + L.length + 'টা ইনভয়েস, মোট ' + money(L.reduce(function (s, x) { return s + Number(x.total || 0); }, 0)) + '।',
        L.map(function (s) { return { name: s.inv_no + ' · ' + ((s.buyer && s.buyer.name) || ((G('PARTYMAP') || {})[s.customer_id] || {}).name || ''), detail: dto(s.inv_date) + ' · ' + money(s.total) + ' · ' + ({ credit: 'ধারে', cash: 'নগদ', upi: 'UPI', bank: 'ব্যাংক', cheque: 'চেক' }[s.pay_mode] || s.pay_mode || '') }; }), 'ইনভয়েস');
    },
    dues: async function (p, box) {
      var B = await balances();
      if (p.party) {
        var L = (await ensureParties()), m = best(p.party, L, function (x) { return x.name; });
        var hit = m.sure || (m.top[0] && m.top[0].x); if (!hit) { answer(box, '"' + p.party + '" নামে কোনো পার্টি পাওয়া গেল না।'); return; }
        var b = (G('BAL') || {})[hit.id];
        answer(box, hit.name + ': ' + balTxt(b) + (b && b.oldest_unpaid ? ' · সবচেয়ে পুরনো বাকি ' + dto(b.oldest_unpaid) + ' থেকে' : '') + '।');
        if (b && Number(b.balance) > 0 && hit.phone) { var row = el('div', { class: 'row' }), bt = el('button', { type: 'button' }, '📲 ' + esc(hit.name) + '-কে রিমাইন্ডার'); bt.onclick = function () { has('remind') && remind(hit.id); }; row.appendChild(bt); var bl = el('button', { type: 'button', class: 'no' }, '📄 খতিয়ান'); bl.onclick = function () { ACT.ledger({ party: hit.name }, box); }; row.appendChild(bl); box.appendChild(row); }
        return;
      }
      var inn = B.filter(function (x) { return Number(x.balance) > 0 && (p.status !== 'overdue' || Number(x.overdue) > 0); }).sort(function (a, b) { return b.overdue - a.overdue || b.balance - a.balance; });
      var tot = inn.reduce(function (s, x) { return s + Number(x.balance); }, 0), od = inn.reduce(function (s, x) { return s + Number(x.overdue || 0); }, 0);
      answer(box, (p.status === 'overdue' ? 'মেয়াদ পেরোনো বাকি: ' : 'মোট পাওনা: ') + inn.length + ' জন পার্টির কাছে ' + money(tot) + (od > 0 ? ' · মেয়াদ পেরিয়েছে ' + money(od) : '') + '।',
        inn.map(function (x) { return { name: x.name + (x.phone ? ' · ' + mobile(x.phone) : ''), detail: money(x.balance) + (Number(x.overdue) > 0 ? ' · মেয়াদ পেরোনো ' + money(x.overdue) : '') + (x.oldest_unpaid ? ' · ' + dto(x.oldest_unpaid) + ' থেকে' : '') }; }), 'পাওনা');
      if (inn.some(function (x) { return x.phone; })) { var r2 = el('div', { class: 'row' }), b2 = el('button', { type: 'button' }, '📲 এদের রিমাইন্ডার পাঠাও'); b2.onclick = function () { r2.remove(); ACT.remind({ all: true, status: p.status }, box); }; r2.appendChild(b2); box.appendChild(r2); }
    },
    payables: async function (p, box) {
      var B = await balances(), L = B.filter(function (x) { return Number(x.balance) < 0; }).sort(function (a, b) { return a.balance - b.balance; });
      answer(box, 'সাপ্লায়ারদের দিতে হবে মোট ' + money(L.reduce(function (s, x) { return s - Number(x.balance); }, 0)) + ' (' + L.length + ' জন)।', L.map(function (x) { return { name: x.name, detail: money(-x.balance) }; }), 'দেনা');
    },
    collections: async function (p, box) {
      var rg = rangeOf(p, 'today');
      var rows = await allRows(function (a, b) { var q = _supa.from('wh_payments').select('party_id,amount,mode,direction,status,pay_date').eq('clinic_id', _clinicId).eq('status', 'posted').eq('direction', 'in'); if (rg.f) q = q.gte('pay_date', rg.f).lte('pay_date', rg.t); return q.order('id').range(a, b); });
      var by = {}; rows.forEach(function (r) { by[r.mode] = (by[r.mode] || 0) + Number(r.amount); });
      var PM = G('PARTYMAP') || {}, per = {}; rows.forEach(function (r) { per[r.party_id] = (per[r.party_id] || 0) + Number(r.amount); });
      answer(box, rg.label + ' আদায় ' + money(rows.reduce(function (s, r) { return s + Number(r.amount); }, 0)) + ' (' + rows.length + 'টা) · ' + Object.keys(by).map(function (k) { return ({ cash: 'নগদ', upi: 'UPI', bank: 'ব্যাংক', cheque: 'চেক' }[k] || k) + ' ' + money(by[k]); }).join(' · '),
        Object.keys(per).sort(function (a, b) { return per[b] - per[a]; }).map(function (k) { return { name: (PM[k] || {}).name || '?', detail: money(per[k]) }; }), 'আদায়');
    },
    top_items: async function (p, box) {
      var rg = rangeOf(p, 'this_month'), lim = p.limit || 20;
      var S2 = await allRows(function (a, b) { var q = _supa.from('wh_sales').select('id').eq('clinic_id', _clinicId).eq('status', 'posted'); if (rg.f) q = q.gte('inv_date', rg.f).lte('inv_date', rg.t); return q.order('id').range(a, b); });
      var ids = S2.map(function (x) { return x.id; }), agg = {};
      for (var i = 0; i < ids.length; i += 150) { var r = await _supa.from('wh_sale_items').select('item_id,name,qty,free,rate,disc').in('sale_id', ids.slice(i, i + 150)); (r.data || []).forEach(function (l) { var k = l.item_id || l.name, a = agg[k] || (agg[k] = { n: l.name || ((G('ITEMMAP') || {})[l.item_id] || {}).name || '?', q: 0, v: 0 }); a.q += Number(l.qty) + Number(l.free || 0); a.v += Number(l.qty) * Number(l.rate) * (1 - Number(l.disc || 0) / 100); }); }
      var L = Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return b.v - a.v; });
      answer(box, rg.label + ' সবচেয়ে বেশি বিক্রি (' + Math.min(lim, L.length) + 'টা):', L.slice(0, lim).map(function (a) { return { name: a.n, detail: a.q + ' · ' + money(a.v) + ' (GST বাদে)' }; }), 'বেশি বিক্রি');
    },
    top_customers: async function (p, box) {
      var rg = rangeOf(p, 'this_month'), lim = p.limit || 20; await ensureParties();
      var rows = await allRows(function (a, b) { var q = _supa.from('wh_sales').select('customer_id,total,buyer').eq('clinic_id', _clinicId).eq('status', 'posted'); if (rg.f) q = q.gte('inv_date', rg.f).lte('inv_date', rg.t); return q.order('id').range(a, b); });
      var agg = {}; rows.forEach(function (r) { var k = r.customer_id || 'x', a = agg[k] || (agg[k] = { n: ((G('PARTYMAP') || {})[k] || {}).name || (r.buyer && r.buyer.name) || '?', v: 0, c: 0 }); a.v += Number(r.total); a.c++; });
      var L = Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return b.v - a.v; });
      answer(box, rg.label + ' বড় কাস্টমার:', L.slice(0, lim).map(function (a) { return { name: a.n, detail: money(a.v) + ' · ' + a.c + 'টা ইনভয়েস' }; }), 'বড় কাস্টমার');
    },
    stock_value: async function (p, box) {
      var cost = 0, mrp = 0, n = 0; (await ensureItems()).forEach(function (it) { (it.batches || []).forEach(function (b) { if (Number(b.qty) > 0 && !b.expired) { cost += Number(b.qty) * Number(b.purchase_rate || 0); mrp += Number(b.qty) * Number(b.mrp || 0); n++; } }); });
      answer(box, 'স্টকের দাম: কেনা দামে ' + money(cost) + ' · MRP-তে ' + money(mrp) + ' (' + n + 'টা ব্যাচ, মেয়াদ পেরোনো বাদে)।');
    },
    parties: async function (p, box) {
      var B = G('BAL') || {}, L = (await ensureParties()).filter(function (x) { return x.is_active !== false && (!p.party_type || (p.party_type === 'customer' ? isCust(x) : isSup(x))); });
      answer(box, (p.party_type === 'supplier' ? 'সাপ্লায়ার' : p.party_type === 'customer' ? 'কাস্টমার' : 'পার্টি') + ': মোট ' + L.length + ' জন।', L.map(function (x) { return { name: x.name, detail: [x.phone ? mobile(x.phone) : '', x.gstin || '', B[x.id] ? balTxt(B[x.id]) : ''].filter(Boolean).join(' · ') }; }), 'পার্টি');
    },
    party_info: async function (p, box) {
      await balances();
      partyPick(p, box, null, function (x) {
        var b = (G('BAL') || {})[x.id];
        answer(box, x.name + ' (' + ({ customer: 'কাস্টমার', supplier: 'সাপ্লায়ার', both: 'দুটোই' }[x.party_type] || '') + ')', [
          { name: 'মোবাইল', detail: x.phone || '—' }, { name: 'GSTIN', detail: x.gstin || 'নেই' }, { name: 'ড্রাগ লাইসেন্স', detail: x.drug_license_no || '—' },
          { name: 'ঠিকানা', detail: x.address || '—' }, { name: 'বাকি', detail: balTxt(b) }, { name: 'ক্রেডিট লিমিট', detail: x.credit_limit ? money(x.credit_limit) : '—' }].filter(function (r) { return r.detail; }));
      });
    },
    orders_inbox: async function (p, box) {
      var r = await _supa.rpc('aura_orders_inbox', { p_to: _clinicId });
      if (r.error) { answer(box, 'দোকানের অর্ডার পড়া গেল না।'); return; }
      var open = (r.data || []).filter(function (o) { return o.status === 'sent' || o.status === 'seen'; });
      window.INBOX = r.data || [];
      box.innerHTML = '<div class="a">' + (open.length ? open.length + 'টা অর্ডার এসেছে, বিল হয়নি:' : 'নতুন কোনো অর্ডার নেই।') + '</div>';
      open.forEach(function (o) {
        var c = el('div', { class: 'card' }, '<h4>' + esc(o.from_name) + (o.status === 'sent' ? ' · নতুন' : '') + '</h4><div class="tiny">' + esc(o.order_no || '') + ' · ' + new Date(o.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + ' · ' + o.lines.length + 'টা ওষুধ</div><div style="margin-top:4px">' + o.lines.slice(0, 8).map(function (l) { return esc(l.name) + ' ×' + Number(l.qty); }).join(', ') + (o.lines.length > 8 ? '…' : '') + '</div>');
        var row = el('div', { class: 'row' }), b = el('button', { type: 'button' }, '🧾 এই অর্ডারের বিল বানাও'); b.onclick = function () { inboxOpen(o.id); }; row.appendChild(b); c.appendChild(row); box.appendChild(c);
      });
      histAdd('a', open.length + ' orders from shops: ' + open.map(function (o) { return o.from_name; }).join(', '));
    },
    stock_added: async function (p, box) {
      var rg = rangeOf(p, 'today');
      var q = _supa.from('wh_purchases').select('id,supplier_name,bill_no,created_at').eq('clinic_id', _clinicId).eq('status', 'posted');
      if (rg.f) q = q.gte('created_at', istFrom(rg.f)).lt('created_at', istFrom(addD(rg.t, 1)));
      var r = await q.limit(1000); if (r.error) throw new Error(r.error.message);
      var P = r.data || [], ids = P.map(function (x) { return x.id; }), agg = {};
      for (var i = 0; i < ids.length; i += 150) { var it = await _supa.from('wh_purchase_items').select('item_id,name,qty,free').in('purchase_id', ids.slice(i, i + 150)); (it.data || []).forEach(function (l) { var k = l.item_id || l.name, a = agg[k] || (agg[k] = { n: l.name || '?', q: 0 }); a.q += Number(l.qty) + Number(l.free || 0); }); }
      var L = Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return a.n.localeCompare(b.n); });
      answer(box, L.length ? rg.label + ': ' + P.length + 'টা বিলে ' + L.length + 'টা প্রোডাক্ট স্টকে এসেছে (' + P.map(function (x) { return x.supplier_name; }).filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ') + ')।' : rg.label + ': স্টকে কিছু আসেনি।', L.map(function (a) { return { name: a.n, detail: '+ ' + a.q }; }), 'স্টকে এসেছে');
    },
    staff_list: async function (p, box, att) {
      var sq = await _supa.from('hr_staff').select('*').eq('clinic_id', _clinicId).order('name');
      if (sq.error) { answer(box, 'স্টাফের তালিকা পড়া গেল না (এই লগইনে অনুমতি নেই, বা স্টাফ অংশ চালু নয়)।'); return; }
      var staff = (sq.data || []).filter(function (s) { return s.is_active !== false && s.removed !== true && s.status !== 'removed'; });
      if (!att) { answer(box, staff.length ? 'মোট ' + staff.length + ' জন স্টাফ:' : 'কোনো স্টাফ যোগ করা নেই।', staff.map(function (s) { return { name: s.name || '?', detail: [s.designation, s.phone].filter(Boolean).join(' · ') }; })); return; }
      var day = p.date_from || (p.period === 'yesterday' ? addD(tdy(), -1) : tdy());
      var aq = await _supa.from('hr_attendance').select('staff_id,status,late,in_at,out_at').eq('clinic_id', _clinicId).eq('day', day);
      var A = {}; (aq.data || []).forEach(function (a) { A[a.staff_id] = a; });
      var W = { present: 'উপস্থিত', absent: 'অনুপস্থিত', half: 'অর্ধেক দিন', leave: 'ছুটি', off: 'সাপ্তাহিক ছুটি' }, pc = 0, ac = 0, nc = 0;
      var tm = function (x) { return x ? new Date(Date.parse(x) + 5.5 * 3600e3).toISOString().slice(11, 16) : ''; };
      var items = staff.map(function (s) { var a = A[s.id], st = (a && a.status) || (a && a.in_at ? 'present' : ''); if (st === 'present' || st === 'half') pc++; else if (st) ac++; else nc++;
        return { name: s.name || '?', detail: st ? (W[st] || st) + (a.late ? ' · দেরি' : '') + (a.in_at ? ' · ' + tm(a.in_at) + (a.out_at ? '–' + tm(a.out_at) : '') : '') : 'হাজিরা নেই' }; });
      answer(box, bnD(day) + ': উপস্থিত ' + pc + ' জন, অনুপস্থিত/ছুটি ' + ac + ' জন, হাজিরা দেয়নি ' + nc + ' জন।', items, 'হাজিরা');
    },
    attendance: function (p, box) { return Q.staff_list(p, box, true); },
    notes_list: async function (p, box) {
      var n = await notes(); answer(box, n.length ? 'মোট ' + n.length + 'টা জিনিস মনে রাখা আছে:' : 'এখনও কিছু মনে রাখতে বলা হয়নি।', n.map(function (x) { return { name: x.note_key, detail: x.note_value }; }));
    },
    recall: async function (p, box) {
      var n = await notes(), q = nkey(p.note_key), hit = n.filter(function (x) { return nkey(x.note_key) === q; })[0] || (q ? n.filter(function (x) { var k = nkey(x.note_key); return k.indexOf(q) >= 0 || q.indexOf(k) >= 0; })[0] : null);
      if (!hit) { answer(box, '"' + (p.note_key || 'এটা') + '" আমাকে আগে বলা হয়নি। বলুন, যেমন: "মনে রাখো, ' + (p.note_key || 'GST নম্বর') + ' …"'); return; }
      answer(box, hit.note_key + ': ' + hit.note_value);
    },
    unknown: function (p, box) { answer(box, 'দুঃখিত, এটা বুঝতে পারিনি। স্টক, মেয়াদ, বিক্রি, পাওনা, আদায়, কোন দোকান অর্ডার দিল জিজ্ঞেস করুন; বা বলুন "রায় মেডিকেলকে Dolo 650 ১০ বক্স বিল করো", "কম স্টকের অর্ডার বানাও", "রায় মেডিকেল ৫০০০ টাকা দিল"। ওষুধ খাওয়ার পরামর্শ AI দেয় না।'); }
  };
  var NOTES = null;
  async function notes(force) {
    if (NOTES && !force) return NOTES;
    var r = await _supa.from('wh_ai_notes').select('note_key,note_value,updated_at').eq('clinic_id', _clinicId).order('updated_at', { ascending: false }).limit(200);
    NOTES = r.error ? [] : (r.data || []); return NOTES;
  }
  function inboxOpen(id) {
    if (!has('inboxUse')) return;
    closePanel(); if (has('dTab')) dTab('sell'); if (has('sellSeg')) sellSeg('new');
    setTimeout(function () { inboxUse(id); }, 150);
  }

  /* ======================= actions: preview first, act only after Yes ======================= */
  async function matchLines(items, box, done) {
    var L = (await ensureItems()).filter(function (it) { return it.is_active; }), out = [], ask = [];
    items.forEach(function (x, i) { var m = best(x.name, L, function (y) { return y.name; }, 5); if (m.sure) out[i] = { it: m.sure, x: x }; else ask.push({ i: i, x: x, top: m.top }); });
    if (!ask.length) return done(out.filter(Boolean));
    var left = ask.length;
    ask.forEach(function (a) {
      var c = el('div', { class: 'card' }, '<h4>"' + esc(a.x.name) + '" কোনটা?</h4>' + (a.top.length ? '' : '<div class="warn">এই নামে কোনো প্রোডাক্ট নেই। এটা বাদ দিয়ে বাকিগুলো হবে।</div>'));
      var row = el('div', { class: 'row' });
      a.top.slice(0, 5).forEach(function (t) { var b = el('button', { type: 'button', class: 'no' }, esc(t.x.name) + ' · ' + t.x.stock + ' ' + esc(t.x.unit || '')); b.onclick = function () { out[a.i] = { it: t.x, x: a.x }; c.innerHTML = '<div class="tiny">✓ ' + esc(t.x.name) + '</div>'; if (--left === 0) done(out.filter(Boolean)); }; row.appendChild(b); });
      var sk = el('button', { type: 'button', class: 'no' }, 'বাদ দাও'); sk.onclick = function () { c.innerHTML = '<div class="tiny">বাদ: ' + esc(a.x.name) + '</div>'; if (--left === 0) done(out.filter(Boolean)); }; row.appendChild(sk);
      c.appendChild(row); box.appendChild(c);
    });
  }
  function rateFor(it, x) { var LR = (G('LASTRATE') || {})[it.id]; if (x.rate) return Number(x.rate); if (LR) return Number(LR.rate); var b = (it.sellable || [])[0]; return b && has('sugRate') ? Number(sugRate(it, b).rate) || 0 : 0; }
  async function openSell(party) {
    closePanelSoft();
    if (has('dTab')) dTab('sell'); if (has('sellSeg')) sellSeg('new');
    if (has('custHistory')) await custHistory(party);
    if (has('ppPick')) ppPick('sell', party.id);
    /* picking the party starts the page's own history read (repeatOffer), which first clears the last rates; read again so they are there */
    if (has('custHistory')) await custHistory(party);
  }
  function closePanelSoft() { /* the panel stays open; the page underneath changes */ }
  function saveStep(box, party) {
    var T = has('sellCalc') ? sellCalc() : { total: 0, problems: [] }, lines = (G('SLINES') || []).filter(function (l) { return Number(l.qty) > 0; });
    var body = '<div>' + esc(party.name) + ' · ' + lines.length + 'টা লাইন · মোট <b>' + money(T.total) + '</b> (GST সহ)</div><div class="tiny">' + esc({ credit: 'ধারে', cash: 'নগদ', upi: 'UPI', bank: 'ব্যাংক', cheque: 'চেক' }[G('SPAY')] || '') + '</div>'
      + (T.problems && T.problems.length ? '<div class="warn">' + T.problems.map(esc).join('<br>') + '</div>' : '') + '<div class="tiny">ইনভয়েস সেভ হলে নিজে থেকেই PDF তৈরি হয়ে পার্টির WhatsApp-এ যাবে (নম্বর থাকলে)।</div>';
    confirmCard(box, '🧾 ইনভয়েস সেভ করব?', body, '✓ ইনভয়েস সেভ করো', async function () {
      if (!has('sellSave')) throw new Error('বিক্রির পাতা পাওয়া গেল না।');
      if (!(G('SLINES') || []).some(function (l) { return Number(l.qty) > 0; })) throw new Error('বিলে কোনো প্রোডাক্ট নেই (স্টক শেষ?)।');
      await sellSave();
      var err = ((document.getElementById('s-err') || {}).textContent || '').trim();
      if ((G('SLINES') || []).length || err) throw new Error(err || 'সেভ হয়নি, বিক্রির পাতায় দেখুন।');
      histAdd('a', 'invoice saved for ' + party.name + ' ' + money(T.total));
      setTimeout(closePanel, 900);
      return 'ইনভয়েস সেভ হয়েছে ✅ ' + esc(party.name) + ' · ' + money(T.total) + '। ইনভয়েস খোলা হচ্ছে, WhatsApp-এ যাওয়ার খবর সেখানে দেখাবে।';
    }, true);
  }
  var ACT = {
    sale: async function (p, box) {
      if (!G('CAN') || !CAN.sell) { box.innerHTML = '<div class="a er">এই লগইনে বিক্রি করার অনুমতি নেই।</div>'; return; }
      if (!p.party) {
        var cur = G('PICK') && PICK.sell && PICK.sell.party;
        if (cur) p.party = cur.name; else { box.innerHTML = '<div class="a">কোন দোকানকে বিল? নামসহ বলুন, যেমন "রায় মেডিকেলকে Dolo 650 ১০ বক্স"।</div>'; return; }
      }
      await balances();
      partyPick(p, box, 'customer', async function (party) {
        if (has('custHistory')) await custHistory(party);
        if (!p.items.length) {
          await openSell(party);
          box.innerHTML = '<div class="a ok">' + esc(party.name) + '-এর বিল খোলা হলো। এবার প্রোডাক্ট আর পরিমাণ বলুন।</div>'; return;
        }
        matchLines(p.items, box, function (L) {
          if (!L.length) { box.insertAdjacentHTML('beforeend', '<div class="a">কোনো প্রোডাক্ট মিলল না।</div>'); return; }
          var short = [], rows = L.map(function (r) {
            var q = Number(r.x.qty) || 0, f = Number(r.x.free) || 0, rt = rateFor(r.it, r.x);
            if (q + f > r.it.stock) short.push(r.it.name + ': স্টকে ' + stockTxt(r.it));
            return '<div class="it"><span>' + esc(r.it.name) + (r.it.pack ? ' <small>(' + esc(r.it.pack) + ')</small>' : '') + '</span><span>' + q + (f ? '+' + f : '') + ' ' + esc(r.it.unit || '') + ' × ' + (rt ? money2(rt) : 'রেট?') + (p.discount_pct ? ' −' + p.discount_pct + '%' : '') + '</span></div>';
          }).join('');
          var unitNote = L.some(function (r) { return r.x.unit && r.it.unit && r.x.unit !== r.it.unit && !(r.x.unit === 'strip' && /strip|tab/i.test(r.it.unit)); }) ? '<div class="warn">খেয়াল করুন: পরিমাণ প্রোডাক্টের নিজের একক (' + L.map(function (r) { return r.it.unit; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(', ') + ') ধরে বসবে।</div>' : '';
          var b = (G('BAL') || {})[party.id];
          var body = '<div><b>' + esc(party.name) + '</b> · ' + balTxt(b) + (party.credit_limit ? ' · লিমিট ' + money(party.credit_limit) : '') + '</div>' + rows + unitNote
            + (short.length ? '<div class="warn">স্টক কম: ' + short.map(esc).join(' · ') + ' (যতটা আছে ততটাই বসবে)</div>' : '')
            + '<div class="tiny">' + ({ credit: 'ধারে', cash: 'নগদ', upi: 'UPI', bank: 'ব্যাংক', cheque: 'চেক' }[p.pay_mode || 'credit']) + (p.amount ? ' · এখন দিচ্ছেন ' + money(p.amount) : '') + ' · রেট: আগের বিলের রেট, না থাকলে PTR / MRP থেকে</div>';
          confirmCard(box, '🧾 বিলে বসাব?', body, '✓ বিলে বসাও', async function () {
            await openSell(party);
            var notes2 = [];
            L.forEach(function (r) { var res = sellAddQty(r.it.id, Number(r.x.qty) || 0, Number(r.x.free) || 0, r.x.rate || null, p.discount_pct != null ? p.discount_pct : null); if (res.short > 0) notes2.push(r.it.name + ': ' + res.short + ' কম'); });
            if (has('sellPay')) sellPay(p.pay_mode || 'credit');
            if (p.amount && (p.pay_mode || 'credit') === 'credit' && document.getElementById('s-paid')) document.getElementById('s-paid').value = p.amount;
            if (p.ref_no && document.getElementById('s-ref')) document.getElementById('s-ref').value = p.ref_no;
            if (has('sellRender')) sellRender();
            setTimeout(function () { saveStep(box, party); }, 50);
            return 'বিলে বসানো হয়েছে।' + (notes2.length ? ' <span class="warn">' + notes2.map(esc).join(' · ') + '</span>' : '') + ' এখনও সেভ হয়নি।';
          }, true);
        });
      });
    },
    sale_save: async function (p, box) {
      var party = G('PICK') && PICK.sell && PICK.sell.party, lines = (G('SLINES') || []).filter(function (l) { return Number(l.qty) > 0; });
      if (!party || !lines.length) { box.innerHTML = '<div class="a">এখন কোনো বিল খোলা নেই। আগে বলুন কাকে কী বিল করবেন।</div>'; return; }
      if (p.pay_mode && has('sellPay')) sellPay(p.pay_mode);
      saveStep(box, party);
    },
    repeat_sale: async function (p, box) {
      partyPick(p, box, 'customer', async function (party) {
        if (has('custHistory')) await custHistory(party);
        var LS = G('LASTSALE');
        if (!LS || !LS.items || !LS.items.length) { box.innerHTML = '<div class="a">' + esc(party.name) + '-এর আগের কোনো বিল নেই।</div>'; return; }
        var IM = G('ITEMMAP') || {};
        var body = '<div>আগের বিল ' + esc(LS.inv_no) + ' · ' + dto(LS.inv_date) + ' · ' + money(LS.total) + '</div>' + LS.items.map(function (l) { var it = IM[l.item_id] || {}; return '<div class="it"><span>' + esc(it.name || '?') + '</span><span>' + Number(l.qty) + (Number(l.free) ? '+' + Number(l.free) : '') + ' ' + esc(it.unit || '') + ' · স্টকে ' + (it.stock || 0) + '</span></div>'; }).join('');
        confirmCard(box, '↻ ' + esc(party.name) + '-কে আগের অর্ডারটাই?', body, '✓ বিলে বসাও', async function () {
          await openSell(party); if (has('repeatLoad')) repeatLoad(); else throw new Error('এই সুবিধা পাতায় নেই।');
          if (!(G('SLINES') || []).length) throw new Error('আগের বিলের কোনো প্রোডাক্ট এখন স্টকে নেই।');
          setTimeout(function () { saveStep(box, party); }, 50);
          return 'আগের অর্ডার বিলে বসানো হয়েছে। এখনও সেভ হয়নি।';
        }, true);
      });
    },
    inbox_bill: async function (p, box) {
      var r = await _supa.rpc('aura_orders_inbox', { p_to: _clinicId });
      var open = ((r && r.data) || []).filter(function (o) { return o.status === 'sent' || o.status === 'seen'; });
      if (!open.length) { box.innerHTML = '<div class="a">নতুন কোনো অর্ডার নেই।</div>'; return; }
      window.INBOX = r.data;
      var pick = open;
      if (p.party) { var m = best(p.party, open, function (o) { return o.from_name; }); pick = m.sure ? [m.sure] : m.top.map(function (c) { return c.x; }); if (!pick.length) pick = open; }
      if (pick.length === 1) { var o = pick[0]; confirmCard(box, '🧾 ' + esc(o.from_name) + '-এর অর্ডারের বিল?', '<div>' + esc(o.order_no || '') + ' · ' + o.lines.length + 'টা ওষুধ</div><div class="tiny">বিলের পাতায় সব লাইন মিলিয়ে দেখাবে, তারপর আপনি সেভ করবেন।</div>', '✓ বিল বানাও', async function () { inboxOpen(o.id); return 'বিলের পাতা খোলা হলো।'; }, true); return; }
      return Q.orders_inbox(p, box);
    },
    order_low: async function (p, box) {
      if (!has('woOpen')) { box.innerHTML = '<div class="a er">অর্ডারের অংশ লোড হয়নি।</div>'; return; }
      box.innerHTML = '<div class="a">কী কী অর্ডার দিতে হবে হিসেব করছি…</div>';
      await woOpen(); if (has('dClose')) dClose('m-wo');
      var WO = G('WO'), PM = G('PARTYMAP') || {}, IM = G('ITEMMAP') || {};
      var rows = WO.rows.filter(function (r) { return r.kind && IM[r.id]; }), g = {};
      rows.forEach(function (r) { var k = r.sup || '_'; (g[k] = g[k] || []).push(r); });
      if (!rows.length) { box.innerHTML = '<div class="a ok">কিছুই কম নেই, অর্ডার লাগবে না।</div>'; return; }
      var keys = Object.keys(g);
      if (p.party) { var m = best(p.party, keys.filter(function (k) { return PM[k]; }).map(function (k) { return PM[k]; }), function (x) { return x.name; }); keys = m.sure ? [m.sure.id] : keys; }
      box.innerHTML = '<div class="a">মোট ' + rows.length + 'টা প্রোডাক্ট শেষ বা কম (শেষ ' + rows.filter(function (r) { return r.kind === 'out'; }).length + 'টা)। পরিমাণ প্রায় এক মাসের বিক্রি ধরে।</div>';
      keys.sort(function (a, b) { return (a === '_') - (b === '_'); }).forEach(function (k) {
        var L = g[k] || [], sp = PM[k];
        var body = L.slice(0, 40).map(function (r) { var it = IM[r.id]; return '<div class="it"><span>' + esc(it.name) + (r.sent ? ' <small>(আগে অর্ডার হয়েছে)</small>' : '') + '</span><span>স্টক ' + it.stock + ' · অর্ডার <b>' + r.qty + '</b> ' + esc(it.unit || '') + '</span></div>'; }).join('') + (L.length > 40 ? '<div class="tiny">আরও ' + (L.length - 40) + 'টা…</div>' : '');
        if (!sp) { box.appendChild(el('div', { class: 'card' }, '<h4>সাপ্লায়ার জানা নেই (' + L.length + 'টা)</h4>' + body + '<div class="warn">এগুলো আগে কার কাছ থেকে কেনা, জানা নেই। অর্ডারের স্ক্রিনে সাপ্লায়ার বেছে দিন।</div>')); return; }
        confirmCard(box, '🛒 ' + esc(sp.name) + ' · ' + L.length + 'টা প্রোডাক্ট', body + (mobile(sp.phone) ? '<div class="tiny">PDF পারচেজ অর্ডার তৈরি হয়ে ' + esc(mobile(sp.phone)) + '-এ WhatsApp-এ যাবে।</div>' : '<div class="warn">এই সাপ্লায়ারের মোবাইল নম্বর নেই। Parties-এ নম্বর দিন।</div>'), '✓ অর্ডার পাঠাও', async function () {
          if (!(await claim('wh_po', hkey(k + ':' + L.map(function (r) { return r.id + 'x' + r.qty; }).join(',') + ':' + tdy())))) throw new Error('এই অর্ডার আজ আগেই পাঠানো হয়েছে।');
          L.forEach(function (r) { r.kind = 'out'; r.on = true; r.hid = false; }); WO.f = 'out';
          await woSend(k);
          var man = WO.manual && WO.manual[k];
          if (man) { var mb = el('div', { class: 'row' }), b = el('button', { type: 'button' }, '📲 নিজে WhatsApp-এ পাঠান'); b.onclick = function () { woManual(k); }; mb.appendChild(b); box.appendChild(mb); return '<span class="warn">' + esc(man.msg) + '</span>'; }
          return 'অর্ডার পাঠানো হয়েছে ✅ ' + esc(sp.name) + ' · ' + L.length + 'টা প্রোডাক্ট।';
        }, true);
      });
      var row = el('div', { class: 'row' }), ob = el('button', { type: 'button', class: 'no' }, 'অর্ডারের পুরো স্ক্রিন খোলো'); ob.onclick = function () { closePanel(); woOpen(); }; row.appendChild(ob); box.appendChild(row);
    },
    receive_payment: function (p, box) { return payAct(p, box, 'in'); },
    make_payment: function (p, box) { return payAct(p, box, 'out'); },
    remind: async function (p, box) {
      if (!has('remind')) { box.innerHTML = '<div class="a er">রিমাইন্ডারের অংশ লোড হয়নি।</div>'; return; }
      var B = await balances();
      if (!p.all && p.party) {
        return partyPick(p, box, 'customer', function (x) {
          var b = (G('BAL') || {})[x.id];
          if (!b || Number(b.balance) <= 0) { box.innerHTML = '<div class="a">' + esc(x.name) + '-এর কোনো বাকি নেই।</div>'; return; }
          if (!mobile(x.phone)) { box.innerHTML = '<div class="a">' + esc(x.name) + '-এর মোবাইল নম্বর নেই। Parties-এ নম্বর দিন।</div>'; return; }
          confirmCard(box, '📲 ' + esc(x.name) + '-কে রিমাইন্ডার', '<div>' + balTxt(b) + '</div><div class="tiny">WhatsApp খুলবে, মেসেজ লেখা থাকবে; Send চাপলেই যাবে।</div>', '✓ WhatsApp খোলো', async function () { remind(x.id); return 'WhatsApp খোলা হয়েছে।'; }, true);
        });
      }
      var L = B.filter(function (x) { return Number(x.balance) > 0 && mobile(x.phone) && (p.status !== 'overdue' || Number(x.overdue) > 0); }).sort(function (a, b) { return b.overdue - a.overdue || b.balance - a.balance; });
      if (!L.length) { box.innerHTML = '<div class="a">মোবাইল নম্বর সহ কারও বাকি নেই।</div>'; return; }
      box.innerHTML = '<div class="a">' + L.length + ' জনের বাকি আছে। প্রতিটার পাশের বোতাম চাপলে তার WhatsApp খুলবে, মেসেজ লেখা থাকবে।</div>';
      L.slice(0, 60).forEach(function (x) {
        var c = el('div', { class: 'it' }, '<span>' + esc(x.name) + ' · ' + money(x.balance) + (Number(x.overdue) > 0 ? ' <small class="warn">মেয়াদ পেরোনো ' + money(x.overdue) + '</small>' : '') + '</span>');
        var b = el('button', { type: 'button', style: 'border:0;border-radius:8px;padding:4px 10px;background:#0f766e;color:#fff;font:600 12px system-ui;cursor:pointer' }, '📲 পাঠাও'); b.onclick = function () { remind(x.party_id); b.textContent = '✓ খোলা হয়েছে'; b.style.background = '#52606d'; };
        var sp = el('span'); sp.appendChild(b); c.appendChild(sp); box.appendChild(c);
      });
    },
    ledger: async function (p, box) {
      await balances();
      partyPick(p, box, null, function (x) {
        var send = p.status === 'send';
        confirmCard(box, '📄 ' + esc(x.name) + '-এর খতিয়ান' + (send ? ' WhatsApp-এ পাঠাব?' : ''), '<div>' + balTxt((G('BAL') || {})[x.id]) + '</div>' + (p.date_from ? '<div class="tiny">' + dto(p.date_from) + ' থেকে ' + dto(p.date_to || tdy()) + '</div>' : ''), send ? '✓ খতিয়ান পাঠাও' : '✓ খতিয়ান দেখাও', async function () {
          if (!has('showLedger')) throw new Error('খতিয়ানের পাতা পাওয়া গেল না।');
          showLedger(x.id);
          var f = document.getElementById('lg-from'), t = document.getElementById('lg-to');
          if (p.date_from && f) { f.value = p.date_from; if (t) t.value = p.date_to || tdy(); }
          if (has('ledgerLoad')) await ledgerLoad();
          if (send && has('ledgerPdf')) await ledgerPdf(true);
          closePanel();
          return send ? 'খতিয়ান তৈরি করে পাঠানো হচ্ছে; ফল Accounts পাতায় দেখাবে।' : 'খতিয়ান খোলা হলো (Accounts → Ledger)।';
        }, true);
      });
    },
    new_party: async function (p, box) {
      if (!has('partyEdit')) { box.innerHTML = '<div class="a er">পার্টির পাতা পাওয়া গেল না।</div>'; return; }
      var L = await ensureParties(), m = p.party ? best(p.party, L, function (x) { return x.name; }) : { sure: null };
      var body = '<div>নাম: <b>' + esc(p.party || '—') + '</b> · ' + (p.party_type === 'supplier' ? 'সাপ্লায়ার' : 'কাস্টমার') + (p.phone ? ' · ' + esc(p.phone) : '') + (p.gstin ? ' · GSTIN ' + esc(p.gstin) : '') + '</div>'
        + (m.sure ? '<div class="warn">এই নামে আগেই আছে: ' + esc(m.sure.name) + '</div>' : '') + '<div class="tiny">নতুন পার্টির ফর্ম খুলবে, বাকি ঘর (ঠিকানা, লাইসেন্স) দেখে সেভ করবেন।</div>';
      confirmCard(box, '➕ নতুন পার্টি', body, '✓ ফর্ম খোলো', async function () {
        closePanel(); partyEdit(null, null, p.party || '', p.gstin || '');
        setTimeout(function () { var ph = document.getElementById('pe-phone'); if (ph && p.phone) ph.value = p.phone; var ty = document.getElementById('pe-party_type'); if (ty && p.party_type) { ty.value = p.party_type; if (ty.onchange) ty.onchange(); } }, 80);
        return 'ফর্ম খোলা হলো।';
      }, true);
    },
    open: async function (p, box) {
      var names = { home: 'Home', sell: 'Sales', buy: 'Purchase', stock: 'Stock', money: 'Accounts', parties: 'Parties', photos: 'Photos', settings: 'Settings' };
      if (!p.page || !has('dTab')) { box.innerHTML = '<div class="a">কোন পাতা? ' + Object.keys(names).map(function (k) { return names[k]; }).join(', ') + '</div>'; return; }
      closePanel(); dTab(p.page); box.innerHTML = '<div class="a ok">' + names[p.page] + ' পাতা খোলা হলো।</div>';
    },
    attendance_mark: async function (p, box) {
      var W = { present: 'উপস্থিত', absent: 'অনুপস্থিত', half: 'অর্ধেক দিন', leave: 'ছুটি' };
      if (!p.staff || !W[p.status]) { box.innerHTML = '<div class="a">কোন স্টাফ আর কী (উপস্থিত / অনুপস্থিত / অর্ধেক দিন / ছুটি) বলুন, যেমন "রহিমকে আজ উপস্থিত করো"।</div>'; return; }
      var r = await _supa.from('hr_staff').select('*').eq('clinic_id', _clinicId).order('name');
      if (r.error) { box.innerHTML = '<div class="a er">স্টাফের তালিকা পড়া গেল না।</div>'; return; }
      var k = nkey(p.staff), L = (r.data || []).filter(function (s) { var n = nkey(s.name); return s.is_active !== false && n && (n.indexOf(k) >= 0 || k.indexOf(n) >= 0 || n.split(' ')[0] === k.split(' ')[0]); });
      if (!L.length) { box.innerHTML = '<div class="a">"' + esc(p.staff) + '" নামে কোনো স্টাফ পাওয়া গেল না।</div>'; return; }
      var day = p.date_from || tdy();
      L.slice(0, 5).forEach(function (s) {
        confirmCard(box, esc(s.name) + (s.designation ? ' · ' + esc(s.designation) : ''), '<div>' + bnD(day) + ': <b>' + W[p.status] + '</b></div>', '✓ হাজিরা বসাও', async function () {
          var w = await _supa.rpc('hr_mark', { p_staff: s.id, p_day: day, p_status: p.status, p_note: null });
          if (w.error) throw new Error('বসানো গেল না: ' + w.error.message);
          return esc(s.name) + ': ' + bnD(day) + ' ' + W[p.status] + ' বসানো হয়েছে।';
        }, true);
      });
    },
    remember: async function (p, box) {
      var k = String(p.note_key || '').trim(), v = String(p.note_value || '').trim(), said = String(p._said || '');
      var dg = function (x) { return String(x).replace(/[০-৯]/g, function (c) { return '০১২৩৪৫৬৭৮৯'.indexOf(c); }).replace(/\D/g, ''); };
      if (!k || !v) { box.innerHTML = '<div class="a">কী মনে রাখব আর তার মান কী, একসঙ্গে বলুন। যেমন: "মনে রাখো, ড্রাগ লাইসেন্স WB/24/1234"</div>'; return; }
      if (/(password|passcode|\bpin\b|otp|cvv|card\s*number|aadhaa?r|পাসওয়ার্ড|পিন|ওটিপি|আধার)/i.test(k + ' ' + v) || /\b\d{13,19}\b/.test(v.replace(/[\s-]/g, '')) || (/^\d{4}\s?\d{4}\s?\d{4}$/.test(v.trim()))) { box.innerHTML = '<div class="a">নিরাপত্তার জন্য পাসওয়ার্ড, OTP, PIN, কার্ড বা আধার নম্বর আমি মনে রাখি না।</div>'; return; }
      if (/\d/.test(v) && dg(said).indexOf(dg(v)) < 0) { box.innerHTML = '<div class="a">নম্বরটা ঠিক শুনতে পাইনি। আরেকবার টাইপ করে লিখুন।</div>'; return; }
      var r = await _supa.rpc('wh_note_set', { p_clinic: _clinicId, p_key: k, p_value: v });
      if (r.error) { box.innerHTML = '<div class="a er">' + (/wh_note_set|schema cache|does not exist/i.test(r.error.message) ? 'মনে রাখার ব্যবস্থা এখনও চালু হয়নি (wh-ai-1.sql চালানো বাকি)।' : 'মনে রাখা গেল না, আবার চেষ্টা করুন।') + '</div>'; return; }
      NOTES = null; box.innerHTML = '<div class="a ok">মনে রাখলাম ✅ ' + esc((r.data && r.data.note_key) || k) + ': ' + esc(v) + '</div>';
    },
    forget: async function (p, box) {
      var n = await notes(), q = nkey(p.note_key), hit = n.filter(function (x) { return nkey(x.note_key) === q; })[0] || n.filter(function (x) { var kk = nkey(x.note_key); return q && (kk.indexOf(q) >= 0 || q.indexOf(kk) >= 0); })[0];
      if (!hit) { box.innerHTML = '<div class="a">"' + esc(p.note_key || '') + '" নামে কিছু মনে রাখা নেই।</div>'; return; }
      confirmCard(box, 'মুছে দেব?', '<div>' + esc(hit.note_key) + ': ' + esc(hit.note_value) + '</div>', '✓ মুছে দাও', async function () { var r = await _supa.rpc('wh_note_del', { p_clinic: _clinicId, p_key: hit.note_key }); if (r.error) throw new Error('মোছা গেল না।'); NOTES = null; return 'মুছে দিলাম: ' + esc(hit.note_key); }, true);
    }
  };
  async function payAct(p, box, dir) {
    if (!G('CAN') || !CAN.money) { box.innerHTML = '<div class="a er">এই লগইনে টাকা জমা / দেওয়ার অনুমতি নেই।</div>'; return; }
    await balances();
    partyPick(p, box, dir === 'in' ? 'customer' : 'supplier', function (x) {
      if (!(p.amount > 0)) { box.innerHTML = '<div class="a">কত টাকা? অঙ্কসহ বলুন, যেমন "' + esc(x.name) + ' ৫০০০ টাকা ' + (dir === 'in' ? 'দিল' : 'দিলাম') + ' ক্যাশে"।</div>'; return; }
      var mode = p.pay_mode && p.pay_mode !== 'credit' ? p.pay_mode : 'cash', b = (G('BAL') || {})[x.id], bal = b ? Number(b.balance) : 0;
      var after = dir === 'in' ? bal - p.amount : bal + p.amount;
      var body = '<div><b>' + esc(x.name) + '</b> · ' + (dir === 'in' ? 'পেলাম ' : 'দিলাম ') + '<b>' + money2(p.amount) + '</b> · ' + ({ cash: 'নগদ', upi: 'UPI', bank: 'ব্যাংক', cheque: 'চেক' }[mode]) + (p.ref_no ? ' · Ref ' + esc(p.ref_no) : '') + (p.date_from ? ' · ' + dto(p.date_from) : '') + '</div>'
        + '<div class="tiny">এখন: ' + balTxt(b) + ' → পরে: ' + (after > 0 ? 'পাওনা ' + money(after) : after < 0 ? 'আপনি দেবেন ' + money(-after) : 'কোনো বাকি নেই') + '</div>'
        + (dir === 'in' && b && p.amount > Number(b.balance) + 1 ? '<div class="warn">বাকির চেয়ে বেশি টাকা। ঠিক আছে তো?</div>' : '')
        + (mode !== 'cash' && !p.ref_no ? '<div class="tiny">UTR / চেক নম্বর পরে Accounts পাতায় যোগ করতে পারেন।</div>' : '');
      confirmCard(box, dir === 'in' ? '💰 টাকা জমা নেব?' : '💸 টাকা দেওয়া লিখব?', body, '✓ সেভ করো', async function () {
        if (!(await claim('wh_pay', hkey(dir + x.id + ':' + p.amount + ':' + (p.ref_no || '') + ':' + tdy() + ':' + Math.floor(Date.now() / 120000))))) throw new Error('একই টাকা এইমাত্র লেখা হয়েছে।');
        payFor(x.id, dir, p.amount);
        var mm = document.getElementById('mp-mode'); if (mm) { mm.value = mode; if (mm.onchange) mm.onchange(); }
        var rf = document.getElementById('mp-ref'); if (rf) rf.value = p.ref_no || '';
        var dt = document.getElementById('mp-date'); if (dt && p.date_from) dt.value = p.date_from;
        var am = document.getElementById('mp-amt'); if (am) am.value = p.amount;
        await paySave();
        var er = (document.getElementById('mp-err') || {}).textContent || '';
        if (er.trim()) throw new Error(er);
        var done = (document.getElementById('mp-done') || {}).textContent || '';
        histAdd('a', (dir === 'in' ? 'received ' : 'paid ') + p.amount + ' ' + x.name);
        if (dir === 'in' && mobile(x.phone)) { var row = el('div', { class: 'row' }), rb = el('button', { type: 'button' }, '📲 রসিদ WhatsApp-এ পাঠাও'); rb.onclick = function () { var btn = document.querySelector('#mp-done button'); if (btn) btn.click(); }; row.appendChild(rb); setTimeout(function () { box.appendChild(row); }, 0); }
        return 'সেভ হয়েছে ✅ ' + esc(done.replace(/📲?\s*Send receipt on WhatsApp/, '').trim());
      }, true);
    });
  }

  /* ======================= photos in the chat ======================= */
  function attMenu() {
    var m = document.getElementById('whai-am');
    if (!m) {
      m = el('div', { id: 'whai-am' });
      m.innerHTML = '<button type="button" data-k="cam"><span style="font-size:20px">📷</span><span>ছবি তুলুন<small>ক্যামেরা খুলবে</small></span></button>'
        + '<button type="button" data-k="pick"><span style="font-size:20px">🖼️</span><span>ছবি বা ফাইল থেকে বাছুন<small>গ্যালারি, কয়েকটা ছবি বা PDF একসঙ্গে</small></span></button>';
      var ft = document.getElementById('whai-ft'); ft.insertBefore(m, ft.firstChild);
      [].forEach.call(m.querySelectorAll('button'), function (b) { b.onclick = function () {
        m.classList.remove('on'); var k = b.getAttribute('data-k'), f = document.createElement('input'); f.type = 'file';
        if (k === 'cam') { f.accept = 'image/*'; f.setAttribute('capture', 'environment'); } else { f.accept = 'image/*,application/pdf,.pdf'; f.multiple = true; }
        f.onchange = function () { if (f.files && f.files.length) attAdd([].slice.call(f.files)); };
        f.click();
      }; });
    }
    m.classList.toggle('on');
  }
  function attSend(text) {
    var files = ATT.slice(); ATT = []; attPaint();
    var th = files.map(function (f) { return /^image\//.test(f.type) ? '<img alt="" src="' + URL.createObjectURL(f) + '">' : '<span class="tiny">📄 ' + esc(f.name) + '</span>'; }).join('');
    add('<div class="q"><div class="qi">' + th + '</div>' + esc(text || '') + '</div>');
    histAdd('u', (text || '') + ' [' + files.length + ' photo/file]');
    var box = add('<div class="a"></div>'), t = text || '';
    var kind = /অর্ডার|order|লিস্ট|list|চাহিদা/i.test(t) ? 'order' : /টাকা|পেমেন্ট|payment|রসিদ|receipt|upi|চেক|cheque|ব্যাংক|জমা/i.test(t) ? 'pay' : /স্টক|stock|কেনা|purchase|মাল|বিল|bill|ঢোকা|তোল/i.test(t) ? 'buy' : '';
    if (kind) return photoDo(kind, files, box);
    box.innerHTML = '<div class="card"><h4>ছবিটা দিয়ে কী করব?</h4><div class="row"><button type="button" data-k="buy">📦 কেনার বিল → স্টকে</button><button type="button" class="no" data-k="order">🧾 দোকানের অর্ডার → বিক্রির বিল</button><button type="button" class="no" data-k="pay">💰 টাকার রসিদ / UPI → জমা</button></div></div>';
    [].forEach.call(box.querySelectorAll('button'), function (b) { b.onclick = function () { b.parentNode.innerHTML = ''; photoDo(b.getAttribute('data-k'), files, box); }; });
  }
  function fakeInput(f) { return { files: [f], value: '' }; }
  async function photoDo(kind, files, box) {
    if (kind === 'order') {
      if (!has('orderPick')) { box.innerHTML = '<div class="a er">অর্ডার পড়ার অংশ লোড হয়নি।</div>'; return; }
      closePanel(); if (has('dTab')) dTab('sell'); if (has('sellSeg')) sellSeg('new');
      orderPick(fakeInput(files[0])); box.innerHTML = '<div class="a">অর্ডারের ছবি পড়া হচ্ছে, বিক্রির পাতায় মিলিয়ে দেখাবে।</div>'; return;
    }
    if (kind === 'pay') {
      if (!has('payScan')) { box.innerHTML = '<div class="a er">রসিদ পড়ার অংশ লোড হয়নি।</div>'; return; }
      closePanel(); if (has('payFor')) payFor(null, 'in', 0); if (has('moneySeg')) moneySeg('pay');
      payScan(fakeInput(files[0])); box.innerHTML = '<div class="a">রসিদ পড়া হচ্ছে; Accounts → Receive / pay ঘরে বসবে, দেখে Save চাপুন।</div>'; return;
    }
    if (!window.AuraPages || !has('scanReview')) { box.innerHTML = '<div class="a er">বিল পড়ার অংশ লোড হয়নি। Ctrl+Shift+R দিন।</div>'; return; }
    S.busy = true;
    try {
      box.innerHTML = '<div class="a">ছবি তৈরি করছি…</div>';
      var tp = await AuraPages.toPages(files, AuraPages.MAX || 10), pages = tp.pages || [];
      if (!pages.length) { box.innerHTML = '<div class="a er">' + esc((tp.notes || []).join(' ') || 'কোনো ছবি বা PDF পাতা পাওয়া গেল না।') + '</div>'; return; }
      var st = pages.map(function () { return '…'; }), paint = function () { box.innerHTML = '<div class="a">বিল পড়ছি (২০–৪০ সেকেন্ড)… ' + st.map(function (x, i) { return 'পাতা ' + (i + 1) + ': ' + x; }).join(' · ') + '</div>'; };
      paint();
      var d = await AuraPages.readBill(pages, { module: 'wholesale' }, function (i, s2, info) { st[i] = s2 === 'ok' ? '✓ ' + info + ' লাইন' : s2 === 'bad' ? '⚠' : '…'; paint(); });
      if (!d || !d.ok) { box.innerHTML = '<div class="a er">' + esc((d && d.message) || 'বিলটা পড়া গেল না। সোজা করে, আলোয়, কাছ থেকে ছবি তুলুন।') + '</div>'; return; }
      if (!d.lines || !d.lines.length) { box.innerHTML = '<div class="a er">এই ছবিতে কোনো প্রোডাক্টের লাইন পাওয়া গেল না।</div>'; return; }
      if (d.name_list_only) { box.innerHTML = '<div class="a er">এটা কেনার বিল মনে হচ্ছে না (ব্যাচ, মেয়াদ, MRP নেই)। দোকানের অর্ডার হলে লিখুন "অর্ডারের বিল বানাও"।</div>'; return; }
      box.innerHTML = '<div class="card"><h4>📦 ' + esc(d.supplier || 'সাপ্লায়ার') + (d.invoice_no ? ' · বিল ' + esc(d.invoice_no) : '') + (d.invoice_date ? ' · ' + esc(d.invoice_date) : '') + '</h4><div>' + d.lines.length + 'টা লাইন' + (d.bill_total != null ? ' · মোট ' + money2(d.bill_total) : '') + '</div>'
        + itemsShow(d.lines.slice(0, 15).map(function (l) { return { name: l.name || '', detail: [l.batch, l.expiry, l.qty != null ? '× ' + l.qty + (l.free ? '+' + l.free : '') : ''].filter(Boolean).join(' · ') }; }))
        + '<div class="tiny" style="margin-top:6px">পরের পাতায় সব লাইন মিলিয়ে নিন, তারপর "Put the ticked lines into the purchase" আর Save। তখনই স্টকে উঠবে।</div><div class="row"><button type="button" data-k="go">✓ মিলিয়ে কেনায় বসাও</button></div></div>';
      box.querySelector('[data-k="go"]').onclick = async function () {
        closePanel(); if (has('dTab')) dTab('buy'); if (has('buySeg')) buySeg('new');
        try { var path = _clinicId + '/wholesale/purchase-bills/' + Date.now() + '.jpg', up = await _supa.storage.from('bills').upload(path, pages[0].blob, { contentType: 'image/jpeg', upsert: true }); window.SCAN_DOC = up.error ? null : path; } catch (e) { window.SCAN_DOC = null; }
        window.WH_PAGES = pages; d._img = pages[0].data; scanReview(d);
      };
      histAdd('a', 'purchase bill read: ' + (d.supplier || '') + ', ' + d.lines.length + ' lines');
    } catch (e) { box.innerHTML = '<div class="a er">' + esc('বিল পড়া গেল না: ' + (e && e.message || e)) + '</div>'; }
    finally { S.busy = false; bd().scrollTop = 1e9; }
  }

  /* ======================= asking ======================= */
  function keyterms() {
    var seen = {}, out = [];
    function put(n) { n = String(n || '').trim(); var k = n.toLowerCase(); if (n && !seen[k] && out.length < 100) { seen[k] = 1; out.push(n); } }
    (G('PARTIES') || []).filter(function (p) { return p.is_active !== false; }).slice(0, 40).forEach(function (p) { put(p.name); });
    (G('ITEMS') || []).filter(function (it) { return it.is_active && it.stock > 0; }).forEach(function (it) { put(it.name); });
    return out;
  }
  async function ask(body, shown) {
    if (S.busy) return;
    S.busy = true;
    if (shown) add('<div class="q">' + esc(shown) + '</div>');
    var w = add('<div class="a">…</div>');
    try {
      body.clinic_id = _clinicId;
      var P = await ensureParties().catch(function () { return []; });
      body.customers = P.filter(function (x) { return x.is_active !== false && isCust(x); }).map(function (x) { return x.name; }).slice(0, 150);
      body.suppliers = P.filter(function (x) { return x.is_active !== false && isSup(x); }).map(function (x) { return x.name; }).slice(0, 80);
      try { body.note_keys = (await notes()).map(function (n) { return n.note_key; }).slice(0, 100); } catch (e) {}
      if (LASTI) body.prev_intent = LASTI;
      if (!HIST.length) histLoad(); if (HIST.length) body.history = HIST.slice(-10);
      if (body.audio_base64) body.keyterms = keyterms();
      var r = await _supa.functions.invoke('wh-assistant', { body: body });
      var d = r.data; if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = null; } }
      if (!d || !d.ok) {
        var msg = { monthly_limit: 'এই মাসের AI ব্যবহারের সীমা শেষ। অ্যাপের বাকি সব আগের মতো চলবে।', sarvam_key_not_set: 'AI এখনও চালু হয়নি (সার্ভারে key বসানো বাকি)।', sql_not_run: 'AI চালু করতে wh-ai-1.sql একবার চালাতে হবে।', stt_failed: 'কথাটা বোঝা গেল না। আবার একটু স্পষ্ট করে বলুন।', audio_too_long: '৩০ সেকেন্ডের মধ্যে বলুন।', not_allowed: 'এই লগইনে এই ব্যবসার AI ব্যবহারের অনুমতি নেই।', not_wholesale: 'এই AI শুধু হোলসেল ব্যবসার জন্য।' }[d && d.reason] || 'এখন উত্তর দেওয়া গেল না। একটু পরে আবার চেষ্টা করুন।';
        w.innerHTML = '<div class="a er">' + esc(msg) + '</div>'; return;
      }
      if (!shown && d.transcript) w.insertAdjacentHTML('beforebegin', '<div class="q">🎤 ' + esc(d.transcript) + '</div>');
      meter(Number(d.used_paise), Number(d.cap_paise));
      LASTI = d.intent || '';
      histAdd('u', shown || body.text || d.transcript || '');
      var p = d.parsed || {}; p._said = d.transcript || body.text || '';
      w.innerHTML = '';
      var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
      var fn = own(ACT, d.intent) ? ACT[d.intent] : own(Q, d.intent) ? Q[d.intent] : Q.unknown;
      if (own(ACT, d.intent)) histAdd('a', '[' + d.intent + '] ' + [p.party, (p.items || []).map(function (x) { return x.name + ' ×' + x.qty; }).join(', '), p.amount ? '₹' + p.amount : ''].filter(Boolean).join(' · '));
      try { await fn(p, w); } catch (e) { w.innerHTML = '<div class="a er">' + esc('এটা করা গেল না: ' + (e && e.message || e)) + '</div>'; }
    } catch (e) { w.innerHTML = '<div class="a er">এখন উত্তর দেওয়া গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।</div>'; }
    finally { S.busy = false; bd().scrollTop = 1e9; }
  }

  function boot() { if (typeof _supa === 'undefined' || !(typeof _clinicId !== 'undefined' && _clinicId)) return setTimeout(boot, 800); build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
