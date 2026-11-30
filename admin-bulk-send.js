/* ============================================================
   AMP Admin — Bulk send (Communications → Bulk send)
   ------------------------------------------------------------
   One email or text message to many people, sent through GHL.
   • Email or Text message first.
   • Email: from, subject, preview text, body (the Help Center's
     rich-text editor in production), saved templates, merge fields.
   • Text: message with merge fields, character / segment count,
     optional link. Only people with a mobile number who haven't
     replied STOP; sends within GHL's texting hours.
   • Audience builder: members and / or leads; tier, status, billing
     period, role, mailing state, membership type, lead stage, GHL tag.
     Shows how many will get it and how many are left out and why
     (unsubscribed / no mobile / texted STOP).
   • Send a test to yourself, Preview (shared email preview lightbox),
     then Send now or Schedule — always confirms the count first.
   • Past sends: email results link to Email reports; texts show
     delivered and replies.
   Prototype: audience counts are made-up sample numbers shaped like
   the real ones (based on admin.js membershipBreakdown); in memory.
   Uses AmpCRM, AmpEmailPreview, and admin.js globals: members,
   membershipBreakdown, navigate, openModal, closeModals, showToast.
   ============================================================ */
(function () {
  const X = window.AmpCRM; if (!X) return;
  const $ = (id) => document.getElementById(id);
  const { esc, svg, ICO } = X;
  const inboxNav = document.querySelector('#sidebar .nav-item[data-nav="inbox"]');
  inboxNav.insertAdjacentHTML('afterend', `<button class="nav-item" data-nav="bulk-send">${svg(ICO.send)} Bulk send</button>`);

  const TIERS = ['Premium', 'Elite', 'VIP'], STATUSES = ['Active', 'Trialing', 'Past due', 'Cancelling', 'Paused', 'Canceled'];
  const ROLES = ['Broker Owner', 'Loan Officer', 'Loan Officer Assistant', 'Processor'];
  const TAGS = ['fuse-2026-attendee', 'webinar-registrant', 'wmn-member', 'newsletter', 'mortgage-mornings'];
  const TEMPLATES = {
    email: [['Monthly member update', 'What\'s new in AMP this month', 'New lenders, Vault replays, and what\'s coming up.', 'Hi {first},\n\nHere\'s what\'s new for {plan} members this month…'],
      ['Renewal reminder', 'Your AIME membership renews soon', 'No action needed — here\'s what\'s included.', 'Hi {first},\n\nYour {plan} membership renews soon. Here\'s everything that\'s included…'],
      ['Event invite', 'You\'re invited: Fuse 2026', 'Austin, TX · Sept 24–26', 'Hi {first},\n\nFuse 2026 is coming to Austin…']],
    sms: [['Event reminder', 'Hi {first}, Mortgage Mornings is live tomorrow at 9 AM ET. Join here: amp.aime.link/mm'],
      ['Payment reminder', 'Hi {first}, your AIME payment didn\'t go through. Update your card here: amp.aime.link/card'],
      ['Fuse tickets', 'Hi {first}, Fuse 2026 early-bird pricing ends Friday! Grab your ticket: amp.aime.link/fuse']],
  };
  // Made-up list sizes shaped like the real ones.
  const LEAD_N = { New: 142, Hot: 24, Warm: 66, Cold: 418, Contacted: 87, 'Abandoned Cart': 38 };
  const STATUS_SHARE = { Active: 0.85, Trialing: 0.03, 'Past due': 0.05, Cancelling: 0.01, Paused: 0.02, Canceled: 0.04 };
  const share = (field, vals, all) => (vals.length === 0 || vals.length === all.length ? 1 : (() => {
    const pool = members.filter((m) => !m.synced); const hit = pool.filter((m) => vals.includes(m[field])).length; return pool.length ? hit / pool.length : 1; })());

  $('view-notifications').insertAdjacentHTML('beforebegin', `
    <section class="view" id="view-bulk-send">
      <div class="adm-section-head"><div class="page-head" style="margin:0"><h1>Bulk send</h1><p>One email or text to many members or leads — sent through GHL. Email results show up in Email reports.</p></div></div>
      <div class="bs-grid">
        <div class="card card-pad">
          <div class="crm-chan bs-chan" role="tablist"><button type="button" class="on" data-bs-chan="email">${svg(ICO.email)} Email</button><button type="button" data-bs-chan="sms">${svg(ICO.sms)} Text message</button></div>
          <div class="field"><label for="bs-tpl">Start from a template</label><select class="select" id="bs-tpl"></select></div>
          <div id="bs-email-fields">
            <div class="field"><label for="bs-from">From</label><select class="select" id="bs-from"><option>AIME Membership Team</option><option>Each person's owner</option>${X.team.map((t) => `<option>${esc(t)}</option>`).join('')}</select></div>
            <div class="field"><label for="bs-subj">Subject</label><input class="input" id="bs-subj" placeholder="e.g. What's new in AMP this month"></div>
            <div class="field"><label for="bs-pre">Preview text</label><input class="input" id="bs-pre" placeholder="Shows after the subject in most inboxes"></div>
          </div>
          <div class="field"><label for="bs-body" id="bs-body-l">Message</label><textarea class="input" id="bs-body" rows="9" placeholder="Write your email…"></textarea>
            <div class="bs-merge">Insert: ${['{first}', '{plan}', '{renewal date}'].map((t) => `<button type="button" data-bs-merge="${t}">${t}</button>`).join('')}<span class="spacer"></span><span class="crm-count" id="bs-count"></span></div>
            <div class="hint" id="bs-sms-hint" hidden>Texts only go to people with a mobile number who haven't replied STOP, and send within GHL's texting hours (8 AM – 9 PM in their time zone).</div></div>
        </div>
        <div class="bs-side">
          <div class="card card-pad">
            <h2 class="bs-h">Audience</h2>
            <div class="field"><label>Send to</label><div class="bs-seg">${[['members', 'Members'], ['leads', 'Leads'], ['both', 'Both']].map(([k, l], i) => `<button type="button" class="${i ? '' : 'on'}" data-bs-who="${k}">${l}</button>`).join('')}</div></div>
            <div id="bs-member-f">
              <div class="field"><label>Tier</label><div class="bs-checks">${TIERS.map((t) => `<label><input type="checkbox" data-bs-tier value="${t}" checked> ${t}</label>`).join('')}</div></div>
              <div class="field"><label>Status</label><div class="bs-checks">${STATUSES.map((t) => `<label><input type="checkbox" data-bs-status value="${t}" ${['Active', 'Trialing', 'Past due'].includes(t) ? 'checked' : ''}> ${t}</label>`).join('')}</div></div>
              <div class="field-row"><div class="field"><label for="bs-billing">Billing</label><select class="select" id="bs-billing"><option value="">Any</option><option>Monthly</option><option>Annual</option></select></div>
                <div class="field"><label for="bs-mtype">Membership type</label><select class="select" id="bs-mtype"><option value="">Any</option><option>Individual</option><option>Group</option><option>Enterprise</option></select></div></div>
              <div class="field-row"><div class="field"><label for="bs-role">Role</label><select class="select" id="bs-role"><option value="">Any</option>${ROLES.map((r) => `<option>${r}</option>`).join('')}</select></div>
                <div class="field"><label for="bs-state">Mailing state</label><input class="input" id="bs-state" placeholder="Any, or e.g. FL, TX"></div></div>
            </div>
            <div id="bs-lead-f" hidden><div class="field"><label>Lead stage</label><div class="bs-checks">${X.STAGES.map((t) => `<label><input type="checkbox" data-bs-stage value="${t}" checked> ${t}</label>`).join('')}</div></div></div>
            <div class="field"><label for="bs-tag">GHL tag</label><select class="select" id="bs-tag"><option value="">Any</option>${TAGS.map((t) => `<option>${t}</option>`).join('')}</select></div>
          </div>
          <div class="card card-pad bs-summary" id="bs-summary"></div>
        </div>
      </div>
      <div class="section-title" style="margin-top:28px"><h2>Past sends</h2></div>
      <div class="table-wrap"><div class="table-scroll"><table class="adm"><thead><tr><th>Sent</th><th>Type</th><th>Subject / message</th><th>Audience</th><th class="t-right">Recipients</th><th>Results</th></tr></thead><tbody id="bs-hist"></tbody></table></div></div>
    </section>`);

  let chan = 'email', who = 'members';
  const history = [
    { at: X.NOW - 26 * X.H, chan: 'email', title: 'Newsletter — Jun 24, 2026', aud: 'Members + leads · all tiers', n: 18401, res: { open: '23.3%', report: true } },
    { at: X.NOW - 50 * X.H, chan: 'sms', title: 'Hi {first}, Mortgage Mornings is live tomorrow at 9 AM ET…', aud: 'Members · all tiers · Active', n: 1086, res: { delivered: 1071, replies: 18 } },
    { at: X.NOW - 75 * X.H, chan: 'email', title: 'Fuse 2026 — Early-bird ends Friday', aud: 'Members · all tiers', n: 4460, res: { open: '36.1%', report: true } },
    { at: X.NOW + 46 * X.H, chan: 'email', title: 'Your AIME membership renews soon', aud: 'Members · Annual · renewing in July', n: 214, scheduled: true },
  ];
  function audience() {
    const tiers = [...document.querySelectorAll('[data-bs-tier]:checked')].map((i) => i.value);
    const sts = [...document.querySelectorAll('[data-bs-status]:checked')].map((i) => i.value);
    const stages = [...document.querySelectorAll('[data-bs-stage]:checked')].map((i) => i.value);
    let mN = 0, lN = 0;
    if (who !== 'leads') {
      const base = membershipBreakdown.filter((b) => tiers.includes(b.plan)).reduce((a, b) => a + b.count, 0) / 0.86;   // all statuses
      const st = sts.reduce((a, s) => a + (STATUS_SHARE[s] || 0), 0);
      const bill = $('bs-billing').value ? share('billing', [$('bs-billing').value], ['Monthly', 'Annual']) : 1;
      const role = $('bs-role').value ? share('role', [$('bs-role').value], ROLES) : 1;
      const mtype = { '': 1, Individual: 0.82, Group: 0.11, Enterprise: 0.07 }[$('bs-mtype').value];
      const states = $('bs-state').value.split(/[\s,]+/).filter(Boolean);
      const stShare = states.length ? Math.min(1, states.length * 0.07) : 1;
      mN = Math.round(base * st * bill * role * mtype * stShare);
    }
    if (who !== 'members') lN = stages.reduce((a, s) => a + (LEAD_N[s] || 0), 0);
    const tag = $('bs-tag').value ? 0.22 : 1;
    const total = Math.round((mN + lN) * tag);
    const out = chan === 'email' ? { 'unsubscribed': Math.round(total * 0.03) } : { 'no mobile number': Math.round(total * 0.09), 'replied STOP': Math.round(total * 0.02) };
    const left = Object.values(out).reduce((a, b) => a + b, 0);
    const parts = [who === 'both' ? 'Members + leads' : who === 'leads' ? 'Leads' : 'Members'];
    if (who !== 'leads') parts.push(tiers.length === 3 ? 'all tiers' : tiers.join(', ') || 'no tiers');
    if (who !== 'leads' && sts.length && sts.length < STATUSES.length) parts.push(sts.join(', '));
    if (who !== 'members' && stages.length < X.STAGES.length) parts.push(stages.join(', ') || 'no stages');
    ['bs-billing', 'bs-role', 'bs-mtype', 'bs-tag'].forEach((id) => { if ($(id).value) parts.push($(id).value); });
    if ($('bs-state').value.trim()) parts.push($('bs-state').value.trim().toUpperCase());
    return { send: Math.max(0, total - left), out, left, desc: parts.join(' · ') };
  }
  function renderSummary() {
    const a = audience();
    $('bs-summary').innerHTML = `<div class="bs-n"><span>${a.send.toLocaleString()}</span> will get this ${chan === 'sms' ? 'text' : 'email'}</div>
      <div class="t-sub">${esc(a.desc)}</div>
      ${a.left ? `<div class="bs-out">${Object.entries(a.out).filter(([, n]) => n).map(([why, n]) => `${n.toLocaleString()} left out — ${why}`).join('<br>')}</div>` : ''}
      <div class="bs-acts"><button class="btn btn-outline btn-sm" data-bs-test>Send test to me</button><button class="btn btn-outline btn-sm" data-bs-preview>Preview</button></div>
      <div class="bs-when"><label><input type="radio" name="bs-when" value="now" checked> Send now</label><label><input type="radio" name="bs-when" value="later"> Schedule</label>
        <input class="input" type="datetime-local" id="bs-at" value="2026-06-26T09:00" min="2026-06-25T10:00" hidden></div>
      <button class="btn btn-primary btn-block" data-bs-send ${a.send ? '' : 'disabled'}>${svg(ICO.send, 'width:15px;height:15px')} Review &amp; send</button>`;
  }
  function renderHist() {
    $('bs-hist').innerHTML = history.slice().sort((a, b) => b.at - a.at).map((h) => `<tr>
        <td class="t-nowrap">${X.fmtStamp(h.at)}${h.scheduled ? '<div class="t-sub">Scheduled</div>' : ''}</td>
        <td><span class="badge ${h.chan === 'sms' ? 'badge-cyan' : 'badge-navy'}">${h.chan === 'sms' ? 'Text' : 'Email'}</span></td>
        <td><div class="t-strong bs-title">${esc(h.title)}</div></td><td class="t-sub" style="display:table-cell">${esc(h.aud)}</td>
        <td class="t-right">${h.n.toLocaleString()}</td>
        <td>${h.scheduled ? '<button class="link-act" data-bs-cancel>Cancel</button>' : h.chan === 'sms' ? `${h.res.delivered.toLocaleString()} delivered · ${h.res.replies} replies` : `${h.res.open} opened · <a href="#" data-nav="email-reports" class="link-act">Email report</a>`}</td></tr>`).join('');
  }
  function setChan(c) {
    chan = c;
    document.querySelectorAll('[data-bs-chan]').forEach((b) => b.classList.toggle('on', b.dataset.bsChan === c));
    $('bs-email-fields').hidden = c === 'sms'; $('bs-sms-hint').hidden = c !== 'sms';
    $('bs-body-l').textContent = c === 'sms' ? 'Text message' : 'Message';
    $('bs-body').rows = c === 'sms' ? 4 : 9; $('bs-body').placeholder = c === 'sms' ? 'Write your text…' : 'Write your email…';
    $('bs-tpl').innerHTML = '<option value="">Blank</option>' + TEMPLATES[c].map((t, i) => `<option value="${i}">${t[0]}</option>`).join('');
    count(); renderSummary();
  }
  function count() { const n = $('bs-body').value.length; $('bs-count').textContent = chan === 'sms' ? `${n}/160 · ${Math.max(1, Math.ceil(n / 160))} text${n > 160 ? 's' : ''} each` : ''; }
  const sample = (t) => t.replace(/\{first\}/g, 'Maria').replace(/\{plan\}/g, 'VIP').replace(/\{renewal date\}/g, 'Jun 22, 2027');

  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay" id="modal-bsconfirm"><div class="modal" style="max-width:480px">
      <div class="modal-head"><div><h2 id="bsc-title">Send?</h2><p id="bsc-sub"></p></div><button class="modal-close" data-close aria-label="Close">${svg(ICO.close, 'width:18px;height:18px')}</button></div>
      <div class="modal-body" id="bsc-body"></div>
      <div class="modal-foot"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="bsc-go">Send</button></div></div></div>
    <div class="modal-overlay" id="modal-bssms"><div class="modal" style="max-width:380px">
      <div class="modal-head"><div><h2>Text preview</h2><p>How it looks on a phone (sample member: Maria).</p></div><button class="modal-close" data-close aria-label="Close">${svg(ICO.close, 'width:18px;height:18px')}</button></div>
      <div class="modal-body"><div class="bs-phone"><div class="bs-bubble" id="bss-body"></div></div></div>
      <div class="modal-foot"><button class="btn btn-primary" data-close>Close</button></div></div></div>`);

  const check = () => {
    const body = $('bs-body').value.trim();
    if (chan === 'email' && !$('bs-subj').value.trim()) return 'Add a subject.';
    if (!body) return 'Write the message first.';
    return '';
  };
  document.addEventListener('click', (e) => {
    let m;
    if ((m = e.target.closest('[data-bs-chan]'))) { setChan(m.dataset.bsChan); return; }
    if ((m = e.target.closest('[data-bs-who]'))) { who = m.dataset.bsWho; document.querySelectorAll('[data-bs-who]').forEach((b) => b.classList.toggle('on', b === m)); $('bs-member-f').hidden = who === 'leads'; $('bs-lead-f').hidden = who === 'members'; renderSummary(); return; }
    if ((m = e.target.closest('[data-bs-merge]'))) { const t = $('bs-body'), p = t.selectionStart || t.value.length; t.value = t.value.slice(0, p) + m.dataset.bsMerge + t.value.slice(p); t.focus(); count(); return; }
    if (e.target.closest('[data-bs-test]')) { const err = check(); if (err) { showToast(err); return; } showToast(chan === 'sms' ? 'Sent a test text to your phone.' : 'Sent a test email to admin@aimegroup.com.'); return; }
    if (e.target.closest('[data-bs-preview]')) {
      const err = check(); if (err) { showToast(err); return; }
      if (chan === 'sms') { $('bss-body').textContent = sample($('bs-body').value); openModal('bssms'); return; }
      const E = window.AmpEmailPreview;
      E.open({ title: sample($('bs-subj').value), sub: `Preview · sample member Maria Chen (VIP)`, meta: [['To', esc(audience().desc)], ['Preview text', esc($('bs-pre').value || '—')]],
        html: E.doc({ paragraphs: sample($('bs-body').value).split(/\n\n+/).map((p) => esc(p).replace(/\n/g, '<br>')), signoff: false, foot: 'You\'re getting this because you\'re an AIME member. Unsubscribe' }) });
      return;
    }
    if (e.target.closest('[data-bs-send]')) {
      const err = check(); if (err) { showToast(err); return; }
      const a = audience(), later = (document.querySelector('input[name="bs-when"]:checked') || {}).value === 'later';
      $('bsc-title').textContent = later ? `Schedule this ${chan === 'sms' ? 'text' : 'email'}?` : `Send this ${chan === 'sms' ? 'text' : 'email'} now?`;
      $('bsc-sub').textContent = `${a.send.toLocaleString()} people · ${a.desc}`;
      $('bsc-body').innerHTML = `<div class="mr-kv"><span>${chan === 'sms' ? 'Message' : 'Subject'}</span><span>${esc(chan === 'sms' ? $('bs-body').value.slice(0, 80) : $('bs-subj').value)}</span></div>
        <div class="mr-kv"><span>When</span><span>${later ? X.fmtStamp(new Date($('bs-at').value).getTime()) : 'Right away'}</span></div>
        ${a.left ? `<div class="mr-kv"><span>Left out</span><span>${a.left.toLocaleString()}</span></div>` : ''}
        <p class="t-sub" style="margin:12px 0 0">Sent through GHL. This can't be unsent once it goes out.</p>`;
      $('bsc-go').textContent = later ? 'Schedule' : `Send to ${a.send.toLocaleString()}`;
      openModal('bsconfirm'); return;
    }
    if (e.target.closest('#bsc-go')) {
      const a = audience(), later = (document.querySelector('input[name="bs-when"]:checked') || {}).value === 'later';
      const title = chan === 'sms' ? $('bs-body').value.trim() : $('bs-subj').value.trim();
      history.push({ at: later ? new Date($('bs-at').value).getTime() : X.NOW, chan, title, aud: a.desc, n: a.send, scheduled: later, res: chan === 'sms' ? { delivered: Math.round(a.send * 0.985), replies: 0 } : { open: '—', report: true } });
      closeModals(); renderHist();
      showToast(later ? `Scheduled the ${chan === 'sms' ? 'text' : 'email'} to ${a.send.toLocaleString()} people.` : `Sent the ${chan === 'sms' ? 'text' : 'email'} to ${a.send.toLocaleString()} people through GHL.`);
      ['bs-subj', 'bs-pre', 'bs-body', 'bs-tpl'].forEach((id) => { $(id).value = ''; }); count(); return;
    }
    if ((m = e.target.closest('[data-bs-cancel]'))) { const i = [...$('bs-hist').querySelectorAll('[data-bs-cancel]')].indexOf(m); const sch = history.filter((h) => h.scheduled).sort((a, b) => b.at - a.at)[i]; if (sch) { history.splice(history.indexOf(sch), 1); renderHist(); showToast('Canceled the scheduled send.'); } return; }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'bs-tpl' && e.target.value !== '') {
      const t = TEMPLATES[chan][+e.target.value];
      if (chan === 'email') { $('bs-subj').value = t[1]; $('bs-pre').value = t[2]; $('bs-body').value = t[3]; } else $('bs-body').value = t[1];
      count(); return;
    }
    if (e.target.name === 'bs-when') { $('bs-at').hidden = e.target.value !== 'later'; return; }
    if (e.target.id !== 'bs-at' && e.target.closest('#view-bulk-send .bs-side')) renderSummary();
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'bs-body') count(); if (e.target.id === 'bs-state') renderSummary(); });
  setChan('email'); renderHist();
})();
