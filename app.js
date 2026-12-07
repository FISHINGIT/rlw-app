// RLW web app (stage 1 demo). Uses only the public Supabase key; every rule is enforced in the database or server functions.
const C = window.RLW_CONFIG;
const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { db: { schema: C.schema } });
const main = document.getElementById('main');
const who = document.getElementById('who');
const STAFF = ['rado', 'officer', 'national', 'admin'];
const ROLE_NAMES = { edp: 'Event Delivery Partner', rado: 'RADO', officer: 'Angling Development Manager', national: 'National approver', admin: 'Admin' };
const FISHING = [
  ['Coarse fish', 'Coarse fish only', 'Up to two rods per angler'],
  ['Non-migratory trout', 'Non-migratory trout only', 'One rod per angler'],
  ['Non-migratory trout and coarse fish', 'Both: coarse fish and non-migratory trout', 'Use this if the event includes both'],
];
const fishingLabel = (v) => (FISHING.find((f) => f[0] === v) || [v, v])[1];
const EVENT_TYPES = ['Taster session', 'Club session', 'School or youth group session', 'Festival or open day', 'Competition', 'Health and Wellbeing session', 'Coaching course', 'Other'];
const ORG_TYPES = ['Angling club', 'Coaching business', 'Charity or community group', 'Fishery', 'School or college', 'Other'];
const DECLARATIONS = [
  ['owner_told', 'The fishery owner or manager has agreed to the event and will be provided with a copy of the rod fishing licence waiver and its conditions.'],
  ['register_13plus', 'Every participant who fishes, of any age, will be registered before fishing, using the minimum Angling Trust data collection requirements.'],
  ['return_14_days', 'Registrations will be returned to the Angling Trust within 14 days of the last date of each event applied for.'],
  ['risk_assessment', 'A risk assessment is in place for the event and has been approved in advance of the start of the event.'],
  ['safeguarding_lead', 'A named Safeguarding Lead will be present.'],
  ['carry_rlw', 'The event organiser will have the rod fishing licence waiver available at the event, should it be asked for by an Environment Agency officer.'],
];
function gridRef(e, n) {
  const e1 = Math.floor(e / 100000), n1 = Math.floor(n / 100000);
  let l1 = (19 - n1) - ((19 - n1) % 5) + Math.floor((e1 + 10) / 5);
  let l2 = ((19 - n1) * 5) % 25 + (e1 % 5);
  if (l1 > 7) l1++; if (l2 > 7) l2++;
  const pad = (x) => String(Math.floor(x % 100000)).padStart(5, '0');
  return `${String.fromCharCode(l1 + 65)}${String.fromCharCode(l2 + 65)} ${pad(e)} ${pad(n)}`;
}
let me = { user: null, profile: null }, ref = { regions: {}, areas: {} };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ukDate = (iso) => iso ? new Date(iso.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const isoPlus = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA'); };
const dateList = (dates) => [...(dates || [])].sort((a, b) => a.date_start.localeCompare(b.date_start))
  .map((d) => d.date_start === d.date_end ? ukDate(d.date_start) : `${ukDate(d.date_start)} to ${ukDate(d.date_end)}`);
const dayCount = (dates) => (dates || []).reduce((n, d) => n + Math.round((new Date(d.date_end) - new Date(d.date_start)) / 86400000) + 1, 0);
function anglersText(a13, au, dates) {
  const days = dayCount(dates), x = +a13 || 0, y = +au || 0;
  if (a13 === '' && au === '' || a13 == null && au == null) return 'Not given';
  const per = `About ${x} aged 13 and over and ${y} under 13 on a typical day`;
  return days > 1 ? `${per}; roughly ${x * days} and ${y * days} in total across ${days} days` : per;
}
const badge = (status) => `<span class="badge ${esc(status)}">${esc(status)}</span>`;
const show = (html) => { main.innerHTML = html; window.scrollTo(0, 0); };
const say = (el, text, kind = 'error') => { el.innerHTML = text ? `<div class="msg ${kind}">${esc(text)}</div>` : ''; };
const cleanError = (e) => (e?.message || String(e)).replace(/^.*?exception:\s*/i, '');

async function busy(btn, fn) {
  const t = btn.textContent; btn.disabled = true; btn.textContent = 'Please wait…';
  try { await fn(); } finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = t; } }
}

async function fnError(error) {
  try { const j = await error.context.json(); return j.error || error.message; } catch { return error.message; }
}

// ---------- Sign-in with a 6-digit code ----------
function signIn(prefill = '') {
  who.innerHTML = '';
  show(`<div class="card"><h2>Sign in</h2>
    <p>Enter your email address. We will send you a 6-digit code.</p>
    <form id="f"><label for="email">Email address</label>
    <input id="email" type="email" autocomplete="email" required value="${esc(prefill)}">
    <div id="m"></div><div class="actions"><button id="go">Send code</button></div></form></div>`);
  document.getElementById('f').onsubmit = (ev) => {
    ev.preventDefault();
    const email = document.getElementById('email').value.trim().toLowerCase();
    busy(document.getElementById('go'), async () => {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      if (error) return say(document.getElementById('m'), error.message);
      enterCode(email);
    });
  };
}

function enterCode(email) {
  show(`<div class="card"><h2>Enter your code</h2>
    <p>We have sent a sign-in code to <b>${esc(email)}</b>. It may take a minute; check your junk folder too.</p>
    <form id="f"><label for="code">Sign-in code</label>
    <input id="code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{6,8}" required>
    <div id="m"></div><div class="actions"><button id="go">Sign in</button>
    <button type="button" class="secondary" id="back">Use a different email</button></div></form></div>`);
  document.getElementById('code').focus();
  document.getElementById('back').onclick = () => signIn(email);
  document.getElementById('f').onsubmit = (ev) => {
    ev.preventDefault();
    const token = document.getElementById('code').value.trim();
    busy(document.getElementById('go'), async () => {
      const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
      if (error) return say(document.getElementById('m'), 'That code did not work. Check it, or go back and ask for a new one.');
      boot();
    });
  };
}

async function signOut() { await sb.auth.signOut(); me = { user: null, profile: null }; signIn(); }

// ---------- Start-up ----------
async function loadRef() {
  const [r, a] = await Promise.all([sb.from('regions').select('code,name'), sb.from('ea_areas').select('id,name')]);
  (r.data || []).forEach((x) => (ref.regions[x.code] = x.name));
  (a.data || []).forEach((x) => (ref.areas[x.id] = x.name));
}

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return signIn();
  me.user = session.user;
  if (!Object.keys(ref.regions).length) await loadRef();
  const { data: profile } = await sb.from('profiles').select('*').eq('user_id', me.user.id).maybeSingle();
  me.profile = profile;
  who.innerHTML = `${esc(profile?.full_name || me.user.email)}${profile ? ' · ' + esc(ROLE_NAMES[profile.role] || profile.role) : ''}
    <button class="small secondary" id="out">Sign out</button>`;
  document.getElementById('out').onclick = signOut;
  if (!profile) return setup();
  if (STAFF.includes(profile.role)) return queue('todo');
  return edpHome();
}

// ---------- EDP: first-time setup ----------
function setup() {
  show(`<div class="card"><h2>Set up your organisation</h2>
    <p>You only need to do this once.</p>
    <form id="f">
      <label for="fn">Your full name</label><input id="fn" required autocomplete="name">
      <label for="on">Organisation name</label><input id="on" required autocomplete="organization">
      <label for="ot">Type of organisation</label><select id="ot"><option value="">Choose…</option>${ORG_TYPES.map((t) => `<option>${t}</option>`).join('')}</select>
      <label for="op">Organisation postcode</label><input id="op" autocomplete="postal-code">
      <label for="ph">Contact phone <span class="hint">(optional)</span></label><input id="ph" type="tel" autocomplete="tel">
      <div id="m"></div><div class="actions"><button id="go">Save and continue</button></div>
    </form></div>`);
  document.getElementById('f').onsubmit = (ev) => {
    ev.preventDefault();
    const v = (id) => document.getElementById(id).value;
    busy(document.getElementById('go'), async () => {
      const { error } = await sb.rpc('start_edp', { p_full_name: v('fn'), p_org_name: v('on'), p_org_type: v('ot'), p_postcode: v('op'), p_phone: v('ph') });
      if (error) return say(document.getElementById('m'), cleanError(error));
      boot();
    });
  };
}

// ---------- EDP: my applications ----------
async function edpHome(note = '') {
  show('<p>Loading…</p>');
  const { data, error } = await sb.from('applications')
    .select('id,event_name,venue_name,status,urgent,rlw_number,pdf_path,verify_token,submitted_at,decline_reason,application_dates(date_start,date_end)')
    .order('submitted_at', { ascending: false });
  const items = (data || []).map((a) => `<div class="list-item"><div class="top"><b>${esc(a.event_name)}</b>${badge(a.status)}</div>
      <div class="sub">${esc(a.venue_name)} · ${dateList(a.application_dates).map(esc).join('; ')}</div>
      ${a.rlw_number ? `<div><b>${esc(a.rlw_number)}</b></div>` : ''}
      ${a.status === 'declined' && a.decline_reason ? `<div class="sub">Reason: ${esc(a.decline_reason)}</div>` : ''}
      ${a.status === 'issued' ? `<div class="actions"><button class="small" data-pdf="${esc(a.pdf_path)}">Download certificate</button>
        <a class="btn small secondary" target="_blank" rel="noopener" href="check.html?n=${encodeURIComponent(a.rlw_number)}&t=${encodeURIComponent(a.verify_token)}">Check page</a></div>` : ''}
    </div>`).join('');
  show(`${note ? `<div class="msg ok">${esc(note)}</div>` : ''}
    <div class="actions" style="margin:0 0 14px"><button id="new">${(data || []).length ? 'Apply for another waiver' : 'Apply for a waiver'}</button></div>
    <h2>Your applications</h2>${error ? `<div class="msg error">${esc(error.message)}</div>` : ''}
    ${items || '<div class="card">You have not applied for a waiver yet.</div>'}`);
  document.getElementById('new').onclick = applyForm;
  main.querySelectorAll('[data-pdf]').forEach((b) => (b.onclick = () => downloadPdf(b.dataset.pdf, b)));
}

async function downloadPdf(path, btn) {
  busy(btn, async () => {
    const { data, error } = await sb.storage.from('certificates').createSignedUrl(path, 300);
    if (error) return alertBox(btn, 'The certificate is not available: ' + error.message);
    window.open(data.signedUrl, '_blank', 'noopener');
  });
}
function alertBox(near, text) { const d = document.createElement('div'); d.className = 'msg error'; d.textContent = text; near.closest('.list-item, .card')?.append(d); }

// ---------- EDP: application form ----------
function dateRow(i) {
  const min = isoPlus(1);
  return `<div class="date-row" data-row="${i}"><div><label for="ds${i}">Start date</label><input type="date" class="ds" id="ds${i}" min="${min}" required></div>
    <div><label for="de${i}">End date<br><span class="hint">(if more than one day)</span></label><input type="date" class="de" id="de${i}" min="${min}"></div>
    <button type="button" class="small secondary rm" aria-label="Remove this date">Remove</button></div>`;
}

function applyForm() {
  show(`<form id="f"><div class="card"><h2>Apply for a rod licence event waiver</h2>
    <div class="msg info"><b>Can you use Event Marketplace?</b> Event Marketplace is the Angling Trust's preferred way to list and run fishing events, and it covers the rod licence waiver for you. Please only use this form if your event cannot go on Event Marketplace. <a href="https://anglingtrust.net/fishing-events/" target="_blank" rel="noopener">Go to Event Marketplace</a></div>
    <p>We expect your waiver to be processed within 5 working days of sending your application.</p>
    <p class="hint">One waiver covers one venue, with up to 30 dates. The first date must be at least 1 day away.</p>
    <h3>Venue</h3>
    <label for="vn">Fishery name</label><input id="vn" required>
    <label for="va">Fishery address</label><input id="va" required>
    <label for="vp">Venue postcode</label><input id="vp" required autocomplete="off" style="max-width:200px">
    <div class="row"><div><label for="gr">OS grid reference <span class="hint">(optional)</span></label><input id="gr">
        <button type="button" class="small secondary" id="findgr" style="margin-top:6px">Fill from postcode</button>
        <div class="hint">Approximate: the centre of the postcode.</div></div>
      <div><label for="w3">what3words <span class="hint">(optional)</span></label><input id="w3" placeholder="e.g. filled.count.soap">
        <a class="btn small secondary" id="w3map" style="margin-top:6px;white-space:nowrap" href="https://what3words.com/" target="_blank" rel="noopener">Find on the what3words map</a>
        <div class="hint" id="w3hint"></div></div></div>
    <div id="gm"></div>
    <h3>Event</h3>
    <label for="en">Event name</label><input id="en" required>
    <label for="et">Event type</label><select id="et"><option value="">Choose…</option>${EVENT_TYPES.map((t) => `<option>${t}</option>`).join('')}</select>
    <label>Type of fishing <span class="hint">(choose one; salmon and sea trout are not covered)</span></label>
    <div class="checks">${FISHING.map(([v, t, h], i) => `<label><input type="radio" name="ft" value="${v}" ${i === 0 ? 'required' : ''}> <span><b>${t}</b><br><span class="hint">${h}</span></span></label>`).join('')}</div>
    <label>Event dates</label><div id="dates">${dateRow(0)}</div>
    <button type="button" class="small secondary" id="add">Add another event date</button>
    <p class="hint" style="margin-bottom:0">If you have more than one date, give the numbers for a typical day. We will work out the total.</p>
    <div class="row"><div><label for="a13">Expected 13 and over, on a typical day</label><input id="a13" type="number" min="0" inputmode="numeric"></div>
      <div><label for="au">Expected under 13s, on a typical day</label><input id="au" type="number" min="0" inputmode="numeric"></div></div>
    <h3>Declarations <span class="hint">(required: tick all six)</span></h3><div class="checks">${DECLARATIONS.map(([k, t]) => `<label><input type="checkbox" data-decl="${k}" required aria-required="true"> <span>${t}</span></label>`).join('')}</div>
    <div id="m"></div>
    <div class="actions"><button id="go">Review application</button><button type="button" class="secondary" id="cancel">Cancel</button></div>
    </div></form><div id="review"></div>`);
  let n = 1;
  const datesEl = document.getElementById('dates');
  document.getElementById('add').onclick = () => {
    if (datesEl.children.length >= 30) return;
    datesEl.insertAdjacentHTML('beforeend', dateRow(n++));
  };
  datesEl.onclick = (ev) => { if (ev.target.classList.contains('rm') && datesEl.children.length > 1) ev.target.closest('.date-row').remove(); };
  document.getElementById('cancel').onclick = () => edpHome();
  // what3words: look the postcode up as it is typed, so the link already points at the venue when tapped
  const w3a = document.getElementById('w3map'), vp = document.getElementById('vp'), w3h = document.getElementById('w3hint');
  let w3pc = '';
  const w3look = async () => {
    const pc = vp.value.trim().toUpperCase();
    if (pc === w3pc) return;
    w3pc = pc; w3a.href = 'https://what3words.com/'; w3a.dataset.ok = '';
    if (pc.replace(/\s/g, '').length < 5) return;
    try {
      const r = await fetch('https://api.postcodes.io/postcodes/' + encodeURIComponent(pc));
      const j = await r.json();
      if (r.ok && j.result && pc === w3pc) { w3a.href = `https://what3words.com/${j.result.latitude},${j.result.longitude}`; w3a.dataset.ok = '1'; }
    } catch { /* link stays on the default map; the postcode is still copied */ }
  };
  vp.addEventListener('input', () => { clearTimeout(vp._t); vp._t = setTimeout(w3look, 600); });
  vp.addEventListener('change', w3look);
  w3a.onclick = () => {
    const pc = vp.value.trim().toUpperCase();
    if (!pc) { w3h.textContent = 'Tip: enter the venue postcode first and the map will open there.'; return; }
    navigator.clipboard?.writeText(pc).catch(() => {});
    w3h.textContent = w3a.dataset.ok
      ? `Map opened near ${pc} (postcode also copied). Move to the exact spot, then copy the 3 words into the box.`
      : `Postcode ${pc} copied: paste it into the what3words search box.`;
  };

  document.getElementById('findgr').onclick = async () => {
    const gm = document.getElementById('gm'), pc = document.getElementById('vp').value.trim();
    if (!pc) return say(gm, 'Enter the venue postcode first.');
    try {
      const r = await fetch('https://api.postcodes.io/postcodes/' + encodeURIComponent(pc));
      const j = await r.json();
      if (!r.ok || !j.result || j.result.eastings == null) return say(gm, 'That postcode was not found. Check it and try again.');
      document.getElementById('gr').value = gridRef(j.result.eastings, j.result.northings);
      say(gm, '');
    } catch { say(gm, 'The postcode service is not responding. You can leave the grid reference blank.'); }
  };
  document.getElementById('f').onsubmit = (ev) => {
    ev.preventDefault();
    const v = (id) => document.getElementById(id).value.trim();
    const p = {
      venue_name: v('vn'), venue_address: v('va'), venue_postcode: v('vp'), grid_ref: v('gr'), what3words: v('w3'),
      event_name: v('en'), event_type: v('et'), fishing_type: (main.querySelector('input[name="ft"]:checked') || {}).value || '', expected_13plus: v('a13'), expected_under13: v('au'),
      dates: [...datesEl.querySelectorAll('.date-row')].map((r) => ({ start: r.querySelector('.ds').value, end: r.querySelector('.de').value })).filter((d) => d.start),
      declarations: Object.fromEntries([...main.querySelectorAll('[data-decl]')].map((c) => [c.dataset.decl, c.checked])),
    };
    review(p);
  };
}

function review(p) {
  const form = document.getElementById('f'), box = document.getElementById('review');
  const yes = DECLARATIONS.every(([k]) => p.declarations[k]);
  const dl = dateList(p.dates.map((d) => ({ date_start: d.start, date_end: d.end || d.start })));
  form.hidden = true;
  box.innerHTML = `<div class="card"><h2>Check your application</h2><p>Please check the details before you send them.</p>
    <dl class="facts">
      <dt>Fishery</dt><dd>${esc(p.venue_name)}<br>${esc(p.venue_address)}, ${esc(p.venue_postcode.toUpperCase())}${p.grid_ref ? `<br>NGR ${esc(p.grid_ref)}` : ''}${p.what3words ? `<br><span style="white-space:nowrap">what3words ${esc(p.what3words)}</span>` : ''}</dd>
      <dt>Event</dt><dd>${esc(p.event_name)}${p.event_type ? ` (${esc(p.event_type)})` : ''}</dd>
      <dt>Type of fishing</dt><dd>${esc(fishingLabel(p.fishing_type))}</dd>
      <dt>Event dates</dt><dd>${dl.map(esc).join('<br>')}</dd>
      <dt>Expected anglers</dt><dd>${esc(anglersText(p.expected_13plus, p.expected_under13, p.dates.map((d) => ({ date_start: d.start, date_end: d.end || d.start }))))}</dd>
      <dt>Declarations</dt><dd>${yes ? 'All six confirmed' : 'Not all confirmed'}</dd>
    </dl><div id="m2"></div>
    <div class="actions"><button id="send">Submit application</button><button type="button" class="secondary" id="edit">Go back and edit</button></div></div>`;
  window.scrollTo(0, 0);
  document.getElementById('edit').onclick = () => { box.innerHTML = ''; form.hidden = false; window.scrollTo(0, 0); };
  const send = document.getElementById('send');
  send.onclick = () => busy(send, async () => {
    const { data: newId, error } = await sb.rpc('submit_application', { p });
    if (error) return say(document.getElementById('m2'), cleanError(error) + ' Use "Go back and edit" to change it.');
    await sb.functions.invoke('notify', { body: { application_id: newId } }).catch(() => null); // emails; never blocks the EDP
    edpHome('Thank you. Your application has been sent to your Regional Angling Development Officer. We expect your waiver to be processed within 5 working days.');
  });
}

// ---------- Approvers: queue ----------
async function queue(tab = 'todo', note = '') {
  show('<p>Loading…</p>');
  let q = sb.from('applications')
    .select('id,event_name,venue_name,status,urgent,rlw_number,region_code,submitted_at,organisations(name),application_dates(date_start,date_end)')
    .order('urgent', { ascending: false }).order('submitted_at', { ascending: true });
  if (tab === 'todo') q = q.in('status', ['submitted', 'query']);
  if (tab === 'issued') q = q.in('status', ['issued', 'revoked']);
  const { data, error } = await q;
  const items = (data || []).map((a) => `<button class="list-item" data-id="${a.id}">
      <div class="top"><b>${esc(a.event_name)}</b><span>${a.urgent && ['submitted', 'query'].includes(a.status) ? '<span class="badge urgent">Urgent</span> ' : ''}${badge(a.status)}</span></div>
      <div class="sub">${esc(a.organisations?.name)} · ${esc(a.venue_name)} · ${esc(ref.regions[a.region_code] || a.region_code)}</div>
      <div class="sub">${dateList(a.application_dates).map(esc).join('; ')}${a.rlw_number ? ` · <b>${esc(a.rlw_number)}</b>` : ''}</div></button>`).join('');
  show(`${note ? `<div class="msg ok">${esc(note)}</div>` : ''}<h2>Applications</h2>
    <div class="tabs">${[['todo', 'To decide'], ['issued', 'Issued'], ['all', 'All']].map(([k, t]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${error ? `<div class="msg error">${esc(error.message)}</div>` : ''}${items || '<div class="card">Nothing here.</div>'}`);
  main.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => queue(b.dataset.tab)));
  main.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => detail(+b.dataset.id, tab)));
}

// ---------- Approvers: one application ----------
async function detail(id, backTab) {
  show('<p>Loading…</p>');
  const { data: a, error } = await sb.from('applications')
    .select('*, organisations(name,org_type), application_dates(date_start,date_end)').eq('id', id).maybeSingle();
  if (error || !a) return show(`<div class="msg error">${esc(error?.message || 'Not found')}</div>`);
  const open = ['submitted', 'query'].includes(a.status);
  const canRevoke = a.status === 'issued' && me.profile.role !== 'rado';
  const d = a.declarations || {};
  show(`<div class="actions" style="margin:0 0 12px"><button class="small secondary" id="back">Back to the list</button></div>
    <div class="card"><div class="top" style="display:flex;justify-content:space-between;gap:8px"><h2>${esc(a.event_name)}</h2><div>${a.urgent && open ? '<span class="badge urgent">Urgent</span> ' : ''}${badge(a.status)}</div></div>
    ${a.rlw_number ? `<p class="big-number">${esc(a.rlw_number)}</p>` : ''}
    <dl class="facts">
      <dt>Organisation</dt><dd>${esc(a.organisations?.name)}${a.organisations?.org_type ? ` (${esc(a.organisations.org_type)})` : ''}</dd>
      <dt>Fishery</dt><dd>${esc(a.venue_name)}<br>${esc(a.venue_address)}, ${esc(a.venue_postcode)}${a.grid_ref ? `<br>NGR ${esc(a.grid_ref)}` : ''}${a.what3words ? `<br><span style="white-space:nowrap">what3words ${esc(a.what3words)}</span>` : ''}</dd>
      <dt>Region</dt><dd>${esc(ref.regions[a.region_code] || a.region_code)}</dd>
      <dt>Environment Agency Area</dt><dd>${esc(ref.areas[a.ea_area_id] || '')}</dd>
      <dt>Type of fishing</dt><dd>${esc(fishingLabel(a.fishing_type))}</dd>
      <dt>Event type</dt><dd>${esc(a.event_type || 'Not given')}</dd>
      <dt>Dates</dt><dd>${dateList(a.application_dates).map(esc).join('<br>')}</dd>
      <dt>Expected anglers</dt><dd>${esc(anglersText(a.expected_13plus, a.expected_under13, a.application_dates))}</dd>
      <dt>Submitted</dt><dd>${ukDate(a.submitted_at)}</dd>
      ${a.decline_reason ? `<dt>Decline reason</dt><dd>${esc(a.decline_reason)}</dd>` : ''}
      ${a.revoke_reason ? `<dt>Revoke reason</dt><dd>${esc(a.revoke_reason)}</dd>` : ''}
    </dl>
    <h3>Declarations</h3><ul style="list-style:none;padding-left:0;margin:0">${DECLARATIONS.map(([k, t]) => `<li style="display:flex;gap:8px;margin:0 0 6px"><span aria-hidden="true">${d[k] ? '✔' : '✘'}</span><span>${d[k] ? '' : '<b>Not confirmed:</b> '}${esc(t)}</span></li>`).join('')}</ul>
    <div id="m"></div>
    ${open ? `<div class="actions"><button id="approve">Approve and issue</button><button class="danger" id="decline">Decline</button></div>` : ''}
    ${a.status === 'issued' ? `<div class="actions"><button class="secondary" id="pdf">Download certificate</button>
      <a class="btn secondary" target="_blank" rel="noopener" href="check.html?n=${encodeURIComponent(a.rlw_number)}&t=${encodeURIComponent(a.verify_token)}">Open check page</a>
      ${canRevoke ? '<button class="danger" id="revoke">Revoke</button>' : ''}</div>` : ''}
    <div id="reasonBox"></div></div>`);
  const m = document.getElementById('m');
  document.getElementById('back').onclick = () => queue(backTab);
  const call = async (action, reason) => {
    const { data, error } = await sb.functions.invoke('decide', { body: { action, application_id: id, reason } });
    if (error) { say(m, await fnError(error)); return null; }
    return data;
  };
  const askReason = (label, action, btnText) => {
    document.getElementById('reasonBox').innerHTML = `<label for="reason">${label}</label><textarea id="reason" rows="3"></textarea>
      <div class="actions"><button class="danger" id="confirm">${btnText}</button></div>`;
    document.getElementById('reason').focus();
    const c = document.getElementById('confirm');
    c.onclick = () => busy(c, async () => {
      const r = document.getElementById('reason').value.trim();
      if (!r) return say(m, 'Please give a reason.');
      const res = await call(action, r);
      if (res) queue(backTab, action === 'decline' ? 'Application declined and the EDP has been told.' : `${a.rlw_number} revoked and everyone has been told.`);
    });
  };
  if (open) {
    const ap = document.getElementById('approve');
    const first = (a.application_dates ?? []).map((x) => x.date_start).sort()[0];
    ap.onclick = () => {
      if (first && first < isoPlus(0) && !ap.dataset.past) {
        ap.dataset.past = '1'; ap.textContent = 'Approve anyway';
        const w = document.createElement('div'); w.className = 'msg error';
        w.textContent = `The first event date (${ukDate(first)}) has already passed. Check the dates with the organiser, or click Approve anyway.`;
        ap.closest('.actions').before(w); return;
      }
      approveNow();
    };
    const approveNow = () => busy(ap, async () => {
      const res = await call('approve');
      if (res) queue('issued', `Issued ${res.rlw_number}. The certificate has been emailed.`);
    });
    document.getElementById('decline').onclick = () => askReason('Reason for declining (the EDP will see this)', 'decline', 'Confirm decline');
  }
  if (a.status === 'issued') {
    const pb = document.getElementById('pdf');
    pb.onclick = () => downloadPdf(a.pdf_path, pb);
    if (canRevoke) document.getElementById('revoke').onclick = () => askReason('Reason for revoking (everyone will see this)', 'revoke', 'Confirm revoke');
  }
}

sb.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') signIn(); });
boot();
