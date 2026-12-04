// Inti hitungan: tanggal, tagihan, rekap. Tanpa DOM supaya bisa dites di Node.

export const PERIODE = { 1: '1 bulan', 3: '3 bulan', 6: '6 bulan', 12: '1 tahun' };

export const KATEGORI_KELUAR = [
  ['zap', 'Listrik'], ['droplet', 'Air'], ['wifi', 'Internet'], ['wrench', 'Perbaikan'],
  ['spray', 'Kebersihan'], ['user', 'Gaji penjaga'], ['landmark', 'Pajak'], ['dots', 'Lainnya'],
];
export const KATEGORI_MASUK = [['car', 'Parkir'], ['shirt', 'Laundry'], ['alert', 'Denda'], ['dots', 'Lainnya']];

export const PESAN_BAWAAN =
  'Halo {nama}, sewa {kamar} {kos} sebesar {nominal} jatuh tempo {tanggal}. Kalau sudah transfer, tolong kabari ya. Terima kasih.';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

// ---------- tanggal (string YYYY-MM-DD, waktu lokal) ----------
const pad = (n) => String(n).padStart(2, '0');
export const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const parts = (s) => s.split('-').map(Number);
export const daysIn = (y, m) => new Date(y, m, 0).getDate();
export function todayISO(now = new Date()) {
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
export function addDays(s, n) {
  const [y, m, d] = parts(s);
  const t = new Date(y, m - 1, d + n);
  return iso(t.getFullYear(), t.getMonth() + 1, t.getDate());
}
export function diffDays(a, b) {
  const [y1, m1, d1] = parts(a), [y2, m2, d2] = parts(b);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}
// Tambah n bulan, tanggal dijepit ke akhir bulan (masuk tgl 31 -> 28/29/30 di bulan pendek).
export function addMonthsClamp(s, n, anchorDay) {
  const [y, m, d] = parts(s);
  const total = m - 1 + n;
  const ny = y + Math.floor(total / 12), nm = (((total % 12) + 12) % 12) + 1;
  return iso(ny, nm, Math.min(anchorDay ?? d, daysIn(ny, nm)));
}
export const ym = (s) => s.slice(0, 7);
export function fmtTgl(s) { const [y, m, d] = parts(s); return `${pad(d)}/${pad(m)}/${y}`; }
export function fmtTglPendek(s) { const [, m, d] = parts(s); return `${pad(d)}/${pad(m)}`; }
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
// 24 Des (tahun ikut ditulis kalau bukan tahun ini: 4 Agu 2027)
export function fmtTglBulan(s, today) {
  const [y, m, d] = parts(s);
  return `${d} ${BULAN_PENDEK[m - 1]}${today && Number(today.slice(0, 4)) !== y ? ' ' + y : ''}`;
}
export function namaHari(s) { const [y, m, d] = parts(s); return HARI[new Date(y, m - 1, d).getDay()]; }
export function namaBulan(ymStr) { const [y, m] = ymStr.split('-').map(Number); return `${BULAN[m - 1]} ${y}`; }
export function addMonthsYM(ymStr, n) { return ym(addMonthsClamp(ymStr + '-01', n, 1)); }

// ---------- uang ----------
export function rp(n) {
  const v = Math.round(Number(n) || 0);
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (v < 0 ? '-Rp' : 'Rp') + s;
}
export const angka = (str) => Number(String(str).replace(/\D/g, '')) || 0;

// ---------- WhatsApp ----------
export function nomorWA(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d.length >= 10 ? d : '';
}
export function isiPesan(tpl, v) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? `{${k}}`));
}

// ---------- tagihan ----------
export const jatuhTempo = (p, k) => addMonthsClamp(p.masuk, k * p.periode, parts(p.masuk)[2]);

// Periode pertama yang ditagih: kalau masuk di masa lalu, mulai dari periode yang sedang berjalan.
export function periodeAwal(p, today) {
  if (p.masuk >= today) return 0;
  let k = 0;
  while (jatuhTempo(p, k + 1) <= today) k++;
  return k;
}

export function cariBayar(state, pid, k) {
  return state.trx.find((x) => x.penghuniId === pid && x.k === k);
}

export function statusTagihan(due, paid, today) {
  if (paid) return { kode: 'lunas', teks: 'Sudah bayar' };
  const d = diffDays(today, due);
  if (d < 0) return { kode: 'telat', teks: `Telat ${-d} hari`, hari: -d };
  if (d === 0) return { kode: 'hariini', teks: 'Hari ini', hari: 0 };
  if (d === 1) return { kode: 'nanti', teks: 'Besok', hari: 1 };
  return { kode: 'nanti', teks: `${namaHari(due)} ${fmtTglPendek(due)}`, hari: d };
}

// Semua tagihan sampai `sampai` (inklusif). Tagihan setelah tanggal keluar tidak dibuat.
export function daftarTagihan(state, today, sampai) {
  const out = [];
  for (const p of state.penghuni) {
    const k0 = p.mulaiK ?? 0;
    for (let k = k0; k < k0 + 600; k++) {
      const due = jatuhTempo(p, k);
      if (due > sampai) break;
      if (p.keluar && due >= p.keluar) break;
      const paid = cariBayar(state, p.id, k);
      out.push({ p, k, due, paid, nominal: p.sewa, status: statusTagihan(due, paid, today) });
    }
  }
  return out;
}

export function tagihanTerbuka(state, today, hari = 7, kosId = 'all') {
  return daftarTagihan(state, today, addDays(today, hari))
    .filter((b) => !b.paid && (kosId === 'all' || b.p.kosId === kosId))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

// ---------- kamar ----------
// Penghuni dianggap masih tinggal sampai sehari sebelum tanggal keluarnya.
export const masihTinggal = (p, today = todayISO()) => !p.keluar || p.keluar > today;
export function penghuniDi(state, kamarId, today = todayISO()) {
  return state.penghuni.find((p) => p.kamarId === kamarId && masihTinggal(p, today));
}
export function statusKamar(state, kamar) {
  if (kamar.perbaikan) return 'perbaikan';
  return penghuniDi(state, kamar.id) ? 'terisi' : 'kosong';
}
export function hargaKamar(state, kamar) {
  if (kamar.harga) return kamar.harga;
  return state.kos.find((k) => k.id === kamar.kosId)?.harga || 0;
}
// Jangka bayar yang tersedia di satu kos (misalnya kos yang tidak punya opsi bulanan: hanya 6 bulan dan 1 tahun).
// Kos lama tanpa pengaturan ini tetap menawarkan semua jangka.
export const SEMUA_PERIODE = [1, 3, 6, 12];
export function periodeKos(state, kosId) {
  const k = state.kos.find((x) => x.id === kosId);
  const a = [...new Set((k?.periode || []).map(Number).filter((v) => PERIODE[v]))].sort((x, y) => x - y);
  return a.length ? a : SEMUA_PERIODE;
}
// Harga kos/kamar dihitung untuk berapa bulan (bawaan 1 bulan). Kos tanpa opsi bulanan memakai jangka terpendeknya.
export const satuanHarga = (state, kosId) => Number(state.kos.find((x) => x.id === kosId)?.hargaPer) || 1;
export const namaSatuan = (n) => (Number(n) === 1 ? 'bulan' : PERIODE[n]);
export function hargaPeriode(state, kamar, periode) {
  return Math.round((hargaKamar(state, kamar) * Number(periode)) / satuanHarga(state, kamar.kosId));
}
export function kamarKos(state, kosId) {
  return state.kamar.filter((k) => kosId === 'all' || k.kosId === kosId).sort((a, b) => a.no - b.no);
}

// Ubah jumlah kamar: tambah nomor di belakang, atau hapus nomor terbesar yang kosong.
export function aturJumlahKamar(state, kosId, target, newId) {
  const list = kamarKos(state, kosId);
  if (target > list.length) {
    let max = list.reduce((a, k) => Math.max(a, k.no), 0);
    for (let i = list.length; i < target; i++) state.kamar.push({ id: newId(), kosId, no: ++max, harga: 0, perbaikan: false });
    return { ok: true };
  }
  const buang = [];
  for (const k of [...list].reverse()) {
    if (list.length - buang.length <= target) break;
    if (penghuniDi(state, k.id)) return { ok: false, alasan: `Kamar ${k.no} masih ada penghuninya` };
    buang.push(k.id);
  }
  state.kamar = state.kamar.filter((k) => !buang.includes(k.id));
  return { ok: true };
}

// ---------- rekap (basis kas: dihitung pada tanggal uang diterima) ----------
export function rekap(state, bulan, kosId = 'all') {
  const trx = state.trx.filter((t) => ym(t.tanggal) === bulan && (kosId === 'all' || t.kosId === kosId));
  const masuk = trx.filter((t) => t.jenis === 'masuk');
  const keluar = trx.filter((t) => t.jenis === 'keluar');
  const sum = (a) => a.reduce((s, t) => s + t.nominal, 0);
  const perKat = {};
  for (const t of keluar) perKat[t.kategori] = (perKat[t.kategori] || 0) + t.nominal;
  const masukKat = {};
  for (const t of masuk) masukKat[t.kategori] = (masukKat[t.kategori] || 0) + t.nominal;
  const perKos = state.kos.map((k) => {
    const a = trx.filter((t) => t.kosId === k.id);
    const i = sum(a.filter((t) => t.jenis === 'masuk')), o = sum(a.filter((t) => t.jenis === 'keluar'));
    return { kos: k, masuk: i, keluar: o, untung: i - o };
  });
  const totalMasuk = sum(masuk), totalKeluar = sum(keluar);
  return {
    masuk: totalMasuk, keluar: totalKeluar, untung: totalMasuk - totalKeluar,
    kategori: Object.entries(perKat).sort((a, b) => b[1] - a[1]),
    masukKategori: Object.entries(masukKat).sort((a, b) => b[1] - a[1]),
    jumlahSewa: masuk.filter((t) => t.kategori === 'Sewa').length,
    perKos,
  };
}

// Sewa yang jatuh tempo di bulan ini tapi belum dibayar.
export function belumMasuk(state, today, kosId = 'all') {
  const bulan = ym(today);
  const [y, m] = bulan.split('-').map(Number);
  const akhir = iso(y, m, daysIn(y, m));
  const list = daftarTagihan(state, today, akhir).filter(
    (b) => !b.paid && ym(b.due) <= bulan && (kosId === 'all' || b.p.kosId === kosId),
  );
  return { jumlah: list.length, total: list.reduce((s, b) => s + b.nominal, 0) };
}

// ---------- jadwal notifikasi ----------
// H-3 dan hari H untuk tiap tagihan, plus ringkasan harian selama masih ada yang telat.
export function jadwalNotif(state, today, jam = '08:00', hari = 45) {
  const out = [];
  const list = daftarTagihan(state, today, addDays(today, hari)).filter((b) => !b.paid);
  const kamarNo = (p) => state.kamar.find((k) => k.id === p.kamarId)?.no ?? '?';
  const kosNama = (p) => state.kos.find((k) => k.id === p.kosId)?.nama ?? '';
  for (const b of list) {
    const ket = `${b.p.nama}, Kamar ${kamarNo(b.p)} ${kosNama(b.p)}, ${rp(b.nominal)}`;
    const h3 = addDays(b.due, -3);
    if (h3 > today) out.push({ tanggal: h3, jam, judul: 'Sewa jatuh tempo 3 hari lagi', isi: ket, ref: `${b.p.id}:${b.k}` });
    if (b.due > today) out.push({ tanggal: b.due, jam, judul: 'Sewa jatuh tempo hari ini', isi: `${ket}. Ketuk untuk kirim pengingat.`, ref: `${b.p.id}:${b.k}` });
  }
  const telat = list.filter((b) => b.due <= today);
  if (telat.length) {
    for (let i = 1; i <= 14; i++) {
      out.push({ tanggal: addDays(today, i), jam, judul: `${telat.length} sewa belum dibayar`, isi: 'Buka aplikasi untuk lihat siapa saja.', ref: 'tagihan' });
    }
  }
  return out.sort((a, b) => (a.tanggal < b.tanggal ? -1 : 1)).slice(0, 60);
}
