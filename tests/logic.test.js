import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';

const base = () => ({
  kos: [{ id: 'k1', nama: 'Kos Melati', harga: 1150000 }, { id: 'k2', nama: 'Kos Kenanga', harga: 900000 }],
  kamar: [
    { id: 'r1', kosId: 'k1', no: 1 }, { id: 'r2', kosId: 'k1', no: 2 }, { id: 'r3', kosId: 'k1', no: 3 },
    { id: 'r4', kosId: 'k2', no: 1 },
  ],
  penghuni: [],
  trx: [],
});

test('masuk tanggal 31 jatuh tempo di akhir bulan pendek', () => {
  const p = { masuk: '2026-01-31', periode: 1 };
  assert.equal(L.jatuhTempo(p, 1), '2026-02-28');
  assert.equal(L.jatuhTempo(p, 2), '2026-03-31');
  assert.equal(L.jatuhTempo(p, 3), '2026-04-30');
  assert.equal(L.jatuhTempo({ masuk: '2027-12-31', periode: 2 }, 1), '2028-02-29');
});

test('periode 3 bulanan dan tahunan', () => {
  assert.equal(L.jatuhTempo({ masuk: '2026-11-21', periode: 3 }, 1), '2027-02-21');
  assert.equal(L.jatuhTempo({ masuk: '2026-11-21', periode: 12 }, 1), '2027-11-21');
});

test('penghuni lama mulai ditagih dari periode berjalan, bukan dari awal', () => {
  const p = { masuk: '2025-03-12', periode: 1 };
  const k = L.periodeAwal(p, '2026-11-16');
  assert.equal(L.jatuhTempo(p, k), '2026-11-12');
});

test('status: telat, hari ini, nanti, lunas', () => {
  const s = base();
  s.penghuni.push({ id: 'a', kosId: 'k1', kamarId: 'r1', nama: 'Rina', masuk: '2026-10-12', periode: 1, sewa: 1200000, mulaiK: 1 });
  s.penghuni.push({ id: 'b', kosId: 'k1', kamarId: 'r2', nama: 'Sekar', masuk: '2026-10-16', periode: 1, sewa: 1200000, mulaiK: 1 });
  s.penghuni.push({ id: 'c', kosId: 'k2', kamarId: 'r4', nama: 'Bagas', masuk: '2026-10-18', periode: 1, sewa: 900000, mulaiK: 1 });
  const list = L.tagihanTerbuka(s, '2026-11-16');
  assert.deepEqual(list.map((b) => [b.p.nama, b.status.kode]), [['Rina', 'telat'], ['Sekar', 'hariini'], ['Bagas', 'nanti']]);
  assert.equal(list[0].status.teks, 'Telat 4 hari');
  assert.equal(L.tagihanTerbuka(s, '2026-11-16', 7, 'k2').length, 1);
  s.trx.push({ id: 't', jenis: 'masuk', kategori: 'Sewa', nominal: 1200000, tanggal: '2026-11-16', kosId: 'k1', penghuniId: 'a', k: 1 });
  assert.equal(L.tagihanTerbuka(s, '2026-11-16').length, 2);
});

test('tidak ada tagihan setelah tanggal keluar', () => {
  const s = base();
  s.penghuni.push({ id: 'a', kosId: 'k1', kamarId: 'r1', nama: 'Rina', masuk: '2026-09-10', periode: 1, sewa: 1000, mulaiK: 0, keluar: '2026-11-01' });
  const dues = L.daftarTagihan(s, '2026-12-31', '2026-12-31').map((b) => b.due);
  assert.deepEqual(dues, ['2026-09-10', '2026-10-10']);
});

test('rekap: angka sama persis dengan jumlah transaksi bulan itu', () => {
  const s = base();
  s.trx.push(
    { jenis: 'masuk', kategori: 'Sewa', nominal: 1200000, tanggal: '2026-11-02', kosId: 'k1' },
    { jenis: 'masuk', kategori: 'Parkir', nominal: 50000, tanggal: '2026-11-03', kosId: 'k2' },
    { jenis: 'keluar', kategori: 'Listrik', nominal: 400000, tanggal: '2026-11-05', kosId: 'k1' },
    { jenis: 'keluar', kategori: 'Air', nominal: 100000, tanggal: '2026-11-06', kosId: 'k2' },
    { jenis: 'keluar', kategori: 'Listrik', nominal: 999, tanggal: '2026-10-30', kosId: 'k1' },
  );
  const r = L.rekap(s, '2026-11');
  assert.equal(r.masuk, 1250000);
  assert.equal(r.keluar, 500000);
  assert.equal(r.untung, 750000);
  assert.deepEqual(r.kategori, [['Listrik', 400000], ['Air', 100000]]);
  assert.equal(r.perKos.reduce((a, k) => a + k.untung, 0), r.untung);
  assert.equal(L.rekap(s, '2026-11', 'k2').untung, -50000);
});

test('ubah jumlah kamar: tambah di belakang, tolak hapus kamar berpenghuni', () => {
  const s = base();
  let n = 0;
  const id = () => 'new' + n++;
  assert.ok(L.aturJumlahKamar(s, 'k1', 5, id).ok);
  assert.deepEqual(L.kamarKos(s, 'k1').map((k) => k.no), [1, 2, 3, 4, 5]);
  s.penghuni.push({ id: 'a', kosId: 'k1', kamarId: L.kamarKos(s, 'k1')[3].id, masuk: '2026-01-01', periode: 1, sewa: 1 });
  const r = L.aturJumlahKamar(s, 'k1', 2, id);
  assert.equal(r.ok, false);
  assert.match(r.alasan, /Kamar 4/);
  assert.equal(L.kamarKos(s, 'k1').length, 5);
  assert.ok(L.aturJumlahKamar(s, 'k1', 4, id).ok);
  assert.equal(L.kamarKos(s, 'k1').length, 4);
});

test('format rupiah dan nomor WA', () => {
  assert.equal(L.rp(1150000), 'Rp1.150.000');
  assert.equal(L.rp(0), 'Rp0');
  assert.equal(L.nomorWA('0812-3456-7890'), '6281234567890');
  assert.equal(L.nomorWA('+62 812 3456 7890'), '6281234567890');
  assert.equal(L.nomorWA('812345678901'), '62812345678901');
  assert.equal(L.nomorWA('123'), '');
});

test('jadwal notifikasi: H-3, hari H, dan ringkasan telat', () => {
  const s = base();
  s.penghuni.push({ id: 'a', kosId: 'k1', kamarId: 'r1', nama: 'Rina', masuk: '2026-10-12', periode: 1, sewa: 1200000, mulaiK: 1 });
  s.penghuni.push({ id: 'b', kosId: 'k1', kamarId: 'r2', nama: 'Bagas', masuk: '2026-10-25', periode: 1, sewa: 1100000, mulaiK: 1 });
  const j = L.jadwalNotif(s, '2026-11-16', '08:00', 20);
  assert.ok(j.some((x) => x.tanggal === '2026-11-22' && x.judul.includes('3 hari')));
  assert.ok(j.some((x) => x.tanggal === '2026-11-25' && x.judul.includes('hari ini')));
  assert.equal(j.filter((x) => x.ref === 'tagihan').length, 14);
});

test('kamar baru kosong mulai tanggal keluar, bukan saat dicatat', () => {
  const s = base();
  s.penghuni.push({ id: 'a', kosId: 'k1', kamarId: 'r1', nama: 'Sekar', masuk: '2026-11-01', periode: 1, sewa: 1, keluar: '2026-11-20' });
  assert.ok(L.penghuniDi(s, 'r1', '2026-11-16'));
  assert.equal(L.penghuniDi(s, 'r1', '2026-11-20'), undefined);
});

test('kos tanpa opsi bulanan: jangka bayar dan harga mengikuti pengaturan kos', () => {
  const s = base();
  // kos lama tanpa pengaturan: semua jangka, harga per bulan
  assert.deepEqual(L.periodeKos(s, 'k1'), [1, 3, 6, 12]);
  const r = s.kamar.find((x) => x.kosId === 'k1');
  assert.equal(L.hargaPeriode(s, r, 3), L.hargaKamar(s, r) * 3);
  // kos yang hanya punya 6 bulan dan 1 tahun, harga ditulis per 6 bulan
  const k = s.kos.find((x) => x.id === 'k1');
  Object.assign(k, { periode: [12, 6], hargaPer: 6, harga: 6000000 });
  r.harga = 0;
  assert.deepEqual(L.periodeKos(s, 'k1'), [6, 12]);
  assert.equal(L.hargaPeriode(s, r, 6), 6000000);
  assert.equal(L.hargaPeriode(s, r, 12), 12000000);
});

test('fmtTglBulan: nama bulan singkat, tahun hanya kalau bukan tahun ini', () => {
  assert.equal(L.fmtTglBulan('2026-12-24', '2026-12-04'), '24 Des');
  assert.equal(L.fmtTglBulan('2027-08-04', '2026-12-04'), '4 Agu 2027');
  assert.equal(L.fmtTglBulan('2026-05-01'), '1 Mei');
});
