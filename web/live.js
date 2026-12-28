/* =====================================================================
   16. MODE LIVE
   Dipakai bila MODE = 'live'. Semua aksi Service diganti panggilan ke backend; tampilan tetap sama.
   Store.db hanya salinan data dari server, tidak ada pesanan yang disimpan di browser.
   ===================================================================== */
const Live = {
  gateway: { ready: false }, left: 0, quotes: {}, rev: 0, cfgAt: 0, proofs: {}, busy: false,
  async api(method, path, data, headers = {}) {
    let r; const raw = data instanceof Blob;
    try { r = await fetch(CONFIG.API_BASE_URL + path, { method, credentials: 'same-origin', headers: { ...(data && !raw && { 'Content-Type': 'application/json' }), ...headers }, body: data === undefined ? undefined : raw ? data : JSON.stringify(data) }); }
    catch { throw new Error('Tidak bisa menghubungi server. Periksa koneksi internetmu.'); }
    const j = await r.json().catch(() => ({})); if (r.ok) return j;
    if (r.status === 401 && path !== '/admin/login') { Session.set(null); go('#/admin-masuk'); }
    throw Object.assign(new Error(j.message || 'Server sedang bermasalah. Coba lagi.'), { status: r.status });
  },
  /* Kirim berkas berpotongan, tiga sekaligus, dengan percobaan ulang. Hasilnya kode unggahan. */
  async upload(file) {
    const SIZE = 1.5 * 1048576, up = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''), n = Math.ceil(file.size / SIZE); let i = 0;
    const work = async () => { while (i < n) { const k = i++; for (let t = 0; ; t++) try { await this.api('PUT', `/uploads/${up}/${k}`, file.slice(k * SIZE, (k + 1) * SIZE)); break; } catch (e) { if (t > 1 || (e.status && e.status < 500)) throw e; await new Promise(r => setTimeout(r, 700 * (t + 1))); } } };
    await Promise.all([work(), work(), work()]); return up;
  },
  head: x => encodeURIComponent(JSON.stringify(x)),
  token: o => ({ 'X-Order-Token': Access.all()[o.id] || o.token }),
  put(o) { const l = Store.db.orders, i = l.findIndex(x => x.id === o.id); i < 0 ? l.push(o) : l[i] = o; return o; },
  async config() { const c = await this.api('GET', '/config'); Object.assign(S(), c.settings); this.gateway = c.gateway; this.left = c.left; this.push.key = c.push; this.cfgAt = Date.now(); if (!Session.admin()) Store.db.testimonials = c.testimonials; },
  async mine() {
    const g = Access.all(); if (!Object.keys(g).length) return; const r = await this.api('POST', '/orders/mine', { grants: g }), ok = new Set(r.orders.map(o => o.id));
    for (const id of Object.keys(g).slice(-30)) if (!ok.has(id)) { Access.drop(id); if (!Session.admin()) Store.db.orders = Store.db.orders.filter(o => o.id !== id); }
    if (!Session.admin()) r.orders.forEach(o => this.put(o)); Store.db.notices = [...Store.db.notices.filter(n => n.to === 'admin'), ...r.notices];
  },
  async admin() { const s = await this.api('GET', '/admin/state'); Object.assign(S(), s.settings); Object.assign(this, { rev: s.rev, gateway: s.gateway, left: s.left }); Store.db.orders = s.orders; Store.db.testimonials = s.testimonials; Store.db.notices = [...Store.db.notices.filter(n => n.to !== 'admin'), ...s.notices]; },
  async order(id, act, data, headers) { const o = Service.get(id), r = await this.api('POST', `/orders/${id}/${act}`, data, { ...this.token(o), ...headers }); return this.put(r); },
  async act(id, act, data) { this.put(await this.api('POST', `/admin/orders/${id}/${act}`, data)); await this.admin(); },
  /* Perbarui diam-diam, kecuali pengguna sedang mengisi formulir atau membuka dialog. */
  async poll() {
    if (this.busy || document.hidden) return; this.busy = true;
    try {
      const before = JSON.stringify([Store.db.orders, Store.db.notices.length, this.left]);
      if (adminView() && Session.admin()) { const { rev } = await this.api('GET', '/admin/rev'); if (rev !== this.rev) await this.admin(); }
      else { if (Service.mine().some(isOpen)) await this.mine(); if (Date.now() - this.cfgAt > 6e4) await this.config(); }
      if (JSON.stringify([Store.db.orders, Store.db.notices.length, this.left]) !== before && !$('#main form:not([data-live]):not([data-form=track])') && !$('#dlg').open && ($('#pop')?.hidden ?? true) && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) render(true);
      announce();
    } catch { /* jaringan putus sebentar: coba lagi di putaran berikutnya */ } finally { this.busy = false; }
  },
  /* Web Push. Langganan dikaitkan ke tiap pesanan yang masih berjalan di perangkat ini. */
  push: {
    key: '', reg: null, sub: null,
    ok: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    state() { return !this.ok() ? (/iPhone|iPad/.test(navigator.userAgent) ? 'ios' : '') : Notification.permission === 'denied' ? 'blocked' : this.sub && Notification.permission === 'granted' ? 'on' : 'off'; },
    async init() { if (!this.ok()) return; try { this.reg = await navigator.serviceWorker.register('/sw.js'); this.sub = await this.reg.pushManager.getSubscription(); if (this.state() === 'on' && $('.nbox')) render(true); } catch { /* notifikasi hanya pelengkap */ } },
    attach(o) { return this.state() === 'on' && isOpen(o) ? Live.api('POST', `/orders/${o.id}/push`, this.sub.toJSON(), Live.token(o)) : null; },
    async enable() {
      const p = await Notification.requestPermission(); if (p !== 'granted') { render(true); throw new Error('Izin notifikasi belum diberikan.'); }
      this.reg ||= await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; const b = atob(this.key.replace(/-/g, '+').replace(/_/g, '/'));
      try { this.sub = await this.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(b, c => c.charCodeAt(0)) }); } catch { throw new Error('Browser ini tidak bisa menerima notifikasi.'); }
      for (const o of Service.mine()) await this.attach(o);
    },
    async disable() { const s = this.sub; this.sub = null; if (!s) return; for (const o of Service.mine()) await Live.api('POST', `/orders/${o.id}/push-off`, { endpoint: s.endpoint }, Live.token(o)).catch(() => {}); await s.unsubscribe(); }
  },
  async boot() {
    Store.db = { orders: [], notices: [], testimonials: [], settings: defaultSettings() }; Store.save = () => true;
    $('#app').innerHTML = '<div class="boot" role="status">Memuat…</div>';
    try { await Promise.all([this.config(), this.mine()]); if (Session.admin()) await this.admin().catch(e => { if (e.status !== 401) throw e; }); }
    catch (e) { $('#app').innerHTML = `<div class="boot"><div class="card" style="max-width:440px">${empty('circle-alert', 'Website belum bisa dimuat', esc(e.message), `<span class="row" style="justify-content:center"><button class="btn btn-p" data-act="reload">Coba lagi</button><a class="btn btn-s" href="${esc(Integrations.whatsapp.link(''))}">Hubungi admin</a></span>`)}</div></div>`; return; }
    render(); this.push.init(); setInterval(() => this.poll(), 15000); document.addEventListener('visibilitychange', () => this.poll());
  }
};
Object.assign(actions, { reload: () => location.reload(), async notifOn() { await Live.push.enable(); render(true); toast('Notifikasi aktif di perangkat ini.'); }, async notifOff() { await Live.push.disable(); render(true); toast('Notifikasi dimatikan.'); } });
if (LIVE) {
  const seen = () => { try { return +localStorage.getItem('teliteks:dibaca:' + (adminView() ? 'a' : 'p')) || 0; } catch { return 0; } };
  quoteFor = name => {
    const f = S().offer, base = service().price, k = nameKey(name), on = f.on && f.price < base, blank = { ok: on && Live.left > 0, left: Live.left, used: 0, base, price: on && Live.left > 0 ? f.price : base, times: f.times, quota: f.quota, chance: 1 };
    if (k.length < 2 || !on) return blank; const hit = Live.quotes[k]; if (hit && Date.now() - hit.at < 6e4) return hit;
    clearTimeout(Live.qt); Live.qt = setTimeout(async () => { try { Live.quotes[k] = { ...await Live.api('POST', '/quote', { name: k }), at: Date.now() }; if ($('#slot-sum') && nameKey(ui.order?.name) === k) slot('slot-sum', sumSlot()); } catch { /* harga pasti dihitung lagi saat pesanan dibuat */ } }, 350);
    return blank;
  };
  proofSrc = o => {
    if (!o.payment.proof) return ''; if (adminView()) return `${CONFIG.API_BASE_URL}/admin/orders/${o.id}/files/proof?v=${o.payment.submittedAt}`;
    const k = o.id + o.payment.submittedAt; if (Live.proofs[k]) return Live.proofs[k];
    fetch(`${CONFIG.API_BASE_URL}/orders/${o.id}/files/proof`, { headers: Live.token(o) }).then(r => r.ok ? r.blob() : null).then(b => { if (!b) return; Live.proofs[k] = URL.createObjectURL(b); $$('img.proof').forEach(i => { if (i.alt.includes(o.id)) i.src = Live.proofs[k]; }); }).catch(() => {});
    return 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  };
  Object.assign(Integrations.files, {
    init() {},
    async get(kind, id) {
      const key = kind + ':' + id; if (this.map.has(key)) return this.map.get(key); const o = Service.get(id), adm = adminView();
      const part = async n => { const r = await fetch(`${CONFIG.API_BASE_URL}${adm ? '/admin' : ''}/orders/${id}/files/${kind}?part=${n}`, { headers: adm ? {} : Live.token(o) }); if (r.status === 404) return null; if (!r.ok) throw new Error('Berkas belum bisa diambil. Coba lagi.'); return r; };
      const r = await part(0); if (!r) return null; const rest = await Promise.all(Array.from({ length: +r.headers.get('x-parts') - 1 }, (_, i) => part(i + 1))); if (rest.includes(null)) return null;
      const f = new File(await Promise.all([r, ...rest].map(x => x.blob())), kind === 'report' ? o.result.report.name : o.file.name, { type: r.headers.get('x-type') }); this.map.set(key, f); return f;
    }
  });
  Object.assign(Integrations.payment, { ready: () => Live.gateway.ready, createCharge: o => Live.api('POST', `/orders/${o.id}/pay`, {}, Live.token(o)), status: o => Live.api('POST', `/orders/${o.id}/check`, {}, Live.token(o)) });
  Object.assign(Service, {
    loginAdminDemo() { throw new Error('Akses demo tidak tersedia.'); },
    async login(password) { await Live.api('POST', '/admin/login', { password }); Session.set(true); await Live.admin(); },
    async logout() { Session.set(null); await Live.api('POST', '/admin/logout', {}).catch(() => {}); Store.db.orders = []; Store.db.notices = []; Integrations.files.map.clear(); await Promise.all([Live.config(), Live.mine()]); },
    async lookup(id, name) { const o = await Live.api('POST', '/lookup', { id, name }); Access.grant(o); if (!Session.admin()) Live.put(o); return o; },
    async openLink(id, token) { const g = Access.all(); Access.save({ ...g, [id]: token }); await Live.mine(); return id in Access.all(); },
    async create(d) { const o = await Live.api('POST', '/orders', { name: d.name, fileName: d.file.name, consent: d.consent, upload: await Live.upload(d.file) }); Access.grant(o); Integrations.files.put('doc', o.id, d.file); Live.quotes = {}; Live.put(o); Live.config().catch(() => {}); Live.push.attach(o)?.catch(() => {}); return o; },
    async submitProof(id, { method, amount, proof }) { return Live.order(id, 'proof', await (await fetch(proof.data)).blob(), { 'X-Proof': Live.head({ methodId: method.id, amount }) }); },
    logWa(id) { Live.order(id, 'wa', {}).catch(() => {}); },
    async cancelMine(id) { await Live.order(id, 'cancel', {}); Live.quotes = {}; await Live.config(); },
    async deleteDoc(id) { await Live.order(id, 'drop-doc', {}); Integrations.files.drop('doc', id); },
    async offerSample(id) { await Live.order(id, 'sample', {}); },
    gatewayPaid(id, r) { if (r.payment?.state !== 'verified') return false; Live.put(r); return true; },
    approve: (id, note) => Live.act(id, 'approve', { note }), reject: (id, note) => Live.act(id, 'reject', { note }), setStatus: (id, status, note) => Live.act(id, 'status', { status, note }), setDue: (id, at) => Live.act(id, 'due', { at }), logDelivery: (id, text) => Live.act(id, 'log', { text }),
    async saveResult(id, { similarity, parts, meta, checkedAt, note, file }, finish) { await Live.api('PUT', `/admin/orders/${id}/result`, { similarity, parts, meta, checkedAt, note, finish, fileName: file?.name, upload: file ? await Live.upload(file) : undefined }); if (file) Integrations.files.put('report', id, file); await Live.admin(); },
    async remove(id) { await Live.api('DELETE', `/admin/orders/${id}`); for (const k of ['doc', 'report']) Integrations.files.drop(k, id); await Live.admin(); },
    async addSample(t) { await Live.api('POST', '/admin/testimonials', t); await Live.admin(); }, async setTestimonial(id, approved) { await Live.api('PATCH', '/admin/testimonials/' + id, { approved }); await Live.admin(); }, async dropTestimonial(id) { await Live.api('DELETE', '/admin/testimonials/' + id); await Live.admin(); },
    async saveSettings(patch) { await Live.api('PUT', '/admin/settings', patch); await Live.admin(); return true; },
    notices() { const my = Access.all(), adm = adminView(), t = seen(); return Store.db.notices.filter(n => adm ? n.to === 'admin' : n.to in my).map(n => ({ ...n, read: n.at <= t })).sort((a, b) => b.at - a.at); },
    readAll() { try { localStorage.setItem('teliteks:dibaca:' + (adminView() ? 'a' : 'p'), Date.now()); } catch { /* abaikan */ } },
    applyRetention() {}
  });
  Live.boot();
} else { Store.load(); Integrations.files.init(); Service.applyRetention(); render(); }
