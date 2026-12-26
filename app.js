const $ = id => document.getElementById(id), num = id => Number($(id).value) || 0;
let rows = [], queue = [];
for (const id of ['url','key','gkey','price','kmpl','svc','svckm','lastsvc','tyrec','tyrek','beltc','beltk','brakec','brakek','otherc','otherk','goal','pass']) {
  try { $(id).value = localStorage.getItem('rh_' + id) || $(id).value; } catch {}
  $(id).addEventListener('change', () => { try { localStorage.setItem('rh_' + id, $(id).value); } catch {} render(); });
}
const now = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString();
$('date').value = now.slice(0, 10); $('time').value = now.slice(11, 16);

function calc(list, c) {
  const sum = (a, k) => a.reduce((t, r) => t + Number(r[k]), 0);
  const trips = list.filter(r => r.type === 'trip');
  const paid = sum(trips, 'km');
  const total = Math.max(paid, Number(list.filter(r => r.type === 'odo').pop()?.km || 0));
  const earn = sum(trips, 'earnings'), pass = sum(list, 'pass_cost');
  const fuel = c.kmpl > 0 ? total / c.kmpl * c.price : 0;
  const svc = total * ((c.svckm > 0 ? c.svc / c.svckm : 0) + (c.extra || 0));
  return { n: trips.length, paid, total, earn, pass, fuel, svc, net: earn - pass - fuel - svc };
}
// self-check: 100 km at 45 km/L, 450/L, service 4.80/km
console.assert(Math.round(calc([{type:'trip',km:80,earnings:3000,pass_cost:100},{type:'odo',km:100,pass_cost:0}],
  {price:450,kmpl:45,svc:12000,svckm:2500}).net) === 1420, 'calc broken');

const partsPerKm = () => ['tyre', 'belt', 'brake', 'other'].reduce((t, i) => t + (num(i + 'k') > 0 ? num(i + 'c') / num(i + 'k') : 0), 0);
const cfg = () => ({ extra: partsPerKm(), price: num('price'), kmpl: num('kmpl'), svc: num('svc'), svckm: num('svckm') });
const lastMeter = () => Math.max(0, ...rows.filter(r => r.type === 'odo').map(r => Number(r.deductions)));
function extras() {
  const c = cfg(), pk = [['Petrol', c.kmpl > 0 ? c.price / c.kmpl : 0], ['Service', c.svckm > 0 ? c.svc / c.svckm : 0], ['Other parts', c.extra]];
  $('perkm').innerHTML = [...pk, ['Total per km', pk.reduce((t, x) => t + x[1], 0)]].map(([k, v]) => `<tr><td>${k}<td>LKR ${v.toFixed(2)}`).join('');
  const last = lastMeter(), at = num('lastsvc'), left = at + num('svckm') - last;
  $('service').textContent = !at || !last ? 'Service reminder: add "Meter at last service" in Settings and save one meter reading.'
    : left > 0 ? `Next service in ${left.toFixed(0)} km` : `Service overdue by ${(-left).toFixed(0)} km`;
  if (last && !$('start').value) { $('start').value = last; $('meterline').textContent = 'Start filled from your last end reading. Change it if you rode since.'; }
  analyse();
}
function analyse() {
  const n = Number($('range').value), m = $('metric').value, today = Date.parse(now.slice(0, 10));
  const span = back => [...Array(n)].map((_, i) => new Date(today - (n - 1 - i + back) * 864e5).toISOString().slice(0, 10));
  const days = span(0), c = cfg(), stat = list => list.map(day => calc(rows.filter(r => r.date === day), c));
  const d = stat(days), old = stat(span(n)), add = (a, k) => a.reduce((t, x) => t + x[k], 0), sum = k => add(d, k);
  const max = Math.max(1, ...d.map(x => Math.abs(x[m])));
  $('bars').innerHTML = d.map((x, i) => `<i class="${x[m] < 0 ? 'neg' : ''}" style="height:${Math.abs(x[m]) / max * 100}%" title="${days[i]}: ${x[m].toFixed(0)}"></i>`).join('');
  $('total').textContent = `${$('metric').selectedOptions?.[0]?.text || ''} per day`;
  const trips = rows.filter(r => r.type === 'trip' && days.includes(r.date));
  const worked = d.filter(x => x.n).length, net = sum('net'), goal = num('goal');
  const change = k => { const p = add(old, k); return p ? `${((sum(k) - p) / Math.abs(p) * 100).toFixed(0)}% vs before` : 'no earlier data'; };
  $('kpis').innerHTML = [['Net profit', net.toFixed(0), change('net')], ['Earnings', sum('earn').toFixed(0), change('earn')], ['Trips', sum('n'), change('n')],
    ['Net per working day', worked ? (net / worked).toFixed(0) : '-', `${worked} days worked`], ['Net per km', sum('total') ? (net / sum('total')).toFixed(1) : '-', `${sum('total').toFixed(0)} km`],
    ['30 days at this pace', worked ? (net / n * 30).toFixed(0) : '-', 'estimate']].map(([t, v, x]) => `<div>${t}<b>${v}</b>${x}</div>`).join('');
  const costs = [['Pass', sum('pass'), '#FFC21F'], ['Petrol', sum('fuel'), '#b3261e'], ['Service', sum('svc'), '#1E2A32'], ['Kept', Math.max(0, net), '#0F5C4A']];
  const all = costs.reduce((t, x) => t + x[1], 0); let at = 0;
  $('donut').style.background = all ? `conic-gradient(${costs.map(([, v, col]) => `${col} ${at}% ${at += v / all * 100}%`).join(',')})` : '#e6f0ec';
  $('key2').innerHTML = costs.map(([t, v, col]) => `<span style="color:${col}">● ${t} ${v.toFixed(0)}</span>`).join('');
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const wd = names.map((name, i) => { const x = d.filter((v, j) => v.n && new Date(days[j]).getUTCDay() === i); return [name, x.length ? add(x, 'earn') / x.length : 0]; });
  const top = Math.max(1, ...wd.map(x => x[1]));
  $('week').innerHTML = wd.map(([name, v]) => `<div class="row">${name}<span><i style="width:${v / top * 100}%"></i></span>${v.toFixed(0)}</div>`).join('');
  const hr = Array(24).fill(0); trips.forEach(r => hr[Number(r.time.slice(0, 2))] += Number(r.earnings));
  const peak = Math.max(1, ...hr), h = hr.indexOf(Math.max(...hr));
  $('heat').innerHTML = hr.map((v, i) => `<span title="LKR ${v.toFixed(0)}" style="background:rgba(15,122,85,${.08 + v / peak * .92});color:${v / peak > .5 ? '#fff' : 'var(--ink)'}">${i}</span>`).join('');
  const by = app => trips.filter(r => r.app === app), earn = a => a.reduce((t, r) => t + Number(r.earnings), 0), km = a => a.reduce((t, r) => t + Number(r.km), 0);
  $('stats').innerHTML = ['Uber', 'PickMe'].map(a => `<tr><td>${a}: ${by(a).length} trips<td>LKR ${earn(by(a)).toFixed(0)}, ${km(by(a)) ? (earn(by(a)) / km(by(a))).toFixed(1) : '-'} per km`).join('');
  const tips = [];
  if (trips.length) tips.push(`Your strongest hour starts at ${h}:00.`);
  const empty = sum('total') ? (sum('total') - sum('paid')) / sum('total') * 100 : 0;
  if (empty) tips.push(`${empty.toFixed(0)}% of your km were empty.`);
  if (goal) tips.push(`You reached your target on ${d.filter(x => x.n && x.net >= goal).length} of ${worked} working days.`);
  if (trips.length && trips.length < 20) tips.push('Fewer than 20 trips so far, so treat patterns with care.');
  $('tips').innerHTML = (tips.length ? tips : ['Save some trips to see insights.']).map(t => `<li>${t}</li>`).join('');
}
let map, path, me, here, watch, points = [], routeKm = 0;
function initMap() {
  if (!window.L) { $('route').textContent = 'Map did not load. Check your internet and reopen the app.'; return; }
  if (map) return map.invalidateSize();
  map = L.map('map').setView([7.87, 80.77], 7);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors', maxZoom: 19 }).addTo(map);
  path = L.layerGroup().addTo(map);
  map.on('click', e => {
    if (points.length === 2) clearPath();
    points.push(e.latlng);
    L.circleMarker(e.latlng, { radius: 8, color: points.length === 1 ? '#0F5C4A' : '#b3261e' }).addTo(path);
    if (points.length === 2) route();
  });
}
function clearPath() { points = []; routeKm = 0; path?.clearLayers(); $('route').textContent = 'Tap the map for pickup, then tap again for drop.'; }
async function route() {
  const stops = here ? [here, ...points] : points;
  $('route').textContent = 'Finding the road…';
  try {
    // shortcut: free OSRM demo server with car routing; use a paid or own router if it gets slow or blocked
    const r = (await (await fetch(`https://router.project-osrm.org/route/v1/driving/${stops.map(p => p.lng + ',' + p.lat).join(';')}?overview=full&geometries=geojson`)).json()).routes[0];
    L.geoJSON(r.geometry, { style: { color: '#0F5C4A', weight: 5 } }).addTo(path);
    routeKm = r.distance / 1000; verdict();
  } catch { $('route').textContent = 'No road found. Clear and try again.'; }
}
function verdict() {
  if (!routeKm) return;
  const c = cfg(), cost = routeKm * ((c.kmpl ? c.price / c.kmpl : 0) + (c.svckm ? c.svc / c.svckm : 0) + c.extra);
  const [, fee, cap] = $('pass').value.split('|'), offer = num('offer'), share = +cap ? offer * fee / cap : 0;
  $('route').textContent = `${routeKm.toFixed(1)} km${here ? ' including the ride to pickup' : ' (pickup to drop only)'}. Petrol and wear LKR ${cost.toFixed(0)}.`
    + (offer ? ` You keep LKR ${(offer - cost - share).toFixed(0)}, or ${((offer - cost - share) / routeKm).toFixed(0)} per km.` : ' Enter the offer to see what you keep.');
}
$('offer').oninput = verdict;
$('range').onchange = $('metric').onchange = analyse;
$('bCsv').onclick = () => {
  if (!rows.length) return $('msg').textContent = 'No data to download yet.';
  const cols = Object.keys(rows[0]), link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([[cols, ...rows.map(r => cols.map(k => r[k]))].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
  link.download = 'rider-data.csv'; link.click();
};
$('bClear').onclick = clearPath;
$('bLive').onclick = () => {
  if (watch != null || !map) return me && map.setView(here, 15);
  watch = navigator.geolocation.watchPosition(p => {
    here = L.latLng(p.coords.latitude, p.coords.longitude);
    addTrail(p.coords);
    if (me) me.setLatLng(here); else { me = L.circleMarker(here, { radius: 9, color: '#1667d9', fillOpacity: .9 }).addTo(map); map.setView(here, 15); }
  }, () => { $('route').textContent = 'Allow location access to see where you are.'; navigator.geolocation.clearWatch(watch); watch = null; }, { enableHighAccuracy: true });
  navigator.wakeLock?.request('screen').catch(() => {});
};
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const today = now.slice(0, 10);
let trail = store('rh_trail')?.date === today ? store('rh_trail') : { date: today, km: 0, pts: [] }, line;
function showTrail() {
  if (trail.pts.length) $('trail').textContent = `${trail.km.toFixed(2)} km recorded while this screen was open.`;
  if (map) (line ||= L.polyline([], { color: '#1667d9', weight: 4 }).addTo(map)).setLatLngs(trail.pts);
}
function addTrail(c) {
  if (c.accuracy > 40) return; // weak GPS would draw false distance
  const p = [c.latitude, c.longitude], last = trail.pts.at(-1);
  const m = last ? L.latLng(last).distanceTo(p) : 0;
  if (last && m < 20) return;
  // shortcut: a gap over 500 m (app was closed) is drawn but not counted
  if (m < 500) trail.km += m / 1000;
  trail.pts.push(p); store('rh_trail', trail); showTrail();
}
// hire history
function showHist() {
  const list = store('rh_hires') || [];
  $('hist').innerHTML = list.length ? '' : 'No saved hires yet.';
  list.forEach(h => {
    const b = document.createElement('button');
    b.textContent = `${h.at}: ${h.km.toFixed(1)} km, offer ${h.offer || '-'}`;
    b.onclick = () => { if (!map) return; clearPath(); $('offer').value = h.offer || ''; setPoints(h.pts.map(p => L.latLng(p))); scrollTo(0, 0); };
    $('hist').append(b);
  });
}
function setPoints(list) {
  clearPath();
  points = list;
  list.forEach((p, i) => L.circleMarker(p, { radius: 8, color: i ? '#b3261e' : '#0F5C4A' }).addTo(path));
  map.fitBounds(L.latLngBounds(list), { padding: [30, 30], maxZoom: 15 });
  route();
}
$('bKeep').onclick = () => {
  if (!routeKm) return $('msg').textContent = 'Choose pickup and drop first.';
  const at = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  store('rh_hires', [{ at, km: routeKm, offer: num('offer'), pts: points.map(p => [p.lat, p.lng]) }, ...(store('rh_hires') || [])].slice(0, 30));
  showHist(); $('msg').textContent = 'Hire saved';
};
async function find(place) {
  const r = await (await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=lk&q=${encodeURIComponent(place)}`)).json();
  return r[0] && L.latLng(Number(r[0].lat), Number(r[0].lon));
}
$('hfile').onchange = () => run(async () => {
  const file = $('hfile').files[0];
  if (!file) return;
  $('hfile').value = '';
  initMap();
  const [h] = await scan(file.type, await read64(file), 'Sri Lankan ride-hailing hire offer screenshot (Uber or PickMe, English or Sinhala). ' +
    'Return a JSON array with one object: {"offer":0,"pickup":"","drop":""}. offer is the LKR amount shown to the rider. Use null if not visible; never guess.');
  clearPath();
  $('offer').value = h?.offer ?? '';
  if (!map || !h?.pickup || !h?.drop) { $('msg').textContent = 'Offer read. Tap pickup and drop on the map.'; return; }
  const a = await find(h.pickup);
  await new Promise(ok => setTimeout(ok, 1100)); // Nominatim allows 1 request a second
  const b = await find(h.drop);
  if (!a || !b) { $('msg').textContent = `Could not place "${a ? h.drop : h.pickup}". Tap both points on the map.`; return; }
  setPoints([a, b]);
  $('msg').textContent = `Check the pins: ${h.pickup} to ${h.drop}`;
});
showHist();
let shown = 0, frame;
function countUp(to) {
  const show = v => $('net').textContent = 'LKR ' + v.toFixed(2);
  if (!window.requestAnimationFrame || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return show(shown = to);
  cancelAnimationFrame(frame);
  const from = shown, start = performance.now();
  const step = t => { const p = Math.max(0, Math.min(1, (t - start) / 600)); show(shown = from + (to - from) * p); if (p < 1) frame = requestAnimationFrame(step); };
  frame = requestAnimationFrame(step);
}
function render() {
  extras();
  const missing = [['gkey', 'Gemini API key (to scan)'], ['url', 'Apps Script URL (to save)'], ['key', 'App key (to save)']].filter(([id]) => !$(id).value.trim());
  $('todo').hidden = !missing.length;
  $('todotext').textContent = 'Still needed: ' + missing.map(m => m[1]).join(', ');
  const c = { price: num('price'), kmpl: num('kmpl'), svc: num('svc'), svckm: num('svckm') };
  const s = calc(rows.filter(r => r.date === $('date').value), c), f = v => v.toFixed(2);
  const [id, , cap] = $('pass').value.split('|');
  const used = rows.filter(r => r.type === 'trip' && r.pass === id).reduce((t, r) => t + Number(r.earnings), 0);
  const bad = s.net < 0;
  $('day').textContent = $('date').value;
  countUp(s.net);
  const goal = num('goal');
  $('goalline').textContent = !goal ? 'Set a daily target in Stats.' : s.net >= goal ? 'Daily target reached 🎉' : `LKR ${(goal - s.net).toFixed(0)} to today's target`;
  $('goalbar').value = goal ? Math.max(0, Math.min(1, s.net / goal)) : 0;
  $('net').style.color = bad ? 'var(--stop)' : '';
  $('paidbar').style.width = (s.total ? s.paid / s.total * 100 : 0) + '%';
  $('kmline').textContent = `Paid ${f(s.paid)} km (green), empty ${f(s.total - s.paid)} km, total ${f(s.total)} km`;
  $('sum').innerHTML = [['Trips', s.n], ['Earnings', f(s.earn)], ['Pass', f(s.pass)], ['Petrol', f(s.fuel)], ['Service and wear', f(s.svc)]]
    .map(([k, v]) => `<tr><td>${k}<td>${v}`).join('');
  $('passline').textContent = +cap ? `Pass used (estimate): ${f(used % cap)} of ${cap}` : '';
  $('passbar').hidden = !+cap;
  $('passbar').value = +cap ? (used % cap) / cap : 0;
}
// shortcut: start reading is kept on this phone only until the end reading is saved
function meter() {
  const a = num('start'), b = num('end');
  try { localStorage.setItem('rh_meter', JSON.stringify({ start: $('start').value, date: $('date').value })); } catch {}
  $('meterline').textContent = !a ? 'Enter the start reading before your first ride.'
    : !b ? 'Start noted. Add the end reading after your last ride.'
    : b > a ? `${(b - a).toFixed(1)} km ridden` : 'End must be higher than start.';
}
async function api(body) {
  if (!$('url').value.trim() || !$('key').value) throw new Error('First add the /exec URL and app key in Settings.');
  const res = await fetch($('url').value.trim(), { method: 'POST', body: JSON.stringify({ ...body, key: $('key').value }) });
  const d = await res.json();
  if (!d.ok) throw new Error(d.error);
  return d;
}
async function scan(mime, image, ask) {
  const key = $('gkey').value.trim();
  if (!key) throw new Error('Add your Gemini API key in Settings first.');
  const prompt = 'Sri Lankan rider app screenshot (Uber or PickMe, English or Sinhala). Return a JSON array, one object per trip: ' +
    '{"app":"Uber|PickMe","date":"YYYY-MM-DD","time":"HH:MM (24h)","km":0,"gross":0,"deductions":0,"earnings":0}. ' +
    'deductions is positive and includes app fee. earnings is the rider net. Year is ' + new Date().getFullYear() +
    ' if not shown. Use null for anything not visible; never guess.';
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ parts: [{ text: ask || prompt }, { inline_data: { mime_type: mime, data: image } }] }],
      generationConfig: { responseMimeType: 'application/json' } })
  });
  if (res.status === 429) throw new Error('Gemini limit reached. Wait a minute and try again.');
  if ([400, 401, 403].includes(res.status)) throw new Error('Gemini refused the key. Create a new key in AI Studio and paste it in Settings.');
  if (!res.ok) throw new Error(`Scan failed (${res.status}). Check the Gemini key in Settings.`);
  const text = (await res.json()).candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Could not read that picture. Try a clearer screenshot.');
  return [].concat(JSON.parse(text));
}
const read64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(file); });
async function run(fn) {
  const buttons = document.querySelectorAll('button:not([data-t])');
  buttons.forEach(b => b.disabled = true); $('msg').textContent = 'Working…';
  try { await fn(); } catch (e) { $('msg').textContent = e.message; }
  buttons.forEach(b => b.disabled = false);
}
function fill(t) {
  for (const k of ['app','date','time','km','gross','deductions','earnings']) if (t[k] != null) $(k).value = t[k];
  for (const k of ['km','gross','deductions','earnings']) if (t[k] == null) $(k).value = '';
  if (t.app === 'PickMe') $('pass').value = 'none|0|0';
  else if ($('pass').value === 'none|0|0') { try { $('pass').value = localStorage.getItem('rh_pass') || 'u4200|410|4200'; } catch {} }
  render();
}
async function save(type) {
  const [id, fee, cap] = $('pass').value.split('|');
  const earnings = num('earnings');
  const row = { type, app: $('app').value, date: $('date').value, time: $('time').value, pass: id, pass_cost: 0 };
  if (type === 'trip') {
    if (!num('km') || !earnings) throw new Error('Distance and earnings needed');
    Object.assign(row, { km: num('km'), gross: num('gross'), deductions: num('deductions'), earnings, pass_cost: +cap ? earnings * fee / cap : 0 });
  } else if (type === 'pass') {
    if (+cap || !+fee) throw new Error('Only for 24/72 hr passes. Earnings passes are charged per trip.');
    row.pass_cost = +fee;
  } else {
    const start = num('start'), end = num('end');
    if (!start || end <= start) throw new Error('Enter both readings. End must be higher than start.');
    // odo rows reuse the gross/deductions columns for start/end, so the Sheet needs no new columns
    Object.assign(row, { km: end - start, gross: start, deductions: end });
  }
  rows = (await api({ action: 'save', row })).rows;
  $('msg').textContent = 'Saved';
  navigator.vibrate?.(60);
  if (type === 'odo') { $('start').value = $('end').value = ''; meter(); }
  if (type === 'trip' && queue.length) { fill(queue.shift()); $('msg').textContent = 'Saved. Check the next trip.'; }
  render();
}
$('bTrip').onclick = () => run(() => save('trip'));
$('bPass').onclick = () => run(() => save('pass'));
$('bOdo').onclick = () => run(() => save('odo'));
$('date').onchange = render;
document.querySelectorAll('button[data-t]').forEach(b => b.onclick = () => {
  document.querySelectorAll('section').forEach(x => x.classList.toggle('on', x.id === b.dataset.t));
  document.querySelectorAll('nav button').forEach(x => x.toggleAttribute('aria-current', x.dataset.t === b.dataset.t));
  $('msg').textContent = ''; scrollTo(0, 0);
  if (b.dataset.t === 'tMap') { initMap(); showTrail(); }
});
$('start').oninput = $('end').oninput = meter;
try { const m = JSON.parse(localStorage.getItem('rh_meter')); if (m?.start) { $('start').value = m.start; $('date').value = m.date; meter(); } } catch {}
$('file').onchange = () => run(async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  const data = await read64(file);
  $('preview').src = URL.createObjectURL(file); $('preview').hidden = false;
  queue = await scan(file.type, data);
  if (!queue.length) throw new Error('No trip found');
  fill(queue.shift());
  $('msg').textContent = `Check the fields, then save. ${queue.length} more after this.`;
});
render();
if ($('url').value) run(async () => { rows = (await api({ action: 'list' })).rows; $('msg').textContent = ''; render(); });
