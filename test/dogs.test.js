import test from 'node:test'; import assert from 'node:assert/strict'
import { walkway } from '../src/dogs.js'
import { SAMPLE } from '../src/sample.js'
const sofa = [8, 20, 14, 24], way = walkway(SAMPLE, [sofa], ['bath'])
const walk = (a, pts, fn) => { for (const b of pts) { for (let i = 0; i <= 50; i++) fn(a[0] + (b[0] - a[0]) * i / 50, a[1] + (b[1] - a[1]) * i / 50); a = b } }
const room = (x, z) => SAMPLE.rooms.find(r => x > r.pts[0][0] && x < r.pts[1][0] && z > r.pts[0][1] && z < r.pts[2][1])?.id

test('dogs only stand inside rooms they may enter, off the furniture', () => {
  assert.ok(way.spots.length > 200)
  const seen = new Set(way.spots.map(p => room(...p))); assert.deepEqual([...seen].sort(), ['bed', 'kitchen', 'living', 'study'])
  for (const [x, z] of way.spots) assert.ok(!(x > sofa[0] && x < sofa[2] && z > sofa[1] && z < sofa[3]))
})
test('a dog walks from the bedroom to the study through the doors', () => {
  const from = way.spots.find(p => room(...p) === 'bed'), to = way.spots.find(p => room(...p) === 'study'), path = way.route(from, to), rooms = []
  walk(from, path, (x, z) => { assert.ok(way.free(x, z), `${x},${z} is inside a wall or furniture`); const r = room(x, z); if (r && rooms.at(-1) !== r) rooms.push(r) })
  assert.deepEqual(path.at(-1), to.slice(0, 2)); assert.deepEqual(rooms, ['bed', 'living', 'kitchen', 'study'])
})
test('a dog goes around one that is resting', () => {
  const near = p => way.spots.reduce((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? a : b), a = near([28, 20]), b = near([40, 32]), nap = [34, 26]
  walk(a, way.route(a, b, [nap]), (x, z) => assert.ok(Math.hypot(x - nap[0], z - nap[1]) > 1.5))
})
test('the pack walks, naps on the furniture, comes back down, and rests when calm', async () => {
  const { pack } = await import('../src/dogs.js'), any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'count' || k === 'length' ? 0 : k === 'array' || k === Symbol.iterator ? [][Symbol.iterator] && (k === 'array' ? [] : function* () {}) : any(), set: () => true, apply: () => any(), construct: () => any() })
  let h = 1; const beds = [[11, 22, .5, 0], [6, 8, .6, 0]], p = pack(any(), any(), [{}, {}, {}], way, { naps: beds, hour: () => h }); assert.equal(p.dogs.length, 3)
  let up = 0, down = 0, moved = 0; const was = p.dogs.map(d => [d.x, d.z, d.y])
  for (let i = 0; i < 3600 * 20; i++) { p.update(.05, false)
    p.dogs.forEach((d, n) => { const [x, z, y] = was[n]; if (Math.hypot(d.x - x, d.z - z) > 0) moved++; if (y < .05 && d.y >= .05) up++; if (y >= .05 && d.y < .05) down++; if (d.y < .001 && !d.hop) assert.ok([-.1, 0, .1].some(a => [-.1, 0, .1].some(b => way.free(d.x + a, d.z + b))), `dog in a wall at ${d.x},${d.z}`); was[n] = [d.x, d.z, d.y] })
    const naps = p.dogs.filter(d => d.bed).map(d => d.bed); assert.equal(new Set(naps).size, naps.length) }
  assert.ok(up > 3 && down > 3 && moved > 1000, `${up} ${down} ${moved}`)
  p.update(.05, true); const at = () => JSON.stringify(p.dogs.map(d => [d.x, d.z])), a = at(); for (let i = 0; i < 100; i++) p.update(1, true); assert.equal(at(), a); h = 2; p.update(1, true); assert.notEqual(at(), a)
})
test('a lazy cat stops only in its own rooms and walks less than a dog', async () => {
  const { pack } = await import('../src/dogs.js'), any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'count' ? 0 : k === 'array' ? [] : any(), set: () => true, apply: () => any(), construct: () => any() })
  const p = pack(any(), any(), [{}, { kind: 'cat', lazy: 6, rooms: ['study', 'bed'] }], way, { naps: [[11, 22, .5, 0], [6, 8, .6, 0]], hour: () => 1 }), steps = [0, 0], seen = new Set()
  for (let i = 0; i < 3600 * 40; i++) { p.update(.05, false); p.dogs.forEach((d, n) => { if (d.way) steps[n]++ }); const c = p.dogs[1]; if (!c.way && !c.hop) seen.add(c.bed ? way.roomOf(c.bed.x, c.bed.z) : way.roomOf(c.x, c.z)) }
  assert.deepEqual([...seen].sort(), ['bed', 'study']); assert.ok(steps[1] > 0 && steps[1] < steps[0] / 2, steps.join())
})
