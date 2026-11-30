/* ============================================================
   AMP Admin — Member record (one page per person)
   ------------------------------------------------------------
   Replaces the "Manage member" pop-up. Opened from the Members list,
   the dashboard's Newest members, the Inbox, and Leads (a lead is a
   person without a paid plan yet — same page).
   Header: name, tier / Lead, status, contact details, owner
   (synced with the GHL contact owner). Buttons: Email, Text, Call,
   Log a call, Add note (+ for leads: stage with its next automatic
   move, Contacted, Mark as lost / Reopen).
   Tabs: Activity (one timeline) · Messages · Requests ·
   Membership & billing (members) · Profile · Notes.
   Billing comes from Stripe; every action asks first and is logged.
   Every admin can refund and cancel. The team never sees or types
   full card numbers — they send a secure card-update link.
   Uses AmpCRM (admin-crm-store.js) and admin.js globals: members,
   navigate, openEdit, openModal, closeModals, showToast,
   CANCEL_REASONS (subscriptions-shared.js), coupons.
   ============================================================ */
(function () {
  const X = window.AmpCRM; if (!X) return;
  const $ = (id) => document.getElementById(id);
  const { esc, svg, ICO, money, fmtDay, fmtStamp, fmtWhen } = X;
  let cur = null, tab = 'activity', filter = 'all', from = 'members';

  $('view-members').insertAdjacentHTML('afterend', `<section class="view" id="view-member-record"><div id="mr-root"></div></section>`);

  /* ---------- open ---------- */
  function open(key, opts) {
    const c = X.get(key); if (!c) return;
    cur = c; opts = opts || {};
    tab = opts.tab || 'activity'; filter = 'all';
    const active = document.querySelector('.view.active');
    from = opts.from || (active && active.id !== 'view-member-record' ? active.id.replace('view-', '') : from);
    if (c.messages.some((m) => m.unread) && tab === 'messages') X.markRead(c);
    window.AmpPvNav = from === 'leads' ? 'leads' : from === 'inbox' ? 'inbox' : 'members';
    navigate('member-record');
    render(opts.channel);
  }
  X.openRecord = open;
  // Every "member:i" link opens the record instead of the old pop-up (new members still use the Add form).
  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-edit^="member:"]');
    if (!m || m.dataset.edit === 'member:new' || m.closest('#mr-root')) return;
    const key = X.memberKey(+m.dataset.edit.split(':')[1]); if (!key || !X.get(key)) return;
    e.preventDefault(); e.stopImmediatePropagation(); open(key);
  }, true);
  // Members list: the whole row opens the record (not just "Open"). Buttons, links, and checkboxes in the row keep their own job.
  document.addEventListener('click', (e) => {
    const tr = e.target.closest('#members-tbody tr'); if (!tr || e.target.closest('button, a, input, select, label, textarea')) return;
    if (window.getSelection && String(window.getSelection()).length) return;   // selecting text, not opening
    const b = tr.querySelector('[data-edit^="member:"]'); if (b) b.click();
  });

  /* ---------- render ---------- */
  const BACK = { members: 'Members', leads: 'Leads', inbox: 'Inbox', dashboard: 'Dashboard', requests: 'Requests' };
  const tierBadge = (t) => `<span class="badge ${t === 'VIP' ? 'badge-navy' : t === 'Elite' ? 'badge-pink' : 'badge-cyan'}">${t}</span>`;
  const statusDot = (s) => `<span class="dot-status dot-${s.toLowerCase().replace(/\s+/g, '')}">${s}</span>`;
  function render(channel) {
    const c = cur, member = X.isMember(c), m = c.m || {};
    const tabs = [['activity', 'Activity'], ['messages', 'Messages'], ['requests', 'Requests'], ...(member ? [['billing', 'Membership & billing']] : []), ['profile', 'Profile'], ['notes', 'Notes']];
    if (!tabs.some(([k]) => k === tab)) tab = 'activity';
    const fus = X.followUps(c).filter((t) => t >= X.NOW - X.D).sort((a, b) => a - b);
    $('mr-root').innerHTML = `
      <a href="#" class="back-link" data-nav="${from}">${svg('<path d="M19 12H5M12 19l-7-7 7-7"/>', 'width:16px;height:16px')} Back to ${BACK[from] || 'Members'}</a>
      <div class="card card-pad mr-head">
        <div class="mr-id"><div class="t-avatar mr-avatar">${X.initials(c.name)}</div>
          <div class="mr-id-main"><h1>${esc(c.name)}</h1>
            <div class="mr-tags">${member ? tierBadge(m.plan) : `<span class="badge badge-amber">Lead${c.lost ? ' · Lost' : ''}</span>`} ${member ? statusDot(m.status) : `<span class="t-sub" style="display:inline">${esc(c.source || '')}</span>`}
              ${member && m.membership ? `<span class="mship-tag ${m.membership === 'Enterprise' ? 'ent' : 'grp'}">${m.membership}</span>` : ''}</div>
            <div class="mr-contact"><span>${svg(ICO.email)} ${esc(c.email)}</span><span>${svg(ICO.call)} ${esc(c.phone)}</span>${member ? `<span>NMLS ${esc(m.nmls || '—')}</span><span>${esc(m.role || '')}${m.state ? ` · ${esc(m.state)}` : ''}</span><span>Member since ${esc(m.joined || '—')}</span>` : `<span>Interested in ${esc(c.interest || '—')}</span><span>Lead since ${fmtDay(c.created)}</span>`}</div>
          </div></div>
        <div class="mr-side">
          <label class="mr-owner">Owner <select class="select" id="mr-owner">${X.team.map((t) => `<option ${t === c.owner ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
          ${member ? '' : `<div class="mr-owner mr-stage"><span>Stage</span><span class="ld-stage"><span class="ld-dot s-${c.lost ? 'lost' : c.stage.toLowerCase().replace(/\s+/g, '')}"></span>${c.lost ? 'Lost' : esc(c.stage)}</span>${!c.lost && X.leadAutoNote ? X.leadAutoNote(c) : ''}</div>`}
        </div>
        <div class="mr-actions">
          <button class="btn btn-primary btn-sm" data-mr-msg="email">${svg(ICO.email, 'width:15px;height:15px')} Email</button>
          <button class="btn btn-outline btn-sm" data-mr-msg="sms">${svg(ICO.sms, 'width:15px;height:15px')} Text</button>
          <button class="btn btn-outline btn-sm" data-mr-call="dial">${svg(ICO.call, 'width:15px;height:15px')} Call</button>
          <button class="btn btn-outline btn-sm" data-mr-call="log">Log a call</button>
          <button class="btn btn-outline btn-sm" data-mr-tab="notes" data-mr-focus="note">Add note</button>
          ${member ? '' : c.lost ? '<button class="btn btn-outline btn-sm" data-mr-reopen>Reopen lead</button>' : `${c.stage === 'Contacted' ? '' : `<button class="btn btn-outline btn-sm" data-mr-contacted>${svg(ICO.check, 'width:15px;height:15px')} Contacted</button>`}<button class="btn btn-outline btn-sm mr-lost" data-mr-lost>Mark as lost</button>`}
        </div>
        ${fus.length ? `<div class="mr-fu">${svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', 'width:15px;height:15px')} Follow-up ${fus[0] <= X.NOW + X.D ? '<strong>due today</strong>' : `on ${fmtDay(fus[0])}`}</div>` : ''}
      </div>
      <div class="filters mr-tabs" role="tablist">${tabs.map(([k, l]) => `<button class="chip ${k === tab ? 'active' : ''}" data-mr-tab="${k}" role="tab">${l}${k === 'messages' && X.unread(c) ? ' <span class="mr-dot"></span>' : ''}</button>`).join('')}</div>
      <div id="mr-body">${body(channel)}</div>`;
    if (tab === 'messages') { const t = document.querySelector('#mr-body .crm-thread'); if (t) t.scrollTop = t.scrollHeight; }
  }

  function body(channel) {
    const c = cur;
    if (tab === 'activity') {
      const all = X.activity(c), F = [['all', 'All'], ['message', 'Messages'], ['call', 'Calls'], ['note', 'Notes'], ['request', 'Requests'], ['billing', 'Billing'], ['lead', 'Lead']];
      const list = all.filter((e) => filter === 'all' || e.type === filter);
      return `<div class="filters mr-afilter">${F.filter(([k]) => k === 'all' || all.some((e) => e.type === k)).map(([k, l]) => `<button class="chip ${k === filter ? 'active' : ''}" data-mr-filter="${k}">${l}</button>`).join('')}</div>
        <div class="card card-pad"><div class="mr-timeline">${list.map((e) => `<div class="mr-ev t-${e.type}"><span class="mr-ev-ico">${svg(ICO[e.icon] || ICO.note)}</span>
          <div class="mr-ev-main"><div class="mr-ev-t">${esc(e.title)}${e.open ? ` <button class="link-act" data-arq-open="${esc(e.open)}">Open</button>` : ''}</div>${e.body ? `<div class="mr-ev-b">${esc(e.body)}</div>` : ''}
          <div class="t-sub">${fmtStamp(e.at)} · ${esc(e.by || '')}</div></div></div>`).join('') || '<div class="crm-empty">Nothing here yet.</div>'}</div></div>`;
    }
    if (tab === 'messages') {
      const lastIn = c.messages.slice().sort((a, b) => a.at - b.at).slice(-1)[0];   // reply in the channel the conversation is in
      return `<div class="card crm-convo"><div class="crm-thread">${X.threadHtml(c)}</div>${X.composerHtml(c, channel || (lastIn ? lastIn.channel : 'email'))}</div>`;
    }
    if (tab === 'requests') {
      const rs = X.requestsOf(c);
      return `<div class="table-wrap"><div class="table-scroll"><table class="adm"><thead><tr><th>Request</th><th>Type</th><th>Status</th><th>Last activity</th><th class="t-right"></th></tr></thead><tbody>
        ${rs.map((r) => `<tr style="cursor:pointer" data-arq-open="${esc(r.id)}"><td><div class="t-strong">${esc(r.title || r.id)}</div><div class="t-sub">${esc(r.id)}</div></td><td>${esc(r.type)}</td><td>${statusPill(r.status)}</td><td class="t-nowrap">${esc(AmpRequests.fmt && AmpRequests.fmt.date ? AmpRequests.fmt.date(r.createdAt) : '')}</td><td class="t-right"><button class="link-act" data-arq-open="${esc(r.id)}">Open</button></td></tr>`).join('')
          || '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:28px">No requests from this person.</td></tr>'}</tbody></table></div></div>`;
    }
    if (tab === 'billing') return billing();
    if (tab === 'profile') {
      const m = c.m || {}, row = (k, v) => `<div class="mr-kv"><span>${k}</span><span>${v || '—'}</span></div>`;
      return `<div class="card card-pad"><div class="section-title" style="margin-bottom:8px"><h2 style="font-size:16px">Profile</h2>${X.isMember(c) ? '<button class="btn btn-outline btn-sm" data-mr-editprofile>Edit profile</button>' : ''}</div>
        ${row('Full name', esc(c.name))}${row('Email', esc(c.email))}${row('Phone', esc(c.phone))}
        ${X.isMember(c) ? row('NMLS #', esc(m.nmls)) + row('Role', esc(m.role)) + row('Mailing state', esc(m.state)) + row('Licensed states', esc((m.licensed || []).join(', '))) + row('Membership type', esc(m.membership || 'Individual')) + (m.org ? row('Company', esc(m.org)) : '')
          : row('Source', esc(c.source)) + row('Interested in', esc(c.interest)) + (c.cart ? row('Started sign-up', `${esc(c.cart.plan)} · ${esc(c.cart.billing)} · ${esc(c.cart.amount)} — ${esc(c.step)}`) : '')}
        <p class="t-sub" style="margin:12px 0 0">Contact details stay in sync with GHL.</p></div>`;
    }
    // notes
    const notes = c.notes.slice().sort((a, b) => (b.pinned - a.pinned) || (b.at - a.at));
    return `<div class="card card-pad"><div class="field" style="margin:0"><label for="mr-note">Add a note</label><textarea class="input" id="mr-note" rows="3" placeholder="Only your team sees notes. They sync to GHL."></textarea></div>
      <div style="display:flex;gap:10px;align-items:center;margin-top:10px"><label class="mr-pin"><input type="checkbox" id="mr-note-pin"> Pin to top</label><span class="spacer" style="flex:1"></span><button class="btn btn-primary btn-sm" data-mr-addnote>Save note</button></div></div>
      <div class="mr-notes">${notes.map((n) => `<div class="card card-pad mr-note${n.pinned ? ' pinned' : ''}">${n.pinned ? `<span class="mr-note-pin">${svg(ICO.pin, 'width:13px;height:13px')} Pinned</span>` : ''}<p>${esc(n.text)}</p><div class="t-sub">${esc(n.by)} · ${fmtStamp(n.at)}</div></div>`).join('') || '<div class="crm-empty">No notes yet.</div>'}</div>`;
  }

  /* ---------- Membership & billing (Stripe) ---------- */
  function billing() {
    const c = cur, m = c.m;
    const per = m.billing === 'Annual' ? 'yr' : 'mo';
    const failed = c.invoices.find((i) => i.status === 'Failed');
    const allot = { Premium: '1 / month', Elite: '6 / month', VIP: 'Unlimited' }[m.plan];
    return `<div class="mr-bill-grid">
      <div class="card card-pad"><div class="section-title" style="margin-bottom:10px"><h2 style="font-size:16px">Plan</h2>${statusDot(m.status)}</div>
        <div class="mr-plan"><span class="mr-plan-t">${esc(m.plan)}</span><span class="mr-plan-p">${money(c.price)}/${per} · ${esc(m.billing)}</span></div>
        ${m.status === 'Cancelling' ? `<div class="mr-kv mr-ends"><span>Membership ends</span><span>${esc(m.next || '—')} · no further charges</span></div>` : `<div class="mr-kv"><span>Next payment</span><span>${esc(m.next || '—')}</span></div>`}
        <div class="mr-kv"><span>Escalations</span><span>${m.plan === 'VIP' ? 'Unlimited' : `${m.used || 0} used of ${allot}`}${c.extraEsc ? ` · ${c.extraEsc} extra bought` : ''}</span></div>
        <div class="mr-kv"><span>Member since</span><span>${esc(m.joined || '—')}</span></div>
        <div class="mr-bill-acts">
          <button class="btn btn-outline btn-sm" data-mr-bill="plan">Change plan</button>
          <button class="btn btn-outline btn-sm" data-mr-bill="period">Switch to ${m.billing === 'Annual' ? 'monthly' : 'annual'}</button>
          <button class="btn btn-outline btn-sm" data-mr-bill="coupon">Apply a coupon</button>
          ${m.status === 'Cancelling' ? '<button class="btn btn-primary btn-sm" data-mr-bill="uncancel">Resume membership</button>' : `<button class="btn btn-outline btn-sm" data-mr-bill="${m.status === 'Paused' ? 'resume' : 'pause'}">${m.status === 'Paused' ? 'Resume' : 'Pause'}</button>`}
          <button class="btn btn-outline btn-sm" data-mr-bill="grant">Grant an escalation</button>
          ${m.status === 'Canceled' ? '' : `<button class="btn btn-outline btn-sm mr-danger" data-mr-bill="cancel">${m.status === 'Cancelling' ? 'Cancel right away' : 'Cancel membership'}</button>`}
        </div></div>
      <div class="card card-pad"><div class="section-title" style="margin-bottom:10px"><h2 style="font-size:16px">Payment method</h2></div>
        <div class="mr-card">${svg(ICO.billing)}<div><div class="t-strong">${esc(c.card.brand)} ending ${esc(c.card.last4)}</div><div class="t-sub">Expires ${esc(c.card.exp)}</div></div></div>
        ${failed ? `<div class="mr-failed">Last payment of ${money(failed.amount)} failed on ${fmtDay(failed.at)}.</div>` : ''}
        <div class="mr-bill-acts"><button class="btn btn-outline btn-sm" data-mr-bill="cardlink">Send card-update link</button>${failed ? '<button class="btn btn-primary btn-sm" data-mr-bill="retry">Retry payment</button>' : ''}</div>
        <p class="t-sub" style="margin:10px 0 0">Card numbers are never shown or typed here — the member updates their card through a secure Stripe link.</p></div>
    </div>
    <div class="table-wrap" style="margin-top:20px"><div class="table-scroll"><table class="adm"><thead><tr><th>Date</th><th>Invoice</th><th class="t-right">Amount</th><th>Status</th><th class="t-right"></th></tr></thead><tbody>
      ${c.invoices.slice().sort((a, b) => b.at - a.at).map((i, k) => `<tr><td class="t-nowrap">${fmtDay(i.at)}</td><td class="t-sub" style="display:table-cell">${esc(i.id)}</td><td class="t-right">${money(i.amount)}${i.refunded ? `<div class="t-sub">${money(i.refunded)} refunded</div>` : ''}</td>
        <td><span class="badge ${i.status === 'Paid' ? 'badge-green' : i.status === 'Failed' ? 'badge-red' : 'badge-navy'}">${i.status}</span></td>
        <td class="t-right"><div class="row-actions">${i.status === 'Paid' && i.refunded < i.amount ? `<button class="link-act" data-mr-bill="refund" data-mr-inv="${esc(i.id)}">Refund</button>` : ''}<button class="link-act" data-toast="Downloaded invoice ${esc(i.id)} (PDF).">PDF</button></div></td></tr>`).join('')}
    </tbody></table></div></div>`;
  }

  // Billing actions: one confirm dialog that says exactly what will happen.
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay" id="modal-mrbill"><div class="modal" style="max-width:500px">
      <div class="modal-head"><div><h2 id="mb-title">Confirm</h2><p id="mb-sub"></p></div><button class="modal-close" data-close aria-label="Close">${svg(ICO.close, 'width:18px;height:18px')}</button></div>
      <div class="modal-body" id="mb-body"></div>
      <div class="modal-foot"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="mb-go">Confirm</button></div></div></div>`);
  let pending = null;
  const radio = (name, opts, sel) => `<div class="mb-radios">${opts.map(([v, l, s]) => `<label class="mb-radio"><input type="radio" name="${name}" value="${esc(v)}" ${v === sel ? 'checked' : ''}><span><strong>${l}</strong>${s ? `<span class="t-sub">${s}</span>` : ''}</span></label>`).join('')}</div>`;
  function billAction(kind, inv) {
    const c = cur, m = c.m, per = m.billing === 'Annual' ? 'Annual' : 'Monthly';
    const P = X.PRICE, cfg = {
      plan: { t: 'Change plan', s: 'Charged or credited the difference today (prorated) through Stripe.', b: radio('mb-plan', ['Premium', 'Elite', 'VIP'].map((p) => [p, `${p} — ${money(P[p][per])}/${per === 'Annual' ? 'yr' : 'mo'}`, p === m.plan ? 'Current plan' : p === 'VIP' || (p === 'Elite' && m.plan === 'Premium') ? 'Upgrade — prorated charge today' : 'Downgrade — credit applied to the next invoice']), m.plan), go: 'Change plan' },
      period: { t: `Switch to ${per === 'Annual' ? 'monthly' : 'annual'}`, s: `${m.plan} ${per === 'Annual' ? 'monthly' : 'annual'}: ${money(P[m.plan][per === 'Annual' ? 'Monthly' : 'Annual'])}/${per === 'Annual' ? 'mo' : 'yr'}. Takes effect at the next renewal (${m.next || '—'}).`, b: '', go: 'Switch' },
      coupon: { t: 'Apply a coupon', s: 'Applies to the next invoice in Stripe.', b: `<div class="field"><label>Coupon</label><select class="select" id="mb-coupon">${(typeof coupons !== 'undefined' ? coupons : []).filter((k) => k.status === 'Active').map((k) => `<option value="${esc(k.code)}">${esc(k.code)} — ${esc(k.desc)}</option>`).join('')}</select></div>`, go: 'Apply coupon' },
      pause: { t: 'Pause membership', s: 'No charges while paused; portal access pauses too.', b: radio('mb-pause', [['1', '1 month'], ['2', '2 months'], ['3', '3 months']], '1'), go: 'Pause' },
      resume: { t: 'Resume membership', s: `Billing restarts today at ${money(c.price)}/${per === 'Annual' ? 'yr' : 'mo'} and access comes back right away.`, b: '', go: 'Resume' },
      grant: { t: 'Grant an escalation', s: 'Adds 1 complimentary escalation to this month — no charge.', b: '', go: 'Grant' },
      uncancel: { t: 'Resume membership', s: `Takes back the cancellation. ${c.name.split(' ')[0]} keeps ${esc(m.plan)} and renews on ${esc(m.next || 'the renewal date')} at ${money(c.price)}/${per === 'Annual' ? 'yr' : 'mo'}.`, b: '', go: 'Resume membership' },
      cancel: { t: m.status === 'Cancelling' ? 'Cancel right away' : 'Cancel membership', s: m.status === 'Cancelling' ? `Already set to end ${m.next || 'at renewal'}. This ends access today instead.` : 'Recorded in the Subscriptions report with the reason.', b: (m.status === 'Cancelling' ? radio('mb-when', [['now', 'Right away', 'Access ends today; no refund unless you issue one']], 'now') : radio('mb-when', [['end', 'At the end of the paid period', `Keeps access until ${m.next || 'renewal'}; shows "Cancelling · ends ${m.next || 'at renewal'}" with Resume`], ['now', 'Right away', 'Access ends today; no refund unless you issue one']], 'end'))
        + `<div class="field" style="margin-top:12px"><label>Reason</label><select class="select" id="mb-reason">${(window.CANCEL_REASONS || []).map((r) => `<option>${esc(r.label || r)}</option>`).join('')}</select></div>`, go: 'Cancel membership', danger: true },
      cardlink: { t: 'Send card-update link', s: `Emails ${c.email} a secure Stripe link to update their card. It expires in 24 hours.`, b: '', go: 'Send link' },
      retry: { t: 'Retry payment', s: `Charges ${money(c.price)} to ${c.card.brand} ending ${c.card.last4} now.`, b: '', go: 'Retry now' },
      refund: (() => { const i = c.invoices.find((x) => x.id === inv); const max = i ? i.amount - i.refunded : 0;
        return { t: 'Refund a payment', s: i ? `${money(i.amount)} paid ${fmtDay(i.at)} · ${i.id}. Refunds go back to the card in 5–10 days and can't be undone.` : '', b: `${radio('mb-refund', [['full', `Full refund — ${money(max)}`], ['part', 'Partial refund']], 'full')}<div class="field" style="margin-top:10px"><label>Partial amount</label><input class="input" id="mb-amt" type="number" min="1" max="${max}" step="0.01" placeholder="${money(max)} max"></div>`, go: 'Refund', danger: true, max }; })(),
    }[kind];
    pending = { kind, inv, cfg };
    $('mb-title').textContent = cfg.t; $('mb-sub').textContent = cfg.s; $('mb-body').innerHTML = cfg.b || '<p class="t-sub" style="margin:0">This goes through Stripe and is recorded in the Activity log.</p>';
    $('mb-go').textContent = cfg.go; $('mb-go').classList.toggle('bk-danger-solid', !!cfg.danger);
    openModal('mrbill');
  }
  function applyBill() {
    const c = cur, m = c.m, { kind, inv, cfg } = pending; const val = (n) => (document.querySelector(`input[name="${n}"]:checked`) || {}).value;
    let msg = '';
    if (kind === 'plan') { const p = val('mb-plan'); if (p === m.plan) { closeModals(); return; } X.billing(c, `Plan changed: ${m.plan} → ${p}`); m.plan = p; c.price = X.PRICE[p][m.billing === 'Annual' ? 'Annual' : 'Monthly']; msg = `Changed ${c.name} to ${p}.`; }
    if (kind === 'period') { const to = m.billing === 'Annual' ? 'Monthly' : 'Annual'; X.billing(c, `Billing switches to ${to.toLowerCase()} at renewal`); m.billing = to; msg = `${c.name} switches to ${to.toLowerCase()} billing at renewal.`; }
    if (kind === 'coupon') { const k = $('mb-coupon').value; X.billing(c, `Coupon ${k} applied to the next invoice`); msg = `Applied ${k} to ${c.name}'s next invoice.`; }
    if (kind === 'pause') { const n = val('mb-pause'); m.status = 'Paused'; X.billing(c, `Paused for ${n} month${n === '1' ? '' : 's'}`); msg = `Paused ${c.name}'s membership for ${n} month${n === '1' ? '' : 's'}.`; }
    if (kind === 'resume') { m.status = 'Active'; X.billing(c, 'Membership resumed'); msg = `Resumed ${c.name}'s membership.`; }
    if (kind === 'grant') { m.used = Math.max(0, (m.used || 0) - 1); X.billing(c, 'Granted 1 complimentary escalation'); msg = `Granted ${c.name} 1 complimentary escalation.`; }
    if (kind === 'cancel') { const now = val('mb-when') === 'now'; const r = $('mb-reason').value; const ends = m.next; m.status = now ? 'Canceled' : 'Cancelling'; if (now) m.next = '—'; X.billing(c, now ? 'Membership canceled' : `Set to cancel — ends ${ends || 'at renewal'}`, `Reason: ${r}`); msg = now ? `Canceled ${c.name}'s membership.` : `${c.name}'s membership ends ${ends || 'at renewal'}. Shows as Cancelling until then.`; }
    if (kind === 'uncancel') { m.status = 'Active'; X.billing(c, `Cancellation taken back — renews ${m.next || 'at renewal'}`); msg = `Resumed ${c.name}'s membership. It renews ${m.next || 'at renewal'}.`; }
    if (kind === 'cardlink') { X.billing(c, 'Sent card-update link'); msg = `Sent ${c.name} a secure card-update link.`; }
    if (kind === 'retry') { const f = c.invoices.find((i) => i.status === 'Failed'); if (f) f.status = 'Paid'; m.status = 'Active'; X.billing(c, `Retried payment — ${money(c.price)} paid`); msg = `Payment of ${money(c.price)} went through for ${c.name}.`; }
    if (kind === 'refund') {
      const i = c.invoices.find((x) => x.id === inv), part = val('mb-refund') === 'part', amt = part ? Number($('mb-amt').value) : cfg.max;
      if (!(amt > 0 && amt <= cfg.max + 0.001)) { showToast(`Enter an amount up to ${money(cfg.max)}.`); return; }
      i.refunded += amt; if (i.refunded >= i.amount) i.status = 'Refunded'; X.billing(c, `Refunded ${money(amt)} of ${i.id}`); msg = `Refunded ${money(amt)} to ${c.name}.`;
    }
    pending = null; closeModals(); render(); if (typeof renderMembers === 'function') renderMembers(); showToast(msg);
  }

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    if (!cur) return; let m;
    if ((m = e.target.closest('[data-mr-tab]'))) { e.preventDefault(); tab = m.dataset.mrTab; if (tab === 'messages') X.markRead(cur); render(); if (m.dataset.mrFocus) setTimeout(() => $('mr-note') && $('mr-note').focus(), 0); return; }
    if ((m = e.target.closest('[data-mr-filter]'))) { filter = m.dataset.mrFilter; render(); return; }
    if ((m = e.target.closest('[data-mr-msg]'))) { tab = 'messages'; X.markRead(cur); render(m.dataset.mrMsg); setTimeout(() => { const b = document.querySelector('#mr-body .crm-body'); if (b) b.focus(); }, 0); return; }
    if ((m = e.target.closest('[data-mr-call]'))) { X.openCall(cur, m.dataset.mrCall === 'dial'); return; }
    if (e.target.closest('[data-mr-addnote]')) { const t = $('mr-note').value.trim(); if (!t) { showToast('Write a note first.'); return; } X.addNote(cur, t, $('mr-note-pin').checked); render(); showToast(`Saved a note on ${cur.name}.`); return; }
    if (e.target.closest('[data-mr-editprofile]')) { const i = members.indexOf(cur.m); if (i > -1) openEdit(`member:${i}`); return; }
    if ((m = e.target.closest('[data-mr-bill]'))) { e.preventDefault(); billAction(m.dataset.mrBill, m.dataset.mrInv); return; }
    if (e.target.closest('#mb-go')) { e.preventDefault(); if (pending) applyBill(); return; }
    if (e.target.closest('[data-mr-lost]')) { if (X.openLost) X.openLost(cur, () => render()); return; }
    if (e.target.closest('[data-mr-reopen]')) { X.reopen(cur); render(); showToast(`Reopened ${cur.name} — back to New (synced to GHL).`); return; }
    if (e.target.closest('[data-mr-contacted]')) { X.markContacted(cur); render(); showToast(`Marked ${cur.name} contacted — moved to Contacted (synced to GHL).`); return; }
  });
  document.addEventListener('change', (e) => {
    if (!cur) return;
    if (e.target.id === 'mr-owner') { X.setOwner(cur, e.target.value); render(); showToast(`${cur.name}'s owner is now ${e.target.value} (synced to GHL).`); }
  });
  // Re-draw after changes made elsewhere (call log, sends) — once any pop-up has closed.
  X.onChange(() => setTimeout(() => { if (cur && document.getElementById('view-member-record').classList.contains('active') && !document.querySelector('#modal-mrbill.open, #modal-crmcall.open, #modal-crmlost.open')) render(); }, 0));
})();
