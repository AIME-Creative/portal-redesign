/* ============================================================
   AMP Admin — Dashboard: the membership team's day
   ------------------------------------------------------------
   Adds a "Your day" row to the dashboard (above Quick links):
   Unread messages (→ Inbox), Follow-ups due today (→ a list of
   people to call back, each opening their record), and New leads
   this week (→ Leads). Counts are for contacts you own.
   Adds "Bulk send" to Quick links.
   Uses AmpCRM and admin.js globals: navigate, openModal.
   ============================================================ */
(function () {
  const X = window.AmpCRM; if (!X) return;
  const $ = (id) => document.getElementById(id);
  const { esc, svg, ICO } = X;
  const ql = document.querySelector('#view-dashboard .dash-ql');
  ql.insertAdjacentHTML('beforebegin', `<div class="dash-day"><div class="section-title"><h2>Your day</h2></div><div class="pr-tiles" id="dash-day"></div></div>`);
  $('dash-quick').insertAdjacentHTML('beforeend', `
            <div class="ql-item">
              <button class="qa" data-nav="bulk-send"><div class="qa-ico pink">${svg(ICO.send)}</div>
                <div><div class="qa-t">Bulk send</div><div class="qa-s">Email or text many people</div></div></button>
              <a href="#" class="ql-all" data-nav="email-reports">View email reports <span>→</span></a>
            </div>`);
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay" id="modal-fu"><div class="modal" style="max-width:520px">
      <div class="modal-head"><div><h2>Follow-ups due today</h2><p>People you own with a follow-up due.</p></div><button class="modal-close" data-close aria-label="Close">${svg(ICO.close, 'width:18px;height:18px')}</button></div>
      <div class="modal-body" id="fu-body" style="padding-top:6px"></div>
      <div class="modal-foot"><button class="btn btn-primary" data-close>Close</button></div></div></div>`);
  const mine = () => X.contacts.filter((c) => c.owner === X.me);
  const due = () => mine().filter((c) => !c.lost && X.dueToday(c));
  function render() {
    const unread = mine().filter((c) => !c.done && X.unread(c)).length;
    const newLeads = mine().filter((c) => c.kind === 'lead' && !c.lost && c.created >= X.NOW - 7 * X.D).length;
    const tile = (ico, cls, n, lbl, attr) => `<button type="button" class="pr-tile" ${attr}><span class="pr-tile-ico ${cls}">${svg(ico)}</span><span><span class="pr-tile-val">${n}</span><span class="pr-tile-lbl">${lbl}</span></span></button>`;
    $('dash-day').innerHTML = tile(ICO.sms, 'i-pink', unread, 'Unread messages', 'data-nav="inbox"')
      + tile('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', 'i-navy', due().length, 'Follow-ups due today', 'data-dash-fu')
      + tile(ICO.lead, 'i-cyan', newLeads, 'New leads this week', 'data-nav="leads"');
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-dash-fu]')) {
      const list = due();
      $('fu-body').innerHTML = list.map((c) => { const last = c.calls.slice(-1)[0];
        return `<button type="button" class="list-row dash-member" data-fu-open="${esc(c.key)}"><div class="t-avatar">${X.initials(c.name)}</div>
          <div class="list-main"><div class="lt">${esc(c.name)}</div><div class="ls">${X.isMember(c) ? esc(c.m.plan) + ' member' : `Lead · ${esc(c.stage)}`}${last && last.notes ? ` · ${esc(last.notes)}` : ''}</div></div>
          <svg class="dash-member-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg></button>`; }).join('') || '<div class="crm-empty">Nothing due today.</div>';
      openModal('fu'); return;
    }
    const o = e.target.closest('[data-fu-open]'); if (o) { closeModals(); X.openRecord(o.dataset.fuOpen, { from: 'dashboard' }); }
  });
  X.onChange(render);
  render();
})();
