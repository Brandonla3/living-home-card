import test from 'node:test'; import assert from 'node:assert/strict'
globalThis.location = { origin: 'http://ha.test' }
const { Backend, combine } = await import('../src/backend.js')
const house = { lamps: { 'light.a': [1, 1], 'light.b': [2, 2], 'light.c': [3, 3] }, foot: [[0, 0], [10, 0], [10, 10]] }
const light = (id, state, attributes = {}) => ({ entity_id: id, state, attributes })
function setup(extra = {}) {
  const calls = [], subs = []; let stored = null
  const states = { 'light.x1': light('light.x1', 'on', { brightness: 100 }), 'light.x2': light('light.x2', 'off'), 'light.y': light('light.y', 'off'), 'climate.t': light('climate.t', 'heat', { hvac_modes: ['heat', 'off'] }), 'lock.d': light('lock.d', 'locked') }
  const connection = { subscribeMessage: async cb => { subs.push(cb); cb({ value: stored }); return () => {} } }
  const hass = { connected: true, states, connection, callService: async (...a) => { calls.push(a) }, callApi: async () => { throw new Error('no') },
    callWS: async m => { if (m.type === 'frontend/get_system_data') return { value: stored }; if (m.type === 'frontend/set_system_data') { if (extra.denied) throw { code: 'unauthorized' }; stored = m.value; subs.forEach(f => f({ value: stored })); return } throw new Error(m.type) } }
  const b = new Backend({ slots: { 'light.a': ['light.x1', 'light.x2'], 'light.b': 'light.y', 'climate.home': 'climate.t', 'lock.front_door': 'lock.d' }, names: { 'light.b': 'Lamp Y' }, movie: { 'light.y': 75 }, all_on_except: ['light.y'], buttons: [{ name: 'Blue', light: 'light.y', color: [220, 80], brightness: 1 }], ...extra.conf }, house), msgs = []
  b.update(hass); b.listen(m => msgs.push(m)); return { b, hass, calls, msgs, stored: () => stored }
}
const nap = () => new Promise(r => setTimeout(r, 5))

test('starts with a full picture', () => { const s = setup().msgs[0]
  assert.equal(s.online, true); assert.equal(s.states['light.b'].attributes.friendly_name, 'Lamp Y'); assert.deepEqual(s.movie, { 'light.b': 191 }); assert.deepEqual(s.skip, ['light.b']); assert.deepEqual(s.buttons, [{ name: 'Blue', slot: 'light.b', color: [220, 80], brightness: 3 }]) })
test('passes on only what changed, and notices going offline', async () => { const { b, hass, msgs } = setup(); await nap(); msgs.length = 0
  b.update({ ...hass, states: { ...hass.states, 'light.y': light('light.y', 'on') } }); assert.deepEqual(msgs.map(m => [m.slot, m.state]), [['light.b', 'on']])
  b.update({ ...hass, connected: false }); assert.equal(msgs.at(-1).online, false) })
test('a group toggles as one', async () => { const { b, calls } = setup(); await b.api.call({ slot: 'light.a', service: 'toggle' }); assert.deepEqual(calls[0].slice(0, 4), ['light', 'turn_off', {}, { entity_id: ['light.x1', 'light.x2'] }]) })
test('refuses what the page may not do', async () => { const { b, calls } = setup(), no = (m, re) => assert.rejects(b.api.call(m), re)
  await no({ slot: 'light.c', service: 'toggle' }, /not set up/); await no({ slot: 'lock.front_door', service: 'unlock' }, /turned off/); await no({ slot: 'light.b', service: 'reload' }, /not allowed/)
  await no({ slot: 'light.b', service: 'turn_on', data: { brightness: 999 } }, /range/); await no({ slot: 'climate.home', service: 'set_hvac_mode', data: { hvac_mode: 'cool' } }, /does not have/); await no({ slot: 'climate.home', service: 'set_temperature', data: { target_temp_low: 70, target_temp_high: 60 } }, /not valid/)
  assert.equal(calls.length, 0) })
test('bulbs trade places, and names and scenes follow them', async () => { const { b, msgs, stored } = setup(); await b.api.name({ slot: 'light.b', name: 'Mine' }); await b.api.move({ slot: 'light.b', to: 'light.a' }); const s = msgs.at(-1)
  assert.equal(s.states['light.a'].attributes.friendly_name, 'Mine'); assert.deepEqual(s.movie, { 'light.a': 191 }); assert.deepEqual(s.skip, ['light.a']); assert.equal(stored().place['light.y'], 'light.a') })
test('places are kept, checked and can be put back', async () => { const { b, msgs } = setup(); await b.api.place({ slot: 'light.b', at: [4.44, 5] }); assert.deepEqual(msgs.at(-1).at, { 'light.b': [4.4, 5] })
  await assert.rejects(b.api.place({ slot: 'light.b', at: [99, 5] }), /outside/); await b.api.place({ slot: 'light.b', at: null }); assert.deepEqual(msgs.at(-1).at, {}) })
test('someone without rights gets a clear message', async () => { const { b, msgs } = setup({ denied: true }); await assert.rejects(b.api.place({ slot: 'light.b', at: [4, 5] }), /administrator/) })
test('one broken calendar does not hide the rest', async () => { const { b } = setup({ conf: { calendars: { 'calendar.q': 'Q' } } }); assert.deepEqual(await b.api.calendar(1, 2), [{ id: 'calendar.q', name: 'Q', failed: true, events: [] }]) })
test('combined lights', () => assert.equal(combine([light('a', 'off'), light('b', 'on', { brightness: 80 })]).attributes.brightness, 80))
test('a TV can be turned on and off, and nothing extra is sent', async () => {
  const { b, hass, calls } = setup({ conf: { slots: { 'media_player.living_tv': 'media_player.t' } } })
  b.update({ ...hass, states: { ...hass.states, 'media_player.t': light('media_player.t', 'off') } })
  for (const service of ['turn_on', 'turn_off']) await b.api.call({ slot: 'media_player.living_tv', service })
  assert.deepEqual(calls.map(c => c.slice(0, 3)), [['media_player', 'turn_on', {}], ['media_player', 'turn_off', {}]])
})
test('a garage door sensor is shown but can never be controlled', async () => {
  const { b, hass, calls, msgs } = setup({ conf: { allow_unlock_and_open: true, slots: { 'binary_sensor.garage_door': 'binary_sensor.g' } } })
  b.update({ ...hass, states: { ...hass.states, 'binary_sensor.g': light('binary_sensor.g', 'on', { device_class: 'door' }) } })
  assert.deepEqual([msgs.at(-1).slot, msgs.at(-1).state], ['binary_sensor.garage_door', 'on'])
  for (const service of ['toggle', 'open_cover', 'close_cover', 'turn_on']) await assert.rejects(b.api.call({ slot: 'binary_sensor.garage_door', service }), /not allowed/)
  assert.equal(calls.length, 0)
})
