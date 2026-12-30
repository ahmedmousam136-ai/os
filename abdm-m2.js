/* abdm-m2.js — ABDM M2 (sandbox): link a patient's admission to their ABHA, so it shows in their ABHA app.
   Opens from the ABHA card ("🔗 ABDM records") or the old sidebar. Lists recent admissions with:
     patient · date · ABHA address (from abdm_abha_links) · status (not linked / linking / linked ✅ / failed)
   "Link to ABHA" asks the abdm-bridge (action cc_link); ABDM answers by callback, so the list refreshes itself.
   Needs: abdm-4.sql, abdm-5.sql, abdm-bridge v6. Load after abha-share.js. Uses the page's own modal styles. */
(function () {
  if (window.__abdmM2) return; window.__abdmM2 = true;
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
  function fmt(d) { if (!d) return '—'; var t = new Date(d); return isNaN(+t) ? String(d) : t.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); }
  var S = { rows: [], links: {}, ccs: {}, busy: {}, err: '', timer: null };

  var css = document.createElement('style');
  css.textContent = '#mod-abdm2{z-index:1000!important}#mod-abdm2 .modal{max-width:680px}' +
    '#mod-abdm2 .m2-p{font-size:12.5px;line-height:1.6;color:var(--text-2,#555);margin:0 0 10px}' +
    '#mod-abdm2 .m2-row{display:flex;gap:10px;align-items:center;justify-content:space-between;border:1px solid var(--border,#e3e3e3);border-radius:10px;padding:9px 12px;margin:0 0 8px;font-size:12.5px}' +
    '#mod-abdm2 .m2-row b{font-weight:600}#mod-abdm2 .m2-meta{color:var(--text-2,#777);font-size:11.5px}' +
    '#mod-abdm2 .m2-ok{color:#12976A;font-weight:600}#mod-abdm2 .m2-bad{color:#C0392B;font-size:11.5px;word-break:break-word}#mod-abdm2 .m2-wait{color:#B7791F;font-weight:600}' +
    '#mod-abdm2 .m2-right{text-align:right;min-width:150px}';
  document.head.appendChild(css);

  async function call(action, body) {
    body = Object.assign({ action: action, clinic_id: cid() }, body || {});
    var r = await sb().functions.invoke('abdm-bridge', { body: body });
    var d = r.data;
    if (r.error) { try { d = await r.error.context.json(); } catch (e) { d = { ok: false, reason: 'network' }; } }
    return d || { ok: false, reason: 'network' };
  }

  async function load() {
    S.err = '';
    if (!sb() || !cid()) { S.err = T('লগইন / ক্লিনিক পাওয়া যায়নি', 'Not signed in'); return; }
    var a = await sb().from('admissions').select('id,patient_id,patient_name,admission_date,discharge_date,status,created_at')
      .eq('clinic_id', cid()).order('created_at', { ascending: false }).limit(40);
    if (a.error) { S.err = a.error.message; return; }
    S.rows = a.data || [];
    var ids = S.rows.map(function (r) { return String(r.patient_id); }).filter(Boolean);
    S.links = {}; S.ccs = {};
    if (ids.length) {
      var l = await sb().from('abdm_abha_links').select('patient_id,abha_address,abha_number').eq('clinic_id', cid()).in('patient_id', ids);
      (l.data || []).forEach(function (x) { S.links[String(x.patient_id)] = x; });
    }
    var c = await sb().from('abdm_care_contexts').select('admission_id,status,last_error,linked_at').eq('clinic_id', cid());
    if (c.error && /does not exist|schema cache/i.test(c.error.message)) { S.err = T('ABDM-এর SQL (abdm-4.sql, abdm-5.sql) চালানো বাকি।', 'Run abdm-4.sql and abdm-5.sql first.'); return; }
    (c.data || []).forEach(function (x) { S.ccs[String(x.admission_id)] = x; });
  }

  function render() {
    var b = $('m2-body'); if (!b) return;
    if (S.err) { b.innerHTML = '<p class="m2-bad">' + esc(S.err) + '</p>'; return; }
    var h = '<p class="m2-p">' + T('রোগীর ভর্তিটা তাঁর ABHA-র সঙ্গে জুড়লে সেটা তাঁর ABHA অ্যাপে দেখাবে। আগে রোগীর ABHA যাচাই/তৈরি করা থাকতে হবে (ABHA কার্ড)।',
      'Linking an admission to the patient\'s ABHA shows it in their ABHA app. The patient needs a verified ABHA first (ABHA card).') + '</p>';
    if (!S.rows.length) h += '<p class="m2-p">' + T('কোনো ভর্তি নেই।', 'No admissions.') + '</p>';
    S.rows.forEach(function (r) {
      var ln = S.links[String(r.patient_id)], cc = S.ccs[String(r.id)], right;
      if (!ln || !ln.abha_address) right = '<span class="m2-meta">' + T('ABHA যুক্ত নেই', 'No ABHA yet') + '</span>';
      else if (cc && cc.status === 'linked') right = '<span class="m2-ok">✅ ' + T('ABHA-তে যুক্ত', 'Linked') + '</span>';
      else if (S.busy[r.id] || (cc && cc.status === 'linking')) right = '<span class="m2-wait">⏳ ' + T('যুক্ত হচ্ছে…', 'Linking…') + '</span>';
      else right = (cc && cc.status === 'failed' ? '<div class="m2-bad">' + esc(cc.last_error || 'failed') + '</div>' : '') +
        '<button type="button" class="qbtn" data-m2-link="' + esc(r.id) + '">' + T(cc ? 'আবার চেষ্টা' : 'ABHA-তে যুক্ত করুন', cc ? 'Try again' : 'Link to ABHA') + '</button>';
      h += '<div class="m2-row"><div><b>' + esc(r.patient_name || '—') + '</b><div class="m2-meta">' + T('ভর্তি', 'Admitted') + ' ' + fmt(r.admission_date || r.created_at) +
        (r.discharge_date ? ' · ' + T('ছুটি', 'Discharged') + ' ' + fmt(r.discharge_date) : '') +
        (ln && ln.abha_address ? ' · ' + esc(ln.abha_address) : '') + '</div></div><div class="m2-right">' + right + '</div></div>';
    });
    b.innerHTML = h;
  }

  async function link(id) {
    if (S.busy[id]) return;
    S.busy[id] = true; render();
    var d = await call('cc_link', { admission_id: id });
    delete S.busy[id];
    if (!d.ok) note(T('হল না: ', 'Failed: ') + (d.message || d.reason || 'error'));
    else note(T('ABDM-কে পাঠানো হল, কয়েক সেকেন্ডে দেখাবে', 'Sent to ABDM — updates in a few seconds'));
    await load(); render();
  }

  async function open() {
    mount(); openModal('mod-abdm2');
    $('m2-body').innerHTML = '<p class="m2-p">' + T('লোড হচ্ছে…', 'Loading…') + '</p>';
    await load(); render();
    clearInterval(S.timer);
    S.timer = setInterval(async function () {
      var ov = $('mod-abdm2'); if (!ov || !ov.classList.contains('open')) { clearInterval(S.timer); return; }
      var waiting = Object.keys(S.ccs).some(function (k) { return S.ccs[k].status === 'linking'; });
      if (waiting) { await load(); render(); }
    }, 5000);
  }
  function mount() {
    if ($('mod-abdm2')) return true;
    if (!document.body) return false;
    var ov = document.createElement('div'); ov.className = 'mod-ov'; ov.id = 'mod-abdm2';
    ov.innerHTML = '<div class="modal" role="dialog" aria-label="ABDM records"><div class="mh"><div class="mtitle">🔗 ' + T('ABDM রেকর্ড (ABHA-তে যুক্ত করা)', 'ABDM records (link to ABHA)') +
      ' <span class="st st-pending">Sandbox</span></div><button class="mclose" type="button" data-m2="close" aria-label="close">✕</button></div><div class="mb" id="m2-body"></div></div>';
    document.body.appendChild(ov);
    return true;
  }
  function addNav() {
    if ($('m2-nav')) return true;
    var after = $('asx-nav') || $('abx-nav'); if (!after) return false;
    var b = document.createElement('button'); b.className = 'nb'; b.id = 'm2-nav'; b.type = 'button';
    b.innerHTML = '<span class="nb-ic">🔗</span><span>' + T('ABDM রেকর্ড', 'ABDM records') + '</span>';
    b.onclick = function () { open(); };
    after.parentNode.insertBefore(b, after.nextSibling);
    return true;
  }

  document.addEventListener('click', function (e) {
    var ov = $('mod-abdm2'); if (!ov || !ov.contains(e.target)) return;
    if (e.target === ov) { closeModal('mod-abdm2'); return; }
    var t = e.target.closest('[data-m2],[data-m2-link]'); if (!t) return;
    if (t.dataset.m2Link) link(t.dataset.m2Link);
    else if (t.dataset.m2 === 'close') closeModal('mod-abdm2');
  });

  /* the new screens (nh-ui.js) live inside #aura-ui's shadow root: add our button to the ABHA card there */
  function aui() { var h = document.getElementById('aura-ui'); return h && h.shadowRoot; }
  var hooked = false, tmr = null;
  function addAuiButton() {
    var r = aui(); if (!r) return false;
    if (!hooked) {
      hooked = true;
      r.addEventListener('click', function (e) {
        var t = e.target.closest && e.target.closest('[data-m2-open]'); if (!t) return;
        e.preventDefault(); e.stopImmediatePropagation(); open();
      }, true);
      new MutationObserver(function () { clearTimeout(tmr); tmr = setTimeout(addAuiButton, 150); }).observe(r, { childList: true, subtree: true });
    }
    var h = r.getElementById('abH'); if (!h) return true;
    var sec = h.closest('section'); if (!sec || sec.querySelector('[data-m2-open]')) return true;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-secondary'; b.setAttribute('data-m2-open', '1');
    b.style.marginLeft = '8px';
    b.textContent = '🔗 ' + T('ABDM রেকর্ড', 'ABDM records');
    sec.appendChild(b);
    return true;
  }

  var tries = 0;
  (function boot() {
    mount();
    var a = addNav(), b = addAuiButton();
    if (++tries < 120 && !(a && b)) setTimeout(boot, 500);
  })();
  window.abdmM2Open = open;
})();
