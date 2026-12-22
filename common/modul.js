// ================= DAFTAR MODUL & SAKLAR ON/OFF ================= \\
// Dipakai popup (daftar saklar) dan content script tiap modul (cek aktif/tidak).
// Menambah modul baru: tambahkan entri di DAFTAR, lalu daftarkan content script-nya di manifest.json.

(function (root) {
  'use strict';

  const DAFTAR = [
    {
      id: 'simluh',
      nama: 'SIMLUH — Update dari Excel, Cari Petani, Download Poktan & Dashboard',
      ket: 'Non-aktif: web SIMLUH sudah migrasi ke aplikasi baru, fitur ini tidak relevan lagi. Kode disimpan sebagai arsip; mati secara bawaan.',
      situs: 'https://simluh.pertanian.go.id/',
      // Non-aktif: mati secara bawaan (bisa dinyalakan manual dari popup). Kode tidak dihapus.
      nonaktif: true,
    },
    {
      id: 'ebanper',
      nama: 'e-Banper — Kuota Program & Unduh Usulan',
      ket: 'Lihat Rancangan Pusat, Telah Diajukan, dan Sisa kuota semua kegiatan sekaligus, plus unduh semua daftar usulan CPCL dengan filter multi-pilih (mis. semua kecuali Draft & Rejected).',
      situs: 'https://ebanper.pertanian.go.id/penyuluh/dashboard',
    },
    {
      id: 'erdkk',
      nama: 'e-RDKK — Status Upload, Cek PT, Rekap Luas & Duplikasi',
      ket: 'Cari data dobel di semua status, pengajuan yang jumlah PT-nya beda dari mayoritas daerah Anda (batal/hapus massal), rekap luas lahan, dan poktan yang belum upload.',
      situs: 'https://erdkk25.pertanian.go.id/pengajuan',
    },
    {
      id: 'kelompencapir',
      nama: 'Kelompencapir — Filter Kecamatan',
      ket: 'Buka kunci filter Kecamatan di halaman Rekap supaya bisa melihat kecamatan lain di kabupaten yang sama.',
      situs: 'https://survey.pertanian.go.id/kelompencapir/rekap',
    },
    {
      id: 'kelompencapirkab',
      nama: 'Kelompencapir — Filter Kabupaten',
      ket: 'Buka kunci filter Kabupaten di halaman Rekap supaya bisa melihat kabupaten lain di provinsi yang sama (daftar kecamatan ikut menyesuaikan).',
      situs: 'https://survey.pertanian.go.id/kelompencapir/rekap',
    },
    {
      id: 'kelompencapirabsen',
      nama: 'Kelompencapir (Absensi) — Filter Kabupaten & Kecamatan',
      ket: 'Di halaman Absensi, buka kunci filter Kabupaten & Kecamatan lalu paksa tabel memuat ulang sesuai pilihan (halaman ini mengunci query ke wilayah sendiri).',
      situs: 'https://survey.pertanian.go.id/kelompencapir/absen',
    },
    {
      id: 'sscasn',
      nama: 'SSCASN — Unduh Formasi Terfilter',
      ket: 'Di Daftar Formasi SSCASN BKN, unduh formasi yang sudah difilter (mengikuti filter halaman, bisa multi-pilih) ke Excel, PDF, atau CSV ringan untuk analisis. Kolom persyaratan tidak diikutkan.',
      situs: 'https://sscasn.bkn.go.id/daftar-formasi/',
    },
  ];

  const kunci = (id) => `modul.${id}`;

  // Nilai bila saklar belum pernah diubah: aktif, kecuali modul bertanda nonaktif (mis. SIMLUH lama).
  const bawaan = (id) => !(DAFTAR.find((m) => m.id === id) || {}).nonaktif;
  const nilai = (v, id) => (typeof v === 'boolean' ? v : bawaan(id));

  // Modul aktif secara bawaan sampai dimatikan lewat popup (modul nonaktif: mati sampai dinyalakan)
  async function aktif(id) {
    const v = await chrome.storage.sync.get(kunci(id));
    return nilai(v[kunci(id)], id);
  }

  function setAktif(id, nyala) {
    return chrome.storage.sync.set({ [kunci(id)]: !!nyala });
  }

  // Panggil cb(aktif) sekarang, lalu setiap kali saklar diubah dari popup
  function pantau(id, cb) {
    aktif(id).then(cb);
    chrome.storage.onChanged.addListener((ubah, area) => {
      if (area === 'sync' && kunci(id) in ubah) cb(nilai(ubah[kunci(id)].newValue, id));
    });
  }

  root.Asisten = { DAFTAR, aktif, setAktif, pantau };
})(typeof self !== 'undefined' ? self : this);
