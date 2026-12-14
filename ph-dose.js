/* AuraScale Pharmacy · "ওষুধ খাওয়ার নিয়ম" (how to take the medicines), in Bengali.
   The shop writes the plan from the doctor's prescription (by tapping, or by telling the AI assistant).
   It is saved with the bill (SQL ph-dose-1.sql) and printed as an extra page in the bill PDF, so it goes
   to the customer on WhatsApp together with the bill. Nothing here ever chooses a dose by itself.
   Works by wrapping posSave / showDone / salePdf / deptMakePdf of pharmacy.html; without the SQL the bill still saves. */
(function () {
  var DOSE = {}, SNAP = null, PDFSALE = null, PAST = null, RXSNAP = null;
  var FOOD = { before: 'খাবারের আগে', after: 'খাবারের পরে', any: 'যেকোনো সময়' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function bnNum(n) {
    n = Number(n) || 0; if (!n) return '—';
    var w = Math.floor(n), f = n - w, s = (w ? String(w) : '') + (Math.abs(f - 0.5) < 0.01 ? '½' : Math.abs(f - 0.25) < 0.01 ? '¼' : f ? String(f).slice(1) : '');
    return s.replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; });
  }
  function bnInt(n) { return String(n).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); }
  function medName(id) { var m = (window.MEDMAP || {})[id]; return m ? m.name : ''; }
  function cartRows() { return (window.CART || []).filter(function (c) { return c.qty > 0; }); }
  function summary(p) {
    if (!p) return '';
    var t = [p.m ? 'সকাল ' + bnNum(p.m) : '', p.a ? 'দুপুর ' + bnNum(p.a) : '', p.n ? 'রাত ' + bnNum(p.n) : ''].filter(Boolean).join(' · ');
    return [t, p.food ? FOOD[p.food] : '', p.days ? bnInt(p.days) + ' দিন' : '', p.note || ''].filter(Boolean).join(' · ');
  }
  function clean(p) {
    p = p || {};
    var o = { m: Math.max(0, Math.min(10, Number(p.m) || 0)), a: Math.max(0, Math.min(10, Number(p.a) || 0)), n: Math.max(0, Math.min(10, Number(p.n) || 0)),
      food: FOOD[p.food] ? p.food : null, days: Number(p.days) > 0 ? Math.min(365, Math.round(Number(p.days))) : null, note: String(p.note || '').slice(0, 120) };
    return (o.m || o.a || o.n || o.food || o.days || o.note) ? o : null;
  }

  window.PHDOSE = {
    set: function (mid, p) { var c = clean(p); if (c) DOSE[mid] = c; else delete DOSE[mid]; badge(); },
    get: function (mid) { return DOSE[mid] || null; },
    summary: summary, open: openEditor, past: function () { return loadPast(); },
    clear: function () { DOSE = {}; badge(); }
  };

  /* ---------- button + editor on the bill screen ---------- */
  function css() {
    if (document.getElementById('phd-css')) return;
    var st = document.createElement('style'); st.id = 'phd-css';
    st.textContent = '#phd-btn{display:inline-flex;align-items:center;gap:6px;margin:6px 0 8px;padding:7px 12px;border-radius:10px;border:1px solid #12976A;background:#effaf5;color:#0b4f3a;font:600 13px system-ui;cursor:pointer}'
      + '#phd-btn .n{background:#12976A;color:#fff;border-radius:9px;padding:1px 7px;font-size:12px}'
      + '#phd-ov{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:99998;display:flex;align-items:flex-start;justify-content:center;padding:24px 12px;overflow:auto}'
      + '#phd-box{background:#fff;border-radius:14px;max-width:760px;width:100%;padding:16px;font:14px system-ui;color:#1f2933;box-shadow:0 20px 50px rgba(0,0,0,.25)}'
      + '#phd-box h3{margin:0 0 4px;font-size:18px;color:#0b4f3a}#phd-box .tiny{font-size:12px;color:#52606d}'
      + '#phd-box .row{border:1px solid #e4e7eb;border-radius:10px;padding:10px;margin-top:10px}#phd-box .nm{font-weight:700;margin-bottom:6px}'
      + '#phd-box .g{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#phd-box label{display:flex;flex-direction:column;font-size:12px;color:#52606d;gap:3px}'
      + '#phd-box select,#phd-box input{font:inherit;padding:6px 8px;border:1px solid #cbd2d9;border-radius:8px;min-width:0}#phd-box input.d{width:70px}#phd-box input.t{width:200px}'
      + '#phd-box .sg{margin-top:6px;font-size:12px;background:#f0f4f8;border:0;border-radius:8px;padding:5px 9px;cursor:pointer;color:#0b4f3a}'
      + '#phd-box .ft{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}#phd-box .ft button{font:600 14px system-ui;padding:9px 16px;border-radius:10px;border:0;cursor:pointer}'
      + '#phd-box .ok{background:#12976A;color:#fff}#phd-box .no{background:#f0f4f8;color:#1f2933}'
      + '@media(max-width:560px){#phd-box input.t{width:100%}}';
    document.head.appendChild(st);
    if (!document.getElementById('phd-font')) { var l = document.createElement('link'); l.id = 'phd-font'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;600;700&display=swap'; document.head.appendChild(l); }
  }
  function badge() {
    var b = document.getElementById('phd-btn'); if (!b) return;
    var rows = cartRows(), n = rows.filter(function (c) { return DOSE[c.medicine_id]; }).length;
    b.innerHTML = '💊 খাওয়ার নিয়ম (বাংলায়)' + (rows.length ? ' <span class="n">' + bnInt(n) + '/' + bnInt(rows.length) + '</span>' : '');
  }
  function mount() {
    var wa = document.getElementById('c-wa');
    if (!wa) return setTimeout(mount, 800);
    if (document.getElementById('phd-btn')) return;
    css();
    var b = document.createElement('button'); b.type = 'button'; b.id = 'phd-btn'; b.onclick = openEditor;
    var lab = wa.closest('label') || wa; lab.parentNode.insertBefore(b, lab);
    badge();
  }
  async function loadPast() {
    if (PAST) return PAST; PAST = {};
    try {
      var r = await _supa.from('ph_sales').select('dose_plan').eq('clinic_id', _clinicId).not('dose_plan', 'is', null).order('created_at', { ascending: false }).limit(300);
      var cnt = {};
      (r.data || []).forEach(function (s) { (s.dose_plan || []).forEach(function (d) {
        var k = String(d.name || '').toLowerCase().trim(), c = clean(d); if (!k || !c) return;
        var j = JSON.stringify(c); cnt[k] = cnt[k] || {}; cnt[k][j] = (cnt[k][j] || 0) + 1;
      }); });
      Object.keys(cnt).forEach(function (k) { var best = Object.keys(cnt[k]).sort(function (a, b) { return cnt[k][b] - cnt[k][a]; })[0]; PAST[k] = JSON.parse(best); });
    } catch (e) {}
    return PAST;
  }
  function opt(vals, cur, lab) { return vals.map(function (v) { return '<option value="' + v + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + lab(v) + '</option>'; }).join(''); }
  async function openEditor() {
    css();
    var rows = cartRows();
    var ov = document.createElement('div'); ov.id = 'phd-ov';
    if (!rows.length) {
      ov.innerHTML = '<div id="phd-box"><h3>ওষুধ খাওয়ার নিয়ম</h3><p>আগে বিলে ওষুধ বসান, তারপর এখানে নিয়ম লিখুন।</p><div class="ft"><button class="no" type="button">ঠিক আছে</button></div></div>';
      ov.querySelector('.no').onclick = function () { ov.remove(); }; document.body.appendChild(ov); return;
    }
    var past = await loadPast(), Q = [0, 0.5, 1, 2, 3];
    var html = '<div id="phd-box"><h3>💊 ওষুধ খাওয়ার নিয়ম</h3><div class="tiny">প্রেসক্রিপশন দেখে লিখুন। এটা বাংলায় বিলের PDF-এর সঙ্গে কাস্টমারের কাছে যাবে। যে ওষুধে কিছু দেবেন না, সেটা কাগজে আসবে না।</div>';
    rows.forEach(function (c, i) {
      var nm = medName(c.medicine_id), p = DOSE[c.medicine_id] || {}, sg = past[String(nm).toLowerCase().trim()];
      html += '<div class="row" data-i="' + i + '"><div class="nm">' + esc(nm) + '</div><div class="g">'
        + ['m', 'a', 'n'].map(function (k) { return '<label>' + { m: 'সকাল ☀️', a: 'দুপুর 🌤', n: 'রাত 🌙' }[k] + '<select data-k="' + k + '">' + opt(Q, p[k] || 0, function (v) { return v ? bnNum(v) + 'টা' : '—'; }) + '</select></label>'; }).join('')
        + '<label>কখন<select data-k="food"><option value="">—</option>' + opt(['before', 'after', 'any'], p.food, function (v) { return FOOD[v]; }) + '</select></label>'
        + '<label>কত দিন<input class="d" data-k="days" inputmode="numeric" value="' + (p.days || '') + '"></label>'
        + '<label>অন্য কথা<input class="t" data-k="note" maxlength="120" placeholder="যেমন: ১ চামচ, গরম জলে" value="' + esc(p.note || '') + '"></label></div>'
        + (sg && !DOSE[c.medicine_id] ? '<button type="button" class="sg" data-sg=\'' + esc(JSON.stringify(sg)) + '\'>আগের মতো: ' + esc(summary(sg)) + ' — বসাও</button>' : '')
        + '</div>';
    });
    html += '<div class="ft"><button class="no" type="button">বাতিল</button><button class="ok" type="button">✓ সেভ</button></div><div class="tiny" style="margin-top:8px">AI সহকারীকেও বলতে পারেন: "Cetirizine রাতে একটা খাবারের পরে পাঁচ দিন"।</div></div>';
    ov.innerHTML = html; document.body.appendChild(ov);
    [].forEach.call(ov.querySelectorAll('.sg'), function (b) {
      b.onclick = function () { var p = JSON.parse(b.getAttribute('data-sg')), row = b.closest('.row');
        ['m', 'a', 'n', 'food', 'days', 'note'].forEach(function (k) { var e = row.querySelector('[data-k="' + k + '"]'); if (e) e.value = p[k] == null ? (k === 'food' || k === 'note' || k === 'days' ? '' : 0) : p[k]; }); b.remove(); };
    });
    ov.querySelector('.no').onclick = function () { ov.remove(); };
    ov.querySelector('.ok').onclick = function () {
      [].forEach.call(ov.querySelectorAll('.row'), function (row) {
        var c = rows[Number(row.getAttribute('data-i'))], p = {};
        [].forEach.call(row.querySelectorAll('[data-k]'), function (e) { p[e.getAttribute('data-k')] = e.value; });
        window.PHDOSE.set(c.medicine_id, p);
      });
      ov.remove();
    };
  }

  /* ---------- save with the bill, print in the PDF ---------- */
  function wrap(name, make) { var orig = window[name]; if (typeof orig !== 'function' || orig._phd) return false; var w = make(orig); w._phd = true; window[name] = w; return true; }
  function hook() {
    var ok = true;
    ok = wrap('posSave', function (orig) { return async function () {
      SNAP = (window.KIND === 'walkin') ? cartRows().filter(function (c) { return DOSE[c.medicine_id]; }).map(function (c) { return Object.assign({ name: medName(c.medicine_id) }, DOSE[c.medicine_id]); }) : null;
      if (SNAP && !SNAP.length) SNAP = null;
      RXSNAP = (window.KIND === 'walkin' && window.RX_PHOTO) ? window.RX_PHOTO : null;
      return orig.apply(this, arguments);
    }; }) && ok;
    ok = wrap('showDone', function (orig) { return async function (sale, fresh) {
      if (fresh && RXSNAP && sale) { sale._rx_data = RXSNAP; RXSNAP = null; if (window.PHRX) PHRX.clear(true); }
      if (fresh && SNAP && sale && sale.id) {
        var plan = SNAP; SNAP = null;
        try { var r = await _supa.rpc('ph_set_dose', { p_sale_id: sale.id, p: plan }); if (!r.error) { sale.dose_plan = r.data || plan; DOSE = {}; badge(); } } catch (e) {}
      }
      if (fresh && sale && sale.id && sale.patient_phone && sale.dose_plan && sale.dose_plan.length) {
        try { var t = await _supa.rpc('rx_share_create', { p_sale_id: sale.id }); if (!t.error && t.data) sale._rx_token = t.data; } catch (e) {}
      }
      return orig.apply(this, arguments);
    }; }) && ok;
    ok = wrap('salePdf', function (orig) { return async function (sale) { PDFSALE = sale; try { return await orig.apply(this, arguments); } finally { PDFSALE = null; } }; }) && ok;
    ok = wrap('deptMakePdf', function (orig) { return async function (o) {
      var s = PDFSALE;
      if (s && o && !o.extra && !o.before && ((s.dose_plan && s.dose_plan.length) || s._rx_data)) {
        o = Object.assign({}, o);
        if (s._rx_token && !s._rx_qr) s._rx_qr = await qr('https://os.aurascale.in/rx.html?t=' + s._rx_token);
        if (s.dose_plan && s.dose_plan.length) o.extra = page(s);
        if (s._rx_data) o.before = rxPage(s);
        try { if (document.fonts) await document.fonts.load('600 16px "Noto Sans Bengali"'); } catch (e) {}
      }
      return orig.call(this, o);
    }; }) && ok;
    /* new WhatsApp number: ask first (template pharmacy_whatsapp_permission), send the bill only after "হ্যাঁ, পাঠান".
       Known customers go the usual way. Any problem with ph-optin -> the usual way, so bills never get stuck. */
    ok = wrap('deptAutoSend', function (orig) { return async function (body) {
      if (body && body.mode === 'pharmacy_bill' && body.sale_id) {
        try {
          var r = await _supa.functions.invoke('ph-optin', { body: { action: 'bill', sale_id: body.sale_id } }), d = r.data;
          if (!r.error && d && d.ok && d.send === false) {
            if (d.asked) return { ok: true, text: '📩 নতুন নম্বর: কাস্টমারের WhatsApp-এ অনুমতির মেসেজ গেছে। "হ্যাঁ, পাঠান" চাপলে বিল নিজে থেকে যাবে।' };
            if (d.said_no) return { ok: false, text: 'এই কাস্টমার আগে WhatsApp-এ "না" বলেছেন, তাই বিল পাঠানো হলো না।' };
          }
        } catch (e) {}
      }
      return orig.apply(this, arguments);
    }; }) && ok;
    ok = wrap('posRender', function (orig) { return function () { var r = orig.apply(this, arguments); try { badge(); } catch (e) {} return r; }; }) && ok;
    return ok;
  }
  function page(sale) {
    var s = sale.seller || {}, shop = s.name || s.clinic_name || '', ph = s.phone || s.clinic_phone || '';
    var d = new Date(sale.created_at || Date.now()), date = d.toLocaleDateString('bn-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
    var F = 'font-family:"Noto Sans Bengali","Noto Sans",Arial,sans-serif;';
    var rows = sale.dose_plan.map(function (p, i) {
      var cell = function (v) { return '<td style="text-align:center;font-size:18px;font-weight:700;color:' + (v ? '#0b4f3a' : '#b0bcb6') + '">' + bnNum(v) + '</td>'; };
      return '<tr style="background:' + (i % 2 ? '#f7faf9' : '#fff') + '"><td style="padding:10px 8px"><div style="font-size:15px;font-weight:700">' + esc(p.name) + '</div>' + (p.note ? '<div style="font-size:13px;color:#4a5b53;margin-top:2px">' + esc(p.note) + '</div>' : '') + '</td>'
        + cell(p.m) + cell(p.a) + cell(p.n)
        + '<td style="font-size:14px">' + (p.food ? FOOD[p.food] : '—') + '</td><td style="text-align:center;font-size:14px">' + (p.days ? bnInt(p.days) + ' দিন' : '—') + '</td></tr>';
    }).join('');
    return '<div class="pg" style="' + F + '">'
      + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:3px solid #12976A;padding-bottom:10px">'
      + '<div><div style="font-size:22px;font-weight:700;color:#0b4f3a;line-height:1.2">' + esc(shop) + '</div><div style="font-size:12px;color:#4a5b53;margin-top:3px">' + esc(String(s.address || s.clinic_address || '').replace(/\n/g, ', ')) + (ph ? ' · ফোন ' + esc(ph) : '') + '</div></div>'
      + '<div style="text-align:right;flex-shrink:0"><div style="font-size:20px;font-weight:700;color:#12976A">ওষুধ খাওয়ার নিয়ম</div><div style="font-size:11.5px;color:#4a5b53">দোকান থেকে লেখা' + (sale._rx_data ? ' · আসল প্রেসক্রিপশন প্রথম পাতায়' : '') + '</div><div style="font-size:12px;color:#4a5b53;margin-top:3px">বিল ' + esc(sale.bill_no || '') + ' · ' + esc(date) + '</div></div></div>'
      + '<div style="margin:14px 0 12px;padding:10px 14px;background:#f4f8f6;border:1px solid #dbe7e1;border-radius:8px;font-size:15px">রোগী: <b>' + esc(sale.patient_name || '') + '</b>' + (sale.doctor ? ' &nbsp;·&nbsp; ডাক্তার: <b>' + esc(sale.doctor) + '</b>' : '') + '</div>'
      + '<table style="width:100%;border-collapse:collapse;table-layout:fixed;' + F + '"><colgroup><col style="width:34%"><col style="width:11%"><col style="width:11%"><col style="width:11%"><col style="width:19%"><col style="width:14%"></colgroup>'
      + '<thead><tr style="background:#12976A;color:#fff;font-size:14px"><th style="text-align:left;padding:9px 8px">ওষুধ</th><th>সকাল ☀️</th><th>দুপুর 🌤</th><th>রাত 🌙</th><th style="text-align:left">কখন</th><th>কত দিন</th></tr></thead><tbody>' + rows + '</tbody></table>'
      + '<div style="font-size:12.5px;color:#4a5b53;margin-top:8px">সংখ্যা মানে কতগুলো খাবেন (ট্যাবলেট / ক্যাপসুল)। ½ মানে আধখানা। "—" মানে সেই সময়ে নয়।</div>'
      + '<div style="margin-top:16px;padding:12px 14px;border:1px solid #f0d9a8;background:#fffaf0;border-radius:8px;font-size:13.5px;line-height:1.6">এই নিয়ম আপনার ডাক্তারের প্রেসক্রিপশন দেখে দোকান থেকে লেখা হয়েছে। কোনো সন্দেহ হলে ডাক্তার বা দোকানে জিজ্ঞেস করুন। নিজে থেকে ওষুধ বন্ধ করবেন না বা বেশি খাবেন না।' + (ph ? '<br>দোকানের ফোন: <b>' + esc(ph) + '</b>' : '') + '</div>'
      + (sale._rx_qr ? '<div style="display:flex;gap:14px;align-items:center;margin-top:16px;padding:12px 14px;border:1px solid #dbe7e1;border-radius:8px"><img src="' + sale._rx_qr + '" style="width:118px;height:118px"><div style="font-size:13px;line-height:1.6"><b style="font-size:14.5px;color:#0b4f3a">অন্য দোকানে দেখাতে এই QR কোড</b><br>দোকান স্ক্যান করলে আপনার WhatsApp-এ অনুমতি চাওয়া হবে। আপনি "হ্যাঁ, দেখান" চাপলে তবেই তারা আসল প্রেসক্রিপশন আর এই তালিকা দেখতে পাবে, ৩০ মিনিটের জন্য।<br><span style="color:#4a5b53">AuraScale-এ যাচাই করা যায়</span></div></div>' : '')
      + '<div class="foot"><span>Powered by AuraScale</span><span>' + esc(shop) + '</span></div></div>';
  }
  /* QR picture (qrcodejs from cdnjs); on any problem the page is simply made without it */
  var QRLIB = null;
  function qr(text) {
    if (!QRLIB) QRLIB = new Promise(function (res, rej) { if (window.QRCode) return res(); var sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
    return QRLIB.then(function () {
      var d = document.createElement('div'); new QRCode(d, { text: text, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M });
      var c = d.querySelector('canvas'); return c ? c.toDataURL('image/png') : '';
    }).catch(function () { QRLIB = null; return ''; });
  }
  window.PHDOSE.page = page;
  /* page 1: the photo of the doctor's own prescription, exactly as taken (nothing written on it) */
  function rxPage(sale) {
    var s = sale.seller || {}, shop = s.name || s.clinic_name || '';
    var d = new Date(sale.created_at || Date.now()).toLocaleDateString('bn-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
    return '<div class="pg" style="font-family:\'Noto Sans Bengali\',\'Noto Sans\',Arial,sans-serif;display:flex;flex-direction:column">'
      + '<div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:3px solid #12976A;padding-bottom:8px;margin-bottom:10px"><div style="font-size:18px;font-weight:700;color:#0b4f3a">ডাক্তারের প্রেসক্রিপশন (আসল ছবি)</div><div style="font-size:12px;color:#4a5b53">' + esc(sale.patient_name || '') + ' · বিল ' + esc(sale.bill_no || '') + ' · ' + esc(d) + '</div></div>'
      + '<div style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden"><img src="' + sale._rx_data + '" style="max-width:100%;max-height:100%;object-fit:contain;border:1px solid #dbe7e1;border-radius:6px"></div>'
      + '<div class="foot"><span>' + esc(shop) + ' · Powered by AuraScale</span><span></span></div></div>';
  }
  /* prescription photo for the next bill: ph-ai.js sets it; pharmacy.html's posSave also stores it with the bill */
  window.PHRX = {
    set: function (dataUrl) { window.RX_PHOTO = dataUrl || ''; try { document.dispatchEvent(new Event('phrx')); } catch (e) {} },
    get: function () { return window.RX_PHOTO || ''; },
    clear: function (saved) { window.RX_PHOTO = ''; try { document.dispatchEvent(new CustomEvent('phrx', { detail: { saved: !!saved } })); } catch (e) {} },
    /* phone camera photo -> at most 1600 px JPEG (about 200-400 KB) */
    shrink: function (file) { return new Promise(function (res, rej) {
      var r = new FileReader(); r.onerror = rej; r.onload = function () { var im = new Image(); im.onerror = rej; im.onload = function () {
        var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.72)); }; im.src = r.result; }; r.readAsDataURL(file); }); }
  };

  function boot() { if (!hook()) return setTimeout(boot, 800); mount(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
