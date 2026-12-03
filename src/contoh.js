// Data contoh untuk versi Artifact, supaya aplikasi bisa langsung dicoba.
// Semua tanggal dihitung dari hari ini, jadi selalu ada yang telat, jatuh tempo hari ini, dan akan datang.
import * as L from './logic.js';

export function dataContoh(today, setBawaan) {
  let n = 0;
  const id = () => 'contoh' + n++;
  const s = { v: 1, kos: [], kamar: [], penghuni: [], trx: [], set: { ...setBawaan, contoh: true } };
  const kos = (nama, harga, jumlah) => {
    const k = { id: id(), nama, alamat: '', harga };
    s.kos.push(k);
    for (let i = 1; i <= jumlah; i++) s.kamar.push({ id: id(), kosId: k.id, no: i, harga: 0, perbaikan: false });
    return k;
  };
  const melati = kos('Kos Melati', 1150000, 12);
  const kenanga = kos('Kos Kenanga', 900000, 8);
  const kamar = (k, no) => s.kamar.find((r) => r.kosId === k.id && r.no === no);

  // Penghuni dengan jatuh tempo bulan ini di hari `selisih` dari hari ini; masuk beberapa bulan lalu.
  const penghuni = (k, no, nama, wa, selisih, periode = 1, sewa = k.harga * periode, bayar = false) => {
    const due = L.addDays(today, selisih);
    const p = { id: id(), nama, wa, kosId: k.id, kamarId: kamar(k, no).id, masuk: L.addMonthsClamp(due, -periode * 2), periode, sewa, keluar: null };
    p.mulaiK = 2; // masuk dua periode lalu, jadi tagihan ke-2 jatuh di `due`
    if (bayar) s.trx.push({ id: id(), jenis: 'masuk', kategori: 'Sewa', nominal: sewa, tanggal: due <= today ? due : today, kosId: k.id, penghuniId: p.id, k: p.mulaiK });
    s.penghuni.push(p);
    return p;
  };
  penghuni(melati, 6, 'Rina (contoh)', '081200000001', -4);
  penghuni(melati, 3, 'Dimas (contoh)', '', -1);
  penghuni(melati, 2, 'Sekar (contoh)', '081200000003', 0);
  penghuni(kenanga, 1, 'Bagas (contoh)', '081200000004', 2);
  penghuni(kenanga, 2, 'Wulan (contoh)', '081200000005', 5, 3, 2500000);
  penghuni(melati, 1, 'Andi (contoh)', '081200000006', -10, 1, 1150000, true);
  penghuni(melati, 5, 'Fajar (contoh)', '081200000007', -6, 1, 1150000, true);
  penghuni(kenanga, 3, 'Nadia (contoh)', '081200000008', -8, 1, 900000, true);
  kamar(melati, 9).perbaikan = true;

  const awalBulan = L.ym(today) + '-01';
  const keluar = (k, kategori, nominal, catatan = '') => s.trx.push({ id: id(), jenis: 'keluar', kategori, nominal, tanggal: awalBulan, kosId: k.id, catatan });
  keluar(melati, 'Listrik', 850000);
  keluar(melati, 'Gaji penjaga', 1000000);
  keluar(kenanga, 'Air', 250000);
  keluar(kenanga, 'Internet', 350000);
  s.trx.push({ id: id(), jenis: 'masuk', kategori: 'Parkir', nominal: 150000, tanggal: awalBulan, kosId: melati.id, catatan: '' });
  return s;
}
