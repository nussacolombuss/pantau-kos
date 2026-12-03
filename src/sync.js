// Sinkron lewat akun Google: tiap data (kos, kamar, penghuni, transaksi) jadi satu dokumen
// di users/{uid}/items/{id}. Firestore native menyimpan salinan offline dan mengirim saat online.
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { isNative } from './native.js';

const KOLEKSI = ['kos', 'kamar', 'penghuni', 'trx'];
let uid = null;
let listenerId = null;
let terakhir = new Map(); // id -> json yang terakhir diketahui sama dengan server

export const bisaSinkron = isNative;

// state -> peta item
export function keItems(state) {
  const m = new Map();
  for (const t of KOLEKSI) for (const x of state[t]) m.set(x.id, { t, j: JSON.stringify(x) });
  m.set('set', { t: 'set', j: JSON.stringify(state.set) });
  return m;
}
// dokumen server -> state
export function dariItems(docs, setBawaan) {
  const s = { v: 1, kos: [], kamar: [], penghuni: [], trx: [], set: { ...setBawaan } };
  for (const d of docs) {
    if (!d || d.x) continue;
    const val = JSON.parse(d.j);
    if (d.t === 'set') s.set = { ...s.set, ...val };
    else if (s[d.t]) s[d.t].push(val);
  }
  return s;
}
// Bandingkan dua peta item: apa yang perlu ditulis atau dihapus.
export function selisih(lama, baru) {
  const tulis = [], hapus = [];
  for (const [id, it] of baru) if (lama.get(id) !== it.j) tulis.push([id, it]);
  for (const id of lama.keys()) if (!baru.has(id)) hapus.push(id);
  return { tulis, hapus };
}

export async function akunSekarang() {
  if (!isNative) return null;
  const { user } = await FirebaseAuthentication.getCurrentUser();
  return user ? { uid: user.uid, email: user.email, nama: user.displayName } : null;
}

// Ubah error mentah dari plugin/Firebase jadi jenis yang mudah dijelaskan ke pengguna.
export function jenisError(e) {
  const t = `${e?.code || ''} ${e?.message || e || ''}`.toLowerCase();
  if (/cancel|dismiss|12501/.test(t) && !/not set up|developer/.test(t)) return 'batal';
  if (/permission|insufficient|unauthenticated|7 permission/.test(t)) return 'izin';
  if (/network|timeout|timed out|unavailable|unable to resolve|offline|failed to connect|\b7:/.test(t)) return 'jaringan';
  if (/no credential|developer|\b10:|12500|28444|not set up|sha|client|default_web_client_id|invalid.*token|audience/.test(t)) return 'konfigurasi';
  return 'lain';
}

function keAkun(user) {
  return user ? { uid: user.uid, email: user.email, nama: user.displayName } : null;
}

// Cara utama: Credential Manager. Kalau gagal karena pengaturan/HP (bukan karena dibatalkan atau offline),
// coba sekali lagi dengan cara lama (jendela pilih akun Google biasa).
export async function masukGoogle() {
  try {
    const { user } = await FirebaseAuthentication.signInWithGoogle();
    return keAkun(user);
  } catch (e) {
    const j = jenisError(e);
    if (j === 'batal' || j === 'jaringan') throw e;
    console.warn('Masuk Google cara utama gagal, mencoba cara lama', e);
    try {
      const { user } = await FirebaseAuthentication.signInWithGoogle({ useCredentialManager: false });
      return keAkun(user);
    } catch (e2) {
      e2.pertama = e;
      throw e2;
    }
  }
}

export async function keluarAkun() {
  await berhenti();
  await FirebaseAuthentication.signOut();
}

async function berhenti() {
  if (listenerId) await FirebaseFirestore.removeSnapshotListener({ callbackId: listenerId });
  listenerId = null;
  uid = null;
  terakhir = new Map();
}

const ref = (id) => `users/${uid}/items/${id}`;

async function kirim(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    await FirebaseFirestore.writeBatch({ operations: ops.slice(i, i + 400) });
  }
}

// Mulai sinkron. Data lokal yang belum ada di server ikut dikirim (pertama kali login).
// onRemote(stateBaru) dipanggil setiap ada perubahan dari HP lain.
export async function mulai(akun, stateLokal, setBawaan, onRemote) {
  await berhenti();
  uid = akun.uid;
  const { snapshots } = await FirebaseFirestore.getCollection({ reference: `users/${uid}/items` });
  const server = new Map(snapshots.filter((s) => s.data && !s.data.x).map((s) => [s.id, s.data]));
  const dihapus = new Set(snapshots.filter((s) => s.data && s.data.x).map((s) => s.id)); // sudah dihapus di HP lain
  const lokal = keItems(stateLokal);
  const ops = [];
  for (const [id, it] of lokal) {
    if (server.has(id)) continue;
    if (dihapus.has(id)) continue; // jangan hidupkan lagi data yang sudah dihapus di HP lain
    if (id === 'set' && server.size) continue; // pengaturan server menang
    ops.push({ type: 'set', reference: ref(id), data: { t: it.t, j: it.j, u: Date.now() } });
    server.set(id, { t: it.t, j: it.j });
  }
  await kirim(ops);
  terakhir = new Map([...server].map(([id, d]) => [id, d.j]));
  const gabung = dariItems([...server.values()], setBawaan);

  listenerId = await FirebaseFirestore.addCollectionSnapshotListener({ reference: `users/${uid}/items` }, (ev, err) => {
    if (err) { status = 'gagal'; return; }
    if (!ev) return;
    status = 'jalan';
    const docs = ev.snapshots.filter((s) => s.data);
    const baru = new Map(docs.filter((s) => !s.data.x).map((s) => [s.id, s.data.j]));
    let beda = baru.size !== terakhir.size;
    if (!beda) for (const [id, j] of baru) if (terakhir.get(id) !== j) { beda = true; break; }
    if (!beda) return;
    terakhir = baru;
    onRemote(dariItems(docs.map((s) => s.data), setBawaan));
  });
  return gabung;
}

// Dipanggil tiap kali data disimpan. Hanya yang berubah yang dikirim.
export async function dorong(state) {
  if (!uid) return;
  const baru = keItems(state);
  const lama = new Map([...terakhir]);
  const { tulis, hapus } = selisih(new Map([...lama].map(([id, j]) => [id, j])), baru);
  if (!tulis.length && !hapus.length) return;
  const u = Date.now();
  const ops = [
    ...tulis.map(([id, it]) => ({ type: 'set', reference: ref(id), data: { t: it.t, j: it.j, u } })),
    ...hapus.map((id) => ({ type: 'set', reference: ref(id), data: { x: true, u } })),
  ];
  for (const [id, it] of tulis) terakhir.set(id, it.j);
  for (const id of hapus) terakhir.delete(id);
  try { await kirim(ops); } catch (e) { console.warn('Sinkron tertunda', e); }
}

export const sedangSinkron = () => !!uid;

// 'mati' = belum masuk, 'jalan' = sinkron aktif, 'gagal' = sudah masuk tapi sinkron belum tersambung
let status = 'mati';
export const statusSinkron = () => status;
export const setStatus = (s) => { status = s; };
