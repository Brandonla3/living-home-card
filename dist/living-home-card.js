class LivingHomeCard extends HTMLElement {
  setConfig(config) { this.config = config; }
  set hass(hass) {
    if (this.done) return;
    this.done = true;
    this.innerHTML = '<ha-card><div style="padding:24px">Living Home test card 0.0.1 is installed.</div></ha-card>';
  }
  getCardSize() { return 2; }
}
if (!customElements.get('living-home-card')) customElements.define('living-home-card', LivingHomeCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'living-home-card', name: 'Living Home', description: '3D home dashboard' });
