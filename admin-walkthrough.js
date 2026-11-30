/* ============================================================
   AMP Admin — First-time walkthrough (admin console only)
   ------------------------------------------------------------
   Separate from the member tour (walkthrough.js): its own steps,
   its own "seen" memory (localStorage amp-admin-tour-v1), and it
   never leaves the admin console. Hands-on chapter:
     • Working the request queue — switches to Requests, then opens
       an example escalation (status, follow-up, lender contacts,
       composer) and support ticket (conversation)
   Starts automatically the first time an admin opens the console;
   replay from the ? menu in the top bar ([data-admin-tour-start])
   or admin.html#tour. Skip at any step (Skip tour, ✕, Esc).
   Engine: tour-engine.js. Uses admin.js globals: navigate,
   closeModals, showToast; admin-requests.js: AmpAdminRequests;
   requests-store.js: AmpRequests.
   ============================================================ */
(function () {
  if (!window.AmpTourEngine) return;
  const $ = (id) => document.getElementById(id);
  const navItems = (...keys) => () => keys.map((k) => document.querySelector(`#sidebar .nav-item[data-nav="${k}"]`));
  const detailCard = (title) => () => [...document.querySelectorAll('#arq-detail-body .card')].find((c) => (c.querySelector('h3') || {}).textContent === title);

  const SECTIONS = 12;
  // page: an admin view id ('dashboard', 'requests', 'members'…) or 'esc' / 'tkt' (example request detail).
  const ALL_STEPS = [
    { sec: 0, page: 'dashboard', target: '#sidebar .nav', mTarget: '.menu-btn', title: 'Your admin console',
      body: 'Everything is grouped in the sidebar — Overview, Members, Billing, Communications, Content, Access, and Events. Click a section heading\'s arrow to collapse or expand it.',
      mBody: 'Tap the menu for every admin section — Overview, Members, Billing, Communications, Content, Access, and Events.' },
    { sec: 1, page: 'dashboard', target: '#view-dashboard .stat-row.admin5', title: 'The dashboard',
      body: 'Your day-to-day view: paying members, pending requests, partners, and registrations. Click any tile to jump there. Membership numbers and trends live on the Scorecard.' },
    { sec: 1, page: 'dashboard', target: () => [document.querySelector('#view-dashboard .dash-day'), $('dash-quick').closest('.dash-ql')], mTarget: () => document.querySelector('#view-dashboard .dash-day'), title: 'Your day and quick links',
      body: '<strong>Your day</strong>: unread messages, follow-ups due today, and new leads this week — for the people you own. <strong>Quick links</strong> start a new resource, event, lender, or vendor in one click. Click a new member below to open their record.' },
    { sec: 1, page: 'scorecard', target: () => document.querySelector('#view-scorecard .sc-nums'), title: 'The membership scorecard',
      body: 'Membership health in one place — paying members, dues, retention, sign-ups and where they come from, who\'s renewing or at risk, FUSE, and engagement. Click <strong>Set to cancel at renewal</strong> to see who and when. It updates each time you open it.' },

    // ---- chapter: working the request queue ----
    { sec: 2, page: 'dashboard', target: '#sidebar .nav-item[data-nav="requests"]', mTarget: '.menu-btn', title: 'Requests — your work queue',
      body: "Every member escalation, connection, AE change, and support ticket lands here — bug reports arrive as support tickets. The pink number counts follow-ups and tickets waiting on you. Let's open it." },
    { sec: 2, chapter: 'Request queue', page: 'requests', target: '#arq-stats', title: 'What needs you',
      body: 'Open escalations, follow-ups members have requested, tickets waiting on a reply, and everything still open. Click a tile to filter the queue.' },
    { sec: 2, chapter: 'Request queue', page: 'requests', target: () => [$('request-filters'), document.querySelector('#view-requests .toolbar')], title: 'Filter and search',
      body: 'Filter by type or status, or search by member, lender, or ref. <strong>Support &amp; bugs</strong> holds support tickets and bug reports.' },
    { sec: 2, chapter: 'Request queue', page: 'esc', target: '#arq-detail-body .rq-seg', title: 'Set the status',
      body: 'Escalations move Received → Responded → Resolved. The member sees every change on their side.' },
    { sec: 2, chapter: 'Request queue', page: 'esc', target: () => document.querySelector('#arq-detail-body .rq-fu.pending') || detailCard('Follow-ups')(), title: 'Member follow-ups',
      body: "When a member clicks <strong>Request a follow-up</strong>, it's flagged here. Contact the lender's escalation desk, then post what you hear back." },
    { sec: 2, chapter: 'Request queue', page: 'esc', target: detailCard('Lender contacts'), title: 'Lender contacts',
      body: "Everyone this escalation was emailed to — the escalation contacts on the lender listing. Any of them can reply or click a status button — no login. <strong>Preview</strong> the email, <strong>resend</strong> it, or send a reminder from here. Connections and Change AE requests have the same Preview and Resend." },
    { sec: 2, chapter: 'Request queue', page: 'esc', target: '#arq-detail-body .rq-composer', title: 'Update the member',
      body: 'Post a follow-up update, log a lender response that came by phone, or add an <strong>internal note</strong> — notes are never shown to the member.' },
    { sec: 2, chapter: 'Request queue', page: 'tkt', target: '#arq-detail-body .rq-thread', title: 'Support tickets are conversations',
      body: "The member's messages and your team's replies, in order. Status changes show inline." },
    { sec: 2, chapter: 'Request queue', page: 'tkt', target: () => [$('arq-text'), document.querySelector('#arq-detail-body .rq-composer-foot')], title: 'Reply in the portal',
      body: '<strong>Send reply</strong> sets the ticket to Responded and notifies the member; <strong>Send &amp; resolve</strong> closes it. If they reply, it moves back to In progress.' },

    { sec: 3, page: 'members', target: '#view-members .toolbar', title: 'Members',
      body: 'Every member — individual, Group, or Enterprise (tagged) — with their tier, NMLS #, licensed states, and billing from Stripe — status (active, past due, trialing, cancelling, canceled), amount, and next payment. <strong>Cancelling</strong> members show the date their membership ends — filter to them to see who\'s leaving, soonest first. Filter by any of them; <strong>Send payment link</strong> appears on past-due members. Click a row to open their record.' },
    { sec: 3, page: 'member-record', open: () => window.AmpCRM && AmpCRM.openRecord('priya@nairhomeloans.com', { from: 'members' }),
      target: () => [document.querySelector('#mr-root .mr-head'), document.querySelector('#mr-root .mr-tabs')],
      mTarget: () => document.querySelector('#mr-root .mr-actions'), title: 'The member record',
      body: 'Everything about a person on one page: <strong>Email</strong>, <strong>Text</strong>, <strong>Call</strong>, and <strong>Log a call</strong> right here; their owner on the team; and tabs for the <strong>Activity</strong> timeline, messages, requests, <strong>Membership &amp; billing</strong> (plan, card, invoices — change plan, pause, refund, cancel, send a card-update link), profile, and notes.',
      mBody: 'Everything about a person on one page: Email, Text, Call, and Log a call; their owner; and tabs for activity, messages, requests, billing, profile, and notes.' },
    { sec: 3, page: 'leads', prep: () => AmpCRM.showLeadPane && AmpCRM.showLeadPane('pipeline'), target: () => [document.querySelector('#ld-tabs'), document.querySelector('#view-leads .ld-toolbar')], mTarget: () => document.querySelector('#ld-tabs'), title: 'Leads',
      body: 'The GHL membership pipeline as a list, one tab per stage. Leads move on their own: 7 days in New → Hot, 14 days in Hot → Cold, 3 months in Cold → Lost. Called or followed up? Click <strong>Contacted</strong> and they move to Contacted. <strong>Lost</strong> moves them to the Lost tab. Starts on <strong>My Members</strong>.' },
    { sec: 3, page: 'leads', prep: () => AmpCRM.showLeadPane && AmpCRM.showLeadPane('report'), target: () => [document.querySelector('#view-leads .ld-views'), document.querySelector('#lr-tiles')], mTarget: () => document.querySelector('#lr-tiles .pr-tile:last-child'), title: 'Lead report',
      body: 'How the pipeline is doing: leads converted to members, contacted then lost, lost without contact, and everyone <strong>not contacted yet</strong> — oldest first, with how long they\'ve been in the pipeline. A banner on the Pipeline tab flags them too.' },
    { sec: 3, page: 'members', target: navItems('groups', 'enterprise'), mTarget: '.menu-btn', title: 'Group & Enterprise memberships',
      body: '<strong>Group memberships</strong>: one person buys several memberships for others — assign each one, or transfer it to someone new. <strong>Enterprise</strong>: a company\'s whole roster, plus VIP / Elite seats, FUSE tickets, Ascent seats, and podcast appearances to grant and reassign. Their members also show on the Members list, tagged Group or Enterprise.',
      mBody: 'In the ☰ menu under Members: <strong>Group memberships</strong> (one buyer, several memberships to assign or transfer) and <strong>Enterprise</strong> (a company roster plus seats and tickets to grant and reassign).' },
    { sec: 3, page: 'partners', target: '#view-partners .adm-section-head', title: 'Partner users',
      body: 'Free lender and vendor accounts — never a paid membership. Only admins create them: pick Lender or Vendor and the company, and they get an email to set a password. Add one per person; everyone at a company has the same access to its dashboard and requests. Edit or remove a user from their row. Who each request is sent to is set on the lender or vendor listing.' },
    { sec: 4, page: 'members', target: navItems('coupons'), mTarget: '.menu-btn', title: 'Billing',
      body: 'Coupons, synced with Stripe. Each member\'s subscription and card are on their record under <strong>Membership &amp; billing</strong>. Abandoned sign-ups are in Leads → Abandoned Cart.' },
    { sec: 5, page: 'inbox', target: () => document.querySelector('#view-inbox .ib-list-col'), title: 'Inbox',
      body: 'Every email and text with members and leads, sent and received through GHL. <strong>My Members</strong> shows your contacts; <strong>All</strong> shows the team\'s — anyone can reply when someone\'s out. Emails show as email cards and texts as chat bubbles. Click <strong>Reply</strong> on an email to answer in that same thread (or <strong>New email instead</strong>), or send a text; call, or mark it done.' },
    { sec: 5, page: 'bulk-send', target: () => document.querySelector('#view-bulk-send .bs-side'), mTarget: () => $('bs-summary'), title: 'Bulk send',
      body: 'One email or text to many members or leads. Pick the audience by tier, status, role, state, lead stage, or GHL tag — it shows how many will get it and who\'s left out. Preview, send a test, then send now or schedule.' },
    { sec: 5, page: 'notifications', target: '#view-notifications .composer-grid', mTarget: () => [$('notif-title').closest('.field'), $('notif-message').closest('.field')], title: 'Notify members',
      body: "Compose a message for members' notification bell, target it by tier and role, and send now or schedule it." },
    { sec: 5, page: 'emails', target: () => [$('em-tiles'), document.querySelector('#view-emails .toolbar')], title: 'Email history',
      body: 'Every email the portal sends — password resets, magic links, renewal reminders, failed payments — with its delivery status. Click one to preview it, or <strong>Resend</strong>. Sign-in emails resend with a fresh link.' },
    { sec: 5, page: 'email-reports', target: () => [document.querySelector('#view-email-reports .er-pick-row'), $('er-tiles')], mTarget: () => $('er-pick'), title: 'Email reports',
      body: 'How each email campaign did, by membership tier — delivered, opens, clicks, and rates, with totals. Pick a campaign (newest first, searchable); export to CSV. The numbers come from GoHighLevel.' },
    { sec: 5, page: 'referrals', target: () => [document.querySelector('#rf-form .rf-radios').closest('.field'), $('rf-first').closest('.field-row')],
      mTarget: () => [document.querySelector('#rf-form .rf-radios').closest('.field'), $('rf-first').closest('.field')], title: 'Loan referrals',
      body: 'Fill in a referral and submit it — opted-in VIP members matching its type and state get it first, Elite members after a short delay. <strong>Sent referrals</strong> lists each one with how many VIP and Elite members it went to, and a preview of the email.' },
    { sec: 6, page: 'notifications', target: navItems('featured', 'paths', 'lenders', 'market', 'resources', 'events', 'hubs', 'documents', 'taxonomy'), mTarget: '.menu-btn', title: 'Content',
      body: 'Everything members browse — Featured on their home screen, lenders, Market products, <strong>The Vault</strong> (resources and <strong>Learning paths</strong>), events, hubs, documents, and the categories behind them. Each lender and Market listing has its logo, bio, and product types (Market also a sign-up link); Vault items and events have a graphic, events a sign-up link, a Vault item can be kept to its hub only, and lenders, Market, Vault items, and events can have <strong>Documents</strong> attached — pick from the library or upload a new one right there. Lender and Market listings also set <strong>who requests go to</strong> — one or more people for escalations, connections, and Change AE. Every item and learning path has <strong>Who can see this</strong>: all members, or just the tiers you pick.' },
    { sec: 6, chapter: 'Content', page: 'resources', target: () => [document.querySelector('[data-bk-bar="resource"]'), document.querySelector('#view-resources thead .bk-col')],
      mTarget: () => document.querySelector('[data-bk-bar="resource"]'), title: 'Publish, schedule, tag, or delete several at once',
      body: 'Every content list has a checkbox on each row, with drafts and scheduled items listed first. Tick the ones you want — or <strong>Select all drafts</strong> — then <strong>Publish</strong> them now, <strong>Schedule</strong> them to go live at a date and time, <strong>Tag</strong> them (add, remove, or replace tags), <strong>Move to draft</strong> to take them down, or <strong>Delete</strong> them. You see exactly what will change before it happens. To schedule just one item, set its <strong>Status</strong> to Scheduled in its editor.' },
    { sec: 7, page: 'help', target: () => [$('kb-stats'), document.querySelector('#view-help .toolbar')], title: 'Help Center',
      body: "Write and edit the guides members see in their Help Center, see searches that found nothing, and how the member walkthrough is doing." },
    { sec: 8, page: 'lender-reports', target: () => { if (window.AmpPartnerReports) AmpPartnerReports.showPane('lender', 'overview'); return [$('lr-tabs'), $('lo-tiles')]; }, title: 'Partner Reports',
      body: 'Everything about each partner in one place. <strong>Lender reports</strong> and <strong>Vendor reports</strong> open on an <strong>Overview</strong>: page views, unique page views, connections, and (lenders) escalations and Change AE for each lender or Market product, with totals. Click a page views number to see who viewed the page (vendors: upload their sign-up list there), or a request number to see those requests. <strong>All requests</strong> lists every request with whether the email to the partner went through. All time by default; export to CSV.' },
    { sec: 9, page: 'engagement', target: () => document.querySelector('#view-engagement .an-tabs'), title: 'Analytics',
      body: 'How members use the portal: <strong>Engagement</strong>, <strong>Content performance</strong> (page views for every Vault item and event — click a number to see who viewed it), and <strong>Member journeys</strong>. Lender and Market page views live in Partner Reports.' },
    { sec: 10, page: 'events', target: () => document.querySelector('#events-tbody [data-ereg]'), mTarget: () => document.querySelector('#events-tbody [data-ereg]')?.closest('tr'), title: 'Event registration',
      body: 'Registration is set per event — click <strong>Registration</strong> on any event to turn it on: RSVP or ticketed, which tiers, early-bird pricing, ticket types, add-ons, guests, custom questions, and one-click claim (FUSE).',
      mBody: 'Registration is set per event — swipe an event\'s row to the end and tap <strong>Registration</strong> to turn it on: RSVP or ticketed, tiers, early-bird pricing, tickets, add-ons, guests, questions, and one-click claim (FUSE).' },
    { sec: 10, chapter: 'Events', page: 'registrations', target: () => [$('ereg-stats'), $('ereg-breakdowns')], mTarget: () => $('ereg-stats'), title: 'Event registrations',
      body: 'The <strong>Registrations</strong> tab on Events: pick an event to see totals, breakdowns by tier, ticket, add-on, and question, and every registration — with each guest\'s contact details and add-ons. Export to CSV.' },
    { sec: 11, page: 'team', target: '#view-team .table-wrap', title: 'Team access',
      body: 'Super Admins add admins, change roles, and remove access.' },
    { sec: 11, page: 'activity', target: () => [document.querySelector('#view-activity .toolbar'), document.querySelector('#act-tbody tr')], title: 'Activity log',
      mTarget: () => document.querySelector('#act-tbody tr'),
      body: 'Every change made in admin — who did it, when, and what changed. Filter by admin, area, or date, click an entry for the before and after, or export it. Entries can\'t be edited or deleted. Replay this walkthrough any time from the <strong>?</strong> menu in the top bar.' },
  ];

  // Example requests for the queue chapter (prefer ones that show the most).
  const examples = { esc: null, tkt: null };
  function steps() {
    const S = window.AmpRequests, all = S ? S.all() : [];
    const esc = all.filter((r) => r.type === 'escalation'), tkt = all.filter((r) => r.type === 'support');
    examples.esc = (esc.find((r) => r.followUp && r.followUp.status === 'open') || esc.find((r) => r.status !== 'Resolved') || esc[0] || {}).id || null;
    examples.tkt = (tkt.find((r) => S.adminNeedsAttention(r)) || tkt.find((r) => r.status !== 'Resolved') || tkt[0] || {}).id || null;
    return ALL_STEPS.filter((s) => (s.page !== 'esc' || examples.esc) && (s.page !== 'tkt' || examples.tkt) &&
      ((s.page !== 'esc' && s.page !== 'tkt') || window.AmpAdminRequests));
  }

  function setup(s) {
    if (typeof closeModals === 'function') closeModals();
    const active = (id) => $('view-' + id)?.classList.contains('active');
    if (s.page === 'esc' || s.page === 'tkt') {
      const id = examples[s.page], body = $('arq-detail-body');
      if (!active('request-detail') || !body || !body.textContent.includes(id)) AmpAdminRequests.open(id);
    } else if (s.open) { if (!active(s.page)) s.open(); }   // pages that show one record (e.g. a member)
    else if (s.page && !active(s.page)) navigate(s.page);
    if (s.prep) s.prep();   // e.g. pick a tab on the page
  }

  const tour = AmpTourEngine({
    key: 'amp-admin-tour-v1',
    sections: SECTIONS,
    steps,
    setup,
    prepare() {
      if (typeof closeModals === 'function') closeModals();
      $('sidebar')?.classList.remove('open');
      $('help-menu')?.classList.remove('open');
      navigate('dashboard');
    },
    intro: () => `
      <div class="wt-hero">🛠️</div>
      <h2 id="wt-title">Welcome to the AMP admin console</h2>
      <p>A two-minute tour of where things live — we'll walk through working the request queue, then members, billing, content, the Help Center, reports, and event registrations.</p>
      <div class="wt-actions wt-stack">
        <button class="btn btn-primary btn-block" data-wt="next">Show me around</button>
        <button class="btn btn-outline btn-block" data-wt="skip">Skip for now</button>
      </div>
      <p class="wt-fine">This is the admin tour — members have their own. Replay it any time from the <strong>?</strong> menu.</p>`,
    finish: () => `
      <div class="wt-hero">✅</div>
      <h2 id="wt-title">You're ready</h2>
      <p>Start with anything flagged <strong>⚑ Needs attention</strong> in Requests — that's where members are waiting on the team.</p>
      <div class="wt-actions wt-stack">
        <button class="btn btn-primary btn-block" data-wt="done">Go to the dashboard</button>
        <button class="btn btn-outline btn-block" data-wt="alt">Open the request queue</button>
      </div>`,
    onDone: (which) => navigate(which === 'alt' ? 'requests' : 'dashboard'),
    onSkip() {
      if (typeof showToast === 'function') showToast('No problem — replay the admin tour any time from the ? menu.');
      const help = $('help-btn');
      if (help) { help.classList.add('wt-pulse'); setTimeout(() => help.classList.remove('wt-pulse'), 2600); }
    },
  });
  window.AmpAdminTour = tour;

  /* ---------- ? menu in the admin top bar ---------- */
  function toggleMenu(open) {
    const m = $('help-menu'); if (!m) return;
    const show = open === undefined ? !m.classList.contains('open') : open;
    m.classList.toggle('open', show);
    $('help-btn').setAttribute('aria-expanded', show);
  }
  // Capture phase so admin.js's delegation doesn't also act on these clicks.
  document.addEventListener('click', (e) => {
    if (e.target.closest('#help-btn')) { e.preventDefault(); e.stopPropagation(); toggleMenu(); return; }
    if (e.target.closest('[data-admin-tour-start]')) { e.preventDefault(); e.stopPropagation(); toggleMenu(false); tour.start(); return; }
    if (!e.target.closest('.help-wrap')) toggleMenu(false);
    else if (e.target.closest('#help-menu [data-nav], #help-menu a')) toggleMenu(false);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleMenu(false); });

  // First time an admin opens the console, or admin.html#tour
  const h = (location.hash || '').replace('#', '');
  if (h === 'tour') setTimeout(() => tour.welcome(), 300);
  else if (!h && tour.unseen()) setTimeout(() => { if (!tour.isOpen()) tour.welcome(); }, 900);
})();
