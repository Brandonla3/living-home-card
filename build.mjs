// Puts the page, the sample house and the Home Assistant code into one file: dist/living-home-card.js
import { readFileSync, writeFileSync } from 'node:fs'
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), plain = f => read(f).replace(/^export /gm, '')
const page = JSON.stringify(read('src/page.html').replace('/*DOGS*/', () => plain('src/dogs.js'))).replace(/\u2028|\u2029/g, c => '\\u' + c.charCodeAt().toString(16)), { version } = JSON.parse(read('package.json'))
const out = `(() => {\n${plain('src/sample.js')}\n${plain('src/backend.js')}\n${plain('src/lists.js')}\n${read('src/card.js').replace('__VERSION__', () => version).replace('__PAGE__', () => page)}})()\n`
const safe = out.replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt().toString(16).padStart(4, '0')) // plain letters only, so no server can garble them
writeFileSync(new URL('dist/living-home-card.js', import.meta.url), safe); console.log('Built', version, Math.round(out.length / 1024) + ' KB')
