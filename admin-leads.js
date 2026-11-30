/* ============================================================
   AMP Admin — Leads (Members → Leads)
   ------------------------------------------------------------
   The GHL membership pipeline, worked in the portal. Two-way sync:
   new leads from GHL workflows appear here; stage, owner, notes,
   calls, and Lost made here update GHL.
   Stages (from GHL): New, Hot, Warm, Cold, Contacted, Abandoned Cart.
   • Abandoned Cart replaces the old Abandoned carts page: anyone who
     starts sign-up and doesn't pay lands here, with the step they
     reached (Contact captured / Checkout started / Payment failed)
     and the plan they picked.
   • A list, not a board: tabs for All, each stage (GHL pipeline
     order), and Lost, with counts; pick one and work a clean list.
   • Stages move on their own (AmpCRM.RULES, GHL workflows): 7 days in
     New → Hot, 14 days in Hot → Cold, 3 months in Cold → Lost. Each
     row shows time in stage and the next automatic move.
   • Contacted (row or record): someone called or followed up → the
     lead moves to Contacted (no timer). Lost (row or record): marked
     Lost in GHL → Lost tab (Reopen sends them back to New).
   • Pipeline / Report tabs at the top: the Report is in
     admin-lead-report.js. A banner flags leads nobody has contacted.
   • A lead who pays in Stripe becomes a member and leaves the list.
   My Members / All (by owner), source, follow-up due, search, sort;
   + Add lead; Export CSV. A row opens the person's record.
   Uses AmpCRM (admin-crm-store.js) and admin.js globals: navigate,
   openModal, closeModals, showToast.
   ============================================================ */
(function () {
  const X = window.AmpCRM; if (!X) return;
  const $ = (id) => document.getElementById(id);
  const { esc, svg, ICO, fmtWhen, fmtDay } = X;

  // Sidebar: Members → Leads; the Abandoned carts page goes away (its people are in the Abandoned Cart stage).
  document.querySelector('#sidebar .nav-item[data-nav="members"]').insertAdjacentHTML('afterend', `<button class="nav-item" data-nav="leads">${svg(ICO.lead)} Leads</button>`);
  const cartsNav = document.querySelector('#sidebar .nav-item[data-nav="abandoned"]'); if (cartsNav) cartsNav.remove();
  const cartsView = $('view-abandoned'); if (cartsView) cartsView.remove();

  $('view-members').insertAdjacentHTML('afterend', `
    <section class="view" id="view-leads">
      <div class="adm-section-head"><div class="page-head" style="margin:0"><h1>Leads</h1><p>The GHL membership pipeline. New leads arrive from GHL workflows; changes here update GHL. Abandoned sign-ups land in Abandoned Cart.</p></div>
        <button class="btn btn-primary" data-ld-add>+ Add lead</button></div>
      <div class="ld-views" role="tablist"><button type="button" class="on" data-ld-pane="pipeline" role="tab">Pipeline</button><button type="button" data-ld-pane="report" role="tab">Report</button></div>
      <div id="ld-pipeline">
      <div class="ld-alert" id="ld-alert" hidden></div>
      <div class="ld-tabs" id="ld-tabs" role="tablist"></div>
      <div class="toolbar ld-toolbar">
        <div class="ib-scope"><button class="chip active" data-ld-scope="mine">My Members</button><button class="chip" data-ld-scope="all">All</button></div>
        <div class="search">${svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>')}<input type="text" id="ld-q" placeholder="Search leads…"></div>
        <select class="select filter-select" id="ld-source"><option value="all">All sources</option>${X.SOURCES.map((s) => `<option>${s}</option>`).join('')}</select>
        <label class="ld-fu"><input type="checkbox" id="ld-fu"> Follow-up due</label>
        <select class="select filter-select" id="ld-sort" aria-label="Sort"><option value="fu">Sort: follow-up</option><option value="next">Sort: next automatic move</option><option value="recent">Sort: last activity</option><option value="name">Sort: name</option></select>
        <span class="spacer"></span><span class="count-note" id="ld-count"></span>
        <button class="btn btn-outline btn-sm" id="ld-export">Export CSV</button>
      </div>
      <div id="ld-body"></div>
      </div>
      <div id="ld-report" hidden></div>
    </section>`);

  let scope = 'mine', stage = 'all';
  const leads = () => X.contacts.filter((c) => c.kind === 'lead');
  const days = (ms) => Math.max(0, Math.floor(ms / X.D));
  const dayStr = (n) => (n < 1 ? 'Today' : `${n} day${n === 1 ? '' : 's'}`);
  // "→ Hot in 3 days" — the next automatic move, or nothing (Contacted, Warm, Abandoned Cart have no timer).
  const autoNote = (c) => { const a = X.nextAuto(c); if (!a) return ''; const n = Math.ceil((a.at - X.NOW) / X.D);
    return `<span class="ld-auto${n <= 2 ? ' soon' : ''}" title="Moves automatically unless someone marks them contacted">→ ${a.to} ${n <= 0 ? 'today' : `in ${n} day${n === 1 ? '' : 's'}`}</span>`; };
  X.leadAutoNote = autoNote;
  function filtered() {
    const q = $('ld-q').value.trim().toLowerCase(), src = $('ld-source').value, fu = $('ld-fu').checked;
    return leads().filter((c) => (scope === 'all' || c.owner === X.me) && (src === 'all' || c.source === src) && (!fu || X.dueToday(c))
      && (!q || `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q)));
  }
  // Follow-up first (soonest due on top), then most recent activity.
  const nextFu = (c) => X.followUps(c).filter((t) => t >= X.NOW - 3 * X.D).sort((a, b) => a - b)[0] || Infinity;
  const nextMove = (c) => (X.nextAuto(c) || { at: Infinity }).at;
  const SORT = { next: (a, b) => nextMove(a) - nextMove(b) || a.created - b.created, lostAt: (a, b) => b.lostAt - a.lostAt, fu: (a, b) => nextFu(a) - nextFu(b) || X.lastAt(b) - X.lastAt(a), recent: (a, b) => X.lastAt(b) - X.lastAt(a), name: (a, b) => a.name.localeCompare(b.name) };
  const fuBadge = (c) => { const f = X.followUps(c).filter((t) => t >= X.NOW - X.D).sort((a, b) => a - b)[0]; return f ? `<span class="ld-fu-tag${f <= X.NOW + X.D ? ' due' : ''}">${f <= X.NOW + X.D ? 'Follow up today' : `Follow up ${fmtDay(f).replace(/, \d{4}$/, '')}`}</span>` : ''; };
  const stageBadge = (s) => `<span class="ld-stage"><span class="ld-dot s-${s.toLowerCase().replace(/\s+/g, '')}"></span>${s}</span>`;
  function render() {
    const all = filtered(), base = all.filter((c) => !c.lost), lost = all.filter((c) => c.lost);
    // Uncontacted alert: open leads nobody has marked contacted.
    const unc = base.filter((c) => !c.contactedAt), oldest = unc.reduce((m, c) => Math.max(m, days(X.NOW - c.created)), 0);
    $('ld-alert').hidden = !unc.length;
    $('ld-alert').innerHTML = unc.length ? `${svg('<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><circle cx="12" cy="16" r="1.1" fill="currentColor" stroke="none"/>')}<span><strong>${unc.length} lead${unc.length === 1 ? '' : 's'} not contacted yet</strong> — the oldest has been in the pipeline ${dayStr(oldest).toLowerCase()}.</span><button type="button" class="link-act" data-ld-pane="report">See the report</button>` : '';
    // Tabs: All + each stage in GHL pipeline order + Lost, with counts that follow the filters.
    $('ld-tabs').innerHTML = [['all', 'All'], ...X.STAGES.map((s) => [s, s]), ['Lost', 'Lost']].map(([k, l]) => { const n = k === 'all' ? base.length : k === 'Lost' ? lost.length : base.filter((c) => c.stage === k).length;
      return `<button type="button" class="ld-tab${k === stage ? ' on' : ''}${k === 'Lost' ? ' ld-tab-lost' : ''}" role="tab" aria-selected="${k === stage}" data-ld-stage="${esc(k)}">${k === 'all' ? '' : `<span class="ld-dot s-${k.toLowerCase().replace(/\s+/g, '')}"></span>`}${l}<span class="ld-tab-n">${n}</span></button>`; }).join('');
    const isLost = stage === 'Lost', sortSel = $('ld-sort');
    sortSel.disabled = isLost;
    const rows = (isLost ? lost : base.filter((c) => stage === 'all' || c.stage === stage)).sort(SORT[isLost ? 'lostAt' : sortSel.value]);
    $('ld-count').textContent = `${rows.length} lead${rows.length === 1 ? '' : 's'}`;
    const leadCell = (c) => `<td><div class="t-strong">${esc(c.name)}${X.unread(c) ? ' <span class="mr-dot" title="Unread message"></span>' : ''}</div><div class="t-sub">${(() => { const m = c.messages[c.messages.length - 1]; return m ? `${m.dir === 'in' ? 'Replied' : 'Messaged'} by ${m.channel === 'sms' ? 'text' : 'email'} ${fmtWhen(m.at)}` : `In pipeline ${dayStr(days(X.NOW - c.created)).toLowerCase()}`; })()}</div></td>`;
    const ownerCell = (c) => `<td class="t-nowrap"><span class="ld-owner" title="${esc(c.owner)}">${X.initials(c.owner)}</span> ${esc(c.owner.split(' ')[0])}</td>`;
    const empty = (n) => `<tr><td colspan="${n}" style="text-align:center;color:var(--muted);padding:28px">${stage === 'all' ? 'No leads match.' : `No ${esc(stage)} leads match.`}</td></tr>`;
    if (isLost) {
      $('ld-body').innerHTML = `<div class="table-wrap"><div class="table-scroll"><table class="adm ld-table"><thead><tr><th>Lead</th><th>Lost on</th><th>Why</th><th>Contacted first?</th><th>Owner</th><th class="t-right"></th></tr></thead><tbody>
        ${rows.map((c) => `<tr class="ld-row" data-ld-card="${esc(c.key)}" tabindex="0">${leadCell(c)}
          <td class="t-nowrap">${fmtDay(c.lostAt)}</td>
          <td>${c.lostBy === 'Automation' ? '<span class="ld-auto-tag">Automatic</span> 3 months in Cold' : `${esc(c.lostReason || 'No reason')}<div class="t-sub">by ${esc(c.lostBy || c.owner)}</div>`}</td>
          <td>${c.contactedAt ? `Yes <span class="t-sub" style="display:inline">· ${fmtDay(c.contactedAt).replace(/, \d{4}$/, '')}</span>` : '<span class="ld-no">No</span>'}</td>
          ${ownerCell(c)}
          <td class="t-right"><button type="button" class="btn btn-outline btn-sm" data-ld-reopen="${esc(c.key)}">Reopen</button></td></tr>`).join('') || empty(6)}
        </tbody></table></div></div>`;
      return;
    }
    $('ld-body').innerHTML = `<div class="table-wrap"><div class="table-scroll"><table class="adm ld-table"><thead><tr><th>Lead</th>${stage === 'all' ? '<th>Stage</th>' : ''}<th>In stage</th><th>Source</th><th>Interested in</th><th>Owner</th><th>Follow-up</th><th class="t-right"></th></tr></thead><tbody>
      ${rows.map((c) => `<tr class="ld-row" data-ld-card="${esc(c.key)}" tabindex="0">${leadCell(c)}
        ${stage === 'all' ? `<td>${stageBadge(c.stage)}</td>` : ''}
        <td class="t-nowrap">${dayStr(days(X.NOW - c.stageAt))}<div class="t-sub">${autoNote(c) || (c.stage === 'Contacted' ? 'No timer' : '—')}</div></td>
        <td>${c.stage === 'Abandoned Cart' && c.step ? `<div>${esc(c.step)}</div><div class="t-sub">${esc(c.cart.plan)} · ${esc(c.cart.billing.toLowerCase())}</div>` : esc(c.source)}</td>
        <td><span class="ib-tag">${esc(c.interest)}</span></td>
        ${ownerCell(c)}
        <td>${fuBadge(c) || '<span class="t-sub" style="display:inline">—</span>'}</td>
        <td class="t-right t-nowrap">${c.stage === 'Contacted' ? `<span class="ld-done" title="Marked contacted by ${esc(c.contactedBy || c.owner)}">${svg(ICO.check, 'width:14px;height:14px')} ${fmtDay(c.contactedAt || c.stageAt).replace(/, \d{4}$/, '')}</span>` : `<button type="button" class="btn btn-outline btn-sm ld-contact" data-ld-contact="${esc(c.key)}">${svg(ICO.check, 'width:14px;height:14px')} Contacted</button>`}
          <button type="button" class="btn btn-outline btn-sm ld-lost" data-ld-lost="${esc(c.key)}">Lost</button></td></tr>`).join('') || empty(stage === 'all' ? 8 : 7)}
      </tbody></table></div></div>`;
  }

  /* ---------- Mark as lost ---------- */
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay" id="modal-crmlost"><div class="modal" style="max-width:460px">
      <div class="modal-head"><div><h2 id="lost-title">Mark as lost</h2><p>Marked Lost in GHL and moved to the Lost tab. Their record and history stay; Reopen brings them back.</p></div><button class="modal-close" data-close aria-label="Close">${svg(ICO.close, 'width:18px;height:18px')}</button></div>
      <div class="modal-body"><div class="field"><label for="lost-reason">Reason (optional)</label><select class="select" id="lost-reason"><option value="">No reason</option>${['Not interested', 'Went with another option', 'Too expensive', 'Not a broker / LO', 'Bad contact info', 'Other'].map((r) => `<option>${r}</option>`).join('')}</select></div></div>
      <div class="modal-foot"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="lost-go">Mark as lost</button></div></div></div>`);
  let lostFor = null, lostCb = null;
  X.openLost = (c, cb) => { lostFor = c; lostCb = cb; $('lost-title').textContent = `Mark ${c.name} as lost?`; $('lost-reason').value = ''; openModal('crmlost'); };

  /* ---------- Add lead ---------- */
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay" id="modal-crmlead"><div class="modal" style="max-width:520px">
      <div class="modal-head"><div><h2>Add a lead</h2><p>Added to the GHL membership pipeline too.</p></div><button class="modal-close" data-close aria-label="Close">${svg(ICO.close, 'width:18px;height:18px')}</button></div>
      <div class="modal-body">
        <div class="field-row"><div class="field"><label for="nl-name">Full name</label><input class="input" id="nl-name"></div><div class="field"><label for="nl-email">Email</label><input class="input" id="nl-email" type="email"></div></div>
        <div class="field-row"><div class="field"><label for="nl-phone">Mobile phone</label><input class="input" id="nl-phone" type="tel" placeholder="(555) 555-0100"></div><div class="field"><label for="nl-interest">Interested in</label><select class="select" id="nl-interest"><option>Premium</option><option>Elite</option><option>VIP</option></select></div></div>
        <div class="field-row"><div class="field"><label for="nl-stage">Stage</label><select class="select" id="nl-stage">${X.STAGES.filter((s) => s !== 'Abandoned Cart').map((s) => `<option>${s}</option>`).join('')}</select></div><div class="field"><label for="nl-owner">Owner</label><select class="select" id="nl-owner">${X.team.map((t) => `<option ${t === X.me ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div></div>
        <div class="field"><label for="nl-source">Source</label><select class="select" id="nl-source"><option>Added by hand</option>${X.SOURCES.filter((s) => s !== 'Sign-up started').map((s) => `<option>${s}</option>`).join('')}</select></div>
        <div class="er-error hint bk-err" id="nl-err" hidden></div>
      </div>
      <div class="modal-foot"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="nl-go">Add lead</button></div></div></div>`);

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    let m;
    if ((m = e.target.closest('[data-ld-lost]'))) { e.preventDefault(); e.stopPropagation(); X.openLost(X.get(m.dataset.ldLost), render); return; }
    if (e.target.closest('#lost-go') && lostFor) {
      const r = $('lost-reason').value, c = lostFor; X.markLost(c, r); closeModals(); showToast(`Marked ${c.name} as lost in GHL.`);
      const cb = lostCb; lostFor = lostCb = null; if (cb) cb(); render(); return;
    }
    if ((m = e.target.closest('[data-ld-contact]'))) { e.stopPropagation(); const c = X.get(m.dataset.ldContact); X.markContacted(c); render(); showToast(`Marked ${c.name} contacted — moved to Contacted (synced to GHL).`); return; }
    if ((m = e.target.closest('[data-ld-reopen]'))) { e.stopPropagation(); const c = X.get(m.dataset.ldReopen); X.reopen(c); render(); showToast(`Reopened ${c.name} — back to New (synced to GHL).`); return; }
    if ((m = e.target.closest('[data-ld-stage]'))) { stage = m.dataset.ldStage; render(); return; }
    if ((m = e.target.closest('[data-ld-pane]'))) { X.showLeadPane(m.dataset.ldPane); return; }
    if ((m = e.target.closest('[data-ld-card]'))) { X.openRecord(m.dataset.ldCard, { from: 'leads' }); return; }
    if ((m = e.target.closest('[data-ld-scope]'))) { scope = m.dataset.ldScope; document.querySelectorAll('[data-ld-scope]').forEach((b) => b.classList.toggle('active', b === m)); render(); return; }
    if (e.target.closest('[data-ld-add]')) { ['nl-name', 'nl-email', 'nl-phone'].forEach((id) => { $(id).value = ''; }); $('nl-err').hidden = true; openModal('crmlead'); return; }
    if (e.target.closest('#nl-go')) {
      const name = $('nl-name').value.trim(), email = $('nl-email').value.trim();
      const err = !name ? 'Add their name.' : !/^\S+@\S+\.\S+$/.test(email) ? 'Add a valid email.' : X.get(email) ? 'Someone with that email is already in the portal.' : '';
      if (err) { $('nl-err').textContent = err; $('nl-err').hidden = false; return; }
      const c = X.addLead({ name, email, phone: $('nl-phone').value.trim(), interest: $('nl-interest').value, stage: $('nl-stage').value, owner: $('nl-owner').value, source: $('nl-source').value });
      closeModals(); render(); showToast(`Added ${c.name} as a lead (${c.stage}) — synced to GHL.`); return;
    }
    if (e.target.closest('#ld-export')) { e.preventDefault(); showToast(`Exported ${$('ld-count').textContent} to CSV.`); }
  });
  document.addEventListener('keydown', (e) => { const c = e.target.closest && e.target.closest('[data-ld-card]'); if (c && e.key === 'Enter' && !e.target.closest('select, button')) X.openRecord(c.dataset.ldCard, { from: 'leads' }); });
  ['ld-q', 'ld-source', 'ld-fu', 'ld-sort'].forEach((id) => $(id).addEventListener(id === 'ld-q' ? 'input' : 'change', render));
  X.moveLead = (key, st) => { const c = X.get(key); if (c) { X.setStage(c, st); render(); } };   // used by tests / tour
  // Pipeline / Report tabs (the report itself is admin-lead-report.js).
  X.showLeadPane = (pane) => {
    if (!$('view-leads').classList.contains('active')) navigate('leads');
    document.querySelectorAll('[data-ld-pane]').forEach((b) => { if (b.closest('.ld-views')) b.classList.toggle('on', b.dataset.ldPane === pane); });
    $('ld-pipeline').hidden = pane !== 'pipeline'; $('ld-report').hidden = pane !== 'report';
    document.querySelector('#view-leads [data-ld-add]').style.display = pane === 'pipeline' ? '' : 'none';
    if (pane === 'report' && X.renderLeadReport) X.renderLeadReport(); else render();
  };
  X.onChange(() => setTimeout(() => { if (!$('view-leads').classList.contains('active')) return; if (!$('ld-report').hidden && X.renderLeadReport) X.renderLeadReport(); else render(); }, 0));
  render();
})();
