const VERSION = '__VERSION__', PAGE = __PAGE__
const css = `:host{display:block}iframe{display:block;width:100%;height:calc(100vh - var(--header-height,56px));border:0;background:#0e0f11}:host([small]) iframe{height:480px}:host([full]) iframe{position:fixed;inset:0;height:100vh;height:100dvh;z-index:9}`

class LivingHomeCard extends HTMLElement {
  setConfig(config) {
    if (config.house && !(config.house.rooms?.length && config.house.foot && config.house.walls && config.house.lamps && config.house.yard && config.house.view)) throw new Error('The house settings are incomplete')
    if (config.house) readSlots(config.slots)
    const text = JSON.stringify(config); if (text === this.text) return
    this.text = text; this.config = config; if (this.isConnected) this.start()
  }
  set hass(hass) { this._hass = hass; this.backend?.update(hass) }
  connectedCallback() { this.start() }
  disconnectedCallback() { this.stop() }
  getCardSize() { return 12 }
  getGridOptions() { return { columns: 'full', rows: 'auto' } }
  static getStubConfig() { return {} }

  start() {
    this.stop(); if (!this.config) return
    const live = !!this.config.house, house = structuredClone(this.config.house || SAMPLE)
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' }), frame = document.createElement('iframe')
    frame.title = 'Living Home'; frame.allow = 'autoplay; fullscreen'
    if (live) { this.backend = new Backend(this.config, house); if (this._hass) this.backend.update(this._hass) }
    // The page runs in its own frame so its styles and Home Assistant's never mix. This is all it can reach.
    this.host = frame.home = { live, house, api: this.backend?.api, lists: this.backend && listsApi(this.backend), listen: fn => this.backend.listen(fn), full: on => this.toggleAttribute('full', on) }
    frame.srcdoc = PAGE; root.innerHTML = `<style>${css}</style>`; root.append(frame)
    if (live) this.timer = setInterval(() => this.fresh(), 60000)
  }
  stop() { clearInterval(this.timer); this.backend?.close(); this.backend = null; this.shadowRoot?.replaceChildren() }

  // A screen on the wall reloads itself once an update is installed and nobody is touching it.
  async fresh() {
    if (!this.host?.idle?.() || document.hidden) return
    const all = await this._hass.callWS({ type: 'lovelace/resources' }).catch(() => []), mine = all.find(r => r.url.includes('/living-home-card.js'))?.url
    if (!mine) return
    // What this screen is running. Not simply the first address seen: the update may have been installed before the first check.
    const now = [...document.scripts].map(x => x.getAttribute('src') || '').find(x => x.includes('/living-home-card.js'))
    this.loaded ??= now ? new URL(now, location.href).href : new URL(mine, location.href).href
    const next = new URL(mine, location.href).href; if (this.loaded === next) return
    if (sessionStorage.getItem('living-home-update') === next) return // tried once already, so never reload in circles
    sessionStorage.setItem('living-home-update', next); location.reload()
  }
}
if (!customElements.get('living-home-card')) customElements.define('living-home-card', LivingHomeCard)
window.customCards = window.customCards || []
window.customCards.push({ type: 'living-home-card', name: 'Living Home', description: '3D home dashboard' })
console.info('Living Home ' + VERSION)
