const SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const MARGIN = 1.15;
const map = L.map('map').setView([33.2562, 44.2661], 17);
L.tileLayer(SAT, { maxZoom: 19 }).addTo(map);

let data = JSON.parse(localStorage.getItem('plan') || '{"nodes":[],"segments":[]}');
let drawing = false, cur = [], line = null, lastNode = null;

function len(pts) {
  let t = 0;
  for (let i = 1; i < pts.length; i++) t += L.latLng(pts[i - 1]).distanceTo(L.latLng(pts[i]));
  return t;
}
function save() { localStorage.setItem('plan', JSON.stringify(data)); }
function showInfo() {
  const m = len(cur);
  document.getElementById('info').textContent =
    'الطول: ' + Math.round(m) + ' م (مع الهامش ' + Math.round(m * MARGIN) + ' م)';
}

function drawNode(n) {
  const mk = L.marker([n.lat, n.lon]).addTo(map).bindTooltip(n.id, { permanent: true });
  mk.on('click', () => editNode(n));
}
function drawSegment(s) {
  L.polyline(s.points, { color: s.type === 'wireless' ? 'orange' : 'lime', weight: 5 }).addTo(map);
}
data.nodes.forEach(drawNode);
data.segments.forEach(drawSegment);

map.on('click', e => {
  if (!drawing) return;
  cur.push([e.latlng.lat, e.latlng.lng]);
  if (line) map.removeLayer(line);
  line = L.polyline(cur, { color: 'lime', weight: 5 }).addTo(map);
  showInfo();
});

document.getElementById('bStart').onclick = () => { drawing = true; cur = []; if (line) { map.removeLayer(line); line = null; } showInfo(); };

document.getElementById('bNode').onclick = () => {
  if (!cur.length) { alert('ابدأ مسار وحدد نقطة أولاً'); return; }
  const p = cur[cur.length - 1];
  const n = { id: 'N' + (data.nodes.length + 1), lat: p[0], lon: p[1], cams: 0, ptz: 0, sw: '', box: true };
  if (lastNode && cur.length > 1) {
    const type = confirm('فايبر؟ (إلغاء = وايرلس)') ? 'fiber' : 'wireless';
    const seg = { from: lastNode.id, to: n.id, type: type, points: cur.slice() };
    data.segments.push(seg);
    drawSegment(seg);
  }
  data.nodes.push(n);
  drawNode(n);
  lastNode = n;
  cur = [p];
  if (line) { map.removeLayer(line); line = null; }
  save();
  editNode(n);
};

document.getElementById('bStop').onclick = () => { drawing = false; cur = []; if (line) { map.removeLayer(line); line = null; } showInfo(); };

function editNode(n) {
  const c = prompt('عدد الكاميرات العادية في ' + n.id, n.cams);
  if (c !== null) n.cams = parseInt(c) || 0;
  const p = prompt('عدد كاميرات PTZ', n.ptz);
  if (p !== null) n.ptz = parseInt(p) || 0;
  const s = prompt('السويتش: اكتب 4 أو 8 أو 16 منفذ، أو اتركه فارغاً', n.sw);
  if (s !== null) n.sw = s;
  save();
}

document.getElementById('bRep').onclick = () => {
  let fiber = 0, wl = 0;
  data.segments.forEach(s => { const m = len(s.points); if (s.type === 'fiber') fiber += m; else wl += m; });
  const cams = data.nodes.reduce((a, n) => a + n.cams, 0);
  const ptz = data.nodes.reduce((a, n) => a + n.ptz, 0);
  const sw = {};
  data.nodes.forEach(n => { if (n.sw) sw[n.sw] = (sw[n.sw] || 0) + 1; });
  let t = 'عدد العقد: ' + data.nodes.length + '\n';
  t += 'الفايبر: ' + Math.round(fiber) + ' م\n';
  t += 'الفايبر مع هامش 15%: ' + Math.round(fiber * MARGIN) + ' م\n';
  t += 'الوايرلس: ' + Math.round(wl) + ' م\n';
  t += 'كاميرات عادية: ' + cams + '\nكاميرات PTZ: ' + ptz + '\n';
  Object.keys(sw).forEach(k => t += 'سويتش ' + k + ': ' + sw[k] + '\n');
  t += 'صناديق التوزيع: ' + data.nodes.filter(n => n.box).length;
  alert(t);
};

// تحميل المنطقة الظاهرة للعمل أوفلاين
document.getElementById('bDl').onclick = async () => {
  const b = map.getBounds();
  const cache = await caches.open('tiles');
  let done = 0, total = 0;
  const jobs = [];
  for (let z = 15; z <= 19; z++) {
    const x1 = lon2x(b.getWest(), z), x2 = lon2x(b.getEast(), z);
    const y1 = lat2y(b.getNorth(), z), y2 = lat2y(b.getSouth(), z);
    for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++)
      jobs.push(SAT.replace('{z}', z).replace('{y}', y).replace('{x}', x));
  }
  total = jobs.length;
  if (!confirm('سيتم تحميل ' + total + ' قطعة. متابعة؟')) return;
  for (const u of jobs) {
    try { const r = await fetch(u); if (r.ok) await cache.put(u, r); } catch (e) {}
    done++;
    document.getElementById('info').textContent = 'تحميل ' + done + ' من ' + total;
  }
  alert('تم التحميل، تقدر تشتغل بدون إنترنت');
};
function lon2x(lon, z) { return Math.floor((lon + 180) / 360 * Math.pow(2, z)); }
function lat2y(lat, z) {
  const r = lat * Math.PI / 180;
  return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z));
}
