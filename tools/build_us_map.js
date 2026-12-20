// Usage: npm i us-atlas@3 topojson-client@3 && node tools/build_us_map.js > us.json, then store it as "usa" in docs/app/data/maps.json (and the app copy Sources/Resources/maps.json).
// US states for the Votum map: Census cartographic boundaries 2017 via us-atlas (Albers USA, Alaska and Hawaii inset).
const topo = require('us-atlas/states-albers-10m.json');
const { feature } = require('topojson-client');
const FIPS = {"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"};
const W = 975, H = 610, TOL = 0.9; // tolerance in source pixels
function dp(pts, tol) { // Douglas–Peucker
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let best = -1, bi = -1;
    const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) { const d = (dx || dy) ? Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L : Math.hypot(pts[i][0] - x1, pts[i][1] - y1); if (d > best) { best = d; bi = i; } }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const fc = feature(topo, topo.objects.states);
const regions = [];
for (const f of fc.features) {
  const id = FIPS[f.id]; if (!id) continue;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const paths = [];
  for (const poly of polys) { const ring = dp(poly[0], TOL); if (ring.length < 4) continue; paths.push(ring.flatMap(([x, y]) => [+(x / W).toFixed(4), +(y / W).toFixed(4)])); }
  regions.push({ id, paths });
}
regions.sort((a, b) => a.id.localeCompare(b.id));
process.stdout.write(JSON.stringify({ width: 1, height: +(H / W).toFixed(4), regions }));
