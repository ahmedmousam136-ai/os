/* abha.js — ABDM M1 (sandbox) for the AuraScale nursing home app (nh.html)
   Reception can: create a new ABHA with Aadhaar OTP, verify an existing ABHA (ABHA number or mobile + OTP),
   see / download the ABHA card, and link the ABHA to the patient's record.
   Needs: abdm-2.sql, and the abdm-bridge function v2. Uses the page's own modal and form styles.
   Aadhaar and OTPs go straight to the bridge (which encrypts them for ABDM); they are not kept in this page or the database. */
(function () {
  if (window.__abha) return; window.__abha = true;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sb() { try { return _supa; } catch (e) { return null; } }
  function cid() { try { return _clinicId; } catch (e) { return null; } }
  function note(m) { try { showToast(m); } catch (e) { try { toast(m); } catch (e2) { } } }

  var S = null;   // current flow state
  var ERR = {
    bad_aadhaar: '১২ সংখ্যার Aadhaar নম্বর দিন।', bad_otp: '৬ সংখ্যার OTP দিন।', bad_mobile: '১০ সংখ্যার মোবাইল নম্বর দিন।',
    bad_abha: '১৪ সংখ্যার ABHA নম্বর দিন (যেমন 91-1234-5678-9012)।', bad_address: 'ABHA ঠিকানা ৮–১৮ অক্ষরের হবে: ছোট হাতের অক্ষর, সংখ্যা, ফুটকি বা _ ।',
    not_signed_in: 'আবার লগইন করুন।', not_allowed: 'এই নার্সিং হোমে আপনার অনুমতি নেই।', abdm_not_set: 'ABDM-এর চাবি (secret) সার্ভারে বসানো নেই।',
    no_session: 'ABHA-র সেশন শেষ। আবার OTP দিয়ে যাচাই করুন।', no_txn: 'আবার শুরু থেকে করুন।'
  };

  /* ── styles: only small additions, using the page's colours ── */
  var css = document.createElement('style');
  css.textContent = '#mod-abha{z-index:1000!important}#mod-abha .modal{max-width:560px}' +
    '.abx-sbx{font-size:11px;font-weight:700;color:var(--amber,#b7791f);background:rgba(183,121,31,.1);border-radius:6px;padding:4px 8px;display:inline-block}' +
    '.abx-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}' +
    '.abx-big{border:1px solid var(--border);background:var(--surface);border-radius:var(--r-md,12px);padding:14px;text-align:left;cursor:pointer;color:var(--text-primary);min-height:90px}' +
    '.abx-big b{display:block;font-size:14px;margin-bottom:4px}.abx-big span{font-size:12px;color:var(--text-secondary);line-height:1.45}' +
    '.abx-big:hover,.abx-big:focus-visible{border-color:var(--green);outline:none}' +
    '.abx-p{font-size:12.5px;color:var(--text-secondary);line-height:1.55;margin:0}' +
    '.abx-otp{font-size:24px!important;letter-spacing:.35em;text-align:center;font-weight:700}' +
    '.abx-err{color:var(--red,#d64545);font-size:12.5px;font-weight:600}' +
    '.abx-card{border:1px solid var(--border);border-radius:var(--r-md,12px);padding:12px 14px;display:grid;gap:6px}' +
    '.abx-row{display:flex;justify-content:space-between;gap:12px;font-size:13px}.abx-row span{color:var(--text-tertiary)}.abx-row b{text-align:right;word-break:break-word}' +
    '.abx-chips{display:flex;flex-wrap:wrap;gap:6px}.abx-chip{border:1px solid var(--border);background:var(--bg);border-radius:999px;padding:7px 12px;font-size:12.5px;cursor:pointer;color:var(--text-primary)}' +
    '.abx-chip.on{border-color:var(--green);color:var(--green);font-weight:700}' +
    '.abx-list{display:grid;gap:6px;max-height:300px;overflow:auto}.abx-pt{display:flex;justify-content:space-between;gap:10px;align-items:center;border:1px solid var(--border);border-radius:8px;padding:9px 11px;cursor:pointer;background:var(--surface);text-align:left;color:var(--text-primary)}' +
    '.abx-pt small{display:block;color:var(--text-tertiary);font-size:11.5px}' +
    '.abx-consent{display:flex;gap:10px;align-items:flex-start;font-size:12.5px;line-height:1.55;color:var(--text-secondary);background:var(--bg);border-radius:8px;padding:10px 12px}' +
    '.abx-consent input{width:20px;height:20px;flex-shrink:0;margin-top:2px}' +
    '.abx-img{max-width:100%;border-radius:8px;border:1px solid var(--border)}' +
    '@media(max-width:520px){.abx-two{grid-template-columns:minmax(0,1fr)}}' +
    /* sidebar button: owner and receptionist (doctors and others do not register patients) */
    'body[data-role]:not([data-role="owner"]):not([data-role="receptionist"]) #abx-nav{display:none!important}';
  document.head.appendChild(css);

  /* a "🆔 ABHA" button under every ABHA box (nh.html: #ay-abha · receptionist.html: #ay-abha, #ay-abha-in, #bp-ay-abha) */
  function curPatient() {
    try { if (typeof _currentPatientId !== 'undefined' && _currentPatientId) return _currentPatientId; } catch (e) { }
    try { if (typeof _bpPatientId !== 'undefined' && _bpPatientId) return _bpPatientId; } catch (e) { }
    try { if (typeof _pid !== 'undefined' && _pid) return _pid; } catch (e) { }
    return null;
  }
  function attachAll() {
    ['ay-abha', 'ay-abha-in', 'bp-ay-abha'].forEach(function (id) {
      var box = $(id); if (!box || box.dataset.abx) return;
      box.dataset.abx = '1';
      var c = document.createElement('button'); c.type = 'button'; c.className = 'qbtn'; c.style.marginTop = '6px';
      c.textContent = '🆔 ABHA তৈরি / যাচাই (ABDM)';
      c.onclick = function () { open(curPatient(), function (p) { box.value = p.abha_number || p.abha_address || ''; box.dispatchEvent(new Event('input', { bubbles: true })); }); };
      box.parentNode.appendChild(c);
    });
  }

  /* ── the new AuraScale design (nh-ui.js) draws its own menu inside #aura-ui. There, "ABDM" in the menu and the
        dashboard's ABDM card ("Open") now open this real ABHA screen instead of the old simulated page. ── */
  function aui() { var h = document.getElementById('aura-ui'); return h && h.shadowRoot; }
  var auiHooked = false, auiT = null, linked = null;
  function hookAui() {
    var r = aui(); if (!r) return;
    if (!auiHooked) {
      auiHooked = true;
      r.addEventListener('click', function (e) {
        var t = e.target.closest && e.target.closest('[data-act="nav"][data-v="abdm"],[data-act="abhaModal"]');
        if (!t) return;
        e.preventDefault(); e.stopImmediatePropagation();
        open(null);
      }, true);
      new MutationObserver(function () { clearTimeout(auiT); auiT = setTimeout(fixCard, 120); }).observe(r, { childList: true, subtree: true });
      countLinked();
    }
    fixCard();
  }
  async function countLinked() {
    try { if (!cid() || !sb()) { setTimeout(countLinked, 1500); return; } var q = await sb().from('abdm_abha_links').select('id', { count: 'exact', head: true }).eq('clinic_id', cid()); if (!q.error) { linked = q.count || 0; var r = aui(); var c = r && r.querySelector('[data-abx-real]'); if (c) { c.removeAttribute('data-abx-real'); fixCard(); } } } catch (e) { }
  }
  function fixCard() {
    var r = aui(); if (!r) return;
    var h = r.getElementById('abH'); if (!h) return;
    var sec = h.closest('section'); if (!sec || sec.hasAttribute('data-abx-real')) return;
    sec.setAttribute('data-abx-real', '1');
    sec.innerHTML = '<div class="card-h"><h2 id="abH">ABHA (ABDM)</h2><span class="st st-pending">Sandbox</span></div>' +
      '<p style="color:var(--text-2)">রোগীর ABHA তৈরি বা যাচাই করুন। আসল ABDM sandbox-এর সঙ্গে যুক্ত।' + (linked != null ? ' ABHA যুক্ত রোগী: <b>' + linked + '</b>' : '') + '</p>' +
      '<button class="btn btn-secondary" data-act="nav" data-v="abdm" style="margin-top:10px">🆔 ABHA খুলুন</button>';
  }
  var mo = null, moT = null;
  function watch() { if (mo || !document.body) return; mo = new MutationObserver(function () { clearTimeout(moT); moT = setTimeout(function () { attachAll(); hookAui(); }, 150); }); mo.observe(document.body, { childList: true, subtree: true }); }

  function mount() {
    if ($('mod-abha')) return true;
    if (!document.body) return false;
    var ov = document.createElement('div'); ov.className = 'mod-ov'; ov.id = 'mod-abha';
    ov.innerHTML = '<div class="modal" role="dialog" aria-label="ABHA"><div class="mh"><div class="mtitle">🆔 ABHA (ABDM)</div><button class="mclose" type="button" data-abx="close" aria-label="বন্ধ">✕</button></div><div class="mb" id="abx-body"></div></div>';
    document.body.appendChild(ov);
    // sidebar entry, after "Patients"
    var pt = document.querySelector('#sidebar .sb-nav button[onclick*="\'patients\'"]');
    if (pt && !$('abx-nav')) {
      var b = document.createElement('button'); b.className = 'nb'; b.id = 'abx-nav'; b.type = 'button';
      b.innerHTML = '<span class="nb-ic"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2.5"/><path d="M14 10h4M14 14h3"/></svg></span><span>ABHA (ABDM)</span>';
      b.onclick = function () { open(null); };
      pt.parentNode.insertBefore(b, pt.nextSibling);
    }
    attachAll();
    return true;
  }

  /* ── bridge call ── */
  async function call(action, body) {
    body = Object.assign({ action: action, clinic_id: cid() }, body || {});
    var r = await sb().functions.invoke('abdm-bridge', { body: body });
    var d = r.data;
    if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = { ok: false, reason: 'network' }; } }
    if (!d) d = { ok: false, reason: 'network' };
    return d;
  }
  function errText(d) {
    if (!d) return 'উত্তর পাওয়া গেল না।';
    if (d.reason === 'abdm_error') return 'ABDM বলছে: ' + (d.message || 'error') + (d.status ? ' (' + d.status + ')' : '');
    return ERR[d.reason] || (d.reason === 'network' ? 'ইন্টারনেট দেখে আবার চেষ্টা করুন।' : 'সমস্যা: ' + d.reason);
  }

  /* ── open ── */
  async function open(patientId, onLinked) {
    if (!mount()) return;
    S = { step: 'patient', patient: null, onLinked: onLinked || null, err: '', busy: false };
    openModal('mod-abha');
    if (patientId) { await pickPatient(patientId); } else render();
  }
  window.abhaOpen = open;

  async function pickPatient(id) {
    var r = await sb().from('nh_patients').select('id,full_name,age,gender,uhid,phone').eq('id', id).maybeSingle();
    if (r.error || !r.data) { S.err = 'রোগী পাওয়া গেল না।'; S.step = 'patient'; render(); return; }
    S.patient = r.data;
    var l = await sb().from('abdm_abha_links').select('*').eq('clinic_id', cid()).eq('patient_id', String(id)).maybeSingle();
    S.link = l.error ? null : l.data;
    if (l.error && /abdm_abha_links|does not exist|schema cache/i.test(l.error.message)) S.err = 'ABDM-এর SQL (abdm-2.sql) চালানো বাকি।';
    S.step = 'home'; render();
  }

  /* ── screens ── */
  function head(sub) {
    var p = S.patient;
    return '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><span class="abx-sbx">পরীক্ষার পরিবেশ (sandbox)</span>' +
      (p ? '<span style="font-size:12.5px;color:var(--text-secondary)">রোগী: <b style="color:var(--text-primary)">' + esc(p.full_name) + '</b>' + (p.uhid ? ' · ' + esc(p.uhid) : '') + '</span>' : '') + '</div>' +
      (sub ? '<p class="abx-p"><b style="color:var(--text-primary)">' + sub + '</b></p>' : '') +
      (S.err ? '<div class="abx-err" role="alert">' + esc(S.err) + '</div>' : '');
  }
  function btn(label, act, primary) { return primary ? '<button type="button" class="msub" data-abx="' + act + '"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'অপেক্ষা করুন…' : label) + '</button>' : '<button type="button" class="qbtn" data-abx="' + act + '" style="justify-content:center;font-size:12px;padding:10px 12px">' + label + '</button>'; }
  function field(id, label, attrs) { attrs = attrs || ''; return '<div><label class="flbl" for="' + id + '">' + label + '</label><input ' + (/class=/.test(attrs) ? '' : 'class="finput" ') + 'id="' + id + '" ' + attrs + '></div>'; }
  function profBox(p) {
    if (!p) return '';
    var row = function (k, v) { return v ? '<div class="abx-row"><span>' + k + '</span><b>' + esc(v) + '</b></div>' : ''; };
    return '<div class="abx-card">' + row('ABHA নম্বর', p.abha_number) + row('ABHA ঠিকানা', p.abha_address) + row('নাম', p.name) + row('লিঙ্গ', p.gender) + row('জন্মতারিখ', p.dob) + row('মোবাইল', p.mobile) + '</div>';
  }

  function render() {
    var b = $('abx-body'); if (!b) return;
    var h = '';
    if (S.step === 'patient') {
      h = head('কোন রোগীর ABHA?') + field('abx-q', 'নাম, ফোন বা UHID দিয়ে খুঁজুন', 'autocomplete="off" placeholder="যেমন: Rina বা 98…"') + '<div class="abx-list" id="abx-res"></div>';
    } else if (S.step === 'home') {
      var l = S.link;
      h = head(l ? 'এই রোগীর ABHA আগেই যুক্ত আছে' : 'কী করবেন?') +
        (l ? profBox({ abha_number: l.abha_number, abha_address: l.abha_address, name: l.name, gender: l.gender, dob: l.dob }) + '<p class="abx-p">যুক্ত হয়েছে: ' + esc(new Date(l.created_at).toLocaleString('en-IN')) + '</p>' : '') +
        '<div class="abx-two"><button type="button" class="abx-big" data-abx="c-start"><b>নতুন ABHA তৈরি</b><span>রোগীর Aadhaar দিয়ে, Aadhaar-যুক্ত মোবাইলে OTP যাবে</span></button>' +
        '<button type="button" class="abx-big" data-abx="v-start"><b>আগের ABHA যাচাই</b><span>ABHA নম্বর বা মোবাইল দিয়ে OTP যাচাই</span></button></div>' +
        btn('অন্য রোগী বাছুন', 'to-patient');
    } else if (S.step === 'c_aadhaar') {
      h = head('ধাপ ১ / ৪ · Aadhaar') +
        field('abx-aad', 'রোগীর Aadhaar নম্বর (১২ সংখ্যা)', 'inputmode="numeric" autocomplete="off" maxlength="14" placeholder="xxxx xxxx xxxx"') +
        '<label class="abx-consent"><input type="checkbox" id="abx-ok"><span>রোগীকে পড়ে শোনানো হয়েছে এবং তিনি রাজি: "আমি নিজের ইচ্ছায় আমার Aadhaar দিয়ে ABHA (আয়ুষ্মান ভারত হেলথ অ্যাকাউন্ট) তৈরি করতে সম্মতি দিচ্ছি। আমার পরিচয় যাচাইয়ের জন্য Aadhaar-এর তথ্য UIDAI থেকে নেওয়া হবে। এই হাসপাতাল আমার Aadhaar নম্বর জমা রাখবে না।"<br><small>I voluntarily consent to create my ABHA using Aadhaar-based authentication. The hospital will not store my Aadhaar number.</small></span></label>' +
        btn('OTP পাঠান', 'c-otp', true) + btn('পিছনে', 'to-home');
    } else if (S.step === 'c_otp') {
      h = head('ধাপ ২ / ৪ · OTP') + '<p class="abx-p">Aadhaar-যুক্ত মোবাইলে ৬ সংখ্যার OTP গেছে।' + (S.msg ? ' (' + esc(S.msg) + ')' : '') + '</p>' +
        field('abx-otp', 'OTP', 'class="finput abx-otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6"') +
        field('abx-mob', 'ABHA-র জন্য রোগীর মোবাইল নম্বর', 'inputmode="numeric" maxlength="10" value="' + esc(digits(S.patient && S.patient.phone).slice(-10)) + '"') +
        btn('যাচাই করে ABHA তৈরি করুন', 'c-verify', true) + btn('পিছনে', 'c-start');
    } else if (S.step === 'c_mobile') {
      h = head('ধাপ ৩ / ৪ · মোবাইল যাচাই') + '<p class="abx-p">এই মোবাইল Aadhaar-এর সঙ্গে যুক্ত নয়, তাই আলাদা করে যাচাই করতে হবে। ' + (S.mobSent ? 'মোবাইলে OTP গেছে।' : '') + '</p>' +
        (S.mobSent ? field('abx-motp', 'মোবাইলের OTP', 'class="finput abx-otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6"') + btn('যাচাই করুন', 'c-mverify', true)
          : btn('মোবাইলে OTP পাঠান', 'c-motp', true)) + btn('এই ধাপ বাদ দিন', 'c-address');
    } else if (S.step === 'c_address') {
      h = head('ধাপ ৪ / ৪ · ABHA ঠিকানা') + profBox(S.profile) +
        '<p class="abx-p">একটা ABHA ঠিকানা বাছুন বা নিজে লিখুন (৮–১৮ অক্ষর)। এটা রোগীর হেলথ-ইমেলের মতো।</p>' +
        '<div class="abx-chips">' + (S.sugg || []).slice(0, 8).map(function (x) { return '<button type="button" class="abx-chip' + (S.addr === x ? ' on' : '') + '" data-abx-sugg="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
        field('abx-addr', 'ABHA ঠিকানা', 'autocomplete="off" value="' + esc(S.addr || '') + '" placeholder="যেমন rina.das1990"') +
        btn('ঠিকানা তৈরি করুন', 'c-setaddr', true) + btn('ঠিকানা ছাড়াই এগিয়ে যান', 'to-done');
    } else if (S.step === 'v_start') {
      h = head('আগের ABHA যাচাই') +
        '<div class="abx-chips">' + [['abha-number', 'ABHA নম্বর দিয়ে'], ['mobile', 'মোবাইল দিয়ে']].map(function (x) { return '<button type="button" class="abx-chip' + (S.by === x[0] ? ' on' : '') + '" data-abx-by="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        (S.by === 'abha-number' ? field('abx-val', 'ABHA নম্বর (১৪ সংখ্যা)', 'inputmode="numeric" maxlength="17" placeholder="91-1234-5678-9012"') +
          '<div class="abx-chips">' + [['aadhaar', 'OTP Aadhaar-যুক্ত মোবাইলে'], ['mobile', 'OTP ABHA-র মোবাইলে']].map(function (x) { return '<button type="button" class="abx-chip' + (S.via === x[0] ? ' on' : '') + '" data-abx-via="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>'
          : field('abx-val', 'ABHA-যুক্ত মোবাইল নম্বর', 'inputmode="numeric" maxlength="10" value="' + esc(digits(S.patient && S.patient.phone).slice(-10)) + '"')) +
        btn('OTP পাঠান', 'v-otp', true) + btn('পিছনে', 'to-home');
    } else if (S.step === 'v_otp') {
      h = head('OTP দিন') + '<p class="abx-p">OTP পাঠানো হয়েছে।' + (S.msg ? ' (' + esc(S.msg) + ')' : '') + '</p>' +
        field('abx-otp', 'OTP', 'class="finput abx-otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6"') + btn('যাচাই করুন', 'v-verify', true) + btn('পিছনে', 'v-start');
    } else if (S.step === 'v_pick') {
      h = head('এই মোবাইলে একাধিক ABHA আছে, রোগীর ABHA বাছুন') + '<div class="abx-list">' + (S.accounts || []).map(function (a, i) {
        return '<button type="button" class="abx-pt" data-abx-pick="' + i + '"><span>' + esc(a.name || '') + '<small>' + esc(a.abha_number || '') + ' · ' + esc(a.abha_address || '') + '</small></span><span>›</span></button>'; }).join('') + '</div>';
    } else if (S.step === 'done') {
      var p = S.profile || {}, pt = S.patient || {};
      h = head('ABHA পাওয়া গেছে ✅ মিলিয়ে দেখে রোগীর সঙ্গে যুক্ত করুন') + profBox(p) +
        '<div class="abx-card"><div class="abx-row"><span>হাসপাতালের রেকর্ডে নাম</span><b>' + esc(pt.full_name) + '</b></div><div class="abx-row"><span>বয়স / লিঙ্গ</span><b>' + esc((pt.age || '') + ' / ' + (pt.gender || '')) + '</b></div></div>' +
        '<p class="abx-p">নাম বা লিঙ্গ না মিললে যুক্ত করবেন না। আগে রোগীকে জিজ্ঞেস করুন।</p>' +
        (S.card ? '<img class="abx-img" alt="ABHA card" src="data:' + esc(S.card.mime) + ';base64,' + S.card.base64 + '">' : '') +
        btn('রোগীর সঙ্গে যুক্ত করুন', 'link', true) + (S.xtoken ? btn(S.card ? 'ABHA কার্ড ডাউনলোড' : 'ABHA কার্ড দেখুন', S.card ? 'card-dl' : 'card') : '');
    }
    b.innerHTML = h;
    var first = b.querySelector('input:not([type=checkbox])'); if (first && !S.busy) setTimeout(function () { try { first.focus(); } catch (e) { } }, 30);
  }

  /* ── search patients ── */
  var qT = null;
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'abx-q') { clearTimeout(qT); var v = e.target.value.trim(); qT = setTimeout(function () { search(v); }, 250); }
  });
  async function search(v) {
    var out = $('abx-res'); if (!out) return;
    if (v.length < 2) { out.innerHTML = ''; return; }
    var safe = v.replace(/[%,()]/g, '');
    var r = await sb().from('nh_patients').select('id,full_name,age,gender,uhid,phone').eq('clinic_id', cid())
      .or('full_name.ilike.%' + safe + '%,phone.ilike.%' + safe + '%,uhid.ilike.%' + safe + '%').order('created_at', { ascending: false }).limit(20);
    if (r.error) { out.innerHTML = '<p class="abx-err">' + esc(r.error.message) + '</p>'; return; }
    out.innerHTML = (r.data || []).length ? r.data.map(function (p) { return '<button type="button" class="abx-pt" data-abx-pt="' + esc(p.id) + '"><span>' + esc(p.full_name) + '<small>' + esc([p.uhid, p.age ? p.age + ' বছর' : '', p.gender, p.phone].filter(Boolean).join(' · ')) + '</small></span><span>›</span></button>'; }).join('') : '<p class="abx-p">কেউ পাওয়া গেল না।</p>';
  }
  function digits(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function merge(a, b) { var o = Object.assign({}, a || {}); Object.keys(b || {}).forEach(function (k) { if (b[k] != null && b[k] !== '') o[k] = b[k]; }); return o; }

  /* ── actions ── */
  // show a problem without redrawing (keeps what was typed)
  function showErr(m) { S.err = m; var b = $('abx-body'); if (!b) return; var e = b.querySelector('.abx-err'); if (!e) { e = document.createElement('div'); e.className = 'abx-err'; e.setAttribute('role', 'alert'); var h = b.firstElementChild; b.insertBefore(e, h ? h.nextSibling : null); } e.textContent = m; }
  async function run(fn) { if (S.busy) return; S.busy = true; S.err = ''; render(); try { await fn(); } catch (e) { S.err = 'সমস্যা: ' + (e && e.message || e); } S.busy = false; render(); }
  var A = {
    close: function () { closeModal('mod-abha'); S = null; },
    'to-patient': function () { S.step = 'patient'; S.patient = null; S.err = ''; render(); },
    'to-home': function () { S.step = 'home'; S.err = ''; render(); },
    'c-start': function () { S.step = 'c_aadhaar'; S.err = ''; render(); },
    'c-otp': function () {
      var aad = digits($('abx-aad').value), ok = $('abx-ok').checked;
      if (aad.length !== 12) { showErr(ERR.bad_aadhaar); return; }
      if (!ok) { showErr('রোগীর সম্মতির বাক্সে টিক দিন।'); return; }
      run(async function () {
        var d = await call('enrol_otp', { aadhaar: aad }); aad = '';
        if (!d.ok) { S.err = errText(d); return; }
        S.txn = d.txnId; S.msg = d.message; S.step = 'c_otp';
      });
    },
    'c-verify': function () {
      var otp = digits($('abx-otp').value), mob = digits($('abx-mob').value).slice(-10);
      run(async function () {
        var d = await call('enrol_verify', { txnId: S.txn, otp: otp, mobile: mob });
        if (!d.ok) { S.err = errText(d); return; }
        S.txn = d.txnId; S.profile = d.profile; S.xtoken = d.xtoken; S.mobile = mob; S.method = 'created_aadhaar';
        S.step = d.needMobile ? 'c_mobile' : 'c_address'; S.mobSent = false;
        if (!d.needMobile) await loadSugg();
      });
    },
    'c-motp': function () { run(async function () { var d = await call('mobile_otp', { txnId: S.txn, mobile: S.mobile }); if (!d.ok) { S.err = errText(d); return; } S.txn = d.txnId; S.mobSent = true; }); },
    'c-mverify': function () {
      var otp = digits($('abx-motp').value);
      run(async function () { var d = await call('mobile_verify', { txnId: S.txn, otp: otp }); if (!d.ok) { S.err = errText(d); return; } S.txn = d.txnId; S.step = 'c_address'; await loadSugg(); });
    },
    'c-address': function () { run(async function () { S.step = 'c_address'; await loadSugg(); }); },
    'c-setaddr': function () {
      var a = $('abx-addr').value.trim();
      run(async function () {
        var d = await call('address_set', { txnId: S.txn, address: a });
        if (!d.ok) { S.err = errText(d); return; }
        S.profile = merge(S.profile, { abha_address: d.abha_address });
        S.step = 'done';
      });
    },
    'to-done': function () { S.step = 'done'; S.err = ''; render(); },
    'v-start': function () { S.step = 'v_start'; S.by = S.by || 'abha-number'; S.via = S.via || 'aadhaar'; S.err = ''; render(); },
    'v-otp': function () {
      var v = $('abx-val').value;
      run(async function () {
        var d = await call('login_otp', { by: S.by, via: S.via, value: v });
        if (!d.ok) { S.err = errText(d); return; }
        S.txn = d.txnId; S.scope = d.scope; S.msg = d.message; S.step = 'v_otp';
        S.method = S.by === 'mobile' || S.via === 'mobile' ? 'verified_mobile_otp' : 'verified_aadhaar_otp';
      });
    },
    'v-verify': function () {
      var otp = digits($('abx-otp').value);
      run(async function () {
        var d = await call('login_verify', { txnId: S.txn, otp: otp, scope: S.scope });
        if (!d.ok) { S.err = errText(d); return; }
        S.txn = d.txnId; S.accounts = d.accounts || [];
        if (S.accounts.length > 1 && S.by === 'mobile') { S.ttoken = d.xtoken; S.step = 'v_pick'; return; }
        S.xtoken = d.xtoken; S.profile = S.accounts[0] || null;
        if (S.xtoken) { var pr = await call('profile', { xtoken: S.xtoken }); if (pr.ok && pr.profile) S.profile = merge(S.profile, pr.profile); }
        if (!S.profile) { S.err = 'ABHA পাওয়া গেল না।'; return; }
        S.step = 'done';
      });
    },
    card: function () { run(async function () { var d = await call('card', { xtoken: S.xtoken }); if (!d.ok || !d.base64) { S.err = errText(d.ok ? { reason: 'no_session' } : d); return; } S.card = { mime: d.mime || 'image/png', base64: d.base64 }; }); },
    'card-dl': function () {
      var a = document.createElement('a'); a.href = 'data:' + S.card.mime + ';base64,' + S.card.base64;
      a.download = 'ABHA-' + String((S.profile && S.profile.abha_number) || 'card').replace(/[^0-9a-z-]/gi, '') + (S.card.mime.indexOf('pdf') >= 0 ? '.pdf' : '.png'); document.body.appendChild(a); a.click(); a.remove();
    },
    link: function () {
      var p = S.profile || {}, pt = S.patient;
      if (!pt) { S.err = 'আগে রোগী বাছুন।'; render(); return; }
      run(async function () {
        var row = { clinic_id: cid(), patient_id: String(pt.id), abha_number: p.abha_number || null, abha_address: p.abha_address || null, name: p.name || null, gender: p.gender || null, dob: p.dob || null,
          mobile_last4: (p.mobile || S.mobile || '').replace(/\D/g, '').slice(-4) || null, method: S.method || null, updated_at: new Date().toISOString() };
        var r = await sb().from('abdm_abha_links').upsert(row, { onConflict: 'clinic_id,patient_id' }).select().single();
        if (r.error) { S.err = /does not exist|schema cache/i.test(r.error.message) ? 'ABDM-এর SQL (abdm-2.sql) চালানো বাকি।' : r.error.message; return; }
        S.link = r.data;
        if (S.onLinked) try { S.onLinked(p); } catch (e) { }
        countLinked();
        note('ABHA যুক্ত হল: ' + (pt.full_name || ''));
        S.step = 'home';
      });
    }
  };
  async function loadSugg() {
    var d = await call('address_suggest', { txnId: S.txn });
    S.sugg = d.ok ? d.suggestions || [] : []; S.addr = S.sugg[0] || '';
  }

  document.addEventListener('click', function (e) {
    var ov = $('mod-abha'); if (!ov || !ov.contains(e.target) || !S) return;
    var t = e.target.closest('[data-abx],[data-abx-pt],[data-abx-sugg],[data-abx-by],[data-abx-via],[data-abx-pick]');
    if (!t) { if (e.target === ov) A.close(); return; }
    if (t.dataset.abxPt) { pickPatient(t.dataset.abxPt); return; }
    if (t.dataset.abxSugg) { S.addr = t.dataset.abxSugg; render(); return; }
    if (t.dataset.abxBy) { S.by = t.dataset.abxBy; render(); return; }
    if (t.dataset.abxVia) { S.via = t.dataset.abxVia; render(); return; }
    if (t.dataset.abxPick != null) {
      var acc = S.accounts[+t.dataset.abxPick];
      run(async function () {
        var d = await call('login_pick', { txnId: S.txn, ttoken: S.ttoken, abha_number: acc.abha_number });
        if (!d.ok) { S.err = errText(d); return; }
        S.xtoken = d.xtoken; S.profile = acc;
        var pr = await call('profile', { xtoken: S.xtoken }); if (pr.ok && pr.profile) S.profile = merge(acc, pr.profile);
        S.step = 'done';
      });
      return;
    }
    var f = A[t.dataset.abx]; if (f) f();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !S || !$('mod-abha') || !$('mod-abha').classList.contains('open')) return;
    var p = $('abx-body') && $('abx-body').querySelector('.msub'); if (p && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); p.click(); }
  });

  var tries = 0; (function boot() { if (!mount() && ++tries < 80) { setTimeout(boot, 250); return; } watch(); hookAui(); })();
})();
