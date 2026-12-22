// ================= DAFTAR USULAN CPCL: PARSE, FILTER LANJUTAN & LAPORAN EXCEL ================= \\
// Dipakai tombol "Unduh Usulan (Filter Lanjutan)" di halaman Daftar Usulan e-Banper.
// Tanpa DOM, bisa dites di Node. Sumber data: tabel /penyuluh/daftar-usulan/table (hanya GET).

(function (root) {
  'use strict';

  // Kolom tabel e-Banper (judul th, huruf kecil) → kunci internal
  const PETA_KOLOM = {
    'noreg': 'noreg', 'nama cpcl': 'nama', 'jenis cpcl': 'jenisCpcl', 'wilayah': 'wilayah', 'pengusul': 'pengusul',
    'sumber usulan': 'sumberUsulan', 'jenis usulan': 'jenisUsulan', 'kode eselon1': 'eselon1', 'kode eselon2': 'eselon2',
    'nama program': 'program', 'nama kegiatan': 'kegiatan', 'nama ro': 'ro', 'nama kro': 'kro', 'nama komponen': 'komponen',
    'nama skomponen': 'skomponen', 'nama subsektor': 'subsektor', 'bidang': 'bidang', 'nama komoditas': 'komoditas',
    'tahun': 'tahun', 'satuan': 'satuan', 'volume cpcl': 'volume', 'volume rancangan pusat': 'volumePusat',
    'nilai brmp': 'nilaiBrmp', 'nilai pusat': 'nilaiPusat', 'hasil penilaian (ms/tms)': 'penilaian', 'status': 'status',
    'komentar ditolak': 'komentar', 'polygon': 'polygon',
  };

  // Semua status yang dikenal e-Banper (urut alur), dengan kelompok untuk preset
  const STATUS = [
    { label: 'Draft', grup: 'draft' },
    { label: 'Submitted', grup: 'proses' },
    { label: 'Approved (Penyuluh/Dinas Provinsi)', grup: 'proses' },
    { label: 'Rejected (Penyuluh/Dinas Provinsi)', grup: 'tolak' },
    { label: 'Rejected (BRMP)', grup: 'tolak' },
    { label: 'Rejected (Direktorat Teknis)', grup: 'tolak' },
    { label: 'Verified (BRMP)', grup: 'lolos' },
    { label: 'Final', grup: 'lolos' },
  ];
  function grupStatus(s) {
    const t = String(s || '').toLowerCase();
    if (/reject|tolak/.test(t)) return 'tolak';
    if (/draft/.test(t)) return 'draft';
    if (/final|verified/.test(t)) return 'lolos';
    return 'proses';
  }

  // Dimensi filter: kunci field, label, cara ambil nilai
  const KOSONG = '(kosong / -)';
  const DIMENSI = [
    ['status', 'Status'],
    ['jenisUsulan', 'Jenis Usulan'],
    ['sumberUsulan', 'Sumber Usulan'],
    ['jenisCpcl', 'Jenis / Sumber CPCL'],
    ['kecamatan', 'Kecamatan'],
    ['desa', 'Desa'],
    ['subsektor', 'Subsektor'],
    ['ro', 'Kegiatan (RO)'],
    ['skomponen', 'Bantuan (Sub Komponen)'],
    ['komoditas', 'Komoditas'],
    ['eselon1', 'Eselon I'],
    ['penilaian', 'Hasil Penilaian (MS/TMS)'],
    ['adaPolygon', 'Polygon'],
  ].map(([kunci, label]) => ({ kunci, label }));

  const PRESET = [
    { id: 'semua', label: 'Semua status', keluar: [] },
    { id: 'tanpa-draft-tolak', label: 'Semua kecuali Draft & Rejected', keluar: ['draft', 'tolak'] },
    { id: 'lolos', label: 'Hanya Verified & Final', keluar: ['draft', 'tolak', 'proses'] },
    { id: 'final', label: 'Hanya Final', keluar: null, hanya: ['Final'] },
    { id: 'proses', label: 'Masih diproses', keluar: ['draft', 'tolak', 'lolos'] },
    { id: 'tolak', label: 'Hanya Rejected', keluar: ['draft', 'proses', 'lolos'] },
  ];

  const rapi = (s) => String(s == null ? '' : s).replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').trim();
  const isi = (s) => { const t = rapi(s).replace(/\n+/g, ' '); return t === '-' ? '' : t; };

  /** "3.496,00" → 3496 · "-" / "" → null */
  function angka(s) {
    const t = rapi(s).replace(/\s/g, '');
    if (!t || t === '-') return null;
    const n = Number(t.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  /** "Prov. LAMPUNG\nKab. WAY KANAN\nKec. Kasui\nDes. Kedaton" → {provinsi, kabupaten, kecamatan, desa} */
  function wilayah(s) {
    const w = { provinsi: '', kabupaten: '', kecamatan: '', desa: '' };
    for (const bag of rapi(s).split(/\n+/)) {
      const m = bag.match(/^(Prov|Kab|Kota|Kec|Des|Desa|Kel)\.?\s*(.*)$/i);
      if (!m) continue;
      const k = m[1].toLowerCase();
      if (k === 'prov') w.provinsi = m[2];
      else if (k === 'kab' || k === 'kota') w.kabupaten = (k === 'kota' ? 'Kota ' : '') + m[2];
      else if (k === 'kec') w.kecamatan = m[2];
      else w.desa = m[2];
    }
    return w;
  }

  /**
   * header: judul kolom tabel (teks th) · sel: teks tiap td (baris baru dipertahankan) · tautan: href "Lihat Detail"
   * → objek usulan
   */
  function barisDariSel(header, sel, tautan) {
    const r = {};
    header.forEach((h, i) => {
      const k = PETA_KOLOM[rapi(h).toLowerCase()];
      if (k) r[k] = sel[i];
    });
    const w = wilayah(r.wilayah);
    const poly = isi(r.polygon);
    const luasPoly = (poly.match(/([\d.,]+)\s*ha/i) || [])[1];
    const idRc = (String(tautan || '').match(/readiness-criteria\/(\d+)/) || [])[1] || '';
    const status = isi(r.status);
    return {
      noreg: isi(r.noreg), nama: isi(r.nama), jenisCpcl: isi(r.jenisCpcl),
      ...w,
      pengusul: isi(r.pengusul), sumberUsulan: isi(r.sumberUsulan), jenisUsulan: isi(r.jenisUsulan),
      eselon1: isi(r.eselon1), eselon2: isi(r.eselon2), program: isi(r.program), kegiatan: isi(r.kegiatan),
      ro: isi(r.ro), kro: isi(r.kro), komponen: isi(r.komponen), skomponen: isi(r.skomponen),
      subsektor: isi(r.subsektor), bidang: isi(r.bidang), komoditas: isi(r.komoditas), tahun: isi(r.tahun),
      satuan: isi(r.satuan), volume: angka(r.volume), volumePusat: angka(r.volumePusat),
      nilaiBrmp: angka(r.nilaiBrmp), nilaiPusat: angka(r.nilaiPusat), penilaian: isi(r.penilaian),
      status, grup: grupStatus(status), komentar: isi(r.komentar),
      polygon: /belum ada/i.test(poly) ? '' : poly, luasPolygon: luasPoly ? angka(luasPoly) : null,
      adaPolygon: !poly || /belum ada/i.test(poly) ? 'Belum ada polygon' : 'Ada polygon',
      idRc, tautanRc: idRc ? `https://ebanper.pertanian.go.id/penyuluh/daftar-usulan/readiness-criteria/${idRc}` : '',
    };
  }

  const nilai = (b, kunci) => (b[kunci] === '' || b[kunci] == null ? KOSONG : String(b[kunci]));

  /** f: { cari, keluar: { kunci: Set(nilai yang DIKECUALIKAN) } } · lewati: kunci dimensi yang diabaikan (untuk hitungan faset) */
  function saring(baris, f, lewati) {
    const cari = rapi(f && f.cari).toLowerCase();
    const kata = cari ? cari.split(/\s+/) : [];
    const keluar = (f && f.keluar) || {};
    return baris.filter((b) => {
      for (const d of DIMENSI) {
        if (d.kunci === lewati) continue;
        const s = keluar[d.kunci];
        if (s && s.size && s.has(nilai(b, d.kunci))) return false;
      }
      if (kata.length) {
        const teks = [b.noreg, b.nama, b.pengusul, b.desa, b.kecamatan, b.skomponen, b.ro, b.komoditas, b.komentar]
          .join(' ').toLowerCase();
        if (!kata.every((k) => teks.includes(k))) return false;
      }
      return true;
    });
  }

  /** Pilihan per dimensi + jumlah (faset: dihitung dengan filter dimensi lain tetap berlaku). */
  function opsi(baris, f, kunci) {
    const semua = new Map();
    for (const b of baris) semua.set(nilai(b, kunci), 0);
    if (kunci === 'status') for (const s of STATUS) if (!semua.has(s.label)) semua.set(s.label, 0);
    for (const b of saring(baris, f, kunci)) semua.set(nilai(b, kunci), semua.get(nilai(b, kunci)) + 1);
    const urutStatus = (v) => { const i = STATUS.findIndex((s) => s.label === v); return i < 0 ? 99 : i; };
    return [...semua].map(([v, n]) => ({ nilai: v, n }))
      .sort((a, b) => (kunci === 'status' ? urutStatus(a.nilai) - urutStatus(b.nilai)
        : a.nilai === KOSONG ? 1 : b.nilai === KOSONG ? -1 : a.nilai.localeCompare(b.nilai, 'id')));
  }

  /** Terapkan preset status → Set nilai status yang dikecualikan */
  function presetStatus(id, baris) {
    const p = PRESET.find((x) => x.id === id);
    if (!p) return new Set();
    const nilaiSemua = new Set([...STATUS.map((s) => s.label), ...baris.map((b) => nilai(b, 'status'))]);
    return new Set([...nilaiSemua].filter((v) => (p.hanya ? !p.hanya.includes(v) : p.keluar.includes(grupStatus(v)))));
  }

  // ─── Laporan Excel ─────────────────────────────────────────────────────────
  const W = { hijau: '1F7A4D', hijauTua: '165C3A', hijauMuda: 'E7F4EC', merah: 'B42318', merahMuda: 'FDECEA',
    kuning: '8A5A00', kuningMuda: 'FFF6DB', biru: '1E4E8C', biruMuda: 'E6EEF8', abu: '5B6470', abuMuda: 'F1F3F5', putih: 'FFFFFF' };
  const GAYA_GRUP = {
    lolos: { fill: W.hijauMuda, color: W.hijauTua }, tolak: { fill: W.merahMuda, color: W.merah },
    draft: { fill: W.abuMuda, color: W.abu }, proses: { fill: W.kuningMuda, color: W.kuning },
  };
  const KOLOM_XLS = [
    ['No', 5, (b, i) => i + 1], ['No Reg', 24, 'noreg'], ['Nama CPCL', 28, 'nama'], ['Jenis CPCL', 18, 'jenisCpcl'],
    ['Kecamatan', 15, 'kecamatan'], ['Desa', 18, 'desa'], ['Pengusul', 30, 'pengusul'], ['Sumber Usulan', 11, 'sumberUsulan'],
    ['Jenis Usulan', 14, 'jenisUsulan'], ['Status', 22, 'status'], ['Komentar Ditolak', 30, 'komentar'],
    ['Subsektor', 14, 'subsektor'], ['Komoditas', 14, 'komoditas'], ['Kegiatan (RO)', 30, 'ro'],
    ['Bantuan (Sub Komponen)', 38, 'skomponen'], ['Satuan', 10, 'satuan'], ['Volume CPCL', 11, 'volume'],
    ['Volume Rancangan Pusat', 12, 'volumePusat'], ['Nilai BRMP', 10, 'nilaiBrmp'], ['Nilai Pusat', 10, 'nilaiPusat'],
    ['Hasil Penilaian', 15, 'penilaian'], ['Polygon', 22, 'polygon'], ['Luas Polygon (ha)', 10, 'luasPolygon'],
    ['Eselon I', 9, 'eselon1'], ['Eselon II', 10, 'eselon2'], ['Program', 30, 'program'], ['Kegiatan', 30, 'kegiatan'],
    ['KRO', 22, 'kro'], ['Komponen', 30, 'komponen'], ['Bidang', 14, 'bidang'], ['Tahun', 7, 'tahun'],
    ['Provinsi', 11, 'provinsi'], ['Kabupaten', 13, 'kabupaten'], ['ID Readiness Criteria', 10, 'idRc'],
    ['Link Detail', 40, 'tautanRc'],
  ];

  function waktuTeks(d) {
    const t = new Date(d || Date.now());
    return `${t.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} pukul ` +
      `${String(t.getHours()).padStart(2, '0')}.${String(t.getMinutes()).padStart(2, '0')}`;
  }

  /** Ringkasan teks filter aktif, untuk judul & lembar "Filter" */
  function teksFilter(f) {
    const out = [];
    for (const d of DIMENSI) {
      const s = f && f.keluar && f.keluar[d.kunci];
      if (s && s.size) out.push([d.label, `Kecuali: ${[...s].join('; ')}`]);
    }
    if (f && rapi(f.cari)) out.push(['Kata kunci', rapi(f.cari)]);
    return out;
  }

  /** meta: { kabupaten, waktu, total } · baris: hasil saring · f: filter → [sheetUsulan, sheetRingkasan, sheetFilter] */
  function susun(meta, baris, f) {
    const N = KOLOM_XLS.length;
    const kosong = () => Array.from({ length: N }, () => null);
    const jdl = (v, s) => { const r = kosong(); r[0] = { v, s }; return r; };
    const filt = teksFilter(f);
    const rows = [
      jdl('DAFTAR USULAN CPCL e-BANPER', { bold: true, size: 15, color: W.hijauTua }),
      jdl(`${meta.kabupaten || ''}${meta.kabupaten ? ' · ' : ''}Data per ${waktuTeks(meta.waktu)} · ${baris.length} dari ${meta.total} usulan`,
        { bold: true }),
      jdl(filt.length ? `Filter: ${filt.map(([a, b]) => `${a} ${b.replace(/^Kecuali: /, '≠ ')}`).join(' | ')}` : 'Filter: semua usulan',
        { italic: true, color: W.abu }),
      KOLOM_XLS.map(([l]) => ({ v: l, s: { bold: true, fill: W.hijau, color: W.putih, border: true, wrap: true, align: 'center' } })),
    ];
    const ANGKA = new Set(['volume', 'volumePusat', 'nilaiBrmp', 'nilaiPusat', 'luasPolygon']);
    baris.forEach((b, i) => {
      rows.push(KOLOM_XLS.map(([, , k]) => {
        const v = typeof k === 'function' ? k(b, i) : b[k];
        const s = { border: true, valign: 'top' };
        if (k === 'status') Object.assign(s, GAYA_GRUP[b.grup], { bold: true });
        if (ANGKA.has(k) && typeof v === 'number') s.fmt = Number.isInteger(v) ? '#,##0' : '#,##0.00';
        if (k === 'tautanRc' && v) s.color = W.biru;
        return { v: v == null ? '' : v, s };
      }));
    });
    const lembarUsulan = {
      nama: 'Usulan', kolom: KOLOM_XLS.map(([, w]) => w), baris: rows, tinggi: { 0: 22, 3: 32 },
      bekukan: 4, filter: `A4:${root.AsistenExcel ? root.AsistenExcel.kolom(N - 1) : 'AI'}${Math.max(4, rows.length)}`,
      lanskap: true, judulCetak: '4:4',
    };

    // Ringkasan per bantuan
    const grup = new Map();
    for (const b of baris) {
      const k = `${b.skomponen || b.ro}\u0001${b.satuan}`;
      if (!grup.has(k)) grup.set(k, { bantuan: b.skomponen || b.ro, ro: b.ro, satuan: b.satuan, n: 0, vol: 0, lolos: 0, proses: 0, tolak: 0, draft: 0, volLolos: 0 });
      const g = grup.get(k);
      g.n++; g.vol += b.volume || 0; g[b.grup]++;
      if (b.grup === 'lolos') g.volLolos += b.volume || 0;
    }
    const H = (v) => ({ v, s: { bold: true, fill: W.hijau, color: W.putih, border: true, wrap: true, align: 'center' } });
    const C = (v, extra) => ({ v, s: { border: true, ...(typeof v === 'number' ? { fmt: Number.isInteger(v) ? '#,##0' : '#,##0.00' } : {}), ...extra } });
    const rr = [
      [{ v: 'RINGKASAN USULAN PER BANTUAN', s: { bold: true, size: 14, color: W.hijauTua } }],
      [{ v: `${baris.length} usulan sesuai filter · ${waktuTeks(meta.waktu)}`, s: { italic: true, color: W.abu } }],
      [],
      ['Bantuan (Sub Komponen)', 'Kegiatan (RO)', 'Satuan', 'Jumlah Usulan', 'Total Volume', 'Verified/Final', 'Volume Verified/Final',
        'Diproses', 'Rejected', 'Draft'].map(H),
    ];
    for (const g of [...grup.values()].sort((a, b) => b.n - a.n || a.bantuan.localeCompare(b.bantuan))) {
      rr.push([C(g.bantuan), C(g.ro), C(g.satuan), C(g.n), C(g.vol), C(g.lolos, { color: W.hijauTua }), C(g.volLolos),
        C(g.proses), C(g.tolak, g.tolak ? { color: W.merah } : {}), C(g.draft)]);
    }
    rr.push([], [{ v: 'PER KECAMATAN & STATUS', s: { bold: true, size: 12, color: W.hijauTua } }]);
    const sts = [...new Set(baris.map((b) => b.status))].sort((a, b) =>
      STATUS.findIndex((s) => s.label === a) - STATUS.findIndex((s) => s.label === b));
    rr.push(['Kecamatan', ...sts, 'Jumlah'].map(H));
    const kec = new Map();
    for (const b of baris) {
      const k = b.kecamatan || KOSONG;
      if (!kec.has(k)) kec.set(k, new Map());
      kec.get(k).set(b.status, (kec.get(k).get(b.status) || 0) + 1);
    }
    for (const [k, m] of [...kec].sort((a, b) => a[0].localeCompare(b[0], 'id'))) {
      rr.push([C(k), ...sts.map((s) => C(m.get(s) || 0)), C([...m.values()].reduce((x, y) => x + y, 0), { bold: true })]);
    }
    const lembarRingkas = { nama: 'Ringkasan', kolom: [42, 32, 10, 10, 12, 11, 12, 10, 10, 10, 10, 10], baris: rr, bekukan: 0 };

    const lembarFilter = {
      nama: 'Filter', kolom: [26, 90],
      baris: [
        [{ v: 'FILTER YANG DIPAKAI', s: { bold: true, size: 13, color: W.hijauTua } }],
        [C('Diunduh'), C(waktuTeks(meta.waktu))],
        [C('Wilayah'), C(meta.kabupaten || '-')],
        [C('Total usulan terbaca'), C(meta.total)],
        [C('Usulan sesuai filter'), C(baris.length)],
        ...(filt.length ? filt.map(([a, b]) => [C(a), C(b, { wrap: true })]) : [[C('Filter'), C('Tidak ada (semua usulan)')]]),
        [],
        [{ v: 'Diambil dari tabel Daftar Usulan e-Banper dengan akun penyuluh (hanya membaca). Alat bantu tidak resmi.', s: { italic: true, color: W.abu } }],
      ],
    };
    return [lembarUsulan, lembarRingkas, lembarFilter];
  }

  const api = { PETA_KOLOM, STATUS, DIMENSI, PRESET, KOSONG, grupStatus, angka, wilayah, barisDariSel, saring, opsi, presetStatus, teksFilter, susun, nilai };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EbanperUsulan = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
