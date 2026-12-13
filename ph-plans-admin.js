/* AuraScale admin: Pharmacy Retailer plans (Basic / Premium / Custom) with voice minutes.
   Shown in admin.html -> Invoices & Payments. Needs SQL ph-plans-1.sql. Uses the page's _supa, esc, showToast.
   Prices here are the plan list for voice minutes and display; existing subscriptions, payments and invoices are not changed. */
(function () {
  var D = { plans: [], shops: [] };
  function root() { return document.getElementById('ph-plans-admin'); }
  function v(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function num(x) { return x == null || x === '' ? '' : Number(x); }
  var TIERS = { basic: 'Basic', premium: 'Premium', custom: 'Custom' };
  window.phPlansAdmin = async function () {
    var el = root(); if (!el) return;
    el.innerHTML = '<p class="ss" style="margin:0">Loading&hellip;</p>';
    var r = await _supa.rpc('ph_plans_admin');
    if (r.error) { el.innerHTML = '<p class="ss" style="margin:0;color:var(--amber)">' + (/ph_plans_admin|does not exist|schema cache/i.test(r.error.message || '') ? 'Run <b>ph-plans-1.sql</b> in Supabase first.' : esc(r.error.message)) + '</p>'; return; }
    D = r.data || { plans: [], shops: [] }; render();
  };
  function render() {
    var el = root(); if (!el) return;
    var th = 'style="padding:6px;text-align:left;color:var(--text-tertiary);font-weight:600"', td = 'style="padding:5px 4px"', inp = 'class="finput" style="padding:6px;max-width:';
    var plans = '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px;min-width:980px"><thead><tr>'
      + ['Type', 'Plan name', 'Monthly ₹', '6 months ₹', '1 year ₹', 'Free voice min / month', 'Extra voice ₹ / min', 'GST %', 'Status', ''].map(function (h) { return '<th ' + th + '>' + h + '</th>'; }).join('') + '</tr></thead><tbody>'
      + D.plans.map(function (p, i) {
        return '<tr style="border-top:1px solid var(--border)">'
          + '<td ' + td + '><b>' + TIERS[p.tier] + '</b><div class="ss" style="font-size:11px">' + esc(p.code) + '</div></td>'
          + '<td ' + td + '><input ' + inp + '160px" id="pp-name-' + i + '" value="' + esc(p.name) + '"/></td>'
          + '<td ' + td + '><input ' + inp + '90px" type="number" min="0" id="pp-m-' + i + '" value="' + num(p.price_m) + '"/></td>'
          + '<td ' + td + '><input ' + inp + '90px" type="number" min="0" id="pp-h-' + i + '" value="' + num(p.price_h) + '"/></td>'
          + '<td ' + td + '><input ' + inp + '90px" type="number" min="0" id="pp-y-' + i + '" value="' + num(p.price_y) + '"/></td>'
          + '<td ' + td + '><input ' + inp + '90px" type="number" min="0" id="pp-free-' + i + '" value="' + num(p.voice_free_min) + '"/></td>'
          + '<td ' + td + '><input ' + inp + '80px" type="number" min="0" step="0.01" id="pp-rate-' + i + '" value="' + num(p.voice_extra_rate) + '"/></td>'
          + '<td ' + td + '><input ' + inp + '70px" type="number" min="0" step="0.01" id="pp-gst-' + i + '" value="' + num(p.gst_pct) + '"/></td>'
          + '<td ' + td + '><select class="finput" style="padding:6px" id="pp-act-' + i + '"><option value="true"' + (p.active ? ' selected' : '') + '>Active</option><option value="false"' + (p.active ? '' : ' selected') + '>Inactive</option></select></td>'
          + '<td ' + td + '><button class="btn-green" style="padding:6px 12px" onclick="phPlanSave(' + i + ')">Save</button></td></tr>';
      }).join('') + '</tbody></table></div>'
      + '<button class="btn-green" style="margin:10px 0 4px;padding:7px 14px" onclick="phPlanNew()">+ New Custom plan</button>'
      + '<p class="ss" style="margin:4px 0 0">Prices are before GST. Saving here changes the plan list only; it does not change any running subscription or past payment.</p>';
    var opts = function (cur) { return D.plans.map(function (p) { return '<option value="' + esc(p.code) + '"' + (p.code === cur ? ' selected' : '') + (p.active ? '' : ' disabled') + '>' + esc(p.name) + ' (' + TIERS[p.tier] + ')</option>'; }).join(''); };
    var free = {}; D.plans.forEach(function (p) { free[p.code] = p; });
    var shops = '<h4 style="margin:18px 0 6px">Shops: plan and voice minutes this month</h4>'
      + (D.shops.length ? '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px;min-width:860px"><thead><tr>'
      + ['Shop', 'Plan', 'Voice used / allowed', 'Add bought minutes (after payment)', ''].map(function (h) { return '<th ' + th + '>' + h + '</th>'; }).join('') + '</tr></thead><tbody>'
      + D.shops.map(function (s, i) {
        var p = free[s.plan_code] || {}, allow = (Number(p.voice_free_min) || 0) + (Number(s.topup_min) || 0), used = Math.floor((Number(s.used_sec) || 0) / 60);
        return '<tr style="border-top:1px solid var(--border)"><td ' + td + '><b>' + esc(s.name || s.id) + '</b></td>'
          + '<td ' + td + '><select class="finput" style="padding:6px;max-width:220px" id="ps-plan-' + i + '" onchange="phShopPlan(' + i + ')">' + opts(s.plan_code) + '</select></td>'
          + '<td ' + td + '>' + used + ' / ' + allow + ' min' + (s.topup_min ? ' <span class="ss">(' + s.topup_min + ' bought)</span>' : '') + (allow && used >= allow ? ' <b style="color:var(--red,#c81e1e)">locked</b>' : '') + '</td>'
          + '<td ' + td + '><input ' + inp + '70px" type="number" min="1" placeholder="min" id="ps-min-' + i + '"/> <input ' + inp + '80px" type="number" min="0" step="0.01" placeholder="₹ paid" id="ps-amt-' + i + '"/> <input ' + inp + '130px" placeholder="UTR" id="ps-ref-' + i + '"/></td>'
          + '<td ' + td + '><button class="btn-green" style="padding:6px 12px" onclick="phShopTopup(' + i + ')">Add</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="ss" style="margin:0">No pharmacy shops yet.</p>');
    root().innerHTML = plans + shops;
  }
  window.phPlanSave = async function (i) {
    var p = D.plans[i];
    var body = { code: p.code, tier: p.tier, name: v('pp-name-' + i).trim(), price_m: v('pp-m-' + i), price_h: v('pp-h-' + i), price_y: v('pp-y-' + i),
      voice_free_min: v('pp-free-' + i), voice_extra_rate: v('pp-rate-' + i), gst_pct: v('pp-gst-' + i), active: v('pp-act-' + i) === 'true' };
    var r = await _supa.rpc('ph_plan_save', { p: body });
    if (r.error) { showToast('Not saved: ' + r.error.message); return; }
    showToast(body.name + ' saved.'); phPlansAdmin();
  };
  window.phPlanNew = async function () {
    var name = prompt('Name of the new Custom plan (for example "Raja Medical special"):'); if (!name) return;
    var code = 'pharmacy_custom_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
    var r = await _supa.rpc('ph_plan_save', { p: { code: code, tier: 'custom', name: name, voice_free_min: 0, voice_extra_rate: 1, gst_pct: 18, active: true } });
    if (r.error) { showToast('Not saved: ' + r.error.message); return; }
    showToast('Custom plan added. Fill its prices and minutes, then Save.'); phPlansAdmin();
  };
  window.phShopPlan = async function (i) {
    var s = D.shops[i], code = v('ps-plan-' + i);
    if (!confirm('Put ' + (s.name || 'this shop') + ' on the ' + code + ' plan? This changes its voice minutes from now. Its subscription and payments are not changed.')) { render(); return; }
    var r = await _supa.rpc('ph_plan_assign', { p_clinic: s.id, p_code: code });
    if (r.error) { showToast('Not changed: ' + r.error.message); render(); return; }
    showToast('Plan changed.'); phPlansAdmin();
  };
  window.phShopTopup = async function (i) {
    var s = D.shops[i], m = Number(v('ps-min-' + i)), amt = v('ps-amt-' + i), ref = v('ps-ref-' + i);
    if (!(m > 0)) { showToast('Type the minutes bought.'); return; }
    if (!confirm('Add ' + m + ' voice minutes for ' + (s.name || 'this shop') + ' this month' + (amt ? ' (₹' + amt + ' paid' + (ref ? ', UTR ' + ref : '') + ')' : '') + '?')) return;
    var r = await _supa.rpc('ph_voice_topup_add', { p_clinic: s.id, p_minutes: m, p_amount: amt === '' ? null : Number(amt), p_ref: ref || null });
    if (r.error) { showToast('Not added: ' + r.error.message); return; }
    showToast(m + ' minutes added.'); phPlansAdmin();
  };
})();
