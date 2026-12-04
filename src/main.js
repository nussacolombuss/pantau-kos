import './fonts.js';
import './style.css';
import * as L from './logic.js';
import * as N from './native.js';
import * as S from './sync.js';
import { dataContoh } from './contoh.js';
import IC from './icons.js';

// ---------- ikon ----------
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${(IC[n] || []).map(([t, a]) => `<${t} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')}</svg>`;
const kecil = (t) => (/^(Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu)/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- data ----------
const SET_BAWAAN = { jam: '08:00', pesan: L.PESAN_BAWAAN, kosAktif: 'all' };
const kosong = () => ({ v: 1, kos: [], kamar: [], penghuni: [], trx: [], set: { ...SET_BAWAAN } });
let state = kosong();
let akun = null;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => L.todayISO();

let notifTimer;
async function save() {
  try { await N.simpan(state); } catch (e) { console.warn('Gagal menyimpan di perangkat', e); }
  S.dorong(state);
  clearTimeout(notifTimer);
  notifTimer = setTimeout(() => N.jadwalkanNotif(state), 800);
}
const kos = (id) => state.kos.find((k) => k.id === id);
const kamar = (id) => state.kamar.find((k) => k.id === id);
const penghuni = (id) => state.penghuni.find((p) => p.id === id);
// Warna tiap kos supaya mudah dibedakan. Urutan bawaan: kos pertama biru, kedua pink, ketiga toska.
// Sengaja menghindari merah, oranye, hijau tua, dan abu-ungu yang dipakai untuk arti status.
const WARNA = [
  ['Biru', '#1a62e8', '#e7effd', '#0f4bbd'], ['Pink', '#d1457a', '#fbe8f0', '#a02a58'], ['Toska', '#0f8f86', '#def4f2', '#0a6b64'],
  ['Ungu', '#7c4dd8', '#eee8fb', '#5a35b0'], ['Emas', '#b07d0a', '#fbf0d4', '#7d5906'], ['Cokelat', '#8a5a44', '#f3e9e4', '#66402e'],
];
const wIdx = (k) => {
  if (!k) return 0;
  if (Number.isInteger(k.warna)) return k.warna % WARNA.length;
  const i = state.kos.indexOf(k);
  return (i < 0 ? 0 : i) % WARNA.length;
};
const kvars = (k) => { const w = WARNA[wIdx(k)]; return `--kc:${w[1]};--kcs:${w[2]};--kci:${w[3]}`; };
const kdot = (k) => (state.kos.length > 1 && k ? `<i class="kdot" style="${kvars(k)}" aria-hidden="true"></i>` : '');
const pendek = (k) => (k?.nama || '').replace(/^kos\s+/i, '');

function aktif() {
  const a = state.set.kosAktif;
  if (state.kos.length === 1) return state.kos[0].id;
  return a !== 'all' && kos(a) ? a : 'all';
}
const namaAktif = () => (aktif() === 'all' ? 'Semua kos' : kos(aktif())?.nama);
function labelKamar(p, denganKos = aktif() === 'all' && state.kos.length > 1) {
  const r = kamar(p.kamarId);
  return `Kamar ${r?.no ?? '?'}${denganKos ? ' ' + pendek(kos(p.kosId)) : ''}`;
}
function cariTagihan(ref) {
  const [pid, k] = ref.split(':');
  const p = penghuni(pid);
  if (!p) return null;
  const due = L.jatuhTempo(p, Number(k));
  const paid = L.cariBayar(state, pid, Number(k));
  return { p, k: Number(k), due, paid, nominal: p.sewa, status: L.statusTagihan(due, paid, today()) };
}

// ---------- rute ----------
// Di Artifact, alamat #/... dan tombol kembali browser tidak bisa dipakai,
// jadi riwayat halaman disimpan di memori. Di APK dan browser biasa tetap pakai hash.
const MEMORI = import.meta.env.MODE === 'artifact';
const TOP = ['beranda', 'tagihan', 'kamar', 'menu'];
let tumpukan = ['#/beranda'];
const hashSekarang = () => (MEMORI ? tumpukan[tumpukan.length - 1] : location.hash || '#/beranda');
function rute() {
  const [path, q] = (hashSekarang().slice(2) || 'beranda').split('?');
  return { path, q: Object.fromEntries(new URLSearchParams(q || '')) };
}
function go(h) {
  if (!MEMORI) { location.hash = h; return; }
  const path = h.slice(2).split('?')[0];
  if (TOP.includes(path)) tumpukan = [h]; else tumpukan.push(h);
  tutupSheet(); render();
}
function kembali() {
  if (!MEMORI) { history.back(); return; }
  if (tumpukan.length > 1) tumpukan.pop(); else tumpukan = ['#/beranda'];
  tutupSheet(); render();
}
let form = {};
let ui = { rekapBulan: L.ym(today()), rekapKos: 'all', riwayatBulan: L.ym(today()), lunasSemua: false };

// ---------- potongan tampilan ----------
const back = (label = 'Kembali') => `<div class="nav"><button class="back" data-act="back">${ic('left')}${label}</button></div>`;
const dock = (path) => `<nav class="dock" aria-label="Menu utama">${[
  ['beranda', 'house', 'Beranda'], ['tagihan', 'receipt', 'Tagihan'], ['kamar', 'door', 'Kamar'], ['menu', 'grid', 'Menu'],
].map(([p, i, l]) => `<a href="#/${p}" ${p === path ? 'aria-current="page"' : ''}><span class="di">${ic(i)}</span><span>${l}</span></a>`).join('')}</nav>`;
const kepala = (judul) => `<div class="head"><div><p class="sub">${esc(namaAktif())}</p><h1>${judul}</h1></div>${
  state.kos.length > 1 ? `<button class="btn line" data-act="pilihkos">${ic('swap')}Ganti kos</button>` : ''}</div>`;

const inisial = (n) => (String(n || '?').trim().charAt(0) || '?').toUpperCase();
function barisTagihan(b) {
  const st = b.status;
  return `<div class="bill">
    <div class="rowb"><span class="avatar sm av-${st.kode}" aria-hidden="true">${esc(inisial(b.p.nama))}</span>
      <div class="who"><span class="nm">${esc(b.p.nama)}</span><span class="st-${st.kode}">${kdot(kos(b.p.kosId))}${esc(labelKamar(b.p))} · ${esc(kecil(st.teks))}</span></div>
      <span class="amt">${L.rp(b.nominal)}</span></div>
    <div class="btnrow">
      <button class="btn wa" data-act="ingatkan" data-ref="${b.p.id}:${b.k}">${ic('wa')}Ingatkan</button>
      <button class="btn ${st.kode === 'nanti' ? 'soft' : 'primary'}" data-act="bayar" data-ref="${b.p.id}:${b.k}">${ic('check')}Sudah bayar</button>
    </div></div>`;
}

// ---------- layar ----------
const V = {};

V.mulai = () => `<main class="page">
  <div class="welcome"><span class="logo">${ic('house')}</span>
  <h1>Pantau Kos</h1>
  <p class="hint lead">Catat siapa yang harus bayar, kamar yang kosong, dan untung tiap bulan. Semua dari satu layar.</p></div>
  ${S.bisaSinkron && akun ? `<div class="note">${ic('check')}<span>Sudah masuk sebagai ${esc(akun.email || akun.nama || '')}. ${S.statusSinkron() === 'jalan' ? 'Belum ada data kos di akun ini.' : 'Data belum tersambung, cek internet.'}</span></div>
  <button class="btn big primary" data-act="tanpaakun">${ic('plus')}Tambah kos pertama</button>
  ${S.statusSinkron() !== 'jalan' ? '<button class="btn big line" data-act="sambungulang">Sambungkan lagi</button>' : ''}` :
  S.bisaSinkron ? `<button class="btn big primary" data-act="masuk">${ic('login')}Masuk dengan Google</button>
  <p class="hint">Kalau sudah pernah dipakai di HP lain dengan akun yang sama, datanya langsung muncul.</p>
  <button class="btn big line" data-act="tanpaakun">Mulai tanpa akun</button>` :
  `<button class="btn big primary" data-act="tanpaakun">${ic('plus')}Tambah kos pertama</button>`}
</main>`;

V.beranda = () => {
  if (!state.kos.length) return V.mulai();
  const t = today(), a = aktif();
  const open = L.tagihanTerbuka(state, t, 7, a);
  const harus = open.filter((b) => b.status.kode !== 'nanti');
  const nanti = open.filter((b) => b.status.kode === 'nanti');
  const rooms = L.kamarKos(state, a);
  const kosongList = rooms.filter((r) => L.statusKamar(state, r) === 'kosong');
  const r = L.rekap(state, L.ym(t), a);
  const bm = L.belumMasuk(state, t, a);
  const jam = new Date().getHours();
  const salam = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 18 ? 'Selamat sore' : 'Selamat malam';
  return `<main class="page">
    <div class="head"><div><p class="sub">${salam}</p><h1>${esc(namaAktif())}</h1></div>${
      state.kos.length > 1 ? `<button class="btn line" data-act="pilihkos">${ic('swap')}Ganti kos</button>` : ''}</div>
    ${state.set.contoh ? `<div class="note due">${ic('info')}<span style="flex:1">Ini data contoh untuk mencoba aplikasi. Semua nama dan angka bukan data asli.</span></div>
      <button class="btn line full" data-act="kosongkan">Hapus data contoh, mulai dari kosong</button>` : ''}
    <section class="hero">
      <div class="hero-top"><span class="pill">${r.untung >= 0 ? 'Untung' : 'Sementara rugi'} ${L.namaBulan(L.ym(t)).split(' ')[0]}</span><a class="hero-link" href="#/rekap">Rekap ${ic('right')}</a></div>
      <div class="big-money">${r.untung < 0 ? '−' : ''}${L.rp(Math.abs(r.untung))}</div>
      <div class="mini"><div><small>Uang masuk</small><b>${L.rp(r.masuk)}</b></div><div><small>Uang keluar</small><b>${L.rp(r.keluar)}</b></div></div>
      ${bm.total ? `<p class="hero-note">${ic('wait')}Masih ditunggu ${L.rp(bm.total)}</p>` : ''}
    </section>
    <section class="card">
      ${harus.length ? `<div><h2>${harus.length} orang harus ditagih</h2><p class="sub">Total ${L.rp(harus.reduce((s, b) => s + b.nominal, 0))} belum dibayar</p></div>
        <div>${harus.map(barisTagihan).join('')}</div>` :
      `<div class="okline"><span class="iconbox">${ic('check')}</span><div><h3>Tidak ada yang harus ditagih hari ini</h3>
        <p class="sub small">${nanti[0] ? `Berikutnya: ${esc(nanti[0].p.nama)}, ${esc(nanti[0].status.teks)}` : 'Tidak ada tagihan 7 hari ke depan'}</p></div></div>`}
      ${nanti.length ? `<a class="btn ghost full" href="#/tagihan">${nanti.length} tagihan lagi minggu ini ${ic('right')}</a>` : ''}
    </section>
    <section class="card">
      <div class="row"><span class="iconbox">${ic('door')}</span><div class="grow"><h2>${kosongList.length ? `${kosongList.length} kamar kosong` : 'Semua kamar terisi'}</h2>
        <p class="sub">dari ${rooms.length} kamar</p></div></div>
      ${kosongList.length ? `<div class="chips">${kosongList.slice(0, 8).map((k) => `<button class="chip-room" style="${kvars(kos(k.kosId))}" data-act="kamar" data-id="${k.id}">Kamar ${k.no}${a === 'all' && state.kos.length > 1 ? ' ' + esc(pendek(kos(k.kosId))) : ''}</button>`).join('')}
        ${kosongList.length > 8 ? `<a class="btn ghost" href="#/kamar">+${kosongList.length - 8} lagi</a>` : ''}</div>` : ''}
    </section>
  </main>
  <div class="stick"><a class="btn big dark" href="#/catat?jenis=keluar">${ic('plus')}Catat pengeluaran</a></div>`;
};

V.tagihan = () => {
  if (!state.kos.length) return V.mulai();
  const t = today(), a = aktif();
  const open = L.tagihanTerbuka(state, t, 7, a);
  const telat = open.filter((b) => b.status.kode === 'telat');
  const minggu = open.filter((b) => b.status.kode !== 'telat');
  const lunas = state.trx
    .filter((x) => x.kategori === 'Sewa' && x.penghuniId && L.ym(x.tanggal) === L.ym(t) && (a === 'all' || x.kosId === a))
    .sort((x, y) => (x.tanggal < y.tanggal ? 1 : -1));
  const tampil = ui.lunasSemua ? lunas : lunas.slice(0, 3);
  const grup = (judul, cls, list) => `<div class="group"><h3 class="${cls}">${judul}</h3><div class="card flush">${list.map(barisTagihan).join('')}</div></div>`;
  return `<main class="page">
    ${kepala('Tagihan')}
    ${!open.length ? `<div class="card"><div class="okline"><span class="iconbox">${ic('check')}</span><div><h3>Aman, tidak ada tagihan</h3><p class="sub small">Tidak ada yang telat atau jatuh tempo 7 hari ke depan.</p></div></div></div>` : ''}
    ${telat.length ? grup(`Telat bayar (${telat.length})`, 'late', telat) : ''}
    ${minggu.length ? grup('Minggu ini', '', minggu) : ''}
    ${lunas.length ? `<div class="group"><h3 class="paid">Sudah bayar bulan ini (${lunas.length})</h3><div class="card flush">${tampil.map((x) => {
      const p = penghuni(x.penghuniId);
      return `<div class="bill paid"><span class="avatar sm av-lunas" aria-hidden="true">${esc(inisial(p?.nama))}</span><div class="who"><span class="nm">${esc(p?.nama || 'Penghuni')}</span>
        <span class="st-lunas">${p ? kdot(kos(p.kosId)) + esc(labelKamar(p)) + ' · ' : ''}dibayar ${L.fmtTglPendek(x.tanggal)} · ${L.rp(x.nominal)}</span></div>
        <button class="btn line" data-act="ubahbayar" data-id="${x.id}">Ubah</button></div>`;
    }).join('')}</div>
    ${lunas.length > 3 ? `<button class="btn ghost full" data-act="lunasSemua">${ui.lunasSemua ? 'Tampilkan sedikit' : `Lihat semua (${lunas.length})`}</button>` : ''}</div>` : ''}
  </main>`;
};

V.kamar = () => {
  if (!state.kos.length) return V.mulai();
  const a = aktif();
  const daftarKos = a === 'all' ? state.kos : [kos(a)];
  const rooms = L.kamarKos(state, a);
  const hitung = (s) => rooms.filter((r) => L.statusKamar(state, r) === s).length;
  const t = today();
  const open = L.tagihanTerbuka(state, t, 0, a);
  const tempo = (p) => {
    const b = L.daftarTagihan({ ...state, penghuni: [p] }, t, L.addDays(t, 400)).find((x) => !x.paid);
    // Tahun ikut ditulis kalau bukan tahun ini (penyewa 6 bulan atau 1 tahun), supaya tidak terbaca sebagai hari ini.
    // Tanpa kata "Tempo" untuk kasus ini supaya muat di kamar yang sempit.
    const tahunIni = b?.due.slice(0, 4) === t.slice(0, 4);
    return b ? `<span class="tempo st-${b.status.kode}">${tahunIni ? 'Tempo ' + L.fmtTglPendek(b.due) : L.fmtTglPendek(b.due) + '/' + b.due.slice(2, 4)}</span>` : '';
  };
  const tanda = (r) => {
    const p = L.penghuniDi(state, r.id);
    const b = p && open.find((x) => x.p.id === p.id);
    return b ? `<span class="dot ${b.status.kode}" aria-label="${esc(b.status.teks)}"></span>` : '';
  };
  return `<main class="page">
    ${kepala('Kamar')}
    <div class="legend"><div class="lg-kosong">${hitung('kosong')} kosong</div><div class="lg-terisi">${hitung('terisi')} terisi</div><div class="lg-perbaikan">${hitung('perbaikan')} diperbaiki</div></div>
    ${daftarKos.map((k) => {
      const list = L.kamarKos(state, k.id);
      return `<div class="group" style="${kvars(k)}">${daftarKos.length > 1 ? `<h3 class="kh"><i class="kdot big"></i>${esc(k.nama)}</h3>` : ''}
        ${list.length ? `<div class="denah">${list.map((r) => {
          const s = L.statusKamar(state, r), p = L.penghuniDi(state, r.id);
          return `<button class="pintu ${s}" data-act="kamar" data-id="${r.id}"><span class="no">${r.no}${tanda(r)}</span>
            <span class="meta"><span class="who">${s === 'kosong' ? 'Kosong' : s === 'perbaikan' ? ic('wrench') : esc(p.nama.split(' ')[0])}</span>${s === 'terisi' && p ? tempo(p) : ''}</span></button>`;
        }).join('')}</div>` : `<p class="hint">Belum ada kamar. <a href="#/kos?id=${k.id}">Atur jumlah kamar</a></p>`}</div>`;
    }).join('')}
    <div class="dotkey"><span><i class="dot telat"></i>Telat bayar</span><span><i class="dot hariini"></i>Bayar hari ini</span></div>
    <p class="hint">Tempo = tanggal bayar berikutnya.</p>
  </main>`;
};

V.menu = () => {
  const item = (href, i, l, val = '', cls = '') => `<a href="${href}"><span class="ic ${cls}">${ic(i)}</span><span class="grow">${l}</span>${val ? `<span class="val">${esc(val)}</span>` : ''}${ic('right')}</a>`;
  return `<main class="page">
    <h1>Menu</h1>
    <div class="group"><h3>Uang</h3><div class="list">
      ${item('#/catat?jenis=keluar', 'receipt', 'Catat pengeluaran')}${item('#/catat?jenis=masuk', 'coins', 'Uang masuk lain')}
      ${item('#/rekap', 'layers', 'Rekap bulanan')}${item('#/riwayat', 'history', 'Riwayat uang')}</div></div>
    <div class="group"><h3>Penghuni dan kamar</h3><div class="list">
      ${item('#/penghuni-list', 'users', 'Daftar penghuni')}${item('#/kamar', 'door', 'Kamar')}${item('#/lokasi', 'pin', 'Lokasi kos')}</div></div>
    <div class="group"><h3>Pengingat</h3><div class="list">
      ${item('#/jam', 'alarm', 'Jam pengingat', state.set.jam.replace(':', '.'))}${item('#/pesan', 'wa', 'Pesan WhatsApp', '', 'wa')}
      ${item('#/notif', 'battery', 'Notifikasi tidak muncul?')}</div></div>
    <div class="group"><h3>Akun dan data</h3><div class="list">
      ${item('#/akun', 'login', 'Akun Google', akun ? (S.statusSinkron() === 'jalan' ? 'Tersambung' : 'Perlu dicek') : 'Belum masuk')}${item('#/cadangan', 'cloud', 'Cadangan data')}</div></div>
  </main>`;
};

V.catat = (q) => {
  const masuk = q.jenis === 'masuk';
  const kats = masuk ? L.KATEGORI_MASUK : L.KATEGORI_KELUAR;
  form.kosId ??= aktif() === 'all' ? state.kos[0]?.id : aktif();
  form.tanggal ??= today();
  return `<main class="page form">
    ${back()}
    <h1>${masuk ? 'Catat uang masuk' : 'Catat pengeluaran'}</h1>
    ${masuk ? '<p class="hint">Untuk uang selain sewa, misalnya parkir atau laundry. Sewa dicatat lewat tombol Sudah bayar.</p>' : ''}
    <label class="f">Berapa?<input class="input money" id="nominal" inputmode="numeric" autocomplete="off" placeholder="Rp0" value="${form.nominal ? L.rp(form.nominal) : ''}"></label>
    <div class="group"><h3>Untuk apa?</h3><div class="tiles">${kats.map(([i, l]) =>
      `<button class="tile" data-act="pilih" data-k="kategori" data-v="${l}" aria-pressed="${form.kategori === l}">${ic(i)}${l}</button>`).join('')}</div></div>
    ${state.kos.length > 1 ? `<div class="group"><h3>Kos yang mana?</h3><div class="tiles">${state.kos.map((k) =>
      `<button class="tile short" data-act="pilih" data-k="kosId" data-v="${k.id}" aria-pressed="${form.kosId === k.id}">${form.kosId === k.id ? ic('check') : ''}${esc(pendek(k))}</button>`).join('')}</div></div>` : ''}
    <label class="f">Tanggal<input class="input" type="date" id="tanggal" value="${form.tanggal}" max="${today()}"></label>
    <label class="f">Catatan (boleh kosong)<input class="input" id="catatan" value="${esc(form.catatan || '')}" placeholder="Misalnya: ganti keran Kamar 9"></label>
    <p class="err" id="err" hidden></p>
  </main>
  <div class="bottom"><button class="btn big primary" data-act="simpancatat" data-jenis="${masuk ? 'masuk' : 'keluar'}">Simpan</button></div>`;
};

V.rekap = () => {
  const bulan = ui.rekapBulan, k = state.kos.find((x) => x.id === ui.rekapKos) ? ui.rekapKos : 'all';
  const r = L.rekap(state, bulan, k);
  const ini = bulan === L.ym(today());
  const bm = ini ? L.belumMasuk(state, today(), k) : null;
  const top = r.kategori[0];
  const nama = k === 'all' ? (state.kos.length > 1 ? `${state.kos.length} kos` : namaAktif()) : kos(k).nama;
  return `<main class="page">
    ${back()}
    <h1>Rekap</h1>
    ${state.kos.length > 1 ? `<div class="tabs" role="group" aria-label="Pilih kos">${[['all', 'Semua'], ...state.kos.map((x) => [x.id, pendek(x)])].map(([id, l]) =>
      `<button data-act="rekapkos" data-id="${id}" aria-pressed="${k === id}">${esc(l)}</button>`).join('')}</div>` : ''}
    <div class="month"><button data-act="rekapbulan" data-d="-1" aria-label="Bulan sebelumnya">${ic('left')}</button><span>${L.namaBulan(bulan)}</span>
      <button data-act="rekapbulan" data-d="1" aria-label="Bulan berikutnya" ${ini ? 'disabled' : ''}>${ic('right')}</button></div>
    <div class="profit ${r.untung < 0 ? 'minus' : ''}"><span style="font-weight:700">${r.untung < 0 ? (ini ? 'Sementara rugi' : 'Rugi') : 'Untung'} ${ini ? 'bulan ini' : L.namaBulan(bulan)}, ${esc(nama)}</span>
      <span class="big-money">${L.rp(Math.abs(r.untung))}</span><p>Uang masuk ${L.rp(r.masuk)}, uang keluar ${L.rp(r.keluar)}.</p></div>
    ${!r.masuk && !r.keluar ? '<p class="hint">Belum ada catatan uang di bulan ini.</p>' : ''}
    ${k === 'all' && state.kos.length > 1 ? `<div class="card"><h3>Untung per kos</h3>${r.perKos.map((x) =>
      `<div class="kv"><div><div style="font-weight:700">${kdot(x.kos)}${esc(x.kos.nama)}</div><div class="sub small">${L.kamarKos(state, x.kos.id).length} kamar</div></div><b class="${x.untung < 0 ? 'neg' : 'pos'}">${L.rp(x.untung)}</b></div>`).join('')}</div>` : ''}
    ${r.masuk ? `<div class="card"><div class="kv"><h3>Uang masuk</h3><b>${L.rp(r.masuk)}</b></div>${r.masukKategori.map(([n, v]) =>
      `<div class="kv"><div><div style="font-weight:700">${esc(n)}</div>${n === 'Sewa' ? `<div class="sub small">${r.jumlahSewa} kali bayar</div>` : ''}</div><b>${L.rp(v)}</b></div>`).join('')}</div>` : ''}
    ${r.keluar ? `<div class="card"><div class="kv"><h3>Uang keluar</h3><b>${L.rp(r.keluar)}</b></div>
      <p class="sub">Paling banyak untuk ${esc(top[0].toLowerCase())}, ${Math.round((top[1] / r.keluar) * 100)}%.</p>
      ${r.kategori.map(([n, v], i) => `<div class="bar"><div class="kv"><span style="font-weight:600">${esc(n)}</span><span style="font-weight:700">${L.rp(v)}</span></div>
        <div class="track"><i class="${i === 0 ? 'top' : ''}" style="width:${Math.max(3, (v / top[1]) * 100)}%"></i></div></div>`).join('')}</div>` : ''}
    ${bm && bm.total ? `<div class="note due">${ic('wait')}<span>Sewa belum masuk ${L.namaBulan(bulan).split(' ')[0]}: ${L.rp(bm.total)} dari ${bm.jumlah} tagihan. Belum dihitung di untung.</span></div>` : ''}
    <div class="note">${ic('info')}<span>Uang dihitung di bulan diterima. Sewa 3 bulan yang dibayar sekaligus masuk semua di bulan itu.</span></div>
  </main>`;
};

V.riwayat = () => {
  const bulan = ui.riwayatBulan, ini = bulan === L.ym(today());
  const list = state.trx.filter((x) => L.ym(x.tanggal) === bulan).sort((x, y) => (x.tanggal < y.tanggal ? 1 : -1));
  return `<main class="page">${back()}<h1>Riwayat uang</h1>
    <div class="month"><button data-act="riwayatbulan" data-d="-1" aria-label="Bulan sebelumnya">${ic('left')}</button><span>${L.namaBulan(bulan)}</span>
      <button data-act="riwayatbulan" data-d="1" aria-label="Bulan berikutnya" ${ini ? 'disabled' : ''}>${ic('right')}</button></div>
    ${list.length ? `<div class="list">${list.map((x) => {
      const p = x.penghuniId && penghuni(x.penghuniId);
      return `<button data-act="trx" data-id="${x.id}"><span class="grow">${esc(x.kategori)}${p ? ', ' + esc(p.nama) : ''}
        <small>${L.fmtTgl(x.tanggal)}${state.kos.length > 1 ? ', ' + esc(pendek(kos(x.kosId))) : ''}${x.catatan ? ', ' + esc(x.catatan) : ''}</small></span>
        <b class="${x.jenis === 'masuk' ? 'pos' : 'neg'}">${x.jenis === 'masuk' ? '+' : '-'}${L.rp(x.nominal)}</b></button>`;
    }).join('')}</div>` : '<p class="hint">Belum ada catatan di bulan ini.</p>'}
  </main>`;
};

V.penghuni = (q) => {
  const ada = q.id && penghuni(q.id);
  if (!form._init) {
    form = { _init: 1, kamarId: q.kamar || '', masuk: today(), periode: 1, sudahBayar: true };
    if (ada) Object.assign(form, { nama: ada.nama, wa: ada.wa, kamarId: ada.kamarId, masuk: ada.masuk, periode: ada.periode, sewa: ada.sewa });
    else if (q.kamar) form.sewa = L.hargaKamar(state, kamar(q.kamar));
  }
  const r = kamar(form.kamarId);
  // Jangka bayar yang boleh dipilih mengikuti kos dari kamar yang dipilih.
  const izin = r ? L.periodeKos(state, r.kosId) : L.SEMUA_PERIODE;
  const daftarPeriode = ada && !izin.includes(Number(form.periode)) ? [...izin, Number(form.periode)].sort((x, y) => x - y) : izin;
  if (!ada && !izin.includes(Number(form.periode))) { form.periode = izin[0]; if (r && !form.sewaDiubah) form.sewa = L.hargaPeriode(state, r, form.periode); }
  const pilihan = state.kamar.filter((k) => !k.perbaikan && (k.id === form.kamarId || L.statusKamar(state, k) === 'kosong'))
    .sort((x, y) => (x.kosId === y.kosId ? x.no - y.no : pendek(kos(x.kosId)).localeCompare(pendek(kos(y.kosId)))));
  const p = { masuk: form.masuk, periode: Number(form.periode) };
  const k0 = L.periodeAwal(p, today());
  const due0 = L.jatuhTempo(p, k0);
  const lalu = form.masuk < today();
  const normal = r ? L.hargaPeriode(state, r, form.periode) : 0;
  return `<main class="page form">
    ${back()}
    <div><p class="sub">${r ? `${esc(kos(r.kosId)?.nama)}, Kamar ${r.no}` : 'Pilih kamarnya di bawah'}</p><h1>${ada ? 'Ubah penghuni' : 'Penghuni baru'}</h1></div>
    ${N.bisaPilihKontak ? `<button class="btn big primary" data-act="kontak">${ic('contact')}Ambil dari kontak HP</button>` : ''}
    ${form.dariKontak ? `<div class="contact"><span class="avatar">${esc((form.nama || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase())}</span>
      <div class="grow"><div style="font-weight:800;font-size:16px">${esc(form.nama)}</div><div class="sub small">${esc(form.wa || 'Tanpa nomor')}, dari kontak HP</div></div></div>` : ''}
    <label class="f">Nama<input class="input" id="nama" value="${esc(form.nama || '')}" autocomplete="off" placeholder="Nama penghuni"></label>
    <label class="f">Nomor WhatsApp (boleh kosong)<input class="input" id="wa" type="tel" inputmode="tel" value="${esc(form.wa || '')}" placeholder="08..."></label>
    ${!q.kamar || ada ? `<label class="f">Kamar<select class="input" id="kamarId"><option value="">Pilih kamar</option>${pilihan.map((k) =>
      `<option value="${k.id}" ${k.id === form.kamarId ? 'selected' : ''}>${state.kos.length > 1 ? esc(pendek(kos(k.kosId))) + ', ' : ''}Kamar ${k.no}</option>`).join('')}</select></label>` : ''}
    <label class="f">Mulai masuk<input class="input" type="date" id="masuk" value="${form.masuk}" ${ada ? 'disabled' : ''}></label>
    <div class="group"><h3>Bayar tiap</h3><div class="tiles two">${daftarPeriode.map((v) => [v, L.PERIODE[v]]).map(([v, l]) =>
      `<button class="tile short" data-act="pilih" data-k="periode" data-v="${v}" aria-pressed="${Number(form.periode) === Number(v)}" ${ada ? 'disabled' : ''}>${Number(form.periode) === Number(v) ? ic('check') : ''}${l}</button>`).join('')}</div>
      ${!ada && r && izin.length < L.SEMUA_PERIODE.length ? `<p class="hint">${esc(kos(r.kosId)?.nama || 'Kos ini')} ${izin.length === 1 ? `hanya menerima bayar tiap ${L.PERIODE[izin[0]]}` : `tidak punya opsi ${L.SEMUA_PERIODE.filter((v) => !izin.includes(v)).map((v) => L.PERIODE[v]).join(' dan ')}`}.</p>` : ''}
      ${ada ? '<p class="hint">Tanggal masuk dan jangka bayar tidak bisa diubah supaya riwayat bayar tetap benar. Kalau salah, catat penghuni keluar lalu masukkan lagi.</p>' : ''}</div>
    <div class="group"><label class="f">Sewa tiap ${L.PERIODE[form.periode]}<input class="input" id="sewa" inputmode="numeric" value="${form.sewa ? L.rp(form.sewa) : ''}" placeholder="Rp0"></label>
      ${normal ? `<p class="hint" id="diskon">${infoDiskon(form.sewa, normal, Number(form.periode))}</p>` : ''}</div>
    ${ada ? '' : `<label class="check"><input type="checkbox" id="sudahBayar" ${form.sudahBayar ? 'checked' : ''}>${lalu ? `Sewa ${L.fmtTgl(due0)} sudah dibayar` : 'Bayar pertama sudah diterima'}</label>
      <p class="hint">${lalu ? `Tagihan dihitung mulai ${L.fmtTgl(due0)}.` : `Tagihan berikutnya: ${L.fmtTgl(L.jatuhTempo(p, 1))}.`} Pengingat muncul di HP 3 hari sebelumnya.</p>`}
    <p class="err" id="err" hidden></p>
  </main>
  <div class="bottom"><button class="btn big primary" data-act="simpanpenghuni" data-id="${ada ? ada.id : ''}">Simpan penghuni</button></div>`;
};

V['penghuni-list'] = () => {
  const aktifList = state.penghuni.filter((p) => L.masihTinggal(p));
  const keluar = state.penghuni.filter((p) => !L.masihTinggal(p)).sort((a, b) => (a.keluar < b.keluar ? 1 : -1)).slice(0, 30);
  const t = today();
  const berikut = (p) => { const b = L.daftarTagihan({ ...state, penghuni: [p] }, t, L.addDays(t, 400)).find((x) => !x.paid); return b ? b.status.teks : 'Lunas'; };
  return `<main class="page">${back()}<h1>Daftar penghuni</h1>
    ${state.kos.map((k) => {
      const list = aktifList.filter((p) => p.kosId === k.id).sort((a, b) => (kamar(a.kamarId)?.no ?? 0) - (kamar(b.kamarId)?.no ?? 0));
      return list.length ? `<div class="group"><h3>${esc(k.nama)} (${list.length})</h3><div class="list">${list.map((p) =>
        `<a href="#/penghuni?id=${p.id}"><span class="grow">${esc(p.nama)}<small>Kamar ${kamar(p.kamarId)?.no}, ${L.rp(p.sewa)} tiap ${L.PERIODE[p.periode]}, bayar berikutnya: ${esc(kecil(berikut(p)))}${p.keluar ? `, keluar ${L.fmtTgl(p.keluar)}` : ""}</small></span>${ic('right')}</a>`).join('')}</div></div>` : '';
    }).join('')}
    ${!aktifList.length ? '<p class="hint">Belum ada penghuni. Ketuk kamar kosong di halaman Kamar untuk menambah.</p>' : ''}
    ${keluar.length ? `<div class="group"><h3>Sudah keluar</h3><div class="list">${keluar.map((p) =>
      `<div><span class="grow">${esc(p.nama)}<small>${esc(pendek(kos(p.kosId)))} Kamar ${kamar(p.kamarId)?.no ?? '-'}, keluar ${L.fmtTgl(p.keluar)}</small></span></div>`).join('')}</div></div>` : ''}
  </main>`;
};

V.lokasi = () => `<main class="page">${back()}<h1>Lokasi kos</h1>
  <p class="hint">Ketuk Ubah untuk ganti nama, alamat, atau jumlah kamar.</p>
  ${state.kos.map((k) => `<div class="card kcard" style="flex-direction:row;align-items:center;${kvars(k)}"><div class="grow" style="flex:1"><h3 class="kh"><i class="kdot big"></i>${esc(k.nama)}</h3>
    <p class="sub small">${L.kamarKos(state, k.id).length} kamar, ${L.rp(k.harga)} per ${L.namaSatuan(L.satuanHarga(state, k.id))}${L.periodeKos(state, k.id).length < 4 ? ', bayar tiap ' + L.periodeKos(state, k.id).map((v) => L.PERIODE[v]).join(' / ') : ''}${k.alamat ? '<br>' + esc(k.alamat) : ''}</p></div>
    <a class="btn soft" href="#/kos?id=${k.id}">Ubah</a></div>`).join('')}
  <a class="btn big line" href="#/kos">${ic('plus')}Tambah lokasi kos</a>
  ${state.kos.length < 3 ? `<p class="hint">Punya ${state.kos.length === 1 ? 'kos lain' : 'satu kos lagi'}? Tambahkan di sini. Tiap kos otomatis dapat warna sendiri, dan warnanya bisa diganti lewat tombol Ubah.</p>` : ''}
</main>`;

V.kos = (q) => {
  const ada = q.id && kos(q.id);
  if (!form._init) {
    form = { _init: 1, nama: ada?.nama || '', alamat: ada?.alamat || '', harga: ada?.harga || '', jumlah: ada ? L.kamarKos(state, ada.id).length : 10, periode: ada ? L.periodeKos(state, ada.id) : [...L.SEMUA_PERIODE], warna: ada ? wIdx(ada) : state.kos.length % WARNA.length };
  }
  const beda = ada ? L.kamarKos(state, ada.id).filter((k) => k.harga).length : 0;
  return `<main class="page form">${back()}
    <h1>${ada ? 'Ubah ' + esc(ada.nama) : state.kos.length ? 'Tambah lokasi kos' : 'Kos pertama'}</h1>
    <label class="f">Nama kos<input class="input" id="nama" value="${esc(form.nama)}" placeholder="Misalnya: Kos Melati"></label>
    <label class="f">Alamat (boleh kosong)<input class="input" id="alamat" value="${esc(form.alamat)}" placeholder="Tulis alamat"></label>
    <div class="group"><h3>Jumlah kamar</h3>
      <div class="stepper"><button data-act="jumlah" data-d="-1" aria-label="Kurangi kamar">${ic('minus')}</button><output id="jumlah">${form.jumlah}</output><button data-act="jumlah" data-d="1" aria-label="Tambah kamar">${ic('plus')}</button></div>
      <p class="hint">Nomor kamar otomatis: Kamar 1 sampai ${form.jumlah}. Kamar yang masih ada penghuninya tidak ikut terhapus.</p></div>
    <div class="group"><h3>Warna kos</h3>
      <div class="swatches" role="group" aria-label="Warna kos">${WARNA.map((w, i) => `<button class="sw" style="--kc:${w[1]}" data-act="pilih" data-k="warna" data-v="${i}" aria-pressed="${Number(form.warna) === i}" aria-label="${w[0]}"><span class="swc">${Number(form.warna) === i ? ic('check') : ''}</span><span class="swn">${w[0]}</span></button>`).join('')}</div>
      <p class="hint">Warna ini dipakai di kamar, tagihan, dan daftar kos, supaya tiap kos mudah dibedakan.</p></div>
    <div class="group"><h3>Jangka bayar yang tersedia</h3>
      <div class="tiles two">${L.SEMUA_PERIODE.map((v) => `<button type="button" class="tile short" data-act="periodekos" data-v="${v}" aria-pressed="${form.periode.includes(v)}">${form.periode.includes(v) ? ic('check') : ''}${L.PERIODE[v]}</button>`).join('')}</div>
      <p class="hint">Matikan yang tidak ada di kos ini. Misalnya kos yang tidak punya opsi bulanan: hanya nyalakan 6 bulan (dan 1 tahun kalau ada). Penghuni baru di kos ini hanya bisa memilih jangka yang dinyalakan.</p></div>
    <label class="f">Harga sewa per ${L.namaSatuan(Math.min(...form.periode))}<input class="input" id="harga" inputmode="numeric" value="${form.harga ? L.rp(form.harga) : ''}" placeholder="Rp0"></label>
    ${ada ? `<p class="hint">${beda ? `${beda} kamar punya harga sendiri. ` : ''}Harga per kamar bisa diubah dengan mengetuk kamarnya di halaman Kamar.</p>` : ''}
    <p class="err" id="err" hidden></p>
  </main>
  <div class="bottom"><button class="btn big primary" data-act="simpankos" data-id="${ada ? ada.id : ''}">${ada ? 'Simpan perubahan' : 'Simpan kos'}</button>
    ${ada ? `<button class="btn danger full" data-act="hapuskos" data-id="${ada.id}">Hapus lokasi ini</button>` : ''}</div>`;
};

V.jam = () => `<main class="page form">${back()}<h1>Jam pengingat</h1>
  <p class="hint">Pengingat muncul di HP 3 hari sebelum jatuh tempo, di hari jatuh tempo, dan tiap hari selama masih ada yang telat.</p>
  <label class="f">Jam<input class="input" type="time" id="jam" value="${state.set.jam}"></label>
  <button class="btn big line" data-act="cobanotif">${ic('bell')}Coba notifikasi sekarang</button>
</main><div class="bottom"><button class="btn big primary" data-act="simpanjam">Simpan</button></div>`;

V.pesan = () => {
  const contoh = L.isiPesan(state.set.pesan, { nama: 'Sekar', kamar: 'Kamar 2', kos: 'Kos Melati', nominal: 'Rp1.200.000', tanggal: 'hari ini (Senin, 16/11)' });
  return `<main class="page form">${back()}<h1>Pesan WhatsApp</h1>
  <p class="hint">Kata dalam kurung kurawal diganti otomatis: {nama}, {kamar}, {kos}, {nominal}, {tanggal}.</p>
  <label class="f">Isi pesan<textarea class="input" id="pesan">${esc(state.set.pesan)}</textarea></label>
  <div class="group"><h3>Contoh hasilnya</h3><div class="bubble" id="contoh">${esc(contoh)}</div></div>
  <button class="btn line full" data-act="pesanbawaan">Kembalikan pesan bawaan</button>
</main><div class="bottom"><button class="btn big primary" data-act="simpanpesan">Simpan</button></div>`;
};

V.notif = () => `<main class="page form">${back()}<h1>Notifikasi tidak muncul?</h1>
  <div class="card"><h3>1. Izinkan notifikasi</h3><p class="hint">Tanpa izin ini, pengingat jatuh tempo tidak bisa muncul.</p>
    <button class="btn primary full" data-act="izinnotif">${ic('bell')}Izinkan notifikasi</button></div>
  <div class="card"><h3>2. Matikan penghemat baterai untuk aplikasi ini</h3>
    <p class="hint">Buka Setelan HP, pilih Aplikasi, cari Pantau Kos, pilih Baterai, lalu pilih Tidak dibatasi. Nama menunya bisa sedikit beda di tiap merek HP.</p></div>
  <div class="card"><h3>3. Coba</h3><p class="hint">Notifikasi percobaan muncul sekitar 10 detik setelah tombol ditekan.</p>
    <button class="btn line full" data-act="cobanotif">Kirim notifikasi percobaan</button></div>
</main>`;

const SARAN_ERR = {
  konfigurasi: 'Login Google di aplikasi ini belum cocok dengan pengaturan Firebase (biasanya sidik jari SHA-1 atau file google-services.json). Khalid perlu memeriksa PANDUAN.md bagian "Kalau login Google gagal".',
  izin: 'Database menolak akses. Khalid perlu memeriksa aturan Firestore (firestore.rules) sudah di-Publish.',
  jaringan: 'Internet sedang tidak ada atau lemah.',
  lain: 'Penyebabnya belum jelas. Coba lagi, kalau tetap gagal kabari Khalid.',
};
V.akun = () => {
  const jalan = S.statusSinkron() === 'jalan';
  const err = ui.errMasuk;
  if (!S.bisaSinkron) return `<main class="page">${back()}<h1>Akun Google</h1><p class="hint">Masuk dengan Google hanya tersedia di aplikasi Android.</p></main>`;
  if (akun && jalan) return `<main class="page">${back()}<h1>Akun Google</h1>
    <div class="card"><div class="okline"><span class="iconbox">${ic('check')}</span><div><h3>Data tersinkron</h3><p class="sub small">${esc(akun.email || akun.nama || '')}</p></div></div>
    <p class="hint">Semua perubahan otomatis tersimpan di akun ini. HP lain yang masuk dengan akun yang sama akan melihat data yang sama. Kalau sedang tidak ada internet, data dikirim begitu tersambung.</p></div>
    <button class="btn big line" data-act="keluarakun">Keluar dari akun</button></main>`;
  if (akun) return `<main class="page">${back()}<h1>Akun Google</h1>
    <div class="card"><div class="okline"><span class="iconbox">${ic('wait')}</span><div><h3>Sudah masuk, data belum tersambung</h3><p class="sub small">${esc(akun.email || akun.nama || '')}</p></div></div>
    <p class="hint">Data tetap aman di HP ini dan semua fitur tetap jalan. ${esc(SARAN_ERR[ui.errSinkron] || SARAN_ERR.jaringan)}</p>
    <button class="btn big primary" data-act="sambungulang">Sambungkan lagi</button></div>
    <button class="btn big line" data-act="keluarakun">Keluar dari akun</button></main>`;
  return `<main class="page">${back()}<h1>Akun Google</h1>
    ${err && err.jenis !== 'batal' ? `<div class="note due">${ic('info')}<span>${esc(PESAN_MASUK[err.jenis])}${err.jenis === 'konfigurasi' || err.jenis === 'lain' ? ' Keterangan untuk Khalid: ' + esc(err.detail) : ''}</span></div>` : ''}
    <div class="card"><h3>Belum masuk</h3><p class="hint">Masuk dengan Google supaya data aman kalau HP hilang atau ganti HP, dan bisa dibuka di HP lain.</p>
    <button class="btn big primary" data-act="masuk">${ic('login')}Masuk dengan Google</button></div></main>`;
};

V.cadangan = () => `<main class="page">${back()}<h1>Cadangan data</h1>
  <div class="note">${ic('info')}<span>${akun ? 'Data sudah tersimpan otomatis di akun Google ' + esc(akun.email || '') + '.' : 'Belum masuk akun Google, jadi data hanya ada di HP ini. Masuk lewat Menu, Akun Google, supaya aman.'}</span></div>
  ${MEMORI ? '' : `<div class="card"><h3>Simpan salinan</h3><p class="hint">Buat file cadangan, lalu simpan ke Google Drive atau kirim ke WhatsApp sendiri.</p>
    <button class="btn primary full" data-act="ekspor">${ic('cloud')}Simpan cadangan</button></div>`}
  <div class="card"><h3>Pulihkan dari file</h3><p class="hint">Data di HP ini akan diganti dengan isi file cadangan.</p>
    <label class="btn line full">Pilih file cadangan<input type="file" id="impor" accept="application/json,.json" hidden></label></div>
</main>`;

// ---------- lembar bawah ----------
let sheetEl = null;
function sheet(html) {
  tutupSheet();
  sheetEl = document.createElement('div');
  sheetEl.className = 'scrim';
  sheetEl.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="handle"></div>${html}</div>`;
  sheetEl.addEventListener('click', (e) => { if (e.target === sheetEl) tutupSheet(); });
  document.body.appendChild(sheetEl);
  sheetEl.querySelector('button, a, input')?.focus({ preventScroll: true });
}
function tutupSheet() { sheetEl?.remove(); sheetEl = null; }
function tanya(judul, teks, ya, fn, bahaya = true) {
  sheet(`<h2>${judul}</h2><p class="hint" style="font-size:15px">${teks}</p>
    <button class="btn big ${bahaya ? 'dark' : 'primary'}" data-act="ya">${ya}</button><button class="btn big line" data-act="tutup">Tidak jadi</button>`);
  onYa = fn;
}
let onYa = null;

let toastTimer;
function toast(teks, aksi) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `${ic('ok')}<p>${esc(teks)}</p>${aksi ? `<button class="btn">${aksi.label}</button>` : ''}`;
  if (aksi) el.querySelector('button').onclick = () => { el.remove(); aksi.fn(); };
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 6000);
}

function sheetPilihKos() {
  const t = today(), a = aktif();
  const opsi = [['all', 'Semua kos', 'layers'], ...state.kos.map((k) => [k.id, k.nama, 'house'])].map(([id, nama, i]) => {
    const rooms = L.kamarKos(state, id), ks = rooms.filter((r) => L.statusKamar(state, r) === 'kosong').length;
    const tg = L.tagihanTerbuka(state, t, 0, id).length;
    const info = `${rooms.length} kamar, ${ks ? ks + ' kosong' : 'semua terisi'}${tg ? `, ${tg} harus ditagih` : ''}`;
    return `<button class="opt" style="${id === 'all' ? '' : kvars(kos(id))}" data-act="setkos" data-id="${id}" aria-pressed="${a === id}"><span class="iconbox ${id === 'all' ? '' : 'kc'}">${ic(i)}</span>
      <span class="grow" style="flex:1"><span style="display:block;font-weight:800;font-size:16px">${esc(nama)}</span><span class="sub small">${info}</span></span>${a === id ? ic('ok') : ''}</button>`;
  }).join('');
  sheet(`<h2>Lihat kos yang mana?</h2>${opsi}<a class="btn big line" href="#/lokasi" data-act="tutup">${ic('settings')}Atur lokasi kos</a>`);
}

function sheetIngatkan(ref) {
  const b = cariTagihan(ref);
  if (!b) return;
  const no = L.nomorWA(b.p.wa);
  if (!no) {
    sheet(`<h2>Nomor WhatsApp ${esc(b.p.nama)} belum ada</h2><p class="hint" style="font-size:15px">Tambahkan nomornya dulu, atau ambil dari kontak HP.</p>
      <a class="btn big primary" href="#/penghuni?id=${b.p.id}" data-act="tutup">Tambah nomor</a>`);
    return;
  }
  const r = kamar(b.p.kamarId);
  const sel = L.diffDays(today(), b.due);
  const hariTgl = `${L.namaHari(b.due)}, ${L.fmtTglPendek(b.due)}`;
  const tgl = sel === 0 ? `hari ini (${hariTgl})` : sel === 1 ? `besok (${hariTgl})` : sel > 1 ? `pada ${hariTgl}` : `pada ${hariTgl} (sudah lewat ${-sel} hari)`;
  const pesan = L.isiPesan(state.set.pesan, { nama: b.p.nama.split(' ')[0], kamar: `Kamar ${r?.no}`, kos: kos(b.p.kosId)?.nama || '', nominal: L.rp(b.nominal), tanggal: tgl });
  sheet(`<div><h2>Ingatkan ${esc(b.p.nama)}</h2><p class="sub">Ke WhatsApp ${esc(b.p.wa)}</p></div>
    <div class="bubble">${esc(pesan)}</div>
    <a class="btn line" href="#/pesan" data-act="tutup">${ic('pencil')}Ubah pesan</a>
    <a class="btn big wa-solid" data-act="bukawa" target="_blank" rel="noopener" href="https://wa.me/${no}?text=${encodeURIComponent(pesan)}" data-no="${no}" data-pesan="${esc(pesan)}">${ic('wa')}Buka WhatsApp</a>
    <p class="hint" style="text-align:center">Pesan terkirim setelah Ibu tekan kirim di WhatsApp.</p>`);
}

function sheetKamar(id) {
  const r = kamar(id);
  if (!r) return;
  const s = L.statusKamar(state, r), p = L.penghuniDi(state, r.id), k = kos(r.kosId);
  const judul = `Kamar ${r.no}${state.kos.length > 1 ? ' ' + esc(pendek(k)) : ''}`;
  if (s === 'kosong') return sheet(`<div><h2>${judul} kosong</h2><p class="sub">Sewa ${L.rp(L.hargaKamar(state, r))} per ${L.namaSatuan(L.satuanHarga(state, r.kosId))}</p></div>
    <a class="btn big primary" href="#/penghuni?kamar=${r.id}" data-act="tutup">${ic('userplus')}Ada penghuni baru</a>
    <button class="btn big ghost" data-act="perbaikan" data-id="${r.id}" data-v="1">${ic('wrench')}Kamar sedang diperbaiki</button>
    <button class="btn big line" data-act="hargakamar" data-id="${r.id}">Ubah harga kamar ini</button>`);
  if (s === 'perbaikan') return sheet(`<h2>${judul} sedang diperbaiki</h2><p class="hint">Kamar ini tidak dihitung sebagai kamar kosong.</p>
    <button class="btn big primary" data-act="perbaikan" data-id="${r.id}" data-v="0">${ic('check')}Selesai diperbaiki</button>`);
  const t = today();
  const b = L.daftarTagihan({ ...state, penghuni: [p] }, t, L.addDays(t, 400)).find((x) => !x.paid);
  sheet(`<div><h2>${judul}: ${esc(p.nama)}</h2><p class="sub">${L.rp(p.sewa)} tiap ${L.PERIODE[p.periode]}, masuk ${L.fmtTgl(p.masuk)}${p.keluar ? `, keluar ${L.fmtTgl(p.keluar)}` : ""}</p></div>
    ${b ? `<p class="st-${b.status.kode}" style="font-size:15px;margin:0">Bayar berikutnya: ${esc(kecil(b.status.teks))}</p>` : ''}
    ${b && b.status.kode !== 'nanti' ? `<button class="btn big primary" data-act="bayar" data-ref="${p.id}:${b.k}">${ic('check')}Sudah bayar</button>` : ''}
    ${b ? `<button class="btn big wa" data-act="ingatkan" data-ref="${p.id}:${b.k}">${ic('wa')}Ingatkan lewat WhatsApp</button>` : ''}
    <a class="btn big line" href="#/penghuni?id=${p.id}" data-act="tutup">Ubah data penghuni</a>
    <button class="btn big danger" data-act="keluar" data-id="${p.id}">Penghuni keluar</button>`);
}

function sheetUbahBayar(trxId) {
  const x = state.trx.find((t) => t.id === trxId);
  if (!x) return;
  const p = penghuni(x.penghuniId);
  sheet(`<h2>Pembayaran ${esc(p?.nama || '')}</h2>
    <label class="f">Tanggal bayar<input class="input" type="date" id="s-tgl" value="${x.tanggal}" max="${today()}"></label>
    <label class="f">Jumlah dibayar<input class="input" id="s-nominal" inputmode="numeric" value="${L.rp(x.nominal)}"></label>
    <button class="btn big primary" data-act="simpanbayar" data-id="${x.id}">Simpan</button>
    <button class="btn big danger" data-act="batalbayar" data-id="${x.id}">Batalkan pembayaran ini</button>`);
}

// ---------- aksi ----------
const A = {};
A.back = () => kembali();
A.tutup = () => tutupSheet();
A.ya = () => { const f = onYa; onYa = null; tutupSheet(); f?.(); };
A.pilihkos = sheetPilihKos;
A.setkos = (d) => { state.set.kosAktif = d.id; save(); tutupSheet(); render(); };
A.ingatkan = (d) => sheetIngatkan(d.ref);
A.bukawa = (d, el, e) => {
  if (N.isNative) { e.preventDefault(); N.bukaWA(d.no, d.pesan); }
  setTimeout(tutupSheet, 100);
};
A.kamar = (d) => sheetKamar(d.id);
A.lunasSemua = () => { ui.lunasSemua = !ui.lunasSemua; render(); };
A.bayar = (d) => {
  const b = cariTagihan(d.ref);
  if (!b || b.paid) return;
  const x = { id: uid(), jenis: 'masuk', kategori: 'Sewa', nominal: b.nominal, tanggal: today(), kosId: b.p.kosId, penghuniId: b.p.id, k: b.k };
  state.trx.push(x);
  save(); tutupSheet(); render();
  toast(`${b.p.nama} sudah bayar ${L.rp(b.nominal)}. Dicatat sebagai uang masuk.`, { label: 'Ubah', fn: () => sheetUbahBayar(x.id) });
};
A.ubahbayar = (d) => sheetUbahBayar(d.id);
A.simpanbayar = (d) => {
  const x = state.trx.find((t) => t.id === d.id);
  const n = L.angka(document.getElementById('s-nominal').value), tgl = document.getElementById('s-tgl').value;
  if (!x || !n || !tgl) return;
  x.nominal = n; x.tanggal = tgl;
  save(); tutupSheet(); render(); toast('Pembayaran diperbarui.');
};
A.batalbayar = (d) => {
  const x = state.trx.find((t) => t.id === d.id);
  if (!x) return;
  tanya('Batalkan pembayaran?', 'Tagihannya kembali jadi belum dibayar, dan uang masuknya dihapus dari catatan.', 'Ya, batalkan', () => {
    state.trx = state.trx.filter((t) => t.id !== d.id);
    save(); render();
    toast('Pembayaran dibatalkan.', { label: 'Urungkan', fn: () => { state.trx.push(x); save(); render(); } });
  });
};
A.perbaikan = (d) => { const r = kamar(d.id); r.perbaikan = d.v === '1'; save(); tutupSheet(); render(); };
A.hargakamar = (d) => {
  const r = kamar(d.id);
  sheet(`<h2>Harga Kamar ${r.no}</h2><p class="hint">Kosongkan untuk ikut harga kos (${L.rp(kos(r.kosId).harga)}).</p>
    <label class="f">Harga per ${L.namaSatuan(L.satuanHarga(state, r.kosId))}<input class="input" id="s-harga" inputmode="numeric" value="${r.harga ? L.rp(r.harga) : ''}" placeholder="${L.rp(kos(r.kosId).harga)}"></label>
    <button class="btn big primary" data-act="simpanhargakamar" data-id="${r.id}">Simpan</button>`);
};
A.simpanhargakamar = (d) => { kamar(d.id).harga = L.angka(document.getElementById('s-harga').value); save(); tutupSheet(); render(); toast('Harga kamar disimpan.'); };
A.keluar = (d) => {
  const p = penghuni(d.id);
  sheet(`<h2>${esc(p.nama)} keluar</h2><p class="hint">Kamarnya jadi kosong, dan tidak ada tagihan baru setelah tanggal ini.</p>
    <label class="f">Tanggal keluar<input class="input" type="date" id="s-keluar" value="${today()}"></label>
    <button class="btn big dark" data-act="simpankeluar" data-id="${p.id}">Catat keluar</button><button class="btn big line" data-act="tutup">Tidak jadi</button>`);
};
A.simpankeluar = (d) => {
  const p = penghuni(d.id), tgl = document.getElementById('s-keluar').value;
  if (!tgl) return;
  p.keluar = tgl < p.masuk ? p.masuk : tgl;
  save(); tutupSheet(); render(); toast(`${p.nama} dicatat keluar. Kamar sekarang kosong.`);
};
A.pilih = (d, el) => {
  if (el.disabled) return;
  bacaForm();
  form[d.k] = d.k === 'periode' || d.k === 'warna' ? Number(d.v) : d.v;
  // Sewa bawaan ikut jangka bayar (3 bulan = 3x harga kamar), kecuali sudah diketik sendiri.
  if (d.k === 'periode' && !form.sewaDiubah && kamar(form.kamarId)) form.sewa = L.hargaPeriode(state, kamar(form.kamarId), form.periode);
  render(false);
};
A.simpancatat = (d) => {
  bacaForm();
  const err = (m) => { const e = document.getElementById('err'); e.textContent = m; e.hidden = false; };
  if (!form.nominal) return err('Isi dulu jumlah uangnya.');
  if (!form.kategori) return err('Pilih dulu untuk apa.');
  if (!form.kosId) return err('Pilih kosnya.');
  state.trx.push({ id: uid(), jenis: d.jenis, kategori: form.kategori, nominal: form.nominal, tanggal: form.tanggal || today(), kosId: form.kosId, catatan: form.catatan || '' });
  const n = form.nominal;
  save(); kembali();
  toast(`${d.jenis === 'keluar' ? 'Pengeluaran' : 'Uang masuk'} ${L.rp(n)} disimpan.`);
};
A.kontak = async () => {
  bacaForm();
  try {
    const c = await N.pilihKontak();
    if (!c) return;
    Object.assign(form, { nama: c.nama || form.nama, wa: c.wa || form.wa, dariKontak: true });
    render(false);
  } catch (e) {
    toast(e.message === 'izin' ? 'Izin kontak ditolak. Ketik nama dan nomornya saja.' : 'Kontak tidak bisa dibuka.');
  }
};
A.simpanpenghuni = (d) => {
  bacaForm();
  const err = (m) => { const e = document.getElementById('err'); e.textContent = m; e.hidden = false; e.scrollIntoView({ block: 'center' }); };
  if (!form.nama?.trim()) return err('Isi dulu namanya.');
  if (!form.kamarId) return err('Pilih kamarnya.');
  if (!form.sewa) return err('Isi besar sewanya.');
  if (form.wa && !L.nomorWA(form.wa)) return err('Nomor WhatsApp sepertinya kurang lengkap.');
  const r = kamar(form.kamarId);
  if (d.id) {
    const p = penghuni(d.id);
    Object.assign(p, { nama: form.nama.trim(), wa: form.wa || '', kamarId: r.id, kosId: r.kosId, sewa: form.sewa });
    save(); kembali(); toast('Data penghuni disimpan.');
    return;
  }
  if (L.penghuniDi(state, r.id)) return err('Kamar ini sudah ada penghuninya.');
  const p = { id: uid(), nama: form.nama.trim(), wa: form.wa || '', kosId: r.kosId, kamarId: r.id, masuk: form.masuk || today(), periode: Number(form.periode), sewa: form.sewa, keluar: null };
  p.mulaiK = L.periodeAwal(p, today());
  state.penghuni.push(p);
  if (form.sudahBayar) {
    const due = L.jatuhTempo(p, p.mulaiK);
    state.trx.push({ id: uid(), jenis: 'masuk', kategori: 'Sewa', nominal: p.sewa, tanggal: due <= today() ? due : today(), kosId: p.kosId, penghuniId: p.id, k: p.mulaiK });
  }
  save(); kembali(); toast(`${p.nama} masuk ke Kamar ${r.no}.`);
};
A.periodekos = (d) => {
  bacaForm();
  const v = Number(d.v), a = form.periode;
  const baru = a.includes(v) ? a.filter((x) => x !== v) : [...a, v].sort((x, y) => x - y);
  if (!baru.length) return toast('Pilih minimal satu jangka bayar.');
  // Harga yang sudah diisi ikut disesuaikan ke jangka terpendek yang baru (mis. 1.000.000 per bulan jadi 6.000.000 per 6 bulan).
  const lama = Math.min(...a), kini = Math.min(...baru);
  if (form.harga && lama !== kini) form.harga = Math.round((form.harga * kini) / lama);
  form.periode = baru;
  render(false);
};
A.jumlah = (d) => { bacaForm(); form.jumlah = Math.max(0, Math.min(200, form.jumlah + Number(d.d))); render(false); };
A.simpankos = (d) => {
  bacaForm();
  const err = (m) => { const e = document.getElementById('err'); e.textContent = m; e.hidden = false; };
  if (!form.nama.trim()) return err('Isi dulu nama kosnya.');
  if (!form.harga) return err(`Isi harga sewa per ${L.namaSatuan(Math.min(...form.periode))}.`);
  let k = d.id && kos(d.id);
  const pertama = !state.kos.length;
  if (!k) { k = { id: uid() }; state.kos.push(k); }
  // Harga khusus per kamar ikut disesuaikan kalau satuan harga kos berubah.
  const satuanLama = d.id ? L.satuanHarga(state, k.id) : 1, satuanBaru = Math.min(...form.periode);
  if (d.id && satuanLama !== satuanBaru) state.kamar.filter((r) => r.kosId === k.id && r.harga).forEach((r) => { r.harga = Math.round((r.harga * satuanBaru) / satuanLama); });
  Object.assign(k, { nama: form.nama.trim(), alamat: form.alamat.trim(), harga: form.harga, hargaPer: Math.min(...form.periode), periode: [...form.periode], warna: Number(form.warna) || 0 });
  const res = L.aturJumlahKamar(state, k.id, form.jumlah, uid);
  if (!res.ok) { save(); return err(`${res.alasan}, jadi jumlah kamar tidak bisa dikurangi sebanyak itu.`); }
  save();
  if (pertama) { go('#/beranda'); N.izinNotif(); } else kembali();
  toast(`${k.nama} disimpan, ${L.kamarKos(state, k.id).length} kamar.`);
};
A.hapuskos = (d) => {
  const k = kos(d.id);
  if (state.penghuni.some((p) => p.kosId === k.id && L.masihTinggal(p))) return toast('Masih ada penghuni di kos ini. Catat mereka keluar dulu.');
  tanya(`Hapus ${esc(k.nama)}?`, 'Semua kamar dan catatan uang lokasi ini ikut terhapus dan tidak bisa dikembalikan.', 'Ya, hapus', () => {
    state.kos = state.kos.filter((x) => x.id !== k.id);
    state.kamar = state.kamar.filter((x) => x.kosId !== k.id);
    state.trx = state.trx.filter((x) => x.kosId !== k.id);
    state.penghuni = state.penghuni.filter((x) => x.kosId !== k.id);
    if (state.set.kosAktif === k.id) state.set.kosAktif = 'all';
    save(); go('#/lokasi'); toast(`${k.nama} dihapus.`);
  });
};
A.rekapkos = (d) => { ui.rekapKos = d.id; render(false); };
A.rekapbulan = (d) => { ui.rekapBulan = L.addMonthsYM(ui.rekapBulan, Number(d.d)); render(false); };
A.riwayatbulan = (d) => { ui.riwayatBulan = L.addMonthsYM(ui.riwayatBulan, Number(d.d)); render(false); };
A.trx = (d) => {
  const x = state.trx.find((t) => t.id === d.id);
  if (x.penghuniId) return sheetUbahBayar(x.id);
  tanya('Hapus catatan ini?', `${esc(x.kategori)} ${L.rp(x.nominal)}, ${L.fmtTgl(x.tanggal)}.`, 'Ya, hapus', () => {
    state.trx = state.trx.filter((t) => t.id !== x.id);
    save(); render();
    toast('Catatan dihapus.', { label: 'Urungkan', fn: () => { state.trx.push(x); save(); render(); } });
  });
};
A.simpanjam = () => { state.set.jam = document.getElementById('jam').value || '08:00'; save(); kembali(); toast(`Pengingat muncul jam ${state.set.jam.replace(':', '.')}.`); };
A.cobanotif = async () => {
  const r = await N.cobaNotif();
  toast({ web: 'Notifikasi hanya bisa dicoba di aplikasi Android.', ditolak: 'Izin notifikasi belum diberikan.', ok: 'Tunggu sekitar 10 detik.' }[r]);
};
A.izinnotif = async () => { const s = await N.izinNotif(); toast(s === 'granted' ? 'Notifikasi sudah diizinkan.' : 'Izin ditolak. Buka Setelan HP untuk mengizinkan.'); if (s === 'granted') N.jadwalkanNotif(state); };
A.simpanpesan = () => { state.set.pesan = document.getElementById('pesan').value.trim() || L.PESAN_BAWAAN; save(); kembali(); toast('Pesan disimpan.'); };
A.pesanbawaan = () => { document.getElementById('pesan').value = L.PESAN_BAWAAN; perbaruiContoh(); };
A.ekspor = async () => { try { await N.bagikanCadangan(state); } catch { toast('Cadangan batal disimpan.'); } };
A.tanpaakun = () => go('#/kos');
A.kosongkan = () => tanya('Hapus data contoh?', 'Semua kos, penghuni, dan catatan uang contoh dihapus. Setelah itu tambah kos pertamamu sendiri.', 'Ya, hapus', () => {
  state = kosong(); save(); go('#/beranda'); toast('Data contoh dihapus.');
});
const PESAN_MASUK = {
  batal: 'Masuk dibatalkan. Tekan tombol lagi kalau mau masuk.',
  jaringan: 'Tidak ada internet. Nyalakan data atau Wi-Fi lalu coba lagi.',
  konfigurasi: 'Login Google belum diatur dengan benar di aplikasi ini. Kabari Khalid.',
  izin: 'Akun Google berhasil, tapi database menolak akses. Kabari Khalid.',
  lain: 'Gagal masuk Google. Coba lagi sebentar lagi.',
};
let sedangMasuk = false;
A.masuk = async (d, el) => {
  if (sedangMasuk) return;
  sedangMasuk = true;
  const teks = el?.innerHTML;
  if (el) { el.disabled = true; el.textContent = 'Sedang masuk...'; }
  const pulih = () => { sedangMasuk = false; if (el && el.isConnected) { el.disabled = false; el.innerHTML = teks; } };
  let a;
  try {
    a = await S.masukGoogle();
  } catch (e) {
    console.warn(e);
    pulih();
    ui.errMasuk = { jenis: S.jenisError(e), detail: String(e?.message || e).slice(0, 200) };
    toast(PESAN_MASUK[ui.errMasuk.jenis]);
    if (rute().path === 'akun') renderAman();
    return;
  }
  pulih();
  if (!a) return;
  akun = a;
  ui.errMasuk = null;
  S.setStatus('gagal');
  const ok = await mulaiSinkron(true);
  toast(ok ? 'Masuk sebagai ' + (a.email || a.nama) + '. Data tersinkron.' : 'Sudah masuk, tapi data belum tersambung. Coba lagi di Menu, Akun Google.');
  render(false);
};
A.sambungulang = async (d, el) => {
  if (el) { el.disabled = true; el.textContent = 'Menyambungkan...'; }
  const ok = await mulaiSinkron(true);
  toast(ok ? 'Data tersinkron.' : 'Belum bisa tersambung. Cek internet lalu coba lagi.');
  render(false);
};
A.keluarakun = () => tanya('Keluar dari akun?', 'Data tetap ada di HP ini, tapi tidak tersinkron lagi sampai Ibu masuk lagi.', 'Ya, keluar', async () => {
  try { await S.keluarAkun(); } catch (e) { console.warn(e); }
  akun = null; S.setStatus('mati'); ui.errMasuk = null; render(); toast('Sudah keluar dari akun.');
});

function perbaruiContoh() {
  const el = document.getElementById('contoh');
  if (el) el.textContent = L.isiPesan(document.getElementById('pesan').value, { nama: 'Sekar', kamar: 'Kamar 2', kos: 'Kos Melati', nominal: 'Rp1.200.000', tanggal: 'hari ini (Senin, 16/11)' });
}

// Keterangan harga normal dan diskon di form penghuni (sewa 6 bulan / 1 tahun sering dapat potongan).
function infoDiskon(sewa, normal, periode) {
  const dasar = `Harga normal ${L.rp(normal)}${periode > 1 ? ` (${periode} x ${L.rp(normal / periode)})` : ''}.`;
  if (!sewa || sewa === normal) return `${dasar} Kalau ada diskon, ketik harga setelah diskon.`;
  if (sewa < normal) return `${dasar} <b class="pos">Diskon ${L.rp(normal - sewa)}</b>, jadi ${L.rp(Math.round(sewa / periode))} per bulan.`;
  return `${dasar} Harga ini ${L.rp(sewa - normal)} lebih mahal.`;
}

// Ambil nilai input ke `form` sebelum layar digambar ulang.
function bacaForm() {
  const v = (id) => document.getElementById(id);
  for (const id of ['nama', 'wa', 'alamat', 'catatan', 'tanggal', 'masuk', 'kamarId']) if (v(id) && !v(id).disabled) form[id] = v(id).value;
  for (const id of ['nominal', 'sewa', 'harga']) if (v(id)) form[id] = L.angka(v(id).value);
  if (v('sudahBayar')) form.sudahBayar = v('sudahBayar').checked;
}

// ---------- gambar ----------
const app = document.getElementById('app');
let ruteLalu = '';
function render(scrollTop = true) {
  const { path, q } = rute();
  const kunci = hashSekarang();
  if (kunci !== ruteLalu) { form = {}; ruteLalu = kunci; } else scrollTop = false;
  const view = V[path] || V.beranda;
  const y = window.scrollY;
  const html = view(q) + (TOP.includes(path) && state.kos.length ? dock(path) : '');
  // Halaman yang sama dan isinya tidak berubah: jangan gambar ulang. Menggambar ulang
  // saat jari sedang menggulir memutus gulir dan menghapus teks yang sedang diketik.
  if (!scrollTop && html === htmlLalu && app.firstElementChild) return;
  htmlLalu = html;
  app.innerHTML = html;
  window.scrollTo(0, scrollTop ? 0 : y);
}
// Gambar ulang dari proses latar (sinkron, aplikasi dibuka lagi): tunggu sampai jari berhenti menggulir.
let htmlLalu = '', gulirAkhir = 0, tundaT = 0;
for (const ev of ['touchstart', 'touchmove', 'scroll']) window.addEventListener(ev, () => { gulirAkhir = Date.now(); }, { passive: true, capture: true });
function renderAman() {
  clearTimeout(tundaT);
  if (Date.now() - gulirAkhir < 700) { tundaT = setTimeout(renderAman, 500); return; }
  render(false);
}

app.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'sewa') {
    form.sewaDiubah = true;
    const d = document.getElementById('diskon'), r = kamar(form.kamarId);
    if (d && r) d.innerHTML = infoDiskon(L.angka(el.value), L.hargaPeriode(state, r, form.periode), Number(form.periode));
  }
  if (el.id === 'kamarId') {
    bacaForm();
    form.kamarId = el.value;
    const r = kamar(el.value);
    if (r) {
      const izin = L.periodeKos(state, r.kosId);
      if (!izin.includes(Number(form.periode))) form.periode = izin[0];
      if (!form.sewaDiubah) form.sewa = L.hargaPeriode(state, r, form.periode);
    }
    render(false); // pilihan jangka bayar bisa berbeda tiap kos
  }
  if (['nominal', 'sewa', 'harga'].includes(el.id)) {
    const n = L.angka(el.value);
    el.value = n ? L.rp(n) : '';
  }
  if (el.id === 'pesan') perbaruiContoh();
});
app.addEventListener('change', async (e) => {
  if (e.target.id === 'masuk') { bacaForm(); render(false); }
  if (e.target.id === 'impor' && e.target.files[0]) {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(data.kos) || !Array.isArray(data.trx)) throw new Error();
      tanya('Pulihkan data?', `File berisi ${data.kos.length} kos, ${data.penghuni?.length || 0} penghuni, dan ${data.trx.length} catatan uang. Data sekarang diganti.`, 'Ya, pulihkan', () => {
        state = { ...kosong(), ...data, set: { ...SET_BAWAAN, ...data.set } };
        save(); go('#/beranda'); toast('Data berhasil dipulihkan.');
      }, false);
    } catch { toast('File ini bukan cadangan Pantau Kos.'); }
    e.target.value = '';
  }
});
// ---------- keyboard: kolom selalu terlihat, ada bilah "Selesai" untuk menutup keyboard ----------
const KB_TEKS = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=date]):not([type=time]):not([type=hidden]), textarea';
const kbBar = document.createElement('div');
kbBar.className = 'kbbar hidden';
kbBar.innerHTML = '<div class="kbtxt"><span class="kbl"></span><b class="kbv"></b></div><button type="button" class="btn primary" data-act="tutupkb">Selesai</button>';
document.body.appendChild(kbBar);
// Menyentuh bilah tidak boleh memindahkan fokus, kalau tidak keyboard menutup sebelum tombolnya terpencet.
kbBar.addEventListener('pointerdown', (e) => e.preventDefault());
const kbAktif = () => (document.activeElement?.matches?.(KB_TEKS) ? document.activeElement : null);
function kbIsi() {
  const el = kbAktif();
  if (!el) return;
  kbBar.querySelector('.kbl').textContent = (el.closest('label.f')?.firstChild?.textContent || el.getAttribute('placeholder') || '').trim();
  kbBar.querySelector('.kbv').textContent = el.value || '…';
}
function kbTampak() {
  const el = kbAktif();
  if (!el) return;
  try { el.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch { /* abaikan */ }
}
document.addEventListener('focusin', (e) => {
  if (!e.target.matches?.(KB_TEKS)) return;
  if (e.target.tagName === 'INPUT' && !e.target.hasAttribute('enterkeyhint')) e.target.setAttribute('enterkeyhint', 'done');
  document.documentElement.classList.add('kb-open');
  kbBar.classList.remove('hidden');
  kbIsi();
  // Keyboard butuh sekitar 0,3 detik untuk naik dan mengecilkan layar; gulir ke kolomnya sesudah itu.
  setTimeout(kbTampak, 120); setTimeout(kbTampak, 450);
});
document.addEventListener('focusout', () => setTimeout(() => {
  if (kbAktif()) return;
  document.documentElement.classList.remove('kb-open');
  kbBar.classList.add('hidden');
}, 80));
document.addEventListener('input', kbIsi);
window.addEventListener('resize', () => { if (kbAktif()) setTimeout(kbTampak, 60); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches?.(KB_TEKS) && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); e.target.blur(); }
});
// Mengetuk bagian layar yang bukan kolom ketik juga menutup keyboard.
document.addEventListener('click', (e) => {
  const el = kbAktif();
  if (el && !e.target.closest('input, textarea, select, label, .kbbar')) el.blur();
});
A.tutupkb = () => document.activeElement?.blur();

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="#/"]');
  if (link && MEMORI) { e.preventDefault(); tutupSheet(); go(link.getAttribute('href')); return; }
  const el = e.target.closest('[data-act]');
  if (!el || !A[el.dataset.act]) return;
  if (el.tagName !== 'A') e.preventDefault();
  if (el.tagName === 'A' && el.dataset.act === 'tutup') { tutupSheet(); return; }
  A[el.dataset.act](el.dataset, el, e);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetEl) tutupSheet(); });
if (!MEMORI) window.addEventListener('hashchange', () => { tutupSheet(); render(); });

N.saatTombolKembali(() => {
  if (sheetEl) return tutupSheet();
  const { path } = rute();
  if (path === 'beranda' || !state.kos.length) return N.keluarAplikasi();
  if (TOP.includes(path)) return go('#/beranda');
  kembali();
});
// Notifikasi diketuk saat aplikasi baru dibuka: tunggu data selesai dimuat dulu, baru tampilkan pengingatnya.
let dataSiap = false, notifTertunda = null;
N.saatNotifDiketuk((ref) => {
  go('#/tagihan');
  if (!ref || !ref.includes(':')) return;
  if (dataSiap) setTimeout(() => sheetIngatkan(ref), 300); else notifTertunda = ref;
});

// Mengembalikan true kalau sinkron berjalan. Tidak melempar error: gagal sinkron tidak boleh merusak aplikasi.
async function mulaiSinkron(tampilkanError = false) {
  if (!akun) return false;
  try {
    state = await S.mulai(akun, state, SET_BAWAAN, (baru) => {
      state = baru;
      N.simpan(state);
      S.setStatus('jalan');
      if (!sheetEl && !document.querySelector('.page.form')) renderAman();
    });
    S.setStatus('jalan');
    await N.simpan(state);
    N.jadwalkanNotif(state);
    return true;
  } catch (e) {
    console.warn('Sinkron gagal', e);
    S.setStatus('gagal');
    if (tampilkanError) ui.errSinkron = S.jenisError(e);
    return false;
  }
}

(async function awal() {
  let tersimpan = null;
  try { tersimpan = await N.muat(); } catch (e) { console.warn('Penyimpanan tidak bisa dibaca', e); }
  if (!tersimpan && MEMORI) { state = dataContoh(today(), SET_BAWAAN); save(); }
  if (tersimpan) state = { ...kosong(), ...tersimpan, set: { ...SET_BAWAAN, ...tersimpan.set } };
  render();
  dataSiap = true;
  if (notifTertunda) { const r = notifTertunda; notifTertunda = null; setTimeout(() => sheetIngatkan(r), 300); }
  if (S.bisaSinkron) {
    try { akun = await S.akunSekarang(); if (akun) { await mulaiSinkron(); renderAman(); } } catch (e) { console.warn(e); }
    // Coba sambung lagi kalau aplikasi dibuka kembali atau internet kembali.
    const cobaLagi = async () => {
      if (!akun) { try { akun = await S.akunSekarang(); } catch { /* abaikan */ } }
      if (akun && S.statusSinkron() !== 'jalan' && (await mulaiSinkron())) renderAman();
    };
    N.saatAplikasiAktif(cobaLagi);
    window.addEventListener('online', cobaLagi);
  }
  N.jadwalkanNotif(state);
})();
