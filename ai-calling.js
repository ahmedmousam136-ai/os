/* ai-calling.js — AuraScale AI Calling page inside clinic.html (needs ai-calling-1.sql and the ai-calling function)
   Sidebar → "AI Calling": overview, call history, callbacks, setup (doctors, timings, holidays, FAQ) and connect (Sarvam steps).
   Uses the page's own design: .view .sh .st .ss .panel .ph .pt .pb .mcr-mg .mcr-mc .qrow .finput .flbl .msub .qbtn .toggle .empty */
(function () {
  if (window.__aiCalling) return; window.__aiCalling = true;

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(m) { try { showToast(m); } catch (e) { } }
  function cid() { try { return _clinicId; } catch (e) { return null; } }
  function sb() { try { return _supa; } catch (e) { return null; } }
  function baseUrl() { try { return (_supa.supabaseUrl || '').replace(/\/$/, ''); } catch (e) { return ''; } }
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var S = { tab: 'overview', set: null, docs: [], sched: [], hol: [], calls: [], cbs: [], log: [], loaded: false, openCall: null, editDoc: null };

  /* ── styles: only what the page does not already have, all from its variables ── */
  var css = document.createElement('style');
  css.textContent =
    '#v-ai-calling .acx-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0}' +
    '#v-ai-calling .acx-tab{border:1px solid var(--border);background:var(--surface);color:var(--text-secondary);border-radius:999px;padding:8px 14px;font:600 12px/1.2 inherit;cursor:pointer;min-height:36px}' +
    '#v-ai-calling .acx-tab.on{background:var(--blue-bg);border-color:var(--blue-border);color:var(--blue)}' +
    '#v-ai-calling .acx-tab b{font-weight:700;margin-left:4px}' +
    '#v-ai-calling .acx-stack{display:grid;gap:12px}' +
    '#v-ai-calling .acx-mg4{grid-template-columns:repeat(4,minmax(0,1fr))}' +
    '#v-ai-calling .acx-body{padding:14px 15px}' +
    '#v-ai-calling .acx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}' +
    '#v-ai-calling .acx-grid .full{grid-column:1/-1}' +
    '#v-ai-calling .acx-note{font-size:11.5px;color:var(--text-tertiary);line-height:1.55;margin-top:6px}' +
    '#v-ai-calling .acx-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}' +
    '#v-ai-calling .acx-meta{font-size:10.5px;color:var(--text-tertiary);margin-top:2px}' +
    '#v-ai-calling .acx-name{font-size:12.5px;font-weight:600;color:var(--text-primary)}' +
    '#v-ai-calling .acx-tr{margin:10px 0 2px;padding:10px 12px;border-radius:var(--r-sm);background:var(--bg);font-size:12px;line-height:1.6;max-height:320px;overflow:auto}' +
    '#v-ai-calling .acx-tr p{margin:0 0 4px}#v-ai-calling .acx-tr b{color:var(--text-secondary)}' +
    '#v-ai-calling .acx-week{display:grid;gap:6px;margin-top:8px}' +
    '#v-ai-calling .acx-day{display:grid;grid-template-columns:44px repeat(4,minmax(0,1fr));gap:6px;align-items:center}' +
    '#v-ai-calling .acx-day span{font-size:11.5px;font-weight:600;color:var(--text-secondary)}' +
    '#v-ai-calling .acx-day input{min-height:38px;padding:7px 6px;font-size:13px}' +
    '#v-ai-calling .acx-slots{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}' +
    '#v-ai-calling .acx-copy{display:flex;gap:6px;align-items:stretch;margin-top:6px}' +
    '#v-ai-calling .acx-copy input,#v-ai-calling .acx-copy textarea{flex:1;font-size:12px;font-family:ui-monospace,Menlo,monospace}' +
    '#v-ai-calling .acx-steps{margin:0;padding-left:20px;font-size:12.5px;line-height:1.7;color:var(--text-secondary)}' +
    '#v-ai-calling .acx-steps b{color:var(--text-primary)}' +
    '#v-ai-calling .acx-danger{color:var(--red)!important;border-color:var(--red-border,var(--border))!important}' +
    '#v-ai-calling select.finput{appearance:auto}' +
    '@media(max-width:760px){#v-ai-calling .acx-mg4{grid-template-columns:repeat(2,minmax(0,1fr))}#v-ai-calling .acx-grid{grid-template-columns:minmax(0,1fr)}' +
    '#v-ai-calling .acx-day{grid-template-columns:38px repeat(2,minmax(0,1fr))}#v-ai-calling .acx-day .s2{display:none}#v-ai-calling .acx-day.two .s2{display:block}}';
  document.head.appendChild(css);

  var ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/><path d="M15 3h6v6"/><path d="M21 3l-7 7"/></svg>';

  /* ── add the page and the sidebar button ── */
  function mount() {
    if ($('v-ai-calling')) return true;
    var anchor = $('v-missed-calls'); var nav = document.querySelector('#sidebar .sb-nav');
    if (!anchor || !nav) return false;
    try { T.en.nav_ai_calling = 'AI Calling'; if (T.bn) T.bn.nav_ai_calling = 'এআই কলিং'; } catch (e) { }
    try { TABS_KEYS['ai-calling'] = 'nav_ai_calling'; } catch (e) { }
    var v = document.createElement('div'); v.id = 'v-ai-calling'; v.className = 'view';
    anchor.parentNode.insertBefore(v, anchor.nextSibling);
    var btn = document.createElement('button'); btn.className = 'nb'; btn.id = 'acx-nav';
    btn.innerHTML = '<span class="nb-ic">' + ICON + '</span><span data-i18n="nav_ai_calling">AI Calling</span><span class="nb-badge" id="acx-nav-badge" style="display:none">0</span>';
    btn.onclick = function () { nav_('ai-calling', btn); };
    var after = nav.querySelector('button[onclick*="missed-calls"]');
    if (after && after.nextSibling) nav.insertBefore(btn, after.nextSibling); else nav.appendChild(btn);
    return true;
  }
  function nav_(id, btn) { try { nav(id, btn); } catch (e) { } open(); }

  /* ── data ── */
  async function load() {
    var c = cid(), s = sb(); if (!c || !s) return;
    var r = await s.rpc('ac_setup', { p_clinic: c });
    if (r.error) { renderError(r.error.message); return; }
    S.set = r.data;
    var monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    var q = await Promise.all([
      s.from('ac_doctors').select('*').eq('clinic_id', c).order('sort').order('name'),
      s.from('ac_schedules').select('*').eq('clinic_id', c),
      s.from('ac_holidays').select('*').eq('clinic_id', c).gte('day', isoDay(new Date())).order('day'),
      s.from('ac_calls').select('id,interaction_id,direction,caller,started_at,created_at,duration_sec,outcome,appointment_id').eq('clinic_id', c).order('created_at', { ascending: false }).limit(200),
      s.from('ac_callbacks').select('*').eq('clinic_id', c).order('created_at', { ascending: false }).limit(200),
      s.from('ac_tool_log').select('action,ok,created_at').eq('clinic_id', c).order('created_at', { ascending: false }).limit(1)
    ]);
    for (var i = 0; i < q.length; i++) if (q[i].error) { renderError(q[i].error.message); return; }
    S.docs = q[0].data || []; S.sched = q[1].data || []; S.hol = q[2].data || [];
    S.calls = q[3].data || []; S.cbs = q[4].data || []; S.log = q[5].data || [];
    S.loaded = true;
    badge();
  }
  function badge() {
    var n = S.cbs.filter(function (x) { return x.status === 'open'; }).length, b = $('acx-nav-badge');
    if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; }
  }
  function isoDay(d) { var z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
  function when(t) { if (!t) return ''; var d = new Date(t); return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  function mins(sec) { sec = +sec || 0; return sec < 60 ? Math.round(sec) + 's' : Math.floor(sec / 60) + 'm ' + Math.round(sec % 60) + 's'; }
  function outcomePill(o) {
    var m = { booked: ['pb-g', 'Booked'], cancelled: ['pb-a', 'Cancelled'], callback: ['pb-a', 'Callback'], transferred: ['pb-b', 'Transferred'], info: ['pb-b', 'Info'] }[o || 'info'] || ['pb-b', esc(o)];
    return '<span class="pb ' + m[0] + '">' + m[1] + '</span>';
  }

  /* ── page ── */
  async function open() {
    var v = $('v-ai-calling'); if (!v) return;
    if (!S.loaded) v.innerHTML = head() + '<div class="panel"><div class="empty"><div class="empty-t">Loading…</div></div></div>';
    await load();
    render();
  }
  function head() {
    var on = S.set && S.set.enabled, ready = S.docs && S.docs.some(function (d) { return d.active; });
    var pill = on ? '<span class="pb pb-g" style="align-self:flex-start;padding:6px 11px;font-size:10.5px">&#9679; AI receptionist on</span>'
      : '<span class="pb pb-a" style="align-self:flex-start;padding:6px 11px;font-size:10.5px">' + (ready ? 'Off' : 'Setup needed') + '</span>';
    return '<div class="sh"><div><h1 class="st">AI Calling</h1><p class="ss">AI receptionist on your clinic phone · Bengali, Hindi, English · books into your appointment list</p></div>' + pill + '</div>';
  }
  function tabs() {
    var open = S.cbs.filter(function (x) { return x.status === 'open'; }).length;
    var t = [['overview', 'Overview'], ['calls', 'Calls'], ['callbacks', 'Callbacks' + (open ? '<b>' + open + '</b>' : '')], ['setup', 'Setup'], ['connect', 'Connect phone']];
    return '<div class="acx-tabs">' + t.map(function (x) { return '<button class="acx-tab' + (S.tab === x[0] ? ' on' : '') + '" data-acx-tab="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  }
  function render() {
    var v = $('v-ai-calling'); if (!v) return;
    var body = { overview: overview, calls: calls, callbacks: callbacks, setup: setup, connect: connect }[S.tab] || overview;
    v.innerHTML = head() + tabs() + '<div class="acx-stack">' + body() + '</div>';
  }
  function renderError(m) {
    var v = $('v-ai-calling'); if (!v) return;
    var need = /ac_setup|ac_settings|does not exist|schema cache/i.test(m);
    v.innerHTML = head() + '<div class="panel"><div class="empty"><div class="empty-t">' + (need ? 'AI Calling database is not set up yet' : 'Could not load AI Calling') + '</div><div class="empty-s">' + (need ? 'Run ai-calling-1.sql once in Supabase → SQL Editor, then open this page again.' : esc(m)) + '</div></div></div>';
  }

  /* overview */
  function overview() {
    var today = isoDay(new Date()), m0 = today.slice(0, 7);
    var callsToday = S.calls.filter(function (c) { return isoDay(new Date(c.started_at || c.created_at)) === today; }).length;
    var monthCalls = S.calls.filter(function (c) { return isoDay(new Date(c.started_at || c.created_at)).slice(0, 7) === m0; });
    var booked = monthCalls.filter(function (c) { return c.outcome === 'booked'; }).length;
    var minutes = Math.ceil(monthCalls.reduce(function (a, c) { return a + (+c.duration_sec || 0); }, 0) / 60);
    var openCb = S.cbs.filter(function (x) { return x.status === 'open'; });
    var last = S.log[0] ? when(S.log[0].created_at) : '';
    var card = function (l, v, s, col) { return '<div class="mcr-mc"><p class="mcr-mc-lbl">' + l + '</p><p class="mcr-mc-val"' + (col ? ' style="color:var(--' + col + ')"' : '') + '>' + v + '</p><p class="mcr-mc-sub">' + s + '</p></div>'; };
    var html = '<div class="mcr-mg acx-mg4">' + card('Calls today', callsToday, 'Answered by AI') + card('AI bookings', booked, 'This month', 'green') + card('Callbacks', openCb.length, 'Waiting for staff', openCb.length ? 'amber' : '') + card('Minutes', minutes, 'This month · for billing', 'blue') + '</div>';
    if (!S.docs.length || !S.set.enabled) {
      html += '<div class="panel"><div class="ph"><div class="pt">Get started</div></div><div class="acx-body"><ol class="acx-steps">' +
        '<li' + (S.docs.length ? ' style="opacity:.55"' : '') + '><b>Setup</b>: add your doctor(s) and weekly timings. The AI offers only these times.</li>' +
        '<li><b>Check</b>: use "Try it" below to see which times the AI would offer.</li>' +
        '<li><b>Connect phone</b>: follow the steps to give the AI a phone number.</li>' +
        '<li><b>Turn on</b> the AI receptionist in Setup.</li></ol></div></div>';
    }
    html += tryIt();
    html += '<div class="panel"><div class="ph"><div class="pt">Recent calls</div><span class="pb pb-b">' + (last ? 'AI last active ' + esc(last) : 'No calls yet') + '</span></div>' + callRows(S.calls.slice(0, 5)) + '</div>';
    if (openCb.length) html += '<div class="panel"><div class="ph"><div class="pt">Call these patients back</div><span class="pb pb-a">' + openCb.length + ' open</span></div>' + cbRows(openCb.slice(0, 5)) + '</div>';
    return html;
  }
  function tryIt() {
    var docs = S.docs.filter(function (d) { return d.active; });
    if (!docs.length) return '';
    var t = new Date(); t.setDate(t.getDate() + 1);
    return '<div class="panel"><div class="ph"><div class="pt">Try it — which times will the AI offer?</div></div><div class="acx-body">' +
      '<div class="acx-grid"><div><label class="flbl" for="acx-try-doc">Doctor</label><select class="finput" id="acx-try-doc">' + docs.map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="flbl" for="acx-try-date">Date</label><input class="finput" type="date" id="acx-try-date" value="' + isoDay(t) + '"></div></div>' +
      '<div style="margin-top:10px"><button class="qbtn" data-acx="try">Show free times</button></div><div class="acx-slots" id="acx-try-out"></div>' +
      '<p class="acx-note">Times already booked in your dashboard are hidden. Same check the AI does on a real call.</p></div></div>';
  }
  async function runTry() {
    var out = $('acx-try-out'); out.innerHTML = '<span class="acx-meta">Checking…</span>';
    var r = await sb().rpc('ac_preview_slots', { p_clinic: cid(), p_doctor: $('acx-try-doc').value, p_date: $('acx-try-date').value });
    if (r.error) { out.innerHTML = '<span class="acx-meta">' + esc(r.error.message) + '</span>'; return; }
    var sl = (r.data && r.data.slots) || [];
    out.innerHTML = sl.length ? sl.map(function (x) { return '<span class="pb pb-g">' + esc(x) + '</span>'; }).join('') : '<span class="acx-meta">No free time that day (closed, holiday, fully booked or outside the booking window).</span>';
  }

  /* calls */
  function callRows(list) {
    if (!list.length) return '<div class="empty"><div class="empty-t">No calls yet</div><div class="empty-s">When the AI answers a call it will show here with the conversation.</div></div>';
    return list.map(function (c) {
      var isOpen = S.openCall === c.id;
      return '<div class="qrow" style="display:block;cursor:pointer" data-acx-call="' + esc(c.id) + '"><div class="acx-row"><div><div class="acx-name">' + esc(c.caller || 'Unknown number') + '</div>' +
        '<div class="acx-meta">' + esc(when(c.started_at || c.created_at)) + ' · ' + mins(c.duration_sec) + (c.direction === 'outbound' ? ' · outgoing' : '') + '</div></div>' + outcomePill(c.outcome) + '</div>' +
        (isOpen ? '<div class="acx-tr" id="acx-tr-' + esc(c.id) + '">Loading conversation…</div>' : '') + '</div>';
    }).join('');
  }
  function calls() { return '<div class="panel"><div class="ph"><div class="pt">Call history</div><span class="pb pb-b">' + S.calls.length + ' calls</span></div>' + callRows(S.calls) + '</div>'; }
  async function showTranscript(id) {
    S.openCall = S.openCall === id ? null : id; render();
    if (!S.openCall) return;
    var r = await sb().from('ac_calls').select('transcript').eq('id', id).single();
    var box = $('acx-tr-' + id); if (!box) return;
    var tr = (r.data && r.data.transcript) || [];
    box.innerHTML = tr.length ? tr.map(function (t) { return '<p><b>' + (t.role === 'agent' ? 'AI' : 'Caller') + ':</b> ' + esc(t.indic_text || t.en_text || '') + '</p>'; }).join('') : 'No conversation text was saved for this call.';
  }

  /* callbacks */
  function cbRows(list) {
    if (!list.length) return '<div class="empty"><div class="empty-t">No callbacks</div><div class="empty-s">When the AI cannot answer something, it saves the caller here for your staff.</div></div>';
    return list.map(function (x) {
      return '<div class="qrow"><div style="min-width:0"><div class="acx-name">' + esc(x.name || 'Caller') + ' · <a href="tel:' + esc((x.phone || '').replace(/\s/g, '')) + '" style="color:var(--blue)">' + esc(x.phone) + '</a></div>' +
        '<div class="acx-meta">' + esc(x.reason || 'No reason given') + ' · ' + esc(when(x.created_at)) + '</div></div>' +
        (x.status === 'open' ? '<button class="qbtn" data-acx-done="' + esc(x.id) + '">Done</button>' : '<span class="pb pb-g">Done</span>') + '</div>';
    }).join('');
  }
  function callbacks() {
    var o = S.cbs.filter(function (x) { return x.status === 'open'; }), d = S.cbs.filter(function (x) { return x.status !== 'open'; }).slice(0, 30);
    return '<div class="panel"><div class="ph"><div class="pt">To call back</div><span class="pb pb-a">' + o.length + ' open</span></div>' + cbRows(o) + '</div>' +
      (d.length ? '<div class="panel"><div class="ph"><div class="pt">Done recently</div></div>' + cbRows(d) + '</div>' : '');
  }
  async function cbDone(id) {
    var r = await sb().rpc('ac_callback_done', { p_id: id });
    if (r.error) { toast(r.error.message); return; }
    S.cbs.forEach(function (x) { if (x.id === id) x.status = 'done'; }); badge(); render();
  }

  /* setup */
  function field(id, label, val, type, ph, full) {
    return '<div' + (full ? ' class="full"' : '') + '><label class="flbl" for="' + id + '">' + label + '</label><input class="finput" id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" placeholder="' + esc(ph || '') + '"></div>';
  }
  function setup() {
    var s = S.set || {};
    var html = '<div class="panel"><div class="ph"><div class="pt">AI receptionist</div><div style="display:flex;align-items:center;gap:8px"><span class="acx-meta">' + (s.enabled ? 'On' : 'Off') + '</span><button class="toggle ' + (s.enabled ? 'on' : 'off') + '" data-acx="toggle" aria-label="Turn AI receptionist on or off"><span class="tknob"></span></button></div></div><div class="acx-body"><div class="acx-grid">' +
      field('acx-name', 'Clinic name the AI says', s.display_name, 'text', 'e.g. Spandan Clinic') +
      field('acx-transfer', 'Transfer number (staff phone)', s.transfer_number, 'tel', '+91 98xxxxxxxx') +
      field('acx-address', 'Address', s.address, 'text', 'Full address the AI can read out', true) +
      field('acx-maps', 'Google Maps link', s.maps_link, 'url', 'https://maps.app.goo.gl/…', true) +
      field('acx-fee', 'Fees and payment note', s.fee_note, 'text', 'e.g. Consultation ₹300, UPI and cash accepted', true) +
      field('acx-slot', 'Minutes per patient', s.slot_minutes, 'number', '15') +
      field('acx-ahead', 'Book how many days ahead', s.days_ahead, 'number', '7') +
      '</div><p class="acx-note">The AI says only what is written here and in the FAQ. It never gives medical advice, medicine names or doses.</p>' +
      '<div style="margin-top:12px"><button class="msub" data-acx="save-set" style="width:auto;padding:10px 18px">Save</button></div></div></div>';

    // doctors
    html += '<div class="panel"><div class="ph"><div class="pt">Doctors and weekly timings</div><button class="qbtn" data-acx="add-doc">+ Add doctor</button></div>';
    if (!S.docs.length && S.editDoc == null) {
      var dn = ''; try { dn = DB[mkt].doc.name || ''; } catch (e) { }
      S.editDoc = { id: null, name: dn, speciality: '', fee: '', active: true };
    }
    if (S.editDoc) html += docEditor(S.editDoc);
    html += S.docs.map(function (d) {
      var mine = S.sched.filter(function (x) { return x.doctor_id === d.id; });
      var days = DAYS.filter(function (_, i) { return mine.some(function (x) { return x.weekday === i; }); });
      return '<div class="qrow"><div style="min-width:0"><div class="acx-name">' + esc(d.name) + (d.active ? '' : ' <span class="pb pb-a">Off</span>') + '</div>' +
        '<div class="acx-meta">' + esc(d.speciality || 'Doctor') + (d.fee != null && d.fee !== '' ? ' · ₹' + esc(d.fee) : '') + ' · ' + (days.length ? esc(days.join(', ')) : 'no timings yet') + '</div></div>' +
        '<button class="qbtn" data-acx-edit="' + esc(d.id) + '">Edit</button></div>';
    }).join('') + '</div>';

    // holidays
    html += '<div class="panel"><div class="ph"><div class="pt">Holidays and leave</div></div><div class="acx-body"><div class="acx-grid">' +
      '<div><label class="flbl" for="acx-hday">Date</label><input class="finput" type="date" id="acx-hday" min="' + isoDay(new Date()) + '"></div>' +
      '<div><label class="flbl" for="acx-hdoc">Who</label><select class="finput" id="acx-hdoc"><option value="">Whole clinic closed</option>' + S.docs.map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.name) + ' on leave</option>'; }).join('') + '</select></div>' +
      '</div><div style="margin-top:10px"><button class="qbtn" data-acx="add-hol">Add</button></div></div>' +
      S.hol.map(function (h) {
        var d = S.docs.filter(function (x) { return x.id === h.doctor_id; })[0];
        return '<div class="qrow"><div class="acx-name">' + esc(new Date(h.day + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })) + ' · <span class="acx-meta">' + (d ? esc(d.name) + ' on leave' : 'Clinic closed') + '</span></div><button class="qbtn" data-acx-delhol="' + esc(h.id) + '">Remove</button></div>';
      }).join('') + '</div>';

    // FAQ
    var faq = (S.set && S.set.faq) || [];
    html += '<div class="panel"><div class="ph"><div class="pt">Questions callers ask (FAQ)</div><button class="qbtn" data-acx="add-faq">+ Add</button></div><div class="acx-body" id="acx-faq">' +
      (faq.length ? '' : '<p class="acx-note" style="margin:0">e.g. "Is parking available?" → "Yes, in front of the clinic." Add only facts you are sure of.</p>') +
      faq.map(function (f, i) { return faqRow(f, i); }).join('') +
      '<div style="margin-top:12px"><button class="msub" data-acx="save-faq" style="width:auto;padding:10px 18px">Save FAQ</button></div></div></div>';
    return html;
  }
  function faqRow(f, i) {
    return '<div class="acx-grid acx-faq-row" style="margin-bottom:10px"><div><label class="flbl">Question</label><input class="finput acx-fq" value="' + esc(f.q) + '"></div>' +
      '<div><label class="flbl">Answer</label><div style="display:flex;gap:6px"><input class="finput acx-fa" value="' + esc(f.a) + '"><button class="qbtn acx-danger" data-acx-delfaq="' + i + '" aria-label="Remove">✕</button></div></div></div>';
  }
  function docEditor(d) {
    var mine = S.sched.filter(function (x) { return x.doctor_id === d.id; });
    var week = DAYS.map(function (n, i) {
      var ss = mine.filter(function (x) { return x.weekday === i; }).sort(function (a, b) { return a.start_time < b.start_time ? -1 : 1; });
      var v = function (k, j) { return ss[j] ? String(ss[j][k]).slice(0, 5) : ''; };
      return '<div class="acx-day' + (ss[1] ? ' two' : '') + '"><span>' + n + '</span>' +
        '<input class="finput" type="time" data-w="' + i + '" data-k="s1" value="' + v('start_time', 0) + '" aria-label="' + n + ' from">' +
        '<input class="finput" type="time" data-w="' + i + '" data-k="e1" value="' + v('end_time', 0) + '" aria-label="' + n + ' to">' +
        '<input class="finput s2" type="time" data-w="' + i + '" data-k="s2" value="' + v('start_time', 1) + '" aria-label="' + n + ' evening from">' +
        '<input class="finput s2" type="time" data-w="' + i + '" data-k="e2" value="' + v('end_time', 1) + '" aria-label="' + n + ' evening to"></div>';
    }).join('');
    return '<div class="acx-body" style="border-bottom:1px solid var(--border)"><div class="acx-grid">' +
      field('acx-dname', 'Doctor name', d.name, 'text', 'Dr. …') + field('acx-dspec', 'Speciality', d.speciality, 'text', 'e.g. General Physician') +
      field('acx-dfee', 'Fee (₹)', d.fee, 'number', '300') +
      '<div><label class="flbl">Taking bookings</label><button class="toggle ' + (d.active ? 'on' : 'off') + '" data-acx="doc-active" aria-label="Doctor taking bookings"><span class="tknob"></span></button></div></div>' +
      '<label class="flbl" style="margin-top:14px">Weekly timings (morning · evening). Leave a day empty if the doctor does not sit that day.</label>' +
      '<div class="acx-week" id="acx-week">' + week + '</div>' +
      '<p class="acx-note">On a phone, the evening boxes appear when a day already has two sittings. <a href="#" data-acx="show-eve" style="color:var(--blue)">Show evening boxes</a></p>' +
      '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="msub" data-acx="save-doc" style="width:auto;padding:10px 18px">Save doctor</button><button class="qbtn" data-acx="cancel-doc">Cancel</button>' +
      (d.id ? '<button class="qbtn acx-danger" data-acx="del-doc">Remove doctor</button>' : '') + '</div></div>';
  }

  async function saveSettings() {
    var n = function (id, def) { var x = parseInt($(id).value, 10); return isNaN(x) ? def : x; };
    var patch = {
      display_name: $('acx-name').value.trim() || null, transfer_number: $('acx-transfer').value.trim() || null,
      address: $('acx-address').value.trim() || null, maps_link: $('acx-maps').value.trim() || null, fee_note: $('acx-fee').value.trim() || null,
      slot_minutes: Math.min(120, Math.max(5, n('acx-slot', 15))), days_ahead: Math.min(60, Math.max(0, n('acx-ahead', 7))), updated_at: new Date().toISOString()
    };
    var r = await sb().from('ac_settings').update(patch).eq('clinic_id', cid()).select().single();
    if (r.error) { toast('Could not save: ' + r.error.message); return; }
    S.set = r.data; toast('Saved'); render();
  }
  async function toggleOn() {
    if (!S.set.enabled && !S.docs.some(function (d) { return d.active; })) { toast('Add a doctor with timings first'); return; }
    var r = await sb().from('ac_settings').update({ enabled: !S.set.enabled, updated_at: new Date().toISOString() }).eq('clinic_id', cid()).select().single();
    if (r.error) { toast(r.error.message); return; }
    S.set = r.data; toast(S.set.enabled ? 'AI receptionist is on' : 'AI receptionist is off'); render();
  }
  function readWeek() {
    var rows = [], bad = '';
    for (var i = 0; i < 7; i++) {
      [['s1', 'e1'], ['s2', 'e2']].forEach(function (p) {
        var s = document.querySelector('#acx-week input[data-w="' + i + '"][data-k="' + p[0] + '"]').value;
        var e = document.querySelector('#acx-week input[data-w="' + i + '"][data-k="' + p[1] + '"]').value;
        if (!s && !e) return;
        if (!s || !e || e <= s) { bad = DAYS[i]; return; }
        rows.push({ weekday: i, start_time: s, end_time: e });
      });
    }
    return bad ? { error: 'Check the timings for ' + bad + ' (end must be after start).' } : { rows: rows };
  }
  async function saveDoc() {
    var name = $('acx-dname').value.trim(); if (!name) { toast('Enter the doctor name'); return; }
    var wk = readWeek(); if (wk.error) { toast(wk.error); return; }
    var feeV = $('acx-dfee').value.trim();
    var row = { clinic_id: cid(), name: name, speciality: $('acx-dspec').value.trim() || null, fee: feeV === '' ? null : +feeV, active: !!S.editDoc.active };
    var r = S.editDoc.id ? await sb().from('ac_doctors').update(row).eq('id', S.editDoc.id).select().single() : await sb().from('ac_doctors').insert(row).select().single();
    if (r.error) { toast('Could not save: ' + r.error.message); return; }
    var id = r.data.id;
    var del = await sb().from('ac_schedules').delete().eq('doctor_id', id);
    if (del.error) { toast(del.error.message); return; }
    if (wk.rows.length) {
      var ins = await sb().from('ac_schedules').insert(wk.rows.map(function (x) { return { clinic_id: cid(), doctor_id: id, weekday: x.weekday, start_time: x.start_time, end_time: x.end_time }; }));
      if (ins.error) { toast(ins.error.message); return; }
    }
    S.editDoc = null; toast('Doctor saved'); await load(); render();
  }
  async function delDoc() {
    if (!S.editDoc || !S.editDoc.id) return;
    var b = document.querySelector('[data-acx="del-doc"]');
    if (b && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to remove'; return; }
    var r = await sb().from('ac_doctors').delete().eq('id', S.editDoc.id);
    if (r.error) { toast(r.error.message); return; }
    S.editDoc = null; await load(); render();
  }
  async function addHoliday() {
    var day = $('acx-hday').value; if (!day) { toast('Choose a date'); return; }
    var r = await sb().from('ac_holidays').insert({ clinic_id: cid(), day: day, doctor_id: $('acx-hdoc').value || null });
    if (r.error) { toast(r.error.message); return; }
    await load(); render();
  }
  async function delHoliday(id) {
    var r = await sb().from('ac_holidays').delete().eq('id', id);
    if (r.error) { toast(r.error.message); return; }
    await load(); render();
  }
  function readFaq() {
    var out = []; document.querySelectorAll('#acx-faq .acx-faq-row').forEach(function (row) {
      var q = row.querySelector('.acx-fq').value.trim(), a = row.querySelector('.acx-fa').value.trim();
      if (q && a) out.push({ q: q.slice(0, 200), a: a.slice(0, 500) });
    }); return out;
  }
  async function saveFaq() {
    var r = await sb().from('ac_settings').update({ faq: readFaq(), updated_at: new Date().toISOString() }).eq('clinic_id', cid()).select().single();
    if (r.error) { toast(r.error.message); return; }
    S.set = r.data; toast('FAQ saved'); render();
  }

  /* connect */
  function agentPrompt() {
    var name = (S.set && S.set.display_name) || 'the clinic';
    return 'You are the AI phone receptionist of ' + name + '. You are an AI assistant, not a human, and you must say so if asked.\n\n' +
      'Greeting (Bengali first): "নমস্কার, ' + name + '-এ ফোন করার জন্য ধন্যবাদ। আমি ক্লিনিকের AI সহকারী। এই কলের কথা লিখে রাখা হয়। কীভাবে সাহায্য করতে পারি?"\n' +
      'Language: start in Bengali. If the caller speaks Hindi or English, reply in that language from then on. Keep every reply to one or two short sentences.\n\n' +
      'Facts: at the start of the call, call tool:clinic_info. Use only facts from the tools (doctors, fees, timings, address, FAQ). Never guess or invent anything. If you do not know, offer a callback.\n\n' +
      'Booking: 1) ask which doctor or speciality if there is more than one doctor; 2) ask which day; 3) call tool:check_slots; 4) offer two or three of the free times; 5) ask the patient\'s name; 6) use the caller\'s number unless they give another 10-digit mobile number; 7) call tool:book_appointment; 8) only when the tool reply says "Booked and saved", repeat the day, date and time clearly. If the tool says the time is not free, offer the other times it gives.\n' +
      'Change or cancel: call tool:find_booking, then tool:change_booking or tool:cancel_booking. Only bookings made from the caller\'s own number can be changed.\n\n' +
      'Medical questions: never diagnose, never name or suggest medicines, never change a dose. Say a doctor will advise, and offer a booking or a callback (tool:request_callback).\n' +
      'Emergency (chest pain, breathing trouble, fainting, heavy bleeding, stroke signs, poisoning): tell the caller to call 112 or go to the nearest hospital emergency now. Do not book.\n' +
      'Staff: if the caller asks for a person, or you cannot help, use call_transfer when available; otherwise call tool:request_callback.\n' +
      'Privacy: never tell anyone about another patient. If a tool fails, do not confirm anything; apologise and offer a callback.';
  }
  function copyBox(id, val, area) {
    return '<div class="acx-copy">' + (area ? '<textarea class="finput" id="' + id + '" rows="8" readonly>' + esc(val) + '</textarea>' : '<input class="finput" id="' + id + '" readonly value="' + esc(val) + '">') +
      '<button class="qbtn" data-acx-copy="' + id + '">Copy</button></div>';
  }
  function connect() {
    var base = baseUrl() + '/functions/v1/ai-calling?t=' + encodeURIComponent(S.set.tool_token) + '&a=';
    var tools = [['clinic_info', 'info', 'Clinic facts: doctors, fees, timings, address, FAQ'], ['check_slots', 'slots', 'Free times. Inputs: date, doctor'],
      ['book_appointment', 'book', 'Book. Inputs: date, time, name, phone, doctor, reason'], ['find_booking', 'find', "Caller's upcoming bookings"],
      ['change_booking', 'reschedule', 'Move a booking. Inputs: date, time, doctor'], ['cancel_booking', 'cancel', "Cancel the caller's booking"],
      ['request_callback', 'callback', 'Save a callback for staff. Inputs: name, reason']];
    var last = S.log[0] ? when(S.log[0].created_at) + (S.log[0].ok ? '' : ' (last one failed)') : 'never';
    return '<div class="panel"><div class="ph"><div class="pt">How the phone part works</div><span class="pb pb-b">AI last contacted: ' + esc(last) + '</span></div><div class="acx-body">' +
      '<ol class="acx-steps">' +
      '<li>In <b>Sarvam</b> (dashboard.sarvam.ai) create a <b>Voice Agent</b> and paste the instructions below.</li>' +
      '<li>Add the <b>7 tools</b> below as <b>HTTPS tools</b> (method POST, auth <b>Bearer token</b> = the AC_TOOL_SECRET you saved in Supabase). In each tool body add <b>caller</b> = User Identifier and <b>interaction_id</b> = Interaction ID.</li>' +
      '<li>Turn on <b>Call forwarding</b> to your transfer number if you want staff transfer.</li>' +
      '<li>Rent a number (<b>Deploy → Phone Numbers</b>, KYC needed) and create an <b>Inbound deployment</b> for this agent.</li>' +
      '<li>Set the deployment <b>webhook</b> to the after-call link below, with header <b>x-aurascale-secret</b> = AC_TOOL_SECRET.</li>' +
      '<li>Call the number from your own phone and book a test appointment. It should appear in your Dashboard.</li></ol>' +
      '<p class="acx-note">Keep the secret and these links private. Anyone with both could book appointments for this clinic.</p></div></div>' +
      '<div class="panel"><div class="ph"><div class="pt">1 · Agent instructions</div></div><div class="acx-body">' + copyBox('acx-prompt', agentPrompt(), true) + '</div></div>' +
      '<div class="panel"><div class="ph"><div class="pt">2 · Tools (HTTPS, POST)</div></div><div class="acx-body">' +
      tools.map(function (t) { return '<div style="margin-bottom:12px"><div class="acx-name">' + t[0] + '</div><div class="acx-meta">' + esc(t[2]) + '</div>' + copyBox('acx-t-' + t[1], base + t[1]) + '</div>'; }).join('') + '</div></div>' +
      '<div class="panel"><div class="ph"><div class="pt">3 · After-call webhook</div></div><div class="acx-body">' + copyBox('acx-hook', base + 'webhook') +
      '<p class="acx-note">Saves each call (time, length, conversation) to Call history.</p></div></div>' +
      '<div class="panel"><div class="ph"><div class="pt">Security</div></div><div class="acx-body"><p class="acx-note" style="margin:0 0 10px">If these links were shared by mistake, make a new link. The old one stops working at once, and you must paste the new links into Sarvam again.</p>' +
      '<button class="qbtn acx-danger" data-acx="new-token">Make a new link</button></div></div>';
  }
  async function newToken() {
    var b = document.querySelector('[data-acx="new-token"]');
    if (b && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again — old links will stop'; return; }
    var r = await sb().rpc('ac_new_token', { p_clinic: cid() });
    if (r.error) { toast(r.error.message); return; }
    S.set.tool_token = r.data; toast('New link made. Update the tools in Sarvam.'); render();
  }
  async function copy(id) {
    var el = $(id); if (!el) return;
    try { await navigator.clipboard.writeText(el.value); toast('Copied'); } catch (e) { el.select(); try { document.execCommand('copy'); toast('Copied'); } catch (e2) { toast('Select and copy'); } }
  }

  /* ── clicks ── */
  document.addEventListener('click', function (e) {
    var v = $('v-ai-calling'); if (!v || !v.contains(e.target)) return;
    var t = e.target.closest('[data-acx-tab],[data-acx],[data-acx-call],[data-acx-done],[data-acx-edit],[data-acx-delhol],[data-acx-delfaq],[data-acx-copy]');
    if (!t) return;
    if (t.dataset.acxTab) { S.tab = t.dataset.acxTab; S.openCall = null; render(); return; }
    if (t.dataset.acxDone) { e.stopPropagation(); cbDone(t.dataset.acxDone); return; }
    if (t.dataset.acxCall) { if (e.target.closest('a')) return; showTranscript(t.dataset.acxCall); return; }
    if (t.dataset.acxEdit) { var d = S.docs.filter(function (x) { return x.id === t.dataset.acxEdit; })[0]; S.editDoc = d ? Object.assign({}, d) : null; render(); return; }
    if (t.dataset.acxDelhol) { delHoliday(t.dataset.acxDelhol); return; }
    if (t.dataset.acxDelfaq != null) { var all = []; document.querySelectorAll('#acx-faq .acx-faq-row').forEach(function (row) { all.push({ q: row.querySelector('.acx-fq').value, a: row.querySelector('.acx-fa').value }); }); all.splice(+t.dataset.acxDelfaq, 1); S.set.faq = all; render(); return; }
    if (t.dataset.acxCopy) { copy(t.dataset.acxCopy); return; }
    var a = t.dataset.acx;
    if (a === 'try') runTry();
    else if (a === 'toggle') toggleOn();
    else if (a === 'save-set') saveSettings();
    else if (a === 'add-doc') { S.editDoc = { id: null, name: '', speciality: '', fee: '', active: true }; render(); }
    else if (a === 'cancel-doc') { S.editDoc = S.docs.length ? null : { id: null, name: '', speciality: '', fee: '', active: true }; render(); }
    else if (a === 'doc-active') { S.editDoc.active = !S.editDoc.active; t.classList.toggle('on', S.editDoc.active); t.classList.toggle('off', !S.editDoc.active); }
    else if (a === 'save-doc') saveDoc();
    else if (a === 'del-doc') delDoc();
    else if (a === 'show-eve') { e.preventDefault(); document.querySelectorAll('#acx-week .acx-day').forEach(function (x) { x.classList.add('two'); }); }
    else if (a === 'add-hol') addHoliday();
    else if (a === 'add-faq') { var cur = []; document.querySelectorAll('#acx-faq .acx-faq-row').forEach(function (row) { cur.push({ q: row.querySelector('.acx-fq').value, a: row.querySelector('.acx-fa').value }); }); cur.push({ q: '', a: '' }); S.set.faq = cur; render(); }
    else if (a === 'save-faq') saveFaq();
    else if (a === 'new-token') newToken();
  });

  /* ── start: wait for the page and the clinic ── */
  var tries = 0;
  (function boot() {
    if (!mount()) { if (++tries < 80) setTimeout(boot, 250); return; }
    // keep the callback badge fresh in the background
    var waitClinic = setInterval(function () {
      if (cid() && sb()) { clearInterval(waitClinic); load().catch(function () { }); }
    }, 1000);
    setInterval(function () { if (cid() && sb() && document.visibilityState === 'visible' && $('v-ai-calling') && !$('v-ai-calling').classList.contains('on')) load().catch(function () { }); }, 120000);
  })();
})();
