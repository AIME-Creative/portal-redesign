/* ============================================================
   AMP Admin — Inbox (Communications → Inbox)
   ------------------------------------------------------------
   Every email and text conversation with members and leads, in one
   place, sent and received through GHL. Opens on "My Members" (contacts
   you own); "All" shows the whole team's — anyone can open and reply
   (e.g. covering for someone out of office). Replies go out as the
   person who wrote them; the owner only changes if someone changes it.
   Filters: My Members / All, Unread, Email, Text, Members, Leads, search.
   A conversation shows the thread, a reply box (Email / Text), and the person's details with Call / Log a call / Open
   record / Mark done. Done clears it; a new reply brings it back.
   Support tickets stay in Requests.
   Uses AmpCRM (admin-crm-store.js) and admin.js globals: navigate,
   showToast.
   ============================================================ */
(function () {
  const X = window.AmpCRM; if (!X) return;
  const $ = (id) => document.getElementById(id);
  const { esc, svg, ICO, fmtWhen } = X;
  const notifNav = document.querySelector('#sidebar .nav-item[data-nav="notifications"]');
  notifNav.insertAdjacentHTML('beforebegin', `<button class="nav-item" data-nav="inbox">${svg(ICO.sms)} Inbox <span class="nav-count" id="inbox-badge" hidden></span></button>`);
  $('view-notifications').insertAdjacentHTML('beforebegin', `
    <section class="view" id="view-inbox">
      <div class="adm-section-head"><div class="page-head" style="margin:0"><h1>Inbox</h1><p>Email and text conversations with members and leads — sent and received through GHL. Anyone on the team can reply.</p></div></div>
      <div class="ib-wrap" id="ib-wrap">
        <div class="ib-list-col">
          <div class="ib-scope"><button class="chip active" data-ib-scope="mine">My Members</button><button class="chip" data-ib-scope="all">All</button></div>
          <div class="search ib-search">${svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>')}<input type="text" id="ib-q" placeholder="Search name, email, or phone…"></div>
          <div class="ib-filters">${[['all', 'All'], ['unread', 'Unread'], ['email', 'Email'], ['sms', 'Text'], ['member', 'Members'], ['lead', 'Leads'], ['done', 'Done']].map(([k, l], i) => `<button class="ib-f ${i ? '' : 'on'}" data-ib-f="${k}">${l}</button>`).join('')}</div>
          <div class="ib-list" id="ib-list"></div>
        </div>
        <div class="ib-thread-col" id="ib-thread"></div>
      </div>
    </section>`);

  let scope = 'mine', f = 'all', sel = null;
  const people = () => X.contacts.filter((c) => c.messages.length);
  function list() {
    const q = $('ib-q').value.trim().toLowerCase();
    return people().filter((c) => (scope === 'all' || c.owner === X.me) && (f === 'done' ? c.done : !c.done)
      && (f === 'all' || f === 'done' || (f === 'unread' && X.unread(c)) || (f === 'email' && c.messages.some((m) => m.channel === 'email')) || (f === 'sms' && c.messages.some((m) => m.channel === 'sms')) || (f === 'member' && X.isMember(c)) || (f === 'lead' && !X.isMember(c)))
      && (!q || `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q)))
      .sort((a, b) => X.lastAt(b) - X.lastAt(a));
  }
  function badge() { const n = X.contacts.filter((c) => !c.done && X.unread(c) && c.owner === X.me).length; const b = $('inbox-badge'); b.hidden = !n; b.textContent = n; }
  function renderList() {
    const rows = list();
    $('ib-list').innerHTML = rows.map((c) => { const last = c.messages[c.messages.length - 1];
      return `<button type="button" class="ib-row${c === sel ? ' on' : ''}${X.unread(c) ? ' unread' : ''}" data-ib-open="${esc(c.key)}">
        <div class="t-avatar">${X.initials(c.name)}</div>
        <div class="ib-row-main"><div class="ib-row-top"><span class="ib-name">${esc(c.name)}</span><span class="ib-when">${fmtWhen(last.at)}</span></div>
          <div class="ib-row-sub">${svg(ICO[last.channel])}<span>${last.dir === 'out' ? 'You: ' : ''}${esc(last.subject && last.channel === 'email' ? last.subject : last.body)}</span></div>
          <div class="ib-row-tags">${X.isMember(c) ? `<span class="ib-tag">${esc(c.m.plan)}</span>` : '<span class="ib-tag lead">Lead</span>'}${scope === 'all' ? `<span class="ib-owner">${esc(c.owner)}</span>` : ''}</div></div>
      </button>`; }).join('') || `<div class="crm-empty">${f === 'done' ? 'Nothing marked done.' : scope === 'mine' ? 'No conversations for your contacts. Switch to All to see the team\'s.' : 'No conversations match.'}</div>`;
    badge();
  }
  function renderThread(channel) {
    const c = sel;
    if (!c) { $('ib-thread').innerHTML = `<div class="ib-none">${svg('<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>')}<p>Pick a conversation.</p></div>`; return; }
    const lastIn = c.messages.slice().sort((a, b) => a.at - b.at).slice(-1)[0];   // reply in the channel the conversation is in
    $('ib-thread').innerHTML = `
      <div class="ib-th-head">
        <button class="ib-back" data-ib-back aria-label="Back to conversations">${svg('<path d="M19 12H5M12 19l-7-7 7-7"/>')}</button>
        <div class="t-avatar">${X.initials(c.name)}</div>
        <div class="ib-th-id"><div class="t-strong">${esc(c.name)}</div><div class="t-sub">${X.isMember(c) ? `${esc(c.m.plan)} · ${esc(c.m.status)}` : `Lead · ${esc(c.stage)}`} · Owner: ${esc(c.owner)}${c.owner !== X.me ? ' (you can still reply)' : ''}</div></div>
        <div class="ib-th-acts">
          <button class="btn btn-outline btn-sm" data-ib-call title="Call ${esc(c.phone)}">${svg(ICO.call, 'width:15px;height:15px')} <span>Call</span></button>
          <button class="btn btn-outline btn-sm" data-ib-record>${svg(ICO.user, 'width:15px;height:15px')} <span>Open record</span></button>
          <button class="btn btn-outline btn-sm" data-ib-done>${svg(ICO.check, 'width:15px;height:15px')} <span>${c.done ? 'Move to inbox' : 'Mark done'}</span></button>
        </div></div>
      <div class="crm-thread">${X.threadHtml(c)}</div>
      ${X.composerHtml(c, channel || (lastIn ? lastIn.channel : 'email'))}`;
    const t = document.querySelector('#ib-thread .crm-thread'); if (t) t.scrollTop = t.scrollHeight;
  }
  function render(channel) { renderList(); renderThread(channel); $('ib-wrap').classList.toggle('has-sel', !!sel); }
  X.openInbox = (key) => { sel = X.get(key); if (sel) { X.markRead(sel); if (sel.owner !== X.me) scope = 'all'; document.querySelectorAll('[data-ib-scope]').forEach((b) => b.classList.toggle('active', b.dataset.ibScope === scope)); } navigate('inbox'); render(); };

  document.addEventListener('click', (e) => {
    let m;
    if ((m = e.target.closest('[data-ib-scope]'))) { scope = m.dataset.ibScope; document.querySelectorAll('[data-ib-scope]').forEach((b) => b.classList.toggle('active', b === m)); render(); return; }
    if ((m = e.target.closest('[data-ib-f]'))) { f = m.dataset.ibF; document.querySelectorAll('[data-ib-f]').forEach((b) => b.classList.toggle('on', b === m)); render(); return; }
    if ((m = e.target.closest('[data-ib-open]'))) { sel = X.get(m.dataset.ibOpen); X.markRead(sel); render(); return; }
    if (e.target.closest('[data-ib-back]')) { sel = null; render(); return; }
    if (!sel) return;
    if (e.target.closest('[data-ib-call]')) { X.openCall(sel, true); return; }
    if (e.target.closest('[data-ib-record]')) { X.openRecord(sel.key, { tab: 'messages', from: 'inbox' }); return; }
    if (e.target.closest('[data-ib-done]')) { const was = sel.done; X.setDone(sel, !was); showToast(was ? `Moved ${sel.name} back to the inbox.` : `Marked ${sel.name} done.`); if (!was) sel = null; render(); return; }
  });
  $('ib-q').addEventListener('input', renderList);
  X.onChange(() => setTimeout(() => { if ($('view-inbox').classList.contains('active') && !document.querySelector('#modal-crmcall.open')) render(); else badge(); }, 0));
  render();
})();
