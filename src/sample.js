// A made-up house, shown until a real one is added in the card's settings. It is not anyone's home.
const box = (p, x, z, w, h, d, y = .08) => [p, ['b', w, h, d, Math.min(.05, w / 2.1, h / 2.1, d / 2.1)], x * .3048, y + h / 2, z * .3048]
export const SAMPLE = {
  rooms: [
    { id: 'living', name: 'Living room', temp: 71, floor: '#c29d72', ents: ['light.living', 'climate.home', 'media_player.living_tv', 'lock.front_door', 'binary_sensor.front_person'], pts: [[0, 16], [24, 16], [24, 36], [0, 36]] },
    { id: 'kitchen', name: 'Kitchen', temp: 72, floor: '#d8d0c2', ents: ['light.kitchen_1', 'light.kitchen_2'], pts: [[24, 16], [44, 16], [44, 36], [24, 36]] },
    { id: 'bed', name: 'Bedroom', temp: 69, floor: '#a89d92', ents: ['light.bed', 'fan.bed'], pts: [[0, 0], [20, 0], [20, 16], [0, 16]] },
    { id: 'bath', name: 'Bathroom', minor: 1, temp: 71, floor: '#b9c4c6', ents: ['light.bath'], pts: [[20, 0], [30, 0], [30, 16], [20, 16]] },
    { id: 'study', name: 'Study', temp: 70, floor: '#c29d72', ents: ['light.study'], pts: [[30, 0], [44, 0], [44, 16], [30, 16]] }],
  foot: [[0, 0], [44, 0], [44, 36], [0, 36]],
  walls: [
    [0, 0, 44, 0, [[6, 5, 'w'], [23, 2.5, 'w'], [34, 5, 'w']]], [44, 0, 44, 36, [[5, 4, 'w'], [23, 6, 'w']]], [0, 36, 44, 36, [[4, 6, 'w'], [17, 3.2, 'd'], [29, 8, 'w']]], [0, 0, 0, 36, [[5, 5, 'w'], [22, 7, 'w']]],
    [0, 16, 44, 16, [[13, 2.8, 'd'], [21, 2.6, 'd'], [34, 2.8, 'd']]], [20, 0, 20, 16, []], [30, 0, 30, 16, []], [24, 16, 24, 36, [[6, 9, 'd']]]],
  lamps: { 'light.living': [12, 26], 'light.kitchen_1': [30, 26], 'light.kitchen_2': [38, 26], 'light.bed': [10, 8], 'light.bath': [25, 8], 'light.study': [37, 8] },
  fixed: { 'climate.home': [23.6, 18.5], 'media_player.living_tv': [.4, 19.5], 'binary_sensor.front_person': [16.2, 36.3] },
  names: { 'light.living': 'Living room light', 'light.kitchen_1': 'Kitchen light 1', 'light.kitchen_2': 'Kitchen light 2', 'light.bed': 'Bedroom light', 'light.bath': 'Vanity light', 'light.study': 'Desk light', 'binary_sensor.front_person': 'Front doorbell' },
  demoOn: ['light.living', 'light.kitchen_1', 'light.bath'], buttons: [{ name: 'Blue study', slot: 'light.study', color: [220, 80], brightness: 120 }],
  main: 'kitchen', spill: {}, yard: [6.7, 5.5, 15], view: [6.7, .6, 5.2, .72],
  slabs: [['drive', [[16, 36], [21, 36], [23, 64], [15, 64]], -.06, .05], ['base', [[0, 0], [44, 0], [44, 36], [0, 36]], -.05, .1]], planks: [[0, 16, 24, 36], [30, 0, 44, 16]],
  roofs: [[0, 0, 44, 36], [6, 14, 30, 38, 1]], doors: { front: [17.1, 36] }, fans: [['fan.bed', 10, 8]], trees: [[-10, 8, 1.2, 0], [54, 30, 1.3, 1], [30, -11, 1.4, 0]],
  dogs: [{ coat: '#c08a4a', chest: '#ead9bd', legs: '#d9b27c', fluff: .6, collar: '#3f6fa8', tongue: true }, { size: .8, seed: 4, coat: '#e9e4da', patch: '#7a5a3a', ears: 'up' }, { kind: 'cat', size: .6, coat: '#c98f4e', stripes: '#8f5a28', lazy: 5, rooms: ['living', 'kitchen'] }], naps: [[19, 26, .48, 0], [6, 8, .62, 0]],
  paints: ['#ffffff', '#8c9aa5', '#a0744a', '#5d6f78', '#e9e4da', '#25262b', '@leaf'],
  decor: [box(4, 12, 26, 2.6, .02, 2.8, .1), box(3, 19, 26, .9, .4, 2.4), box(3, 20.2, 26, .25, .8, 2.4), box(2, 13, 26, .7, .34, 1.2), box(0, 1.2, 26, .45, .5, 2.6),
    box(0, 42.5, 26, .65, .85, 4.6), box(0, 33, 26, .9, .85, 2.2), box(2, 33, 26, 1, .05, 2.3, .93), box(5, 42.5, 21, .6, .04, .6, .93), box(1, 42.4, 33.500, .75, 1.4, .8),
    box(2, 7, 6, 1.9, .3, 2.1), box(0, 7, 6.2, 1.8, .28, 1.95, .34), box(1, 7, 7.6, 1.85, .1, 1.2, .58), box(2, 7, 2.4, 1.95, 1, .1), box(2, 18.5, 8, .5, 1.1, 1.8),
    box(0, 22, 5, .6, .8, 1.5), box(0, 27.8, 4, .8, .55, 1.6), box(2, 38, 2.4, 1.7, .06, .7, .72), box(5, 38, 1.7, .7, .42, .05, .85), box(5, 37, 5.2, .5, .45, .5), box(4, 42.6, 12, .4, 1.3, 1.6),
    [6, ['i', .4, 1], 1.5, .18, 11.6], [6, ['i', .4, 1], 3, .18, 11.6], [6, ['i', .4, 1], 9, .18, 11.6], [6, ['i', .4, 1], 11, .18, 11.6]]
}
