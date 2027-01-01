/* Membuat halaman yang bisa dibaca Google dari isi website Padukuhan Kukap.
   Dijalankan otomatis oleh GitHub (lihat .github/workflows/halaman-google.yml). Tidak perlu diubah atau dijalankan sendiri.
   Yang diambil hanya data yang memang tampil di website: berita, pengumuman, galeri, seni budaya, edukasi, dan profil.
   Nama penerima bantuan, nama warga, dan nomor WhatsApp tidak pernah ditulis di sini. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = new Date(Date.now() + 252e5).toISOString().slice(0, 10);
const SITUS = 'https://' + (fs.existsSync('CNAME') ? fs.readFileSync('CNAME', 'utf8').trim() : 'padukuhankukap.web.id');
const BERKAS = 'peta-situs.json';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tgl = s => /^\d{4}-\d\d-\d\d/.test(s || '') ? `${+s.slice(8, 10)} ${BLN[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : '';
const slug = n => String(n).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const slugWeb = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); // sama dengan slug() di index.html
const potong = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;
const baris = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);

/* ---------- tulisan ---------- */
const RATA = { tengah: 'rtt', kanan: 'rtk', rata: 'rtr' };
/** Memisahkan tanda perataan menjadi [kelas, sisa tulisan]. */
const rataBaris = t => { const m = /^\[(tengah|kanan|rata)\]\s*/.exec(t); return m ? [RATA[m[1]], t.slice(m[0].length)] : ['', t]; };
const RE_TAUT = /\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:|tel:|#\/)[^\s)]+)\)/g;
function gayaTeks(s) {
  const a = [];
  return esc(String(s).replace(/\\\*/g, '\u0002').replace(RE_TAUT, (m, t, u) => { a.push(u); return `\u0003${a.length - 1}\u0004${t}\u0005`; }))
    .replace(/\*\*(.+?)\*\*(?!\*)/g, '<b>$1</b>').replace(/\*([^\s*](?:[^*]*[^\s*])?)\*/g, '<i>$1</i>')
    .replace(/\u0003(\d+)\u0004/g, (m, i) => `<a href="${esc(a[i])}"${a[i][0] === '#' ? '' : ' target="_blank" rel="noopener"'}>`).replace(/\u0005/g, '</a>').replace(/\u0002/g, '*');
}
/** Satu baris menjadi [jenis, isi, nomor]. */
const jenisBaris = x => { let m; return (m = /^####\s+(.+)/.exec(x)) ? ['h4', m[1]] : (m = /^###\s+(.+)/.exec(x)) ? ['h3', m[1]] : (m = /^##\s+(.+)/.exec(x)) ? ['h2', m[1]] : (m = /^[-•]\s+(.+)/.exec(x)) ? ['ul', m[1]] : (m = /^(\d{1,3})[.)]\s+(.+)/.exec(x)) ? ['ol', m[2], +m[1]] : ['p', x]; };
function susunTeks(s, h2 = 'h2', h3 = 'h3', h4 = 'h4') {
  const hd = { h2, h3, h4 }; let h = '', d = '';
  const ttp = () => { if (d) h += `</${d}>`; d = ''; };
  String(s || '').split('\n').map(x => x.trim()).filter(Boolean).forEach(x => {
    const [j, t0, n] = jenisBaris(x), [r, t] = rataBaris(t0), kr = r ? ` class="${r}"` : '';
    if (j === 'ul' || j === 'ol') { if (d !== j) { ttp(); h += `<${j} class="tds"${n > 1 ? ` start="${n}"` : ''}>`; d = j; } h += `<li${kr}>${gayaTeks(t)}</li>`; return; }
    ttp(); h += j === 'p' ? `<p${kr}>${gayaTeks(t)}</p>` : `<${hd[j]} class="tj${j[1]}${r ? ' ' + r : ''}">${gayaTeks(t)}</${hd[j]}>`;
  });
  ttp(); return h;
}
const adaHtml = s => /^\s*<(p|h[1-6]|ul|ol|div|blockquote|figure|hr|span|b|i|u|s|a)\b/i.test(s || '');
const buka = s => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
/** Tulisan HTML dari dashboard dibaca ulang. Hanya tanda yang dikenal yang dilewatkan, selebihnya dibuang. */
function saringHtml(s) {
  const boleh = /^(p|h2|h3|h4|ul|ol|li|b|i|u|s|a|blockquote|figure|figcaption|hr|br|img)$/, tumpuk = []; let h = '', buang = 0;
  String(s).replace(/<!--[\s\S]*?-->/g, '').replace(/<\/?([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>|[^<]+|</gi, (m, t, a) => {
    if (!t) { if (!buang) h += esc(buka(m)); return ''; }
    t = t.toLowerCase(); const ttp = m[1] === '/';
    if (/^(script|style|iframe|object|svg|template|noscript|title|textarea)$/.test(t)) { buang = Math.max(0, buang + (ttp ? -1 : 1)); return ''; }
    if (buang || !boleh.test(t)) return '';
    if (ttp) { const i = tumpuk.lastIndexOf(t); if (i >= 0) while (tumpuk.length > i) h += `</${tumpuk.pop()}>`; return ''; }
    const at = n => { const r = new RegExp('(?:^|\\s)' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(a); return r ? buka(r[1] ?? r[2]) : ''; };
    if (t === 'img') { const u = at('src'); if (GFOTO.test(u)) h += `<img src="${esc(u)}" alt="${esc(at('alt'))}">`; return ''; }
    if (t === 'hr' || t === 'br') { h += `<${t}>`; return ''; }
    const u = t === 'a' ? at('href') : '', yt = t === 'figure' && /^[\w-]{11}$/.test(at('data-yt')) ? at('data-yt') : '', kl = at('class').split(/\s+/).filter(x => /^(rtt|rtk|rtr)$/.test(x)).join(' ');
    h += `<${t}${kl ? ` class="${kl}"` : ''}${t === 'a' && /^(https?:\/\/|mailto:|tel:|#\/)/.test(u) ? ` href="${esc(u)}"` : ''}${t === 'ol' && +at('start') > 1 ? ` start="${+at('start')}"` : ''}>`; tumpuk.push(t);
    if (yt) h += `<iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="Video" loading="lazy" allowfullscreen></iframe>`;
    return '';
  });
  while (tumpuk.length) h += `</${tumpuk.pop()}>`;
  return h;
}
const para = s => (adaHtml(s) ? saringHtml(s) : susunTeks(s)).replace(/href="#\//g, 'href="/#/');
const polos = s => (adaHtml(s) ? buka(String(s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|h\d|li|figcaption|blockquote)>/gi, ' ').replace(/<[^>]*>/g, '')) : String(s || '').replace(RE_TAUT, '$1').replace(/\\\*/g, '\u0002').replace(/\*+/g, '').replace(/\u0002/g, '*').replace(/^[ \t]*(#{2,4}|[-•])[ \t]+/gm, '').replace(/\[(tengah|kanan|rata)\]\s*/g, '')).replace(/\s+/g, ' ').trim();

/* ---------- foto: disalin ke folder foto/ supaya bisa masuk Google Gambar ---------- */
const GFOTO = /^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+(=w\d+)?$/;
function ukuran(b) {
  try {
    if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    for (let i = 2; b[0] === 0xff && b[1] === 0xd8 && i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; if (m === 0xff) { i++; continue; } i += 2 + b.readUInt16BE(i + 2); }
  } catch (e) { }
  return null;
}
async function ambilFoto(u, nama) {
  if (!GFOTO.test(u || '')) return null;
  const k = u.replace(/=w\d+$/, ''), a = P.foto[k];
  if (a && fs.existsSync(a.p)) return { ...a, k };
  try {
    const r = await fetch(k + '=w1200', { signal: AbortSignal.timeout(40000) }), x = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[(r.headers.get('content-type') || '').split(';')[0]];
    if (!r.ok || !x) throw new Error('jawaban ' + r.status);
    const b = Buffer.from(await r.arrayBuffer()); if (b.length > 8e6) throw new Error('berkas terlalu besar');
    const pakai = new Set(Object.values(P.foto).map(y => y.p.replace(/\.\w+$/, ''))); let p = 'foto/' + nama, n = 1; while (pakai.has(p)) p = `foto/${nama}-${++n}`;
    p += '.' + x; fs.mkdirSync('foto', { recursive: true }); fs.writeFileSync(p, b); const z = ukuran(b);
    P.foto[k] = z ? { p, w: z[0], h: z[1] } : { p }; return { ...P.foto[k], k };
  } catch (e) { console.log('Foto dilewati, dicoba lagi nanti:', k, e.message); return null; }
}
async function banyakFoto(a, nama) { const h = []; for (const u of a.filter(Boolean)) { const f = await ambilFoto(u, nama); if (f) h.push(f); } return h; }
const img = (f, alt, x = '') => `<img src="/${f.p}" alt="${esc(alt)}"${f.w ? ` width="${f.w}" height="${f.h}"` : ''}${x}>`;
/** Foto di dalam tulisan ikut disalin. Yang gagal diambil dibuang supaya tidak tampil rusak. */
async function fotoTulisan(h, nama, judul, fs_) {
  for (const m of new Set(h.match(/<img [^>]*>/g) || [])) { const u = buka(/src="([^"]*)"/.exec(m)[1]), al = buka(/alt="([^"]*)"/.exec(m)[1]), f = await ambilFoto(u, nama); if (f) fs_.push(f); h = h.split(m).join(f ? img(f, al || judul, ' loading="lazy"') : ''); }
  return h;
}

/* ---------- halaman ---------- */
const GAYA = `:root{--k:#fff;--t:#12261d;--r:#557064;--l:#eef6fb;--g:#dfe9e4;--h:#07683a;--tua:#04432f}:root[data-tema=gelap]{color-scheme:dark;--k:#13271e;--t:#e6f1eb;--r:#a3bcb0;--l:#0a1711;--g:#274236;--h:#6fdc9f}*{box-sizing:border-box}body{margin:0;background:var(--l);color:var(--t);font:17px/1.7 "Plus Jakarta Sans Variable",system-ui,sans-serif}a{color:var(--h)}.w{max-width:1080px;margin:0 auto;padding:0 20px}.at{background:var(--tua);color:#fff}.at .w{display:flex;align-items:center;gap:10px 26px;flex-wrap:wrap;padding-block:12px}.at a{color:#fff;text-decoration:none}.mr{display:flex;align-items:center;gap:12px;margin-right:auto;line-height:1.3}.mr img{border-radius:10px}.mr b{display:block;font-size:18px}.mr small{font-size:13px;opacity:.85}.at nav{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:15px;font-weight:600}.at nav a{padding:6px 0}.at nav a:hover{text-decoration:underline}.jl{font-size:14px;color:var(--r);margin:22px 0 14px}main{padding-bottom:50px}article,.kt{background:var(--k);border:1px solid var(--g);border-radius:14px;padding:clamp(20px,4vw,40px)}article{max-width:820px;margin:0 auto}h1{font-size:clamp(26px,4vw,38px);line-height:1.25;margin:0 0 10px;text-wrap:balance}h2{font-size:24px;line-height:1.35;margin:1.5em 0 .4em}h3{font-size:19px;margin:1.3em 0 .3em}.i{color:var(--r);font-size:15px;margin:0 0 20px}img{max-width:100%;height:auto;border-radius:10px}article figure{margin:20px 0}figcaption{font-size:14px;color:var(--r)}iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:10px}blockquote{margin:1em 0;padding-left:16px;border-left:3px solid var(--g)}hr{border:0;border-top:1px solid var(--g);margin:24px 0}.rtt{text-align:center}.rtk{text-align:right}.f2{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin:24px 0}.f2 figure{margin:0}.f2 img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}.ds{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:18px;list-style:none;padding:0;margin:26px 0}.ds a{display:block;height:100%;background:var(--k);border:1px solid var(--g);border-radius:14px;overflow:hidden;text-decoration:none;color:var(--t)}.ds a:hover{border-color:var(--h)}.ds img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:0;display:block}.ds span{display:block;padding:16px 18px 18px}.ds b{display:block;line-height:1.4}.ds small{color:var(--r);font-size:14px}.ds p{margin:6px 0 0;font-size:15px;color:var(--r);line-height:1.55}.tb{display:flex;flex-wrap:wrap;gap:10px;margin:28px 0 0}.tb a{background:var(--tua);color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:11px 18px;border-radius:10px}.tb a+a{background:none;color:var(--h);box-shadow:inset 0 0 0 1px var(--g)}.pr{padding:14px 18px;border-radius:10px;background:var(--l)}footer{background:var(--tua);color:#fff;font-size:15px;padding:26px 0}footer a{color:#fff}footer p{margin:4px 0}`;
const JENIS = { berita: 'Berita', pengumuman: 'Pengumuman', galeri: 'Galeri', 'seni-budaya': 'Seni & Budaya', edukasi: 'Edukasi Warga' };
const RUTE = { 'seni-budaya': 'seni' };
let P, S, dibuat = [];
const ld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const tulis = (p, s) => { if (fs.existsSync(p) && fs.readFileSync(p, 'utf8') === s) return; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
function halaman({ al, judul, ket, foto, jenis = 'website', isi, jalan = [], data = [] }) {
  const u = SITUS + al, f = foto ? SITUS + '/' + foto.p : SITUS + '/pratinjau.jpg', jl = [['Beranda', '/'], ...jalan];
  tulis('.' + al + 'index.html', `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(judul)} | ${esc(S.nama)}</title>
<meta name="description" content="${esc(ket)}"><meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${u}"><meta name="theme-color" content="#04432f">
<meta property="og:type" content="${jenis}"><meta property="og:locale" content="id_ID"><meta property="og:site_name" content="${esc(S.nama)}"><meta property="og:title" content="${esc(judul)}"><meta property="og:description" content="${esc(ket)}"><meta property="og:url" content="${u}"><meta property="og:image" content="${f}">${foto && foto.w ? `<meta property="og:image:width" content="${foto.w}"><meta property="og:image:height" content="${foto.h}">` : ''}
<meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/ikon-192.png"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource-variable/plus-jakarta-sans@5/index.css">
<script>try{if(localStorage.getItem('kukap_tema')==='gelap')document.documentElement.dataset.tema='gelap'}catch(e){}</script>
<style>${GAYA}</style>
${[{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [...jl, [judul, al]].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: SITUS + x[1] })) }, ...data].map(ld).join('\n')}
</head><body>
<header class="at"><div class="w"><a class="mr" href="/"><img src="/ikon-192.png" alt="" width="44" height="44"><span><b>${esc(S.nama)}</b><small>${esc(S.wilayah)}</small></span></a><nav aria-label="Menu"><a href="/">Beranda</a>${P.ada.profil ? '<a href="/profil/">Profil</a>' : ''}${Object.keys(JENIS).filter(k => P.ada[k]).map(k => `<a href="/${k}/">${esc(JENIS[k])}</a>`).join('')}</nav></div></header>
<main class="w"><p class="jl">${jl.map(x => `<a href="${x[1]}">${esc(x[0])}</a>`).join(' › ')}</p>
${isi}
</main>
<footer><div class="w"><p><b>${esc(S.nama)}</b>, ${esc(S.wilayah)}</p><p>${esc(S.alamat)}</p><p><a href="/">Buka website lengkap</a> · <a href="/peta-situs/">Peta situs</a> · <a href="/#/kebijakan-privasi">Kebijakan Privasi</a></p></div></footer>
</body></html>
`);
  dibuat.push(al);
}
const tombol = (judul, al, rute, teks = 'Buka di website') => `<p class="tb"><a href="/#/${rute}">${teks}</a><a href="https://wa.me/?text=${encodeURIComponent(judul + '\n' + SITUS + al)}" target="_blank" rel="noopener">Bagikan ke WhatsApp</a></p>`;
const penerbit = () => ({ '@type': 'Organization', name: S.nama, url: SITUS + '/', logo: { '@type': 'ImageObject', url: SITUS + '/ikon-512.png' } });
const gabung = (f, judul) => f.length ? `<div class="f2">${f.map((x, i) => `<figure><a href="/${x.p}">${img(x, `${judul}, foto ${i + 2}`, ' loading="lazy"')}</a></figure>`).join('')}</div>` : '';

/** Alamat yang sudah pernah dipakai tidak berubah walaupun judulnya diperbaiki, supaya tautan yang sudah dibagikan tetap jalan. */
function alamat(k, id, judul) {
  const a = P.hal[k][id]; if (a) return a.p;
  const pakai = new Set(Object.values(P.hal[k]).map(x => x.p)), d = slug(judul).slice(0, 70).replace(/-$/, '') || 'tanpa-judul'; let p = `/${k}/${d}/`, n = 1; while (pakai.has(p)) p = `/${k}/${d}-${++n}/`; return p;
}
/** penuh: jumlah paling banyak yang dikirim server. Isi yang lebih lama dari itu tidak dianggap dihapus. */
async function susun(k, daftar, penuh, buat) {
  const lama = P.hal[k], ada = new Set(daftar.map(x => String(x.id))), tua = daftar.length >= penuh ? daftar.map(x => x.tanggal || '').sort()[0] : null, baru = {};
  for (const [id, x] of Object.entries(lama)) {
    if (ada.has(id) || (tua && (x.t || '') <= tua)) { baru[id] = x; continue; }
    fs.rmSync('.' + x.p, { recursive: true, force: true }); console.log('Dihapus:', x.p);
  }
  P.hal[k] = baru; if (daftar.length || Object.keys(baru).length) P.ada[k] = 1;
  for (const x of daftar) {
    const p = alamat(k, x.id, x.judul); P.hal[k][x.id] = { ...(P.hal[k][x.id] || {}), p, j: x.judul, t: x.tanggal || '' };
    x.p = p; x.buat = async () => { const h = await buat(x, p), e = P.hal[k][x.id]; e.r = h.ket; e.f = h.foto ? h.foto.p : ''; e.fs = h.fs.map(f => f.k); const c = crypto.createHash('sha1').update(JSON.stringify([x.judul, h.isi])).digest('hex').slice(0, 10); if (e.h !== c) { e.h = c; e.u = HARI; } };
  }
}
const urutHal = k => Object.values(P.hal[k]).sort((a, b) => (b.t || '').localeCompare(a.t || ''));
const kartu = x => `<li><a href="${x.p}">${x.f ? img({ p: x.f }, x.j, ' loading="lazy"') : ''}<span><b>${esc(x.j)}</b>${x.t ? `<small>${tgl(x.t)}</small>` : ''}${x.r ? `<p>${esc(potong(x.r, 120))}</p>` : ''}</span></a></li>`;
const idYt = v => (/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(v || '') || [])[1];

async function utama() {
  const api = /const API_URL = '(https:\/\/script\.google\.com\/[^']+)'/.exec(fs.readFileSync('index.html', 'utf8')); if (!api) throw new Error('API_URL di index.html masih kosong.');
  let D; for (let i = 0; i < 4 && !D; i++) { try { const r = await (await fetch(api[1] + '?a=publik', { signal: AbortSignal.timeout(90000) })).json(); if (r.ok && r.data && r.data.set && r.data.set.nama) D = r.data; else throw new Error(r.err || 'data tidak lengkap'); } catch (e) { console.log('Percobaan', i + 1, 'gagal:', e.message); await new Promise(y => setTimeout(y, i * 15000)); } }
  if (!D) { console.log('::warning::Data website belum bisa diambil. Halaman lama dibiarkan dan dicoba lagi pada jam berikutnya.'); return; }
  S = D.set; P = { hal: {}, foto: {} }; if (fs.existsSync(BERKAS)) P = { ...P, ...JSON.parse(fs.readFileSync(BERKAS, 'utf8')) };
  Object.keys(JENIS).forEach(k => { P.hal[k] = P.hal[k] || {}; }); P.ada = { profil: S.profil_singkat || S.sejarah ? 1 : 0 };
  const sekian = s => potong(polos(s), 155), jalan = k => [[JENIS[k], `/${k}/`]], bersih = a => (a || []).filter(x => x.judul && String(x.judul).trim());

  const berita = bersih(D.berita), umum = bersih([...(D.pengumuman || []), ...(D.arsip_pengumuman || [])]), galeri = bersih(D.galeri), edu = bersih(D.edukasi).map(x => ({ ...x, id: slugWeb(x.judul) })), seni = (D.seni || []).filter(x => x.nama).map(x => ({ ...x, id: slugWeb(x.nama), judul: x.nama_resmi || x.nama }));
  await susun('berita', berita, 60, async (x, p) => {
    const n = 'berita-' + p.split('/')[2], f = await banyakFoto([x.foto, ...baris(x.foto_lain)], n), fs_ = [...f], isi = await fotoTulisan(para(x.isi), n, x.judul, fs_), ket = sekian(x.isi) || x.judul;
    halaman({ al: p, judul: x.judul, ket, foto: f[0], jenis: 'article', jalan: jalan('berita'), isi: `<article><h1>${esc(x.judul)}</h1><p class="i"><time datetime="${esc(x.tanggal)}">${tgl(x.tanggal)}</time>${x.kategori ? ' · ' + esc(x.kategori) : ''}${x.penulis ? ' · ' + esc(x.penulis) : ''}</p>${f[0] ? `<figure>${img(f[0], x.judul)}</figure>` : ''}${isi}${gabung(f.slice(1), x.judul)}${tombol(x.judul, p, 'berita/' + encodeURIComponent(x.id))}</article>`,
      data: [{ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: potong(x.judul, 110), description: ket, datePublished: x.tanggal + 'T07:00:00+07:00', image: f.map(y => SITUS + '/' + y.p), author: x.penulis && !/^admin/i.test(x.penulis) ? { '@type': 'Person', name: x.penulis } : penerbit(), publisher: penerbit(), mainEntityOfPage: SITUS + p, inLanguage: 'id' }] });
    return { ket, foto: f[0], fs: fs_, isi };
  });
  await susun('pengumuman', umum, 80, async (x, p) => {
    const n = 'pengumuman-' + p.split('/')[2], f = await banyakFoto([x.foto], n), fs_ = [...f], isi = await fotoTulisan(para(x.isi), n, x.judul, fs_), ket = sekian(x.isi) || x.judul, lewat = x.berakhir && x.berakhir < HARI;
    const rinci = [['Berlaku untuk', x.untuk], ['Waktu', x.waktu], ['Tayang sampai', tgl(x.berakhir)]].filter(y => y[1]).map(y => `${y[0]}: ${esc(y[1])}`).join('<br>');
    halaman({ al: p, judul: x.judul, ket, foto: f[0], jenis: 'article', jalan: jalan('pengumuman'), isi: `<article><h1>${esc(x.judul)}</h1><p class="i">${tgl(x.tanggal)}${x.sifat ? ' · ' + esc(x.sifat) : ''}</p>${lewat ? '<p class="pr">Masa berlaku pengumuman ini sudah lewat.</p>' : ''}${rinci ? `<p>${rinci}</p>` : ''}${isi}${f[0] ? `<figure>${img(f[0], x.judul)}</figure>` : ''}${tombol(x.judul, p, 'pengumuman/' + encodeURIComponent(x.id))}</article>` });
    return { ket, foto: f[0], fs: fs_, isi: isi + lewat };
  });
  await susun('galeri', galeri, 300, async (x, p) => {
    const f = await banyakFoto([x.foto], 'galeri-' + p.split('/')[2]), yt = idYt(x.video), ket = `${x.video ? 'Video' : 'Foto'} ${x.judul}${x.kategori ? ', ' + x.kategori : ''}${x.tanggal ? ', ' + tgl(x.tanggal) : ''}. Dokumentasi ${S.nama}, ${S.wilayah}.`;
    halaman({ al: p, judul: x.judul, ket, foto: f[0], jalan: jalan('galeri'), isi: `<article><h1>${esc(x.judul)}</h1><p class="i">${tgl(x.tanggal)}${x.kategori ? ' · ' + esc(x.kategori) : ''}</p>${yt ? `<iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="${esc(x.judul)}" allowfullscreen></iframe>` : f[0] ? `<figure>${img(f[0], `${x.judul}, ${S.nama}`)}<figcaption>${esc(ket)}</figcaption></figure>` : ''}${tombol(x.judul, p, 'galeri', 'Buka Galeri')}</article>`,
      data: f[0] ? [{ '@context': 'https://schema.org', '@type': 'ImageObject', contentUrl: SITUS + '/' + f[0].p, name: x.judul, caption: ket, creditText: S.nama, creator: { '@type': 'Organization', name: S.nama } }] : [] });
    return { ket: x.kategori || '', foto: f[0], fs: f, isi: ket + (x.video || '') + (x.foto || '') };
  });
  await susun('seni-budaya', seni, 1e9, async (x, p) => {
    const n = p.split('/')[2], f = await banyakFoto([x.foto, ...baris(x.foto_lain)], n), fs_ = [...f], isi = await fotoTulisan(para(x.tentang || x.keterangan), n, x.judul, fs_), ket = sekian(x.keterangan || x.tentang) || x.judul;
    halaman({ al: p, judul: x.judul, ket, foto: f[0], jenis: 'article', jalan: jalan('seni-budaya'), isi: `<article><h1>${esc(x.judul)}</h1><p class="i">${[x.jenis, x.berdiri && 'Berdiri ' + x.berdiri].filter(Boolean).map(esc).join(' · ')}</p>${f[0] ? `<figure>${img(f[0], `${x.judul}, ${S.nama}`)}</figure>` : ''}${isi}${x.jadwal ? `<h2>Jadwal</h2>${para(x.jadwal)}` : ''}${gabung(f.slice(1), x.judul)}${tombol(x.judul, p, 'seni/' + x.id)}</article>` });
    return { ket, foto: f[0], fs: fs_, isi: isi + (x.jadwal || '') };
  });
  await susun('edukasi', edu, 1e9, async (x, p) => {
    const fs_ = [], isi = await fotoTulisan(para(x.isi) + (x.perhatian ? para(x.perhatian) : ''), 'edukasi-' + p.split('/')[2], x.judul, fs_), ket = x.ringkasan || sekian(x.isi), sb = baris(x.sumber).map(y => y.split('|').map(z => z.trim())).filter(y => y[0]);
    halaman({ al: p, judul: x.judul, ket, jenis: 'article', jalan: jalan('edukasi'), isi: `<article><h1>${esc(x.judul)}</h1><p class="i">${[x.kategori && esc(x.kategori), x.tanggal && 'Diperbarui ' + tgl(x.tanggal)].filter(Boolean).join(' · ')}</p>${x.kategori === 'Kesehatan' ? `<p class="pr">${x.pemeriksa ? 'Diperiksa oleh ' + esc(x.pemeriksa) + '.' : 'Bacaan ini disusun dari sumber resmi dan belum diperiksa tenaga kesehatan. Untuk keluhan sendiri, tanyakan kepada bidan atau puskesmas.'}</p>` : ''}${x.inti ? `<h2>Yang perlu diingat</h2><ul>${baris(x.inti).map(y => `<li>${esc(y)}</li>`).join('')}</ul>` : ''}${isi}${sb.length ? `<h2>Sumber</h2><ul>${sb.map(y => { const u = y.find(z => /^https?:\/\//.test(z)), t = y.filter(z => z !== u).join(', '); return `<li>${u ? `<a href="${esc(u)}" rel="noopener">${esc(t)}</a>` : esc(t)}</li>`; }).join('')}</ul>` : ''}${tombol(x.judul, p, 'edukasi/' + x.id)}</article>` });
    return { ket, fs: fs_, isi };
  });
  for (const x of [...berita, ...umum, ...galeri, ...seni, ...edu]) await x.buat();

  // Halaman daftar. Folder yang tidak punya isi dihapus.
  const KD = { berita: 'Kabar dan kegiatan terbaru', pengumuman: 'Pengumuman untuk warga', galeri: 'Foto dan video kegiatan', 'seni-budaya': 'Kelompok kesenian dan tradisi', edukasi: 'Bacaan yang berguna untuk warga' };
  for (const k in JENIS) {
    const a = urutHal(k); if (!a.length) { fs.rmSync(k, { recursive: true, force: true }); continue; }
    const ket = `${KD[k]} ${k === 'edukasi' ? 'dari' : 'di'} ${S.nama}, ${S.wilayah}.`;
    halaman({ al: `/${k}/`, judul: JENIS[k], ket, foto: a.find(x => x.f) && { p: a.find(x => x.f).f }, isi: `<h1>${esc(JENIS[k])} ${esc(S.nama)}</h1><p class="i">${esc(ket)}</p><ul class="ds">${a.map(kartu).join('')}</ul>` });
  }
  if (P.ada.profil) {
    const bg = (j, t) => t ? `<h2>${j}</h2>${para(t)}` : '', batas = [['utara', S.batas_utara], ['timur', S.batas_timur], ['selatan', S.batas_selatan], ['barat', S.batas_barat]].filter(x => x[1]);
    halaman({ al: '/profil/', judul: 'Profil, Sejarah, dan Visi Misi', ket: sekian(S.profil_singkat || S.sejarah), isi: `<article><h1>Profil ${esc(S.nama)}</h1><p class="i">${esc(S.wilayah)}</p>${para(S.profil_singkat)}${bg('Sejarah', S.sejarah)}${bg('Cikal Bakal', S.cikal)}${S.visi ? `<h2>Visi</h2><p>${esc(polos(S.visi))}</p>` : ''}${S.misi ? `<h2>Misi</h2><ol>${baris(S.misi).map(x => `<li>${esc(polos(x.replace(/^(\d+[.)]|[-•])\s*/, '')))}</li>`).join('')}</ol>` : ''}${bg('Kondisi Geografis', S.geografis)}${batas.length ? `<h2>Batas Wilayah</h2><ul>${batas.map(x => `<li>Sebelah ${x[0]}: ${esc(x[1])}</li>`).join('')}</ul>` : ''}<p class="tb"><a href="/#/profil">Buka di website</a><a href="/#/peta">Lihat peta wilayah</a></p></article>` });
  } else fs.rmSync('profil', { recursive: true, force: true });
  halaman({ al: '/peta-situs/', judul: 'Peta Situs', ket: `Daftar semua halaman website ${S.nama}.`, isi: `<article><h1>Peta Situs</h1><p><a href="/">Beranda</a></p>${P.ada.profil ? '<p><a href="/profil/">Profil, Sejarah, dan Visi Misi</a></p>' : ''}${Object.keys(JENIS).filter(k => urutHal(k).length).map(k => `<h2><a href="/${k}/">${esc(JENIS[k])}</a></h2><ul>${urutHal(k).map(x => `<li><a href="${x.p}">${esc(x.j)}</a></li>`).join('')}</ul>`).join('')}</article>` });

  // Foto yang tidak lagi dipakai dihapus.
  const dipakai = new Set(Object.values(P.hal).flatMap(o => Object.values(o).flatMap(x => x.fs || [])));
  for (const k in P.foto) if (!dipakai.has(k)) { fs.rmSync(P.foto[k].p, { force: true }); delete P.foto[k]; }

  // Peta situs untuk Google, lengkap dengan alamat fotonya.
  const x = (al, u, f = []) => `<url><loc>${SITUS}${al}</loc>${u ? `<lastmod>${u}</lastmod>` : ''}${f.map(y => `<image:image><image:loc>${SITUS}/${y}</image:loc></image:image>`).join('')}</url>`, akhir = k => urutHal(k).map(y => y.u || '').sort().pop();
  tulis('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${[x('/'), P.ada.profil ? x('/profil/') : '', ...Object.keys(JENIS).filter(k => urutHal(k).length).flatMap(k => [x(`/${k}/`, akhir(k)), ...urutHal(k).map(y => x(y.p, y.u, (y.fs || []).map(z => P.foto[z] && P.foto[z].p).filter(Boolean)))])].filter(Boolean).join('\n')}\n</urlset>\n`);
  tulis('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITUS}/sitemap.xml\n`);
  // Catatan bulan membuat berkas ini berubah sebulan sekali, supaya GitHub tidak mematikan jadwal pada repositori yang lama tidak berubah.
  const { ada, ...simpan } = P; simpan.bulan = HARI.slice(0, 7); tulis(BERKAS, JSON.stringify(simpan, null, 1) + '\n');
  console.log(`Selesai: ${dibuat.length} halaman, ${Object.keys(P.foto).length} foto.`);
}
await utama();
