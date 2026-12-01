# Ruang Pulih — Konsultasi Psikolog Online dengan Asisten AI (MVP)

Platform untuk booking sesi dengan **psikolog terverifikasi**, dengan **AI sebagai pendamping awal** (bukan pengganti psikolog).

> **AI ini bukan psikolog dan bukan layanan darurat.** Dalam keadaan darurat hubungi **119 ext. 8** (Hotline Kesehatan Jiwa Kemenkes) atau **112**.

## Daftar isi
1. [Fitur](#fitur)
2. [Portal psikolog](#portal-psikolog)
3. [Arsitektur](#arsitektur)
4. [Menjalankan secara lokal](#menjalankan-secara-lokal)
5. [Variabel lingkungan](#variabel-lingkungan)
6. [Pengujian](#pengujian)
7. [Keamanan & privasi](#keamanan--privasi)
8. [Deployment](#deployment)
9. [Keterbatasan MVP](#keterbatasan-mvp)

---

## Fitur

| Peran | Fitur |
|---|---|
| **Pengunjung** (tanpa akun) | Tes mandiri *Temukan Dirimu*, contoh *Toples Bersyukur*, cari & lihat profil psikolog |
| **Pengguna** | Registrasi/login, chat AI pendamping (tersimpan / tanpa simpan), pra-asesmen PHQ-9 & GAD-7, ringkasan keluhan + rekomendasi psikolog, tes *Temukan Dirimu* dengan riwayat hasil & penjelasan AI, *Toples Bersyukur* di beranda (jurnal syukur pribadi), *Pantau Suasana Hati* (check-in harian, dashboard tren, jurnal + refleksi AI), *Ruang Main Katak* (4 game relaksasi singkat dengan cek suasana hati sebelum/sesudah, plus game *Dandani Kodo* dengan item dari kebiasaan sehat), booking & bayar (Midtrans), chat real-time & video call (Daily), berbagi ringkasan ke psikolog per sesi, riwayat sesi, atur persetujuan, unduh & hapus data. Total bayar (tarif psikolog + biaya admin) tampil sebelum booking dikonfirmasi. Langganan opsional *Ruang Pulih Plus* di **Profil** (lihat [Ruang Pulih Plus](#ruang-pulih-plus)) |
| **Psikolog** | Portal terpisah (`/psychologist/login`) dengan verifikasi dua langkah wajib; agenda hari ini + persiapan klien berikutnya; *Layanan & Tarif* (tarif sendiri per layanan × mode × durasi); jam praktik mingguan, waktu libur, terima & jadwalkan ulang janji; *Klien saya* (persetujuan layanan, tujuan konseling, riwayat sesi); catatan sesi (draf → final) terpisah dari ringkasan untuk klien; kunci otomatis & riwayat akses data klien. Lihat [Portal psikolog](#portal-psikolog) |
| **Admin** | Ringkasan laporan (termasuk pendapatan biaya platform dan angka uji coba Ruang Pulih Plus), atur biaya platform & harga Plus, kelola pengguna (tangguhkan/aktifkan), verifikasi psikolog per layanan (identitas, izin ke penerbit), log insiden krisis (tanpa isi percakapan), antrean refund, audit log |

**AI (default: model open-source lewat [Ollama](https://ollama.com), gratis & self-hosted; opsional Claude; hanya dipanggil dari backend):** pendamping empatik + psikoedukasi; dilarang mendiagnosis, menyebut obat, atau mengaku terapis. Deteksi krisis dua lapis (kata kunci deterministik → classifier LLM); jika terdeteksi, respons AI dihentikan, kontak darurat dan tombol *booking segera* ditampilkan, dan insiden dicatat tanpa isi pesan.

**Temukan Dirimu (`/discover`):** tes refleksi diri yang bisa diikuti tanpa login. Skor dihitung di server; hasil hanya disimpan (terenkripsi, tanpa jawaban per butir) bila pengguna login dan menyetujui `STORE_ASSESSMENT`. Penjelasan AI opsional hanya menerima skor hasil.

| Tema | Tes | Sumber |
|---|---|---|
| Tipe kepribadian | Big Five (20 butir) | Mini-IPIP dari International Personality Item Pool (domain publik) |
| Tipe kepribadian | 16 tipe 4 huruf (20 butir) | Butir & deskripsi orisinal; **bukan** MBTI® resmi |
| Trauma masa lalu | ACE (10) + PC-PTSD-5 (1 + 5 kondisional) | ACE (Felitti dkk., 1998), PC-PTSD-5 (US VA, domain publik) |
| Gangguan hati | Patah hati (10 butir, butir 10 = keselamatan → panel krisis + insiden `SELF_TEST_ITEM`) | Skala refleksi orisinal, belum tervalidasi klinis |
| Bahasa cinta | 20 pasangan pilihan | Terinspirasi konsep Gary Chapman; butir orisinal, **bukan** kuis resmi |

Definisi tes ada di `backend/src/modules/discover/tests/`; menambah tes cukup dengan file definisi baru + nilai enum `SelfTestType` di Prisma.

**Toples Bersyukur (kartu di beranda `/dashboard`):** toples kaca bening berisi kertas terlipat, dengan pertanyaan *"Hal kecil apa yang kamu syukuri hari ini?"* dan tombol **Tulis rasa syukur**. Tidak ada target harian, streak, atau jumlah kata minimum. Toples kosong menampilkan *"Kalau ada momen kecil yang ingin kamu simpan, toples ini siap menjaganya."* Pengunjung di `/` melihat toples contoh beserta ajakan daftar/masuk (tidak ada yang disimpan).

| Langkah | Implementasi |
|---|---|
| Tulis | Satu hal kecil, 1–300 karakter, ditulis langsung di atas kertas bergaris berwarna |
| Pilih kertas | Hati, bintang, daun, atau persegi lipat; warna persik, lavender, biru langit, atau hijau sage. Kertas awal dipilih acak, dan **Pilih acak** menggantinya |
| Masukkan ke toples | Kertas terlipat, lalu jatuh perlahan sambil berayun lewat mulut toples (tutupnya terangkat). Kertas pertama mendarat di tengah dasar, berikutnya menumpuk sedikit miring dengan posisi & kemiringan tetap per catatan. Toples menampilkan 35 kertas: 25 tertua di dasar dan 10 terbaru di atas. Bentuk dan warna terlihat dari balik kaca, tetapi teks baru dimuat saat kertas dibuka. Animasi mengikuti `prefers-reduced-motion` |
| Baca kembali | Ketuk kertas untuk membuka isi dan tanggalnya, atau **Ambil satu kenangan** untuk catatan acak (diutamakan dari hari sebelumnya, tidak mengulang yang baru dibaca). Kenangan bisa dihapus satu per satu |
| Hias toples | Tombol **Hias toples** (terpisah dari **Tulis rasa syukur**) membuka pilihan tema, motif kertas, dan hiasan tutup yang langsung dipratinjau di toples. Pilihan berlabel **Plus** (tema *Langit Senja*, motif kertas *Origami*, *Pita* di tutup) disimpan dengan [Ruang Pulih Plus](#ruang-pulih-plus); tidak ada pop-up. Tampilan disimpan di `GratitudeJarDecor` (bukan isi jurnal, jadi tanpa consent) |

- **Privat secara default:** API hanya untuk peran pengguna dan hanya pemilik yang bisa membuka/menghapus (`/gratitude/*`). Teks, bentuk, dan warna terenkripsi di `GratitudeNote.contentEnc` (hanya waktu yang plaintext), tidak pernah dibagikan ke psikolog/admin, dan audit log hanya mencatat aksi tanpa isi.
- Memakai consent `STORE_JOURNAL` (sama dengan jurnal suasana hati); mencabutnya menghapus seluruh isi toples. Isi toples ikut diunduh dan dihapus bersama akun.
- Menulis, memilih bentuk & warna kertas, dan membaca semua kenangan **tidak pernah** membutuhkan Plus. Saat masa Plus berakhir, toples kembali ke tampilan klasik dan pilihan hiasan tetap tersimpan.
- Kata kunci krisis dicek saat menyimpan: kertas tetap disimpan, panel krisis tampil, dan insiden `JOURNAL` dicatat tanpa isi tulisan.
- Menulis rasa syukur memberi hadiah biji teratai *jurnal* Dandani Kodo (+3, tetap maksimal sekali per hari).

**Pantau Suasana Hati (`/mood`):** check-in harian (satu catatan per hari kalender Asia/Jakarta, bisa diisi/diubah hingga 30 hari ke belakang) berisi skala suasana hati 1–5, emosi, faktor yang memengaruhi, dan jurnal bebas. Membutuhkan consent `STORE_JOURNAL`; seluruh isi catatan (termasuk skor) disimpan terenkripsi, hanya tanggal yang plaintext.

| Bagian | Keterangan |
|---|---|
| Dashboard | Rentang 7/30/90 hari: rata-rata & perbandingan periode sebelumnya, hari beruntun, grafik tren (SVG), sebaran, rata-rata per hari dalam seminggu, emosi tersering, faktor beserta rata-rata suasana hati. Statistik dihitung di server (`mood.stats.ts`) |
| Refleksi AI per jurnal | Teks jurnal melewati deteksi krisis dua lapis yang sama dengan chat (kata kunci → classifier) sebelum model menulis refleksi; hasil disimpan terenkripsi dan otomatis dihapus bila catatan diubah |
| Ringkasan pola AI | AI hanya menerima statistik (bukan isi jurnal); minimal 3 catatan pada rentang |
| Keselamatan | Kata kunci krisis dicek saat menyimpan (tanpa AI). Catatan yang ditandai krisis menampilkan panel krisis, mencatat insiden `JOURNAL` tanpa isi jurnal, dan menggantikan fitur AI untuk rentang tersebut. Rata-rata ≤ 2 selama 7 hari terakhir (≥ 3 catatan), atau memilih "Sangat buruk" ≥ 3 kali dalam 7 hari (check-in + cek suasana hati game), memunculkan ajakan bicara dengan psikolog |

**Ruang Main Katak (`/games`):** game relaksasi 1–3 menit dengan maskot katak Kodo dalam berbagai warna pastel. Ini **alat relaksasi, bukan terapi**.

| Game | Cara main | Manfaat |
|---|---|---|
| Katak Napas Tenang (direkomendasikan) | Tahan layar (atau Spasi) saat tarik napas 4 dtk + tahan 4 dtk, lepas saat embuskan 6 dtk; tiap siklus menambah gelembung pastel. Ada mode otomatis tanpa menahan layar | Napas lambat menenangkan tubuh saat cemas |
| Rawat Kolam Katak | Beri makan, elus katak, siram teratai hingga mekar; katak koleksi datang satu per satu | Rutinitas ringan dan rasa pencapaian kecil |
| Cari Katak Sembunyi | Ketuk daun untuk menemukan katak yang memberi kalimat penyemangat atau fakta lucu; tanpa timer dan tanpa kalah | Mengalihkan fokus dari pikiran berulang (mindfulness) |
| Warnai Katak | Pilih warna pastel lalu ketuk bagian gambar | Aktivitas kreatif tanpa target |

- Sebelum dan sesudah bermain pengguna memilih suasana hati (stiker katak, boleh dilewati); perubahannya tampil di kartu *Efek game relaksasi* pada dashboard suasana hati. Sesi disimpan terenkripsi di `RelaxSession` di bawah consent `STORE_JOURNAL`; tanpa consent game tetap bisa dimainkan dan hasil bisa disimpan belakangan dengan satu klik.
- Koleksi 8 katak kolam terbuka dari jumlah **kumulatif** kebiasaan sehat (check-in, jurnal, emosi "Bersyukur", sesi relaksasi), tidak memakai streak sehingga tidak ada yang hilang.
- Tombol *Selesai* selalu terlihat (bilah lengket), pengingat lembut di menit 1 dan 3, suara alam (air & jangkrik, Web Audio tanpa berkas audio) bisa dimatikan dan diingat per perangkat. Animasi mengikuti `prefers-reduced-motion`.

**Dandani Kodo (`/games/dandani-kodo`):** game mendandani katak Kodo, tanpa timer dan tanpa target.

| Kategori | Item (★ = dimiliki sejak awal) |
|---|---|
| Warna katak | ★ 5 warna stiker mood (lavender, biru, kuning, hijau, merah muda) + *Ikuti mood hari ini*; mint, persik, lilac |
| Wajah (maks. 3) | ★ pipi merona, bintik pipi, stiker bintang, stiker hati, eyeshadow pastel, bulu mata lentik |
| Baju | ★ kaus garis, cardigan pastel, piyama bintang, jas hujan kuning, gaun merah muda |
| Topi | ★ daun teratai, beanie, topi jerami, topi jamur, mahkota bunga |
| Aksesori (maks. 3) | ★ pita, bunga, kupu-kupu, kacamata bulat, syal, kalung mutiara |
| Latar | ★ kolam teratai, tanaman ilalang, lentera, bangku kayu; tema VIP Taman Sakura & Malam Kunang-kunang (**pratinjau saja**, belum dijual) |

- **Biji teratai** hanya didapat dari kebiasaan sehat ringan, maksimal sekali per hari kalender Asia/Jakarta: check-in suasana hati (+5), jurnal, Toples Bersyukur, atau memilih "Bersyukur" (+3), sesi game relaksasi (+3, maks. 2×/hari); pengguna baru mendapat 15. Hadiah harian pasti: satu item kecil gratis (dipilih deterministik per pengguna per hari), atau +4 biji bila semua item kecil sudah dimiliki. Tidak ada streak, tidak ada yang hilang, dan Kodo tidak pernah "sedih" karena pengguna absen; setelah ≥ 3 hari pergi pengguna disambut hangat.
- Item yang belum dimiliki bisa dicoba dulu; menukar biji selalu butuh konfirmasi kedua yang menyebut harga & sisa biji. Biji tidak bisa dibeli dengan uang dan tidak ada pembelian dalam aplikasi.
- Ekspresi Kodo mengikuti check-in hari ini (seperti stiker mood); tanpa check-in Kodo tampil tenang. Ada saran dandanan sesuai suasana hati dan kalimat lembut yang tidak menilai penampilan.
- *Mode foto* menyimpan/membagikan PNG 1080×1080 (Web Share API bila didukung). Ekspresi mood **tidak** ikut di foto kecuali pengguna mencentangnya.
- Data di `FrogWardrobe` (bukan data kesehatan): saldo biji, kode item yang dimiliki, dan dandanan sebagai JSON (`{ body, face, outfit, hat, accessories, scene, theme }`). Server memvalidasi kepemilikan, slot, dan VIP (`games/wardrobe.catalog.ts`); hadiah & penukaran memakai update bersyarat yang atomik. Mencabut `STORE_JOURNAL` mengganti tanggal hadiah kebiasaan dengan tanggal pencabutan (biji & item tetap, dan hadiah kebiasaan tidak bisa diulang di hari yang sama); data ikut diunduh dan dihapus bersama akun.
- Seni berlapis: tiap layer berukuran sama dan ditumpuk dengan `position: absolute`, memakai koordinat panggung `viewBox="-40 -62 200 200"` (tubuh Kodo di 0..120 × 0..100). PNG di `frontend/public/dandan/` adalah render 800×800 px dari kotak itu; item lain digambar sebagai SVG di `frontend/src/components/dandan/art.tsx`. Baju dipotong mengikuti siluet tubuh, lalu garis tubuh & tangan digambar ulang di atasnya.

## Portal psikolog

Halaman masuk (`/psychologist/login`) terpisah dari dasbor. Tidak ada data klien yang dimuat sebelum masuk berhasil, dan API hanya membuka data klien bila **akun disetujui untuk minimal satu layanan *dan* verifikasi dua langkah aktif** (`requireClientDataClearance`, dicek di setiap request & join Socket.IO). Psikolog baru tetap bisa masuk untuk melengkapi profil, layanan, dokumen, jam praktik, dan 2FA; dasbornya menampilkan status **"Menunggu verifikasi"** beserta daftar langkah yang belum selesai.

**Halaman masuk:** email + kata sandi, tombol **Masuk**, tautan **Lupa kata sandi** (tautan sekali pakai 30 menit, token di fragmen URL `#token=` agar tidak masuk log server), lalu **verifikasi dua langkah** (TOTP RFC 6238 dari aplikasi autentikator; 10 kode cadangan sekali pakai; kode tidak bisa dipakai ulang). Akun non-psikolog ditolak di portal. Atur ulang kata sandi mencabut semua sesi, tetapi 2FA tetap diminta.

| Fitur | Yang bisa dilakukan |
|---|---|
| **Agenda hari ini** (`/psychologist/dashboard`) | Kartu *Klien berikutnya*: nama, jam, sesi ke-berapa, status konfirmasi, tombol **Mulai sesi** (aktif 10 menit sebelum mulai s.d. 15 menit setelah selesai), **Terima**, **Jadwalkan ulang**. *Yang perlu disiapkan*: persetujuan layanan, tujuan konseling, tindak lanjut & perkembangan dari sesi sebelumnya, ringkasan pra-asesmen. Daftar sesi hari ini, janji yang menunggu konfirmasi, janji yang bentrok dengan waktu libur, dan catatan yang belum final |
| **Jadwal & ketersediaan** | Jam praktik mingguan (WIB) → *Buka jadwal* 1–4 minggu (slot bentrok/libur dilewati), slot manual, **waktu libur** (slot kosong ditutup; janji yang terlanjur ada dilaporkan), buka lagi slot yang diblokir, terima & jadwalkan ulang janji. Server menolak slot/jadwal ulang yang bentrok dengan slot lain atau waktu libur |
| **Klien saya** | Hanya klien yang punya sesi terkonfirmasi/selesai dengan psikolog tersebut (klien lain → 404). Persetujuan layanan, tujuan konseling yang disepakati (terenkripsi), dan riwayat sesi dengan psikolog itu saja |
| **Catatan sesi** | Draf tersimpan otomatis. *Catatan internal* (observasi, perkembangan Membaik/Stabil/Perlu perhatian, tindak lanjut) hanya untuk psikolog dan terkunci setelah **Finalisasi**. *Ringkasan untuk klien* adalah teks terpisah yang baru terlihat oleh klien setelah **Bagikan** (lalu terkunci). Semua bagian terenkripsi |
| **Privasi & keamanan** | Kunci otomatis setelah 10 menit tanpa aktivitas (peringatan 60 detik, sinkron antar-tab; refresh token dicabut, data klien dilepas dari halaman; buka kunci = kata sandi + 2FA). Server juga mengakhiri sesi psikolog/admin yang tidak aktif 30 menit dan membatasi umur sesi 12 jam. **Riwayat akses data klien** dari audit log. Pengingat email (H-1 & 1 jam) dan pemberitahuan janji baru/jadwal ulang/pembatalan hanya berisi waktu & tautan, tanpa nama, topik, atau isi konseling |

**Persetujuan layanan (informed consent):** klien wajib menyetujuinya saat booking (consent `COUNSELING_SERVICE` per psikolog); booking lama bisa disetujui dari halaman booking. Pencabutan hanya bisa setelah sesi mendatang dengan psikolog itu dibatalkan. Bila psikolog menjadwalkan ulang, klien diberi tahu dan boleh membatalkan kapan saja sebelum sesi dengan pengembalian dana penuh. "Terima" adalah konfirmasi kehadiran psikolog; status booking tetap ditentukan pembayaran.

### Layanan & Tarif

Ruang Pulih memakai model **psikolog independen**: psikolog menentukan tarif konsultasinya sendiri di menu **Layanan & Tarif** (`/psychologist/services`), sedangkan admin hanya mengatur **biaya platform** (`/admin/pricing`). Logika harga ada di `backend/src/modules/pricing/`.

| Aturan | Implementasi |
|---|---|
| Tarif per layanan, mode, dan durasi | Satu tarif = layanan (nonklinis/klinis) × Video/Chat × 30/45/60/90/120 menit, Rp0–Rp10.000.000. Tarif bisa disiapkan sebelum layanan disetujui, tetapi hanya tarif aktif dari layanan yang **disetujui** yang tampil ke klien dan bisa dipesan. Psikolog tanpa tarif aktif tidak tampil di daftar psikolog. Menghapus layanan juga menghapus tarifnya |
| Biaya platform | Diatur admin: persen (maks. 30%) dan/atau nominal tetap (maks. Rp100.000), ditambahkan ke tagihan klien sebagai **Biaya admin**. Dihitung dalam rupiah bulat; sesi gratis tetap gratis; anggota [Ruang Pulih Plus](#ruang-pulih-plus) tidak membayarnya. Perubahan tercatat di audit log |
| Total sebelum konfirmasi | Klien memilih tarif → slot dengan durasi yang sama → ringkasan *Tarif psikolog + Biaya admin = Total*, lalu tombol **Konfirmasi pemesanan · Rp …**. Browser mengirim total yang dilihat klien; bila tarif, biaya, atau status Plus berubah sementara itu, server menolak (409 `PRICE_CHANGED`, dengan alasan yang jelas bila masa Plus baru mulai/berakhir) sebelum slot dikunci dan halaman menampilkan total baru |
| Perubahan hanya untuk pemesanan baru | Booking menyimpan salinan layanan, mode, tarif psikolog, biaya platform, biaya admin yang dibebaskan Plus (`platformFeeWaived`), dan total. Mengubah, menonaktifkan, atau menghapus tarif (juga mengubah biaya platform atau berakhirnya Plus) tidak mengubah booking yang sudah ada, termasuk yang belum dibayar. Jadwal ulang harus memakai slot dengan durasi yang sama |
| Pembayaran | Midtrans menerima rincian dua item (sesi + biaya admin), atau satu item bila biaya admin Rp0. Ringkasan admin memisahkan pendapatan biaya platform dari pembayaran yang lunas. Psikolog hanya melihat tarifnya sendiri di booking, bukan total atau biaya admin klien |

> Migrasi `20261130100000_session_rates` mengubah `pricePerSession` lama menjadi tarif Video & Chat 60 menit untuk setiap layanan yang sudah diajukan; booking lama diberi biaya platform Rp0.

### Ruang Pulih Plus

Langganan opsional yang dikelola dari **Profil → Ruang Pulih Plus** (`/profile/plus`): manfaat, harga, status, perpanjangan, dan riwayat. Logika ada di `backend/src/modules/plus/` (aturan masa langganan murni di `plus.ts`, diuji unit).

| Aturan | Implementasi |
|---|---|
| Manfaat | **Bebas biaya admin konsultasi** (bukan "diskon tarif psikolog": yang dihapus hanya biaya platform, tarif psikolog tetap sama) dan hiasan tambahan **Hias toples**. Fitur lain tetap gratis |
| Harga | Rp15.000 per 30 hari sebagai **harga uji coba**, diatur admin di `/admin/pricing` (`PlatformSettings.plusPrice`, Rp1.000–Rp500.000, tercatat di audit log). Halaman Plus menghitung secara jujur kapan Plus menguntungkan: dengan biaya admin Rp10.000, satu sesi per bulan lebih hemat tanpa Plus; dua sesi hemat Rp5.000 |
| Pembayaran | Satu pembayaran Midtrans Snap per masa 30 hari (`PlusPurchase`, order `PLUS-…`, item tunggal). **Tidak diperpanjang otomatis.** Masa baru dimulai saat masa berjalan berakhir; pembayaran di muka dibatasi satu masa. Pelunasan untuk satu anggota diproses bergantian (baris pengguna dikunci) agar dua masa tidak tumpang tindih. Notifikasi `refund`/`chargeback` dari Midtrans mengakhiri masa tersebut (`REFUNDED`). Webhook Midtrans yang sama melayani booking dan Plus |
| Di halaman pembayaran | Anggota melihat *Biaya admin: Rp0 · Hemat Rp10.000 dengan Plus*. Server menghitung ulang status Plus saat booking dan menyimpannya di booking; Ruang Pulih tidak menambahkan biaya per metode pembayaran, sehingga total yang tampil adalah total yang dibayar |
| Penempatan | Hanya di Profil, tombol **Hias toples**, dan label **Plus** pada pilihan tambahan. Tidak ada pop-up saat pengguna menulis atau mencari bantuan, dan tidak ada ajakan berlangganan di alur booking maupun panel krisis |
| Berakhir | Semua catatan Toples Bersyukur tetap bisa dibaca; toples kembali ke tampilan klasik. Sesi yang dipesan saat Plus aktif tetap tanpa biaya admin |
| Uji coba (admin) | Ringkasan `/admin` menampilkan anggota aktif, rata-rata sesi berbayar per anggota, pendapatan Plus, biaya admin yang dibebaskan, selisihnya, dan jumlah transaksi tanpa biaya admin yang biaya payment gateway-nya ditanggung Ruang Pulih. Cek angka ini sebelum menetapkan harga permanen |
| Privasi | Riwayat pembayaran Plus dan pilihan hiasan ikut diunduh. Saat akun dihapus, hiasan dihapus, sisa masa berakhir, dan pembayaran disimpan tanpa identitas untuk pembukuan. Pembayaran yang baru masuk setelah akun dihapus tidak menjadi masa langganan dan masuk antrean **Refund** admin |

### Verifikasi profesi (Indonesia)

Verifikasi memastikan dua hal: **pemilik akun benar orang yang tercantum di dokumen**, dan **ia berwenang memberikan layanan yang diajukan**. Email terverifikasi atau ijazah saja tidak cukup. Aturannya ada di `backend/src/modules/psychologists/verification.ts` (fungsi murni, diuji unit) dan dipakai baik oleh API admin maupun checklist di UI.

| Yang diperiksa | Implementasi |
|---|---|
| Identitas pemohon | Nama akun = nama sesuai identitas resmi (dikunci setelah terverifikasi). Email harus terverifikasi lewat tautan. Admin mencatat **cara** pemeriksaan (panggilan video dengan identitas ditunjukkan langsung, kontak yang terdaftar di penerbit, atau e-KYC) dan bahwa nama cocok dengan dokumen. **Tidak ada unggahan KTP**; catatan yang berisi 16 digit (NIK) ditolak. UI admin memberi petunjuk kecocokan nama pemegang dokumen (abaikan gelar) |
| Jenis layanan | Psikolog memilih *Layanan psikologi nonklinis* dan/atau *Praktik psikolog klinis*. Tiap layanan disetujui terpisah; hanya layanan yang disetujui yang tampil ke klien |
| Nonklinis | STR dari HIMPSI **dan** SILP, atau SIPP lama (masa transisi) yang **wajib dikonfirmasi langsung ke penerbit**. Tautan [Direktori HIMPSI](https://himpsi.or.id/cari-psikolog) tersedia di UI admin |
| Klinis | STR Psikolog Klinis dari Konsil Kesehatan Indonesia **dan** SIP yang mencantumkan tempat praktik. SILP tidak pernah memenuhi syarat klinis ([SE Dirjen SDMK No. 1596 Tahun 2026](https://www.ipkindonesia.or.id/media/2026/05/SE_Dirjen_SDMK_No_1596_Thn_2026_ttg_Penyelenggaraan_Registrasi_dan_Perizinan_Bagi_Psikolog_Klinis.pdf)) |
| Setiap dokumen | Nomor (terenkripsi), nama pemegang, penerbit, masa berlaku, tempat praktik (SIP). Dokumen hanya dihitung bila disetujui dengan cara pemeriksaan tercatat (*dicocokkan di registri penerbit* atau *dikonfirmasi ke penerbit*) dan belum kedaluwarsa. Menolak dokumen yang menjadi dasar layanan yang sudah disetujui otomatis mengembalikan layanan itu ke status menunggu |

## Arsitektur

```mermaid
flowchart LR
  B[Browser<br/>Next.js + Tailwind] -- REST + JWT --> API[Express API<br/>TypeScript]
  B -- Socket.IO /chat --> API
  B -- iframe + token --> Daily[(Daily video)]
  B -- Snap.js --> MT[(Midtrans)]
  API -- Prisma --> DB[(PostgreSQL)]
  API -- HTTP --> LLM[(Ollama<br/>atau Claude API)]
  API -- REST --> Daily
  API -- REST + webhook --> MT
  API -- private disk --> FS[(uploads/ dokumen izin)]
  API -- SMTP --> Mail[(Email: verifikasi, reset,<br/>pengingat tanpa isi sesi)]
```

```
PSIKOLOG/
├─ docker-compose.yml          # PostgreSQL lokal
├─ backend/
│  ├─ prisma/                  # schema.prisma, migrations/, seed.ts
│  ├─ src/
│  │  ├─ config/env.ts         # validasi env (zod)
│  │  ├─ lib/                  # crypto, jwt, totp, mailer, notifications, llm, daily, midtrans, storage, audit
│  │  ├─ middleware/           # auth/RBAC, validate, rateLimit, upload, error
│  │  ├─ modules/              # auth, users, consents, psychologists, bookings,
│  │  │                        # payments, chat, video, ai, discover, mood, games, admin
│  │  ├─ sockets/              # Socket.IO /chat
│  │  └─ jobs/                 # pelepasan slot yang tidak dibayar, pengingat sesi
│  ├─ tests/                   # Vitest (unit + HTTP)
│  └─ Dockerfile
└─ frontend/
   └─ src/
      ├─ app/                  # halaman (user, psychologist, admin, session, ai-chat, ...)
      ├─ components/
      └─ lib/                  # api client, auth context, socket, types
```

## Menjalankan secara lokal

### Prasyarat
- Node.js 20+ (diuji di 22)
- Docker Desktop (untuk PostgreSQL) **atau** PostgreSQL 14+ lokal
- [Ollama](https://ollama.com/download) untuk fitur AI (gratis, berjalan lokal; RAM ≥ 8 GB, GPU opsional)
- Opsional: akun [Anthropic](https://console.anthropic.com) (pengganti Ollama), [Daily](https://dashboard.daily.co), [Midtrans Sandbox](https://dashboard.sandbox.midtrans.com)

### Langkah

```powershell
# 1. Database
docker compose up -d

# 2. AI (Ollama). Unduh model sekali (~3 GB); server Ollama berjalan di http://localhost:11434
ollama pull gemma3:4b

# 3. Backend
cd backend
npm install
copy .env.example .env          # lalu isi nilai (lihat tabel di bawah)
npx prisma migrate deploy       # atau: npx prisma migrate dev
npm run seed                    # admin + 10 spesialisasi
npm run dev                     # http://localhost:4000

# 4. Frontend (terminal baru)
cd frontend
npm install
copy .env.example .env.local
npm run dev                     # http://localhost:3000
```

Membuat secret acak untuk `.env`:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"   # JWT_ACCESS_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # DATA_ENCRYPTION_KEYS (1:<nilai>)
```

> Jika sebelumnya sudah menjalankan `migrate dev` dengan nama migrasi lain, reset database dev dengan `npx prisma migrate reset`.

**Memilih model Ollama.** Default `gemma3:4b` (bahasa Indonesia cukup baik, ringan untuk CPU). Tanpa GPU, satu balasan bisa memakan 20–60 detik; dengan RAM/GPU lebih besar gunakan model yang lebih kuat, mis. `gemma3:12b` atau `qwen2.5:7b`, lalu set `OLLAMA_MODEL`. Hindari model *reasoning* (mis. `qwen3`, `deepseek-r1`) karena proses berpikirnya menghabiskan batas token classifier. Untuk menyimpan model di drive lain, set variabel lingkungan Windows `OLLAMA_MODELS` (mis. `D:\ollama\models`) lalu restart Ollama.

### Alur uji manual
Tanpa `SMTP_URL`, email (tautan verifikasi, atur ulang kata sandi, pengingat) dicetak di log backend saat `NODE_ENV=development`.

1. Login admin (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`).
2. Daftar sebagai **psikolog** (`/register?role=PSYCHOLOGIST`) → buka tautan verifikasi email dari log → *Profil*: isi profil → *Layanan & Tarif*: pilih layanan & tambah tarif → *Dokumen izin*: unggah dokumen sesuai layanan (mis. STR HIMPSI + SILP) → *Privasi & keamanan*: aktifkan verifikasi dua langkah.
3. Admin → *Verifikasi*: catat pemeriksaan identitas → setujui tiap dokumen dengan cara pemeriksaannya → setujui layanan (tombol aktif setelah semua syarat terpenuhi).
4. Psikolog masuk lewat `/psychologist/login` (kata sandi + kode autentikator) → *Jadwal & ketersediaan*: atur jam praktik (durasi sesi sama dengan durasi tarif) → *Buka jadwal*. Opsional: admin → *Biaya platform*.
5. Daftar sebagai **pengguna** → *Pra-asesmen* → *Cerita dengan AI* → *Cari psikolog* → pilih tarif & jadwal → periksa total → setujui persetujuan layanan → konfirmasi pemesanan → bayar (kartu uji sandbox Midtrans, mis. `4811 1111 1111 1114`, CVV `123`, OTP `112233`).
6. Psikolog → *Agenda*: **Terima** janji, lihat *Yang perlu disiapkan*; pada jam sesi tekan **Mulai sesi** (chat + video), lalu tulis catatan, finalisasi, dan bagikan ringkasan ke klien.

> Setelah migrasi `20261130000000_psychologist_workspace`, psikolog yang sebelumnya terverifikasi kembali berstatus *menunggu* (layanan nonklinis diajukan otomatis, dokumen masuk antrean lagi) dan perlu ditinjau ulang dengan aturan baru. Data, slot, dan booking tetap ada.

Tanpa webhook publik, status pembayaran tetap diperbarui lewat tombol bayar (endpoint `/sync`). Untuk menguji webhook: `ngrok http 4000` lalu set *Payment Notification URL* Midtrans ke `https://<ngrok>/api/v1/payments/midtrans/notification`.

## Variabel lingkungan

### Backend (`backend/.env`)

| Variabel | Wajib | Keterangan |
|---|---|---|
| `NODE_ENV` | – | `development` / `production` / `test` |
| `PORT` | – | Default `4000` |
| `CORS_ORIGIN` | ✓ | Origin frontend, pisahkan koma bila lebih dari satu |
| `TRUST_PROXY` | – | `1` jika di belakang reverse proxy/load balancer |
| `DATABASE_URL` | ✓ | Connection string PostgreSQL |
| `JWT_ACCESS_SECRET` | ✓ | ≥ 32 karakter acak |
| `ACCESS_TOKEN_TTL` | – | Default `15m` |
| `REFRESH_TOKEN_TTL_DAYS` | – | Default `7` |
| `DATA_ENCRYPTION_KEYS` | ✓ | `versi:base64key` (32 byte), dipisah koma untuk rotasi, mis. `1:abc...,2:def...` |
| `DATA_ENCRYPTION_KEY_CURRENT` | ✓ | Versi kunci untuk enkripsi baru |
| `IP_HASH_SALT` | ✓ | Salt hash IP pada audit log |
| `POLICY_VERSION` | ✓ | Versi kebijakan privasi yang disetujui pengguna |
| `UPLOAD_DIR` | – | Folder privat dokumen STR/SIPP (default `uploads`) |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | seed | Akun admin awal |
| `AI_PROVIDER` | – | `ollama` (default, gratis) atau `anthropic` |
| `OLLAMA_BASE_URL` | AI | Default `http://localhost:11434`; kosongkan untuk menonaktifkan AI (503) |
| `OLLAMA_MODEL` | – | Default `gemma3:4b` (harus sudah di-`ollama pull`) |
| `OLLAMA_NUM_CTX` | – | Panjang konteks, default `8192` (agar system prompt tidak terpotong) |
| `OLLAMA_TIMEOUT_MS` | – | Default `120000`; naikkan bila model lambat di CPU |
| `ANTHROPIC_API_KEY` | AI* | Wajib bila `AI_PROVIDER=anthropic`; tanpa ini fitur AI mengembalikan 503 |
| `ANTHROPIC_MODEL` | – | Default `claude-sonnet-4-6` |
| `DAILY_API_KEY` | video | Tanpa ini video mengembalikan 503 |
| `MIDTRANS_SERVER_KEY` | bayar | Server key (sandbox: `SB-Mid-server-...`) |
| `MIDTRANS_IS_PRODUCTION` | – | `false` (sandbox) / `true` |
| `APP_URL` | – | URL frontend untuk tautan di email; default origin pertama di `CORS_ORIGIN` |
| `SMTP_URL` | email | mis. `smtps://user:pass@smtp.domain.id:465`. Kosong: email tidak dikirim (di `development` dicetak ke log) |
| `MAIL_FROM` | – | Pengirim email, default `Ruang Pulih <no-reply@ruangpulih.local>` |
| `STAFF_IDLE_TIMEOUT_MINUTES` | – | Sesi psikolog/admin berakhir di server bila tidak aktif selama ini (default `30`, minimal 16) |
| `STAFF_REFRESH_TOKEN_TTL_HOURS` | – | Umur maksimum sesi psikolog/admin (default `12`) |

### Frontend (`frontend/.env.local`)

| Variabel | Keterangan |
|---|---|
| `NEXT_PUBLIC_API_URL` | URL API, mis. `http://localhost:4000/api/v1` |
| `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` | Client key Midtrans (publik by design) |
| `NEXT_PUBLIC_MIDTRANS_SNAP_URL` | `https://app.sandbox.midtrans.com/snap/snap.js` (produksi: `https://app.midtrans.com/snap/snap.js`) |

**Secret hanya di backend.** Tidak ada API key AI/Daily/Midtrans server di frontend.

> Teks persetujuan AI di frontend (`ai-chat/page.tsx`, `settings/privacy/page.tsx`, `components/MoodOverview.tsx`, `components/JournalList.tsx`) menyebut model AI di server platform. Jika beralih ke `AI_PROVIDER=anthropic`, perbarui teks tersebut karena data akan dikirim ke pihak ketiga.

## Pengujian

```powershell
cd backend
npm test            # Vitest: 153 tes unit + HTTP, tanpa database (Prisma di-mock)
npm run typecheck
cd ../frontend
npm run build       # type-check + build Next.js
```

Cakupan tes: enkripsi & rotasi kunci, deteksi kata kunci krisis (positif & negatif palsu), filter output AI, tanda tangan riwayat chat, skoring PHQ-9/GAD-7, skoring & validasi jawaban tes Temukan Dirimu, statistik & tanggal jurnal suasana hati (zona Asia/Jakarta, hari beruntun, ajakan dukungan), consent/validasi/krisis jurnal (isi jurnal terenkripsi dan tidak masuk log insiden), Toples Bersyukur (consent jurnal, catatan satu kata diterima, kertas tidak valid ditolak, hanya pemilik yang bisa membuka/menghapus, mencabut consent menghapus isi toples, krisis tanpa isi di log, toples penuh tanpa teks, kenangan acak dari hari sebelumnya), sesi game relaksasi (consent, validasi, terenkripsi, efek sebelum/sesudah, ajakan dukungan saat sering "Sangat buruk", progres koleksi katak), Dandani Kodo (biji teratai sekali per hari tanpa menggagalkan check-in, hadiah harian, penukaran hanya untuk item terjangkau non-VIP, validasi dandanan & kepemilikan), signature Midtrans, jendela sesi, autentikasi/RBAC, validasi input, batas ukuran body, consent AI, alur krisis (insiden dicatat tanpa isi pesan), penolakan webhook palsu, TOTP (vektor RFC 6238, toleransi jam, kode cadangan), login dua langkah (token tantangan bukan token akses, kode salah ditolak), portal psikolog menolak akun lain, gerbang data klien (belum disetujui / tanpa 2FA), atur ulang kata sandi tanpa membocorkan akun, aturan verifikasi izin (klinis tidak pernah lewat SILP, SIPP wajib konfirmasi penerbit, dokumen kedaluwarsa, identitas & email wajib), jam praktik WIB, catatan internal terkunci setelah final & klien hanya menerima ringkasan yang dibagikan, consent layanan saat booking, harga sesi (biaya platform dalam rupiah bulat, sesi gratis tetap gratis, total yang berubah ditolak sebelum slot dikunci, hanya tarif aktif dari layanan disetujui dengan durasi slot yang sama), Ruang Pulih Plus (hanya biaya admin yang dibebaskan dan tarif psikolog tetap, alasan jelas saat total berubah karena Plus mulai/berakhir, masa 30 hari berurutan & batas bayar di muka, webhook order Plus (pelunasan per anggota dikunci, pembayaran untuk akun terhapus ditandai refund, refund/chargeback mengakhiri masa), psikolog tidak melihat tagihan klien, hiasan Plus hanya bisa disimpan anggota dan semua catatan tetap terbaca setelah Plus berakhir), NIK ditolak di catatan identitas, dan pengingat email tanpa nama/isi sesi.

Belum otomatis (uji manual): integrasi nyata Ollama/Claude/Daily/Midtrans dan alur end-to-end dengan database.

## Keamanan & privasi

| Aspek | Implementasi |
|---|---|
| Autentikasi | JWT akses 15 menit (memori) + refresh token acak di cookie `httpOnly SameSite=Strict`, dirotasi, deteksi reuse. Verifikasi dua langkah TOTP (wajib untuk psikolog yang membuka data klien; tersedia untuk semua peran) dengan kode cadangan ter-hash dan anti-replay. Lupa kata sandi lewat tautan sekali pakai; verifikasi email. Sesi psikolog/admin: kunci otomatis di UI (10 menit), idle timeout server (30 menit), umur maksimum 12 jam |
| RBAC | `requireRole()` di setiap route + cek kepemilikan resource (404 untuk resource milik orang lain) + `requireClientDataClearance` (psikolog disetujui & 2FA aktif) untuk semua data klien, termasuk Socket.IO. Respons booking/data klien `Cache-Control: no-store` |
| Enkripsi saat disimpan | AES-256-GCM per kolom: chat AI, pesan sesi, asesmen, ringkasan, jurnal suasana hati, sesi game relaksasi, catatan sesi (internal, rencana, ringkasan klien), tujuan konseling, nomor dokumen izin, secret TOTP; rotasi kunci didukung |
| Enkripsi saat dikirim | HTTPS/WSS di produksi (cookie `Secure`, HSTS via helmet) |
| Consent | `TERMS_PRIVACY`, `AI_PROCESSING`, `STORE_AI_CHAT`, `STORE_ASSESSMENT`, `STORE_JOURNAL`, `SHARE_ASSESSMENT` (per booking), `COUNSELING_SERVICE` (persetujuan layanan per psikolog). Mencabut consent penyimpanan langsung menghapus datanya |
| UU PDP | Minimisasi data (keluhan mentah dan jawaban per butir tes Temukan Dirimu tidak disimpan, Midtrans hanya menerima nama depan, tidak ada salinan KTP untuk verifikasi psikolog, notifikasi tanpa isi sesi), hak akses (`GET /users/me/export`, termasuk ringkasan sesi yang dibagikan psikolog), hak hapus (`DELETE /users/me`), audit log untuk akses data sensitif yang juga ditampilkan ke psikolog sebagai *Riwayat akses data klien* |
| Prompt injection | System prompt hanya di server, input disanitasi, tidak ada tool, riwayat chat tanpa simpan ditandatangani HMAC, output terstruktur JSON untuk classifier/ringkasan, filter output |
| Rate limiting | Global 300/15 menit/IP, auth 5/menit, kode 2FA 8 kegagalan/15 menit per akun, email (lupa kata sandi/verifikasi) 5/15 menit, AI 20/menit/pengguna, chat sesi 10 pesan/10 detik |
| Validasi | zod di semua input; upload dicek magic bytes; body JSON maks. 100 KB |
| Insiden krisis | Hanya metadata (sumber, pemicu, kategori, risiko); kontak pengguna ditampilkan ke admin atas permintaan dan dicatat di audit log |

## Deployment

### Topologi yang disarankan
- **Frontend**: Vercel (atau container Node) di `https://app.domain.id`
- **Backend**: container dari `backend/Dockerfile` (Render, Railway, Fly.io, Cloud Run, atau VPS + Caddy/Nginx) di `https://api.domain.id`
- **Database**: PostgreSQL terkelola dengan enkripsi disk & backup harian (mis. Neon, Supabase, RDS, Cloud SQL)

> Frontend dan API harus berada di **site yang sama** (subdomain dari domain yang sama) agar cookie refresh `SameSite=Strict` terkirim.

### Backend (Docker)

```bash
cd backend
docker build -t ruang-pulih-api .
docker run -d -p 4000:4000 --env-file .env.production \
  -v ruang-pulih-uploads:/app/uploads ruang-pulih-api
```

Container menjalankan `prisma migrate deploy` lalu server. Jalankan seed sekali: `docker exec <container> npx prisma db seed` (atau buat admin manual).

Platform yang men-scale ke beberapa instance membutuhkan **Socket.IO Redis adapter** dan **storage objek** (S3/R2/GCS) sebagai pengganti `uploads/` lokal.

### Frontend (Vercel)
1. Import repo, root directory `frontend`.
2. Set `NEXT_PUBLIC_API_URL=https://api.domain.id/api/v1` dan variabel Midtrans produksi.

### Checklist produksi
- [ ] `NODE_ENV=production`, `TRUST_PROXY=1` jika di belakang proxy
- [ ] `CORS_ORIGIN` hanya domain frontend
- [ ] Secret baru (JWT, kunci enkripsi, salt) disimpan di secret manager, **bukan** di repo
- [ ] Backup kunci enkripsi terpisah dari backup database (kehilangan kunci = data tidak bisa dibaca)
- [ ] `MIDTRANS_IS_PRODUCTION=true`, server/client key produksi, Notification URL Midtrans → `https://api.domain.id/api/v1/payments/midtrans/notification`
- [ ] Domain Daily & API key produksi
- [ ] Ganti password admin seed dan aktifkan verifikasi dua langkah untuk semua admin (*Keamanan akun*); aktifkan 2FA di dashboard pihak ketiga
- [ ] `SMTP_URL`, `MAIL_FROM`, dan `APP_URL` produksi (tanpa SMTP, tautan lupa kata sandi/verifikasi dan pengingat tidak terkirim); atur SPF/DKIM domain pengirim
- [ ] Monitoring log (pino JSON) & alert untuk insiden krisis `OPEN`
- [ ] AI: jalankan Ollama di server yang sama/jaringan privat (jangan ekspos port 11434 ke publik) dan set `OLLAMA_BASE_URL`; atau gunakan `AI_PROVIDER=anthropic`
- [ ] Tinjau kebijakan privasi, perjanjian pemrosesan data dengan Daily/Midtrans (dan Anthropic bila dipakai), dan kepatuhan UU PDP (termasuk transfer data lintas negara)

## Keterbatasan MVP
- Refund diproses manual di dashboard Midtrans lalu ditandai di admin.
- Ruang Pulih Plus dibayar per 30 hari tanpa perpanjangan otomatis (belum ada langganan berulang/kartu tersimpan). Refund Plus atas permintaan anggota diproses manual di dashboard Midtrans (notifikasi refund-nya mengakhiri masa secara otomatis). Biaya payment gateway per transaksi tidak tercatat otomatis; ringkasan admin hanya menghitung jumlah transaksinya.
- Pembayaran klien diterima platform; pencairan tarif psikolog masih manual (belum ada *split payment* atau laporan pencairan per psikolog). Mode aplikasi milik satu klinik (tarif ditetapkan manajemen lewat dasbor admin) belum tersedia.
- Hapus akun mandiri hanya untuk peran pengguna; akun psikolog dihapus melalui admin/DB.
- Notifikasi hanya lewat email (SMTP); WhatsApp/push belum ada, dan insiden krisis belum dikirim sebagai notifikasi.
- Masa berlaku dokumen izin tidak dipantau otomatis setelah persetujuan; admin perlu meninjau ulang dokumen yang mendekati kedaluwarsa. Konfirmasi ke penerbit (HIMPSI/KKI/Dinas) dilakukan manual oleh admin; belum ada integrasi API registri.
- Verifikasi dua langkah belum diwajibkan untuk admin (disarankan diaktifkan). Rate limit dan kunci antar-tab memakai memori/`localStorage`, belum dibagi antar-instance.
- Jadwal ulang oleh psikolog langsung berlaku (klien diberi tahu dan boleh membatalkan dengan pengembalian dana penuh), belum ada alur usulan yang harus disetujui klien.
- Classifier krisis bergantung pada ketersediaan model AI (Ollama/Claude); jika gagal, AI tidak membalas dan menampilkan info hotline.
- Model lokal kecil (mis. `gemma3:4b`) kurang akurat dibanding model besar untuk classifier krisis dan kepatuhan aturan; lapisan kata kunci deterministik tetap berjalan lebih dulu. Uji kualitasnya sebelum produksi.
- Belum ada tes E2E (Playwright) dan tes frontend.
- Skala *Patah Hati* dan 16 tipe kepribadian disusun sendiri dan belum divalidasi secara psikometri; adaptasi Indonesia untuk Mini-IPIP, ACE, dan PC-PTSD-5 juga belum divalidasi. Tinjau bersama psikolog sebelum produksi.
- Pengguna anonim yang masuk setelah menyelesaikan tes perlu mengulang tes agar hasilnya tersimpan.

---

*Dibangun sebagai proyek pribadi. Bukan perangkat medis dan tidak menggantikan layanan kesehatan jiwa profesional.*
