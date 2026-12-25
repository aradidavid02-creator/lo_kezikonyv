// Csak a GitHub Pages változat tölti be: képelemzés a látogató saját Anthropic API-kulcsával.
// A kulcs csak ennek a böngészőlapnak a munkamenetében él, a repóba soha ne írj bele kulcsot.
window.LO_KULCS = {
  modell: 'claude-sonnet-5-6',
  get() { try { return sessionStorage.getItem('lo-kulcs') || ''; } catch { return this._k || ''; } },
  set(k) { this._k = k; try { k ? sessionStorage.setItem('lo-kulcs', k) : sessionStorage.removeItem('lo-kulcs'); } catch {} },
  async kerdez(rendszer, uzenetek, kepek) {
    const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
    const adat = await Promise.all(kepek.map(b64));
    const msgs = uzenetek.map((m, i) => i < uzenetek.length - 1 || !adat.length ? m : {
      role: m.role,
      content: [...adat.map(d => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: d } })), { type: 'text', text: m.content }]
    });
    const v = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': this.get(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: this.modell, max_tokens: 4000, system: rendszer, messages: msgs })
    });
    if (v.status === 401) throw new Error('Az API-kulcs nem érvényes.');
    if (!v.ok) throw new Error('Az AI most nem válaszol (' + v.status + '). Próbáld újra később.');
    return (await v.json()).content.filter(c => c.type === 'text').map(c => c.text).join('\n');
  }
};
