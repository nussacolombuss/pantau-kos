// Penghubung ke fitur HP. Di browser biasa ada cadangan supaya tetap bisa dicoba.
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Contacts } from '@capacitor-community/contacts';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App } from '@capacitor/app';
import { AppLauncher } from '@capacitor/app-launcher';
import { jadwalNotif, todayISO } from './logic.js';

export const isNative = Capacitor.isNativePlatform();
const KEY = 'pantau-kos-v1';

// Data disimpan di SharedPreferences (ikut cadangan otomatis Android ke akun Google).
export async function muat() {
  const { value } = await Preferences.get({ key: KEY });
  return value ? JSON.parse(value) : null;
}
export async function simpan(state) {
  await Preferences.set({ key: KEY, value: JSON.stringify(state) });
}

// ---------- notifikasi ----------
function hashId(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 2000000000;
}

export async function izinNotif() {
  if (!isNative) return 'granted';
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
  return p.display;
}

export async function jadwalkanNotif(state) {
  if (!isNative) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    const jam = state.set.jam || '08:00';
    const [hh, mm] = jam.split(':').map(Number);
    const now = Date.now();
    const notifications = jadwalNotif(state, todayISO(), jam)
      .map((j) => {
        const [y, m, d] = j.tanggal.split('-').map(Number);
        const at = new Date(y, m - 1, d, hh, mm);
        return { id: hashId(j.tanggal + j.ref + j.judul), title: j.judul, body: j.isi, schedule: { at, allowWhileIdle: true }, extra: { ref: j.ref } };
      })
      .filter((n) => n.schedule.at.getTime() > now);
    if (notifications.length) await LocalNotifications.schedule({ notifications });
  } catch (e) {
    console.warn('Gagal menjadwalkan notifikasi', e);
  }
}

export function saatNotifDiketuk(cb) {
  if (!isNative) return;
  LocalNotifications.addListener('localNotificationActionPerformed', (a) => cb(a.notification?.extra?.ref));
}

// ---------- kontak ----------
export const bisaPilihKontak = isNative || ('contacts' in navigator && 'ContactsManager' in window);

export async function pilihKontak() {
  if (isNative) {
    const perm = await Contacts.requestPermissions();
    if (perm.contacts !== 'granted') throw new Error('izin');
    const { contact } = await Contacts.pickContact({ projection: { name: true, phones: true } });
    if (!contact) return null;
    return { nama: contact.name?.display || '', wa: contact.phones?.find((p) => p.number)?.number || '' };
  }
  if ('contacts' in navigator) {
    const [c] = await navigator.contacts.select(['name', 'tel'], { multiple: false });
    return c ? { nama: c.name?.[0] || '', wa: c.tel?.[0] || '' } : null;
  }
  return null;
}

// ---------- tautan keluar (WhatsApp) ----------
export async function bukaWA(nomor, pesan) {
  const teks = encodeURIComponent(pesan);
  if (isNative) {
    // Langsung ke aplikasi WhatsApp (obrolan dengan nomor itu); kalau tidak bisa, pakai tautan wa.me.
    try {
      const r = await AppLauncher.openUrl({ url: `whatsapp://send?phone=${nomor}&text=${teks}` });
      if (r?.completed) return;
    } catch { /* lanjut ke cadangan */ }
    await AppLauncher.openUrl({ url: `https://wa.me/${nomor}?text=${teks}` });
    return;
  }
  window.open(`https://wa.me/${nomor}?text=${teks}`, '_blank');
}

export async function cobaNotif() {
  if (!isNative) return 'web';
  if ((await izinNotif()) !== 'granted') return 'ditolak';
  await LocalNotifications.schedule({ notifications: [{ id: 999, title: 'Percobaan pengingat', body: 'Kalau ini muncul, pengingat sudah jalan.', schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true } }] });
  return 'ok';
}

// ---------- cadangan file ----------
export async function bagikanCadangan(state) {
  const nama = `pantau-kos-${todayISO()}.json`;
  const isi = JSON.stringify(state, null, 1);
  if (isNative) {
    const res = await Filesystem.writeFile({ path: nama, data: isi, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: 'Cadangan data kos', url: res.uri, dialogTitle: 'Simpan cadangan ke' });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([isi], { type: 'application/json' }));
  a.download = nama;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------- tombol kembali Android ----------
export function saatTombolKembali(cb) {
  if (!isNative) return;
  App.addListener('backButton', cb);
}
// Dipanggil tiap aplikasi kembali dibuka dari latar belakang.
export function saatAplikasiAktif(cb) {
  if (!isNative) return;
  App.addListener('resume', cb);
}
export const keluarAplikasi = () => isNative && App.exitApp();
