// ================= CARI PETANI: CARI NAMA ANGGOTA DI SEMUA POKTAN KECAMATAN + FILTER KAMPUNG ================= \\
// Dipakai content/caripetani.js di halaman List Kelompok Tani. Tanpa DOM global & tanpa jaringan langsung
// (fungsi ambil HTML disuntikkan) supaya bisa dites di Node.
// Sumber data: halaman daftar anggota tiap poktan (listpoktananggota?ip=…), sama dengan link "Tambah Anggota".

(function (root) {
  'use strict';

  const rapi = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  /** Bentuk pembanding: huruf besar, tanpa tanda baca/aksen, spasi tunggal. "Siti  Nur'aini" → "SITI NURAINI" */
  function normal(s) {
    return rapi(String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/['’`.]/g, '').replace(/[^0-9A-Za-z]+/g, ' ')).toUpperCase();
  }

  /** Cari indeks kolom dari judul tabel; cadangan = susunan tabel SIMLUH (No, Aksi, Nama, NIK, …, No HP di kolom 8). */
  function indeksKolom(tabel) {
    const kol = { nama: 2, nik: 3, hp: 7 };
    const judul = [...tabel.querySelectorAll('thead th, thead td')].map((th) => normal(th.textContent));
    if (!judul.length) return kol;
    const cari = (uji) => judul.findIndex(uji);
    const n = cari((j) => j === 'NAMA' || j === 'NAMA ANGGOTA' || j === 'NAMA PETANI' || j === 'NAMA LENGKAP');
    const k = cari((j) => j === 'NIK' || j.startsWith('NIK '));
    const h = cari((j) => /\b(HP|NO HP|TELP|TELEPON|HANDPHONE)\b/.test(j));
    if (n >= 0) kol.nama = n;
    if (k >= 0) kol.nik = k;
    if (h >= 0) kol.hp = h;
    return kol;
  }

  /** Urai halaman daftar anggota poktan → [{ nama, nik, hp }] */
  function uraiAnggota(doc) {
    const tabel = doc.getElementById('tbllistanggota') || doc.querySelector('table');
    if (!tabel) return [];
    const kol = indeksKolom(tabel);
    const hasil = [];
    for (const tr of tabel.querySelectorAll('tbody tr')) {
      const td = tr.querySelectorAll('td');
      if (td.length <= Math.max(kol.nama, kol.nik)) continue;
      const nama = rapi(td[kol.nama].textContent);
      if (!nama || /tidak ada data|no data/i.test(nama)) continue;
      hasil.push({ nama, nik: rapi(td[kol.nik].textContent), hp: td[kol.hp] ? rapi(td[kol.hp].textContent) : '' });
    }
    return hasil;
  }

  /**
   * Cocokkan kueri ke daftar anggota yang sudah dimuat.
   * - Kueri angka (≥ 4 digit) → dicari di NIK & No HP.
   * - Kueri huruf → semua kata harus muncul di nama (urutan bebas, boleh potongan kata: "sit nur" cocok "SITI NURAINI").
   * desa = '' untuk semua kampung. Return baris urut: diawali kueri dulu, lalu abjad.
   */
  function cari(data, kueri, desa = '') {
    const q = normal(kueri);
    if (!q) return [];
    const digit = q.replace(/\s/g, '');
    const modeAngka = /^\d{4,}$/.test(digit);
    const kata = q.split(' ');
    const out = [];
    for (const a of data) {
      if (desa && a.desa !== desa) continue;
      let skor;
      if (modeAngka) {
        if (!a.nik.includes(digit) && !String(a.hp).replace(/\D/g, '').includes(digit)) continue;
        skor = a.nik.startsWith(digit) ? 0 : 1;
      } else {
        const n = a.kunci || normal(a.nama);
        if (!kata.every((k) => n.includes(k))) continue;
        const per = n.split(' ');
        skor = n.startsWith(q) ? 0 : kata.every((k) => per.some((p) => p.startsWith(k))) ? 1 : 2;
      }
      out.push({ a, skor });
    }
    out.sort((x, y) => x.skor - y.skor || x.a.nama.localeCompare(y.a.nama, 'id', { sensitivity: 'base' }) || x.a.poktan.localeCompare(y.a.poktan, 'id'));
    return out.map((x) => x.a);
  }

  /** Nama yang sama tercatat di lebih dari satu poktan (NIK sama) → { nik: jumlahPoktan } untuk penanda. */
  function hitungNik(data) {
    const m = {};
    for (const a of data) if (/^\d{16}$/.test(a.nik)) m[a.nik] = (m[a.nik] || 0) + 1;
    return m;
  }

  /** Antrian dengan n pekerja paralel; berhenti ambil tugas baru saat henti() true. */
  async function kolam(tugas, n, kerja, henti = () => false) {
    let i = 0;
    await Promise.all(Array.from({ length: Math.max(1, Math.min(n, tugas.length)) }, async () => {
      while (i < tugas.length && !henti()) await kerja(tugas[i++]);
    }));
  }

  /**
   * Muat anggota semua poktan yang belum ada di cache. ambilDoc(url) → Promise<Document>.
   * cache: Map ip → [{ nama, nik, hp, poktan, desa, url, kunci }] (diisi langsung, jadi hasil bisa ditampilkan sambil jalan).
   * Return { gagal: [{ poktan, pesan }] }
   */
  async function muat({ poktan, cache, ambilDoc, paralel = 3, onProgres = () => {}, henti = () => false, galatFatal = () => false }) {
    const tugas = poktan.filter((p) => !cache.has(p.ip));
    const p = { selesai: 0, total: tugas.length };
    const gagal = [];
    let fatal = null;
    onProgres({ ...p });
    await kolam(tugas, paralel, async (pk) => {
      try {
        const doc = await ambilDoc(pk.url);
        cache.set(pk.ip, uraiAnggota(doc).map((a) => ({ ...a, poktan: pk.nama, idPoktan: pk.id, desa: pk.desa, url: pk.url, kunci: normal(a.nama) })));
      } catch (e) {
        if (galatFatal(e)) { fatal = fatal || e; return; }
        gagal.push({ poktan: pk.nama, pesan: e.message });
      }
      p.selesai++;
      onProgres({ ...p });
    }, () => henti() || !!fatal);
    if (fatal) throw fatal;
    return { gagal };
  }

  /** Gabungkan isi cache jadi satu daftar (hanya poktan yang diminta). */
  function gabung(cache, poktan) {
    const out = [];
    for (const p of poktan) for (const a of cache.get(p.ip) || []) out.push(a);
    return out;
  }

  const api = { normal, uraiAnggota, cari, hitungNik, kolam, muat, gabung };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SimluhCariPetani = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
