/* ============================================================
   AMP Admin — CRM data (shared by the member record, Inbox, Leads,
   Bulk send, and dashboard tiles)
   ------------------------------------------------------------
   The membership team works members and leads here instead of in
   GHL / Stripe. Plan: "AMP Redesign — Membership CRM Plan.md".
   • Every person (member or lead) is a contact, matched by email.
     Each has an owner (synced with the GHL contact owner); the whole
     team can see and reply to every conversation.
   • Messages (email + SMS) go through GHL — the portal is the screen.
   • Calls: click to call on the device, then log the outcome.
   • Leads: GHL membership pipeline stages, two-way sync. Abandoned
     sign-ups land in the Abandoned Cart stage. Automatic moves (RULES):
     7 days in New → Hot, 14 days in Hot → Cold, 3 months in Cold →
     Lost. "Contacted" (someone called or followed up) moves a lead to
     Contacted, which has no timer. Lost leads are marked Lost in GHL
     and sit in the Lost tab; paying moves a lead to members (members
     who came from the pipeline keep fromLead for the report).
   • Billing: live from Stripe (plan, card brand + last 4 only,
     invoices); actions go through Stripe. Every admin can refund /
     cancel; every action asks first and is logged.
   Prototype: made-up sample people, messages, and payments (the
   prototype is public); in memory, resets on reload.
   "Now" = admin.js TODAY (Jun 25, 2026).
   Uses admin.js globals: members, admins, currentAdmin, abandonedCarts,
   TODAY, initials, openModal, closeModals, showToast.
   ============================================================ */
(function () {
  if (typeof members === 'undefined') return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = 36e5, D = 864e5, NOW = TODAY.getTime() + 10 * H;   // 10:00 AM on the prototype's "today"
  const ago = (h) => NOW - h * H;
  const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 99991, 7);

  /* ---------- the team ---------- */
  const team = admins.filter((a) => a.status === 'Active').map((a) => a.name);
  const me = currentAdmin.name;

  /* ---------- prices (Stripe) ---------- */
  const PRICE = { Premium: { Monthly: 19.99, Annual: 199 }, Elite: { Monthly: 69.99, Annual: 699 }, VIP: { Monthly: 199.99, Annual: 1699 } };
  const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  const fmtDay = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const fmtWhen = (t) => {
    const h = (NOW - t) / H;
    if (h < 1) return `${Math.max(1, Math.round(h * 60))}m ago`;
    if (h < 24) return `${Math.round(h)}h ago`;
    if (h < 48) return 'Yesterday';
    return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  const fmtStamp = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  /* ---------- contacts ---------- */
  const contacts = [];
  const byKey = {};
  const phoneFor = (s) => { const h = hash(s); return `(${200 + (h % 700)}) 555-${String(1000 + (h % 9000)).slice(0, 4)}`; };
  function add(c) { c.key = c.email.toLowerCase(); if (byKey[c.key]) return byKey[c.key]; contacts.push(c); byKey[c.key] = c; return c; }

  members.forEach((m, i) => {
    if (m.membership === 'Group' && m.synced) return;   // generated roster rows
    const c = add({ kind: 'member', name: m.name, email: m.email, phone: phoneFor(m.email), owner: team[i % team.length], m,
      notes: [], calls: [], messages: [], done: false, stageLog: [], billingLog: [] });
    // Stripe sample: card + invoices
    const h = hash(m.email), price = (PRICE[m.plan] || PRICE.Premium)[m.billing === 'Annual' ? 'Annual' : 'Monthly'];
    c.card = { brand: ['Visa', 'Mastercard', 'Amex', 'Visa'][h % 4], last4: String(1000 + (h % 9000)), exp: `${String(1 + (h % 12)).padStart(2, '0')}/${27 + (h % 3)}` };
    c.price = price;
    c.invoices = [];
    // Invoices line up with the billing date on the Members list ("next" = next charge, or the one that failed).
    const n = m.billing === 'Annual' ? 2 : 5, period = (m.billing === 'Annual' ? 365 : 30) * D;
    const nextAt = Date.parse(m.next || '') || NOW + (h % 25) * D, pastDue = m.status === 'Past due';
    for (let k = 0; k < n; k++) {
      const t = pastDue ? nextAt - k * period : nextAt - (k + 1) * period;
      if (t > NOW) continue;
      c.invoices.push({ id: `in_${(h * (k + 3)).toString(36).toUpperCase()}`, at: t, amount: price, status: pastDue && k === 0 ? 'Failed' : 'Paid', refunded: 0 });
    }
    c.failedAt = pastDue ? nextAt : null;
    c.extraEsc = (h % 5 === 0) ? 1 : 0;
  });

  /* ---------- leads (GHL membership pipeline) ---------- */
  const STAGES = ['New', 'Hot', 'Warm', 'Cold', 'Contacted', 'Abandoned Cart'];
  const SOURCES = ['Fuse 2026 interest form', 'Webinar sign-up', 'Mortgage Mornings attendee', 'Referral form', 'Website chat', 'Sign-up started'];
  // Automatic stage moves (run by GHL workflows; the portal shows the timer).
  const RULES = { New: { days: 7, to: 'Hot' }, Hot: { days: 14, to: 'Cold' }, Cold: { days: 90, to: 'Lost' } };
  function moveTo(c, stage, at, by, why) {
    if (stage === 'Lost') { c.lost = true; c.lostAt = at; c.lostBy = by; c.lostReason = why; c.stageLog.push({ at, text: `Marked lost — ${why}`, by }); return; }
    c.stageLog.push({ at, text: `Stage: ${c.stage} → ${stage}${by === 'Automation' ? ` (${why})` : ''}`, by }); c.stage = stage; c.stageAt = at;
  }
  // Run the timers up to a moment in time (sample history is built this way, and again on load).
  function runRules(c, until) {
    let r;
    while (!c.lost && c.kind === 'lead' && (r = RULES[c.stage]) && c.stageAt + r.days * D <= until)
      moveTo(c, r.to, c.stageAt + r.days * D, 'Automation', r.to === 'Lost' ? 'no contact after 3 months in Cold' : `${r.days} days in ${c.stage}`);
  }
  const nextAuto = (c) => { const r = !c.lost && c.kind === 'lead' && RULES[c.stage]; return r ? { to: r.to, at: c.stageAt + r.days * D } : null; };
  // name, email, starting stage, source, interest, created (days ago), last activity (hrs ago), follow-up (days from now), contacted (days ago), lost by hand [days ago, reason]
  const leadSeed = [
    ['Jasmine Ortiz', 'jasmine@ortizhomeloans.com', 'New', 'Webinar sign-up', 'Elite', 0.2, 3, null],
    ['Kevin Brooks', 'kevin@brookslending.com', 'New', 'Fuse 2026 interest form', 'VIP', 0.3, 6, 1],
    ['Rita Moreno', 'rita@morenomortgage.com', 'New', 'Website chat', 'Premium', 5, 20, null],
    ['Owen Price', 'owen@pricecapital.com', 'New', 'Referral form', 'VIP', 9, 26, 0],
    ['Hannah Cole', 'hannah@colefunding.com', 'New', 'Mortgage Mornings attendee', 'Elite', 12, 30, 0],
    ['Victor Hale', 'victor@halehomeloans.com', 'Warm', 'Webinar sign-up', 'Elite', 20, 52, 2],
    ['Grace Lin', 'grace@linmortgage.com', 'Warm', 'Fuse 2026 interest form', 'Premium', 40, 75, 5],
    ['Mason Reid', 'mason@reidlending.com', 'New', 'Referral form', 'Elite', 18, 96, -1],
    ['Paula Chen', 'paula@chenfinancial.com', 'New', 'Website chat', 'Premium', 30, 220, 14],
    ['Andre Wallace', 'andre@wallaceloans.com', 'New', 'Mortgage Mornings attendee', 'Elite', 95, 310, null],
    ['Leah Russo', 'leah@russohomeloans.com', 'New', 'Webinar sign-up', 'VIP', 6, 28, 3, 2],
    ['Omar Haddad', 'omar@haddadmortgage.com', 'New', 'Fuse 2026 interest form', 'Elite', 10, 44, 0, 1],
    ['Tara Jennings', 'tara@jenningshomeloans.com', 'New', 'Webinar sign-up', 'Premium', 130, 2900, null],
    ['Ben Fowler', 'ben@fowlerfunding.com', 'New', 'Website chat', 'Elite', 160, 3700, null],
    ['Carla Mendes', 'carla@mendesmortgage.com', 'New', 'Fuse 2026 interest form', 'VIP', 60, 720, null, 50, [30, 'Went with another option']],
    ['Luis Ortega', 'luis@ortegalending.com', 'New', 'Referral form', 'Elite', 45, 480, null, 40, [20, 'Too expensive']],
    ['Dana Whitfield', 'dana@whitfieldloans.com', 'New', 'Mortgage Mornings attendee', 'Premium', 25, 240, null, null, [10, 'Bad contact info']],
  ];
  leadSeed.forEach(([name, email, stage, source, interest, days, hrs, fu, contacted, lost], i) => {
    const created = NOW - days * D;
    const c = add({ kind: 'lead', name, email, phone: phoneFor(email), owner: team[(i + 1) % team.length],
      stage, stageAt: created, source, interest, created, last: ago(hrs), followUp: fu == null ? null : NOW + fu * D, notes: [], calls: [], messages: [], done: false,
      stageLog: [{ at: created, text: `Created from GHL: ${source}`, by: 'GHL' }], billingLog: [] });
    if (contacted != null) { runRules(c, NOW - contacted * D); if (!c.lost) { c.contactedAt = NOW - contacted * D; c.contactedBy = c.owner; moveTo(c, 'Contacted', c.contactedAt, c.owner); } }
    if (lost) { runRules(c, NOW - lost[0] * D); if (!c.lost) moveTo(c, 'Lost', NOW - lost[0] * D, c.owner, lost[1]); }
  });
  // Abandoned sign-ups → Abandoned Cart stage (replaces the Abandoned carts page)
  const capHrs = (s) => (/h ago/.test(s) ? parseInt(s, 10) : s === 'Yesterday' ? 26 : /d ago/.test(s) ? parseInt(s, 10) * 24 : 48);
  abandonedCarts.forEach((a, i) => add({ kind: 'lead', name: a.name, email: a.email, phone: phoneFor(a.email), owner: team[(i + 2) % team.length],
    stage: 'Abandoned Cart', stageAt: ago(capHrs(a.captured)), step: a.step, cart: { plan: a.plan, billing: a.billing, amount: a.amount }, source: 'Sign-up started', interest: a.plan,
    created: ago(capHrs(a.captured)), last: ago(capHrs(a.captured)), followUp: null, notes: [], calls: [], messages: [], done: false,
    stageLog: [{ at: ago(capHrs(a.captured)), text: `Started sign-up (${a.plan}, ${a.billing}) — ${a.step}`, by: 'Portal' }], billingLog: [] }));

  // Timers catch up to today (GHL would already have moved them).
  contacts.forEach((c) => runRules(c, NOW));

  // Members who joined in the last ~5 months came through the pipeline (for the Lead report).
  contacts.filter((c) => c.kind === 'member' && c.m.joined && Date.parse(c.m.joined) > NOW - 150 * D && Date.parse(c.m.joined) <= NOW).forEach((c, i) => {
    const paid = Date.parse(c.m.joined) + 14 * H, days = [3, 12, 6, 21, 9, 30, 4, 16][i % 8], created = paid - days * D;
    const contactedAt = i % 3 === 2 ? null : created + Math.min(days - 1, 2 + (i % 4)) * D;
    c.fromLead = { source: SOURCES[i % (SOURCES.length - 1)], created, convertedAt: paid, contactedAt };
    c.stageLog.push({ at: created, text: `Lead created from GHL: ${c.fromLead.source}`, by: 'GHL' });
    if (contactedAt) c.stageLog.push({ at: contactedAt, text: 'Marked contacted (moved to Contacted)', by: c.owner });
    c.stageLog.push({ at: paid, text: `Paid in Stripe — became a ${c.m.plan} member (left the pipeline)`, by: 'Stripe' });
  });

  /* ---------- sample conversations (GHL email + SMS) ---------- */
  const msg = (key, dir, channel, hrs, body, extra) => { const c = byKey[key]; if (!c) return; c.messages.push(Object.assign({ dir, channel, at: ago(hrs), body, by: dir === 'out' ? c.owner : c.name, status: 'Delivered' }, extra || {})); };
  msg('maria.chen@brightpathmtg.com', 'out', 'email', 50, 'Hi Maria — welcome to VIP! Your Ascent onboarding call is booked for Thursday at 2 PM ET. Anything you want us to cover?', { subject: 'Welcome to AIME VIP' });
  msg('maria.chen@brightpathmtg.com', 'in', 'email', 30, 'Thanks! Could we cover how to add my two LOs to our group membership?', { subject: 'Re: Welcome to AIME VIP' });
  msg('maria.chen@brightpathmtg.com', 'out', 'sms', 26, 'Hi Maria, yes — we\'ll walk through adding your LOs on Thursday\'s call. See you then!');
  msg('maria.chen@brightpathmtg.com', 'in', 'sms', 25, 'Perfect, thank you!');
  msg('maria.chen@brightpathmtg.com', 'in', 'email', 12, 'Separate question — are VIP hotel rooms at Fuse 2026 booked through AIME, or do I book my own?', { subject: 'Fuse 2026 hotel' });
  msg('priya@nairhomeloans.com', 'out', 'sms', 20, 'Hi Priya, this is the AIME membership team. Your June payment didn\'t go through — I just emailed you a secure link to update your card.');
  msg('priya@nairhomeloans.com', 'in', 'sms', 3, 'Got it, updating it now. Thanks for the heads up!', { unread: true });
  msg('tom@beckerfinancial.com', 'out', 'email', 72, 'Hi Tom — just checking in since your membership is paused. Want me to turn it back on before Fuse?', { subject: 'Your AIME membership' });
  msg('tom@beckerfinancial.com', 'in', 'email', 5, 'Yes please — can we restart it at the start of next month instead of today?', { subject: 'Re: Your AIME membership', unread: true });
  msg('owen@pricecapital.com', 'in', 'sms', 2, 'Hey, a friend referred me. What\'s the difference between Elite and VIP?', { unread: true });
  msg('hannah@colefunding.com', 'out', 'email', 28, 'Great meeting you at Mortgage Mornings! Here\'s the Elite overview we talked about.', { subject: 'Elite membership overview' });
  msg('hannah@colefunding.com', 'in', 'email', 7, 'This looks great. Is the early-bird Fuse ticket included with Elite?', { subject: 'Re: Elite membership overview', unread: true });
  msg('kevin@brookslending.com', 'in', 'email', 6, 'I filled out the Fuse form — do you have group pricing for 4 LOs?', { subject: 'Fuse 2026 group pricing', unread: true });
  msg('dross@summitlending.com', 'out', 'email', 40, 'Hi Darnell — your first escalation is ready to use whenever you need it. Reply here with any questions.', { subject: 'Getting started with AMP' });
  msg('dross@summitlending.com', 'in', 'email', 36, 'Thanks — I just sent one for a loan stuck in underwriting.', { subject: 'Re: Getting started with AMP' });
  msg('carlos@diazcapital.com', 'out', 'email', 100, 'Hi Carlos — your renewal is coming up. Want to switch to annual and save?', { subject: 'Save with annual billing' });
  msg('brandon@millsmortgage.com', 'out', 'sms', 1, 'Hi Brandon, this is the AIME membership team — saw you were signing up for Elite. Any questions we can answer?');
  msg('leah@russohomeloans.com', 'out', 'email', 28, 'Hi Leah — following up on the VIP webinar. Here\'s a link to book a quick call.', { subject: 'Following up' });
  msg('leah@russohomeloans.com', 'in', 'email', 24, 'Booked for Friday. Talk then!', { subject: 'Re: Following up' });
  // calls + notes
  const call = (key, hrs, outcome, notes, fu) => { const c = byKey[key]; if (c) c.calls.push({ at: ago(hrs), outcome, notes, by: c.owner, followUp: fu == null ? null : NOW + fu * D }); };
  call('priya@nairhomeloans.com', 22, 'Left voicemail', 'Called about the failed June payment. Will text.', null);
  call('owen@pricecapital.com', 27, 'Connected', 'Referred by Alicia Gomez. Wants VIP for his team of 5 — send group pricing.', 0);
  call('hannah@colefunding.com', 30, 'Connected', 'Interested in Elite + Fuse. Sent overview.', 0);
  call('victor@halehomeloans.com', 50, 'No answer', '', 2);
  call('carlos@diazcapital.com', 98, 'Connected', 'Happy on monthly for now; revisit annual at renewal.', 0);
  const note = (key, hrs, text, pinned) => { const c = byKey[key]; if (c) c.notes.push({ at: ago(hrs), text, by: c.owner, pinned: !!pinned }); };
  note('maria.chen@brightpathmtg.com', 48, 'Owns Brightpath Mortgage — group buyer for 3 Elite seats. Prefers email.', true);
  note('tom@beckerfinancial.com', 70, 'Paused for parental leave — check back in July.');
  note('owen@pricecapital.com', 26, 'Team of 5 LOs. Decision by end of month.', true);
  contacts.forEach((c) => { if (c.kind === 'member' && c.failedAt) c.billingLog.push({ at: c.failedAt + 60e3, text: `Card ending ${c.card.last4} declined — Stripe will retry in 3 days`, by: 'Stripe' }); });

  /* ---------- helpers ---------- */
  const lastAt = (c) => Math.max(c.messages.length ? c.messages[c.messages.length - 1].at : 0, c.last || 0);
  const unread = (c) => c.messages.some((x) => x.unread);
  const followUps = (c) => [c.followUp, ...c.calls.map((x) => x.followUp)].filter(Boolean);
  const dueToday = (c) => followUps(c).some((t) => t <= TODAY.getTime() + D - 1);
  const isMember = (c) => c.kind === 'member';
  const tierOf = (c) => (isMember(c) ? c.m.plan : null);
  const statusOf = (c) => (isMember(c) ? c.m.status : c.lost ? 'Lost' : 'Lead');
  const requestsOf = (c) => (window.AmpRequests ? AmpRequests.all().filter((r) => r.member === c.name || (r.email || '').toLowerCase() === c.key) : []);

  // One timeline: messages, calls, notes, requests, billing, lead stages.
  function activity(c) {
    const ev = [];
    c.messages.forEach((m) => ev.push({ at: m.at, type: 'message', icon: m.channel, title: `${m.dir === 'in' ? 'Received' : 'Sent'} ${m.channel === 'sms' ? 'text' : 'email'}${m.subject ? ` — ${m.subject}` : ''}`, body: m.body, by: m.by }));
    c.calls.forEach((x) => ev.push({ at: x.at, type: 'call', icon: 'call', title: `Call — ${x.outcome}`, body: x.notes, by: x.by }));
    c.notes.forEach((n) => ev.push({ at: n.at, type: 'note', icon: 'note', title: n.pinned ? 'Note (pinned)' : 'Note', body: n.text, by: n.by }));
    // Requests run on the real clock; place them on the prototype's clock by how long ago they happened.
    requestsOf(c).forEach((r) => ev.push({ at: NOW - Math.max(0, Date.now() - (Date.parse(r.createdAt || '') || Date.now() - 120 * H)), type: 'request', icon: 'request', title: `${r.id} — ${r.title || r.type}`, body: '', by: c.name, open: r.id }));
    (c.billingLog || []).forEach((b) => ev.push({ at: b.at, type: 'billing', icon: 'billing', title: b.text, body: b.detail || '', by: b.by }));
    if (isMember(c)) c.invoices.forEach((i) => ev.push({ at: i.at, type: 'billing', icon: 'billing', title: `${i.status === 'Failed' ? 'Payment failed' : 'Payment'} — ${money(i.amount)}`, body: '', by: 'Stripe' }));
    (c.stageLog || []).forEach((s) => ev.push({ at: s.at, type: 'lead', icon: 'lead', title: s.text, body: '', by: s.by }));
    return ev.sort((a, b) => b.at - a.at);
  }

  /* ---------- actions (each would go through GHL / Stripe) ---------- */
  const listeners = [];
  const changed = () => listeners.forEach((f) => { try { f(); } catch (e) { /* keep going */ } });
  const api = {
    contacts, byKey, team, me, STAGES, SOURCES, RULES, PRICE, NOW, D, H, nextAuto,
    money, fmtDay, fmtWhen, fmtStamp, esc, initials,
    get: (key) => byKey[String(key).toLowerCase()],
    memberKey: (i) => (members[i] ? members[i].email.toLowerCase() : null),
    lastAt, unread, dueToday, followUps, isMember, tierOf, statusOf, requestsOf, activity,
    onChange: (f) => listeners.push(f),
    changed,
    send(c, channel, subject, body, extra) {
      c.messages.push(Object.assign({ dir: 'out', channel, subject: channel === 'email' ? subject : '', body, at: Date.now() > NOW ? NOW + (Date.now() % H) : NOW, by: me, status: 'Delivered' }, extra || {}));
      c.messages.forEach((m) => { m.unread = false; });
      c.done = false; c.last = NOW; changed();
    },
    markRead(c) { c.messages.forEach((m) => { m.unread = false; }); changed(); },
    setDone(c, done) { c.done = done; if (done) c.messages.forEach((m) => { m.unread = false; }); changed(); },
    setOwner(c, owner) { const was = c.owner; c.owner = owner; c.stageLog.push({ at: NOW, text: `Owner changed: ${was} → ${owner}`, by: me }); changed(); },
    logCall(c, outcome, notes, followUp) { c.calls.push({ at: NOW, outcome, notes, by: me, followUp }); c.last = NOW; changed(); },
    addNote(c, text, pinned) { c.notes.push({ at: NOW, text, by: me, pinned: !!pinned }); changed(); },
    setStage(c, stage) { if (c.stage === stage) return; moveTo(c, stage, NOW, me); c.last = NOW; changed(); },
    // Someone called or followed up → Contacted (no timer there).
    markContacted(c) { c.contactedAt = NOW; c.contactedBy = me; c.stageLog.push({ at: NOW, text: `Marked contacted${c.stage !== 'Contacted' ? ` (${c.stage} → Contacted)` : ''}`, by: me }); c.stage = 'Contacted'; c.stageAt = NOW; c.last = NOW; changed(); },
    markLost(c, reason) { c.lost = true; c.lostAt = NOW; c.lostBy = me; c.lostReason = reason || ''; c.stageLog.push({ at: NOW, text: `Marked lost${reason ? ` — ${reason}` : ''}`, by: me }); changed(); },
    reopen(c) { c.lost = false; c.lostAt = null; c.stage = 'New'; c.stageAt = NOW; c.stageLog.push({ at: NOW, text: 'Reopened (back to New — timers start again)', by: me }); changed(); },
    addLead(d) {
      const c = add({ kind: 'lead', name: d.name, email: d.email, phone: d.phone || phoneFor(d.email), owner: d.owner || me, stage: d.stage || 'New', stageAt: NOW, source: d.source || 'Added by hand',
        interest: d.interest || 'Premium', created: NOW, last: NOW, followUp: null, notes: [], calls: [], messages: [], done: false,
        stageLog: [{ at: NOW, text: `Added by hand (${d.stage || 'New'})`, by: me }], billingLog: [] });
      changed(); return c;
    },
    billing(c, text, detail) { c.billingLog.push({ at: NOW, text, detail, by: me }); changed(); },
  };
  window.AmpCRM = api;

  /* ---------- shared UI: icons, thread, composer, call log ---------- */
  const svg = (d, s) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"${s ? ` style="${s}"` : ''}>${d}</svg>`;
  const ICO = {
    email: '<path d="M4 4h16v16H4z"/><path d="M22 6l-10 7L2 6"/>',
    sms: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>',
    call: '<path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/>',
    note: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
    request: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.5-6.9A2 2 0 0016.8 4H7.2a2 2 0 00-1.7 1.1z"/>',
    billing: '<rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/>',
    lead: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    user: '<path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    pin: '<path d="M12 17v5M9 10.76a2 2 0 01-1.11 1.79l-1.78.9A2 2 0 005 15.24V16a1 1 0 001 1h12a1 1 0 001-1v-.76a2 2 0 00-1.11-1.79l-1.78-.9A2 2 0 0115 10.76V7a1 1 0 011-1 2 2 0 000-4H8a2 2 0 000 4 1 1 0 011 1z"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    reply: '<path d="M9 17l-5-5 5-5"/><path d="M20 18v-2a4 4 0 00-4-4H4"/>',
  };
  api.svg = svg; api.ICO = ICO;

  /* Email threads work like GHL: every email card has Reply, and by default an email goes out as a reply in
     a thread ("Re: <subject>", same thread in the member's mail app) — the latest email, or the card whose
     Reply was clicked. "New email" (c.replyTo = 'new') starts a fresh email with its own subject instead. */
  let mseq = 0;
  const ids = (c) => c.messages.forEach((m) => { if (!m.id) m.id = `m${++mseq}`; });
  const baseSubj = (t) => String(t || '').replace(/^(\s*re:\s*)+/i, '').trim();
  const emails = (c) => { ids(c); return c.messages.filter((m) => m.channel === 'email').sort((a, b) => a.at - b.at); };
  const replyTarget = (c) => { if (c.replyTo === 'new') return null; const e = emails(c); return e.find((m) => m.id === c.replyTo) || e[e.length - 1] || null; };
  const parentOf = (c, m) => { const e = emails(c); if (m.inReplyTo) return e.find((x) => x.id === m.inReplyTo) || null;
    if (!/^\s*re:/i.test(m.subject || '')) return null; const prior = e.filter((x) => x.at < m.at && baseSubj(x.subject) === baseSubj(m.subject)); return prior[prior.length - 1] || null; };
  const whoOf = (c, m) => (m.dir === 'in' ? c.name : m.by);
  api.replyTarget = replyTarget;

  // Emails render as email cards (from / to, subject, body, Reply); texts as chat bubbles.
  api.threadHtml = (c) => { ids(c); const tgt = replyTarget(c);
    return c.messages.length ? c.messages.slice().sort((a, b) => a.at - b.at).map((m) => {
    const who = esc(whoOf(c, m)), st = m.dir === 'out' && m.status ? ` · <span class="crm-msg-st">${esc(m.status)}</span>` : '';
    if (m.channel === 'email') { const par = parentOf(c, m);
      return `
      <div class="crm-mail ${m.dir}${tgt && tgt.id === m.id ? ' replying' : ''}" data-crm-mid="${m.id}">
        <div class="crm-mail-head"><span class="crm-mail-ico">${svg(ICO.email)}</span>
          <div class="crm-mail-who"><div><strong>${who}</strong> <span class="crm-mail-addr">${m.dir === 'in' ? `&lt;${esc(c.email)}&gt;` : ''}</span></div>
            <div class="crm-mail-to">to ${m.dir === 'in' ? 'AIME membership team' : `${esc(c.name)} &lt;${esc(c.email)}&gt;`}</div></div>
          <span class="crm-mail-when">${fmtStamp(m.at)}</span></div>
        ${par ? `<button type="button" class="crm-mail-inreply" data-crm-goto="${par.id}">${svg(ICO.reply)} In reply to ${esc(whoOf(c, par))}, ${fmtStamp(par.at)}</button>` : ''}
        <div class="crm-mail-subj">${esc(m.subject || '(no subject)')}</div>
        <div class="crm-mail-body">${esc(m.body)}</div>
        <div class="crm-mail-foot"><span>Email${st}</span><span class="crm-mail-tag">Replying to this</span><button type="button" class="crm-mail-reply" data-crm-reply="${m.id}">${svg(ICO.reply)} Reply</button></div>
      </div>`; }
    return `
      <div class="crm-msg ${m.dir}">
        <div class="crm-msg-bubble">${esc(m.body)}</div>
        <div class="crm-msg-meta">${svg(ICO.sms)} Text · ${who} · ${fmtStamp(m.at)}${st}</div>
      </div>`;
  }).join('')
    : '<div class="crm-empty">No messages yet. Send the first email or text below.</div>'; };

  const replyBar = (c) => { const t = replyTarget(c); if (!t) return '';
    return `<div class="crm-reply">${svg(ICO.reply)}<div class="crm-reply-main"><div class="crm-reply-t">Replying to <strong>${esc(whoOf(c, t))}</strong> · ${fmtStamp(t.at)}</div>
      <div class="crm-reply-s">Re: ${esc(baseSubj(t.subject) || '(no subject)')}</div><div class="crm-reply-q">“${esc(t.body.length > 110 ? `${t.body.slice(0, 110)}…` : t.body)}”</div></div>
      <div class="crm-reply-acts"><button type="button" class="crm-reply-pick" data-crm-goto="${t.id}">Show</button><button type="button" class="crm-reply-pick crm-reply-new" data-crm-newmail>${svg(ICO.close)} New email instead</button></div></div>`; };
  api.composerHtml = (c, channel) => { const sms = channel === 'sms', t = replyTarget(c);
    return `
    <div class="crm-composer" data-crm-composer="${esc(c.key)}">
      <div class="crm-comp-top">
        <div class="crm-chan" role="tablist">
          <button type="button" class="${!sms ? 'on' : ''}" data-crm-chan="email">${svg(ICO.email)} ${t ? 'Reply by email' : c.replyTo === 'new' && emails(c).length ? 'New email' : 'Email'}</button>
          <button type="button" class="${sms ? 'on' : ''}" data-crm-chan="sms">${svg(ICO.sms)} Text</button>
        </div>
      </div>
      <div class="crm-reply-wrap" ${sms ? 'hidden' : ''}>${t ? replyBar(c) : c.replyTo === 'new' && emails(c).length ? `<div class="crm-newmail">${svg(ICO.email)}<span><strong>New email</strong> — starts a new thread with its own subject.</span><button type="button" class="crm-reply-pick" data-crm-replylatest>${svg(ICO.reply)} Reply instead</button></div>` : ''}</div>
      <div class="crm-to">To: ${sms ? esc(c.phone) : esc(c.email)}</div>
      <input class="input crm-subj" placeholder="${emails(c).length ? 'Subject' : `Subject (starts a new email — ${esc(c.name.split(' ')[0])} has no emails yet)`}" ${sms || t ? 'hidden' : ''}>
      <textarea class="input crm-body" rows="3" placeholder="${sms ? 'Write a text…' : t ? 'Write your reply…' : 'Write an email…'}"></textarea>
      <div class="crm-comp-foot"><span class="crm-count"></span><span class="crm-via">Sent through GHL as ${esc(me)}</span>
        <button type="button" class="btn btn-primary btn-sm" data-crm-send>${svg(ICO.send, 'width:15px;height:15px')} ${sms ? 'Send' : t ? 'Send reply' : 'Send'}</button></div>
    </div>`; };
  function countFor(box) {
    const sms = box.querySelector('[data-crm-chan="sms"]').classList.contains('on'), n = box.querySelector('.crm-body').value.length;
    box.querySelector('.crm-count').textContent = sms ? `${n}/160 · ${Math.max(1, Math.ceil(n / 160))} text${n > 160 ? 's' : ''}` : '';
  }
  document.addEventListener('click', (e) => {
    let m;
    if ((m = e.target.closest('[data-crm-chan]'))) {
      const box = m.closest('[data-crm-composer]'), c = api.get(box.dataset.crmComposer), body = box.querySelector('.crm-body').value;
      const nb = swapComposer(box, c, m.dataset.crmChan); nb.querySelector('.crm-body').value = body; countFor(nb); return;
    }
    if ((m = e.target.closest('[data-crm-reply]'))) {
      const root = m.closest('#ib-thread, .crm-convo'), box = root && root.querySelector('[data-crm-composer]'); if (!box) return;
      const c = api.get(box.dataset.crmComposer), body = box.querySelector('.crm-body').value; c.replyTo = m.dataset.crmReply;
      root.querySelectorAll('.crm-mail').forEach((x) => x.classList.toggle('replying', x.dataset.crmMid === c.replyTo));
      const nb = swapComposer(box, c, 'email'), ta = nb.querySelector('.crm-body'); ta.value = body; ta.focus({ preventScroll: true });
      nb.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return;
    }
    if ((m = e.target.closest('[data-crm-newmail], [data-crm-replylatest]'))) {
      const root = m.closest('#ib-thread, .crm-convo'), box = m.closest('[data-crm-composer]'), c = api.get(box.dataset.crmComposer), body = box.querySelector('.crm-body').value;
      c.replyTo = m.matches('[data-crm-newmail]') ? 'new' : null; const t = replyTarget(c);
      if (root) root.querySelectorAll('.crm-mail').forEach((x) => x.classList.toggle('replying', !!t && x.dataset.crmMid === t.id));
      const nb = swapComposer(box, c, 'email'); nb.querySelector('.crm-body').value = body; (c.replyTo === 'new' ? nb.querySelector('.crm-subj') : nb.querySelector('.crm-body')).focus({ preventScroll: true }); return;
    }
    if ((m = e.target.closest('[data-crm-goto]'))) {
      const root = m.closest('#ib-thread, .crm-convo'), card = root && root.querySelector(`[data-crm-mid="${m.dataset.crmGoto}"]`); if (!card) return;
      card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); return;
    }
    if ((m = e.target.closest('[data-crm-send]'))) {
      const box = m.closest('[data-crm-composer]'), c = api.get(box.dataset.crmComposer);
      const sms = box.querySelector('[data-crm-chan="sms"]').classList.contains('on'), body = box.querySelector('.crm-body').value.trim(), subj = box.querySelector('.crm-subj').value.trim();
      if (!body) { showToast('Write a message first.'); return; }
      const t = sms ? null : replyTarget(c);
      if (!sms && !t && !subj) { showToast('Add a subject for the email.'); return; }
      if (t) { c.replyTo = null; api.send(c, 'email', `Re: ${baseSubj(t.subject)}`, body, { inReplyTo: t.id }); showToast(`Reply sent to ${c.name} in the “${baseSubj(t.subject)}” thread through GHL.`); return; }
      if (!sms) c.replyTo = null;
      api.send(c, sms ? 'sms' : 'email', subj, body);
      showToast(`${sms ? 'Text' : 'Email'} sent to ${c.name} through GHL.`); return;
    }
  });
  function swapComposer(box, c, channel) { const w = document.createElement('div'); w.innerHTML = api.composerHtml(c, channel).trim(); const nb = w.firstElementChild; box.replaceWith(nb); return nb; }
  document.addEventListener('input', (e) => { const b = e.target.closest('.crm-body'); if (b) countFor(b.closest('[data-crm-composer]')); });

  /* Call + log a call */
  document.body.insertAdjacentHTML('beforeend', `<div class="modal-overlay" id="modal-crmcall"><div class="modal" style="max-width:480px">
      <div class="modal-head"><div><h2 id="cc-title">Log a call</h2><p id="cc-sub"></p></div><button class="modal-close" data-close aria-label="Close">${svg(ICO.close, 'width:18px;height:18px')}</button></div>
      <div class="modal-body">
        <div class="cc-dial" id="cc-dial" hidden>${svg(ICO.call)}<div><strong id="cc-num"></strong><div class="t-sub">Calling from your phone. When you hang up, log how it went.</div></div></div>
        <div class="field"><label>Outcome</label><div class="cc-outcomes" id="cc-out">${['Connected', 'Left voicemail', 'No answer', 'Wrong number'].map((o, i) => `<button type="button" class="chip${i ? '' : ' active'}" data-cc-out="${o}">${o}</button>`).join('')}</div></div>
        <div class="field"><label for="cc-notes">Notes</label><textarea class="input" id="cc-notes" rows="3" placeholder="What did you talk about?"></textarea></div>
        <div class="field"><label for="cc-fu">Follow-up (optional)</label><input class="input" type="date" id="cc-fu" min="2026-06-25"><div class="hint">Shows on the dashboard and their record on that day.</div></div>
      </div>
      <div class="modal-foot"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="cc-save">Save call</button></div></div></div>`);
  let callFor = null;
  api.openCall = (c, dial) => {
    callFor = c;
    document.getElementById('cc-title').textContent = dial ? `Call ${c.name}` : 'Log a call';
    document.getElementById('cc-sub').textContent = `${c.name} · ${c.phone}`;
    document.getElementById('cc-dial').hidden = !dial;
    document.getElementById('cc-num').textContent = c.phone;
    document.getElementById('cc-notes').value = ''; document.getElementById('cc-fu').value = '';
    document.querySelectorAll('[data-cc-out]').forEach((b, i) => b.classList.toggle('active', !i));
    openModal('crmcall');
  };
  document.addEventListener('click', (e) => {
    let m;
    if ((m = e.target.closest('[data-cc-out]'))) { document.querySelectorAll('[data-cc-out]').forEach((b) => b.classList.toggle('active', b === m)); return; }
    if (e.target.closest('#cc-save') && callFor) {
      const out = document.querySelector('[data-cc-out].active').dataset.ccOut, fu = document.getElementById('cc-fu').value;
      api.logCall(callFor, out, document.getElementById('cc-notes').value.trim(), fu ? new Date(fu + 'T09:00:00').getTime() : null);
      closeModals(); showToast(`Logged call with ${callFor.name}: ${out}${fu ? ' — follow-up set' : ''}.`); callFor = null;
    }
  });
})();
