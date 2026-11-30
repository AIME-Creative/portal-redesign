/* ============================================================
   AMP Admin — Email reports (Communications → Email reports)
   ------------------------------------------------------------
   Already in the live portal (Platform → Email Reports); same
   numbers, restyled. Engagement for one email campaign, broken out
   by membership tier: VIP, Elite, Premium, the three Processor
   plans, and Non-members, plus a Total row.
   Columns: Delivered, Opened, Open rate, Clicked, Click rate,
   Unique opens, Unique clicks. Rates use unique counts:
   open rate = unique opens ÷ delivered, click rate = unique clicks
   ÷ delivered (same as the live report).
   Data comes straight from GoHighLevel (GHL) email stats.
   Cleaner campaign picker than the live dropdown:
     • newest send first (same day: biggest send first), grouped by month, each with its send date
       and how many were sent
     • search by name
     • campaigns that were never sent (0 sent) are hidden unless
       "Show unsent" is on
   Export CSV exports the table for the chosen campaign.
   Prototype: made-up sample campaigns and numbers (the prototype
   is public), dated before TODAY (Jun 25, 2026).
   Uses admin.js globals: navigate, showToast.
   ============================================================ */
(function () {
  const emailsNav = document.querySelector('#sidebar .nav-item[data-nav="emails"]');
  if (!emailsNav) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => n.toLocaleString();
  const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '0.0%');

  /* ---------- sample campaigns (name, send date, audience) ---------- */
  // audience: all = members + non-member contacts, members = paying members, mm = Mortgage Mornings list, vip = VIP only
  const C = [
    ['Newsletter — Jun 24, 2026', '2026-06-24', 'all'], ['Mortgage Mornings — Jun 24', '2026-06-24', 'mm'],
    ['Lead Hackers — June #4', '2026-06-23', 'all'], ['Fuse 2026 — Early-bird ends Friday', '2026-06-22', 'members'],
    ['Accelerate — The Daily Six, Part 3', '2026-06-19', 'members'], ['Newsletter — Jun 17, 2026', '2026-06-17', 'all'],
    ['Mortgage Mornings — Jun 17', '2026-06-17', 'mm'], ['Rapidio — June', '2026-06-16', 'members'],
    ['Ascent 2027 — Announcement', '2026-06-15', 'vip'], ['Lead Hackers — June #2', '2026-06-12', 'all'],
    ['Newsletter — Jun 10, 2026', '2026-06-10', 'all'], ['Mortgage Mornings — Jun 10', '2026-06-10', 'mm'],
    ['Pre-Fi — June', '2026-06-09', 'members'], ['Aila — June', '2026-06-05', 'members'],
    ['Newsletter — Jun 3, 2026', '2026-06-03', 'all'], ['Mortgage Mornings — Jun 3', '2026-06-03', 'mm'],
    ['Fuse 2026 — Tickets on sale', '2026-06-01', 'all'], ['Newsletter — May 27, 2026', '2026-05-27', 'all'],
    ['Stikkum — May', '2026-05-21', 'members'], ['Newsletter — May 20, 2026', '2026-05-20', 'all'],
    ['Accelerate — Identity Reset', '2026-05-18', 'members'], ['Lead Hackers — May #3', '2026-05-14', 'all'],
    ['Newsletter — May 13, 2026', '2026-05-13', 'all'], ['New course — Referral Partners 101', '2026-05-11', 'members'],
    ['Newsletter — May 6, 2026', '2026-05-06', 'all'], ['Climb to Ascent — Monday kickoff', '2026-05-04', 'vip'],
    ['Newsletter — Apr 29, 2026', '2026-04-29', 'all'], ['Board of Directors nominations', '2026-04-22', 'members'],
    ['Newsletter — Apr 22, 2026', '2026-04-22', 'all'], ['Lead Hackers — April #4', '2026-04-20', 'all'],
    // Drafted in GHL but never sent — hidden unless "Show unsent" is on.
    ['Special Mortgage Mornings — Summer fundraiser', '2026-06-26', 'none'], ['Broker Brief #9', '2026-06-20', 'none'],
    ['Newsletter — Jul 1, 2026 (draft)', '2026-06-25', 'none'], ['Fuse ticket launch (copy)', '2026-05-29', 'none'],
  ];
  const TIERS = ['VIP', 'Elite', 'Premium', 'Elite Processor', 'Premium Processor', 'VIP Processor', 'Non-member'];
  // Sample list sizes by audience (made-up, shaped like a real send).
  const SIZE = {
    all: [118, 112, 4280, 2, 36, 3, 13850], members: [118, 112, 4280, 2, 36, 3, 0],
    mm: [24, 30, 860, 0, 6, 0, 0], vip: [118, 0, 0, 0, 0, 3, 0], none: [0, 0, 0, 0, 0, 0, 0],
  };
  // Sample engagement by tier: [unique open rate, unique click rate].
  const RATE = { VIP: [0.48, 0.05], Elite: [0.36, 0.03], Premium: [0.31, 0.012], 'Elite Processor': [0.5, 0], 'Premium Processor': [0.34, 0.01], 'VIP Processor': [0.3, 0], 'Non-member': [0.21, 0.015] };
  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
  const campaigns = C.map(([name, date, aud], i) => {
    const h = hash(name), wobble = (k) => 0.85 + ((h * (k + 3)) % 31) / 100;
    const rows = TIERS.map((t, k) => {
      const delivered = Math.round(SIZE[aud][k] * (0.97 + (h % 4) / 100));
      const uo = Math.round(delivered * RATE[t][0] * wobble(k)), uc = Math.min(uo, Math.round(delivered * RATE[t][1] * wobble(k + 1)));
      return { tier: t, delivered, uniqueOpens: uo, uniqueClicks: uc, opened: Math.round(uo * (1.15 + (h % 9) / 20)), clicked: Math.round(uc * (1.3 + (h % 7) / 10)) };
    });
    return { id: `c${i}`, name, date, sent: rows.reduce((a, r) => a + r.delivered, 0), rows };
  }).sort((a, b) => b.date.localeCompare(a.date) || b.sent - a.sent || a.name.localeCompare(b.name));   // newest first; same day: biggest send first
  const fmtDay = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const fmtMonth = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  /* ---------- sidebar + page ---------- */
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${d}</svg>`;
  emailsNav.insertAdjacentHTML('afterend', `<button class="nav-item" data-nav="email-reports">${svg('<path d="M12 20V10M18 20V4M6 20v-4"/>')} Email reports</button>`);
  $('view-emails').insertAdjacentHTML('afterend', `
    <section class="view" id="view-email-reports">
      <div class="adm-section-head"><div class="page-head" style="margin:0"><h1>Email reports</h1><p>Opens and clicks for each email, by membership tier, plus the totals. From GoHighLevel.</p></div>
        <button class="btn btn-primary" id="er-export">${svg('<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>').replace('<svg', '<svg style="width:16px;height:16px"')} Export CSV</button></div>
      <div class="er-pick-row"><span class="er-label">Campaign</span>
        <div class="er-pick" id="er-pick">
          <button type="button" class="er-pick-btn" id="er-pick-btn" aria-haspopup="listbox" aria-expanded="false"><span id="er-pick-cur"></span>${svg('<path d="M6 9l6 6 6-6"/>')}</button>
          <div class="er-pop" id="er-pop" hidden>
            <div class="search er-search">${svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>')}<input type="text" id="er-q" placeholder="Search campaigns…" autocomplete="off"></div>
            <div class="er-list" id="er-list" role="listbox"></div>
            <label class="er-unsent"><input type="checkbox" id="er-unsent"> Show campaigns that weren't sent <span id="er-unsent-n"></span></label>
          </div>
        </div>
      </div>
      <div class="pr-tiles" id="er-tiles"></div>
      <div class="table-wrap"><div class="table-scroll"><table class="adm er-table"><thead><tr><th>Tier</th><th class="t-right">Delivered</th><th class="t-right">Opened</th><th class="t-right">Open rate</th><th class="t-right">Clicked</th><th class="t-right">Click rate</th><th class="t-right">Unique opens</th><th class="t-right">Unique clicks</th></tr></thead>
        <tbody id="er-tbody"></tbody><tfoot id="er-tfoot"></tfoot></table></div></div>
      <p class="flow-caption"><strong>Opened</strong> / <strong>Clicked</strong> count every open and click · <strong>Unique opens</strong> / <strong>Unique clicks</strong> count each person once · <strong>Open rate</strong> = unique opens ÷ delivered · <strong>Click rate</strong> = unique clicks ÷ delivered.</p>
    </section>`);

  let cur = campaigns.find((c) => c.sent > 0);
  const label = (c) => `${esc(c.name)} <span class="er-pick-meta">${fmtDay(c.date)} · ${num(c.sent)} sent</span>`;
  function renderList() {
    const q = $('er-q').value.trim().toLowerCase(), unsent = $('er-unsent').checked;
    const list = campaigns.filter((c) => (unsent || c.sent > 0) && (!q || c.name.toLowerCase().includes(q)));
    let month = '';
    $('er-list').innerHTML = list.map((c) => {
      const m = fmtMonth(c.date), head = m !== month ? `<div class="er-month">${m}</div>` : '';
      month = m;
      return `${head}<button type="button" class="er-opt${c === cur ? ' on' : ''}${c.sent ? '' : ' unsent'}" role="option" aria-selected="${c === cur}" data-er="${c.id}">
        <span class="er-opt-name">${esc(c.name)}</span><span class="er-opt-meta">${fmtDay(c.date)} · ${c.sent ? `${num(c.sent)} sent` : 'Not sent'}</span></button>`;
    }).join('') || '<div class="er-empty">No campaigns match.</div>';
    const n = campaigns.filter((c) => !c.sent).length;
    $('er-unsent-n').textContent = n ? `(${n})` : '';
  }
  function render() {
    $('er-pick-cur').innerHTML = label(cur);
    const rows = cur.rows, sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    const T = { delivered: sum('delivered'), opened: sum('opened'), clicked: sum('clicked'), uniqueOpens: sum('uniqueOpens'), uniqueClicks: sum('uniqueClicks') };
    const tile = (ico, cls, val, lbl) => `<div class="pr-tile" style="cursor:default"><span class="pr-tile-ico ${cls}">${svg(ico)}</span><span><span class="pr-tile-val">${val}</span><span class="pr-tile-lbl">${lbl}</span></span></div>`;
    $('er-tiles').innerHTML = tile('<path d="M4 4h16v16H4z"/><path d="M22 6l-10 7L2 6"/>', 'i-navy', num(T.delivered), `Delivered · sent ${fmtDay(cur.date)}`)
      + tile('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>', 'i-cyan', pct(T.uniqueOpens, T.delivered), `Open rate · ${num(T.uniqueOpens)} unique opens`)
      + tile('<path d="M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1"/>', 'i-pink', pct(T.uniqueClicks, T.delivered), `Click rate · ${num(T.uniqueClicks)} unique clicks`);
    const cells = (r) => `<td class="t-right">${num(r.delivered)}</td><td class="t-right">${num(r.opened)}</td><td class="t-right">${pct(r.uniqueOpens, r.delivered)}</td>
      <td class="t-right">${num(r.clicked)}</td><td class="t-right">${pct(r.uniqueClicks, r.delivered)}</td><td class="t-right">${num(r.uniqueOpens)}</td><td class="t-right">${num(r.uniqueClicks)}</td>`;
    $('er-tbody').innerHTML = rows.map((r) => `<tr${r.delivered ? '' : ' class="er-zero"'}><td class="t-strong t-nowrap">${r.tier}</td>${cells(r)}</tr>`).join('');
    $('er-tfoot').innerHTML = `<tr class="pr-total"><td>Total</td>${cells(T)}</tr>`;
  }
  const open = (on) => { $('er-pop').hidden = !on; $('er-pick-btn').setAttribute('aria-expanded', on); if (on) { $('er-q').value = ''; renderList(); setTimeout(() => $('er-q').focus(), 0); } };
  $('er-pick-btn').addEventListener('click', (e) => { e.stopPropagation(); open($('er-pop').hidden); });
  $('er-q').addEventListener('input', renderList);
  $('er-unsent').addEventListener('change', renderList);
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-er]');
    if (o) { cur = campaigns.find((c) => c.id === o.dataset.er); open(false); render(); return; }
    if (!e.target.closest('#er-pick')) open(false);
    if (e.target.closest('#er-export')) { e.preventDefault(); showToast(`Exported the email report for ${cur.name} to CSV.`); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('er-pop').hidden) open(false); });
  render();
})();
