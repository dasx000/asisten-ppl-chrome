// ================= SSCASN: FILTER, CSV, EXCEL & PDF DAFTAR FORMASI ================= \\
// Dipakai tombol "Unduh Formasi" di sscasn.bkn.go.id/daftar-formasi. Situs aslinya tidak bisa mengunduh
// formasi yang sudah difilter, jadi data diambil dari API publik yang sama (/portal/api/spf), lalu difilter
// di browser. Kolom "persyaratan" sengaja dibuang. Tanpa DOM, bisa dites di Node.

(function (root) {
  'use strict';

  const API_FORMASI = 'https://api-rekrutmen.bkn.go.id/portal/api/spf';
  const KOSONG = '(kosong / -)';

  const rapi = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const norm = (s) => rapi(s).toLowerCase();
  /** Buang tag HTML & entitas umum (jobdesc kadang berupa HTML) */
  function teksPolos(s) {
    return rapi(String(s == null ? '' : s)
      .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
  }
  const angka = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const yaTidak = (v) => (v == null || v === '' ? '' : (v === true || Number(v) === 1 || /^(ya|y|true)$/i.test(String(v)) ? 'Ya' : 'Tidak'));

  /** Satu baris API → objek ringkas (tanpa persyaratan) */
  function ringkas(d) {
    return {
      id: rapi(d.id), eventId: rapi(d.event_id), rekrutmenId: rapi(d.rekrutmen_id),
      seleksi: rapi(d.nama_event), instansi: rapi(d.instansi), pengadaan: rapi(d.jenis_pengadaan),
      jenisFormasi: rapi(d.jenis_formasi), periode: d.periode == null ? '' : String(d.periode),
      kodeJabatan: rapi(d.jabatan_kode), jabatan: rapi(d.nama_jabatan),
      grupPendidikan: rapi(d.group_pendidikan), pendidikan: rapi(d.nama_pendidikan), lokasi: rapi(d.lokasi_formasi),
      kebutuhan: angka(d.jumlah), usiaMin: angka(d.usia_min), usiaMax: angka(d.usia_max),
      gajiMin: angka(d.penghasilan_min), gajiMax: angka(d.penghasilan_max),
      disabilitas: yaTidak(d.is_disabilitas), butuhStr: yaTidak(d.is_butuh_str), jobdesc: teksPolos(d.jobdesc),
    };
  }

  /** Respons API {data:[...]} atau array → baris ringkas */
  function dariApi(json) {
    const arr = Array.isArray(json) ? json : json && Array.isArray(json.data) ? json.data : null;
    if (!arr) throw new Error('Format data formasi dari API tidak dikenal');
    return arr.map(ringkas);
  }

  const DIMENSI = [
    ['seleksi', 'Seleksi / Event'],
    ['pengadaan', 'Jenis Pengadaan'],
    ['periode', 'Periode'],
    ['jenisFormasi', 'Jenis Formasi'],
    ['instansi', 'Instansi'],
    ['lokasi', 'Lokasi Formasi'],
    ['jabatan', 'Nama Jabatan'],
    ['disabilitas', 'Formasi Disabilitas'],
  ].map(([kunci, label]) => ({ kunci, label }));

  const nilai = (b, k) => (b[k] === '' || b[k] == null ? KOSONG : String(b[k]));

  /** Daftar pendidikan dalam satu formasi ("S-1 A, S-1 B" / "A | B" / baris baru) */
  const pecahPendidikan = (s) => String(s || '').split(/\s*(?:\||;|\n)\s*/).map(rapi).filter(Boolean);

  /** Frasa harus ada di SATU nama prodi (bukan kata-kata yang tersebar di prodi berbeda). Spasi/tanda hubung dilonggarkan. */
  const rapatkan = (s) => norm(s).replace(/[\s-]+/g, ' ');
  function cocokPendidikan(b, frasa, persis) {
    const q = rapatkan(frasa);
    return [...pecahPendidikan(b.pendidikan), ...pecahPendidikan(b.grupPendidikan)]
      .some((d) => (persis ? rapatkan(d) === q : rapatkan(d).includes(q)));
  }

  /**
   * f: { cari, pendidikan, keluar: { kunci: Set(nilai DIKECUALIKAN) } }
   * lewati: kunci dimensi yang diabaikan (hitungan faset)
   */
  function saring(baris, f, lewati) {
    const kata = norm(f && f.cari).split(' ').filter(Boolean);
    const pend = norm(f && f.pendidikan);
    const keluar = (f && f.keluar) || {};
    return baris.filter((b) => {
      for (const d of DIMENSI) {
        if (d.kunci === lewati) continue;
        const s = keluar[d.kunci];
        if (s && s.size && s.has(nilai(b, d.kunci))) return false;
      }
      if (pend && !cocokPendidikan(b, pend, f.pendidikanPersis && rapatkan(f.pendidikan) === rapatkan(f.pendidikanPersis))) return false;
      if (kata.length) {
        const t = [b.jabatan, b.kodeJabatan, b.instansi, b.lokasi, b.pendidikan, b.jenisFormasi, b.pengadaan].join(' ').toLowerCase();
        if (!kata.every((k) => t.includes(k))) return false;
      }
      return true;
    });
  }

  /** Pilihan per dimensi + jumlah formasi (faset) */
  function opsi(baris, f, kunci) {
    const semua = new Map();
    for (const b of baris) semua.set(nilai(b, kunci), 0);
    for (const b of saring(baris, f, kunci)) semua.set(nilai(b, kunci), semua.get(nilai(b, kunci)) + 1);
    return [...semua].map(([v, n]) => ({ nilai: v, n }))
      // Terbanyak dulu (hitungan sesuai filter lain), seri → A-Z; "(kosong)" selalu paling bawah
      .sort((a, b) => (a.nilai === KOSONG) - (b.nilai === KOSONG) || b.n - a.n || a.nilai.localeCompare(b.nilai, 'id', { numeric: true }));
  }

  /** Set "semua kecuali nilai ini" untuk dimensi kunci */
  function hanya(baris, kunci, dipilih) {
    const pilih = new Set([].concat(dipilih).map(String));
    return new Set(baris.map((b) => nilai(b, kunci)).filter((v) => !pilih.has(v)));
  }

  /**
   * Cocokkan filter yang terbaca dari halaman SSCASN ke filter panel.
   * bacaan: { event: [teks/id], subevent: [teks/id], lokasi, jenisFormasi, jabatan, pendidikan }
   * → { f, terbaca: [[label, nilai]], tidakCocok: [label] }
   */
  function dariHalaman(baris, bacaan) {
    const f = { cari: '', pendidikan: '', keluar: {} };
    const terbaca = [], tidakCocok = [];
    const cocok = (kunci, teks) => {
      const t = norm(teks);
      if (!t) return null;
      const vals = [...new Set(baris.map((b) => b[kunci]).filter(Boolean))];
      return vals.find((v) => norm(v) === t) || null;
    };
    const pasang = (kunci, v) => { f.keluar[kunci] = hanya(baris, kunci, v); terbaca.push([DIMENSI.find((d) => d.kunci === kunci).label, v]); };

    // Event: bisa berupa event_id (dari penyimpanan halaman) atau teks tab aktif
    for (const x of [].concat(bacaan.event || []).filter(Boolean)) {
      const t = norm(x);
      const b = baris.find((r) => norm(r.eventId) === t) || baris.find((r) => norm(r.seleksi) === t)
        || (t.length > 6 && baris.find((r) => t.includes(norm(r.seleksi))));
      if (b) { pasang('seleksi', b.seleksi); break; }
    }
    // Tab seleksi tidak terbaca → cocokkan "Total N formasi" di halaman dengan jumlah per seleksi (lalu seleksi + pengadaan)
    if (!f.keluar.seleksi && bacaan.totalHalaman) {
      const n = Number(bacaan.totalHalaman);
      const hitung = (fn) => { const m = new Map(); for (const b of baris) { const k = fn(b); m.set(k, (m.get(k) || 0) + 1); } return m; };
      const perSel = [...hitung((b) => b.seleksi)].filter(([, c]) => c === n);
      if (perSel.length === 1) pasang('seleksi', perSel[0][0]);
      else {
        const perDua = [...hitung((b) => `${b.seleksi}\u0001${b.pengadaan}`)].filter(([, c]) => c === n);
        if (perDua.length === 1) {
          const [sel, peng] = perDua[0][0].split('\u0001');
          pasang('seleksi', sel);
          pasang('pengadaan', peng);
        }
      }
    }
    // Sub-event: cari di dimensi mana teks/id itu ada (setelah event dipilih)
    const dalamEvent = f.keluar.seleksi ? saring(baris, f) : baris;
    for (const x of [].concat(bacaan.subevent || []).filter(Boolean)) {
      const t = norm(x);
      const r = dalamEvent.find((b) => norm(b.rekrutmenId) === t);
      if (r) { pasang('pengadaan', r.pengadaan); break; }
      const kunci = ['pengadaan', 'periode', 'jenisFormasi'].find((k) => dalamEvent.some((b) => norm(b[k]) === t || norm(`periode ${b[k]}`) === t));
      if (kunci) { pasang(kunci, dalamEvent.find((b) => norm(b[kunci]) === t || norm(`periode ${b[kunci]}`) === t)[kunci]); break; }
    }
    for (const [kunci, teks] of [['lokasi', bacaan.lokasi], ['jenisFormasi', bacaan.jenisFormasi], ['jabatan', bacaan.jabatan]]) {
      if (!rapi(teks)) continue;
      const v = cocok(kunci, teks);
      if (v) pasang(kunci, v);
      else tidakCocok.push(`${DIMENSI.find((d) => d.kunci === kunci).label}: ${rapi(teks)}`);
    }
    if (rapi(bacaan.pendidikan)) {
      f.pendidikan = rapi(bacaan.pendidikan);
      f.pendidikanPersis = f.pendidikan; // dari dropdown situs → nama prodi persis
      terbaca.push(['Pendidikan', f.pendidikan]);
    }
    return { f, terbaca, tidakCocok };
  }

  /** Ringkasan teks filter aktif */
  function teksFilter(f, baris) {
    const out = [];
    for (const d of DIMENSI) {
      const s = f && f.keluar && f.keluar[d.kunci];
      if (!s || !s.size) continue;
      const semua = [...new Set(baris.map((b) => nilai(b, d.kunci)))];
      const masuk = semua.filter((v) => !s.has(v));
      out.push([d.label, masuk.length <= s.size ? masuk.join('; ') : `Semua kecuali: ${[...s].join('; ')}`]);
    }
    if (f && rapi(f.pendidikan)) out.push(['Pendidikan memuat', rapi(f.pendidikan)]);
    if (f && rapi(f.cari)) out.push(['Kata kunci', rapi(f.cari)]);
    return out;
  }

  const totalKebutuhan = (baris) => baris.reduce((s, b) => s + (b.kebutuhan || 0), 0);

  // ─── Kolom keluaran ────────────────────────────────────────────────────────
  // [judul, lebar Excel, kunci, ikut CSV]
  const KOLOM = [
    ['Instansi', 28, 'instansi', 1], ['Seleksi', 30, 'seleksi', 1], ['Jenis Pengadaan', 16, 'pengadaan', 1], ['Periode', 8, 'periode', 1],
    ['Jenis Formasi', 16, 'jenisFormasi', 1], ['Kode Jabatan', 16, 'kodeJabatan', 1], ['Nama Jabatan', 40, 'jabatan', 1],
    ['Grup Pendidikan', 16, 'grupPendidikan', 1], ['Pendidikan', 45, 'pendidikan', 1], ['Lokasi Formasi', 30, 'lokasi', 1],
    ['Kebutuhan', 10, 'kebutuhan', 1], ['Usia Min', 8, 'usiaMin', 1], ['Usia Max', 8, 'usiaMax', 1],
    ['Penghasilan Min', 14, 'gajiMin', 1], ['Penghasilan Max', 14, 'gajiMax', 1], ['Disabilitas', 10, 'disabilitas', 1],
    ['Butuh STR', 10, 'butuhStr', 1], ['Uraian Tugas (Jobdesc)', 60, 'jobdesc', 1], ['ID Formasi', 38, 'id', 0],
  ];
  const kolomDipakai = (opsiK, csv) => KOLOM.filter(([, , k, c]) => (k !== 'jobdesc' || opsiK.jobdesc) && (!csv || c));

  // ─── CSV ringan (bahan analisis) ───────────────────────────────────────────
  function selCsv(v) {
    if (v == null) return '';
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  /**
   * Kolom pendidikan sering berisi puluhan jurusan (bisa ±90% ukuran file). Mode:
   * 'lengkap' · 'ringkas' (jurusan yang cocok filter pendidikan + "(+N jurusan lain)") · 'tanpa'
   */
  function pendidikanRingkas(teks, kataFilter) {
    const daftar = pecahPendidikan(teks);
    if (daftar.length <= 3) return daftar.join(' | ');
    const q = rapatkan(kataFilter);
    const cocok = q ? daftar.filter((d) => rapatkan(d).includes(q)) : [];
    const sisa = daftar.length - cocok.length;
    return cocok.length ? `${cocok.join(' | ')} (+${sisa} jurusan lain)` : `${daftar.length} jurusan`;
  }

  /** CSV koma, UTF-8. Tanpa ID internal & kolom kosong semua dibuang supaya hemat token. */
  function csv(baris, opsiK = {}) {
    const mode = opsiK.pendidikan || 'lengkap';
    const kol = kolomDipakai(opsiK, true)
      .filter(([, , k]) => !(k === 'pendidikan' && mode === 'tanpa'))
      .filter(([, , k]) => baris.some((b) => b[k] != null && b[k] !== ''))
      .map((c) => (c[2] === 'pendidikan' && mode === 'ringkas' ? ['Pendidikan (ringkas)', ...c.slice(1)] : c));
    const nilaiSel = (b, k) => (k === 'pendidikan' && mode === 'ringkas' ? pendidikanRingkas(b[k], opsiK.kataPendidikan) : b[k]);
    const out = [kol.map(([j]) => j).join(',')];
    for (const b of baris) out.push(kol.map(([, , k]) => selCsv(nilaiSel(b, k))).join(','));
    return out.join('\n') + '\n';
  }

  // ─── Excel ─────────────────────────────────────────────────────────────────
  const W = { hijau: '1F7A4D', hijauTua: '165C3A', abu: '5B6470', putih: 'FFFFFF' };
  function waktuTeks(d) {
    const t = new Date(d || Date.now());
    return `${t.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} pukul ` +
      `${String(t.getHours()).padStart(2, '0')}.${String(t.getMinutes()).padStart(2, '0')}`;
  }

  /** meta: { waktu, total } → [lembarFormasi, lembarRingkasan, lembarFilter] */
  function susun(meta, baris, f, semua, opsiK = {}) {
    const kol = [['No', 6, null], ...kolomDipakai(opsiK, false)];
    const N = kol.length;
    const jdl = (v, s) => { const r = Array.from({ length: N }, () => null); r[0] = { v, s }; return r; };
    const filt = teksFilter(f, semua);
    const rows = [
      jdl('DAFTAR FORMASI SSCASN BKN', { bold: true, size: 15, color: W.hijauTua }),
      jdl(`Data per ${waktuTeks(meta.waktu)} · ${baris.length} dari ${meta.total} formasi · total kebutuhan ${totalKebutuhan(baris)}`, { bold: true }),
      jdl(filt.length ? `Filter: ${filt.map(([a, b]) => `${a} = ${b}`).join(' | ')}` : 'Filter: semua formasi', { italic: true, color: W.abu }),
      kol.map(([l]) => ({ v: l, s: { bold: true, fill: W.hijau, color: W.putih, border: true, wrap: true, align: 'center' } })),
    ];
    const UANG = new Set(['gajiMin', 'gajiMax']);
    baris.forEach((b, i) => rows.push(kol.map(([, , k]) => {
      const v = k ? b[k] : i + 1;
      const s = { border: true, valign: 'top' };
      if (typeof v === 'number') s.fmt = '#,##0';
      if (k === 'jobdesc' || k === 'pendidikan') s.wrap = true;
      if (UANG.has(k)) s.align = 'right';
      return { v: v == null ? '' : v, s };
    })));
    const lembar = {
      nama: 'Formasi', kolom: kol.map(([, w]) => w), baris: rows, tinggi: { 0: 22, 3: 32 }, bekukan: 4,
      filter: `A4:${root.AsistenExcel ? root.AsistenExcel.kolom(N - 1) : 'T'}${Math.max(4, rows.length)}`, lanskap: true, judulCetak: '4:4',
    };

    const H = (v) => ({ v, s: { bold: true, fill: W.hijau, color: W.putih, border: true, wrap: true, align: 'center' } });
    const C = (v, x) => ({ v, s: { border: true, ...(typeof v === 'number' ? { fmt: '#,##0' } : {}), ...x } });
    const rekap = (kunci, judul) => {
      const m = new Map();
      for (const b of baris) {
        const k = nilai(b, kunci);
        if (!m.has(k)) m.set(k, { n: 0, keb: 0 });
        m.get(k).n++; m.get(k).keb += b.kebutuhan || 0;
      }
      return [
        [{ v: judul, s: { bold: true, size: 12, color: W.hijauTua } }],
        [H(judul.replace(/^PER /, '')), H('Jumlah Formasi'), H('Total Kebutuhan')],
        ...[...m].sort((a, b) => b[1].keb - a[1].keb || a[0].localeCompare(b[0], 'id')).map(([k, x]) => [C(k), C(x.n), C(x.keb)]),
        [C('JUMLAH', { bold: true }), C(baris.length, { bold: true }), C(totalKebutuhan(baris), { bold: true })],
        [],
      ];
    };
    const lembarRingkas = {
      nama: 'Ringkasan', kolom: [55, 14, 14],
      baris: [
        [{ v: 'RINGKASAN FORMASI', s: { bold: true, size: 14, color: W.hijauTua } }],
        [{ v: `${baris.length} formasi sesuai filter · ${waktuTeks(meta.waktu)}`, s: { italic: true, color: W.abu } }],
        [],
        ...rekap('instansi', 'PER INSTANSI'), ...rekap('lokasi', 'PER LOKASI'), ...rekap('jabatan', 'PER JABATAN'),
      ],
    };
    const lembarFilter = {
      nama: 'Filter', kolom: [26, 90],
      baris: [
        [{ v: 'FILTER YANG DIPAKAI', s: { bold: true, size: 13, color: W.hijauTua } }],
        [C('Diunduh'), C(waktuTeks(meta.waktu))],
        [C('Total formasi di API'), C(meta.total)],
        [C('Formasi sesuai filter'), C(baris.length)],
        [C('Total kebutuhan'), C(totalKebutuhan(baris))],
        ...(filt.length ? filt.map(([a, b]) => [C(a), C(b, { wrap: true })]) : [[C('Filter'), C('Tidak ada (semua formasi)')]]),
        [],
        [{ v: `Sumber: ${API_FORMASI} (data publik daftar formasi SSCASN). Kolom persyaratan tidak disertakan. Alat bantu tidak resmi.`, s: { italic: true, color: W.abu } }],
      ],
    };
    return [lembar, lembarRingkas, lembarFilter];
  }

  // ─── PDF (halaman cetak → "Simpan sebagai PDF") ────────────────────────────
  const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rp = (v) => (v == null ? '' : Number(v).toLocaleString('id-ID'));
  const rentang = (a, b, f = String) => (a == null && b == null ? '' : a != null && b != null && a !== b ? `${f(a)} – ${f(b)}` : f(a != null ? a : b));

  function htmlPdf(meta, baris, f, semua) {
    const filt = teksFilter(f, semua);
    const tr = baris.map((b, i) => `<tr><td class="c">${i + 1}</td><td>${escHtml(b.instansi)}</td><td><b>${escHtml(b.jabatan)}</b>` +
      `${b.kodeJabatan ? `<div class="k">${escHtml(b.kodeJabatan)}</div>` : ''}</td><td>${escHtml(b.pendidikan || b.grupPendidikan)}</td>` +
      `<td>${escHtml(b.lokasi)}</td><td>${escHtml(b.jenisFormasi)}${b.disabilitas === 'Ya' ? '<div class="k">Disabilitas</div>' : ''}</td>` +
      `<td>${escHtml(b.pengadaan)}</td><td class="c">${b.kebutuhan == null ? '' : b.kebutuhan}</td>` +
      `<td class="c">${rentang(b.usiaMin, b.usiaMax)}</td><td class="r">${rentang(b.gajiMin, b.gajiMax, rp)}</td></tr>`).join('');
    return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Daftar Formasi SSCASN - ${escHtml(waktuTeks(meta.waktu))}</title>
<style>@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font:9pt/1.35 Arial,sans-serif;color:#222;margin:0}
h1{font-size:14pt;margin:0 0 2px;color:#165C3A}.m{margin:0 0 2px;font-size:9pt}.f{margin:0 0 8px;font-size:8.5pt;color:#5B6470;font-style:italic}
table{width:100%;border-collapse:collapse;table-layout:auto}th{background:#1F7A4D;color:#fff;font-weight:700;padding:4px;border:1px solid #1F7A4D;font-size:8.5pt}
td{border:1px solid #c8ced6;padding:3px 4px;vertical-align:top;word-break:break-word}tr:nth-child(even) td{background:#f6f8f7}thead{display:table-header-group}
tr{page-break-inside:avoid}.c{text-align:center}.r{text-align:right;white-space:nowrap}.k{color:#5B6470;font-size:7.5pt}
.tips{background:#fff6db;border:1px solid #f0c36d;padding:6px 10px;margin:0 0 8px;font-size:9pt}@media print{.tips{display:none}}</style></head><body>
<div class="tips">Pilih <b>Tujuan: Simpan sebagai PDF</b> di jendela cetak. Kalau jendela cetak tidak muncul, tekan <b>Ctrl+P</b>. Tata letak lanskap sudah diatur otomatis.</div>
<h1>DAFTAR FORMASI SSCASN BKN</h1>
<p class="m">Data per ${escHtml(waktuTeks(meta.waktu))} · <b>${baris.length}</b> dari ${meta.total} formasi · total kebutuhan <b>${totalKebutuhan(baris)}</b></p>
<p class="f">${filt.length ? `Filter: ${escHtml(filt.map(([a, b]) => `${a} = ${b}`).join(' | '))}` : 'Filter: semua formasi'}</p>
<table><thead><tr><th>No</th><th>Instansi</th><th>Jabatan</th><th>Pendidikan</th><th>Lokasi</th><th>Jenis Formasi</th><th>Pengadaan</th>
<th>Kebu&shy;tuhan</th><th>Usia</th><th>Penghasilan</th></tr></thead><tbody>${tr}</tbody></table>
<p class="f" style="margin-top:8px">Sumber: data publik daftar formasi SSCASN BKN. Kolom persyaratan tidak disertakan. Dibuat dengan Asisten PPL (alat bantu tidak resmi).</p>
</body></html>`;
  }

  const api = { API_FORMASI, KOSONG, DIMENSI, KOLOM, ringkas, dariApi, saring, opsi, hanya, dariHalaman, teksFilter,
    totalKebutuhan, pecahPendidikan, pendidikanRingkas, csv, susun, htmlPdf, teksPolos, nilai };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SscasnFormasi = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
