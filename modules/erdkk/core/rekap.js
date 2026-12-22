// ================= REKAP LUAS LAHAN e-RDKK PER KAMPUNG → POKTAN → KOMODITAS ================= \\
// Luas per tahun = luas LAHAN, dihitung sekali per baris per komoditas (PT tidak dijumlah; bila luas antar PT
// berbeda diambil yang terbesar). Luas tanam = jumlah luas PT1+PT2+PT3 (lahan × berapa kali ditanam).
// Pupuk per tahun = jumlah PT1–PT3 untuk komoditas itu.
// Data dihitung apa adanya (salinan dobel ikut terhitung). Tanpa DOM, bisa dites di Node.

(function (root) {
  'use strict';

  const PUPUK_REKAP = [['urea', 'Urea'], ['npk', 'NPK'], ['npk_formula', 'NPK Formula'], ['organic', 'Organik']];
  const bulat = (n) => Math.round(n * 1000) / 1000; // hindari 0.1+0.2 = 0.30000000000000004

  /** Satu baris pengajuan → [{ komoditas, luas, pupuk }] (satu entri per komoditas yang ditanam). */
  function perKomoditas(b) {
    const peta = new Map();
    for (const m of b.mt) {
      if (!m.komoditas) continue;
      const k = m.komoditas.toUpperCase();
      if (!peta.has(k)) peta.set(k, { komoditas: k, luas: 0, luasTanam: 0, pupuk: Object.fromEntries(PUPUK_REKAP.map(([p]) => [p, 0])) });
      const x = peta.get(k);
      x.luas = Math.max(x.luas, m.luas || 0);
      x.luasTanam = bulat(x.luasTanam + (m.luas || 0));
      for (const [p] of PUPUK_REKAP) x.pupuk[p] += m.pupuk[p] || 0;
    }
    return [...peta.values()];
  }

  /**
   * Saring baris: { desa, poktan, status, komoditas } — status: '' (aktif: kecuali ditolak/batal/Not Valid), 'semua',
   * atau id status. komoditas: baris yang menanam komoditas itu di salah satu PT (hitungannya disaring lagi di rekap()).
   */
  function saringBaris(baris, f = {}) {
    return baris.filter((b) => {
      if (f.status === 'semua') { /* semua */ } else if (f.status) { if (String(b.statusId) !== String(f.status)) return false; } else if (b.dikecualikan) return false;
      if (f.desa && b.desa !== f.desa) return false;
      if (f.poktan && b.poktanId !== f.poktan) return false;
      if (f.komoditas && !b.mt.some((m) => m.komoditas.toUpperCase() === f.komoditas)) return false;
      return true;
    });
  }

  const kosong = () => ({ petani: 0, luas: 0, luasTanam: 0, pupuk: Object.fromEntries(PUPUK_REKAP.map(([p]) => [p, 0])) });
  function tambah(t, x) {
    t.petani += 1;
    t.luas = bulat(t.luas + x.luas);
    t.luasTanam = bulat(t.luasTanam + x.luasTanam);
    for (const [p] of PUPUK_REKAP) t.pupuk[p] = bulat(t.pupuk[p] + x.pupuk[p]);
  }

  /**
   * Rekap bertingkat. namaDesa: Map kode → nama.
   * Return { desa: [{ kode, nama, total, poktan: [{ id, nama, total, komoditas: [{ komoditas, ...total }] }] }],
   *          total, perKomoditas: [{ komoditas, ...total }], jumlahBaris }
   */
  function rekap(baris, namaDesa = new Map(), komoditas = '') {
    const desa = new Map();
    const total = kosong();
    const perKom = new Map();
    for (const b of baris) {
      for (const x of perKomoditas(b)) {
        if (komoditas && x.komoditas !== komoditas) continue; // baris campuran: hanya komoditas yang dipilih
        if (!desa.has(b.desa)) desa.set(b.desa, { kode: b.desa, nama: namaDesa.get(b.desa) || `Desa ${b.desa}`, total: kosong(), poktan: new Map() });
        const d = desa.get(b.desa);
        if (!d.poktan.has(b.poktanId)) d.poktan.set(b.poktanId, { id: b.poktanId, nama: b.poktan || `Poktan ${b.poktanId}`, total: kosong(), komoditas: new Map() });
        const p = d.poktan.get(b.poktanId);
        if (!p.komoditas.has(x.komoditas)) p.komoditas.set(x.komoditas, { komoditas: x.komoditas, ...kosong() });
        if (!perKom.has(x.komoditas)) perKom.set(x.komoditas, { komoditas: x.komoditas, ...kosong() });
        for (const t of [p.komoditas.get(x.komoditas), p.total, d.total, total, perKom.get(x.komoditas)]) tambah(t, x);
      }
    }
    const urut = (a, b) => a.nama.localeCompare(b.nama);
    return {
      desa: [...desa.values()].sort(urut).map((d) => ({
        ...d,
        poktan: [...d.poktan.values()].sort(urut).map((p) => ({
          ...p, komoditas: [...p.komoditas.values()].sort((a, b) => a.komoditas.localeCompare(b.komoditas)),
        })),
      })),
      total,
      perKomoditas: [...perKom.values()].sort((a, b) => b.luas - a.luas || a.komoditas.localeCompare(b.komoditas)),
      jumlahBaris: baris.length,
    };
  }

  /** Pilihan filter dari data: desa, poktan (opsional dalam desa tertentu), status. */
  function pilihan(baris, namaDesa = new Map(), desaTerpilih = '') {
    const desa = new Map(), poktan = new Map(), status = new Map(), komoditas = new Set();
    for (const b of baris) {
      for (const m of b.mt) if (m.komoditas) komoditas.add(m.komoditas.toUpperCase());
      if (b.desa) desa.set(b.desa, namaDesa.get(b.desa) || `Desa ${b.desa}`);
      if (b.poktanId && (!desaTerpilih || b.desa === desaTerpilih)) poktan.set(b.poktanId, b.poktan || `Poktan ${b.poktanId}`);
      status.set(String(b.statusId), b.status);
    }
    const daftar = (m) => [...m].map(([id, nama]) => ({ id, nama })).sort((a, b) => a.nama.localeCompare(b.nama));
    return { desa: daftar(desa), poktan: daftar(poktan), komoditas: [...komoditas].sort().map((k) => ({ id: k, nama: k })), status: [...status].map(([id, nama]) => ({ id, nama })).sort((a, b) => a.id - b.id) };
  }

  // ─── Rekap rencana kebutuhan pupuk bersubsidi: komoditas → desa ───────────
  // Jenis pupuk DINAMIS: semua kunci pupuk yang ada di data (dari kolom API mt<n>_<kunci>). Label resmi dipakai bila
  // dikenal, selain itu dibuat dari nama kolom (pupuk_hayati → PUPUK HAYATI). Kolom yang ditampilkan: pupuk utama
  // (UREA, NPK, NPK FK, ZA, ORGANIK, sama dengan rekap kabupaten & laporan e-RDKK) bila kolomnya ada di data,
  // ditambah pupuk lain yang ada isinya. Luas = luas tanam (PT1+PT2+PT3), pupuk = jumlah PT1–PT3 (kg).
  // Dihitung dua: BARIS (jumlah pengajuan) dan NIK (petani unik). NIK tidak bisa dijumlah antar desa/komoditas.
  const LABEL_PUPUK = { urea: 'UREA', npk: 'NPK', npk_formula: 'NPK FK', za: 'ZA', organic: 'ORGANIK', sp36: 'SP-36', poc: 'POC' };
  const PUPUK_UTAMA = ['urea', 'npk', 'npk_formula', 'za', 'organic'];
  const URUT_PUPUK = ['urea', 'npk', 'npk_formula', 'za', 'organic', 'sp36', 'poc'];
  const URUT_SUBSEKTOR = ['TANAMAN PANGAN', 'HORTIKULTURA', 'PERKEBUNAN'];
  const labelPupuk = (k) => LABEL_PUPUK[k] || String(k).replace(/_/g, ' ').toUpperCase();
  const kosongP = () => ({ baris: 0, nik: new Set(), luasTanam: 0, pupuk: {} });

  /** Satu baris → [{ komoditas, luasTanam, pupuk }] memakai semua kunci pupuk yang ada di baris itu. */
  function perKomoditasPupuk(b) {
    const peta = new Map();
    for (const m of b.mt) {
      if (!m.komoditas) continue;
      const k = m.komoditas.toUpperCase();
      if (!peta.has(k)) peta.set(k, { komoditas: k, luasTanam: 0, pupuk: {} });
      const x = peta.get(k);
      x.luasTanam = bulat(x.luasTanam + (m.luas || 0));
      for (const [p, v] of Object.entries(m.pupuk || {})) x.pupuk[p] = bulat((x.pupuk[p] || 0) + (v || 0));
    }
    return [...peta.values()];
  }

  /**
   * baris: hasil saringBaris · daftarDesa: [{ kode, nama }] semua desa wilayah (desa tanpa data tetap tampil 0)
   * namaDesa: Map kode → nama (cadangan) · komoditas: '' semua, atau satu komoditas.
   * Return { kolom: [[kunci, label]], komoditas: [{ komoditas, subsektor, total, desa: [{ kode, nama, ...total }] }],
   *          total, tanpaDobel: { baris, nik }, jumlahBaris }
   * total/desa: { baris, nik, luasTanam, pupuk } — nik = jumlah NIK unik (bukan jumlah dari baris di atasnya).
   */
  function rekapPupuk(baris, daftarDesa = [], namaDesa = new Map(), komoditas = '') {
    const desaPeta = new Map(daftarDesa.map((d) => [d.kode, d.nama]));
    for (const b of baris) if (b.desa && !desaPeta.has(b.desa)) desaPeta.set(b.desa, namaDesa.get(b.desa) || `Desa ${b.desa}`);
    const desaUrut = [...desaPeta].map(([kode, nama]) => ({ kode, nama })).sort((a, b) => a.kode.localeCompare(b.kode));
    const kom = new Map();
    const total = kosongP();
    const unikBaris = new Set(), unikNik = new Set();
    const kunciAda = new Set();
    const tambahP = (t, x, b) => {
      t.baris += 1;
      t.nik.add(b.nik || `#${b.id}`);
      t.luasTanam = bulat(t.luasTanam + x.luasTanam);
      for (const [p, v] of Object.entries(x.pupuk)) t.pupuk[p] = bulat((t.pupuk[p] || 0) + v);
    };
    for (const b of baris) {
      for (const m of b.mt) for (const p of Object.keys(m.pupuk || {})) kunciAda.add(p);
      for (const x of perKomoditasPupuk(b)) {
        if (komoditas && x.komoditas !== komoditas) continue;
        if (!kom.has(x.komoditas)) kom.set(x.komoditas, { komoditas: x.komoditas, subsektor: (b.subsektor || '').toUpperCase(), total: kosongP(), desa: new Map() });
        const k = kom.get(x.komoditas);
        if (!k.desa.has(b.desa)) k.desa.set(b.desa, kosongP());
        for (const t of [k.desa.get(b.desa), k.total, total]) tambahP(t, x, b);
        unikBaris.add(b.id != null ? String(b.id) : b);
        unikNik.add(b.nik || `#${b.id}`);
      }
    }
    const jadi = (t) => ({ ...t, nik: t.nik.size });
    const urutP = (a, b) => {
      const ia = URUT_PUPUK.indexOf(a), ib = URUT_PUPUK.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    };
    const kolom = [...kunciAda]
      .filter((p) => PUPUK_UTAMA.includes(p) || (total.pupuk[p] || 0) > 0)
      .sort(urutP)
      .map((p) => [p, labelPupuk(p)]);
    const posisi = (s) => { const i = URUT_SUBSEKTOR.indexOf(s); return i < 0 ? URUT_SUBSEKTOR.length : i; };
    const daftar = [...kom.values()]
      .sort((a, b) => posisi(a.subsektor) - posisi(b.subsektor) || b.total.luasTanam - a.total.luasTanam || a.komoditas.localeCompare(b.komoditas))
      .map((k) => ({ ...k, total: jadi(k.total), desa: desaUrut.map((d) => ({ ...d, ...jadi(k.desa.get(d.kode) || kosongP()) })) }));
    return { kolom, komoditas: daftar, total: jadi(total), tanpaDobel: { baris: unikBaris.size, nik: unikNik.size }, jumlahBaris: baris.length };
  }

  const api = { PUPUK_REKAP, PUPUK_UTAMA, labelPupuk, perKomoditas, perKomoditasPupuk, saringBaris, rekap, rekapPupuk, pilihan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ErdkkRekap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
