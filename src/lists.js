// The Lists page: a to-do list, a shopping list and inventories. Settings: lists: { todo, shopping, inventories, history_days }.
// Any Home Assistant to-do list works. A list made by Home Tasks also gets repeats, and inventories come from Simple Inventory.
export const REPEATS = { days: 'Every day', weeks: 'Every week', months: 'Every month', years: 'Every year' }
const oops = m => new Error(m), words = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max)

// Every time a task was finished. A repeating task opens itself again, which does not undo the time it was done; a person reopening it does.
export function finished(task) {
  const times = []
  for (const h of task.history || []) if (h.action === 'completed') times.push(Date.parse(h.ts)); else if (h.action === 'reopened' && h.by !== 'recurrence') times.pop()
  if (task.completed && !times.length && task.completed_at) times.push(Date.parse(task.completed_at))
  return times.filter(Number.isFinite)
}
export const readItem = i => ({ id: i.uid, title: i.summary || '', done: i.status === 'completed', due: (i.due || '').slice(0, 10), times: i.status === 'completed' && i.completed ? [Date.parse(i.completed)] : [], repeat: null })
export const readTask = t => ({ id: t.id, title: t.title, done: !!t.completed, due: t.due_date || '', times: finished(t),
  repeat: !t.recurrence_enabled ? '' : t.recurrence_type === 'interval' && t.recurrence_value === 1 && !t.recurrence_weekdays?.length && REPEATS[t.recurrence_unit] ? t.recurrence_unit : 'other' })
export const readStock = i => ({ id: i.id, name: i.name, count: i.quantity || 0, unit: i.unit || '', place: i.location || '', until: i.expiry_date || '', oneDate: (i.batches || []).length === 1, low: i.auto_add_enabled ? i.auto_add_to_list_quantity ?? 0 : null })

export function listsApi(be) {
  const conf = be.conf.lists; if (!conf) return null
  const own = {}, ids = { todo: conf.todo, shopping: conf.shopping }
  const listOf = k => { if (!Object.hasOwn(ids, k) || !ids[k]) throw oops('That list is not set up'); return ids[k] }
  // The Home Tasks list behind a to-do list, or null for any other kind.
  const tasksOf = async id => own[id] ??= await be.ws({ type: 'config/entity_registry/get', entity_id: id }).then(e => ({ list: e?.platform === 'home_tasks' ? e.config_entry_id : null }))
  const act = (domain, service, data, target) => { if (!be.online) throw oops('Home Assistant is offline'); return be.serve(domain, service, data, target) }
  const stock = (service, data) => { if (!be.online) throw oops('Home Assistant is offline'); return be.hass.callService('simple_inventory', service, data, undefined, false).catch(e => { throw oops(e?.message || 'That did not work') }) }
  const title = v => { const t = words(v, 200); if (!t) throw oops('Type a name first'); return t }
  const day = v => { if (v && !/^\d{4}-\d\d-\d\d$/.test(v)) throw oops('That date is not valid'); return v || null }
  const amount = v => { const n = Number(v); if (v === '' || !(n >= 0 && n <= 99999)) throw oops('That amount is not valid'); return n }
  const low = v => v === '' || v == null || !ids.shopping ? { auto_add_enabled: false } : { auto_add_enabled: true, auto_add_to_list_quantity: amount(v), todo_list: ids.shopping, todo_quantity_placement: 'none' }

  return {
    has: { todo: !!conf.todo, shopping: !!conf.shopping, stock: !!conf.inventories }, days: conf.history_days || 90,
    // Follows everything while the page is open. Calls tell('todo' | 'shopping' | 'stock', list), or null when it cannot be read.
    watch(tell) {
      const stops = []; let over = false
      const follow = async (k, msg, read) => {
        let turn = 0
        const got = async m => { const mine = ++turn; try { const v = await read(m); if (!over && mine === turn) tell(k, v) } catch (e) { if (!over && mine === turn) { console.error('Living Home: ' + k, e); tell(k, null) } } }
        try { const stop = await be.hass.connection.subscribeMessage(got, msg); over ? stop() : stops.push(stop) } catch (e) { console.error('Living Home: ' + k, e); if (!over) tell(k, null) }
        return got
      }
      for (const k of ['todo', 'shopping']) if (ids[k]) follow(k, { type: 'todo/item/subscribe', entity_id: ids[k] }, async m => {
        const { list } = await tasksOf(ids[k]); return list ? (await be.ws({ type: 'home_tasks/get_tasks', list_id: list })).tasks.map(readTask) : m.items.map(readItem) })
      if (conf.inventories) follow('stock', { type: 'simple_inventory/subscribe' }, () => this.stock()).then(got => got())
      return () => { over = true; stops.forEach(s => s()) }
    },
    async stock() {
      const order = [].concat(conf.inventories === true ? [] : conf.inventories), at = n => { const i = order.indexOf(n); return i < 0 ? 99 : i }
      const all = (await be.ws({ type: 'simple_inventory/list_inventories' })).inventories.filter(i => !order.length || order.includes(i.name)).sort((a, b) => at(a.name) - at(b.name))
      return Promise.all(all.map(async i => ({ id: i.id, name: i.name, items: (await be.ws({ type: 'simple_inventory/list_items', inventory_id: i.id })).items.map(readStock).sort((a, b) => a.name.localeCompare(b.name)) })))
    },
    add: async (k, name) => act('todo', 'add_item', { item: title(name) }, listOf(k)),
    tick: async (k, id, done) => act('todo', 'update_item', { item: id, status: done ? 'completed' : 'needs_action' }, listOf(k)),
    remove: async (k, id) => act('todo', 'remove_item', { item: [id] }, listOf(k)),
    clear: async () => act('todo', 'remove_completed_items', {}, listOf('shopping')), // only shopping: finished to-dos are the history
    edit: async (k, id, { name, due, repeat }) => {
      const t = title(name), entity = listOf(k), { list } = await tasksOf(entity), date = due === undefined ? undefined : day(due)
      if (!list) return act('todo', 'update_item', { item: id, rename: t, ...(date !== undefined && { due_date: date }) }, entity)
      if (repeat && repeat !== 'other' && !Object.hasOwn(REPEATS, repeat)) throw oops('That repeat is not valid')
      const again = repeat === undefined || repeat === 'other' ? {} : repeat ? { recurrence_enabled: true, recurrence_type: 'interval', recurrence_value: 1, recurrence_unit: repeat, recurrence_weekdays: [] } : { recurrence_enabled: false }
      await be.ws({ type: 'home_tasks/update_task', list_id: list, task_id: id, title: t, ...(date !== undefined && { due_date: date }), ...again }).catch(e => { throw oops(e?.message || 'That did not work') })
    },
    stockAdd: async (inv, name, count) => stock('add_item', { inventory_id: inv, name: title(name), quantity: amount(count) }),
    stockStep: async (inv, name, by) => stock(by > 0 ? 'increment_item' : 'decrement_item', { inventory_id: inv, name, amount: 1 }),
    stockEdit: async (inv, old, v) => stock('update_item', { inventory_id: inv, old_name: old, name: title(v.name), quantity: amount(v.count), location: words(v.place, 80), ...(v.until !== undefined && { expiry_date: day(v.until) || '' }), ...low(v.low) }),
    stockRemove: async (inv, name) => stock('remove_item', { inventory_id: inv, name })
  }
}
