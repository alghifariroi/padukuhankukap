/* Padukuhan Kukap: supaya website tetap bisa dibuka saat tidak ada internet.
   - Halaman selalu diambil dari internet lebih dulu. Simpanan hanya dipakai bila internet mati atau lebih dari 8 detik tidak menjawab.
   - Dashboard, formulir, dan data dari Google tidak disentuh dan tidak disimpan di sini.
   - Untuk mematikan fitur ini di semua HP pengunjung, ubah AKTIF menjadi false lalu unggah. Jangan hanya menghapus berkasnya. */
const AKTIF = true, VERSI = '1';
const HALAMAN = 'kukap-halaman-' + VERSI, BERKAS = 'kukap-berkas-' + VERSI, TUNGGU = 8000;
const AWAL = ['/', '/peta-situs.json', '/manifest.webmanifest', '/ikon-192.png'];
const CDN = /^https:\/\/cdn\.jsdelivr\.net\/npm\/(@fontsource|leaflet@)/;

self.addEventListener('install', e => {
  self.skipWaiting(); if (!AKTIF) return;
  e.waitUntil(caches.open(HALAMAN).then(c => Promise.all(AWAL.map(async u => {
    const r = await fetch(u); if (r.ok && !r.redirected) await c.put(u, r); else if (u === '/') throw new Error('beranda ' + r.status);
  }))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  const pakai = AKTIF ? [HALAMAN, BERKAS] : [];
  await Promise.all((await caches.keys()).filter(k => k.startsWith('kukap-') && !pakai.includes(k)).map(k => caches.delete(k)));
  if (AKTIF) await self.clients.claim(); else await self.registration.unregister();
})()));

const dariInternet = (q, batas) => new Promise((ya, tidak) => { const j = batas && setTimeout(() => tidak(new Error('lama')), batas); fetch(q).then(ya, tidak).finally(() => clearTimeout(j)); });

/** Semua menu bisa ditampilkan dari beranda yang tersimpan. Alamat seperti /layanan/ dicari rutenya di peta-situs.json. */
async function dariSimpanan(u) {
  const c = await caches.open(HALAMAN), b = await c.match('/'); if (!b) return Response.error();
  if (u.pathname === '/') return b;
  let r = ''; try {
    const p = await (await c.match('/peta-situs.json')).json();
    r = Object.keys(p.rute || {}).find(k => p.rute[k] === u.pathname) || '';
    if (!r) for (const k in p.hal || {}) for (const i in p.hal[k]) if (p.hal[k][i].p === u.pathname) r = `#/${k === 'seni-budaya' ? 'seni' : k}/${encodeURIComponent(i)}`;
  } catch (e) { }
  return Response.redirect('/' + (r || '#/'), 302);
}
let lama = 0; // saat terakhir internet tidak menjawab: pengalihan ke beranda tersimpan tidak perlu menunggu dua kali
async function halaman(e, u) {
  if (Date.now() - lama < 5000) { lama = 0; return dariSimpanan(u); }
  try {
    const r = await dariInternet(e.request, TUNGGU);
    if (u.pathname === '/' && r.ok && !r.redirected) { const s = r.clone(); e.waitUntil(caches.open(HALAMAN).then(c => c.put('/', s))); }
    return r.status >= 500 ? await dariSimpanan(u) : r;
  } catch (x) { if (x.message === 'lama' && u.pathname !== '/') lama = Date.now(); return dariSimpanan(u); }
}
/** Berkas yang isinya tidak pernah berubah pada alamat yang sama: huruf, Leaflet, dan aset bernomor versi. Versi lama dibuang. */
async function berkas(e, u) {
  const c = await caches.open(BERKAS), ada = await c.match(u.href); if (ada) return ada;
  const r = await fetch(u.origin === location.origin ? e.request : new Request(u.href, { mode: 'cors', credentials: 'omit' }));
  if (r.ok) { const s = r.clone(); e.waitUntil((async () => { if (u.origin === location.origin) await Promise.all((await c.keys()).filter(k => new URL(k.url).pathname === u.pathname).map(k => c.delete(k))); await c.put(u.href, s); })()); }
  return r;
}
async function segar(e, u) {
  const c = await caches.open(HALAMAN); try { const r = await fetch(e.request); if (r.ok) { const s = r.clone(); e.waitUntil(c.put(u.pathname, s)); } return r; } catch (x) { return (await c.match(u.pathname)) || Response.error(); }
}

self.addEventListener('fetch', e => {
  const q = e.request; if (!AKTIF || q.method !== 'GET') return; const u = new URL(q.url);
  if (CDN.test(q.url)) return e.respondWith(berkas(e, u));
  if (u.origin !== location.origin || u.pathname.startsWith('/dashboard')) return;
  if (q.mode === 'navigate') { if (!/\.\w+$/.test(u.pathname)) e.respondWith(halaman(e, u)); return; }
  if (/^\/aset\/situs\.(js|css)$/.test(u.pathname) && u.searchParams.has('v')) return e.respondWith(berkas(e, u));
  if (AWAL.includes(u.pathname) && u.pathname !== '/') e.respondWith(segar(e, u));
});
