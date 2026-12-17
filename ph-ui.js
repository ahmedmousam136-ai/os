/* AuraScale Pharmacy AI assistant, step 2: questions + orders, refills, bills, discount, supplier list by voice.
   Every action shows a preview first and runs only after the shop taps Yes, through the shop's existing
   functions (cart + Bill button, pharmacy-order-send, ph_set_whatsapp).
   A floating button at the bottom-right of pharmacy.html opens a panel: type or hold the mic and speak
   (Bengali, English or mixed). Answers come from the shop's own data through the Edge Function ph-assistant.
   Needs: SQL ph-ai-1.sql, Edge Function ph-assistant, secret SARVAM_API_KEY. Uses _supa and _clinicId from the page. */
(function () {
  if (window.__phAI) return; window.__phAI = true;
  var SUPN = null, LASTI = '', LASTLIST = null;   /* LASTLIST: dates of the last patient list shown, for "এদেরকে …" */
  /* conversation memory: last messages of this chat, kept in this browser for 3 hours of quiet; sent with each question
     so a follow-up ("ওর নম্বর 98…", "আরেকটা দাও") is understood. Long-term facts (GST number etc.) are kept on the server. */
  var HIST = [];
  function histKey() { try { return 'phai-h-' + _clinicId; } catch (e) { return 'phai-h'; } }
  function histLoad() { try { var o = JSON.parse(localStorage.getItem(histKey()) || 'null'); HIST = o && (Date.now() - o.at < 3 * 3600e3) && Array.isArray(o.h) ? o.h : []; } catch (e) { HIST = []; } }
  function histSave() { try { localStorage.setItem(histKey(), JSON.stringify({ at: Date.now(), h: HIST.slice(-12) })); } catch (e) {} }
  function histAdd(r, t) { t = String(t || '').replace(/\s+/g, ' ').trim(); if (!t) return; HIST.push({ r: r, t: t.slice(0, 300) }); if (HIST.length > 12) HIST = HIST.slice(-12); histSave(); }
  function histClear() { HIST = []; LASTI = ''; try { localStorage.removeItem(histKey()); } catch (e) {} }
  function histSum(intent, p) { try { var it = (p.items || []).map(function (x) { return x.name + (x.qty ? ' ×' + x.qty + (x.unit ? ' ' + x.unit : '') : ''); }).join(', '); return '[' + intent + '] ' + [p.customer, p.phone, p.supplier, it, p.discount_pct != null ? p.discount_pct + '%' : '', p.days ? p.days + ' days' : ''].filter(Boolean).join(' · '); } catch (e) { return '[' + intent + ']'; } }
  var S = { open: false, rec: null, chunks: [], t0: 0, timer: null, busy: false };
  var css = '#phai-btn{position:fixed;left:18px;bottom:18px;z-index:900;border:0;border-radius:28px;padding:12px 18px;background:#0f766e;color:#fff;font:600 15px system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.18);cursor:pointer}'
    + '#phai{position:fixed;left:18px;bottom:76px;z-index:901;width:min(380px,calc(100vw - 32px));max-height:min(560px,calc(100vh - 110px));display:none;flex-direction:column;background:#fff;color:#1f2933;border:1px solid #d9e2ec;border-radius:16px;box-shadow:0 12px 32px rgba(0,0,0,.18);font:15px/1.5 system-ui,sans-serif;overflow:hidden}'
    + '#phai.on{display:flex}#phai .hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid #eef2f6;font-weight:700}#phai .hd>span:first-child{min-width:0}#phai .hd>span:last-child{display:flex;flex-shrink:0;white-space:nowrap}#phai .hd small{display:block;font-weight:500;color:#52606d;font-size:12px}'
    + '#phai .bd{flex:1;overflow:auto;padding:12px 14px}#phai .q{background:#f0f4f8;border-radius:10px;padding:8px 10px;margin:8px 0 4px;align-self:flex-end}#phai .a{padding:4px 2px 8px}#phai .it{display:flex;justify-content:space-between;gap:10px;border-bottom:1px dashed #e4e7eb;padding:3px 0;font-size:13px}#phai .it span:last-child{color:#52606d;text-align:right}'
    + '#phai .ft{display:flex;gap:8px;padding:10px;border-top:1px solid #eef2f6}#phai input{flex:1;min-width:0;border:1px solid #cbd2d9;border-radius:10px;padding:9px 10px;font:inherit}#phai button.b{border:0;border-radius:10px;padding:0 12px;background:#0f766e;color:#fff;font:inherit;font-weight:600;cursor:pointer}#phai button.mic{background:#e6fffa;color:#0f766e;border:1px solid #99e2d6}#phai button.mic.rec{background:#c81e1e;color:#fff;border-color:#c81e1e}'
    + '#phai .card{border:1px solid #d9e2ec;border-radius:12px;padding:10px;margin:6px 0}#phai .card h4{margin:0 0 6px;font-size:14px}#phai .row{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}#phai .row button{border:0;border-radius:10px;padding:8px 12px;font:600 13px system-ui;cursor:pointer;background:#0f766e;color:#fff}#phai .row button.no{background:#f0f4f8;color:#1f2933}#phai .row button:disabled{opacity:.5}#phai .warn{color:#b45309;font-size:13px}#phai .ok{color:#0f766e;font-weight:600}'
    + '#phai .ft{flex-direction:column}#phai .ft .r1{display:flex;gap:8px;align-items:flex-end}#phai .ft .r1 button{height:40px}#phai .vb{display:none;align-items:center;gap:8px}#phai .ft.voice .vb{display:flex}#phai .ft.voice .r1 .mic,#phai .ft.voice .r1 #phai-go{display:none}#phai .vb canvas{flex:1;height:34px;min-width:0}#phai .vb .tm{font:12px system-ui;color:#52606d;min-width:34px;text-align:right}#phai .cb{width:36px;height:36px;border-radius:50%;border:1px solid #cbd2d9;background:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;color:#1f2933}#phai .cb.send{background:#1f2933;border-color:#1f2933;color:#fff}#phai .set{border:1px solid #d9e2ec;border-radius:12px;padding:10px;margin-bottom:8px;font-size:13px}#phai .set label{display:flex;gap:8px;align-items:flex-start}'
    + 'body.phai-r #phai-btn,body.phai-r #phai{left:auto;right:18px}'
    /* v18: anchored top AND bottom, so the head (with ✕) can never go off screen; the inside scrolls, not the page */
    + '#phai{top:16px;max-height:none;height:auto}#phai .hd,#phai .ft{flex-shrink:0}#phai .bd{min-height:0;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}'
    + '@media(max-width:899px){#phai{top:8px;bottom:8px;left:8px;right:8px;width:auto;height:auto;border-radius:14px}body.phai-r #phai{left:8px;right:8px}body.phai-lock{overflow:hidden;touch-action:none}#phai{touch-action:auto}}'
    + '@media(min-width:900px){#phai{width:min(1180px,76vw);max-width:none;top:12px;bottom:72px;height:auto;max-height:none}}'
    + '#phai .qb input,#phai .qb select{font:inherit;padding:8px 10px;border:1px solid #cbd2d9;border-radius:9px;width:100%;box-sizing:border-box}#phai .qb label{display:block;font-size:12px;color:#52606d;margin-top:8px}'
    + '#phai .qg{display:grid;grid-template-columns:1.4fr 1fr;gap:8px}#phai .sug{border:1px solid #d9e2ec;border-radius:10px;margin-top:4px;overflow:hidden;display:none}#phai .sug.on{display:block}'
    + '#phai .sg{display:flex;align-items:center;gap:10px;padding:7px 10px;cursor:pointer;border-bottom:1px solid #f0f4f8}#phai .sg:last-child{border-bottom:0}#phai .sg.hi,#phai .sg:hover{background:#e6fffa}'
    + '#phai .sg .ph{width:34px;height:34px;border-radius:8px;flex-shrink:0;background:#e6fffa;color:#0f766e;display:flex;align-items:center;justify-content:center;font-weight:700;overflow:hidden}#phai .sg .ph img{width:100%;height:100%;object-fit:cover}'
    + '#phai .sg .t{flex:1;min-width:0}#phai .sg .t b{font-weight:600}#phai .sg .t mark{background:#fef3c7;color:inherit;padding:0}#phai .sg .t small{display:block;color:#52606d;font-size:12px}'
    + '#phai .qr{border:1px solid #d9e2ec;border-radius:12px;padding:10px;margin-top:8px;background:#fafcfd}#phai .qr .top{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:600}'
    + '#phai .ch{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center}#phai .ch span.l{font-size:12px;color:#52606d;min-width:52px}'
    + '#phai .ch button{border:1px solid #cbd2d9;background:#fff;color:#1f2933;border-radius:999px;padding:5px 11px;font:13px system-ui;cursor:pointer}#phai .ch button.on{background:#0f766e;border-color:#0f766e;color:#fff}'
    + '#phai .ch input{width:70px;padding:5px 8px}#phai .qty{display:inline-flex;align-items:center;gap:6px}#phai .qty button{width:28px;height:28px;border-radius:8px;border:1px solid #cbd2d9;background:#fff;font-weight:700;cursor:pointer}'
    + '#phai-ac{display:none;border:1px solid #d9e2ec;border-radius:12px;max-height:46vh;overflow:auto;background:#fff;box-shadow:0 -6px 18px rgba(0,0,0,.06)}#phai-ac .gh{font-size:11px;color:#52606d;padding:6px 10px 2px;font-weight:700;letter-spacing:.02em}#phai-ac .tip{font-size:11px;color:#7b8794;padding:4px 10px 6px}'
    + '#phai .qb .go{width:100%;margin-top:12px;padding:12px;border:0;border-radius:12px;background:#0f766e;color:#fff;font:700 15px system-ui;cursor:pointer}#phai .qb .go:disabled{background:#9fb3c8;cursor:not-allowed}'
    + '#phai textarea{flex:1;min-width:0;border:1px solid #cbd2d9;border-radius:10px;padding:9px 10px;font:inherit;line-height:1.4;resize:none;height:52px;max-height:180px;overflow-y:auto;font-size:15px}'
    + '#phai .ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}#phai .ex button{border:1px solid #cbd2d9;background:#fff;border-radius:14px;padding:4px 10px;font:12px system-ui;cursor:pointer}#phai .er{color:#c81e1e}#phai .mt{height:4px;background:#eef2f6}#phai .mt i{display:block;height:4px;background:#0f766e}'
    /* v20: the assistant takes 85% of the screen on a computer (centred), full screen on a phone */
    + '@media(min-width:900px){#phai,body.phai-r #phai{left:7.5vw;right:7.5vw;top:7.5vh;bottom:7.5vh;width:auto;height:auto;max-height:none}}'
    + '#phai{font-size:16px}#phai .bd{padding:16px 20px}#phai textarea{font-size:16px}#phai .it{font-size:14px;padding:5px 0}'
    + '#phai-att{display:none;gap:8px;flex-wrap:wrap;align-items:center;padding:2px 0}#phai-att.on{display:flex}#phai-att .th{position:relative;width:64px;height:64px;border-radius:10px;border:1px solid #d9e2ec;overflow:hidden;background:#f0f4f8;display:flex;align-items:center;justify-content:center;font-size:12px;color:#52606d}'
    + '#phai-att .th img{width:100%;height:100%;object-fit:cover}#phai-att .th button{position:absolute;top:2px;right:2px;width:22px;height:22px;border-radius:11px;border:0;background:rgba(0,0,0,.6);color:#fff;font-size:12px;line-height:22px;padding:0;cursor:pointer}#phai-att .tip{font-size:12px;color:#52606d;flex:1;min-width:160px}'
    + '#phai-am{display:none;flex-direction:column;gap:2px;border:1px solid #d9e2ec;border-radius:12px;background:#fff;box-shadow:0 -6px 18px rgba(0,0,0,.08);padding:6px;max-width:360px}#phai-am.on{display:flex}#phai-am button{display:flex;gap:10px;align-items:center;text-align:left;border:0;background:#fff;border-radius:8px;padding:10px 12px;font:15px system-ui;cursor:pointer;color:#1f2933}#phai-am button:hover{background:#e6fffa}#phai-am small{display:block;color:#52606d;font-size:12px}'
    + '#phai .q .qi{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px}#phai .q .qi img{width:54px;height:54px;object-fit:cover;border-radius:8px}'
    + '#phai .lx{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}#phai .lx button{border:1px solid #cbd2d9;background:#fff;border-radius:10px;padding:6px 12px;font:600 13px system-ui;cursor:pointer;color:#1f2933}';
  function el(t, a, h) { var e = document.createElement(t); if (a) for (var k in a) e.setAttribute(k, a[k]); if (h != null) e.innerHTML = h; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var EX = ['কোন ওষুধ কম আছে?', 'আজকের বিক্রি কত?', 'মোট কতজন রোগী? লিস্ট দাও', 'আজ কতজন রোগী এসেছে?', 'আজ স্টকে কী কী ওষুধ যোগ হলো?', 'আজ কোন স্টাফ আসেনি?', 'ডিস্ট্রিবিউটরের লিস্ট দাও', 'কম স্টকের অর্ডার বানাও', 'আজ যারা ওষুধ নিয়েছে সবাইকে ৩০ দিন পরে রিফিল দাও', 'কী কী মনে রেখেছ?'];
  function build() {
    var st = el('style', null, css); document.head.appendChild(st);
    var btn = el('button', { id: 'phai-btn', type: 'button', title: 'AuraScale AI' }, '✦ AI সহকারী'); document.body.appendChild(btn);
    var p = el('div', { id: 'phai', role: 'dialog', 'aria-label': 'AuraScale AI' });
    p.innerHTML = '<div class="hd"><span>AuraScale AI <span style="font-size:11px;color:#7b8794;font-weight:500">v23</span> <small id="phai-use"></small></span><span><button type="button" class="b" id="phai-new" title="নতুন কথা শুরু (আগের কথা ভুলে যাবে, মনে রাখা জিনিস থাকবে)" style="background:#fff;color:#52606d;border:1px solid #d9e2ec;padding:3px 8px;margin-right:6px;font-size:13px">＋ নতুন</button><button type="button" class="b" id="phai-side" title="প্যানেল অন্য পাশে সরান" style="background:#fff;color:#52606d;border:1px solid #d9e2ec;padding:3px 8px;margin-right:6px;font-size:13px">⇆</button><button type="button" class="b" id="phai-set" title="সেটিং" style="background:#e6fffa;color:#0f766e;border:1px solid #99e2d6;padding:3px 10px;margin-right:6px;font-size:13px">⚙ সেটিং</button><button type="button" class="b" id="phai-x" style="background:#fff;color:#52606d;padding:2px 8px">✕</button></span></div><div class="mt"><i id="phai-mt" style="width:0"></i></div>'
      + '<div class="bd" id="phai-bd"><div class="a">বাংলা বা ইংরেজিতে লিখুন, অথবা 🎤 চেপে বলুন, শেষ হলে ↑ চাপুন। স্টক, মেয়াদ, বিক্রি, রোগীর তালিকা (যেকোনো তারিখের), আজ স্টকে কী যোগ হলো, স্টাফের হাজিরা জানতে পারেন; অর্ডার, বিল, ডিসকাউন্ট আর রিফিলও বলতে পারেন। 📎 চেপে ডিস্ট্রিবিউটরের বিলের ছবি দিন, লিখুন "স্টকে যোগ করো"। কিছু পাঠানো বা বদলানোর আগে আপনাকে দেখিয়ে জিজ্ঞেস করবে।<div class="ex" id="phai-ex"></div></div></div>'
      + '<div class="ft" id="phai-ft"><div class="r1"><button type="button" class="b mic" id="phai-mic" title="বলুন">🎤</button><button type="button" class="b mic" id="phai-cam" title="ছবি বা PDF যোগ করুন">📎</button><textarea id="phai-in" rows="1" placeholder="যেমন: কোন ওষুধ কম আছে?" maxlength="500"></textarea><button type="button" class="b" id="phai-go">পাঠান</button></div>'
      + '<div class="vb"><button type="button" class="cb" id="phai-vx" title="বাতিল"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><canvas id="phai-wave" width="400" height="68"></canvas><span class="tm" id="phai-tm">0:00</span><button type="button" class="cb" id="phai-vp" title="থামান"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg></button><button type="button" class="cb send" id="phai-vs" title="পাঠান"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></div></div>';
    document.body.appendChild(p);
    p.querySelector('#phai-new').onclick = function () { histClear(); add('<div class="a" style="color:#52606d">নতুন কথা শুরু। আগের কথোপকথন মুছে গেল; যা মনে রাখতে বলেছিলেন (যেমন GST নম্বর) সেগুলো থাকবে।</div>'); };
    var ex = p.querySelector('#phai-ex'); EX.forEach(function (t) { var b = el('button', { type: 'button' }, esc(t)); b.onclick = function () { ask({ text: t }, t); }; ex.appendChild(b); });
    btn.onclick = function () { S.open = !S.open; p.classList.toggle('on', S.open); lockPage(); if (S.open) { status(); setTimeout(function () { p.querySelector('#phai-in').focus(); }, 50); } };
    p.querySelector('#phai-x').onclick = btn.onclick;
    p.querySelector('#phai-go').onclick = send;
    p.querySelector('#phai-in').addEventListener('keydown', function (e) { if (acKey(e)) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    p.querySelector('#phai-in').addEventListener('input', acSoon);
    p.querySelector('#phai-in').addEventListener('input', grow);
    p.querySelector('#phai-mic').onclick = startRec;
    p.querySelector('#phai-cam').onclick = attMenu;
    p.querySelector('#phai-in').addEventListener('paste', function (e) { var fs = [].filter.call((e.clipboardData && e.clipboardData.files) || [], function (f) { return /^image\/|pdf$/.test(f.type); }); if (fs.length) { e.preventDefault(); attAdd(fs); } });
    p.addEventListener('dragover', function (e) { e.preventDefault(); });
    p.addEventListener('drop', function (e) { var fs = [].filter.call((e.dataTransfer && e.dataTransfer.files) || [], function (f) { return /^image\/|pdf$/.test(f.type) || /\.pdf$/i.test(f.name); }); if (fs.length) { e.preventDefault(); attAdd(fs); } });
    document.addEventListener('phrx', rxChip);
    p.querySelector('#phai-vx').onclick = function () { voiceEnd(false); };
    p.querySelector('#phai-vp').onclick = voicePause;
    p.querySelector('#phai-vs').onclick = function () { voiceEnd(true); };
    p.querySelector('#phai-set').onclick = settings;
    var qbb = el('button', { type: 'button', class: 'b', id: 'phai-qb', title: 'টাইপ করে দ্রুত বিল', style: 'background:#0f766e;color:#fff;border:0;padding:3px 10px;margin-right:6px;font-size:13px' }, '⌨️ টাইপ করে বিল');
    var setb = p.querySelector('#phai-set'); setb.parentNode.insertBefore(qbb, setb); qbb.onclick = quickBill;
    p.querySelector('#phai-use').style.cursor = 'pointer'; p.querySelector('#phai-use').onclick = settings;
    p.querySelector('#phai-side').onclick = function () { var r = !document.body.classList.contains('phai-r'); document.body.classList.toggle('phai-r', r); try { localStorage.setItem('phai-side', r ? 'r' : 'l'); } catch (e) {} };
    try { if (localStorage.getItem('phai-side') === 'r') document.body.classList.add('phai-r'); } catch (e) {}
  }
  function bd() { return document.getElementById('phai-bd'); }
  function add(html) { var d = el('div', null, html); bd().appendChild(d); bd().scrollTop = 1e9; return d; }
  function meter(used, cap) {
    if (VQ) return meterV(VQ);
    var pct = cap ? Math.min(100, used / cap * 100) : 0;
    document.getElementById('phai-mt').style.width = pct + '%';
    document.getElementById('phai-mt').style.background = pct >= 80 ? '#c81e1e' : '#0f766e';
    document.getElementById('phai-use').textContent = '· এই মাসে ' + Math.round(pct) + '% ব্যবহার';
  }
  /* voice minutes of the shop's plan: Basic 300, Premium 900, Custom as set by AuraScale, plus minutes bought */
  var VQ = null;
  function vNums(v) { var allow = (Number(v.free_min) || 0) + (Number(v.topup_min) || 0), usedM = (Number(v.used_sec) || 0) / 60; return { allow: allow, used: usedM, left: Math.max(0, allow - usedM) }; }
  function meterV(v) {
    VQ = v; var n = vNums(v), pct = n.allow ? Math.min(100, n.used / n.allow * 100) : 100;
    document.getElementById('phai-mt').style.width = pct + '%';
    document.getElementById('phai-mt').style.background = pct >= 80 ? '#c81e1e' : '#0f766e';
    document.getElementById('phai-use').textContent = (v.plan_name || 'Basic') + ' · ভয়েস ' + Math.floor(n.used) + '/' + n.allow + ' মিনিট';
    var mic = document.getElementById('phai-mic'); if (mic) { mic.style.opacity = n.left <= 0 ? '.45' : '1'; mic.title = n.left <= 0 ? 'এই মাসের ভয়েস মিনিট শেষ' : 'বলুন'; }
  }
  function voiceLocked() { return VQ && vNums(VQ).left <= 0; }
  function lockCard() {
    var v = VQ || {}, rate = Number(v.extra_rate) || 1, gst = Number(v.gst_pct) || 18, mins = 60, amt = Math.round(mins * rate * (1 + gst / 100) * 100) / 100;
    var shop = (window.DEPT && DEPT.clinic && DEPT.clinic.name) || '';
    var upi = 'upi://pay?pa=8017465987-3@ybl&pn=AuraScale&am=' + amt.toFixed(2) + '&cu=INR&tn=' + encodeURIComponent('Voice ' + mins + ' min ' + shop).slice(0, 80);
    var wa = 'https://wa.me/918017465987?text=' + encodeURIComponent('AuraScale: ' + shop + ' - ' + mins + ' voice minutes kinechi, ₹' + amt + ' UPI te dilam. UTR: ');
    add('<div class="card"><h4>এই মাসের ভয়েস মিনিট শেষ (' + esc(v.plan_name || 'Basic') + ', ' + (Number(v.free_min) || 0) + ' মিনিট)</h4>'
      + '<div>লিখে প্রশ্ন আর অ্যাপের বাকি সব আগের মতোই চলবে। ভয়েস আবার চালু করতে:</div>'
      + '<div class="row"><a class="b" style="text-decoration:none;border-radius:10px;padding:8px 12px;background:#0f766e;color:#fff;font:600 13px system-ui" href="' + upi + '">' + mins + ' মিনিট কিনুন · ₹' + amt + '</a>'
      + '<a class="b" style="text-decoration:none;border-radius:10px;padding:8px 12px;background:#f0f4f8;color:#1f2933;font:600 13px system-ui" href="' + wa + '" target="_blank" rel="noopener">পেমেন্টের পর জানান</a></div>'
      + '<div class="tiny" style="margin-top:6px">বাড়তি ভয়েস ₹' + rate + '/মিনিট + ' + gst + '% GST। পেমেন্টের পর AuraScale মিনিট যোগ করে দেবে। বেশি লাগলে Premium প্ল্যান (৯০০ মিনিট) নিন: ওপরের মেনু → Subscription &amp; plans।</div></div>');
  }
  async function status() {
    try { var r = await _supa.rpc('ph_ai_status', { p_clinic: _clinicId }); if (!r.error && r.data) { if (r.data.voice) meterV(r.data.voice); else meter(Number(r.data.used_paise), Number(r.data.cap_paise)); recent(r.data.history || []); } } catch (e) {}
  }
  /* the shop's own recent commands as one-tap buttons: tapping sends the words as text (no voice minutes) */
  function recent(hist) {
    var ex = document.getElementById('phai-ex'); if (!ex) return;
    var old = document.getElementById('phai-recent'); if (old) old.remove();
    var seen = {}, list = [];
    EX.forEach(function (t) { seen[t.toLowerCase()] = 1; });
    (hist || []).forEach(function (h) {
      var t = String(h.transcript || '').trim(); if (!t || h.status !== 'ok' || t.length > 90) return;
      var k = t.toLowerCase(); if (seen[k]) return; seen[k] = 1; if (list.length < 8) list.push(t);
    });
    if (!list.length) return;
    var box = el('div', { id: 'phai-recent', style: 'margin-top:8px' }, '<div class="tiny" style="color:#52606d;margin-bottom:4px">আপনার আগের কমান্ড (চাপলে আবার যাবে, ভয়েস মিনিট লাগবে না):</div>');
    var row = el('div', { class: 'ex' }); box.appendChild(row);
    list.forEach(function (t) { var b = el('button', { type: 'button', title: t }, esc(t.length > 40 ? t.slice(0, 38) + '…' : t)); b.onclick = function () { ask({ text: t }, t); }; row.appendChild(b); });
    ex.parentNode.insertBefore(box, ex.nextSibling);
  }
  function send() { acHide(); var i = document.getElementById('phai-in'), t = i.value.trim(); if (ATT.length) { i.value = ''; grow(); attSend(t); return; } if (!t) return; i.value = ''; grow(); ask({ text: t }, t); }
  /* ---------- v20: 📎 photos / PDF in the chat, like any chat app: take a photo, or choose from photos / files.
     A distributor's bill is read by the same bill reader as Add stock, shown here, and opens the same check screen
     ("Add checked lines to stock"), so nothing goes into stock without one look and one tap. ---------- */
  var ATT = [];
  function attMenu() {
    var m = document.getElementById('phai-am');
    if (!m) {
      m = el('div', { id: 'phai-am' });
      m.innerHTML = '<button type="button" data-k="cam"><span style="font-size:20px">📷</span><span>ছবি তুলুন<small>ক্যামেরা খুলবে</small></span></button>'
        + '<button type="button" data-k="pick"><span style="font-size:20px">🖼️</span><span>ছবি বা ফাইল থেকে বাছুন<small>গ্যালারি, একসঙ্গে কয়েকটা ছবি বা PDF</small></span></button>'
        + '<button type="button" data-k="rx"><span style="font-size:20px">🧾</span><span>প্রেসক্রিপশনের ছবি<small>পরের বিলের PDF-এর প্রথম পাতায় যাবে</small></span></button>';
      var ft = document.getElementById('phai-ft'); ft.insertBefore(m, ft.firstChild);
      [].forEach.call(m.querySelectorAll('button'), function (b) { b.onclick = function () {
        m.classList.remove('on'); var k = b.getAttribute('data-k');
        if (k === 'rx') return rxTake();
        var f = document.createElement('input'); f.type = 'file';
        if (k === 'cam') { f.accept = 'image/*'; f.setAttribute('capture', 'environment'); } else { f.accept = 'image/*,application/pdf,.pdf'; f.multiple = true; }
        f.onchange = function () { if (f.files && f.files.length) attAdd([].slice.call(f.files)); };
        f.click();
      }; });
    }
    m.classList.toggle('on');
  }
  function attAdd(files) {
    var max = (window.AuraPages && AuraPages.MAX) || 10;
    files.forEach(function (f) { if (ATT.length < max) ATT.push(f); });
    attPaint(); var t = inp(); if (t) t.focus();
  }
  function attPaint() {
    var a = document.getElementById('phai-att');
    if (!a) { a = el('div', { id: 'phai-att' }); var ft = document.getElementById('phai-ft'); ft.insertBefore(a, ft.querySelector('.r1')); }
    a.classList.toggle('on', ATT.length > 0);
    a.innerHTML = ATT.map(function (f, i) { var isImg = /^image\//.test(f.type); return '<div class="th">' + (isImg ? '<img alt="" src="' + URL.createObjectURL(f) + '">' : 'PDF') + '<button type="button" data-i="' + i + '" aria-label="সরান">✕</button></div>'; }).join('')
      + (ATT.length ? '<div class="tip">লিখুন কী করবেন, যেমন "স্টকে যোগ করো", তারপর ↑ চাপুন।</div>' : '');
    [].forEach.call(a.querySelectorAll('.th button'), function (b) { b.onclick = function () { ATT.splice(+b.getAttribute('data-i'), 1); attPaint(); }; });
  }
  function attSend(text) {
    var files = ATT.slice(); ATT = []; attPaint();
    var th = files.map(function (f) { return /^image\//.test(f.type) ? '<img alt="" src="' + URL.createObjectURL(f) + '">' : '<span class="tiny">📄 ' + esc(f.name) + '</span>'; }).join('');
    add('<div class="q"><div class="qi">' + th + '</div>' + esc(text || '') + '</div>');
    histAdd('u', (text || '') + ' [' + files.length + 'টা ছবি/ফাইল]');
    var box = add('<div class="a"></div>');
    var isRx = /প্রেসক্রিপশন|prescription|\brx\b|ডাক্তারের/i.test(text || '');
    var isBill = /স্টক|stock|যোগ|add|ঢোকা|তোল|বিল|bill|মাল|purchase|ডিস্ট্রি|distrib|এজেন্সি|agency|invoice|পারচেজ/i.test(text || '');
    if (isRx && !isBill) return rxFrom(files, box);
    if (isBill) return billScan(files, box);
    box.innerHTML = '<div class="card"><h4>ছবিটা দিয়ে কী করব?</h4><div class="row"><button type="button" data-k="b">📦 স্টকে যোগ (ডিস্ট্রিবিউটরের বিল)</button><button type="button" class="no" data-k="r">🧾 প্রেসক্রিপশন (বিলের সঙ্গে রাখুন)</button></div></div>';
    [].forEach.call(box.querySelectorAll('button'), function (b) { b.onclick = function () { b.parentNode.innerHTML = ''; if (b.getAttribute('data-k') === 'b') billScan(files, box); else rxFrom(files, box); }; });
  }
  async function rxFrom(files, box) {
    var f = files.filter(function (x) { return /^image\//.test(x.type); })[0];
    if (!f || !window.PHRX) { box.innerHTML = '<div class="a er">প্রেসক্রিপশনের জন্য একটা ছবি লাগবে।</div>'; return; }
    try { PHRX.set(await PHRX.shrink(f)); box.innerHTML = '<div class="a">প্রেসক্রিপশনের ছবি রাখা হলো। পরের বিলের PDF-এর প্রথম পাতায় যাবে।</div>'; } catch (e) { box.innerHTML = '<div class="a er">ছবিটা খোলা গেল না, আবার দিন।</div>'; }
  }
  async function billScan(files, box) {
    if (!window.AuraPages || typeof window.scanReview !== 'function') { box.innerHTML = '<div class="a er">বিল পড়ার অংশ লোড হয়নি। Ctrl+Shift+R দিন।</div>'; return; }
    S.busy = true;
    try {
      box.innerHTML = '<div class="a">ছবি তৈরি করছি…</div>';
      var tp = await AuraPages.toPages(files, AuraPages.MAX || 10), pages = tp.pages || [];
      if (!pages.length) { box.innerHTML = '<div class="a er">' + esc((tp.notes || []).join(' ') || 'কোনো ছবি বা PDF পাতা পাওয়া গেল না।') + '</div>'; return; }
      var st = pages.map(function () { return '…'; });
      var paint = function () { box.innerHTML = '<div class="a">বিল পড়ছি (২০–৪০ সেকেন্ড লাগে)… ' + st.map(function (x, i) { return 'পাতা ' + (i + 1) + ': ' + x; }).join(' · ') + '</div>'; };
      paint();
      var d = await AuraPages.readBill(pages, null, function (i, s2, info) { st[i] = s2 === 'ok' ? '✓ ' + info + ' লাইন' : s2 === 'bad' ? '⚠' : '…'; paint(); });
      if (!d || !d.ok) { box.innerHTML = '<div class="a er">' + esc((d && d.message) || 'বিলটা পড়া গেল না। সোজা করে, আলোয়, কাছ থেকে ছবি তুলুন।') + '</div>'; return; }
      if (!d.lines || !d.lines.length) { box.innerHTML = '<div class="a er">এই ছবিতে কোনো ওষুধের লাইন পাওয়া গেল না।</div>'; return; }
      if (d.name_list_only) { box.innerHTML = '<div class="a er">এটা স্টকের বিল মনে হচ্ছে না: বেশিরভাগ লাইনে ব্যাচ, মেয়াদ, MRP নেই। ডিস্ট্রিবিউটরের ছাপা বিলের ছবি দিন।</div>'; return; }
      var tot = d.bill_total != null ? money(Number(d.bill_total)) : '';
      var rows = d.lines.slice(0, 15).map(function (l) { return '<div class="it"><span>' + esc(l.name || '') + '</span><span>' + esc([l.batch, l.expiry, l.qty != null ? '× ' + l.qty : ''].filter(Boolean).join(' · ')) + '</span></div>'; }).join('');
      box.innerHTML = '<div class="card"><h4>📦 ' + esc(d.supplier || 'ডিস্ট্রিবিউটর') + (d.invoice_no ? ' · বিল ' + esc(d.invoice_no) : '') + (d.invoice_date ? ' · ' + esc(d.invoice_date) : '') + '</h4>'
        + '<div>' + d.lines.length + 'টা লাইন পড়া হয়েছে' + (tot ? ' · বিলের মোট ' + tot : '') + (d.page_errors && d.page_errors.length ? ' · <span class="er">' + d.page_errors.length + 'টা পাতা পড়া যায়নি</span>' : '') + '</div>'
        + '<div style="margin-top:6px">' + rows + (d.lines.length > 15 ? '<div class="tiny">আরও ' + (d.lines.length - 15) + 'টা লাইন…</div>' : '') + '</div>'
        + '<div class="tiny" style="margin-top:6px">পরের পাতায় সব লাইন মিলিয়ে নিন (নাম, ব্যাচ, মেয়াদ, MRP, পরিমাণ), তারপর নিচে "Add checked lines to stock" চাপুন। তখনই স্টকে যোগ হবে।</div>'
        + '<div class="row"><button type="button" data-k="go">✓ মিলিয়ে স্টকে যোগ করুন</button></div></div>';
      box.querySelector('[data-k="go"]').onclick = function () {
        try { window.PH_PAGES = pages; } catch (e) {}
        S.open = false; var pp = document.getElementById('phai'); if (pp) pp.classList.remove('on'); lockPage();
        window.scanReview(d);
      };
      histAdd('a', 'বিলের ছবি পড়া হয়েছে: ' + (d.supplier || '') + ', ' + d.lines.length + ' লাইন। স্টকে যোগের আগে মিলিয়ে দেখার স্ক্রিন খোলা হচ্ছে।');
    } catch (e) { box.innerHTML = '<div class="a er">' + esc('বিল পড়া গেল না: ' + (e && e.message || e)) + '</div>'; }
    finally { S.busy = false; bd().scrollTop = 1e9; }
  }
  /* list answers: print (Save as PDF) or Excel (CSV) */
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
  var AC = { L: [], hi: -1, t: null, n: 0, cut: 0 };
  function acEl() { var e = document.getElementById('phai-ac'); if (!e) { e = el('div', { id: 'phai-ac' }); var ft = document.getElementById('phai-ft'); ft.insertBefore(e, ft.firstChild); } return e; }
  function acHide() { var e = document.getElementById('phai-ac'); if (e) { e.innerHTML = ''; e.style.display = 'none'; } AC.L = []; AC.hi = -1; }
  function acSoon() { AC.nav = false; clearTimeout(AC.t); AC.t = setTimeout(acRun, 180); }
  async function acRun() {
    var v = inp().value, seg = v.split(/[,،।\n]/).pop(), words = seg.trim().split(/\s+/).filter(Boolean), my = ++AC.n;
    if (!words.length || (typeof V !== 'undefined' && V)) return acHide();
    var last = words[words.length - 1], two = words.slice(-2).join(' '), items = [];
    if (/^[a-z][a-z0-9.\-]{1,}$/i.test(last)) {
      var q = words.length > 1 && medFind(two).length ? two : last;
      medFind(q).slice(0, 6).forEach(function (m) { items.push({ k: 'm', m: m, q: q, cut: q === two ? 2 : 1 }); });
    }
    /* v20: a name typed in the middle of a sentence ("bill jam…") is found too: first the last two words, then the last word alone;
       customers without a mobile number and names typed in Bengali letters are found as well */
    var NW = /^[a-z\u0980-\u09ff]{2,}$/i, cq = null, byPh = /^\d{3,10}$/.test(last), tries = [];
    if (byPh) tries = [last]; else if (NW.test(last)) { if (words.length > 1 && NW.test(words[words.length - 2])) tries.push(two); tries.push(last); }
    for (var ti = 0; ti < tries.length; ti++) {
      cq = tries[ti]; var got = 0;
      try {
        var first = byPh ? cq : cq.split(' ')[0];
        var r = _supa.from('ph_sales').select('patient_name,patient_phone,created_at').eq('clinic_id', _clinicId).eq('cancelled', false);
        r = byPh ? r.like('patient_phone', '%' + first + '%') : r.ilike('patient_name', '%' + first.replace(/[%_]/g, '') + '%');
        var d = await r.order('created_at', { ascending: false }).limit(120);
        if (my !== AC.n) return;
        var seen = {}, toks = byPh ? [] : cq.toLowerCase().split(' ');
        ((d && d.data) || []).forEach(function (x) {
          var ph = String(x.patient_phone || '').replace(/\D/g, '').slice(-10), nm = String(x.patient_name || '').toLowerCase().trim();
          var okPh = /^[6-9]\d{9}$/.test(ph), key = okPh ? ph : 'n:' + nm;
          if ((!okPh && (byPh || !nm)) || seen[key]) return;
          if (!byPh && !toks.every(function (t) { return nm.split(/\s+/).some(function (w) { return w.indexOf(t) === 0; }); })) return;
          seen[key] = 1; got++; items.push({ k: 'c', n: x.patient_name, p: okPh ? ph : '', at: x.created_at, q: cq, cut: byPh ? 1 : cq.split(' ').length });
        });
      } catch (e) {}
      if (got) break;
    }
    if (my !== AC.n) return;
    /* new customer: a full 10-digit mobile that this shop has never billed -> offer to start the bill with it */
    if (byPh && /^[6-9]\d{9}$/.test(last) && !items.some(function (i) { return i.k === 'c'; })) {
      var nm = [], k = words.length - 2;
      while (k >= 0 && nm.length < 4 && /^[a-z\u0980-\u09ff.]+$/i.test(words[k])) { nm.unshift(words[k]); k--; }
      items.push({ k: 'c', fresh: true, n: nm.join(' '), p: last, q: last, cut: 1 + nm.length });
    }
    var cs = items.filter(function (i) { return i.k === 'c'; }).slice(0, 5), ms = items.filter(function (i) { return i.k === 'm'; });
    AC.L = cs.concat(ms); AC.hi = AC.L.length ? 0 : -1;
    var e = acEl(); if (!AC.L.length) return acHide();
    var h = '';
    if (cs.length) h += '<div class="gh">কাস্টমার</div>' + cs.map(function (i, k) { if (i.fresh) return '<div class="sg" data-i="' + k + '"><div class="ph">➕</div><div class="t"><b>নতুন কাস্টমার' + (i.n ? ': ' + esc(i.n) : '') + '</b><small>' + esc(i.p) + ' · এই নম্বরে আগে বিল হয়নি, বিল শুরু করুন</small></div></div>'; return '<div class="sg" data-i="' + k + '"><div class="ph">👤</div><div class="t"><b>' + (byPh ? esc(i.n) : hl(i.n, i.q.split(' ')[0])) + '</b><small>' + (!i.p ? 'নম্বর নেই' : (byPh ? hl(i.p, i.q) : esc(i.p))) + ' · শেষ বিল ' + new Date(i.at).toLocaleDateString('bn-IN', { day: 'numeric', month: 'short' }) + '</small></div></div>'; }).join('');
    if (ms.length) h += '<div class="gh">ওষুধ</div>' + ms.map(function (i, k) { var m = i.m, st = Number(m.stock || 0); return '<div class="sg" data-i="' + (cs.length + k) + '"><div class="ph">' + medPic(m) + '</div><div class="t"><b>' + hl(m.name, i.q) + '</b><small>' + (m.composition ? esc(m.composition) + ' · ' : '') + 'স্টক ' + (st > 0 ? esc(human(m, st)) : '<span style="color:#c81e1e">নেই</span>') + '</small></div></div>'; }).join('');
    h += '<div class="tip">চাপুন, অথবা ↑↓ দিয়ে বেছে Enter · Esc বন্ধ</div>';
    e.innerHTML = h; e.style.display = 'block';
    [].forEach.call(e.querySelectorAll('.sg'), function (x) { x.onmousedown = function (ev) { ev.preventDefault(); acPick(+x.getAttribute('data-i')); }; });
    acMark();
  }
  function acMark() { var e = document.getElementById('phai-ac'); if (!e) return; [].forEach.call(e.querySelectorAll('.sg'), function (x) { x.classList.toggle('hi', +x.getAttribute('data-i') === AC.hi); }); }
  function acKey(e) {
    if (!AC.L.length) return false;
    if (e.key === 'ArrowDown') { e.preventDefault(); AC.nav = true; AC.hi = Math.min(AC.L.length - 1, AC.hi + 1); acMark(); return true; }
    if (e.key === 'ArrowUp') { e.preventDefault(); AC.nav = true; AC.hi = Math.max(0, AC.hi - 1); acMark(); return true; }
    if (e.key === 'Tab' && AC.hi >= 0) { e.preventDefault(); acPick(AC.hi); return true; }
    if (e.key === 'Enter' && !e.shiftKey && AC.hi >= 0) {
      var words = inp().value.trim().split(/\s+/).filter(Boolean).length;
      if (AC.nav || words <= 2) { e.preventDefault(); acPick(AC.hi); return true; }
      acHide(); return false;   /* a longer sentence goes to the assistant, like a normal chat */
    }
    if (e.key === 'Escape') { acHide(); return true; }
    return false;
  }
  function acPick(i) {
    var it = AC.L[i]; if (!it) return;
    var t = inp(), v = t.value, parts = v.replace(/\s+$/, '').split(/(\s+)/), n = it.cut;
    while (n > 0 && parts.length) { var x = parts.pop(); if (/\S/.test(x)) n--; }
    t.value = parts.join('').replace(/\s+$/, ''); if (t.value) t.value += ' '; grow();
    acHide();
    if (it.k === 'c') quickBill({ cust: { n: it.n, p: it.p }, keepFocus: true });
    else quickBill({ med: it.m, keepFocus: true });
    if (!t.value.trim()) t.value = '';
    t.focus();
  }
  async function ask(body, shown) {
    if (S.busy) return;
    S.lastVoice = !!(body.audio_base64 || body.voice_text);
    if (PENDPH && body.text) { var pv = parsePhone(body.text); if (pv) { add('<div class="q">' + esc(shown || body.text) + '</div>'); if (!gotPhone(pv)) add('<div class="a">এই নম্বর মিলল না। পুরো ১০ সংখ্যার নম্বর বলুন।</div>'); return; } }
    if (PEND && body.text) { var dd = parseDays(body.text); if (dd !== null) { add('<div class="q">' + esc(shown || body.text) + '</div>'); gotDays(dd); return; } }
    S.busy = true;
    if (shown) add('<div class="q">' + esc(shown) + '</div>');
    var w = add('<div class="a">…</div>');
    try {
      body.clinic_id = _clinicId;
      try { if (!SUPN) SUPN = (await supList()).map(function (s) { return s.name; }); body.suppliers = SUPN.slice(0, 80); } catch (e) {}
      if (LASTI) body.prev_intent = LASTI;
      if (!HIST.length) histLoad(); if (HIST.length) body.history = HIST.slice(-10);
      if (body.audio_base64) body.keyterms = keyterms();
      var r = await _supa.functions.invoke('ph-assistant', { body: body });
      var d = r.data; if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = null; } }
      if (!d || !d.ok) {
        if (d && d.reason === 'voice_limit') { if (d.voice) meterV(d.voice); w.remove(); lockCard(); return; }
        var why = d && d.reason, msg = { monthly_limit: 'এই মাসের AI ব্যবহারের সীমা শেষ। অ্যাপের বাকি সব আগের মতো চলবে; পরের মাসে আবার চালু হবে।', sarvam_key_not_set: 'AI এখনও চালু হয়নি (সার্ভারে key বসানো বাকি)।', stt_failed: 'কথাটা বোঝা গেল না। আবার একটু স্পষ্ট করে বলুন।', audio_too_long: '৩০ সেকেন্ডের মধ্যে বলুন।', not_allowed: 'এই দোকানের AI ব্যবহারের অনুমতি নেই।' }[why] || 'এখন উত্তর দেওয়া গেল না। একটু পরে আবার চেষ্টা করুন।';
        w.innerHTML = '<div class="a er">' + esc(msg) + '</div>'; return;
      }
      if (!shown && d.transcript) w.insertAdjacentHTML('beforebegin', '<div class="q">🎤 ' + esc(d.transcript) + '</div>');
      if (PENDPH) { var pv2 = parsePhone(d.transcript || '') || (d.parsed && d.parsed.phone && /^[6-9]\d{9}$/.test(d.parsed.phone) ? d.parsed.phone : null); if (pv2 && gotPhone(pv2)) { w.remove(); if (d.voice) meterV(d.voice); return; } }
      if (PEND) { var d2 = parseDays(d.transcript || ''); if (d2 === null && d.intent === 'refill' && d.parsed && d.parsed.days && !d.parsed.customer && !d.parsed.phone) d2 = d.parsed.days; if (d2 !== null) { w.remove(); if (d.voice) meterV(d.voice); gotDays(d2); return; } PEND.card.insertAdjacentHTML('beforeend', '<div class="tiny">নতুন কমান্ড এসেছে, রিফিলের প্রশ্ন বাদ।</div>'); PEND = null; }
      if (d.voice) meterV(d.voice); else meter(Number(d.used_paise), Number(d.cap_paise)); LASTI = d.intent || ''; if (d.intent === 'patients') { if (d.list_range) LASTLIST = d.list_range; else { var mm = String(d.answer || '').match(/\((\d{4}-\d{2}-\d{2})(?:\s*[–-]\s*(\d{4}-\d{2}-\d{2}))?\)/); LASTLIST = mm ? { f: mm[1], t: mm[2] || mm[1], label: String(d.answer).split(':')[0] } : { f: null, t: null, label: 'এখন পর্যন্ত যাঁরা কিনেছেন' }; } }
      histAdd('u', shown || body.text || d.transcript || '');
      histAdd('a', d.parsed && ACT[d.intent] ? histSum(d.intent, d.parsed) : (d.answer || '') + (d.items && d.items.length ? ' ' + d.items.slice(0, 8).map(function (x) { return x.name + ': ' + x.detail; }).join('; ') : ''));
      if (d.parsed && ACT[d.intent]) { w.innerHTML = ''; try { d.parsed._said = d.transcript || ''; await ACT[d.intent](d.parsed, w); } catch (e) { w.innerHTML = '<div class="a er">' + esc('এটা করা গেল না: ' + (e && e.message || e)) + '</div>'; } return; }
      w.innerHTML = '<div class="a">' + esc(d.answer) + (d.items && d.items.length ? '<div style="margin-top:6px">' + d.items.map(function (x) { return '<div class="it"><span>' + esc(x.name) + '</span><span>' + esc(x.detail) + '</span></div>'; }).join('') + '</div>' : '') + '</div>';
      listTools(w, d.answer || 'AuraScale', d.items);
      meter(Number(d.used_paise), Number(d.cap_paise));
    } catch (e) { w.innerHTML = '<div class="a er">এখন উত্তর দেওয়া গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।</div>'; }
    finally { S.busy = false; bd().scrollTop = 1e9; }
  }
  /* ---------- voice: like a chat app. Tap 🎤, words appear while you speak, ✕ cancels, ⏸ pauses, ↑ sends.
     Live words come from the browser's own speech recognition (Chrome / Edge, Bengali); they can be corrected
     in the box before sending and cost no Sarvam minutes. Where the browser cannot do that, the recording is
     sent to Sarvam speech-to-text instead (30 seconds at most). ---------- */
  var SRC = window.SpeechRecognition || window.webkitSpeechRecognition;
  var V = null;
  function inp() { return document.getElementById('phai-in'); }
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
    document.getElementById('phai-ft').classList.add('voice'); inp().value = ''; inp().placeholder = 'বলুন… কথাগুলো এখানে উঠবে';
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
      document.getElementById('phai-tm').textContent = fmt(ms);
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
    var c = document.getElementById('phai-wave'); if (!c) return; var g = c.getContext('2d');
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
    if (!V) return; var b = document.getElementById('phai-vp');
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
    document.getElementById('phai-ft').classList.remove('voice'); inp().placeholder = 'যেমন: কোন ওষুধ কম আছে?';
    var b = document.getElementById('phai-vp'); b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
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
  /* settings: owner turns on "do it straight away" for this shop on this device */
  function settings() {
    var old = document.getElementById('phai-setbox'); if (old) { old.remove(); return; }
    var owner = window.DEPT && DEPT.role === 'owner', on = autoOn();
    var box = el('div', { class: 'set', id: 'phai-setbox' }, '<b>সেটিং</b><label style="margin-top:6px"><input type="checkbox" id="phai-auto"' + (on ? ' checked' : '') + (owner ? '' : ' disabled') + '/> <span><b>সরাসরি মোড:</b> কমান্ড দিলেই অর্ডার পাঠানো, কার্টে বসানো, ডিসকাউন্ট আর রিফিল নিজে থেকে হয়ে যাবে, আলাদা বোতাম টিপতে হবে না।<br><span class="tiny">নাম পরিষ্কার না বুঝলে, একই নামে কয়েকজন থাকলে, বা নাম ছাড়া "কম স্টকের অর্ডার" বললে তখনও জিজ্ঞেস করবে। শুধু এই ফোন/কম্পিউটারে চালু হবে।' + (owner ? '' : ' শুধু মালিক চালু করতে পারবেন।') + '</span></span></label>');
    if (VQ) { var n = vNums(VQ), extra = (Number(VQ.topup_min) || 0) * (Number(VQ.extra_rate) || 0);
      box.insertAdjacentHTML('afterbegin', '<b>প্ল্যান আর ভয়েস (এই মাস)</b><div class="it"><span>প্ল্যান</span><span>' + esc(VQ.plan_name || 'Basic') + '</span></div>'
        + '<div class="it"><span>মাসে ফ্রি ভয়েস</span><span>' + (Number(VQ.free_min) || 0) + ' মিনিট</span></div>'
        + '<div class="it"><span>ব্যবহার হয়েছে</span><span>' + Math.floor(n.used) + ' মিনিট</span></div>'
        + '<div class="it"><span>বাকি</span><span>' + Math.floor(n.left) + ' মিনিট</span></div>'
        + (VQ.topup_min ? '<div class="it"><span>বাড়তি কেনা</span><span>' + VQ.topup_min + ' মিনিট · ₹' + extra.toFixed(2) + ' + GST</span></div>' : '')
        + '<div class="it"><span>বাড়তি ভয়েসের দাম</span><span>₹' + (Number(VQ.extra_rate) || 0) + '/মিনিট + GST</span></div>'
        + '<div style="height:8px;background:#eef2f6;border-radius:6px;margin:8px 0 10px"><i style="display:block;height:8px;border-radius:6px;width:' + (n.allow ? Math.min(100, n.used / n.allow * 100) : 100) + '%;background:' + (n.left / Math.max(1, n.allow) < 0.2 ? '#c81e1e' : '#0f766e') + '"></i></div>'); }
    var dv = refMode();
    box.insertAdjacentHTML('beforeend', '<label style="margin-top:8px;display:block"><b>বিলের সময় রিফিলের দিন না বললে:</b> <select id="phai-refill"' + (owner ? '' : ' disabled') + '><option value="ask"' + (dv === 'ask' ? ' selected' : '') + '>জিজ্ঞেস করবে</option><option value="0"' + (dv === '0' ? ' selected' : '') + '>রিমাইন্ডার ছাড়াই পাঠাবে</option>' + RD.map(function (d) { return '<option value="' + d + '"' + (String(d) === dv ? ' selected' : '') + '>সবসময় ' + d + ' দিন</option>'; }).join('') + '</select><br><span class="tiny">নাম আর নম্বর বললেই বিল সেভ হয়ে কাস্টমারের WhatsApp-এ যাবে। "৯০ দিন পরে রিফিল" বলে দিলে সেটাই বসবে, আর কিছু জিজ্ঞেস করবে না।</span></label>');
    bd().insertBefore(box, bd().firstChild);
    var rs = box.querySelector('#phai-refill'); rs.onchange = function () { try { localStorage.setItem('phai-refill-' + _clinicId, rs.value); } catch (e) {} add('<div class="a ok">' + (rs.value === 'ask' ? 'দিন না বললে জিজ্ঞেস করবে।' : Number(rs.value) ? 'দিন না বললে ' + rs.value + ' দিন পরে রিফিল বসবে।' : 'দিন না বললে রিমাইন্ডার ছাড়াই বিল যাবে।') + '</div>'); };
    var cb = box.querySelector('#phai-auto'); cb.onchange = function () { try { localStorage.setItem('phai-auto-' + _clinicId, cb.checked ? '1' : '0'); } catch (e) {} add('<div class="a ok">' + (cb.checked ? '⚡ সরাসরি মোড চালু।' : 'সরাসরি মোড বন্ধ। প্রতিটা কাজের আগে জিজ্ঞেস করবে।') + '</div>'); };
  }
  /* ---------- step 2: actions. Each one shows a preview; nothing happens until Yes. ---------- */
  function has(f) { return typeof window[f] === 'function'; }
  /* names the recogniser should expect: distributors, medicines in the cart, then medicines in stock */
  function keyterms() {
    var seen = {}, out = [];
    function put(n) { n = String(n || '').trim(); var k = n.toLowerCase(); if (n && !seen[k] && out.length < 100) { seen[k] = 1; out.push(n); } }
    (SUPN || []).slice(0, 20).forEach(put);
    (window.CART || []).forEach(function (c) { var m = window.MEDMAP && MEDMAP[c.medicine_id]; if (m) put(m.name); });
    (window.MEDS || []).filter(function (m) { return m.is_active !== false && Number(m.stock) > 0; }).forEach(function (m) { put(m.name); });
    return out;
  }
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
  /* auto mode (Settings in the panel): a clear, single action runs at once; anything unclear still asks */
  /* refill reminder on the bill: the days said by voice win, else the shop's default from Settings */
  var RD = [5, 7, 10, 15, 30, 60, 90];
  function refMode() { try { var v = localStorage.getItem('phai-refill-' + _clinicId); return v == null || v === '' ? 'ask' : v; } catch (e) { return 'ask'; } }
  function refDef() { return Number(refMode()) || 0; }
  /* "5 din", "৯০ দিন", "এক মাস", "no reminder" -> days (0 = no reminder), null if it is not an answer about days */
  function parseDays(t) {
    t = String(t || '').toLowerCase().replace(/[০-৯]/g, function (c) { return '০১২৩৪৫৬৭৮৯'.indexOf(c); }).trim();
    if (!t) return null;
    if (/^(না|নাহ|no|nah|none|skip)\b|লাগবে না|দরকার নেই|দিও না|দিবেন না|রিমাইন্ডার ছাড়া|ছাড়াই|without|no reminder/.test(t)) return 0;
    var W = { 'এক': 1, 'দুই': 2, 'দু': 2, 'তিন': 3, 'পাঁচ': 5, 'সাত': 7, 'দশ': 10, 'পনেরো': 15, 'পনের': 15, 'কুড়ি': 20, 'বিশ': 20, 'তিরিশ': 30, 'ত্রিশ': 30, 'ষাট': 60, 'নব্বই': 90, 'one': 1, 'two': 2, 'three': 3, 'five': 5, 'seven': 7, 'ten': 10, 'fifteen': 15, 'thirty': 30, 'sixty': 60, 'ninety': 90 };
    var m = t.match(/(\d+)/), n = m ? Number(m[1]) : 0;
    if (!n) Object.keys(W).some(function (k) { if (t.indexOf(k) >= 0) { n = W[k]; return true; } return false; });
    if (!n) return null;
    if (/মাস|month/.test(t) && n <= 12) n = n * 30;
    if (t.length > 40) return null;   /* a long sentence is a new command, not an answer */
    return n;
  }
  var PEND = null;   /* a bill waiting for "how many days?" */
  function say(txt) { try { if (!S.lastVoice || !window.speechSynthesis) return; var u = new SpeechSynthesisUtterance(txt); u.lang = 'bn-IN'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} }
  function askRefill(p) {
    var box = add('<div class="card"><h4>রিফিল রিমাইন্ডার কত দিন পরে দেব?</h4><div class="tiny">বোতাম চাপুন, অথবা বলুন / লিখুন যেমন "৫ দিন" বা "৯০ দিন"।</div></div>'), card = box.firstChild, row = el('div', { class: 'row' });
    row.style.flexWrap = 'wrap';
    [0].concat(RD).forEach(function (d) { var b = el('button', { type: 'button', class: d ? '' : 'no' }, d ? d + ' দিন' : 'রিমাইন্ডার নেই'); b.onclick = function () { gotDays(d); }; row.appendChild(b); });
    card.appendChild(row); PEND = { p: p, card: card };
    say('রিফিল রিমাইন্ডার কত দিন পরে দেব?');
  }
  function gotDays(d) {
    if (!PEND) return; var P = PEND; PEND = null;
    var snap = d ? refSnap(d) : 0;
    P.card.innerHTML = '<h4>রিফিল রিমাইন্ডার</h4><div class="ok">' + (snap ? snap + ' দিন পরে' + (snap !== Number(d) ? ' (কাছের ঘর, আপনি বলেছিলেন ' + d + ')' : '') : 'রিমাইন্ডার ছাড়াই') + '</div>';
    var q = Object.assign({}, P.p, { days: snap || null, noRefill: !snap, _asked: true });
    ACT.bill_save(q, add(''));
  }
  function refSnap(d) { d = Number(d) || 0; if (!d) return 0; return RD.reduce(function (a, b) { return Math.abs(b - d) < Math.abs(a - d) ? b : a; }); }
  function refSet(d) { var r = document.getElementById('c-refill'); if (!r) return 0; d = refSnap(d); if (d) r.value = String(d); return Number(r.value) || 0; }
  function waWatch(box) {   /* the bill screen sends the WhatsApp itself; show its result here too */
    var t0 = Date.now();
    (function tick() {
      var e = document.getElementById('done-pdf'), x = e ? e.textContent.trim() : '';
      if (x && !/Sending|Making/.test(x) && /WhatsApp|could not|Not sent/.test(x)) { add('<div class="a' + (/✓/.test(x) ? ' ok' : '') + '">' + esc(x.replace(/^PDF saved\.\s*/, '')) + '</div>'); return; }
      if (Date.now() - t0 < 25000) setTimeout(tick, 700); else add('<div class="a">WhatsApp-এর ফল এখনো আসেনি। বিলের স্ক্রিনে দেখুন।</div>');
    })();
  }
  /* ---------- mobile number: never save a bill to a named customer without one ----------
     Name said without a number: look up this shop's earlier bills for that name.
     One number -> use it. Several -> ask which. None -> ask for it. "নম্বর ছাড়া" saves without WhatsApp. */
  var PENDPH = null;
  function nkey(t) { return String(t || '').toLowerCase().replace(/[^a-zঀ-৿ ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  async function phonesFor(name) {
    var toks = nkey(name).split(' ').filter(function (w) { return w.length >= 3; });
    if (!toks.length) return [];
    var r = await _supa.from('ph_sales').select('patient_name,patient_phone,created_at').eq('clinic_id', _clinicId).eq('cancelled', false)
      .not('patient_phone', 'is', null).ilike('patient_name', '%' + toks[0].replace(/[%_]/g, '') + '%').order('created_at', { ascending: false }).limit(100);
    var seen = {}, out = [];
    (r.data || []).forEach(function (s) {
      var ph = String(s.patient_phone || '').replace(/\D/g, '').slice(-10), nm = nkey(s.patient_name);
      if (!/^[6-9]\d{9}$/.test(ph) || seen[ph]) return;
      var hit = toks.filter(function (w) { return nm.indexOf(w) >= 0; }).length;
      if (hit < Math.min(2, toks.length)) return;
      seen[ph] = 1; out.push({ phone: ph, name: s.patient_name, at: s.created_at });
    });
    return out;
  }
  function parsePhone(t) {
    var d = String(t || '').replace(/[০-৯]/g, function (c) { return '০১২৩৪৫৬৭৮৯'.indexOf(c); });
    if (/নম্বর ছাড়া|নাম্বার ছাড়া|নম্বর নেই|নাম্বার নেই|without number|no number/i.test(d)) return 'none';
    var m = d.replace(/[\s-]/g, '').match(/(?:\+?91)?([6-9]\d{9})/); if (m) return m[1];
    var k = d.replace(/\D/g, ''); return k.length >= 3 && k.length <= 5 ? { tail: k } : null;
  }
  function askPhone(p, list, why) {
    var box = add('<div class="card"><h4>' + why + '</h4><div class="tiny">বোতাম চাপুন, অথবা নম্বর বলুন / লিখুন।</div></div>'), card = box.firstChild, row = el('div', { class: 'row' });
    row.style.flexWrap = 'wrap';
    list.forEach(function (o) { var b = el('button', { type: 'button' }, esc(o.phone) + ' · ' + esc(o.name || '') + ' · ' + new Date(o.at).toLocaleDateString('bn-IN', { day: 'numeric', month: 'short' })); b.onclick = function () { gotPhone(o.phone); }; row.appendChild(b); });
    var no = el('button', { type: 'button', class: 'no' }, 'নম্বর ছাড়া বিল (WhatsApp যাবে না)'); no.onclick = function () { gotPhone('none'); }; row.appendChild(no);
    card.appendChild(row); PENDPH = { p: p, card: card, list: list };
    if (typeof say === 'function') say(list.length > 1 ? 'কোন নম্বরে পাঠাব?' : 'কাস্টমারের মোবাইল নম্বর বলুন।');
  }
  function gotPhone(v) {
    if (!PENDPH) return false; var P = PENDPH;
    if (v && v.tail) { var m = P.list.filter(function (o) { return o.phone.slice(-v.tail.length) === v.tail; }); if (m.length !== 1) return false; v = m[0].phone; }
    PENDPH = null;
    P.card.innerHTML = '<h4>মোবাইল নম্বর</h4><div class="ok">' + (v === 'none' ? 'নম্বর ছাড়া, WhatsApp যাবে না' : esc(v)) + '</div>';
    var q = Object.assign({}, P.p, v === 'none' ? { phone: null, noPhone: true } : { phone: v });
    ACT.bill_customer(q, add(''));
    return true;
  }
  /* ---------- ⌨️ typed quick bill: name → mobile → medicines (suggested while typing) → how to take → discount → refill → save + WhatsApp ---------- */
  function hl(name, q) { var i = String(name).toLowerCase().indexOf(String(q).toLowerCase()); return i < 0 ? esc(name) : esc(name.slice(0, i)) + '<mark>' + esc(name.slice(i, i + q.length)) + '</mark>' + esc(name.slice(i + q.length)); }
  function medPic(m) { var u = m.photo_url || m.image_url || m.photo || m.image || ''; return /^https?:|^data:image/.test(u) ? '<img src="' + esc(u) + '" alt="">' : esc(String(m.name || '?').charAt(0).toUpperCase()); }
  function medFind(q) {
    q = String(q || '').trim().toLowerCase(); if (q.length < 2) return [];
    var L = (window.MEDS || []).filter(function (m) { return m.is_active !== false; }), a = [], b = [];
    L.forEach(function (m) { var n = String(m.name || '').toLowerCase(), c = String(m.composition || '').toLowerCase(); if (n.indexOf(q) === 0) a.push(m); else if (n.indexOf(q) > 0 || c.indexOf(q) >= 0) b.push(m); });
    var out = a.concat(b);
    if (out.length < 3 && has('mBest')) mBest(q, L, 6).forEach(function (o) { if (out.indexOf(o.x) < 0) out.push(o.x); });
    return out.slice(0, 8);
  }
  /* ---------- 📷 photo of the doctor's prescription: only a photo (no reading), goes as page 1 of the bill PDF ---------- */
  function rxTake() {
    if (!window.PHRX) { add('<div class="a er">ছবির অংশ লোড হয়নি। Ctrl+Shift+R দিন।</div>'); return; }
    var f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.setAttribute('capture', 'environment');
    f.onchange = async function () { var x = f.files && f.files[0]; if (!x) return; try { PHRX.set(await PHRX.shrink(x)); } catch (e) { add('<div class="a er">ছবিটা খোলা গেল না, আবার তুলুন।</div>'); } };
    f.click();
  }
  function rxChip(ev) {
    var old = document.getElementById('phai-rx'); if (old) old.remove();
    var u = window.PHRX && PHRX.get();
    if (!u) { if (ev && ev.detail && ev.detail.saved) add('<div class="a ok">প্রেসক্রিপশনের ছবি বিলের সঙ্গে জমা হয়েছে, PDF-এর প্রথম পাতায় যাচ্ছে।</div>'); return; }
    var c = el('div', { id: 'phai-rx', style: 'display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid #99e2d6;background:#e6fffa;border-radius:10px;font-size:13px' }, '<img src="' + u + '" style="width:38px;height:38px;object-fit:cover;border-radius:6px"><span style="flex:1">প্রেসক্রিপশনের ছবি নেওয়া হয়েছে। পরের বিলের সঙ্গে PDF-এর প্রথম পাতায় যাবে।</span><button type="button" class="b" style="background:#fff;color:#c81e1e;border:1px solid #f5c2c2;padding:3px 8px">✕</button>');
    c.querySelector('button').onclick = function () { PHRX.clear(); };
    var ft = document.getElementById('phai-ft'); ft.insertBefore(c, ft.querySelector('.r1'));
  }
  /* phone: while the panel is open the page behind does not scroll, so dragging always moves the panel */
  function lockPage() { var on = !!(document.getElementById('phai') || {}).classList && document.getElementById('phai').classList.contains('on'); document.body.classList.toggle('phai-lock', on && innerWidth < 900); }
  setTimeout(function () { var pp = document.getElementById('phai'); if (pp && window.MutationObserver) new MutationObserver(lockPage).observe(pp, { attributes: true, attributeFilter: ['class'] }); }, 0);
  var QB = null;   /* the open typed bill: { setCust(name, phone), pick(medicine) } */
  function quickBill(o) {
    o = o || {};
    if (!has('cartAdd') || !has('posSave')) { add('<div class="a er">বিলিং অংশ লোড হয়নি। পাতাটা আবার খুলুন।</div>'); return; }
    var old = document.getElementById('phai-qbf'); if (old) { if (QB && o.cust) QB.setCust(o.cust.n, o.cust.p); if (QB && o.med) QB.pick(o.med); if (!o.cust && !o.med) old.scrollIntoView({ block: 'start' }); return; }
    var mode = refMode(), ROWS = [], PAST = {}, payv = 'cash', disc = 0, refv = mode === 'ask' ? null : Number(mode) || 0;
    if (window.PHDOSE && PHDOSE.past) PHDOSE.past().then(function (x) { PAST = x || {}; });
    var w = add('<div class="card qb" id="phai-qbf"><h4>⌨️ টাইপ করে বিল</h4>'
      + '<div class="qg"><div><label>কাস্টমারের নাম</label><input id="qb-n" autocomplete="off" placeholder="নাম লিখুন"></div><div><label>মোবাইল</label><input id="qb-p" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="১০ সংখ্যা"></div></div>'
      + '<div class="sug" id="qb-ns"></div>'
      + '<label>ওষুধ (২–৩ অক্ষর লিখুন, ↑↓ দিয়ে বেছে Enter)</label><input id="qb-m" autocomplete="off" placeholder="যেমন: amo, dolo, pan"><div class="sug" id="qb-ms"></div>'
      + '<div id="qb-rows"></div>'
      + '<div id="qb-end" style="display:none">'
      + '<div class="ch"><span class="l">ডিসকাউন্ট</span>' + [0, 5, 10, 15].map(function (d) { return '<button type="button" data-d="' + d + '"' + (d ? '' : ' class="on"') + '>' + (d ? d + '%' : 'নেই') + '</button>'; }).join('') + '<input id="qb-dc" inputmode="decimal" placeholder="অন্য %"></div>'
      + '<div class="ch"><span class="l">রিফিল</span>' + [0].concat(RD).map(function (d) { return '<button type="button" data-r="' + d + '"' + (refv === d ? ' class="on"' : '') + '>' + (d ? d + ' দিন' : 'নেই') + '</button>'; }).join('') + '</div>'
      + '<div class="ch"><span class="l">পেমেন্ট</span>' + ['cash', 'upi', 'card'].map(function (x) { return '<button type="button" data-y="' + x + '"' + (x === 'cash' ? ' class="on"' : '') + '>' + x.toUpperCase() + '</button>'; }).join('') + '</div>'
      + '<div class="ch"><span class="l">প্রেসক্রিপশন</span><button type="button" id="qb-cam">📷 ছবি তুলুন</button><span class="tiny" id="qb-camst"></span></div>'
      + '<div class="tiny" id="qb-msg" style="margin-top:8px"></div><button type="button" class="go" id="qb-go">✓ বিল করো ও WhatsApp-এ পাঠাও</button></div>'
      + '<div class="row" style="margin-top:8px"><button type="button" class="no" id="qb-x">বাতিল</button></div></div>');
    var f = w.querySelector('#phai-qbf'), $ = function (s) { return f.querySelector(s); };
    var nIn = $('#qb-n'), pIn = $('#qb-p'), mIn = $('#qb-m'), ns = $('#qb-ns'), ms = $('#qb-ms');
    if (!o.keepFocus) setTimeout(function () { nIn.focus(); }, 50);
    $('#qb-x').onclick = function () { w.remove(); QB = null; };
    /* customers: 2+ letters of a name or 3+ digits of a mobile → earlier customers of this shop */
    var tq = null;
    function custSug(q, byPhone) {
      clearTimeout(tq); ns.classList.remove('on'); if (byPhone ? q.length < 3 : q.length < 2) return;
      tq = setTimeout(async function () {
        var r = _supa.from('ph_sales').select('patient_name,patient_phone,created_at').eq('clinic_id', _clinicId).eq('cancelled', false).not('patient_phone', 'is', null);
        r = byPhone ? r.like('patient_phone', '%' + q + '%') : r.ilike('patient_name', '%' + q.replace(/[%_]/g, '') + '%');
        var d = await r.order('created_at', { ascending: false }).limit(40), seen = {}, L = [];
        ((d && d.data) || []).forEach(function (x) { var ph = String(x.patient_phone || '').replace(/\D/g, '').slice(-10); if (!/^[6-9]\d{9}$/.test(ph) || seen[ph]) return; seen[ph] = 1; L.push({ n: x.patient_name, p: ph, at: x.created_at }); });
        if (!L.length) return;
        ns.innerHTML = L.slice(0, 6).map(function (o, i) { return '<div class="sg" data-i="' + i + '"><div class="ph">👤</div><div class="t"><b>' + (byPhone ? esc(o.n) : hl(o.n, q)) + '</b><small>' + (byPhone ? hl(o.p, q) : esc(o.p)) + ' · শেষ বিল ' + new Date(o.at).toLocaleDateString('bn-IN', { day: 'numeric', month: 'short' }) + '</small></div></div>'; }).join('');
        [].forEach.call(ns.querySelectorAll('.sg'), function (e) { e.onclick = function () { var o = L[+e.getAttribute('data-i')]; nIn.value = o.n; pIn.value = o.p; ns.classList.remove('on'); mIn.focus(); }; });
        ns.classList.add('on');
      }, 250);
    }
    nIn.oninput = function () { custSug(nIn.value.trim(), false); };
    pIn.oninput = function () { pIn.value = pIn.value.replace(/\D/g, '').slice(0, 10); custSug(pIn.value, true); };
    nIn.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); pIn.focus(); } };
    pIn.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); ns.classList.remove('on'); mIn.focus(); } };
    /* medicines: suggestions while typing, Honda after "Hon" */
    var SG = [], hi = 0;
    function drawMeds() {
      SG = medFind(mIn.value); hi = 0;
      if (!SG.length) { ms.innerHTML = mIn.value.trim().length >= 2 ? '<div class="sg"><div class="t"><small>স্টকে এই নামে কিছু নেই</small></div></div>' : ''; ms.classList.toggle('on', !!ms.innerHTML); return; }
      ms.innerHTML = SG.map(function (m, i) { var st = Number(m.stock || 0), pr = per(m);
        return '<div class="sg' + (i ? '' : ' hi') + '" data-i="' + i + '"><div class="ph">' + medPic(m) + '</div><div class="t"><b>' + hl(m.name, mIn.value.trim()) + '</b><small>' + (m.composition ? esc(m.composition) + ' · ' : '') + 'স্টক ' + (st > 0 ? esc(human(m, st)) : '<span style="color:#c81e1e">নেই</span>') + '</small></div></div>'; }).join('');
      [].forEach.call(ms.querySelectorAll('.sg'), function (e) { e.onclick = function () { pick(SG[+e.getAttribute('data-i')]); }; });
      ms.classList.add('on');
    }
    function mark() { [].forEach.call(ms.querySelectorAll('.sg'), function (e, i) { e.classList.toggle('hi', i === hi); }); }
    mIn.oninput = drawMeds;
    mIn.onkeydown = function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.min(SG.length - 1, hi + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, hi - 1); mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (SG[hi]) pick(SG[hi]); }
      else if (e.key === 'Escape') { ms.classList.remove('on'); }
    };
    QB = { setCust: function (n, ph) { nIn.value = n || nIn.value; pIn.value = ph || pIn.value; ns.classList.remove('on'); }, pick: function (m) { pick(m); if (o.keepFocus) inp().focus(); } };
    setTimeout(function () { if (o.cust) QB.setCust(o.cust.n, o.cust.p); if (o.med) QB.pick(o.med); }, 0);
    function pick(m) {
      ms.classList.remove('on'); mIn.value = '';
      if (ROWS.some(function (r) { return r.m.id === m.id; })) { mIn.focus(); return; }
      var pd = PAST[String(m.name).toLowerCase().trim()] || null;
      var r = { m: m, qty: 1, unit: per(m) > 1 ? 'strip' : 'pcs', d: { m: 0, a: 0, n: 0, food: null, days: null } };
      ROWS.push(r); drawRow(r, pd); $('#qb-end').style.display = ''; mIn.focus();
    }
    function drawRow(r, pd) {
      var box = el('div', { class: 'qr' }), pr = per(r.m), uName = pr > 1 ? 'পাতা' : (r.m.unit || 'পিস');
      box.innerHTML = '<div class="top"><span>' + esc(r.m.name) + '</span><span class="qty"><button type="button" data-q="-1">−</button><b class="qn">1</b> ' + esc(uName) + '<button type="button" data-q="1">+</button><button type="button" class="rm" title="বাদ দিন" style="margin-left:6px">✕</button></span></div>'
        + '<div class="ch"><span class="l">চটজলদি</span>' + [['1-0-1', 1, 0, 1, 'after'], ['1-0-0', 1, 0, 0, 'after'], ['0-0-1', 0, 0, 1, 'after'], ['1-1-1', 1, 1, 1, 'after'], ['1-0-0 খালি পেটে', 1, 0, 0, 'before']].map(function (t) { return '<button type="button" data-tp="' + t.slice(1).join(',') + '">' + t[0] + (t[4] === 'after' ? ' পরে' : '') + '</button>'; }).join('') + '</div>'
        + '<div class="ch"><span class="l">কখন</span><button type="button" data-t="m">সকাল ☀️</button><button type="button" data-t="a">দুপুর 🌤</button><button type="button" data-t="n">রাত 🌙</button></div>'
        + '<div class="ch"><span class="l">খাবার</span><button type="button" data-f="before">খাবারের আগে</button><button type="button" data-f="after">খাবারের পরে</button></div>'
        + '<div class="ch"><span class="l">কত দিন</span>' + [3, 5, 7, 10, 15, 30].map(function (d) { return '<button type="button" data-dd="' + d + '">' + d + '</button>'; }).join('') + '<input class="dd" inputmode="numeric" placeholder="অন্য"></div>'
        + (pd ? '<div class="ch"><button type="button" class="pd">আগের মতো: ' + esc(PHDOSE.summary(pd)) + '</button></div>' : '');
      $('#qb-rows').appendChild(box);
      function paint() {
        box.querySelector('.qn').textContent = r.qty;
        [].forEach.call(box.querySelectorAll('[data-t]'), function (b) { var k = b.getAttribute('data-t'), v = r.d[k]; b.classList.toggle('on', v > 0); b.textContent = { m: 'সকাল ☀️', a: 'দুপুর 🌤', n: 'রাত 🌙' }[k] + (v > 1 ? ' ×' + v : v === 0.5 ? ' ½' : ''); });
        [].forEach.call(box.querySelectorAll('[data-f]'), function (b) { b.classList.toggle('on', r.d.food === b.getAttribute('data-f')); });
        [].forEach.call(box.querySelectorAll('[data-dd]'), function (b) { b.classList.toggle('on', r.d.days === +b.getAttribute('data-dd')); });
      }
      [].forEach.call(box.querySelectorAll('[data-q]'), function (b) { b.onclick = function () { r.qty = Math.max(1, r.qty + Number(b.getAttribute('data-q'))); paint(); }; });
      /* tap: 0 → 1 → 2 → ½ → 0 */
      [].forEach.call(box.querySelectorAll('[data-t]'), function (b) { b.onclick = function () { var k = b.getAttribute('data-t'), v = r.d[k]; r.d[k] = v === 0 ? 1 : v === 1 ? 2 : v === 2 ? 0.5 : 0; paint(); }; });
      [].forEach.call(box.querySelectorAll('[data-f]'), function (b) { b.onclick = function () { var v = b.getAttribute('data-f'); r.d.food = r.d.food === v ? null : v; paint(); }; });
      /* one tap = morning-noon-night + before/after, exactly as the prescription says; days still chosen below */
      [].forEach.call(box.querySelectorAll('[data-tp]'), function (b) { b.onclick = function () { var t = b.getAttribute('data-tp').split(','); r.d.m = +t[0]; r.d.a = +t[1]; r.d.n = +t[2]; r.d.food = t[3]; paint(); }; });
      [].forEach.call(box.querySelectorAll('[data-dd]'), function (b) { b.onclick = function () { var v = +b.getAttribute('data-dd'); r.d.days = r.d.days === v ? null : v; box.querySelector('.dd').value = ''; paint(); }; });
      box.querySelector('.dd').oninput = function () { var v = parseInt(this.value, 10); r.d.days = v > 0 ? Math.min(365, v) : null; paint(); };
      box.querySelector('.rm').onclick = function () { ROWS.splice(ROWS.indexOf(r), 1); box.remove(); if (!ROWS.length) $('#qb-end').style.display = 'none'; };
      var pb = box.querySelector('.pd'); if (pb) pb.onclick = function () { r.d = { m: pd.m || 0, a: pd.a || 0, n: pd.n || 0, food: pd.food || null, days: pd.days || null }; pb.remove(); paint(); };
      paint();
    }
    [].forEach.call(f.querySelectorAll('[data-d]'), function (b) { b.onclick = function () { disc = +b.getAttribute('data-d'); $('#qb-dc').value = ''; [].forEach.call(f.querySelectorAll('[data-d]'), function (x) { x.classList.toggle('on', x === b); }); }; });
    $('#qb-dc').oninput = function () { var v = parseFloat(this.value); disc = v >= 0 && v <= 100 ? v : 0; [].forEach.call(f.querySelectorAll('[data-d]'), function (x) { x.classList.remove('on'); }); };
    [].forEach.call(f.querySelectorAll('[data-r]'), function (b) { b.onclick = function () { refv = +b.getAttribute('data-r'); [].forEach.call(f.querySelectorAll('[data-r]'), function (x) { x.classList.toggle('on', x === b); }); }; });
    [].forEach.call(f.querySelectorAll('[data-y]'), function (b) { b.onclick = function () { payv = b.getAttribute('data-y'); [].forEach.call(f.querySelectorAll('[data-y]'), function (x) { x.classList.toggle('on', x === b); }); }; });
    function camSt() { var st = $('#qb-camst'); if (st) st.textContent = window.PHRX && PHRX.get() ? '✓ ছবি নেওয়া হয়েছে (PDF-এর প্রথম পাতা)' : ''; }
    $('#qb-cam').onclick = rxTake; document.addEventListener('phrx', camSt); camSt();
    $('#qb-go').onclick = async function () {
      var msg = $('#qb-msg'), go = this, name = nIn.value.trim(), ph = pIn.value.trim();
      msg.innerHTML = '';
      if (!name) { msg.innerHTML = '<span class="warn">কাস্টমারের নাম লিখুন।</span>'; nIn.focus(); return; }
      if (!/^[6-9]\d{9}$/.test(ph)) {
        if (!f._noPh) { msg.innerHTML = '<span class="warn">১০ সংখ্যার মোবাইল নম্বর লিখুন। নম্বর না থাকলে আবার চাপুন: বিল হবে, WhatsApp যাবে না।</span>'; f._noPh = true; pIn.focus(); return; }
        ph = '';
      }
      if (!ROWS.length) { msg.innerHTML = '<span class="warn">অন্তত একটা ওষুধ বেছে নিন।</span>'; mIn.focus(); return; }
      if (refv === null && ph) { msg.innerHTML = '<span class="warn">রিফিল রিমাইন্ডার কত দিন পরে? একটা বেছে নিন ("নেই" চলবে)।</span>'; return; }
      go.disabled = true; go.textContent = 'হচ্ছে…';
      try {
        if (window.KIND === 'ipd' && has('posKind')) posKind('walkin');
        if (window.CART && window.CART.length) window.CART.splice(0, window.CART.length);
        if (window.PHDOSE) PHDOSE.clear();
        var short = [];
        ROWS.forEach(function (r) { var res = cartAdd(r.m.id, r.qty * per(r.m)); if (res && res.short > 0) short.push(r.m.name); if (window.PHDOSE) PHDOSE.set(r.m.id, r.d); });
        if (!(window.CART || []).length) throw new Error('স্টকে নেই, বিল করা গেল না: ' + short.join(', '));
        var g = function (id) { return document.getElementById(id); };
        g('c-name').value = name; try { g('c-name').dispatchEvent(new Event('input')); } catch (e) {}
        g('c-phone').value = ph; if (has('deptPhoneInput')) deptPhoneInput(g('c-phone'));
        setTimeout(function () { document.querySelectorAll('.dd').forEach(function (x) { if (x.style && !x.closest('#phai')) x.style.display = 'none'; }); }, 50);
        if (g('c-wa')) g('c-wa').checked = !!ph;
        var dEl2 = g('c-disc'); if (dEl2 && !dEl2.disabled) dEl2.value = disc;
        var rsel = g('c-refill'); if (rsel) rsel.value = ph && refv ? String(refSnap(refv)) : '0';
        if (has('posPay')) posPay(payv);
        if (has('posRender')) posRender(); if (has('dTab')) dTab('pos');
        var tot = has('posCalc') ? posCalc() : 0;
        await posSave();
        var err = g('pos-err'); if (err && err.textContent.trim()) throw new Error(err.textContent.trim());
        if ((window.CART || []).length) throw new Error('বিল সেভ হয়নি, স্ক্রিনে দেখুন।');
        f.innerHTML = '<h4>⌨️ টাইপ করে বিল</h4><div class="ok">বিল সেভ হয়েছে: ' + esc(name) + (tot ? ' · ' + money(tot) : '') + (disc ? ' · ' + disc + '% ছাড়' : '') + '</div>'
          + (short.length ? '<div class="warn">স্টক কম ছিল: ' + esc(short.join(', ')) + '</div>' : '')
          + '<div class="tiny">' + (ph ? 'বিল আর খাওয়ার নিয়ম ' + esc(ph) + '-এ WhatsApp-এ যাচ্ছে…' + (refv ? ' রিফিল ' + refSnap(refv) + ' দিন পরে।' : '') : 'নম্বর নেই, WhatsApp যাবে না।') + ' প্যানেল বন্ধ (✕) করলে পিছনে বিলটা দেখতে পাবেন।</div>'
          + '<div class="row" style="margin-top:8px"><button type="button" id="qb-again">⌨️ আরেকটা বিল</button></div>';
        QB = null;
        f.querySelector('#qb-again').onclick = function () { w.remove(); quickBill(); };
        if (ph) waWatch(w);
      } catch (e) { go.disabled = false; go.textContent = '✓ বিল করো ও WhatsApp-এ পাঠাও'; msg.innerHTML = '<span class="er">' + esc(e && e.message || e) + '</span>'; }
    };
  }
  function autoOn() { try { return localStorage.getItem('phai-auto-' + _clinicId) === '1'; } catch (e) { return false; } }
  function confirmCard(box, title, bodyHtml, yesText, onYes, noAuto) {
    var card = el('div', { class: 'card' }, '<h4>' + title + '</h4>' + bodyHtml), row = el('div', { class: 'row' });
    var y = el('button', { type: 'button' }, yesText), n = el('button', { type: 'button', class: 'no' }, 'বাতিল');
    n.onclick = function () { card.innerHTML = '<div class="tiny">বাতিল করা হয়েছে।</div>'; };
    y.onclick = async function () { y.disabled = n.disabled = true; y.textContent = 'হচ্ছে…'; try { var msg = await onYes(); card.innerHTML = '<h4>' + title + '</h4><div class="ok">' + msg + '</div>'; } catch (e) { y.disabled = n.disabled = false; y.textContent = yesText; card.insertAdjacentHTML('beforeend', '<div class="er">' + esc(e && e.message || e) + '</div>'); } bd().scrollTop = 1e9; };
    row.appendChild(y); row.appendChild(n); card.appendChild(row); box.appendChild(card); bd().scrollTop = 1e9;
    if (autoOn() && !noAuto) { card.insertAdjacentHTML('beforeend', '<div class="tiny">⚡ সরাসরি মোড চালু, নিজে থেকে হচ্ছে…</div>'); setTimeout(function () { y.click(); }, 300); }
    return card;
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
  /* every distributor whose name matches what was said (all of them, so a clash can be asked, never guessed) */
  function findSups(list, said) {
    var w = supKey(said); if (!w || w.length < 3) return [];
    var stop = { agency: 1, agencies: 1, agenci: 1, distributor: 1, distributors: 1, pharma: 1, pharmacy: 1, medical: 1, medicals: 1, enterprise: 1, enterprises: 1, traders: 1, ltd: 1, pvt: 1 };
    var words = String(said).toLowerCase().split(/[^a-z0-9]+/).filter(function (x) { return x.length >= 3 && !stop[x]; });
    var hit = list.filter(function (s) { return s.key === w || s.key.indexOf(w) === 0; });
    if (!hit.length && words.length) hit = list.filter(function (s) { var n = String(s.name).toLowerCase(); return words.every(function (x) { return n.indexOf(x) >= 0; }); });
    if (!hit.length && has('mScore')) hit = list.map(function (s) { return { s: s, v: mScore(said, s.name) }; }).filter(function (o) { return o.v >= 0.6; }).sort(function (a, b) { return b.v - a.v; }).map(function (o) { return o.s; });
    return hit;
  }
  function findSup(list, said) { var h = findSups(list, said); return h.length === 1 ? h[0] : null; }
  /* a distributor named in the sentence, when the AI did not fill the field */
  function supInText(list, text) {
    var t = String(text || '').toLowerCase(); if (!t) return [];
    return list.filter(function (s) { var first = String(s.name).toLowerCase().split(/[^a-z0-9]+/).filter(function (x) { return x.length >= 3; })[0]; return first && t.indexOf(first) >= 0; });
  }
  /* one named distributor -> use it; several -> ask which; none -> null */
  function pickSup(L, p, box, go) {
    var said = p.supplier || '', hits = said ? findSups(L, said) : supInText(L, p._said);
    if (hits.length === 1) return go(hits[0]);
    if (hits.length > 1) {
      var card = el('div', { class: 'card' }, '<h4>"' + esc(said || 'ডিস্ট্রিবিউটর') + '" — কোনটা?</h4>'), row = el('div', { class: 'row' }); card.appendChild(row);
      hits.slice(0, 8).forEach(function (s) { var b = el('button', { type: 'button' }, esc(s.name)); b.onclick = function () { card.remove(); go(s); }; row.appendChild(b); });
      box.appendChild(card); return true;
    }
    if (said) { box.appendChild(el('div', { class: 'a warn' }, '"' + esc(said) + '" নামে কোনো ডিস্ট্রিবিউটর পাওয়া গেল না। "ডিস্ট্রিবিউটরের লিস্ট দাও" বলে নামটা দেখে নিন। কাউকে কিছু পাঠানো হয়নি।')); return true; }
    return false;
  }
  function rateOf(m) { return has('roRate') ? Number(roRate(m)) || 0 : 0; }
  function gstOf(m) { return Number(m.gst_rate) || 0; }
  async function sendOrder(sup, lines) {
    /* short key: a long order (59 lines) used to be cut at 200 letters, losing the hour, so the next day's same order looked "already sent" */
    var raw = lines.map(function (l) { return l.name + 'x' + l.qty; }).join('|'), h1 = 5381, h2 = 52711;
    for (var ci = 0; ci < raw.length; ci++) { var cc = raw.charCodeAt(ci); h1 = (h1 * 33) ^ cc; h2 = (h2 * 31) ^ cc; }
    var key = 'order:' + supKey(sup.name).slice(0, 40) + ':' + lines.length + ':' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + ':' + new Date().toISOString().slice(0, 13);
    var c = await _supa.functions.invoke('ph-assistant', { body: { action: 'claim', clinic_id: _clinicId, key: key, kind: 'order' } });
    if (c.error) { var cd = null; try { cd = await c.error.context.json(); } catch (e) {} if (cd && cd.reason === 'already_done') throw new Error('এই অর্ডার আগেই পাঠানো হয়েছে, আবার পাঠানো হলো না।'); throw new Error('অর্ডার পাঠানো গেল না, আবার চেষ্টা করুন।'); }
    var r = await _supa.functions.invoke('pharmacy-order-send', { body: { clinic_id: _clinicId, supplier: { name: sup.name, phone: sup.phone }, lines: lines } });
    var d = r.data; if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = null; } }
    if (!d || !d.ok) throw new Error('পাঠানো গেল না: ' + ((d && (d.message || d.reason)) || 'Re-order স্ক্রিন থেকে চেষ্টা করুন'));
    var nr = lines.filter(function (l) { return !(Number(l.rate) > 0); }).map(function (l) { return l.name; });
    return 'অর্ডার ' + esc(d.order_no || '') + ' পাঠানো হয়েছে ' + esc(sup.name) + '-এর WhatsApp-এ (' + esc(d.sent_to || sup.phone) + ')।'
      + (nr.length ? '<div class="warn" style="font-weight:400;margin-top:4px">⚠ এগুলোর আগের কেনা দাম ছিল না, ডিস্ট্রিবিউটর দাম জানাবে: ' + esc(nr.join(', ')) + '</div>' : '');
  }
  function orderPreview(box, sup, rows, noAuto) {
    var lines = rows.map(function (r) { var q = units(r.m, r.it), rt = rateOf(r.m), g = gstOf(r.m); return { m: r.m, name: r.m.name, qty: q, unit: r.m.unit, rate: rt, gst: g, amount: q * rt * (1 + g / 100) }; });
    var tot = lines.reduce(function (a, l) { return a + l.amount; }, 0);
    var body = lines.map(function (l) { return '<div class="it"><span>' + esc(l.name) + '</span><span>' + esc(human(l.m, l.qty)) + (l.rate ? ' · ' + money(l.amount) : '') + '</span></div>'; }).join('')
      + '<div class="it"><b>আনুমানিক মোট</b><b>' + (tot ? money(tot) : 'দাম জানা নেই') + '</b></div>';
    var noRate = lines.filter(function (l) { return !(l.rate > 0); }).map(function (l) { return l.name; });
    if (noRate.length) body += '<div class="warn" style="margin-top:6px">⚠ ' + noRate.length + 'টা ওষুধের আগের কেনা দাম নেই, অর্ডারে "Rate to be told" যাবে, মোটে ধরা হয়নি: ' + esc(noRate.join(', ')) + '</div>';
    if (!/^[6-9]\d{9}$/.test(sup.phone || '')) { box.appendChild(el('div', { class: 'card' }, '<h4>' + esc(sup.name) + '</h4>' + body + '<div class="warn">এই ডিস্ট্রিবিউটরের WhatsApp নম্বর সেভ নেই। Re-order স্ক্রিনে নম্বর দিন, তারপর আবার বলুন।</div>')); return; }
    confirmCard(box, esc(sup.name) + ' · WhatsApp ' + esc(sup.phone), body, '✓ অর্ডার পাঠাও', function () { return sendOrder(sup, lines.map(function (l) { return { name: l.name, qty: l.qty, unit: l.unit, rate: l.rate, gst: l.gst }; })); }, noAuto);
  }
  var ACT = {
    suppliers: async function (p, box) {
      var L = await supList();
      box.innerHTML = '<div class="a">' + L.length + ' জন ডিস্ট্রিবিউটর:' + L.map(function (s) { return '<div class="it"><span>' + esc(s.name) + '</span><span>' + (s.phone ? esc(s.phone) : 'নম্বর নেই') + '</span></div>'; }).join('') + '</div>';
    },
    order: async function (p, box) {
      if (!p.items || !p.items.length) { box.innerHTML = '<div class="a">কোন ওষুধ কতটা অর্ডার করবেন বলুন, যেমন "রাজা ফার্মাকে ১০ পাতা Dolo 650"।</div>'; return; }
      var L = await supList();
      box.innerHTML = '<div class="a">অর্ডারের খসড়া:</div>';
      matchItems(p.items, box, function (rows) {
        if (!rows.length) { box.appendChild(el('div', { class: 'a' }, 'কোনো ওষুধ বাছা হয়নি।')); return; }
        if (pickSup(L, p, box, function (s) { orderPreview(box, s, rows); })) return;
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
      /* v23: the SAME list as "কোন ওষুধ কম আছে?" (stock at or below the medicine's low level, or the shop's
         low-stock packs when it has none), plus anything the Re-order screen adds from last month's sales.
         Before, only the Re-order screen's list was used, which skips medicines with no sales in 30 days,
         so 59 low medicines became a 4-line order. */
      var lp = 2;
      try { var cr = await _supa.from('clinics').select('stock_low_packs').eq('id', _clinicId).maybeSingle(); if (cr.data && cr.data.stock_low_packs != null) lp = Number(cr.data.stock_low_packs); } catch (e) {}
      var RQ = {}; ((window.RO && RO.rows) || []).forEach(function (r) { if (r.on && Number(r.qty) > 0) RQ[r.id] = r; });
      var rows = [], seenR = {};
      (window.MEDS || []).forEach(function (m) {
        if (!m || m.is_active === false || !(window.MEDMAP && MEDMAP[m.id])) return;
        var pp = per(m), st = Number(m.stock || 0), lowAt = Number(m.low_level) > 0 ? Number(m.low_level) : lp * pp;
        var isLow = st <= lowAt, r0 = RQ[m.id];
        if (!isLow && !r0) return;
        var q = r0 ? Number(r0.qty) : Math.ceil(Math.max(1, Math.max(lowAt * 2, pp) - Math.max(0, st)) / pp) * pp;
        seenR[m.id] = 1;
        rows.push({ id: m.id, qty: q, supplier: (r0 && r0.supplier) || (window.RO && RO.sup && RO.sup[m.id]) || 'Supplier not known' });
      });
      rows.sort(function (x, y) { return Number(MEDMAP[x.id].stock || 0) - Number(MEDMAP[y.id].stock || 0); });
      if (!rows.length) { box.innerHTML = '<div class="a">এখন কিছু অর্ডার করার দরকার নেই, সব স্টক ঠিক আছে।</div>'; return; }
      var L = await supList(), by = {};
      rows.forEach(function (r) { var k = supKey(r.supplier); (by[k] = by[k] || { name: r.supplier, rows: [] }).rows.push({ m: MEDMAP[r.id], it: { qty: Number(r.qty), unit: 'tablet' } }); });
      var named = (p.supplier || supInText(L, p._said).length) ? true : false;
      if (named) {
        box.innerHTML = '';
        pickSup(L, p, box, function (one) {
          box.insertAdjacentHTML('afterbegin', '<div class="a">কম স্টকের ' + rows.length + 'টা ওষুধ, শুধু ' + esc(one.name) + '-কে:</div>');
          orderPreview(box, one, rows.map(function (r) { return { m: MEDMAP[r.id], it: { qty: Number(r.qty), unit: 'tablet' } }; }));
        });
        return;
      }
      /* no distributor named: one draft per last supplier, each needs its own tap (never sent automatically) */
      box.innerHTML = '<div class="a">' + rows.length + 'টা ওষুধ, ' + Object.keys(by).length + ' জন ডিস্ট্রিবিউটর। প্রতিটা দেখে নিয়ে আলাদা করে পাঠান:</div>';
      Object.keys(by).forEach(function (k) { var s = L.filter(function (x) { return x.key === k; })[0] || { name: by[k].name, phone: '' }; orderPreview(box, s, by[k].rows, true); });
    },
    bill: async function (p, box) {
      if (!has('cartAdd') || !has('posRender')) throw new Error('বিলিং অংশ লোড হয়নি।');
      if (!p.items || !p.items.length) { if (p.discount_pct != null) return ACT.discount(p, box); box.innerHTML = '<div class="a">কোন ওষুধ কতটা বিল করবেন বলুন।</div>'; return; }
      if (p.days && p._said && !/রিফিল|রিমাইন্ডার|মনে করা|refill|remind/i.test(p._said)) p.days = null;   /* "৫ দিন" of a medicine course is not a refill */
      var hasDose = function (x) { return x && (x.m || x.a || x.n || x.food || x.days || x.note); };
      box.innerHTML = '<div class="a">বিলের খসড়া:</div>';
      matchItems(p.items, box, function (rows) {
        if (!rows.length) return;
        var body = rows.map(function (r) { var q = units(r.m, r.it), ok = q <= Number(r.m.stock || 0); return (hasDose(r.it) && window.PHDOSE ? '<div class="tiny" style="margin-top:4px">💊 ' + esc(PHDOSE.summary(r.it)) + '</div>' : '') + '<div class="it"><span>' + esc(r.m.name) + '</span><span>' + esc(human(r.m, q)) + (ok ? '' : ' · <b class="warn">স্টকে ' + esc(human(r.m, Number(r.m.stock || 0))) + '</b>') + '</span></div>'; }).join('')
          + (p.discount_pct != null ? '<div class="it"><span>ডিসকাউন্ট</span><span>' + p.discount_pct + '%</span></div>' : '');
        confirmCard(box, 'কার্টে বসাব?', body, '✓ কার্টে দাও', function () {
          var short = [];
          rows.forEach(function (r) { var res = cartAdd(r.m.id, units(r.m, r.it)); if (res && res.short > 0) short.push(r.m.name); if (hasDose(r.it) && window.PHDOSE) PHDOSE.set(r.m.id, r.it); });
          if (p.discount_pct != null && document.getElementById('c-disc') && !document.getElementById('c-disc').disabled) document.getElementById('c-disc').value = p.discount_pct;
          posRender(); if (has('dTab')) dTab('pos');
          if (p.customer || p.phone) { setTimeout(function () { ACT.bill_customer(p, add('')); }, 60); return 'কার্টে বসানো হয়েছে।' + (short.length ? '<br><span class="warn">স্টক কম: ' + esc(short.join(', ')) + '</span>' : ''); }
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
    bill_customer: async function (p, box) {
      var n = document.getElementById('c-name'), ph = document.getElementById('c-phone');
      if (!n || !ph) throw new Error('বিলিং অংশ লোড হয়নি।');
      if (window.KIND === 'ipd' && has('posKind')) posKind('walkin');
      if (!p.customer && !p.phone) { box.innerHTML = '<div class="a">কাস্টমারের নাম আর মোবাইল নম্বর বলুন।</div>'; return; }
      if (p.customer && !p.phone && !p.noPhone) {
        var L = []; try { L = await phonesFor(p.customer); } catch (e) {}
        if (L.length === 1) { p.phone = L[0].phone; add('<div class="a">আগের বিল থেকে ' + esc(L[0].name) + '-এর নম্বর পাওয়া গেছে: <b>' + esc(L[0].phone) + '</b></div>'); }
        else { if (box.remove) box.remove(); askPhone(p, L, L.length ? 'এই নামে ' + L.length + ' জন আছেন। কোন নম্বরে পাঠাব?' : esc(p.customer) + '-এর মোবাইল নম্বর কত?'); return; }
      }
      var ok = !p.phone || /^[6-9]\d{9}$/.test(p.phone);
      box.innerHTML = '';
      confirmCard(box, 'বিলে কাস্টমার বসাব?', (p.customer ? '<div class="it"><span>নাম</span><span>' + esc(p.customer) + '</span></div>' : '') + (p.phone ? '<div class="it"><span>মোবাইল</span><span>' + esc(p.phone) + (ok ? '' : ' <b class="warn">(১০ সংখ্যা, ৬–৯ দিয়ে শুরু হওয়া দরকার)</b>') + '</span></div>' : ''), '✓ বসাও', function () {
        if (p.customer) { n.value = p.customer; try { n.dispatchEvent(new Event('input')); } catch (e) {} }
        if (p.phone) { ph.value = p.phone; if (has('deptPhoneInput')) deptPhoneInput(ph); var wa = document.getElementById('c-wa'); if (wa) wa.checked = true; }
        var rd = p.days ? refSet(p.days) : 0;
        if (has('dTab')) dTab('pos');
        setTimeout(function () { var dd = document.querySelectorAll('.dd'); dd.forEach(function (x) { if (x.style) x.style.display = 'none'; }); }, 50);
        if ((window.CART || []).some(function (c) { return c.qty > 0; })) {   /* medicines are in: go straight on to save + WhatsApp */
          setTimeout(function () { ACT.bill_save({ days: p.days || null, pay_mode: p.pay_mode || null, noPhone: !!p.noPhone }, add('')); }, 60);
          return 'বিলে নাম আর নম্বর বসানো হয়েছে।';
        }
        return 'বিলে নাম আর নম্বর বসানো হয়েছে' + (p.phone && rd ? ', ' + rd + ' দিন পরে রিফিল রিমাইন্ডার' : '') + '। এবার ওষুধ বলুন, তারপর "বিল সেভ করো"।';
      }, !ok);
    },
    bill_save: async function (p, box) {
      if (!has('posSave')) throw new Error('বিলিং অংশ লোড হয়নি।');
      var items = (window.CART || []).filter(function (c) { return c.qty > 0; });
      if (!items.length) { box.innerHTML = '<div class="a">কার্টে কোনো ওষুধ নেই। আগে বলুন কী বিল করবেন।</div>'; return; }
      var name = (document.getElementById('c-name') || {}).value || '', tot = has('posCalc') ? posCalc() : 0;
      if (p.pay_mode && has('posPay')) posPay(p.pay_mode);
      var pay = (document.getElementById('c-pay') || {}).value || 'cash';
      var phn = ((document.getElementById('c-phone') || {}).value || '').trim(), waEl = document.getElementById('c-wa');
      if (name && !phn && !p.noPhone && !p._phoneAsked) { if (box.remove) box.remove(); return ACT.bill_customer({ customer: name, days: p.days, pay_mode: p.pay_mode }, add('')); }
      var rsel = document.getElementById('c-refill'), cur = Number((rsel || {}).value) || 0, mode = refMode();
      if (phn && waEl && waEl.checked && !p.days && !p.noRefill && !cur && mode === 'ask') { box.remove && box.remove(); askRefill(p); return; }
      if (p.noRefill && rsel) rsel.value = '0';
      var rd = phn && !p.noRefill ? refSet(p.days || cur || refDef()) : 0;
      var waLine = phn ? '<div class="it"><span>WhatsApp</span><span>' + (waEl && waEl.checked ? 'বিল যাবে ' + esc(phn) + (rd ? ' · রিফিল ' + rd + ' দিন পরে' : '') : 'বন্ধ') + '</span></div>' : '<div class="it"><span>WhatsApp</span><span>নম্বর নেই, যাবে না</span></div>';
      box.innerHTML = '';
      confirmCard(box, 'বিল সেভ করব?', '<div class="it"><span>কাস্টমার</span><span>' + esc(name || 'নাম নেই') + '</span></div><div class="it"><span>ওষুধ</span><span>' + items.length + 'টা</span></div>' + (tot ? '<div class="it"><span>মোট</span><span>' + money(tot) + '</span></div>' : '') + '<div class="it"><span>পেমেন্ট</span><span>' + esc(pay.toUpperCase()) + '</span></div>' + waLine, '✓ বিল সেভ করো', async function () {
        if (has('dTab')) dTab('pos');
        await posSave();
        var err = document.getElementById('pos-err'); if (err && err.textContent.trim()) throw new Error(err.textContent.trim());
        if ((window.CART || []).length) throw new Error('বিল সেভ হয়নি, স্ক্রিনে দেখুন।');
        if (phn && waEl && waEl.checked) { waWatch(box); return 'বিল সেভ হয়েছে। WhatsApp-এ পাঠানো হচ্ছে…' + (rd ? ' রিফিল রিমাইন্ডার ' + rd + ' দিন পরে।' : ''); }
        return 'বিল সেভ হয়েছে।';
      }, !name && !p._asked);
    },
    /* "Cetirizine রাতে একটা খাবারের পরে পাঁচ দিন": the shop's own words from the prescription, put on the bill's Bengali page */
    dose: async function (p, box) {
      if (!window.PHDOSE) throw new Error('নিয়মের অংশ লোড হয়নি। পাতাটা Ctrl+Shift+R দিয়ে আবার খুলুন।');
      var cart = (window.CART || []).filter(function (c) { return c.qty > 0; });
      if (!cart.length) {
        if ((p.items || []).some(function (x) { return Number(x.qty) > 0; })) return ACT.bill(p, box);   /* "2 পাতা ... রাতে একটা": one command does it all */
        box.innerHTML = '<div class="a">আগে ওষুধ বিলে বসান, তারপর খাওয়ার নিয়ম বলুন।</div>'; return;
      }
      var its = (p.items || []).filter(function (x) { return x.name && (x.m || x.a || x.n || x.food || x.days || x.note); });
      if (!its.length) { box.innerHTML = '<div class="a">কোন ওষুধ কখন খাবে বলুন, যেমন "Cetirizine রাতে একটা খাবারের পরে পাঁচ দিন"।</div>'; return; }
      function nm(id) { return ((window.MEDMAP || {})[id] || {}).name || ''; }
      function key(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
      function find(name) {
        var k = key(name), w = key(String(name).split(/\s+/)[0]), best = null, sc = 0;
        cart.forEach(function (c) { var m = key(nm(c.medicine_id)), v = m === k ? 3 : (k.length >= 3 && m.indexOf(k) === 0) || (m.length >= 3 && k.indexOf(m) === 0) ? 2 : (w.length >= 3 && m.indexOf(w) === 0) ? 1 : 0; if (v > sc) { sc = v; best = c; } });
        return best;
      }
      var rows = [], miss = [];
      its.forEach(function (x) { var c = find(x.name); if (c) rows.push({ c: c, x: x }); else miss.push(x.name); });
      if (!rows.length && cart.length === 1 && its.length === 1) { rows.push({ c: cart[0], x: its[0] }); miss = []; }
      if (!rows.length) { box.innerHTML = '<div class="a">বিলে এই ওষুধ পেলাম না: ' + esc(miss.join(', ')) + '। বিলের ওষুধের নাম বলে আবার বলুন।</div>'; return; }
      var body = rows.map(function (r) { return '<div class="it"><span>' + esc(nm(r.c.medicine_id)) + '</span><span>' + esc(PHDOSE.summary(r.x)) + '</span></div>'; }).join('')
        + (miss.length ? '<div class="warn">বিলে পাওয়া যায়নি: ' + esc(miss.join(', ')) + '</div>' : '')
        + '<div class="tiny">এটা বিলের PDF-এ বাংলায় "ওষুধ খাওয়ার নিয়ম" পাতা হয়ে কাস্টমারের কাছে যাবে।</div>';
      box.innerHTML = '';
      confirmCard(box, 'খাওয়ার নিয়ম বসাব?', body, '✓ বসাও', function () {
        rows.forEach(function (r) { PHDOSE.set(r.c.medicine_id, r.x); });
        var left = cart.filter(function (c) { return !PHDOSE.get(c.medicine_id); }).map(function (c) { return nm(c.medicine_id); });
        return 'নিয়ম বসানো হয়েছে।' + (left.length ? ' বাকি: ' + esc(left.join(', ')) + '।' : ' সব ওষুধের নিয়ম হয়ে গেছে, এবার নাম আর নম্বর বলুন।');
      }, !!miss.length);
    },
    /* everyone who bought today / yesterday / this week: refill on one date, counted from today */
    refill_bulk: async function (p, box) {
      var ymd = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), t0 = Date.parse(ymd + 'T00:00:00+05:30'), D = 864e5;
      var m0 = Date.parse(ymd.slice(0, 8) + '01T00:00:00+05:30'), pm = new Date(m0 - D).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 8) + '01';
      var R = { all: [Date.parse('2000-01-01T00:00:00+05:30'), t0 + D, 'এখন পর্যন্ত যাঁরা কিনেছেন'], today: [t0, t0 + D, 'আজ'], yesterday: [t0 - D, t0, 'গতকাল'], last_7_days: [t0 - 6 * D, t0 + D, 'গত ৭ দিনে'], this_month: [m0, t0 + D, 'এই মাসে'], last_month: [Date.parse(pm + 'T00:00:00+05:30'), m0, 'গত মাসে'] }[p.period] || [t0, t0 + D, 'আজ'];
      var at1030 = /10[:.]30|১০[:.]৩০|সাড়ে\s*দশ|সকাল(ে)?\s*(১০|10)/i.test(String(p._said || ''));
      var nowAsk = /এক্ষুনি|এখনই|এখুনি|এক্ষুণি|\bnow\b|immediately|right away/i.test(p._said || '');
      if (p.date_from && p.date_to) R = [Date.parse(p.date_from + 'T00:00:00+05:30'), Date.parse(p.date_to + 'T00:00:00+05:30') + D, p.range_label || (p.date_from + (p.date_to !== p.date_from ? ' – ' + p.date_to : ''))];
      /* "এদেরকে / এই লিস্টের সবাইকে": the same people as the patient list just shown */
      var said = String(p._said || '');
      var ownWin = /আজ(?!\s*থেকে)|today|গতকাল|কাল\s*যার|yesterday|সপ্তাহ|week|এই মাস|গত মাস|month|তারিখ|জানু|ফেব্রু|মার্চ|এপ্রিল|মে\s|জুন|জুলাই|আগস্ট|সেপ্ট|অক্টো|নভে|ডিসে|\d{1,2}\s*(st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(said.replace(/আজ থেকে|এখন থেকে/g, ''));
      if (LASTLIST && !p.date_from && (p.use_last_list || !ownWin)) p.use_last_list = true;
      if (p.use_last_list && LASTLIST && !p.date_from) R = LASTLIST.f ? [Date.parse(LASTLIST.f + 'T00:00:00+05:30'), Date.parse(LASTLIST.t + 'T00:00:00+05:30') + D, LASTLIST.label] : [Date.parse('2000-01-01T00:00:00+05:30'), t0 + D, LASTLIST.label || 'এখন পর্যন্ত যাঁরা কিনেছেন'];
      if (p.send_now) nowAsk = true;
      var r = await _supa.from('ph_sales').select('id,bill_no,patient_name,patient_phone,wa_ok,refill_due,created_at').eq('clinic_id', _clinicId).eq('cancelled', false).eq('kind', 'walkin')
        .not('patient_phone', 'is', null).gte('created_at', new Date(R[0]).toISOString()).lt('created_at', new Date(R[1]).toISOString()).order('created_at', { ascending: false }).limit(3000);
      if (r.error) throw new Error(r.error.message);
      var seen = {}, L = (r.data || []).filter(function (s) { var k = String(s.patient_phone || '').slice(-10); if (!/^[6-9]\d{9}$/.test(k) || seen[k]) return false; seen[k] = 1; return true; });
      if (!L.length) { box.innerHTML = '<div class="a">' + esc(R[2]) + ': মোবাইল নম্বর সহ কোনো বিল নেই।' + (p.period === 'today' && !p.date_from ? ' আগের দিনের বা সব রোগীর জন্য বলুন, যেমন "এখন পর্যন্ত যত রোগী এসেছে সবাইকে রিমাইন্ডার দাও"।' : '') + '</div>'; return; }
      function draw(days) {
        box.innerHTML = '';
        if (days === 'now') return drawNow();
        if (!days) {
          var c0 = el('div', { class: 'card' }, '<h4>' + esc(R[2]) + ': মোবাইল নম্বর সহ ' + L.length + ' জন। কবে রিমাইন্ডার মেসেজ যাবে?</h4>'), row = el('div', { class: 'row' }); row.style.flexWrap = 'wrap';
          var bn0 = el('button', { type: 'button' }, '⚡ এখনই পাঠাও'); bn0.onclick = function () { draw('now'); }; row.appendChild(bn0);
          [1].concat(RD).forEach(function (d) { var b = el('button', { type: 'button', class: 'no' }, d === 1 ? 'কাল সকালে' : d + ' দিন পরে'); b.onclick = function () { draw(d); }; row.appendChild(b); });
          var own = el('span', { style: 'display:inline-flex;gap:6px;align-items:center' }, '<input type="number" min="1" max="365" placeholder="দিন" style="width:76px;padding:7px 8px;border:1px solid #cbd2d9;border-radius:9px;font:inherit"><button type="button" class="no">দিন পরে ✓</button>');
          own.querySelector('button').onclick = function () { var v = Number(own.querySelector('input').value); if (v >= 1 && v <= 365) draw(Math.round(v)); };
          row.appendChild(own); c0.appendChild(row); box.appendChild(c0); return;
        }
        days = Math.max(1, Math.min(365, Math.round(days)));
        var due = new Date(t0 + days * D).toLocaleDateString('bn-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
        var ok = L.filter(function (s) { return s.wa_ok; }), no = L.filter(function (s) { return !s.wa_ok; }), had = 0;
        var body = '<div class="tiny">' + due + ' সকাল ১০:৩০-এ WhatsApp-এ রিফিল মেসেজ যাবে (আজ থেকে ' + days + ' দিন)। কাউকে বাদ দিতে টিক তুলে দিন।</div>'
          + ok.map(function (s) { var old = s.refill_due && s.refill_due >= ymd; if (old) had++;
              return '<label class="it" style="cursor:pointer"><span><input type="checkbox" class="rb" value="' + s.id + '"' + (old ? '' : ' checked') + '/> ' + esc(s.patient_name || 'কাস্টমার') + '</span><span>' + esc(String(s.patient_phone).slice(-10)) + (old ? ' · আগে থেকে ' + esc(s.refill_due) : '') + '</span></label>'; }).join('')
          + (no.length ? '<div class="tiny" style="margin-top:6px">WhatsApp-এ রাজি নন, তাই বাদ: ' + esc(no.map(function (s) { return s.patient_name || String(s.patient_phone).slice(-10); }).join(', ')) + '</div>' : '');
        if (!ok.length) { box.innerHTML = '<div class="a">' + R[2] + ' যাঁরা কিনেছেন, তাঁদের কেউ WhatsApp-এ রাজি হননি (বিলে "Send bill on WhatsApp" টিক ছিল না)।</div>'; return; }
        confirmCard(box, R[2] + ' যাঁরা কিনেছেন: ' + ok.length + ' জন', body, '✓ সবার রিফিল সেট করো', async function () {
          var ids = [].map.call(box.querySelectorAll('.rb:checked'), function (c) { return c.value; });
          if (!ids.length) throw new Error('কাউকে টিক দেওয়া নেই।');
          var w = await _supa.rpc('ph_refill_bulk', { p_clinic: _clinicId, p_sale_ids: ids, p_days: days });
          if (w.error) throw new Error(/function|does not exist/.test(w.error.message) ? 'ডেটাবেসে ph-dose-1.sql চালানো হয়নি।' : w.error.message);
          return ((w.data && w.data.updated != null) ? w.data.updated : ids.length) + ' জনের রিফিল সেট হয়েছে। ' + due + ' সকাল ১০:৩০-এ নিজে থেকে মেসেজ যাবে।';
        }, had > 0 || ok.length > 50);
      }
      function drawNow() {
        var ok = L.filter(function (s) { return s.wa_ok; }), no = L.filter(function (s) { return !s.wa_ok; });
        if (!ok.length) { box.innerHTML = '<div class="a">' + esc(R[2]) + ': যাঁদের নম্বর আছে, তাঁদের কেউ WhatsApp-এ রাজি হননি (বিলে "Send bill on WhatsApp" টিক ছিল না)। রাজি না হলে মেসেজ পাঠানো যায় না।</div>'; return; }
        var body = '<div class="tiny">এখনই WhatsApp-এ রিফিল মেসেজ যাবে: নাম, দোকানের নাম আর শেষ বিলের ওষুধগুলোর নাম সহ। কাউকে বাদ দিতে টিক তুলে দিন।</div>'
          + ok.map(function (s) { return '<label class="it" style="cursor:pointer"><span><input type="checkbox" class="rb" value="' + s.id + '" checked/> ' + esc(s.patient_name || 'কাস্টমার') + '</span><span>' + esc(String(s.patient_phone).slice(-10)) + '</span></label>'; }).join('')
          + (no.length ? '<div class="tiny" style="margin-top:6px">WhatsApp-এ রাজি নন, তাই বাদ (' + no.length + ' জন): ' + esc(no.slice(0, 30).map(function (s) { return s.patient_name || String(s.patient_phone).slice(-10); }).join(', ')) + (no.length > 30 ? ' …' : '') + '</div>' : '');
        box.innerHTML = '';
        confirmCard(box, '⚡ এখনই পাঠাব: ' + ok.length + ' জন', body, '✓ এখনই পাঠাও', async function () {
          var ids = [].map.call(box.querySelectorAll('.rb:checked'), function (c) { return c.value; });
          if (!ids.length) throw new Error('কাউকে টিক দেওয়া নেই।');
          var key = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
          var r2 = await _supa.functions.invoke('ph-assistant', { body: { action: 'refill_now', clinic_id: _clinicId, sale_ids: ids.slice(0, 300), key: key, days_left: 3 } });
          var d2 = r2.data; if (r2.error) { try { d2 = await r2.error.context.json(); } catch (e) { d2 = null; } }
          if (!d2 || !d2.ok) throw new Error({ webhook_not_set: 'সার্ভারে WhatsApp পাঠানোর ঠিকানা (Make webhook) বসানো নেই।', already_done: 'এটা আগেই পাঠানো হয়েছে।' }[d2 && d2.reason] || 'পাঠানো গেল না, আবার চেষ্টা করুন।');
          return d2.sent + ' জনকে এখনই রিফিল মেসেজ পাঠানো হলো।' + (d2.eligible > d2.sent ? ' ' + (d2.eligible - d2.sent) + ' জনের কাছে যায়নি, পরে আবার চেষ্টা করুন।' : '');
        }, true);
      }
      /* the next 10:30 am: today if it is before 10:30 now, else tomorrow */
      function draw1030() {
        var nowIST = new Date(Date.now() + 5.5 * 3600e3), before = nowIST.getUTCHours() * 60 + nowIST.getUTCMinutes() < 10 * 60 + 20;
        if (!before) return draw(1);
        var ok = L.filter(function (s) { return s.wa_ok; });
        if (!ok.length) return draw(1);
        var body = '<div class="tiny">আজ সকাল ১০:৩০-এ WhatsApp-এ রিফিল মেসেজ যাবে। কাউকে বাদ দিতে টিক তুলে দিন।</div>'
          + ok.map(function (s) { return '<label class="it" style="cursor:pointer"><span><input type="checkbox" class="rb" value="' + s.id + '" checked/> ' + esc(s.patient_name || 'কাস্টমার') + '</span><span>' + esc(String(s.patient_phone).slice(-10)) + '</span></label>'; }).join('');
        box.innerHTML = '';
        confirmCard(box, esc(R[2]) + ': আজ সকাল ১০:৩০-এ ' + ok.length + ' জন', body, '✓ আজ ১০:৩০-এ পাঠাও', async function () {
          var ids = [].map.call(box.querySelectorAll('.rb:checked'), function (c) { return c.value; });
          if (!ids.length) throw new Error('কাউকে টিক দেওয়া নেই।');
          var w = await _supa.rpc('ph_refill_due_on', { p_clinic: _clinicId, p_sale_ids: ids, p_due: ymd });
          if (w.error) throw new Error(/function|does not exist|schema cache/.test(w.error.message) ? 'ডেটাবেসে ph-refill-2.sql চালানো হয়নি।' : w.error.message);
          return ((w.data && w.data.updated != null) ? w.data.updated : ids.length) + ' জনের মেসেজ আজ সকাল ১০:৩০-এ যাবে।';
        }, true);
      }
      /* when: "now" said > "10:30" said > days said > the shop's own setting (⚙ সেটিং, e.g. 30 days) > ask */
      if (nowAsk) draw('now'); else if (at1030 && !Number(p.days)) draw1030(); else draw(Number(p.days) || refDef() || 0);
    },
    attendance_mark: async function (p, box) {
      var W = { present: 'উপস্থিত', absent: 'অনুপস্থিত', half: 'অর্ধেক দিন', leave: 'ছুটি' };
      if (!p.staff || !p.status) { box.innerHTML = '<div class="a">কোন স্টাফ আর কী (উপস্থিত / অনুপস্থিত / অর্ধেক দিন / ছুটি) বলুন, যেমন "রহিমকে আজ উপস্থিত করো"।</div>'; return; }
      var r = await _supa.from('hr_staff').select('*').eq('clinic_id', _clinicId).order('name');
      if (r.error) { box.innerHTML = '<div class="a er">স্টাফের তালিকা পড়া গেল না (এই লগইনে অনুমতি নেই)।</div>'; return; }
      var k = nkey(p.staff), L = (r.data || []).filter(function (s) { var n = nkey(s.name); return s.is_active !== false && n && (n.indexOf(k) >= 0 || k.indexOf(n) >= 0 || n.split(' ')[0] === k.split(' ')[0]); });
      if (!L.length) { box.innerHTML = '<div class="a">"' + esc(p.staff) + '" নামে কোনো স্টাফ পাওয়া গেল না। Staff পাতায় নাম দেখে আবার বলুন।</div>'; return; }
      var day = p.date_from || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      box.innerHTML = L.length > 1 ? '<div class="a">একই নামে কয়েকজন, কোনটা?</div>' : '';
      L.slice(0, 5).forEach(function (s) {
        confirmCard(box, esc(s.name) + (s.designation ? ' · ' + esc(s.designation) : ''), '<div>' + esc(day) + ': <b>' + W[p.status] + '</b></div>', '✓ হাজিরা বসাও', async function () {
          var w = await _supa.rpc('hr_mark', { p_staff: s.id, p_day: day, p_status: p.status, p_note: null });
          if (w.error) throw new Error('বসানো গেল না: ' + w.error.message);
          return esc(s.name) + ': ' + esc(day) + ' ' + W[p.status] + ' বসানো হয়েছে।';
        }, true);
      });
    },
    refill: async function (p, box) {
      var days = Number(p.days) || 0;
      if (!p.customer && !p.phone) { box.innerHTML = '<div class="a">কোন কাস্টমার আর কত দিন পরে বলুন, যেমন "রহিম আলীকে ৩০ দিন পরে রিফিল দাও"।</div>'; return; }
      if (!days) { box.innerHTML = '<div class="a">কত দিন পরে রিফিল মেসেজ যাবে বলুন (৫, ৭, ১০, ১৫, ৩০, ৬০ বা ৯০ দিন)।</div>'; return; }
      var q = _supa.from('ph_sales').select('id,bill_no,patient_name,patient_phone,created_at').eq('clinic_id', _clinicId).eq('cancelled', false).not('patient_phone', 'is', null).order('created_at', { ascending: false }).limit(5);
      q = p.phone ? q.like('patient_phone', '%' + p.phone) : q.ilike('patient_name', '%' + String(p.customer).replace(/[%_]/g, '') + '%');
      var r = await q; var L = r.data || [];
      if (!L.length) { box.innerHTML = '<div class="a">মোবাইল নম্বর সহ এই নামে কোনো বিল পাওয়া গেল না। রিফিলের জন্য বিলে নম্বর থাকা দরকার।</div>'; return; }
      var phonesSeen = {}; L.forEach(function (s) { phonesSeen[String(s.patient_phone).slice(-10)] = 1; });
      var many = Object.keys(phonesSeen).length > 1; if (!many) L = L.slice(0, 1);
      box.innerHTML = '<div class="a">' + (L.length > 1 ? 'একই নামে কয়েকজন, কোনটা?' : 'রিফিল:') + '</div>';
      L.forEach(function (s) {
        var due = new Date(Date.now() + days * 864e5).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        confirmCard(box, esc(s.patient_name || '') + ' · ' + esc(String(s.patient_phone).slice(-10)), '<div class="tiny">বিল ' + esc(s.bill_no || '') + ' · ' + new Date(s.created_at).toLocaleDateString('en-IN') + '</div><div>' + due + ' তারিখে WhatsApp-এ রিফিল মেসেজ যাবে।</div>', '✓ রিফিল সেট করো', async function () {
          var w = await _supa.rpc('ph_set_whatsapp', { p_sale_id: s.id, p_ok: true, p_refill_days: days });
          if (w.error) throw new Error('সেট করা গেল না: ' + w.error.message);
          return 'রিফিল সেট হয়েছে। ' + due + ' তারিখে নিজে থেকে মেসেজ যাবে।';
        }, many);
      });
    }
  };
  function boot() { if (typeof _supa === 'undefined' || !window._clinicId && !(typeof _clinicId !== 'undefined' && _clinicId)) return setTimeout(boot, 800); build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
