/* abha-share.js — ABDM M1 "Scan & Share" (sandbox) for receptionist.html and nh.html
   Sidebar → "ABHA QR (Scan & Share)":
     1. make a test HIP ID (hospital ID) for this nursing home and link it to our ABDM client (sandbox only)
     2. show the counter QR; the patient scans it in the ABHA app and taps Share
     3. the patient appears here with a token number (the bridge saves it in abdm_shares)
   Needs: abdm-3.sql and abdm-bridge v3. Load after abha.js. Uses the page's own modal styles. */
(function () {
  if (window.__abhaShare) return; window.__abhaShare = true;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sb() { try { return _supa; } catch (e) { return null; } }
  function cid() { try { return _clinicId; } catch (e) { return null; } }
  function note(m) { try { showToast(m); } catch (e) { try { toast(m); } catch (e2) { } } }
  function lang() {
    var h = document.getElementById('aura-ui'); if (h && h.lang) return h.lang === 'en' ? 'en' : 'bn';
    try { var b = localStorage.getItem('as-lang') || localStorage.getItem('aurascale_lang'); if (b === 'en') return 'en'; } catch (e) { }
    return 'bn';
  }
  function T(bn, en) { return lang() === 'en' ? en : bn; }
  var QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  var QR_BASE = 'https://phrsbx.abdm.gov.in/share-profile';   // sandbox ABHA app
  var S = { hip: null, linked: false, rows: [], busy: false, msg: '', timer: null };

  var css = document.createElement('style');
  css.textContent = '#mod-abshare{z-index:1000!important}#mod-abshare .modal{max-width:620px}' +
    '#mod-abshare .asx-p{font-size:12.5px;line-height:1.6;color:var(--text-2,#555);margin:0 0 10px}' +
    '#mod-abshare .asx-box{border:1px solid var(--border,#e3e3e3);border-radius:12px;padding:12px 14px;margin:0 0 12px}' +
    '#mod-abshare .asx-row{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;padding:3px 0}#mod-abshare .asx-row b{font-weight:600;text-align:right;word-break:break-all}' +
    '#mod-abshare .asx-qr{display:flex;gap:16px;align-items:center;flex-wrap:wrap}#mod-abshare #asx-qr{background:#fff;padding:8px;border-radius:8px;border:1px solid var(--border,#e3e3e3)}' +
    '#mod-abshare .asx-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}' +
    '#mod-abshare .asx-pt{display:grid;grid-template-columns:54px 1fr auto;gap:10px;align-items:center;border:1px solid var(--border,#e3e3e3);border-radius:10px;padding:10px;margin-bottom:8px}' +
    '#mod-abshare .asx-tok{font-size:20px;font-weight:700;text-align:center;color:#12976A}#mod-abshare .asx-pt.done{opacity:.55}' +
    '#mod-abshare .asx-meta{font-size:11.5px;color:var(--text-3,#777);margin-top:2px}' +
    '#mod-abshare .asx-err{color:#c0392b;font-size:12px;margin:6px 0;word-break:break-word}';
  document.head.appendChild(css);

  function loadScript(src) {
    return new Promise(function (ok, bad) {
      if (window.QRCode) return ok();
      var s = document.createElement('script'); s.src = src; s.onload = function () { ok(); }; s.onerror = bad; document.head.appendChild(s);
    });
  }
  function qrUrl() { return S.hip ? QR_BASE + '?hip-id=' + encodeURIComponent(S.hip.hip_id) + '&counter-id=' + encodeURIComponent(S.hip.counter_id || '1') : ''; }

  async function call(action, body) {
    body = Object.assign({ action: action, clinic_id: cid() }, body || {});
    var r = await sb().functions.invoke('abdm-bridge', { body: body });
    var d = r.data;
    if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = { ok: false, reason: 'network' }; } }
    return d || { ok: false, reason: 'network' };
  }
  function today() { return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10); }

  async function load() {
    if (!sb() || !cid()) return;
    var st = await call('hip_status');
    if (st && st.ok) { S.hip = st.hip; S.linked = !!st.linked; }
    await loadRows();
  }
  async function loadRows() {
    if (!S.hip) { S.rows = []; return; }
    var q = await sb().from('abdm_shares').select('*').eq('clinic_id', cid()).eq('day', today()).order('token_number', { ascending: false }).limit(100);
    if (!q.error) S.rows = q.data || [];
  }

  function render() {
    var b = $('asx-body'); if (!b) return;
    var h = '';
    if (!S.hip) {
      h += '<p class="asx-p">' + T('রোগী রিসেপশনের QR কোড নিজের ABHA অ্যাপে স্ক্যান করে "Share" চাপলে তাঁর নাম, ABHA আর মোবাইল নিজে থেকেই এখানে চলে আসবে, সঙ্গে একটা টোকেন নম্বর।',
        'When a patient scans the counter QR in their ABHA app and taps Share, their name, ABHA and mobile appear here with a token number.') + '</p>' +
        '<div class="asx-box"><p class="asx-p"><b>' + T('ধাপ ১: পরীক্ষার হাসপাতাল-ID (HIP ID) তৈরি', 'Step 1: create a test hospital ID (HIP ID)') + '</b><br>' +
        T('এটা শুধু ABDM Sandbox-এর পরীক্ষার জন্য। আসল HFR ID পরে, Production-এর সময় লাগবে।', 'For ABDM sandbox testing only. A real HFR ID is needed later, for production.') + '</p>' +
        '<label class="flbl" for="asx-name">' + T('নার্সিং হোমের নাম (পরীক্ষার)', 'Nursing home name (test)') + '</label>' +
        '<input class="finput" id="asx-name" maxlength="60" value="AuraScale Test Nursing Home">' +
        (S.msg ? '<div class="asx-err">' + esc(S.msg) + '</div>' : '') +
        '<div class="asx-btns"><button type="button" class="msub" data-asx="setup"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? T('অপেক্ষা করুন…', 'Please wait…') : T('HIP ID তৈরি করুন', 'Create HIP ID')) + '</button></div></div>';
    } else {
      h += '<div class="asx-box"><div class="asx-row"><span>HIP ID</span><b>' + esc(S.hip.hip_id) + '</b></div>' +
        '<div class="asx-row"><span>' + T('নাম', 'Name') + '</span><b>' + esc(S.hip.hip_name || '') + '</b></div>' +
        '<div class="asx-row"><span>' + T('ABDM-এ যুক্ত', 'Linked in ABDM') + '</span><b>' + (S.linked ? '✅' : T('⏳ এখনো দেখাচ্ছে না', '⏳ not showing yet')) + '</b></div>' +
        (S.msg ? '<div class="asx-err">' + esc(S.msg) + '</div>' : '') +
        (S.linked ? '' : '<div class="asx-btns"><button type="button" class="qbtn" data-asx="setup"' + (S.busy ? ' disabled' : '') + '>' + T('আবার যুক্ত করার চেষ্টা', 'Try linking again') + '</button><button type="button" class="qbtn" data-asx="refresh">' + T('আবার দেখুন', 'Check again') + '</button></div>') + '</div>' +
        '<div class="asx-box"><div class="asx-qr"><div id="asx-qr"></div><div style="flex:1;min-width:200px"><p class="asx-p"><b>' + T('কাউন্টারের QR', 'Counter QR') + '</b><br>' +
        T('রোগী ABHA অ্যাপে (Sandbox) Scan বেছে এই QR স্ক্যান করবেন, তারপর Share চাপবেন।', 'The patient opens Scan in the ABHA (sandbox) app, scans this QR and taps Share.') + '</p>' +
        '<div class="asx-btns"><button type="button" class="qbtn" data-asx="print">' + T('QR প্রিন্ট', 'Print QR') + '</button><button type="button" class="qbtn" data-asx="copy">' + T('লিঙ্ক কপি', 'Copy link') + '</button></div></div></div></div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin:6px 0 8px"><b style="font-size:13px">' + T('আজ যাঁরা শেয়ার করেছেন', 'Shared today') + ' (' + S.rows.length + ')</b>' +
        '<button type="button" class="qbtn" data-asx="refresh" style="font-size:12px">' + T('রিফ্রেশ', 'Refresh') + '</button></div>' +
        (S.rows.length ? S.rows.map(function (r) {
          return '<div class="asx-pt' + (r.status === 'done' ? ' done' : '') + '"><div class="asx-tok">' + esc(r.token_number) + '</div><div><b>' + esc(r.name || '—') + '</b>' +
            '<div class="asx-meta">' + esc([r.abha_address, r.abha_number, r.gender, r.dob, r.mobile].filter(Boolean).join(' · ')) + '</div>' +
            (r.address ? '<div class="asx-meta">' + esc(r.address) + '</div>' : '') +
            '<div class="asx-meta">' + esc(new Date(r.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })) + '</div></div>' +
            (r.status === 'done' ? '<span class="asx-meta">✅</span>' : '<button type="button" class="qbtn" data-asx-done="' + esc(r.id) + '" style="font-size:12px">' + T('হয়ে গেছে', 'Done') + '</button>') + '</div>';
        }).join('') : '<p class="asx-p">' + T('এখনো কেউ শেয়ার করেননি। QR স্ক্যান হলে কয়েক সেকেন্ডে এখানে দেখাবে।', 'No one yet. A scan shows here within a few seconds.') + '</p>');
    }
    b.innerHTML = h;
    if (S.hip) drawQr();
  }
  async function drawQr() {
    var box = $('asx-qr'); if (!box) return;
    try { await loadScript(QR_LIB); box.innerHTML = ''; new QRCode(box, { text: qrUrl(), width: 168, height: 168, correctLevel: QRCode.CorrectLevel.M }); }
    catch (e) { box.textContent = T('QR লোড হল না', 'QR did not load'); }
  }

  async function setup() {
    if (S.busy) return;
    S.busy = true; S.msg = ''; render();
    var nm = $('asx-name') ? $('asx-name').value.trim() : (S.hip && S.hip.hip_name) || '';
    var d = await call('hip_setup', { name: nm });
    S.busy = false;
    if (!d.ok) S.msg = T('ABDM বলছে: ', 'ABDM says: ') + (d.message || d.reason || 'error');
    else note(T('HIP ID তৈরি হল', 'HIP ID created'));
    await load(); render();
  }
  function printQr() {
    var img = document.querySelector('#asx-qr img, #asx-qr canvas'); if (!img) return;
    var src = img.tagName === 'CANVAS' ? img.toDataURL() : img.src;
    var w = window.open('', '_blank'); if (!w) return;
    w.document.write('<!doctype html><title>ABHA QR</title><body style="font-family:sans-serif;text-align:center;padding:30px">' +
      '<h2 style="margin:0 0 6px">' + esc(S.hip.hip_name || '') + '</h2><p style="margin:0 0 18px">ABHA অ্যাপে স্ক্যান করে নাম লেখান · Scan with your ABHA app to register</p>' +
      '<img src="' + src + '" style="width:260px;height:260px"><p style="color:#777;font-size:12px;margin-top:14px">ABDM Sandbox · HIP ID ' + esc(S.hip.hip_id) + '</p>' +
      '<script>setTimeout(function(){print()},300)<\/script></body>');
    w.document.close();
  }

  async function open() {
    mount();
    S.msg = ''; openModal('mod-abshare');
    $('asx-body').innerHTML = '<p class="asx-p">' + T('লোড হচ্ছে…', 'Loading…') + '</p>';
    await load(); render();
    clearInterval(S.timer);
    S.timer = setInterval(async function () {
      var ov = $('mod-abshare'); if (!ov || !ov.classList.contains('open')) { clearInterval(S.timer); return; }
      if (!S.hip) return;
      var before = S.rows.length; await loadRows(); if (S.rows.length !== before) render();
    }, 8000);
  }
  function mount() {
    if ($('mod-abshare')) return true;
    if (!document.body) return false;
    var ov = document.createElement('div'); ov.className = 'mod-ov'; ov.id = 'mod-abshare';
    ov.innerHTML = '<div class="modal" role="dialog" aria-label="ABHA QR"><div class="mh"><div class="mtitle">📱 ' + T('ABHA QR · Scan & Share', 'ABHA QR · Scan & Share') +
      ' <span class="st st-pending">Sandbox</span></div><button class="mclose" type="button" data-asx="close" aria-label="close">✕</button></div><div class="mb" id="asx-body"></div></div>';
    document.body.appendChild(ov);
    return true;
  }
  function addNav() {
    if ($('asx-nav')) return true;
    var after = $('abx-nav'); if (!after) return false;
    var b = document.createElement('button'); b.className = 'nb'; b.id = 'asx-nav'; b.type = 'button';
    b.innerHTML = '<span class="nb-ic"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/></svg></span><span>' + T('ABHA QR (Scan & Share)', 'ABHA QR (Scan & Share)') + '</span>';
    b.onclick = function () { open(); };
    after.parentNode.insertBefore(b, after.nextSibling);
    return true;
  }

  document.addEventListener('click', async function (e) {
    var ov = $('mod-abshare'); if (!ov || !ov.contains(e.target)) return;
    if (e.target === ov) { closeModal('mod-abshare'); return; }
    var t = e.target.closest('[data-asx],[data-asx-done]'); if (!t) return;
    if (t.dataset.asxDone) {
      var r = await sb().from('abdm_shares').update({ status: 'done' }).eq('id', t.dataset.asxDone);
      if (r.error) note(r.error.message); await loadRows(); render(); return;
    }
    var a = t.dataset.asx;
    if (a === 'close') closeModal('mod-abshare');
    else if (a === 'setup') setup();
    else if (a === 'refresh') { S.msg = ''; await load(); render(); }
    else if (a === 'print') printQr();
    else if (a === 'copy') { try { await navigator.clipboard.writeText(qrUrl()); note(T('কপি হয়েছে', 'Copied')); } catch (err) { note(qrUrl()); } }
  });

  /* the new screens (nh-ui.js) live inside #aura-ui's shadow root: add our button to the ABHA card there */
  function aui() { var h = document.getElementById('aura-ui'); return h && h.shadowRoot; }
  var auiHooked = false, auiT = null;
  function addAuiButton() {
    var r = aui(); if (!r) return false;
    if (!auiHooked) {
      auiHooked = true;
      r.addEventListener('click', function (e) {
        var t = e.target.closest && e.target.closest('[data-asx-open]');
        if (!t) return;
        e.preventDefault(); e.stopImmediatePropagation(); open();
      }, true);
      new MutationObserver(function () { clearTimeout(auiT); auiT = setTimeout(addAuiButton, 150); }).observe(r, { childList: true, subtree: true });
    }
    var h = r.getElementById('abH'); if (!h) return true;
    var sec = h.closest('section'); if (!sec || sec.querySelector('[data-asx-open]')) return true;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-secondary'; b.setAttribute('data-asx-open', '1');
    b.style.marginLeft = '8px';
    b.textContent = '📱 ' + T('ABHA QR (Scan & Share)', 'ABHA QR (Scan & Share)');
    sec.appendChild(b);
    return true;
  }

  var tries = 0;
  (function boot() {
    mount();
    var a = addNav(), b = addAuiButton();
    if (++tries < 120 && !(a && b)) setTimeout(boot, 500);
  })();
  window.abhaShareOpen = open;
})();
