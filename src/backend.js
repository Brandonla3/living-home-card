// Everything the 3D page may ask of Home Assistant. The page talks in "slots" (like light.kitchen_1);
// the card's settings say which real device fills each slot. It uses the login of whoever is looking at the dashboard.
const err = m => new Error(m)

// Several devices shown as one: on if any is on, unavailable only if all are.
export function combine(list) {
  if (list.length === 1) return list[0]
  const alive = list.filter(e => !['unavailable', 'unknown'].includes(e.state)), on = alive.filter(e => e.state === 'on'), first = on[0] || alive[0] || list[0]
  const attributes = { ...first.attributes }, modes = [...new Set(alive.flatMap(e => e.attributes.supported_color_modes || []))], levels = on.map(e => e.attributes.brightness).filter(b => b != null)
  if (modes.length) attributes.supported_color_modes = modes
  if (levels.length) attributes.brightness = Math.round(levels.reduce((a, b) => a + b, 0) / levels.length); else delete attributes.brightness
  return { state: first.state, attributes }
}
export function readSlots(slots) {
  const map = {}
  for (const [slot, v] of Object.entries(slots || {})) {
    const ids = [].concat(v).filter(Boolean); if (!ids.length) continue
    if (new Set(ids.map(i => i.split('.')[0])).size > 1) throw err(`Everything in ${slot} must be the same kind of device`)
    if (ids.length > 1 && !['light', 'switch', 'fan', 'binary_sensor'].includes(ids[0].split('.')[0])) throw err(`${slot} can only hold one device`)
    map[slot] = ids
  }
  return map
}
// Bulbs moved or renamed on the dashboard are remembered per bulb, on top of the settings.
const keyOf = ids => ids.join(',')
export function applyLayout(map, names, spots, layout) {
  const out = Object.fromEntries(Object.entries(map).filter(([s]) => !spots.includes(s))), label = Object.fromEntries(Object.entries(names).filter(([s]) => !spots.includes(s)))
  const bulbs = Object.entries(map).filter(([s]) => spots.includes(s)), place = layout.place || {}
  const put = (spot, ids, from) => { out[spot] = ids; const n = layout.names?.[keyOf(ids)] || names[from]; if (n) label[spot] = n }
  const waiting = []
  for (const [s, ids] of bulbs) { const p = place[keyOf(ids)]; p && spots.includes(p) && !out[p] ? put(p, ids, s) : waiting.push([s, ids]) }
  for (const [s, ids] of waiting) { const p = !out[s] ? s : spots.find(x => !out[x]); if (p) put(p, ids, s) }
  return { map: out, names: label }
}

// The only actions the page may ask for, and the only data it may send with them.
const ACTIONS = {
  light: { toggle: [], turn_on: ['brightness', 'hs_color', 'color_temp_kelvin'], turn_off: [] }, switch: { toggle: [], turn_on: [], turn_off: [] }, fan: { toggle: [], turn_on: [], turn_off: [] },
  climate: { set_temperature: ['temperature', 'target_temp_low', 'target_temp_high'], set_hvac_mode: ['hvac_mode'] }, lock: { lock: [], unlock: [] }, cover: { open_cover: [], close_cover: [] },
  media_player: { media_play_pause: [], volume_set: ['volume_level'] }
}
const RANGE = { brightness: [1, 255], color_temp_kelvin: [1500, 9000], temperature: [45, 90], target_temp_low: [45, 90], target_temp_high: [45, 90], volume_level: [0, 1] }
const MOVABLE = /^(light\.|climate\.|media_player\.|binary_sensor\.front_person$)/
const SAW = ['ring', 'package', 'person', 'animal', 'vehicle', 'motion'], KIND = { visitor: 'ring', doorbell: 'ring' }
const pause = () => new Promise(r => setTimeout(r, 900))

export class Backend {
  constructor(conf, house) {
    this.conf = conf; this.base = readSlots(conf.slots); this.spots = Object.keys(house.lamps); this.layout = {}; this.storeKey = conf.storage_key || 'living_home'
    const X = house.foot.map(p => p[0]), Z = house.foot.map(p => p[1]); this.bounds = [Math.min(...X) - 3, Math.max(...X) + 6, Math.min(...Z) - 3, Math.max(...Z) + 6]
    this.found = new Map(); this.days = new Map(); this.agenda = new Map(); this.blinking = new Set(); this.saving = Promise.resolve(); this.arrange()
  }
  arrange() { ({ map: this.map, names: this.names } = applyLayout(this.base, this.conf.names || {}, this.spots, this.layout)) }
  get online() { return !!this.hass && this.hass.connected !== false }

  // Called with every change in Home Assistant. Only devices that really changed are passed on.
  update(hass) {
    const old = this.hass, was = this.online; this.hass = hass
    if (hass.connection !== old?.connection) this.follow(hass.connection)
    if (!this.listener) return
    if (!old || was !== this.online) return this.listener(this.snapshot())
    for (const [s, ids] of Object.entries(this.map)) if (ids.some(id => hass.states[id] !== old.states[id])) { const e = this.read(s); if (e) this.listener({ slot: s, ...e }) }
  }
  read(s) {
    const es = this.map[s].map(id => this.hass.states[id] || { state: 'unavailable', attributes: {} }), e = combine(es)
    return { state: e.state, attributes: { ...e.attributes, ...(this.names[s] && { friendly_name: this.names[s] }) } }
  }
  listen(fn) { this.listener = fn; if (this.hass) fn(this.snapshot()) }
  snapshot() {
    const { conf, map, spots } = this, at = {}, movie = {}, m = conf.movie || {}, bulbs = spots.filter(s => map[s])
    for (const [s, ids] of Object.entries(map)) { const p = this.layout.at?.[keyOf(ids)]; if (p) at[s] = p }
    for (const s of bulbs) { const id = map[s].find(id => m[id] > 0); if (id) movie[s] = Math.round(Math.min(100, m[id]) * 2.55) }
    const buttons = (conf.buttons || []).flatMap(b => { const slot = bulbs.find(s => map[s].includes(b.light)); return slot ? [{ name: b.name, slot, color: b.color, brightness: Math.max(1, Math.round(Math.min(100, b.brightness) * 2.55)) }] : [] })
    return { at, movie, buttons, skip: bulbs.filter(s => map[s].some(id => conf.all_on_except?.includes(id))), online: this.online, canOpen: conf.allow_unlock_and_open === true, states: Object.fromEntries(Object.keys(map).map(s => [s, this.read(s)])) }
  }

  // Where bulbs and devices were moved to, and their names. Kept in Home Assistant so every screen agrees.
  async follow(connection) {
    this.unfollow?.(); this.unfollow = null
    try {
      const stop = await connection.subscribeMessage(m => { this.layout = m.value || {}; this.arrange(); this.listener?.(this.snapshot()) }, { type: 'frontend/subscribe_system_data', key: this.storeKey })
      if (this.closed) stop(); else this.unfollow = stop
    } catch (e) { console.error('Living Home: could not read saved places', e) }
  }
  close() { this.closed = true; this.listener = null; this.unfollow?.() }
  ws(m) { if (!this.online) throw err('Home Assistant is offline'); return this.hass.callWS(m) }
  change(edit) {
    const job = this.saving.then(async () => {
      const next = { place: {}, names: {}, at: {}, ...structuredClone((await this.ws({ type: 'frontend/get_system_data', key: this.storeKey })).value || {}) }
      this.layout = next; this.arrange(); edit(next)
      try { await this.ws({ type: 'frontend/set_system_data', key: this.storeKey, value: next }) }
      catch (e) { throw err(e.code === 'unauthorized' ? 'Only a Home Assistant administrator can change this' : 'That change could not be saved') }
      this.arrange(); this.listener?.(this.snapshot())
    })
    this.saving = job.catch(() => {}); return job
  }
  bulb(slot) { if (!this.spots.includes(slot) || !this.map[slot]) throw err('There is no light there'); return this.map[slot] }

  api = {
    // Moves a light to another spot. If a light is already there, the two trade places.
    move: async ({ slot, to }) => { this.bulb(slot); if (!this.spots.includes(to)) throw err('Unknown spot')
      return this.change(next => { const at = { ...this.map }, a = this.bulb(slot), b = at[to]; at[to] = a; if (to !== slot) { if (b) at[slot] = b; else delete at[slot] }
        delete next.at[keyOf(a)]; for (const s of this.spots) if (at[s]) next.place[keyOf(at[s])] = s }) },
    place: async ({ slot, at }) => { const [a, b, c, d] = this.bounds
      if (!Object.hasOwn(this.map, slot) || !MOVABLE.test(slot)) throw err('That device cannot be moved')
      if (at !== null && !(Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) && at[0] >= a && at[0] <= b && at[1] >= c && at[1] <= d)) throw err('That is outside the house')
      return this.change(next => { const k = keyOf(this.map[slot]); if (at) next.at[k] = at.map(v => Math.round(v * 10) / 10); else delete next.at[k] }) },
    name: async ({ slot, name }) => { this.bulb(slot); const n = String(name ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40); if (!n) throw err('Type a name first')
      return this.change(next => { next.names[keyOf(this.bulb(slot))] = n }) },
    // Flashes one light twice so you can see which it is, then puts it back how it was.
    blink: async ({ slot }) => {
      const ids = this.bulb(slot), key = keyOf(ids), was = ids.map(id => this.hass.states[id]).filter(e => e && ['on', 'off'].includes(e.state))
      if (!this.online) throw err('Home Assistant is offline')
      if (!was.length) throw err('That light is not responding')
      if (this.blinking.has(key)) throw err('That light is already blinking')
      const set = (e, on, back) => this.serve(e.entity_id.split('.')[0], on ? 'turn_on' : 'turn_off', back && on && e.attributes.brightness && e.entity_id.startsWith('light.') ? { brightness: e.attributes.brightness } : {}, e.entity_id)
      const all = flip => Promise.all(was.map(e => set(e, (e.state === 'on') !== flip, !flip)))
      this.blinking.add(key)
      try { try { await all(true); await pause(); await all(false); await pause(); await all(true); await pause() } finally { await all(false) } } finally { this.blinking.delete(key) }
    },
    call: async ({ slot, service, data = {} }) => {
      const real = Object.hasOwn(this.map, slot) && this.map[slot]; if (!real) throw err('That device is not set up')
      const domain = real[0].split('.')[0], allowed = ACTIONS[domain], out = {}
      if (!allowed || !Object.hasOwn(allowed, service)) throw err('That action is not allowed')
      if (['unlock', 'open_cover'].includes(service) && this.conf.allow_unlock_and_open !== true) throw err('Unlocking and opening are turned off')
      if ('hs_color' in data && 'color_temp_kelvin' in data) throw err('Pick a color or a white, not both')
      for (const k of allowed[service]) if (k in data) {
        const v = data[k]
        if (k === 'hs_color') { if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isFinite) || v[0] < 0 || v[0] > 360 || v[1] < 0 || v[1] > 100) throw err('That color is not valid'); out[k] = v; continue }
        if (k === 'hvac_mode') { if (!this.hass.states[real[0]]?.attributes.hvac_modes?.includes(v)) throw err('The thermostat does not have that setting'); out[k] = v; continue }
        const n = Number(v), [a, b] = RANGE[k]; if (!(n >= a && n <= b)) throw err(`${k} is out of range`); out[k] = n
      }
      if (service === 'set_hvac_mode' && !out.hvac_mode) throw err('Pick heat, cool or off')
      if (service === 'set_temperature') { const { temperature: t, target_temp_low: lo, target_temp_high: hi } = out; if (t == null ? !(lo < hi) : lo != null || hi != null) throw err('That temperature is not valid') }
      if (!this.online) throw err('Home Assistant is offline')
      // Toggling a group one by one would swap its lights, so decide on or off for all of them together.
      await this.serve(domain, service === 'toggle' && real.length > 1 ? (this.read(slot).state === 'on' ? 'turn_off' : 'turn_on') : service, out, real)
    },

    // Doorbell camera
    still: t => { const id = this.map['camera.front']?.[0], token = this.hass?.states[id]?.attributes.access_token; return token ? this.url(`/api/camera_proxy/${id}?token=${token}&t=${t}`) : '' },
    startLive: async () => { const r = await this.ws({ type: 'camera/stream', entity_id: this.camera(), format: 'hls' }).catch(() => { throw err('The camera did not start') }); return this.url(r.url) },
    // What the doorbell saw between two moments. Sensors that fire together count as one visit, named after the most telling one.
    door: async (from, to) => {
      const kind = Object.fromEntries(SAW.flatMap(k => (this.map['binary_sensor.front_' + k] || []).map(id => [id, k]))); if (!Object.keys(kind).length) return []
      const past = await this.ws({ type: 'history/history_during_period', start_time: new Date(from).toISOString(), end_time: new Date(to).toISOString(), entity_ids: Object.keys(kind), minimal_response: true, no_attributes: true })
      const hits = Object.entries(past || {}).flatMap(([id, l]) => l.filter(x => x.s === 'on' && kind[id]).map(x => ({ at: Math.round((x.lc || x.lu) * 1000), kind: kind[id] }))).sort((a, b) => a.at - b.at), out = []
      for (const h of hits) { const g = out.at(-1); if (g && h.at - g.last < 60000) { g.last = h.at; if (SAW.indexOf(h.kind) < SAW.indexOf(g.kind)) g.kind = h.kind } else out.push({ ...h, last: h.at }) }
      return out.reverse().slice(0, 200)
    },
    clipDays: async () => (await this.browse('RES|' + await this.source())).flatMap(c => { const m = /^(\d{4})\/(\d+)\/(\d+)$/.exec(c.title); return m ? [`${m[1]}-${m[2].padStart(2, 0)}-${m[3].padStart(2, 0)}`] : [] }).sort(),
    clips: async day => {
      const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day || ''); if (!m) throw err('Bad day')
      const old = this.days.get(day); if (old && Date.now() - old.at < 10000) return old.list
      const list = (await this.browse(`DAY|${await this.source()}|${+m[1]}|${+m[2]}|${+m[3]}`)).flatMap(c => {
        const t = c.can_play && /\|(\d{14})\|(\d{14})$/.exec(c.media_content_id); if (!t) return []
        this.found.set(t[1], { media: c.media_content_id, thumb: c.thumbnail })
        return [{ id: t[1], end: t[2], kinds: [...new Set(c.title.split(' ').slice(2).map(k => KIND[k.toLowerCase()] || k.toLowerCase()).filter(k => SAW.includes(k)))] }]
      })
      this.days.set(day, { at: Date.now(), list }); return list
    },
    thumb: async id => { const t = (await this.clip(id)).thumb; if (!t?.startsWith('/api/')) throw err('No picture'); return this.url((await this.ws({ type: 'auth/sign_path', path: t, expires: 3600 })).path) },
    startClip: async id => { const r = await this.ws({ type: 'media_source/resolve_media', media_content_id: (await this.clip(id)).media }).catch(() => { throw err('That recording could not be opened') }); return this.url(r.url) },

    // Calendars, view only. The page gets the title, time and place, never notes or guests.
    calendar: async (from, to) => {
      if (!this.online) throw err('Home Assistant is offline')
      const key = from + '-' + to, old = this.agenda.get(key); if (old && Date.now() - old.at < 60000) return old.list
      const range = `?start=${encodeURIComponent(new Date(from).toISOString())}&end=${encodeURIComponent(new Date(to).toISOString())}`
      const list = await Promise.all(Object.entries(this.conf.calendars || {}).map(async ([id, name]) => {
        try { return { id, name, events: (await this.hass.callApi('GET', `calendars/${id}${range}`)).map(e => ({ title: e.summary || 'Busy', place: e.location || '', start: e.start.dateTime || e.start.date, end: e.end.dateTime || e.end.date, allDay: !e.start.dateTime })) } }
        catch { return { id, name, failed: true, events: [] } }
      }))
      if (this.agenda.size > 20) this.agenda.clear()
      if (!list.some(c => c.failed)) this.agenda.set(key, { at: Date.now(), list })
      return list
    }
  }

  serve(domain, service, data, entity_id) { return this.hass.callService(domain, service, data, { entity_id }, false).catch(e => { throw err(e?.message || 'Home Assistant did not accept that') }) }
  url(path) { return new URL(path, location.origin).href }
  camera() { const id = this.map['camera.front']?.[0]; if (!id) throw err('The camera is not set up'); return id }
  async browse(id) { return (await this.ws({ type: 'media_source/browse_media', media_content_id: 'media-source://reolink/' + id })).children || [] }
  // Asked for by number because Home Assistant's own Reolink folder can be empty even when the hub has recordings.
  async source() {
    if (this.from) return this.from
    const e = await this.ws({ type: 'config/entity_registry/get', entity_id: this.camera() }); if (e?.platform !== 'reolink') throw err('This camera has no recordings here')
    return this.from = `${e.config_entry_id}|${this.conf.camera_channel ?? 0}|sub`
  }
  async clip(id) { if (!this.found.has(id)) await this.api.clips(id.replace(/^(\d{4})(\d\d)(\d\d).*/, '$1-$2-$3')); const c = this.found.get(id); if (!c) throw err('That recording is gone'); return c }
}
