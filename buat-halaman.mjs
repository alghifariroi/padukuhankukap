/* Membuat halaman yang bisa dibaca Google dari isi website Padukuhan Kukap.
   Dijalankan otomatis oleh GitHub (lihat .github/workflows/halaman-google.yml). Tidak perlu diubah atau dijalankan sendiri.
   Halamannya memakai tampilan website asli: kode dan gayanya diambil dari index.html, disimpan satu kali di folder aset/, lalu dipakai bersama.
   Yang diambil hanya data yang memang tampil di website: berita, pengumuman, galeri, seni budaya, edukasi, dan profil.
   Nama penerima bantuan dan kontak perorangan tidak ikut disimpan. */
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
const JENIS = { berita: 'Berita', pengumuman: 'Pengumuman', agenda: 'Agenda Kegiatan', galeri: 'Galeri', pembangunan: 'Pembangunan', lembaga: 'Lembaga Padukuhan', 'seni-budaya': 'Seni & Budaya', edukasi: 'Edukasi Warga' };
/* Bagian website lain: [alamat, judul, keterangan, masuk Google atau tidak]. Yang memuat nama warga atau hanya berupa formulir tidak dimasukkan ke Google. */
const BAGIAN = [
  ["rumah", "Peta Rumah Warga", "Rumah warga di kelima RT. Pilih RT untuk melihatnya lebih dekat, atau tekan ikon rumah untuk rinciannya.", 0],
  ["peta", "Peta Wilayah", "Batas padukuhan, wilayah tiap RT, dan tempat penting.", 1],
  ["perangkat", "Struktur Perangkat", "Dukuh, Ketua RT, dan pengurus di tingkat padukuhan.", 1],
  ["data", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 1],
  ["sehat", "Cek Kesehatan", "Dua belas alat hitung sederhana untuk mengenali kondisi tubuh lebih awal.", 1],
  ["darurat", "Info Darurat", "Tekan nomornya untuk langsung menelepon dari ponsel.", 1],
  ["bantuan", "Bantuan", "Penjelasan tiap jenis bantuan, syaratnya, dan cara mengajukannya.", 0],
  ["umkm", "Direktori UMKM & Usaha Warga", "Dukung perekonomian lokal lewat usaha mikro, produk kuliner, jasa, dan karya warga Padukuhan Kukap.", 0],
  ["cctv", "Pantauan CCTV", "Keadaan lingkungan Padukuhan Kukap dari layar Anda.", 0],
  ["inventaris", "Pinjam Inventaris", "Barang milik padukuhan yang bisa dipinjam warga. Angka tersedia berlaku untuk hari ini.", 0],
  ["kontak", "Hubungi Kami", "Kontak, lokasi, dan formulir pesan untuk perangkat padukuhan.", 1],
  ["cari", "Pencarian", "Berita, pengumuman, agenda, layanan, dokumen, bantuan, UMKM, dan bacaan warga.", 0],
  ["adminduk", "Dokumen Kependudukan", "Syarat mengurus akta, KTP, KK, nikah, dan SKTM, serta formulir kependudukan.", 1],
  ["layanan", "Layanan Masyarakat", "Ajukan permohonan secara daring, lalu pantau dengan nomor tiket.", 1],
  ["pengaduan", "Pengaduan & Aspirasi", "Sampaikan pengaduan, saran, usulan kegiatan, atau apresiasi, lalu pantau tanggapannya.", 1],
  ["pbb", "Capaian PBB", "Realisasi Pajak Bumi dan Bangunan di Padukuhan Kukap.", 1],
  ["kebijakan-privasi", "Kebijakan Privasi", "Kebijakan Privasi Padukuhan Kukap.", 0],
  ["buku-tamu", "Buku Tamu", "Untuk tamu yang datang ke Padukuhan Kukap.", 0],
  ["cek", "Cek Status Tiket", "Berlaku untuk pengaduan dan aspirasi (PKP) serta permohonan layanan (SRT).", 0],
  ["adminduk/akta-kelahiran", "Akta Kelahiran", "Pencatatan kelahiran anak dan warga yang belum punya akta.", 1],
  ["adminduk/akta-kematian", "Akta Kematian", "Pencatatan warga yang meninggal dan bayi lahir mati.", 1],
  ["adminduk/akta-perkawinan", "Akta Perkawinan", "Pencatatan perkawinan selain yang dicatat di KUA.", 1],
  ["adminduk/akta-perceraian", "Akta Perceraian", "Pencatatan perceraian yang sudah diputus pengadilan.", 1],
  ["adminduk/ktp", "KTP", "Kartu Tanda Penduduk", 1],
  ["adminduk/kk", "Kartu Keluarga", "KK", 1],
  ["adminduk/ikd", "IKD", "Identitas Kependudukan Digital", 1],
  ["adminduk/kia", "KIA", "Kartu Identitas Anak", 1],
  ["adminduk/pindah", "Pindah Penduduk", "Pindah alamat, keluar Bantul, atau masuk Bantul.", 1],
  ["adminduk/nikah", "Syarat Nikah", "Berkas calon laki-laki dan calon perempuan untuk mendaftar di KUA.", 1],
  ["adminduk/sktm", "SKTM", "Surat Keterangan Tidak Mampu", 1],
  ["adminduk/formulir", "Formulir Kependudukan", "Unduh formulir resmi Disdukcapil Bantul: KTP, KK, akta, dan pindah penduduk.", 1],
  ["sehat/imt", "Cek IMT", "Berat badan menurut tinggi, dewasa.", 1],
  ["sehat/tensi", "Cek Tensi", "Golongan tekanan darah.", 1],
  ["sehat/stunting", "Stunting & Gizi", "Tinggi dan berat balita menurut umur.", 1],
  ["sehat/obesitas", "Cek Obesitas", "Risiko dari lingkar perut.", 1],
  ["sehat/kehamilan", "Kehamilan & HPL", "Perkiraan hari persalinan.", 1],
  ["sehat/imunisasi", "Imunisasi", "Jadwal menurut tanggal lahir.", 1],
  ["sehat/gula", "Gula Darah", "Baca hasil pemeriksaan.", 1],
  ["sehat/kolesterol", "Kolesterol", "Kadar kolesterol total.", 1],
  ["sehat/asam-urat", "Asam Urat", "Bandingkan nilai rujukan.", 1],
  ["sehat/anemia", "Cek Anemia", "Bandingkan rujukan Hb.", 1],
  ["sehat/diabetes", "Risiko Diabetes", "Skor skrining FINDRISC.", 1],
  ["sehat/kalori", "Kebutuhan Kalori", "Perkiraan energi harian dewasa.", 1],
  ["data/ringkasan", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/grafik", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/surat", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/berita", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/umkm", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/pembangunan", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/umur", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/rentang", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/pekerjaan", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/perkawinan", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/agama", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/jenis-kelamin", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/pendidikan", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/hubungan", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/disabilitas", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/pemilih", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/wus", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/pus", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/gizi", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["data/ibu-hamil", "Statistik Penduduk", "Jumlah warga aktif menurut kelompoknya. Data pribadi warga tidak ditampilkan di website.", 0],
  ["perangkat/bagan", "Struktur Perangkat", "Dukuh, Ketua RT, dan pengurus di tingkat padukuhan.", 0],
  ["rumah/01", "Peta Rumah Warga RT 01", "Rumah warga di kelima RT. Pilih RT untuk melihatnya lebih dekat, atau tekan ikon rumah untuk rinciannya.", 0],
  ["rumah/02", "Peta Rumah Warga RT 02", "Rumah warga di kelima RT. Pilih RT untuk melihatnya lebih dekat, atau tekan ikon rumah untuk rinciannya.", 0],
  ["rumah/03", "Peta Rumah Warga RT 03", "Rumah warga di kelima RT. Pilih RT untuk melihatnya lebih dekat, atau tekan ikon rumah untuk rinciannya.", 0],
  ["rumah/04", "Peta Rumah Warga RT 04", "Rumah warga di kelima RT. Pilih RT untuk melihatnya lebih dekat, atau tekan ikon rumah untuk rinciannya.", 0],
  ["rumah/05", "Peta Rumah Warga RT 05", "Rumah warga di kelima RT. Pilih RT untuk melihatnya lebih dekat, atau tekan ikon rumah untuk rinciannya.", 0]
];
const RUTE = (k, id) => `#/${k === 'seni-budaya' ? 'seni' : k}${id === undefined ? '' : '/' + encodeURIComponent(id)}`;
let P, S, K, dibuat = 0;
const ld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const tulis = (p, s) => { if (fs.existsSync(p) && fs.readFileSync(p, 'utf8') === s) return; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
/** Memecah index.html menjadi kerangka halaman dan berkas bersama. Bila susunannya berubah dan ada bagian yang tidak ditemukan, proses berhenti tanpa merusak halaman lama. */
function kerangka(h) {
  const ambil = (re, n) => { const m = re.exec(h); if (!m) throw new Error('Bagian index.html tidak ditemukan: ' + n); return m; };
  const besar = t => { const a = [...h.matchAll(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`, 'g'))].sort((x, y) => y[1].length - x[1].length)[0]; if (!a || a[1].length < 50000) throw new Error('Bagian index.html tidak ditemukan: ' + t); return a; };
  const css = besar('style'), js = besar('script'), ikon = ambil(/<body>\s*(<svg width="0" height="0"[\s\S]*?<\/symbol><\/svg>)/, 'ikon')[1], atur = ambil(/<script>\s*\/\* =+ KONFIGURASI[\s\S]*?<\/script>/, 'konfigurasi')[0], tema = ambil(/<script>try\{if\(localStorage\.getItem\('kukap_tema'\)[\s\S]*?<\/script>/, 'tema')[0];
  const pra = ambil(/<link rel="icon"[^>]*>/, 'ikon tab')[0], huruf = [...h.slice(0, h.indexOf('</head>')).matchAll(/<link rel="(?:preconnect|stylesheet)"[^>]*>/g)].map(x => x[0]).join('\n');
  const sj = `document.body.insertAdjacentHTML('afterbegin', ${JSON.stringify(ikon).replace(/</g, '\\u003c')});\n${js[1]}`, v = crypto.createHash('sha1').update(css[1] + sj).digest('hex').slice(0, 8);
  fs.mkdirSync('aset', { recursive: true }); tulis('aset/situs.css', css[1]); tulis('aset/situs.js', sj);
  let badan = h.slice(h.indexOf('<body>'), h.lastIndexOf('</body>')).split(ikon).join('').split(js[0]).join(`<script src="/aset/data.js"></script>\n<script src="/aset/situs.js?v=${v}"></script>`);
  const m = /(<main id="utama"[^>]*>)[\s\S]*?(<\/main>)/; if (!m.test(badan)) throw new Error('Bagian index.html tidak ditemukan: isi'); badan = badan.replace(m, '$1%%ISI%%$2'); if (badan.length > 60000) throw new Error('Kerangka halaman terlalu besar.');
  return { badan, kepala: `${pra}\n<link rel="manifest" href="/manifest.webmanifest">\n<link rel="apple-touch-icon" href="/ikon-180.png">\n${huruf}\n${atur.replace("DASHBOARD_URL = 'dashboard.html'", "DASHBOARD_URL = '/dashboard.html'")}\n${tema}\n<link rel="stylesheet" href="/aset/situs.css?v=${v}">\n<style>.awal img{max-width:100%;height:auto;border-radius:12px}</style>` };
}
/** isi: tulisan yang dibaca mesin pencari sebelum website jalan. rute: bagian website yang ditampilkan kepada pengunjung. */
function halaman({ al, rute, judul, ket, foto, jenis = 'website', isi, jalan = [], data = [], tutup = false }) {
  const u = SITUS + al, f = foto ? SITUS + '/' + foto.p : SITUS + '/pratinjau.jpg', jl = [['Beranda', '/'], ...jalan];
  tulis(al === '/404' ? '404.html' : '.' + al + 'index.html', `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(judul)} | ${esc(S.nama)}</title>
<meta name="description" content="${esc(ket)}"><meta name="robots" content="${tutup ? 'noindex,follow' : 'index,follow,max-image-preview:large'}">
${al === '/404' ? '' : `<link rel="canonical" href="${u}">`}<meta name="theme-color" content="#04432f">
<meta property="og:type" content="${jenis}"><meta property="og:locale" content="id_ID"><meta property="og:site_name" content="${esc(S.nama)}"><meta property="og:title" content="${esc(judul)}"><meta property="og:description" content="${esc(ket)}"><meta property="og:url" content="${u}"><meta property="og:image" content="${f}">${foto && foto.w ? `<meta property="og:image:width" content="${foto.w}"><meta property="og:image:height" content="${foto.h}">` : ''}
<meta name="twitter:card" content="summary_large_image">
${K.kepala}
<script>window.HALAMAN_AWAL=${JSON.stringify(al === '/404' ? {} : { p: al, r: rute }).replace(/</g, '\\u003c')};</script>
${[{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [...jl, [judul, al]].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: SITUS + x[1] })) }, ...data].map(ld).join('\n')}
</head>${K.badan.split('%%ISI%%').join(`<div class="w isi awal">${isi}</div>`)}</body></html>
`);
  dibuat++;
}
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
  P.hal[k] = baru;
  for (const x of daftar) {
    const p = alamat(k, x.id, x.judul); P.hal[k][x.id] = { ...(P.hal[k][x.id] || {}), p, j: x.judul, t: x.tanggal || '' };
    x.p = p; x.buat = async () => { const h = await buat(x, p), e = P.hal[k][x.id]; e.r = h.ket; e.f = h.foto ? h.foto.p : ''; e.fs = h.fs.map(f => f.k); const c = crypto.createHash('sha1').update(JSON.stringify([x.judul, h.isi])).digest('hex').slice(0, 10); if (e.h !== c) { e.h = c; e.u = HARI; } };
  }
}
const urutHal = k => Object.values(P.hal[k]).sort((a, b) => (b.t || '').localeCompare(a.t || ''));
const kartu = x => `<li><a href="${x.p}">${esc(x.j)}</a>${x.t ? ` (${tgl(x.t)})` : ''}${x.r ? `<br>${esc(potong(x.r, 120))}` : ''}</li>`;
const idYt = v => (/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(v || '') || [])[1];

async function utama() {
  const api = /const API_URL = '(https:\/\/script\.google\.com\/[^']+)'/.exec(fs.readFileSync('index.html', 'utf8')); if (!api) throw new Error('API_URL di index.html masih kosong.');
  let D; for (let i = 0; i < 4 && !D; i++) { try { const r = await (await fetch(api[1] + '?a=publik', { signal: AbortSignal.timeout(90000) })).json(); if (r.ok && r.data && r.data.set && r.data.set.nama) D = r.data; else throw new Error(r.err || 'data tidak lengkap'); } catch (e) { console.log('Percobaan', i + 1, 'gagal:', e.message); await new Promise(y => setTimeout(y, i * 15000)); } }
  if (!D) { console.log('::warning::Data website belum bisa diambil. Halaman lama dibiarkan dan dicoba lagi pada jam berikutnya.'); return; }
  S = D.set; P = { hal: {}, foto: {} }; K = kerangka(fs.readFileSync('index.html', 'utf8')); if (fs.existsSync(BERKAS)) P = { ...P, ...JSON.parse(fs.readFileSync(BERKAS, 'utf8')) };
  Object.keys(JENIS).forEach(k => { P.hal[k] = P.hal[k] || {}; }); P.rute = {};
  const sekian = s => potong(polos(s), 155), jalan = k => [[JENIS[k], `/${k}/`]], bersih = a => (a || []).filter(x => x.judul && String(x.judul).trim());

  const berita = bersih(D.berita), umum = bersih([...(D.pengumuman || []), ...(D.arsip_pengumuman || [])]), galeri = bersih(D.galeri), edu = bersih(D.edukasi).map(x => ({ ...x, id: slugWeb(x.judul) })), seni = (D.seni || []).filter(x => x.nama).map(x => ({ ...x, id: slugWeb(x.nama), judul: x.nama_resmi || x.nama }));
  await susun('berita', berita, 60, async (x, p) => {
    const n = 'berita-' + p.split('/')[2], f = await banyakFoto([x.foto, ...baris(x.foto_lain)], n), fs_ = [...f], isi = await fotoTulisan(para(x.isi), n, x.judul, fs_), ket = sekian(x.isi) || x.judul;
    halaman({ al: p, rute: RUTE('berita', x.id), judul: x.judul, ket, foto: f[0], jenis: 'article', jalan: jalan('berita'), isi: `<article class="kartu artikel"><h1>${esc(x.judul)}</h1><p class="i"><time datetime="${esc(x.tanggal)}">${tgl(x.tanggal)}</time>${x.kategori ? ' · ' + esc(x.kategori) : ''}${x.penulis ? ' · ' + esc(x.penulis) : ''}</p>${f[0] ? `<figure>${img(f[0], x.judul)}</figure>` : ''}${isi}${gabung(f.slice(1), x.judul)}</article>`,
      data: [{ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: potong(x.judul, 110), description: ket, datePublished: x.tanggal + 'T07:00:00+07:00', image: f.map(y => SITUS + '/' + y.p), author: x.penulis && !/^admin/i.test(x.penulis) ? { '@type': 'Person', name: x.penulis } : penerbit(), publisher: penerbit(), mainEntityOfPage: SITUS + p, inLanguage: 'id' }] });
    return { ket, foto: f[0], fs: fs_, isi };
  });
  await susun('pengumuman', umum, 80, async (x, p) => {
    const n = 'pengumuman-' + p.split('/')[2], f = await banyakFoto([x.foto], n), fs_ = [...f], isi = await fotoTulisan(para(x.isi), n, x.judul, fs_), ket = sekian(x.isi) || x.judul, lewat = x.berakhir && x.berakhir < HARI;
    const rinci = [['Berlaku untuk', x.untuk], ['Waktu', x.waktu], ['Tayang sampai', tgl(x.berakhir)]].filter(y => y[1]).map(y => `${y[0]}: ${esc(y[1])}`).join('<br>');
    halaman({ al: p, rute: RUTE('pengumuman', x.id), judul: x.judul, ket, foto: f[0], jenis: 'article', jalan: jalan('pengumuman'), isi: `<article class="kartu artikel"><h1>${esc(x.judul)}</h1><p class="i">${tgl(x.tanggal)}${x.sifat ? ' · ' + esc(x.sifat) : ''}</p>${lewat ? '<p class="pr">Masa berlaku pengumuman ini sudah lewat.</p>' : ''}${rinci ? `<p>${rinci}</p>` : ''}${isi}${f[0] ? `<figure>${img(f[0], x.judul)}</figure>` : ''}</article>` });
    return { ket, foto: f[0], fs: fs_, isi: isi + lewat };
  });
  await susun('galeri', galeri, 300, async (x, p) => {
    const f = await banyakFoto([x.foto], 'galeri-' + p.split('/')[2]), yt = idYt(x.video), ket = `${x.video ? 'Video' : 'Foto'} ${x.judul}${x.kategori ? ', ' + x.kategori : ''}${x.tanggal ? ', ' + tgl(x.tanggal) : ''}. Dokumentasi ${S.nama}, ${S.wilayah}.`;
    halaman({ al: p, rute: RUTE('galeri', x.id), judul: x.judul, ket, foto: f[0], jalan: jalan('galeri'), isi: `<article class="kartu artikel"><h1>${esc(x.judul)}</h1><p class="i">${tgl(x.tanggal)}${x.kategori ? ' · ' + esc(x.kategori) : ''}</p>${yt ? `<iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="${esc(x.judul)}" allowfullscreen></iframe>` : f[0] ? `<figure>${img(f[0], `${x.judul}, ${S.nama}`)}<figcaption>${esc(ket)}</figcaption></figure>` : ''}</article>`,
      data: f[0] ? [{ '@context': 'https://schema.org', '@type': 'ImageObject', contentUrl: SITUS + '/' + f[0].p, name: x.judul, caption: ket, creditText: S.nama, creator: { '@type': 'Organization', name: S.nama } }] : [] });
    return { ket: x.kategori || '', foto: f[0], fs: f, isi: ket + (x.video || '') + (x.foto || '') };
  });
  await susun('seni-budaya', seni, 1e9, async (x, p) => {
    const n = p.split('/')[2], f = await banyakFoto([x.foto, ...baris(x.foto_lain)], n), fs_ = [...f], isi = await fotoTulisan(para(x.tentang || x.keterangan), n, x.judul, fs_), ket = sekian(x.keterangan || x.tentang) || x.judul;
    halaman({ al: p, rute: RUTE('seni-budaya', x.id), judul: x.judul, ket, foto: f[0], jenis: 'article', jalan: jalan('seni-budaya'), isi: `<article class="kartu artikel"><h1>${esc(x.judul)}</h1><p class="i">${[x.jenis, x.berdiri && 'Berdiri ' + x.berdiri].filter(Boolean).map(esc).join(' · ')}</p>${f[0] ? `<figure>${img(f[0], `${x.judul}, ${S.nama}`)}</figure>` : ''}${isi}${x.jadwal ? `<h2>Jadwal</h2>${para(x.jadwal)}` : ''}${gabung(f.slice(1), x.judul)}</article>` });
    return { ket, foto: f[0], fs: fs_, isi: isi + (x.jadwal || '') };
  });
  await susun('edukasi', edu, 1e9, async (x, p) => {
    const fs_ = [], isi = await fotoTulisan(para(x.isi) + (x.perhatian ? para(x.perhatian) : ''), 'edukasi-' + p.split('/')[2], x.judul, fs_), ket = x.ringkasan || sekian(x.isi), sb = baris(x.sumber).map(y => y.split('|').map(z => z.trim())).filter(y => y[0]);
    halaman({ al: p, rute: RUTE('edukasi', x.id), judul: x.judul, ket, jenis: 'article', jalan: jalan('edukasi'), isi: `<article class="kartu artikel"><h1>${esc(x.judul)}</h1><p class="i">${[x.kategori && esc(x.kategori), x.tanggal && 'Diperbarui ' + tgl(x.tanggal)].filter(Boolean).join(' · ')}</p>${x.kategori === 'Kesehatan' ? `<p class="pr">${x.pemeriksa ? 'Diperiksa oleh ' + esc(x.pemeriksa) + '.' : 'Bacaan ini disusun dari sumber resmi dan belum diperiksa tenaga kesehatan. Untuk keluhan sendiri, tanyakan kepada bidan atau puskesmas.'}</p>` : ''}${x.inti ? `<h2>Yang perlu diingat</h2><ul>${baris(x.inti).map(y => `<li>${esc(y)}</li>`).join('')}</ul>` : ''}${isi}${sb.length ? `<h2>Sumber</h2><ul>${sb.map(y => { const u = y.find(z => /^https?:\/\//.test(z)), t = y.filter(z => z !== u).join(', '); return `<li>${u ? `<a href="${esc(u)}" rel="noopener">${esc(t)}</a>` : esc(t)}</li>`; }).join('')}</ul>` : ''}</article>` });
    return { ket, fs: fs_, isi };
  });
  const agenda = bersih(D.agenda), bangun = (D.pembangunan || []).filter(x => x.nama).map(x => ({ ...x, judul: x.nama, tanggal: x.tahun })), lembaga = (D.lembaga || []).filter(x => x.nama).map(x => ({ ...x, id: slugWeb(x.nama), judul: x.nama_resmi || x.nama }));
  await susun('agenda', agenda, 150, async (x, p) => {
    const f = await banyakFoto([x.foto], 'agenda-' + p.split('/')[2]), rinci = [['Tanggal', tgl(x.tanggal)], ['Waktu', x.waktu], ['Tempat', x.tempat], ['Peserta', x.peserta]].filter(y => y[1]), ket = potong(rinci.map(y => y[1]).join(', ') + (x.keterangan ? '. ' + polos(x.keterangan) : ''), 155), isi = `<p>${rinci.map(y => `${y[0]}: ${esc(y[1])}`).join('<br>')}</p>${para(x.keterangan)}`;
    halaman({ al: p, rute: RUTE('agenda', x.id), judul: x.judul, ket, foto: f[0], jenis: 'article', jalan: jalan('agenda'), isi: `<article class="kartu artikel"><h1>${esc(x.judul)}</h1>${isi}${f[0] ? `<figure>${img(f[0], x.judul)}</figure>` : ''}</article>` });
    return { ket, foto: f[0], fs: f, isi };
  });
  await susun('pembangunan', bangun, 120, async (x, p) => {
    const f = await banyakFoto([x.foto, x.foto_50, x.foto_awal], 'pembangunan-' + p.split('/')[2]), rinci = [['Tahun', x.tahun], ['Lokasi', x.lokasi], ['Volume', x.volume], ['Sumber dana', x.sumber_dana], ['Status', x.status]].filter(y => y[1]), ket = potong(rinci.map(y => y[0] + ': ' + y[1]).join(', ') + (x.keterangan ? '. ' + polos(x.keterangan) : ''), 155), isi = `<p>${rinci.map(y => `${y[0]}: ${esc(y[1])}`).join('<br>')}</p>${para(x.keterangan)}`;
    halaman({ al: p, rute: RUTE('pembangunan', x.id), judul: x.judul, ket, foto: f[0], jenis: 'article', jalan: jalan('pembangunan'), isi: `<article class="kartu artikel"><h1>${esc(x.judul)}</h1>${isi}${f.map(y => `<figure>${img(y, x.judul, ' loading="lazy"')}</figure>`).join('')}</article>` });
    return { ket, foto: f[0], fs: f, isi };
  });
  await susun('lembaga', lembaga, 1e9, async (x, p) => {
    const f = await banyakFoto([x.sampul, x.foto], 'lembaga-' + p.split('/')[2]), fs_ = [...f], isi = await fotoTulisan(para(x.tentang || x.keterangan), 'lembaga-' + p.split('/')[2], x.judul, fs_), ket = potong([x.kepanjangan, polos(x.keterangan || x.tentang)].filter(Boolean).join('. '), 155) || x.judul;
    halaman({ al: p, rute: RUTE('lembaga', x.id), judul: x.judul, ket, foto: f[0], jalan: jalan('lembaga'), isi: `<article class="kartu artikel"><h1>${esc(x.judul)}</h1>${x.kepanjangan ? `<p>${esc(x.kepanjangan)}</p>` : ''}${isi}</article>` });
    return { ket, foto: f[0], fs: fs_, isi };
  });
  for (const x of [...berita, ...umum, ...agenda, ...galeri, ...bangun, ...lembaga, ...seni, ...edu]) await x.buat();

  // Halaman daftar. Folder yang tidak punya isi dihapus.
  const KD = { berita: 'Kabar dan kegiatan terbaru', pengumuman: 'Pengumuman untuk warga', galeri: 'Foto dan video kegiatan', agenda: 'Jadwal kegiatan warga', pembangunan: 'Kegiatan pembangunan', lembaga: 'Lembaga dan kelompok warga', 'seni-budaya': 'Kelompok kesenian dan tradisi', edukasi: 'Bacaan yang berguna untuk warga' };
  for (const k in JENIS) {
    const a = urutHal(k); // Yang belum berisi tetap dibuatkan halaman supaya menunya bisa dibuka, tetapi tidak dimasukkan ke Google.
    const ket = `${KD[k]} ${k === 'edukasi' ? 'dari' : 'di'} ${S.nama}, ${S.wilayah}.`;
    P.rute[RUTE(k)] = `/${k}/`; halaman({ al: `/${k}/`, rute: RUTE(k), tutup: !a.length, judul: JENIS[k], ket, foto: a.find(x => x.f) && { p: a.find(x => x.f).f }, isi: `<h1>${esc(JENIS[k])} ${esc(S.nama)}</h1><p class="i">${esc(ket)}</p><ul>${a.map(kartu).join('')}</ul>` });
  }
  const batas = [['utara', S.batas_utara], ['timur', S.batas_timur], ['selatan', S.batas_selatan], ['barat', S.batas_barat]].filter(x => x[1]), bg = (j, t) => t ? `<h2>${j}</h2>${para(t)}` : '';
  const TETAP = [
    ['profil', 'Profil Padukuhan', S.profil_singkat, `${para(S.profil_singkat)}${bg('Kondisi Geografis', S.geografis)}${batas.length ? `<h2>Batas Wilayah</h2><ul>${batas.map(x => `<li>Sebelah ${x[0]}: ${esc(x[1])}</li>`).join('')}</ul>` : ''}`],
    ['sejarah', 'Sejarah Padukuhan', S.sejarah || S.cikal, `${bg('Sejarah', S.sejarah)}${bg('Cikal Bakal', S.cikal)}`],
    ['visi-misi', 'Visi & Misi', S.visi || S.misi, `${S.visi ? `<h2>Visi</h2><p>${esc(polos(S.visi))}</p>` : ''}${S.misi ? `<h2>Misi</h2><ol>${baris(S.misi).map(x => `<li>${esc(polos(x.replace(/^(\d+[.)]|[-•])\s*/, '')))}</li>`).join('')}</ol>` : ''}`]
  ];
  for (const [k, j, t, isi] of TETAP) { P.rute[`#/${k}`] = `/${k}/`; halaman({ al: `/${k}/`, rute: `#/${k}`, tutup: !t, judul: j, ket: !t ? `${j} ${S.nama}.` : k === 'visi-misi' ? potong(`Visi dan misi ${S.nama}: ${polos(S.visi || S.misi)}`, 155) : sekian(t), isi: `<article class="kartu artikel"><h1>${esc(j)}</h1>${isi}</article>` }); }
  // Bagian lain dan jenis bantuan. Halaman bantuan memuat nama penerima, jadi tidak dimasukkan ke Google.
  const bagian = [...BAGIAN, ...(D.bantuan || []).filter(x => x.nama).map(x => ['bantuan/' + slugWeb(x.nama), x.nama + (x.kepanjangan ? ', ' + x.kepanjangan : ''), x.ringkasan || x.nama, 0])];
  for (const d of fs.existsSync('bantuan') ? fs.readdirSync('bantuan', { withFileTypes: true }) : []) if (d.isDirectory() && !bagian.some(x => x[0] === 'bantuan/' + d.name)) fs.rmSync('bantuan/' + d.name, { recursive: true, force: true });
  for (const [k, j, t, buka_] of bagian) { const i = k.split('/'), induk = i[1] && bagian.find(x => x[0] === i[0]); P.rute[`#/${k}`] = `/${k}/`; halaman({ al: `/${k}/`, rute: `#/${k}`, tutup: !buka_, judul: j, ket: potong(t.includes(S.nama) ? t : `${t.replace(/[.\s]+$/, '')}. ${S.nama}, ${S.wilayah}.`, 158), jalan: induk ? [[induk[1], `/${i[0]}/`]] : [], isi: `<h1>${esc(j)}</h1><p>${esc(t)}</p>` }); }
  halaman({ al: '/404', judul: 'Halaman tidak ditemukan', ket: 'Alamat ini tidak ditemukan.', tutup: true, isi: '<h1>Halaman tidak ditemukan</h1><p><a href="/">Ke Beranda</a></p>' });
  fs.rmSync('peta-situs', { recursive: true, force: true }); // halaman daftar isi dari versi lama

  // Foto yang tidak lagi dipakai dihapus.
  const dipakai = new Set(Object.values(P.hal).flatMap(o => Object.values(o).flatMap(x => x.fs || [])));
  for (const k in P.foto) if (!dipakai.has(k)) { fs.rmSync(P.foto[k].p, { force: true }); delete P.foto[k]; }

  // Peta situs untuk Google, lengkap dengan alamat fotonya.
  const x = (al, u, f = []) => `<url><loc>${SITUS}${al}</loc>${u ? `<lastmod>${u}</lastmod>` : ''}${f.map(y => `<image:image><image:loc>${SITUS}/${y}</image:loc></image:image>`).join('')}</url>`, akhir = k => urutHal(k).map(y => y.u || '').sort().pop();
  tulis('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${[x('/'), ...TETAP.filter(y => y[2]).map(y => x(`/${y[0]}/`)), ...bagian.filter(y => y[3]).map(y => x(`/${y[0]}/`)), ...Object.keys(JENIS).filter(k => urutHal(k).length).flatMap(k => [x(`/${k}/`, akhir(k)), ...urutHal(k).map(y => x(y.p, y.u, (y.fs || []).map(z => P.foto[z] && P.foto[z].p).filter(Boolean)))])].filter(Boolean).join('\n')}\n</urlset>\n`);
  // Data awal supaya halaman langsung tampil tanpa menunggu server. Nama penerima bantuan dan kontak perorangan dikosongkan (sama dengan tanpaKontak di index.html).
  const d = { ...D, bantuan: (D.bantuan || []).map(y => y.daftar && y.daftar.length ? { ...y, daftar: [] } : y), umkm: (D.umkm || []).map(y => ({ ...y, pemilik: '', wa: '', alamat: '' })), seni: (D.seni || []).map(y => ({ ...y, wa: '' })), rumah: (D.rumah || []).map(y => ({ ...y, nama: '' })) };
  tulis('aset/data.js', `window.DATA_AWAL=${JSON.stringify({ bersih: 1, data: d, hal: P.hal, rute: P.rute, foto: P.foto }).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ')};\n`);
  tulis('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITUS}/sitemap.xml\n`);
  // Catatan bulan membuat berkas ini berubah sebulan sekali, supaya GitHub tidak mematikan jadwal pada repositori yang lama tidak berubah.
  const simpan = { bersih: 1, hal: P.hal, rute: P.rute, foto: P.foto }; simpan.bulan = HARI.slice(0, 7); tulis(BERKAS, JSON.stringify(simpan, null, 1) + '\n');
  console.log(`Selesai: ${dibuat} halaman, ${Object.keys(P.foto).length} foto.`);
}
await utama();
