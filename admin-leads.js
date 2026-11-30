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
   • Drag a card to another stage (or change Stage on the record).
   • Mark as lost (card or record): marked Lost in GHL and dropped
     from the board / list; the record stays searchable.
   • A lead who pays in Stripe becomes a member and leaves the board.
   Board / List views; Mine / All (by owner), source, follow-up due,
   search; + Add lead; Export CSV. A card opens the person's record.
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
      <div class="toolbar ld-toolbar">
        <div class="ib-scope"><button class="chip active" data-ld-scope="mine">Mine</button><button class="chip" data-ld-scope="all">All</button></div>
        <div class="search">${svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>')}<input type="text" id="ld-q" placeholder="Search leads…"></div>
        <select class="select filter-select" id="ld-source"><option value="all">All sources</option>${X.SOURCES.map((s) => `<option>${s}</option>`).join('')}</select>
        <label class="ld-fu"><input type="checkbox" id="ld-fu"> Follow-up due</label>
        <span class="spacer"></span><span class="count-note" id="ld-count"></span>
        <div class="ld-view"><button class="on" data-ld-view="board">Board</button><button data-ld-view="list">List</button></div>
        <button class="btn btn-outline btn-sm" id="ld-export">Export CSV</button>
      </div>
      <div id="ld-body"></div>
    </section>`);

  let scope = 'mine', view = 'board', dragKey = null;
  const leads = () => X.contacts.filter((c) => c.kind === 'lead' && !c.lost);
  function filtered() {
    const q = $('ld-q').value.trim().toLowerCase(), src = $('ld-source').value, fu = $('ld-fu').checked;
    return leads().filter((c) => (scope === 'all' || c.owner === X.me) && (src === 'all' || c.source === src) && (!fu || X.dueToday(c))
      && (!q || `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q))).sort((a, b) => X.lastAt(b) - X.lastAt(a));
  }
  const fuBadge = (c) => { const f = X.followUps(c).filter((t) => t >= X.NOW - X.D).sort((a, b) => a - b)[0]; return f ? `<span class="ld-fu-tag${f <= X.NOW + X.D ? ' due' : ''}">${f <= X.NOW + X.D ? 'Follow up today' : `Follow up ${fmtDay(f).replace(/, \d{4}$/, '')}`}</span>` : ''; };
  function card(c) {
    return `<div class="ld-card" draggable="true" data-ld-card="${esc(c.key)}" tabindex="0" role="button" aria-label="Open ${esc(c.name)}">
      <div class="ld-card-top"><span class="t-strong">${esc(c.name)}</span>${X.unread(c) ? '<span class="mr-dot" title="Unread message"></span>' : ''}
        <button type="button" class="ld-lost-btn" data-ld-lost="${esc(c.key)}" title="Mark as lost">Lost</button></div>
      <div class="ld-card-src">${esc(c.stage === 'Abandoned Cart' && c.step ? `${c.step} · ${c.cart.plan} ${c.cart.billing.toLowerCase()}` : c.source)}</div>
      <div class="ld-card-foot"><span class="ib-tag">${esc(c.interest)}</span>${fuBadge(c)}<span class="ld-card-when">${fmtWhen(X.lastAt(c))}</span>
        <span class="ld-owner" title="Owner: ${esc(c.owner)}">${X.initials(c.owner)}</span></div>
    </div>`;
  }
  function render() {
    const rows = filtered();
    $('ld-count').textContent = `${rows.length} lead${rows.length === 1 ? '' : 's'}`;
    if (view === 'board') {
      $('ld-body').innerHTML = `<div class="ld-board">${X.STAGES.map((s) => { const col = rows.filter((c) => c.stage === s);
        return `<div class="ld-col" data-ld-col="${s}"><div class="ld-col-head"><span>${s}</span><span class="ld-col-n">${col.length}</span></div>
          <div class="ld-col-body">${col.map(card).join('') || '<div class="ld-col-empty">Drop a lead here</div>'}</div></div>`; }).join('')}</div>`;
    } else {
      $('ld-body').innerHTML = `<div class="table-wrap"><div class="table-scroll"><table class="adm"><thead><tr><th>Lead</th><th>Stage</th><th>Owner</th><th>Source</th><th>Interested in</th><th>Last activity</th><th>Follow-up</th><th class="t-right"></th></tr></thead><tbody>
        ${rows.map((c) => `<tr style="cursor:pointer" data-ld-card="${esc(c.key)}"><td><div class="t-strong">${esc(c.name)}</div><div class="t-sub">${esc(c.email)}</div></td>
          <td><span class="badge ${c.stage === 'Hot' ? 'badge-pink' : c.stage === 'Abandoned Cart' ? 'badge-amber' : 'badge-navy'}">${c.stage}</span>${c.step ? `<div class="t-sub">${esc(c.step)}</div>` : ''}</td>
          <td class="t-nowrap">${esc(c.owner)}</td><td>${esc(c.source)}</td><td>${esc(c.interest)}</td><td class="t-nowrap">${fmtWhen(X.lastAt(c))}</td><td>${fuBadge(c) || '—'}</td>
          <td class="t-right"><button class="link-act" data-ld-lost="${esc(c.key)}">Mark lost</button></td></tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:28px">No leads match.</td></tr>'}
        </tbody></table></div></div>`;
    }
  }

  /* ---------- Mark as lost ---------- */
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay" id="modal-crmlost"><div class="modal" style="max-width:460px">
      <div class="modal-head"><div><h2 id="lost-title">Mark as lost</h2><p>Marked Lost in GHL and taken off the board. Their record and history stay searchable.</p></div><button class="modal-close" data-close aria-label="Close">${svg(ICO.close, 'width:18px;height:18px')}</button></div>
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
    if ((m = e.target.closest('[data-ld-card]'))) { X.openRecord(m.dataset.ldCard, { from: 'leads' }); return; }
    if ((m = e.target.closest('[data-ld-scope]'))) { scope = m.dataset.ldScope; document.querySelectorAll('[data-ld-scope]').forEach((b) => b.classList.toggle('active', b === m)); render(); return; }
    if ((m = e.target.closest('[data-ld-view]'))) { view = m.dataset.ldView; document.querySelectorAll('[data-ld-view]').forEach((b) => b.classList.toggle('on', b === m)); render(); return; }
    if (e.target.closest('[data-ld-add]')) { ['nl-name', 'nl-email', 'nl-phone'].forEach((id) => { $(id).value = ''; }); $('nl-err').hidden = true; openModal('crmlead'); return; }
    if (e.target.closest('#nl-go')) {
      const name = $('nl-name').value.trim(), email = $('nl-email').value.trim();
      const err = !name ? 'Add their name.' : !/^\S+@\S+\.\S+$/.test(email) ? 'Add a valid email.' : X.get(email) ? 'Someone with that email is already in the portal.' : '';
      if (err) { $('nl-err').textContent = err; $('nl-err').hidden = false; return; }
      const c = X.addLead({ name, email, phone: $('nl-phone').value.trim(), interest: $('nl-interest').value, stage: $('nl-stage').value, owner: $('nl-owner').value, source: $('nl-source').value });
      closeModals(); render(); showToast(`Added ${c.name} as a lead (${c.stage}) — synced to GHL.`); return;
    }
    if (e.target.closest('#ld-export')) { e.preventDefault(); showToast(`Exported ${filtered().length} leads to CSV.`); }
  });
  document.addEventListener('keydown', (e) => { const c = e.target.closest && e.target.closest('[data-ld-card]'); if (c && e.key === 'Enter') X.openRecord(c.dataset.ldCard, { from: 'leads' }); });
  ['ld-q', 'ld-source', 'ld-fu'].forEach((id) => $(id).addEventListener(id === 'ld-q' ? 'input' : 'change', render));
  // Drag a card to another stage → updates GHL.
  document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('.ld-card'); if (!c) return; dragKey = c.dataset.ldCard; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragKey); } catch (x) { /* */ } });
  document.addEventListener('dragend', () => { dragKey = null; document.querySelectorAll('.ld-card.dragging, .ld-col.over').forEach((n) => n.classList.remove('dragging', 'over')); });
  document.addEventListener('dragover', (e) => { const col = dragKey && e.target.closest && e.target.closest('[data-ld-col]'); if (!col) return; e.preventDefault(); document.querySelectorAll('.ld-col.over').forEach((n) => n !== col && n.classList.remove('over')); col.classList.add('over'); });
  document.addEventListener('drop', (e) => {
    const col = dragKey && e.target.closest && e.target.closest('[data-ld-col]'); if (!col) return; e.preventDefault();
    const c = X.get(dragKey), s = col.dataset.ldCol; dragKey = null;
    if (c && c.stage !== s) { X.setStage(c, s); render(); showToast(`Moved ${c.name} to ${s} (synced to GHL).`); }
  });
  X.moveLead = (key, stage) => { const c = X.get(key); if (c) { X.setStage(c, stage); render(); } };   // used by tests / tour
  X.onChange(() => setTimeout(() => { if ($('view-leads').classList.contains('active')) render(); }, 0));
  render();
})();
