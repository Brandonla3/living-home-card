// Dogs and cats that wander the house. What they look like comes from `dogs` in the house settings.
// For each one: rooms = ids of the only rooms it stops in (it may walk through others), lazy = how many times longer it rests.

// Where a dog can stand, on a grid of half-foot squares: inside a room, clear of walls and furniture, and reachable through the doors.
// blocks: furniture on the floor as [x0,z0,x1,z1] in feet. skip: ids of rooms to stay out of.
export function walkway({ rooms, walls }, blocks = [], skip = []) {
  const C = .5, WALL = .75, SIDE = .5, pts = rooms.flatMap(r => r.pts), X = Math.min(...pts.map(p => p[0])), Z = Math.min(...pts.map(p => p[1]))
  const nx = Math.ceil((Math.max(...pts.map(p => p[0])) - X) / C), nz = Math.ceil((Math.max(...pts.map(p => p[1])) - Z) / C), n = nx * nz
  const has = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [d, e] = pts[j]; if ((b > z) !== (e > z) && x < (d - a) * (z - b) / (e - b) + a) c = !c } return c }
  const solid = [], doors = []
  for (const [x1, z1, x2, z2, op] of walls) { const L = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / L, uz = (z2 - z1) / L, add = (a, b) => b - a > .05 && solid.push([x1 + ux * a, z1 + uz * a, x1 + ux * b, z1 + uz * b]); let p = 0
    for (const [a, w, k] of [...op].sort((a, b) => a[0] - b[0])) if (k === 'd') { add(p, a); p = a + w; doors.push([x1 + ux * (a + w / 2), z1 + uz * (a + w / 2)]) } add(p, L) }
  const near = ([x1, z1, x2, z2], x, z) => { const dx = x2 - x1, dz = z2 - z1, t = Math.min(1, Math.max(0, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - x1 - dx * t, z - z1 - dz * t) }
  const ok = new Uint8Array(n), at = i => [X + (i % nx + .5) * C, Z + (Math.floor(i / nx) + .5) * C], open = rooms.filter(r => !skip.includes(r.id))
  const cell = (x, z) => { const a = Math.floor((x - X) / C), b = Math.floor((z - Z) / C); return a < 0 || b < 0 || a >= nx || b >= nz ? -1 : b * nx + a }
  for (let i = 0; i < n; i++) { const [x, z] = at(i); ok[i] = +(open.some(r => has(r.pts, x, z)) && !solid.some(s => near(s, x, z) < WALL) && !blocks.some(b => x > b[0] - SIDE && x < b[2] + SIDE && z > b[1] - SIDE && z < b[3] + SIDE)) }
  const around = i => { const a = i % nx, b = Math.floor(i / nx), out = [], can = (p, q) => p >= 0 && q >= 0 && p < nx && q < nz && ok[q * nx + p]
    for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) if ((p || q) && can(a + p, b + q) && can(a + p, b) && can(a, b + q)) out.push([(b + q) * nx + a + p, p && q ? 1.414 : 1]); return out }
  // keep only the largest connected area, so no dog starts where it could never leave
  const part = new Int32Array(n); let best = 0, most = 0
  for (let i = 0, id = 0; i < n; i++) if (ok[i] && !part[i]) { const q = [i]; part[i] = ++id; for (let k = 0; k < q.length; k++) for (const [j] of around(q[k])) if (!part[j]) { part[j] = id; q.push(j) } if (q.length > most) { most = q.length; best = id } }
  for (let i = 0; i < n; i++) if (part[i] !== best) ok[i] = 0
  const roomOf = (x, z) => rooms.find(r => has(r.pts, x, z))?.id
  const spots = []; for (let i = 0; i < n; i++) if (ok[i]) { const [x, z] = at(i); if (doors.every(d => Math.hypot(d[0] - x, d[1] - z) > 2.6) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => ok[cell(x + a, z + b)])) spots.push([x, z, roomOf(x, z)]) }
  const free = (x, z) => { const i = cell(x, z); return i >= 0 && !!ok[i] }
  const clear = (a, b, shut) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.ceil(d / .05); for (let i = 1; i <= k; i++) { const x = a[0] + (b[0] - a[0]) * i / k, z = a[1] + (b[1] - a[1]) * i / k; if (!free(x, z) || shut(x, z)) return false } return true }
  // Shortest way from a to b, or null. avoid: places other dogs are resting
  function route(a, b, avoid = []) {
    const s = cell(...a), g = cell(...b), shut = (x, z) => avoid.some(p => Math.hypot(p[0] - x, p[1] - z) < 1.7 && Math.hypot(p[0] - a[0], p[1] - a[1]) > 1.8); if (s < 0 || g < 0 || !ok[g]) return null
    const cost = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), rows = [[s]]; cost[s] = 0
    for (let d = 0; d < rows.length; d++) for (const i of rows[d] || []) { if (Math.floor(cost[i]) !== d) continue; if (i === g) { d = 1e9; break }
      for (const [j, c] of around(i)) if (cost[i] + c < cost[j] && !shut(...at(j))) { cost[j] = cost[i] + c; from[j] = i; (rows[Math.floor(cost[j])] ??= []).push(j) } }
    if (cost[g] === Infinity) return null
    const all = []; for (let i = g; i !== s; i = from[i]) all.unshift(at(i))
    const out = []; let p = a; for (let i = 0; i < all.length;) { let j = all.length - 1; while (j > i && !clear(p, all[j], shut)) j--; out.push(p = all[j]); i = j + 1 } return out }
  // the closest place to stand next to x,z, or null when it is more than 5 feet away
  const beside = (x, z) => { let p = null, d = 5; for (let i = 0; i < n; i++) if (ok[i]) { const q = at(i), e = Math.hypot(q[0] - x, q[1] - z); if (e < d) { d = e; p = q } } return p }
  return { free, spots, route, beside, roomOf }
}

// One dog, about 60 cm at the shoulder at size 1, looking along +z
export function buildDog(T, look) {
  const L = { size: 1, coat: '#6b4a32', ears: 'flop', earSize: 1, fluff: 0, tail: .3, slim: 1, eyes: ['#5a3418', '#5a3418'], ...(look.kind === 'cat' ? { ears: 'cat', earSize: .85, earTilt: .38, snout: .1, snoutWidth: .043, muzzleFrom: .12, poise: .55, slim: .8, tail: .44, nose: '#b9787a', eyes: ['#a9b84a', '#a9b84a'] } : {}), ...look }, tone = c => new T.Color(c), base = tone(L.coat)
  const ink = tone('#141214'), pink = tone('#c98a86'), c = k => L[k] && tone(L[k]), [chest, legs, muzzle, blaze, tan, patch, ticks, ear, belly, back] = ['chest', 'legs', 'muzzle', 'blaze', 'tan', 'patch', 'ticks', 'ear', 'belly', 'back'].map(c), stripe = c('stripes'), U = L.poise ?? 1, W = L.slim
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + (L.seed || 1) * 13.7) * 43758.5; return s - Math.floor(s) }
  const noise = (x, y, z) => { const a = Math.floor(x), b = Math.floor(y), d = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - a), v = s(y - b), w = s(z - d), m = (p, q, t) => p + (q - p) * t
    const e = (j, k) => m(hash(a, b + j, d + k), hash(a + 1, b + j, d + k), u); return m(m(e(0, 0), e(1, 0), v), m(e(0, 1), e(1, 1), v), w) }
  const fleck = (o, x, y, z) => { if (ticks && noise(x * 60, y * 60, z * 60) > .66) o.lerp(ticks, .75); return o }
  const spots = (o, x, y, z) => { if (patch && noise(x * 7, y * 7 + 3, z * 7) + noise(x * 19, y * 19, z * 19) * .28 > (L.patches ?? .72)) o.copy(patch); return o }
  const bars = (o, v, x, y, z) => { if (stripe && Math.sin(v + noise(x * 16, y * 16, z * 16) * 2.2) > .25) o.lerp(stripe, .85) } // tabby stripes along v
  const paint = (g, fn) => { const p = g.attributes.position, a = new Float32Array(p.count * 3), o = new T.Color(); for (let i = 0; i < p.count; i++) { o.copy(base); const r = fn(o, p.getX(i), p.getY(i), p.getZ(i)); (r?.isColor ? r : o).toArray(a, i * 3) } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g }
  const flat = (g, col) => paint(g, () => col)
  const join = list => { const g = new T.BufferGeometry(), idx = []; let n = 0; for (const p of list) { for (const i of p.index.array) idx.push(i + n); n += p.attributes.position.count }
    for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(n * 3); let at = 0; for (const p of list) { a.set(p.attributes[k].array, at); at += p.attributes[k].array.length } g.setAttribute(k, new T.BufferAttribute(a, 3)) } g.setIndex(idx); return g }
  // One smooth skin over several rounded pieces [from, to, radius at each end], by walking in from outside
  const skin = (o, bones, w, h, fur = 0) => { const g = new T.SphereGeometry(1, w, h), p = g.attributes.position, k = .045
    const depth = (x, y, z) => { let s = 0; for (const [a, b, r, q] of bones) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / n)); s += Math.exp(-(Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - r - (q - r) * t) / k * 2) } return -Math.log(s) * k / 2 }
    for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], q = t => depth(o[0] + v[0] * t, o[1] + v[1] * t, o[2] + v[2] * t); let t = .7; while (t > .01 && q(t) > 0) t -= .02; let a = t, b = t + .02; for (let j = 0; j < 6; j++) { const m = (a + b) / 2; q(m) > 0 ? b = m : a = m }
      if (fur) a *= 1 + fur * (noise(v[0] * 9, v[1] * 9, v[2] * 9) - .4); p.setXYZ(i, o[0] + v[0] * a, o[1] + v[1] * a, o[2] + v[2] * a) }
    g.computeVertexNormals(); return g }
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), g = new T.Group(), body = new T.Group(), head = new T.Group(), F = L.fluff, HIP = [0, .42, -.24]
  // a little light of their own, so dark coats still show in a dark house
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * .28 + .018;') }
  const put = (geo, to, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o }
  g.scale.setScalar(L.size); g.add(body); body.position.set(...HIP)
  // body, measured from the hips
  const trunk = paint(skin([0, .06, .22], [[[0, .06, .42], [0, .05, .3], .125 * W + F * .03, .15 * W + F * .03], [[0, .055, .3], [0, .085, 0], .135 * W + F * .025, .115 * W + F * .03], [[0, .08, .02], [0, .06, -.03], .12 * W + F * .02, .12 * W + F * .03], [[0, .12, .45], [0, .12 + .17 * U, .52 + .08 * U], .09 * W + F * .03, .07 * W + F * .02]], 36, 24, F * .1), (o, x, y, z) => {
    if (back && y > .1 && z < .45) o.copy(back); spots(o, x, y, z); if (y > -.03) bars(o, z * 62, x, y, z)
    if (belly && y < -.02 + noise(x * 12, 1, z * 12) * .04) o.copy(belly)
    if (chest && z > .4 && Math.abs(x) < .085 + noise(x * 14, y * 14, 5) * .04 && y < (L.neck ? .13 : .3 - (z - .4) * .2)) fleck(o.copy(chest), x, y, z)
    if (L.neck && y > .1 && z > .4) o.copy(tone(L.neck))
    if (L.ruff && z > .43 && z < .56 && y > .08) o.copy(tone(L.ruff)) })
  const trunkParts = [trunk]; if (L.collar) trunkParts.push(flat(new T.TorusGeometry(.083 + F * .03, .013, 8, 24).rotateX(Math.PI / 2 - .72).translate(0, .235, .555), tone(L.collar)))
  put(join(trunkParts), body, 0, 0, 0)
  // head. snout: how far the muzzle reaches, snoutWidth: how round its end is
  const SZ = L.snout ?? .2, SR = L.snoutWidth ?? .037
  head.scale.setScalar(L.head ?? 1.3); head.position.set(0, .12 + .18 * U, .54 + .08 * U); body.add(head)
  const face = paint(skin([0, .03, .05], [[[0, .035, .02], [0, .03, .05], .092, .085], [[0, -.002, .08], [0, -.012, SZ], .056, SR], [[-.04, 0, .03], [.04, 0, .03], .06, .06]], 40, 28, F * .04), (o, x, y, z) => {
    const ax = Math.abs(x); if (y > .05) bars(o, ax * 170 + 1.2, x, y, z); else if (ax > .05) bars(o, y * 150, x, y, z); L.headCoat ? o.set(L.headCoat) : patch && spots(o, x + 3, y, z)
    if (tan && ((ax > .03 && y < .028 && z < .17) || Math.hypot(ax - .036, y - .088, z - .098) < .021)) o.copy(tan)
    if (blaze && ax < (L.blazeWidth ?? .018) + Math.max(0, z - .1) * .22 && z > -.01) o.copy(blaze)
    if (muzzle && z > (L.muzzleFrom ?? .135) - noise(x * 30, y * 30, 2) * .02 - (y < 0 ? .03 : 0)) fleck(o.copy(muzzle), x, y, z)
    if (chest && !L.neck && y < -.045 && z < .12) o.copy(chest)
    if (z > .12 && y < -.026 && y > -.034 && ax < .04) o.lerp(ink, .8) })
  const bits = [face, flat(new T.SphereGeometry(.021, 14, 10).scale(1.15, .85, .8).translate(0, .012 + (SR - .037) * .5, SZ + SR - .002), L.nose ? tone(L.nose) : ink)]
  for (const s of [-1, 1]) { bits.push(flat(new T.SphereGeometry(.0205, 10, 7).translate(s * .042, .055, .11), ink), flat(new T.SphereGeometry(.0165, 10, 7).translate(s * .0435, .056, .1175), tone(L.eyes[s < 0 ? 1 : 0])), flat(new T.SphereGeometry(.0098, 8, 6).translate(s * .045, .057, .1262), ink), flat(new T.SphereGeometry(.0035, 6, 5).translate(s * .042, .063, .1345), tone('#ffffff')))
    const e = L.earSize, inner = (o, x, y, z) => { o.copy(ear || base); if (z > .006 && L.ears !== 'flop') o.lerp(pink, .55) }
    if (L.ears === 'flop') { const a = new T.SphereGeometry(1, 16, 14).scale(.02 + F * .008, .068 * e, .042 * e), p = a.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + s * (.018 - y * y * 5)) } a.computeVertexNormals(); bits.push(paint(a, inner).rotateZ(s * .3).translate(s * .088, .058, .012)) }
    else { const h = .13 * e, fold = { fold: .6, cat: 1 }[L.ears] || .85, a = new T.CylinderGeometry(.005, .042 * Math.sqrt(e), h, 12, 9).translate(0, h / 2, 0).scale(1, 1, .36), p = a.attributes.position; paint(a, inner)
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y / h, d = Math.max(0, y - h * fold); p.setX(i, p.getX(i) * (1 + Math.sin(k * 3.1) * .35)); p.setY(i, y - d * 1.15); p.setZ(i, p.getZ(i) + d * .95) } a.computeVertexNormals(); bits.push(a.rotateZ(-s * (L.earTilt ?? .45)).translate(s * .054, .092, .015)) } }
  if (L.tongue) bits.push(flat(new T.SphereGeometry(1, 12, 10).scale(.019, .007, .04).rotateX(.5).translate(0, -.055, .185), tone('#d9707c')), flat(new T.SphereGeometry(1, 14, 10).scale(.03, .014, .055).rotateX(.22).translate(0, -.058, .145), muzzle || base))
  put(join(bits), head, 0, 0, 0)
  // legs, front pair first
  const leg = (x, z, rear) => { const paint_ = q => paint(q, (o, a, y, b) => { if (rear) spots(o, a + x, y, b + z); bars(o, y * 75, a + x, y, b + z); const cut = (rear ? L.rearSock : L.sock) ?? L.sock ?? .3; if (legs && y < -.42 + cut + noise(a * 25 + x * 50, y * 9, b * 25) * .05) fleck(o.copy(legs), a + x, y, b) })
    const t = [paint_(new T.CylinderGeometry(rear ? .05 : .046, .027, .37, 10, 9).translate(0, -.195, 0)), paint_(new T.SphereGeometry(1, 10, 7).scale(.036, .026, .05).translate(0, -.392, .016)), paint_(new T.SphereGeometry(1, 12, 9).scale(.056 + F * .012, rear ? .125 : .1, rear ? .09 : .07).translate(0, rear ? -.02 : 0, rear ? .012 : 0))]
    const o = put(join(t), body, x * W, 0, z); o.scale.set(W, 1, W); return o }
  const feet = [leg(-.075, .42), leg(.075, .42), leg(-.08, .01, 1), leg(.08, .01, 1)]
  const tg = new T.CylinderGeometry(.008 + F * .014, .024 + F * .02, L.tail, 10, 10).translate(0, L.tail / 2, 0), tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) { const k = tp.getY(i) / L.tail, s = 1 + F * 1.6 * Math.sin(k * 3); tp.setX(i, tp.getX(i) * s); tp.setZ(i, tp.getZ(i) * s + k * k * .09) } tg.computeVertexNormals()
  const tail = put(paint(tg, (o, x, y, z) => { spots(o, x, y, z + 5); bars(o, y * 70, x, y, z); if (L.tailTip && y > L.tail * .72) o.copy(tone(L.tailTip)) }), body, 0, .13, -.12); tail.rotation.order = 'YXZ'
  // Pose: walk, sit and lie are 0 to 1
  const pose = ({ walk = 0, sit = 0, lie = 0, step = 0, t = 0, nod = 0, turn = 0, wag = 1 }) => { const up = 1 - sit - lie, a = Math.sin(step) * .52 * walk, b = -a, tip = -.62 * sit
    body.position.y = .42 - .285 * sit - .3 * lie + Math.abs(Math.cos(step)) * .014 * walk; body.rotation.x = tip
    feet[0].rotation.x = a - tip - 1.48 * lie; feet[1].rotation.x = b - tip - 1.42 * lie; feet[2].rotation.x = b - tip - 1.5 * sit - 1.35 * lie; feet[3].rotation.x = a - tip - 1.5 * sit - 1.35 * lie
    feet[2].rotation.z = -.3 * (sit + lie); feet[3].rotation.z = .3 * (sit + lie)
    head.rotation.x = -tip * .9 + nod + Math.sin(step * 2) * .03 * walk; head.rotation.y = turn
    tail.rotation.x = -.95 - .75 * (sit + lie) - tip * .4; tail.rotation.y = Math.sin(t * (6 + walk * 4)) * .38 * wag * (.35 + .65 * up) }
  pose({}); return { g, pose, size: L.size }
}

// The whole pack. Positions here are in feet, like the house. scale: meters per foot. naps: couches and beds as [x, z, height in meters, direction in degrees]
export function pack(T, scene, looks, way, { scale = .3048, floor = .1, naps = [], hour = () => new Date().getHours() } = {}) {
  const rnd = (a, b) => a + Math.random() * (b - a), dogs = looks.map(l => ({ ...buildDog(T, l), x: 0, z: 0, face: rnd(0, 6.28), way: null, wait: 0, mode: 'stand', walk: 0, sit: 0, lie: 0, step: 0, t: rnd(0, 50), held: 0, drop: 0, y: 0, bed: null, hop: null }))
  if (!way.spots.length) return { dogs: [], update() {} }
  for (const d of dogs) scene.add(d.g)
  const beds = naps.map(([x, z, y, deg]) => ({ x, z, y: y - floor, face: deg * Math.PI / 180, by: way.beside(x, z), room: way.roomOf(x, z) })).filter(b => b.by), low = o => o.y < .05
  const gap = (d, p) => Math.min(99, ...dogs.filter(o => o !== d && o.set && low(o)).flatMap(o => [[o.x, o.z], ...(o.way ? [o.way.at(-1)] : [])]).map(q => Math.hypot(q[0] - p[0], q[1] - p[1])))
  const may = (d, id) => !d.rooms || d.rooms.includes(id); for (const [i, d] of dogs.entries()) { d.rooms = looks[i].rooms; d.lazy = looks[i].lazy || 1; const mine = way.spots.filter(p => may(d, p[2])); d.spots = mine.length ? mine : way.spots }
  const spot = d => { let p; for (let i = 0; i < 40; i++) { p = d.spots[Math.floor(Math.random() * d.spots.length)]; if (gap(d, p) > 4.5) break } return p }
  const rest = (d, calm) => { d.way = null; const r = Math.random(); d.mode = calm ? (r < .65 ? 'lie' : 'sit') : r < .35 ? 'stand' : r < .65 ? 'sit' : 'lie'; d.wait = d.mode === 'lie' ? rnd(20, 60) : d.mode === 'sit' ? rnd(8, 22) : rnd(3, 8); d.wait *= d.lazy; d.sleepy = d.mode === 'lie' && Math.random() < .5 }
  const pick = d => { const open = beds.filter(b => may(d, b.room) && !dogs.some(o => o !== d && o.bed === b)); return open[Math.floor(Math.random() * open.length)] || null }
  const nap = d => { d.way = null; d.mode = 'lie'; d.sleepy = true; d.wait = rnd(60, 180) * d.lazy }
  const onto = d => { d.x = d.bed.x; d.z = d.bed.z; d.y = d.bed.y; d.face = d.bed.face + (Math.random() < .5 ? Math.PI : 0); nap(d) }
  const jump = (d, x, z, y, face) => { d.way = null; d.mode = 'stand'; d.hop = { t: 0, a: [d.x, d.z, d.y, d.face], b: [x, z, y, d.face + Math.atan2(Math.sin(face - d.face), Math.cos(face - d.face))] } }
  const land = d => { [d.x, d.z, d.y, d.face] = d.hop.b; d.hop = null; if (d.y > .05) nap(d); else { d.bed = null; rest(d); d.mode = 'stand'; d.sleepy = false; d.wait = rnd(1, 3) } }
  const drop = (d, calm) => { d.hop = null; d.y = 0; d.set = true; d.bed = Math.random() < .4 ? pick(d) : null; if (d.bed) return onto(d); [d.x, d.z] = spot(d); d.face = rnd(0, 6.28); rest(d, calm) }
  let was = false, last = hour(); for (const d of dogs) { drop(d); d.wait *= Math.random() }
  // calm: nobody walks. Everyone rests, and picks a new place each hour. big: how much larger to draw them
  function update(dt, calm, big = 1) {
    const h = hour(), fresh = h !== last; last = h
    for (const d of dogs) { d.t += dt
      if (calm) { if (fresh) drop(d, true); else if (!was) { if (d.hop) land(d); if (low(d)) { d.bed = null; rest(d, true) } } }
      else if (d.hop) { const h = d.hop, up = d.sit + d.lie < .2; if (up) h.t = Math.min(1, h.t + dt / .55); const k = h.t, e = k * k * (3 - 2 * k), m = i => h.a[i] + (h.b[i] - h.a[i]) * e; d.x = m(0); d.z = m(1); d.y = m(2) + Math.sin(Math.PI * k) * .28; d.face = m(3); if (k === 1) land(d) }
      else if (d.way) { const p = d.way[0], dx = p[0] - d.x, dz = p[1] - d.z, far = Math.hypot(dx, dz)
        const other = dogs.find(o => o !== d && low(o) && Math.hypot(o.x - d.x, o.z - d.z) < 3 && (o.x - d.x) * Math.sin(d.face) + (o.z - d.z) * Math.cos(d.face) > .6 && (!o.way || dogs.indexOf(o) < dogs.indexOf(d)))
        d.held = other ? d.held + dt : Math.max(0, d.held - dt * .3); const stop = other && d.held < 2.5
        let turn = Math.atan2(dx, dz) - d.face; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); d.face += Math.max(-dt * 3.6, Math.min(dt * 3.6, turn))
        const go = stop || Math.abs(turn) > .9 ? 0 : Math.min(far, dt * 2.5 * (.75 + d.size * .3)); if (far > 1e-6) { d.x += dx / far * go; d.z += dz / far * go } d.pace = go > 0 ? 1 : Math.abs(turn) > .3 ? .4 : 0
        if (far - go < .05) { d.way.shift(); if (!d.way.length) { if (d.bed) jump(d, d.bed.x, d.bed.z, d.bed.y, d.bed.face + (Math.random() < .5 ? Math.PI : 0)); else rest(d) } } }
      else if ((d.wait -= dt) < 0 && !low(d)) { const [x, z] = d.bed.by; if (dogs.some(o => o !== d && low(o) && Math.hypot(o.x - x, o.z - z) < 2.5)) d.wait = 3; else jump(d, x, z, 0, Math.atan2(x - d.x, z - d.z)) }
      else if (d.wait < 0) { d.bed = Math.random() < .3 ? pick(d) : null; const to = d.bed?.by || spot(d), still = dogs.filter(o => o !== d && !o.way && low(o)).map(o => [o.x, o.z]); d.way = way.route([d.x, d.z], to, still) || way.route([d.x, d.z], to); d.held = 0; if (!d.way?.length) drop(d) }
      const k = calm ? 1 : 1 - Math.exp(-dt * 4.5), to = (n, v) => d[n] += (v - d[n]) * k, up = d.sit + d.lie < .25; to('walk', d.way && up ? d.pace ?? 1 : 0); to('sit', !d.way && d.mode === 'sit' ? 1 : 0); to('lie', !d.way && d.mode === 'lie' ? 1 : 0); to('drop', !d.way && d.sleepy ? 1 : 0)
      d.step += dt * 8.5 * d.walk / Math.sqrt(d.size); const look = calm || d.drop > .5 ? 0 : Math.sin(d.t * .45) * Math.sin(d.t * .17) * .7 * (1 - d.walk)
      d.pose({ walk: d.walk, sit: d.sit, lie: d.lie, step: d.step, t: d.t, nod: d.drop * d.lie * .42, turn: look, wag: calm ? 0 : 1 - d.drop }); d.g.position.set(d.x * scale, floor + d.y, d.z * scale); d.g.rotation.y = d.face; d.g.scale.setScalar(d.size * big) }
    was = calm }
  return { dogs, update }
}
