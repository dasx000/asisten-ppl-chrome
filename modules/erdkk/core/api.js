// ================= AKSES e-RDKK DARI HALAMAN (SESI LOGIN PENGGUNA) ================= \\
// Baca (GET) dari API yang sama dengan tabel menu Pengajuan; data otomatis sebatas wilayah akun yang login.
// Aksi tulis hanya Hapus dan Batal, memakai endpoint & token yang sama dengan tombol bawaan menu Pengajuan.

(function (root) {
  'use strict';

  const PER_HALAMAN = 500;
  const JEDA_ULANG = [3, 8];

  class ServerSibuk extends Error {}
  class SesiHabis extends Error {
    constructor() {
      super('Sesi login e-RDKK habis. Login ulang di tab ini, lalu klik "Periksa ulang".');
    }
  }
  const tidur = (d) => new Promise((r) => setTimeout(r, d * 1000));
  const BATAS_DETIK = 45;

  /** fetch dengan batas waktu: permintaan yang menggantung dibatalkan (AbortError) supaya proses tidak macet. */
  async function fetchBatas(fetchFn, url, init = {}, detik = BATAS_DETIK) {
    if (typeof AbortController === 'undefined') return fetchFn(url, init);
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), detik * 1000);
    try {
      const r = await fetchFn(url, { ...init, signal: ac.signal });
      // isi respons juga dibaca dalam batas waktu yang sama
      const isi = typeof r.arrayBuffer === 'function' ? new Uint8Array(await r.arrayBuffer()) : new TextEncoder().encode(await r.text());
      return { ok: r.ok, status: r.status, headers: r.headers,
        arrayBuffer: async () => isi.buffer.slice(isi.byteOffset, isi.byteOffset + isi.byteLength),
        text: async () => new TextDecoder().decode(isi) };
    } finally {
      clearTimeout(t);
    }
  }
  const bukanJaringan = (e) => !(e instanceof ServerSibuk || e instanceof TypeError || (e && e.name === 'AbortError'));

  async function ambilJson(path, fetchFn = root.fetch && root.fetch.bind(root)) {
    for (let i = 0; ; i++) {
      let r;
      try {
        r = await fetchBatas(fetchFn, path, {
          credentials: 'include', cache: 'no-store',
          headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (r.status >= 500 || r.status === 429) throw new ServerSibuk(`server e-RDKK sedang sibuk (HTTP ${r.status})`);
      } catch (e) {
        if (bukanJaringan(e)) throw e;
        const pesan = e instanceof ServerSibuk ? e.message : e && e.name === 'AbortError' ? 'server e-RDKK tidak merespons' : 'koneksi ke e-RDKK terputus';
        if (i >= JEDA_ULANG.length) throw new ServerSibuk(`${pesan}, sudah dicoba ${i + 1}x. Coba lagi nanti.`);
        await tidur(JEDA_ULANG[i]);
        continue;
      }
      if (r.status === 401 || r.status === 419) throw new SesiHabis();
      const teks = await r.text();
      try {
        return JSON.parse(teks);
      } catch (e) {
        if (/<form|login|password/i.test(teks)) throw new SesiHabis();
        throw new Error(`Respons server tidak dikenali (HTTP ${r.status})`);
      }
    }
  }

  /** Semua baris pengajuan (semua status) yang bisa diakses akun, dibaca per 500 baris. */
  /** Buang baris ber-id sama (urutan server tidak stabil, halaman bisa tumpang tindih). */
  function unikPerId(data) {
    const lihat = new Set();
    return data.filter((x) => {
      const id = x && x.id != null ? String(x.id) : null;
      if (id == null) return true;
      if (lihat.has(id)) return false;
      lihat.add(id);
      return true;
    });
  }

  /**
   * Semua pengajuan. Utama: satu permintaan length=-1 (tanpa halaman), karena urutan server tidak stabil
   * untuk baris yang dibuat bersamaan: membaca per halaman bisa memunculkan baris yang sama dua kali
   * (terlihat seperti duplikat) dan melewatkan baris lain. Cadangan: per halaman + buang id ganda.
   * Hasil diberi properti `kurang` = recordsTotal − jumlah baris unik (0 bila lengkap).
   */
  async function semuaPengajuan(opsi = {}) {
    const fetchFn = opsi.fetch;
    const lapor = opsi.onProgres || (() => {});
    let hasil = null, total = 0;
    try {
      const j = await ambilJson('/api/pengajuan?draw=1&start=0&length=-1', fetchFn);
      const data = Array.isArray(j) ? j : j.data || [];
      total = Number(j.recordsTotal || j.recordsFiltered || data.length);
      if (data.length >= total) hasil = unikPerId(data);
    } catch (e) {
      if (e instanceof SesiHabis) throw e;
    }
    if (!hasil || hasil.length < total) {
      const kumpul = [];
      for (let start = 0; ; start += PER_HALAMAN) {
        const j = await ambilJson(`/api/pengajuan?draw=1&start=${start}&length=${PER_HALAMAN}`, fetchFn);
        const data = Array.isArray(j) ? j : j.data || [];
        kumpul.push(...data);
        total = Number(j.recordsTotal || j.recordsFiltered || kumpul.length);
        lapor(kumpul.length, total);
        if (!data.length || data.length < PER_HALAMAN || kumpul.length >= total) break;
      }
      const unik = unikPerId(kumpul);
      hasil = !hasil || unik.length > hasil.length ? unik : hasil;
    }
    lapor(hasil.length, total || hasil.length);
    hasil.kurang = Math.max(0, total - hasil.length);
    return hasil;
  }

  const KODE_DESA = /^\d{10}$/;

  /** Ambil kode desa → nama dari data JSON (objek atau larik ala DataTables). */
  function desaDariJson(j) {
    const peta = new Map();
    const daftar = Array.isArray(j) ? j : j && (j.data || j.aaData || j.result) || [];
    for (const x of daftar) {
      if (!x || typeof x !== 'object') continue;
      const kode = String(x.sub_district_code || x.kode_desa || '');
      const nama = x.sub_district || x.sub_district_name || x.nama_desa || x.desa;
      if (KODE_DESA.test(kode) && nama) peta.set(kode, String(nama).trim());
    }
    return peta;
  }

  /**
   * Nama desa: utama dari /api/wilayah (sumber tabel Master Data → Wilayah, berisi semua desa wilayah akun);
   * cadangan /api/areas-sub-district per kecamatan (hanya sebagian desa) untuk kode yang belum bernama.
   * kodeKecamatan: daftar kode kecamatan · opsi.desa: kode desa yang dibutuhkan. Return Map kode → nama.
   */
  async function namaDesa(kodeKecamatan, opsi = {}) {
    let peta = new Map();
    try {
      peta = desaDariJson(await ambilJson('/api/wilayah?draw=1&start=0&length=-1', opsi.fetch));
    } catch (e) {
      if (e instanceof SesiHabis) throw e;
    }
    const kurang = (opsi.desa || []).filter((k) => k && !peta.has(k));
    if (peta.size && opsi.desa && !kurang.length) return peta;
    for (const kode of [...new Set(kodeKecamatan)].filter(Boolean)) {
      try {
        const j = await ambilJson(`/api/areas-sub-district?district_code=${encodeURIComponent(kode)}`, opsi.fetch);
        for (const [k, v] of desaDariJson(j)) if (!peta.has(k)) peta.set(k, v);
      } catch (e) {
        if (e instanceof SesiHabis) throw e;
      }
    }
    return peta;
  }

  /**
   * Semua desa wilayah akun dari /api/wilayah (Master Data → Wilayah), lengkap dengan kecamatan & kabupaten.
   * Return [{ kode, nama, kodeKecamatan, kecamatan, kabupaten }]. Tahun data wilayah terbaru yang dipakai bila ada beberapa.
   */
  async function wilayah(opsi = {}) {
    const j = await ambilJson('/api/wilayah?draw=1&start=0&length=-1', opsi.fetch);
    const daftar = Array.isArray(j) ? j : (j && (j.data || j.aaData)) || [];
    const peta = new Map();
    for (const x of daftar) {
      if (!x || typeof x !== 'object') continue;
      const kode = String(x.sub_district_code || '');
      if (!KODE_DESA.test(kode) || !x.sub_district) continue;
      const lama = peta.get(kode);
      if (lama && Number(lama.thn || 0) > Number(x.thn || 0)) continue;
      peta.set(kode, { kode, nama: String(x.sub_district).trim(), kodeKecamatan: String(x.district_code || kode.slice(0, 6)),
        kecamatan: String(x.district || '').trim(), kabupaten: String(x.city || '').trim(), thn: x.thn });
    }
    return [...peta.values()].map(({ thn, ...w }) => w);
  }

  /** Master Kelompok Tani wilayah akun (sumber menu Master Data → Kelompok Tani). */
  async function semuaPoktan(opsi = {}) {
    const j = await ambilJson('/api/poktan?draw=1&start=0&length=-1', opsi.fetch);
    return Array.isArray(j) ? j : j.data || [];
  }

  /** Token CSRF halaman e-RDKK (meta csrf-token), sama seperti yang dipakai tombol Hapus bawaan. */
  function tokenHalaman(doc = root.document) {
    const m = doc && doc.querySelector('meta[name="csrf-token"]');
    return (m && m.getAttribute('content')) || '';
  }

  /** POST aksi ke e-RDKK (form-urlencoded + X-CSRF-TOKEN), tidak diulang otomatis supaya tidak ada aksi ganda. */
  async function kirimAksi(path, data, label, opsi = {}) {
    const fetchFn = opsi.fetch || (root.fetch && root.fetch.bind(root));
    const token = opsi.token != null ? opsi.token : tokenHalaman();
    if (!token) throw new Error('Token keamanan halaman tidak ditemukan. Muat ulang halaman e-RDKK lalu coba lagi.');
    let r;
    try {
      r = await fetchFn(path, {
        method: 'POST', credentials: 'include', cache: 'no-store', body: new URLSearchParams(data),
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token,
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      });
    } catch (e) {
      throw new ServerSibuk(`koneksi ke e-RDKK terputus saat ${label}. Periksa ulang untuk memastikan hasilnya.`);
    }
    if (r.status === 401 || r.status === 419) throw new SesiHabis();
    const teks = await r.text();
    if (r.status >= 400) {
      let pesan = '';
      try { const j = JSON.parse(teks); pesan = j.message || j.error || ''; } catch (e) { /* bukan JSON */ }
      throw new Error(`e-RDKK menolak ${label} (HTTP ${r.status})${pesan ? `: ${pesan}` : ''}`);
    }
    try {
      const j = JSON.parse(teks);
      if (j && (j.success === false || j.status === false || j.status === 'error')) throw new Error(j.message || `e-RDKK menolak ${label}`);
      return j;
    } catch (e) {
      if (e instanceof SyntaxError) {
        if (/<form|login|password/i.test(teks)) throw new SesiHabis();
        return {};
      }
      throw e;
    }
  }

  /** Hapus satu pengajuan, sama dengan tombol Hapus di menu Pengajuan. */
  const hapus = (id, opsi) => kirimAksi('/api/delete-pengajuan',
    { id: String(id), sub_district_code: '', kelompokTani: '', statusPengajuan: '' }, 'penghapusan', opsi);

  /** Batalkan pengiriman ke Korluh, sama dengan tombol Batal di menu Pengajuan (hanya status 2). */
  const batal = (id, opsi) => kirimAksi('/api/batal-pengajuan',
    { id: String(id), sub_district_code: '', kelompokTani: '' }, 'pembatalan', opsi);

  const api = { ServerSibuk, SesiHabis, ambilJson, fetchBatas, unikPerId, semuaPengajuan, semuaPoktan, namaDesa, wilayah, desaDariJson, tokenHalaman, hapus, batal, PER_HALAMAN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ErdkkApi = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
