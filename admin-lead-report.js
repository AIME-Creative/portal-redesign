/* ============================================================
   AMP Admin — Lead report (Members → Leads → Report tab)
   ------------------------------------------------------------
   How the membership pipeline is doing, from GHL + Stripe:
   • Tiles: leads, converted to members (paid in Stripe), contacted
     then lost, lost without contact, not contacted yet.
   • Outcomes table: count, share, and average days in the pipeline
     (created → paid / lost / today).
   • Not contacted yet: every open lead nobody has marked contacted,
     oldest first, bucketed by days in the pipeline (0–7, 8–14,
     15–30, 31–90, 90+), with the next automatic move and a
     Contacted button. Export CSV.
   • Converted to members: who paid, how long it took, whether they
     were contacted first.
   Filters: lead created (All time / 30 / 90 days / year to date) and
   owner. "Contacted" = someone clicked Contacted (called or followed
   up). Lost includes the automatic 3-months-in-Cold move.
   Uses AmpCRM (admin-crm-store.js) and the Leads page (admin-leads.js).
   ============================================================ */
(function () {
  const X = window.AmpCRM; if (!X || !document.getElementById('ld-report')) return;
  const $ = (id) => document.getElementById(id);
  const { esc, svg, ICO, fmtDay } = X;
  const D = X.D, NOW = X.NOW;
  const days = (ms) => Math.max(0, Math.floor(ms / D));
  const dayStr = (n) => (n < 1 ? 'Today' : `${n} day${n === 1 ? '' : 's'}`);
  const BUCKETS = [['0-7', '0–7 days', 0, 7], ['8-14', '8–14 days', 8, 14], ['15-30', '15–30 days', 15, 30], ['31-90', '31–90 days', 31, 90], ['90+', '90+ days', 91, Infinity]];
  let bucket = 'all';

  $('ld-report').innerHTML = `
    <div class="toolbar lr-toolbar">
      <select class="select filter-select" id="lr-range" aria-label="Leads created"><option value="all">Leads created: all time</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="ytd">Year to date</option></select>
      <select class="select filter-select" id="lr-owner" aria-label="Owner"><option value="all">Whole team</option>${X.team.map((t) => `<option>${esc(t)}</option>`).join('')}</select>
      <span class="spacer"></span>
      <button class="btn btn-outline btn-sm" id="lr-export">Export CSV</button>
    </div>
    <div class="pr-tiles lr-tiles" id="lr-tiles"></div>
    <div class="card card-pad lr-card"><div class="section-title"><h2>Outcomes</h2><span class="count-note">From GHL stages and Stripe payments</span></div><div id="lr-outcomes"></div></div>
    <div class="card card-pad lr-card" id="lr-unc-card"><div class="section-title"><h2>Not contacted yet</h2><span class="count-note" id="lr-unc-n"></span></div>
      <p class="lr-help">Open leads nobody has marked <strong>Contacted</strong>, oldest first. New moves to Hot after 7 days, Hot to Cold after 14, and Cold to Lost after 3 months — unless someone reaches out.</p>
      <div class="lr-buckets" id="lr-buckets"></div><div id="lr-unc"></div></div>
    <div class="card card-pad lr-card"><div class="section-title"><h2>Converted to members</h2><span class="count-note" id="lr-conv-n"></span></div><div id="lr-conv"></div></div>`;

  function population() {
    const r = $('lr-range').value, o = $('lr-owner').value;
    const from = r === 'all' ? -Infinity : r === 'ytd' ? new Date(new Date(NOW).getFullYear(), 0, 1).getTime() : NOW - Number(r) * D;
    return X.contacts.map((c) => (c.kind === 'lead' ? { c, created: c.created, contactedAt: c.contactedAt, lost: !!c.lost, converted: false, end: c.lost ? c.lostAt : NOW }
      : c.fromLead ? { c, created: c.fromLead.created, contactedAt: c.fromLead.contactedAt, lost: false, converted: true, end: c.fromLead.convertedAt } : null))
      .filter((p) => p && p.created >= from && (o === 'all' || p.c.owner === o));
  }
  const avg = (list) => (list.length ? Math.round(list.reduce((a, p) => a + (p.end - p.created), 0) / list.length / D) : null);
  const pct = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : '—');
  const tile = (ico, cls, label, val, sub, go) => `<button type="button" class="pr-tile${go ? '' : ''}" ${go ? `data-lr-go="${go}"` : 'disabled'}><span class="pr-tile-ico ${cls}">${svg(ico)}</span><span><span class="pr-tile-val">${val}</span><span class="pr-tile-lbl">${label}</span>${sub ? `<span class="lr-tile-sub">${sub}</span>` : ''}</span></button>`;
  const stageBadge = (s) => `<span class="ld-stage"><span class="ld-dot s-${s.toLowerCase().replace(/\s+/g, '')}"></span>${s}</span>`;
  const ageTag = (n) => `<span class="lr-age${n > 30 ? ' old' : n > 7 ? ' warn' : ''}">${dayStr(n)}</span>`;
  const owner = (c) => `<td class="t-nowrap"><span class="ld-owner" title="${esc(c.owner)}">${X.initials(c.owner)}</span> ${esc(c.owner.split(' ')[0])}</td>`;

  function render() {
    const P = population();
    const conv = P.filter((p) => p.converted), lostC = P.filter((p) => p.lost && p.contactedAt), lostN = P.filter((p) => p.lost && !p.contactedAt);
    const openC = P.filter((p) => !p.converted && !p.lost && p.contactedAt), unc = P.filter((p) => !p.converted && !p.lost && !p.contactedAt);
    const auto = lostN.filter((p) => p.c.lostBy === 'Automation').length;
    $('lr-tiles').innerHTML = tile(ICO.lead, 'i-navy', 'Leads', P.length, 'In the pipeline in this window')
      + tile(ICO.check, 'i-green', 'Converted to members', conv.length, `${pct(conv.length, P.length)} of leads`, 'conv')
      + tile(ICO.call, 'i-cyan', 'Contacted, then lost', lostC.length, `${pct(lostC.length, P.length)} of leads`)
      + tile(ICO.close, 'i-amber', 'Lost without contact', lostN.length, auto ? `${auto} moved automatically` : 'Marked lost by hand')
      + tile(ICO.user, 'i-pink', 'Not contacted yet', unc.length, unc.length ? `Oldest: ${dayStr(Math.max(...unc.map((p) => days(NOW - p.created)))).toLowerCase()}` : 'Everyone has been reached', 'unc');

    const rows = [['Converted to members', conv, 'Created → paid in Stripe'], ['Contacted, then lost', lostC, 'Created → marked lost'], ['Lost without contact', lostN, 'Created → marked lost'],
      ['Still open — contacted', openC, 'Created → today'], ['Still open — not contacted', unc, 'Created → today']];
    $('lr-outcomes').innerHTML = `<div class="table-scroll"><table class="adm lr-table"><thead><tr><th>Outcome</th><th class="t-right">Leads</th><th class="t-right">Share</th><th class="t-right">Avg. days in pipeline</th></tr></thead><tbody>
      ${rows.map(([l, list, how]) => `<tr><td><div class="t-strong">${l}</div><div class="t-sub">${how}</div></td><td class="t-right">${list.length}</td><td class="t-right">${pct(list.length, P.length)}</td><td class="t-right">${avg(list) == null ? '—' : avg(list)}</td></tr>`).join('')}
      </tbody><tfoot><tr class="pr-total"><td>Total</td><td class="t-right">${P.length}</td><td class="t-right">${P.length ? '100%' : '—'}</td><td class="t-right">${avg(P) == null ? '—' : avg(P)}</td></tr></tfoot></table></div>`;

    // Not contacted yet — buckets by days in the pipeline.
    const inB = (p, b) => { const n = days(NOW - p.created); return n >= b[2] && n <= b[3]; };
    $('lr-buckets').innerHTML = `<button type="button" class="lr-bucket${bucket === 'all' ? ' on' : ''}" data-lr-bucket="all">All <span>${unc.length}</span></button>`
      + BUCKETS.map((b) => `<button type="button" class="lr-bucket${bucket === b[0] ? ' on' : ''}${b[2] > 7 ? ' warn' : ''}${b[2] > 30 ? ' old' : ''}" data-lr-bucket="${b[0]}">${b[1]} <span>${unc.filter((p) => inB(p, b)).length}</span></button>`).join('');
    const ub = BUCKETS.find((b) => b[0] === bucket), list = unc.filter((p) => !ub || inB(p, ub)).sort((a, b) => a.created - b.created);
    $('lr-unc-n').textContent = `${unc.length} lead${unc.length === 1 ? '' : 's'}`;
    $('lr-unc').innerHTML = `<div class="table-scroll"><table class="adm ld-table"><thead><tr><th>Lead</th><th>Stage</th><th>In pipeline</th><th>In stage</th><th>Source</th><th>Owner</th><th class="t-right"></th></tr></thead><tbody>
      ${list.map(({ c }) => `<tr class="ld-row" data-ld-card="${esc(c.key)}" tabindex="0"><td><div class="t-strong">${esc(c.name)}</div><div class="t-sub">Added ${fmtDay(c.created)}</div></td>
        <td>${stageBadge(c.stage)}</td><td>${ageTag(days(NOW - c.created))}</td>
        <td class="t-nowrap">${dayStr(days(NOW - c.stageAt))}<div class="t-sub">${X.leadAutoNote ? X.leadAutoNote(c) || 'No timer' : ''}</div></td>
        <td>${esc(c.stage === 'Abandoned Cart' && c.step ? c.step : c.source)}</td>${owner(c)}
        <td class="t-right"><button type="button" class="btn btn-outline btn-sm ld-contact" data-ld-contact="${esc(c.key)}">${svg(ICO.check, 'width:14px;height:14px')} Contacted</button></td></tr>`).join('')
        || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:24px">${unc.length ? 'None in this range.' : 'Every open lead has been contacted.'}</td></tr>`}
      </tbody></table></div>`;

    $('lr-conv-n').textContent = `${conv.length} member${conv.length === 1 ? '' : 's'}`;
    $('lr-conv').innerHTML = `<div class="table-scroll"><table class="adm ld-table"><thead><tr><th>Member</th><th>Plan</th><th>Source</th><th>Paid</th><th>Days to convert</th><th>Contacted first?</th><th>Owner</th></tr></thead><tbody>
      ${conv.sort((a, b) => b.end - a.end).map(({ c, created, end, contactedAt }) => `<tr class="ld-row" data-ld-card="${esc(c.key)}" tabindex="0"><td class="t-strong">${esc(c.name)}</td><td><span class="ib-tag">${esc(c.m.plan)}</span></td><td>${esc(c.fromLead.source)}</td>
        <td class="t-nowrap">${fmtDay(end)}</td><td>${dayStr(days(end - created))}</td><td>${contactedAt ? 'Yes' : '<span class="ld-no">No</span>'}</td>${owner(c)}</tr>`).join('')
        || '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:24px">No conversions in this range.</td></tr>'}
      </tbody></table></div>`;
  }
  X.renderLeadReport = render;

  document.addEventListener('click', (e) => {
    let m;
    if ((m = e.target.closest('[data-lr-bucket]'))) { bucket = m.dataset.lrBucket; render(); return; }
    if ((m = e.target.closest('[data-lr-go]'))) { const el = $(m.dataset.lrGo === 'conv' ? 'lr-conv' : 'lr-unc-card'); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (e.target.closest('#lr-export')) { e.preventDefault(); showToast(`Exported the lead report (${population().length} leads) to CSV.`); }
  });
  ['lr-range', 'lr-owner'].forEach((id) => $(id).addEventListener('change', render));
})();
