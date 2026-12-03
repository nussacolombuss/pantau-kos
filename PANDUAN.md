# Pantau Kos: dari kode sampai terpasang di HP

Aplikasi Android untuk memantau kos: siapa yang harus bayar, kamar kosong, dan untung tiap bulan.
Dibangun dengan Capacitor (web app di dalam aplikasi Android). File APK dibuat otomatis oleh GitHub Actions.

Isi folder:

- `src/` kode aplikasi (`logic.js` hitungan, `main.js` tampilan, `native.js` fitur HP, `sync.js` sinkron Google)
- `tests/` tes hitungan (`npm test`)
- `android/` proyek Android
- `.github/workflows/build-apk.yml` resep build APK
- `firestore.rules` aturan keamanan database

Kunci tanda tangan APK ada di `../kunci-rahasia/` (di luar folder ini, **jangan di-upload ke GitHub**).
Simpan folder itu baik-baik. Kalau hilang, update APK tidak bisa dipasang di atas versi lama dan aplikasi harus dihapus lalu dipasang ulang.

---

## 1. Buat proyek Firebase (sekitar 10 menit)

1. Buka <https://console.firebase.google.com>, pilih **Create a project**, beri nama `Pantau Kos`. Google Analytics boleh dimatikan.
2. Di halaman proyek, klik ikon **Android** untuk menambah aplikasi:
   - Android package name: `id.pantaukos.app`
   - App nickname: `Pantau Kos`
   - Debug signing certificate SHA-1: isi dengan isi file `kunci-rahasia/sha1.txt`
   - Klik **Register app**. File `google-services.json` boleh dilewati dulu (diunduh di langkah 4).
3. Buka **Project settings** (ikon gerigi), bagian **Your apps**, aplikasi Android tadi, klik **Add fingerprint**, lalu tempel isi `kunci-rahasia/sha256.txt`.

## 2. Nyalakan login Google

1. Menu kiri **Build**, lalu **Authentication**, lalu **Get started**.
2. Tab **Sign-in method**, pilih **Google**, nyalakan **Enable**, pilih email dukungan, **Save**.

## 3. Buat database

1. Menu kiri **Build**, lalu **Firestore Database**, lalu **Create database**.
2. Lokasi: `asia-southeast2 (Jakarta)`. Mode: **production**.
3. Tab **Rules**: hapus isinya, tempel isi file `firestore.rules`, lalu **Publish**.

## 4. Unduh google-services.json

**Project settings**, bagian **Your apps**, aplikasi Android, klik **google-services.json**.
Unduh setelah langkah 2 supaya file sudah berisi pengaturan login Google.

## 5. Upload ke GitHub dan isi secret

1. Buat repository baru di GitHub (misalnya `pantau-kos`). Disarankan **Public** supaya ibu bisa mengunduh APK tanpa login GitHub.
   Kode ini tidak berisi data penghuni atau kunci rahasia.
2. Dari folder `app` ini:

   ```bash
   git init -b main
   git add .
   git commit -m "Pantau Kos versi pertama"
   git remote add origin https://github.com/NAMA-AKUN/pantau-kos.git
   git push -u origin main
   ```

3. Di GitHub: **Settings**, lalu **Secrets and variables**, lalu **Actions**, lalu **New repository secret**. Buat tiga secret:

   | Nama secret | Isinya |
   | --- | --- |
   | `GOOGLE_SERVICES_JSON` | seluruh isi file `google-services.json` dari langkah 4 |
   | `KEYSTORE_BASE64` | isi file `kunci-rahasia/keystore.base64.txt` |
   | `KEYSTORE_PASSWORD` | isi file `kunci-rahasia/password.txt` |

4. Tab **Actions**, pilih **Build APK**, klik **Run workflow**. Tunggu sekitar 5 sampai 8 menit.

Push pertama di langkah 2 akan gagal karena secret belum ada. Itu wajar; jalankan ulang setelah secret diisi.

## 6. Pasang di HP ibu

1. Di HP ibu, buka halaman **Releases** repository (misalnya `github.com/NAMA-AKUN/pantau-kos/releases`), unduh file `pantau-kos-1.0.X.apk`.
   Atau unduh di laptop lalu kirim file APK lewat WhatsApp.
2. Buka file APK. Kalau muncul peringatan, izinkan **Pasang aplikasi tidak dikenal** untuk browser atau WhatsApp.
3. Buka **Pantau Kos**, pilih **Masuk dengan Google**, lalu tambah kos.
4. Izinkan notifikasi. Lalu di Setelan HP, Aplikasi, Pantau Kos, Baterai, pilih **Tidak dibatasi** supaya pengingat tetap muncul.

Untuk update: push perubahan ke `main`, tunggu Actions selesai, unduh APK terbaru dan pasang di atas yang lama. Data tidak hilang.

## Kalau login Google gagal

Aplikasi sekarang menampilkan penyebabnya di Menu, Akun Google. Cocokkan dengan daftar ini:

| Pesan di aplikasi | Penyebab | Cara memperbaiki |
| --- | --- | --- |
| "Login Google belum diatur dengan benar" | Sidik jari kunci APK belum terdaftar di Firebase, atau `google-services.json` dibuat sebelum login Google dinyalakan | 1) Authentication, Sign-in method, pastikan Google **Enabled**. 2) Project settings, Your apps, tambahkan SHA-1 dan SHA-256 dari `kunci-rahasia/` (kunci yang dipakai untuk menandatangani APK, bukan kunci debug). 3) Unduh ulang `google-services.json`, tempel ke secret `GOOGLE_SERVICES_JSON`, jalankan ulang **Build APK**. |
| "Akun Google berhasil, tapi database menolak akses" | Aturan Firestore belum di-Publish, atau database belum dibuat | Langkah 3 di atas. Tempel isi `firestore.rules` lalu Publish. |
| "Tidak ada internet" | HP offline | Nyalakan data atau Wi-Fi. |
| "Sudah masuk, data belum tersambung" | Login berhasil, tapi sinkron gagal (biasanya internet atau aturan Firestore). Data tetap aman di HP | Tekan **Sambungkan lagi**. Aplikasi juga mencoba sendiri saat dibuka lagi atau internet kembali. |

Langkah **Periksa pengaturan login Google** di GitHub Actions mengecek dua hal ini otomatis saat build: file `google-services.json` harus punya OAuth web client, dan SHA-1 kunci APK harus sudah terdaftar. Kalau salah satunya tidak beres, ada pesan merah (error) atau kuning (peringatan) di log build.

Setelah memperbaiki, pasang APK terbaru lalu coba masuk lagi. Tidak perlu hapus aplikasi.

---

## Catatan teknis

- **Sinkron**: tiap data disimpan sebagai dokumen terpisah di `users/{uid}/items/{id}`, jadi dua HP yang mengubah data berbeda tidak saling menimpa. Kalau dua HP mengubah data yang sama di saat bersamaan, yang terakhir tersimpan yang dipakai.
- **Offline**: semua fitur jalan tanpa internet. Firestore mengirim perubahan begitu tersambung lagi.
- **Rekap basis kas**: uang dihitung di tanggal diterima. Sewa 3 bulan yang dibayar sekaligus masuk semua di bulan itu.
- **Pengingat**: dijadwalkan ulang tiap kali aplikasi dibuka atau data berubah, untuk 45 hari ke depan.
- **Coba di laptop**: `npm install` lalu `npm run dev`, buka `http://localhost:5188`. Login Google, kontak, dan notifikasi hanya jalan di HP Android.
