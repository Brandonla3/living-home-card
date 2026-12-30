import test from 'node:test'; import assert from 'node:assert/strict'
import { listsApi, finished, readTask, readStock } from '../src/lists.js'
const at = d => ({ ts: `2026-12-${d}T10:00:00Z` }), days = l => l.map(t => new Date(t).getUTCDate())
function setup(platform = 'home_tasks', fail) {
  const calls = [], asked = [], subs = {}
  const be = { online: true, conf: { lists: { todo: 'todo.t', shopping: 'todo.s', inventories: ['B', 'A'] } }, serve: async (...a) => { calls.push(a) },
    ws: async m => { asked.push(m); if (m.type === 'config/entity_registry/get') return { platform: m.entity_id === 'todo.t' ? platform : 'shopping_list', config_entry_id: 'L' }
      if (m.type === 'home_tasks/get_tasks') return { tasks: [{ id: '1', title: 'Bins', recurrence_enabled: true, recurrence_type: 'interval', recurrence_value: 1, recurrence_unit: 'weeks' }] }
      if (m.type === 'simple_inventory/list_inventories') { if (fail) throw new Error('gone'); return { inventories: ['A', 'B', 'C'].map(n => ({ id: n, name: n })) } }
      if (m.type === 'simple_inventory/list_items') return { items: [{ id: 'x', name: 'Rice', quantity: 2 }] } },
    hass: { callService: async (...a) => { calls.push(a) }, connection: { subscribeMessage: async (cb, m) => { subs[m.entity_id || 'stock'] = cb; return () => { delete subs[m.entity_id || 'stock'] } } } } }
  return { api: listsApi(be), be, calls, asked, subs }
}
const nap = () => new Promise(r => setTimeout(r, 5))

test('a repeating task keeps every time it was done', () => {
  assert.deepEqual(days(finished({ history: [{ action: 'completed', ...at(10) }, { action: 'reopened', by: 'recurrence', ...at(11) }, { action: 'completed', ...at(17) }] })), [10, 17])
  assert.deepEqual(days(finished({ history: [{ action: 'completed', ...at(10) }, { action: 'reopened', by: 'Sam', ...at(10) }] })), [], 'unticking takes it back')
  assert.deepEqual(days(finished({ completed: true, completed_at: '2026-12-05T10:00:00Z' })), [5]) })
test('repeats this page cannot show are left as they are', async () => { const { api, asked } = setup()
  assert.equal(readTask({ recurrence_enabled: true, recurrence_type: 'interval', recurrence_value: 2, recurrence_unit: 'weeks' }).repeat, 'other')
  await api.edit('todo', '1', { name: 'Bins', due: '', repeat: 'other' }); assert.deepEqual(asked.at(-1), { type: 'home_tasks/update_task', list_id: 'L', task_id: '1', title: 'Bins', due_date: null }) })
test('both kinds of list can be edited', async () => { const a = setup(), b = setup('local_todo')
  await a.api.edit('todo', '1', { name: ' Bins ', due: '2027-01-02', repeat: 'weeks' }); const m = a.asked.at(-1); assert.deepEqual([m.title, m.due_date, m.recurrence_enabled, m.recurrence_unit], ['Bins', '2027-01-02', true, 'weeks'])
  await b.api.edit('todo', '1', { name: 'Bins', due: '' }); assert.deepEqual(b.calls[0], ['todo', 'update_item', { item: '1', rename: 'Bins', due_date: null }, 'todo.t']) })
test('follows all three, in the chosen order, and stops', async () => { const { api, subs } = setup(), got = {}, stop = api.watch((k, v) => got[k] = v); await nap()
  subs['todo.t']({ items: [] }); subs['todo.s']({ items: [{ uid: '9', summary: 'Milk', status: 'needs_action' }] }); await nap()
  assert.equal(got.todo[0].repeat, 'weeks'); assert.equal(got.shopping[0].title, 'Milk'); assert.deepEqual(got.stock.map(i => i.name), ['B', 'A']); stop(); assert.deepEqual(subs, {}) })
test('one part failing does not hide the others', async () => { const { api, subs } = setup('home_tasks', true), got = {}, was = console.error; console.error = () => {}; api.watch((k, v) => got[k] = v); await nap(); subs['todo.s']({ items: [] }); await nap(); console.error = was; assert.equal(got.stock, null); assert.deepEqual(got.shopping, []) })
test('running low puts it on the shopping list, blank turns that off', async () => { const { api, calls } = setup()
  await api.stockEdit('A', 'Rice', { name: 'Rice', count: '1', place: '', low: '1' }); assert.deepEqual(calls[0][2], { inventory_id: 'A', old_name: 'Rice', name: 'Rice', quantity: 1, location: '', auto_add_enabled: true, auto_add_to_list_quantity: 1, todo_list: 'todo.s', todo_quantity_placement: 'none' })
  await api.stockEdit('A', 'Rice', { name: 'Rice', count: '1', place: '', low: '' }); assert.equal(calls[1][2].auto_add_enabled, false); assert.equal(readStock({ name: 'x', auto_add_to_list_quantity: 3 }).low, null) })
test('finished to-dos cannot be cleared, and bad input is refused', async () => { const { api, calls } = setup(); await api.clear(); assert.equal(calls[0][3], 'todo.s')
  await assert.rejects(api.add('todo', '  '), /name first/); await assert.rejects(api.stockAdd('A', 'x', 'lots'), /amount/); await assert.rejects(api.stockEdit('A', 'x', { name: 'x', count: '' }), /amount/); await assert.rejects(api.add('constructor', 'x'), /not set up/); assert.equal(calls.length, 1) })
