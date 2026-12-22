// ================= LAPORAN EXCEL DUPLIKASI e-RDKK ================= \\
// Lembar "Duplikasi" (per kelompok NIK, warna status) + "Ringkasan" per poktan/desa, untuk AsistenExcel.buat.

(function (root) {
  'use strict';

  const W = { hijau: '1F7A4D', hijauTua: '165C3A', hijauMuda: 'E7F4EC', merah: 'B42318', merahMuda: 'FDECEA',
    oranye: 'B45309', kuningMuda: 'FFF6DB', abu: '5B6470', abuMuda: 'F1F3F5', putih: 'FFFFFF', biruMuda: 'E8F0FB', biru: '1D5FAE' };
  const KOLOM = [
    ['No', 5], ['Nama Petani', 22], ['NIK', 19], ['Subsektor', 17], ['Kelompok Tani', 20], ['Kode Desa', 12],
    ['Status', 26], ['Dibuat', 16], ['Diperbarui', 16], ['PT1', 18], ['PT2', 18], ['PT3', 18],
    ['Urea (kg)', 10], ['NPK (kg)', 10], ['Organik (kg)', 11], ['ID Pengajuan', 12],
  ];
  const N = KOLOM.length;
  const dasar = { border: true, valign: 'center' };
  const isi = (v, s) => ({ v, s });

  const dua = (x) => String(x).padStart(2, '0');
  function waktu(iso) {
    if (!iso) return '';
    const t = new Date(iso);
    if (Number.isNaN(t.getTime())) return String(iso);
    return `${dua(t.getDate())}-${dua(t.getMonth() + 1)}-${t.getFullYear()} ${dua(t.getHours())}.${dua(t.getMinutes())}`;
  }
  const jumlahPupuk = (b, k) => b.mt.reduce((s, m) => s + (m.pupuk[k] || 0), 0);
  const mtTeks = (m) => (m.komoditas ? `${m.komoditas} ${m.luas} ha` : '-');

  /**
   * info: { waktu, dicek, dikecualikan, tahun } · kelompok: hasil ErdkkDuplikasi.cari/saring
   */
  function susun(info, kelompok) {
    const luput = kelompok.filter((k) => !k.terdeteksiBawaan).length;
    const kosong = () => Array.from({ length: N }, () => null);
    const judul = (v, s) => { const r = kosong(); r[0] = isi(v, s); return r; };
    const rows = [
      judul('CEK DUPLIKASI e-RDKK LINTAS STATUS', { bold: true, size: 15, color: W.hijauTua }),
      judul(`Tahun ${info.tahun || ''} · dobel = baris identik di semua kolom (ter-upload 2x), diperiksa di SEMUA status · ${waktu(info.waktu)}`, { bold: true }),
      judul(`${info.dicek} pengajuan dicek (${info.dikecualikan} dikecualikan: ditolak/batal/Not Valid) · ${kelompok.length} data dobel, ` +
        `${luput} di antaranya TIDAK terdeteksi Monitoring Duplikasi bawaan e-RDKK`, { italic: true, color: W.abu }),
      kosong(),
      KOLOM.map(([k]) => isi(k, { ...dasar, bold: true, color: W.putih, fill: W.hijau, align: 'center', wrap: true })),
    ];
    const tinggi = { 0: 24, 4: 30 };
    const barisHeader = rows.length;

    kelompok.forEach((k, gi) => {
      const tanda = [k.terdeteksiBawaan ? 'Terdeteksi e-RDKK' : 'TIDAK terdeteksi e-RDKK', k.lintasStatus && 'Lintas status']
        .filter(Boolean).join(' · ');
      const warnaGrup = k.terdeteksiBawaan ? W.abuMuda : W.kuningMuda;
      const g = Array.from({ length: N }, () => isi('', { ...dasar, fill: warnaGrup }));
      g[0] = isi(`${gi + 1}. ${k.nama} — NIK ${k.nik} — ${k.subsektor} — ${k.poktan || 'Desa ' + k.desa} — ${k.baris.length} baris — ${tanda}`,
        { ...dasar, fill: warnaGrup, bold: true, color: k.terdeteksiBawaan ? W.abu : W.merah });
      rows.push(g);
      tinggi[rows.length - 1] = 20;
      k.baris.forEach((b, i) => {
        const draf = b.statusId === 1;
        const t = dasar;
        rows.push([
          isi(i + 1, { ...t, align: 'center', color: W.abu }),
          isi(b.nama, { ...t, bold: true }),
          isi(b.nik, { ...t, align: 'center' }), // teks agar tidak jadi notasi E
          isi(b.subsektor, t),
          isi(b.poktan, t),
          isi(b.desa, { ...t, align: 'center' }),
          isi(b.status, { ...t, bold: true, fill: draf ? W.biruMuda : W.hijauMuda, color: draf ? W.biru : W.hijauTua }),
          isi(waktu(b.dibuat), { ...t, align: 'center' }),
          isi(waktu(b.diubah), { ...t, align: 'center' }),
          ...b.mt.map((m) => isi(mtTeks(m), t)),
          isi(jumlahPupuk(b, 'urea'), { ...t, fmt: '#,##0', align: 'right' }),
          isi(jumlahPupuk(b, 'npk') + jumlahPupuk(b, 'npk_formula'), { ...t, fmt: '#,##0', align: 'right' }),
          isi(jumlahPupuk(b, 'organic'), { ...t, fmt: '#,##0', align: 'right' }),
          isi(String(b.id), { ...t, align: 'center', color: W.abu }),
        ]);
      });
    });
    const barisAkhir = rows.length;
    rows.push(kosong());
    [
      ['Keterangan:', { bold: true, size: 10 }],
      ['• Kuning = TIDAK terdeteksi Monitoring Duplikasi bawaan e-RDKK (fitur bawaan hanya memeriksa data "Belum dikirim ke Korluh").', { size: 10, color: W.abu }],
      ['• Status biru = Belum dikirim ke Korluh (masih bisa dihapus penyuluh). Status hijau = sudah dikirim/diproses, koordinasikan dengan Korluh.', { size: 10, color: W.abu }],
      ['• Pupuk = jumlah PT1–PT3. Alat bantu tidak resmi, bukan aplikasi Kementerian Pertanian.', { size: 10, color: W.abu }],
    ].forEach(([v, s]) => rows.push(judul(v, s)));

    const sheet1 = {
      nama: 'Duplikasi', kolom: KOLOM.map(([, w]) => w), baris: rows, tinggi, bekukan: barisHeader,
      filter: kelompok.length ? `A${barisHeader}:P${barisAkhir}` : null, lanskap: true, judulCetak: `${barisHeader}:${barisHeader}`,
    };

    // Ringkasan per wilayah
    const peta = new Map();
    for (const k of kelompok) {
      const nama = k.poktan || k.poktanId;
      if (!peta.has(nama)) peta.set(nama, { nik: 0, baris: 0, luput: 0, lintas: 0 });
      const r = peta.get(nama);
      r.nik++; r.baris += k.baris.length; if (!k.terdeteksiBawaan) r.luput++; if (k.lintasStatus) r.lintas++;
    }
    const H = ['Kelompok Tani', 'Data Dobel', 'Baris Terlibat', 'Tidak Terdeteksi e-RDKK', 'Lintas Status'];
    const rr = [
      [isi('RINGKASAN DUPLIKASI PER KELOMPOK TANI', { bold: true, size: 14, color: W.hijauTua }), null, null, null, null],
      [isi(`Diperiksa ${waktu(info.waktu)}`, { italic: true, color: W.abu }), null, null, null, null],
      [null, null, null, null, null],
      H.map((k) => isi(k, { ...dasar, bold: true, color: W.putih, fill: W.hijau, align: 'center', wrap: true })),
    ];
    const tot = [0, 0, 0, 0];
    for (const [nama, r] of [...peta].sort((a, b) => b[1].nik - a[1].nik)) {
      const v = [r.nik, r.baris, r.luput, r.lintas];
      v.forEach((a, i) => { tot[i] += a; });
      rr.push([isi(nama, dasar), ...v.map((a, i) => isi(a, { ...dasar, align: 'center', ...(i === 2 && a ? { bold: true, color: W.merah } : {}) }))]);
    }
    rr.push([isi('JUMLAH', { ...dasar, bold: true, fill: W.hijauMuda }), ...tot.map((a) => isi(a, { ...dasar, bold: true, fill: W.hijauMuda, align: 'center' }))]);
    const sheet2 = { nama: 'Ringkasan', kolom: [32, 12, 14, 16, 13], baris: rr, tinggi: { 0: 22, 3: 30 } };
    return [sheet1, sheet2];
  }

  // ─── Rekap luas per kampung → poktan → komoditas ───────────────────────────
  const KOLOM_REKAP = [['No', 5], ['Kampung/Desa', 20], ['Kelompok Tani', 24], ['Komoditas', 14], ['Jumlah Petani', 10],
    ['Luas Lahan (ha)', 14], ['Luas Tanam PT1+PT2+PT3 (ha)', 15]];

  /** info: { waktu, tahun, filterTeks } · r: hasil ErdkkRekap.rekap */
  function susunRekap(info, r) {
    const N = KOLOM_REKAP.length;
    const kosong = () => Array.from({ length: N }, () => null);
    const judul = (v, s) => { const x = kosong(); x[0] = isi(v, s); return x; };
    const angka = (t, gaya) => [
      isi(t.petani, { ...dasar, align: 'center', ...gaya }),
      isi(t.luas, { ...dasar, fmt: '#,##0.00', align: 'right', bold: true, ...gaya }),
      isi(t.luasTanam, { ...dasar, fmt: '#,##0.00', align: 'right', color: W.biru, ...gaya }),
    ];
    const rows = [
      judul('REKAP LUAS LAHAN e-RDKK', { bold: true, size: 15, color: W.hijauTua }),
      judul(`Tahun ${info.tahun || ''} · Luas Lahan (dihitung sekali) & Luas Tanam (PT1+PT2+PT3)`, { bold: true }),
      judul(info.filterTeks || 'Semua data', { italic: true, color: W.abu }),
      judul(`${r.jumlahBaris} pengajuan · diambil ${waktu(info.waktu)}`, { italic: true, color: W.abu }),
      kosong(),
      KOLOM_REKAP.map(([k]) => isi(k, { ...dasar, bold: true, color: W.putih, fill: W.hijau, align: 'center', wrap: true })),
    ];
    const tinggi = { 0: 24, 5: 44 };
    const barisHeader = rows.length;
    let no = 0;
    for (const d of r.desa) {
      for (const p of d.poktan) {
        p.komoditas.forEach((k, i) => {
          no++;
          rows.push([
            isi(no, { ...dasar, align: 'center', color: W.abu }),
            isi(i === 0 ? d.nama : '', dasar),
            isi(i === 0 ? p.nama : '', { ...dasar, bold: i === 0 }),
            isi(k.komoditas, dasar),
            ...angka(k, {}),
          ]);
        });
        rows.push([isi('', { ...dasar, fill: W.abuMuda }), isi('', { ...dasar, fill: W.abuMuda }),
          isi(`Subtotal ${p.nama}`, { ...dasar, fill: W.abuMuda, italic: true }), isi('', { ...dasar, fill: W.abuMuda }),
          ...angka(p.total, { fill: W.abuMuda, italic: true })]);
      }
      rows.push([isi('', { ...dasar, fill: W.hijauMuda }), isi(`SUBTOTAL ${d.nama.toUpperCase()}`, { ...dasar, fill: W.hijauMuda, bold: true, color: W.hijauTua }),
        isi('', { ...dasar, fill: W.hijauMuda }), isi('', { ...dasar, fill: W.hijauMuda }),
        ...angka(d.total, { fill: W.hijauMuda, bold: true, color: W.hijauTua })]);
    }
    rows.push([isi('', { ...dasar, fill: W.hijau }), isi('TOTAL', { ...dasar, fill: W.hijau, bold: true, color: W.putih }),
      isi('', { ...dasar, fill: W.hijau }), isi('', { ...dasar, fill: W.hijau }), ...angka(r.total, { fill: W.hijau, bold: true, color: W.putih })]);
    rows.push(kosong());
    [
      ['Keterangan:', { bold: true, size: 10 }],
      ['• Luas Lahan: luas bidang lahan, dihitung sekali walau ditanam beberapa kali setahun.', { size: 10, color: W.abu }],
      ['  Contoh: lahan 0,5 ha ditanam PT1 dan PT2 → luas lahan 0,5 ha.', { size: 10, color: W.abu }],
      ['• Luas Tanam = PT1 + PT2 + PT3 (contoh tadi = 1 ha), sama dengan "Rencana Tanam" di lembar Cetak Data.', { size: 10, color: W.abu }],
      ['• Data dihitung apa adanya, termasuk salinan dobel bila ada.', { size: 10, color: W.abu }],
      ['• Alat bantu tidak resmi, bukan aplikasi Kementan.', { size: 10, color: W.abu }],
    ].forEach(([v, g]) => rows.push(judul(v, g)));
    const s1 = { nama: 'Rekap Luas', kolom: KOLOM_REKAP.map(([, w]) => w), baris: rows, tinggi, bekukan: barisHeader,
      lanskap: true, judulCetak: `${barisHeader}:${barisHeader}` };

    // Ringkasan per komoditas
    const H = ['Komoditas', 'Jumlah Petani', 'Luas Lahan (ha)', 'Luas Tanam PT1+PT2+PT3 (ha)'];
    const rr = [
      [isi('RINGKASAN PER KOMODITAS', { bold: true, size: 13, color: W.hijauTua }), null, null, null],
      [isi(info.filterTeks || 'Semua data', { italic: true, color: W.abu }), null, null, null],
      [null, null, null, null],
      H.map((k) => isi(k, { ...dasar, bold: true, color: W.putih, fill: W.hijau, align: 'center', wrap: true })),
      ...r.perKomoditas.map((k) => [isi(k.komoditas, { ...dasar, bold: true }), ...angka(k, {})]),
      [isi('TOTAL', { ...dasar, bold: true, fill: W.hijauMuda }), ...angka(r.total, { fill: W.hijauMuda, bold: true })],
    ];
    const s2 = { nama: 'Per Komoditas', kolom: [18, 12, 16, 17], baris: rr, tinggi: { 0: 22, 3: 44 } };
    return [s1, s2];
  }

  // ─── Cek PT padi/jagung ────────────────────────────────────────────────────
  /** info: { waktu, tahun, filterTeks, aturanTeks } · grup: hasil ErdkkCekMt.kelompokkan · teksMasalah: fungsi */
  function susunCekMt(info, grup, teksMasalah) {
    const K = [['No', 5], ['Desa', 14], ['Kelompok Tani', 20], ['Nama Petani', 24], ['NIK', 19], ['Masalah PT', 28],
      ['Luas (ha)', 9], ['Status', 26], ['Aksi', 10], ['ID Pengajuan', 12]];
    const N = K.length;
    const kosong = () => Array.from({ length: N }, () => null);
    const judul = (v, s) => { const r = kosong(); r[0] = isi(v, s); return r; };
    const semua = grup.flatMap((d) => d.poktan.flatMap((p) => p.item));
    const rows = [
      judul('CEK PT e-RDKK', { bold: true, size: 15, color: W.hijauTua }),
      judul(`Tahun ${info.tahun || ''} · aturan PT: ${info.aturanTeks || '-'}`, { bold: true }),
      judul(info.filterTeks || 'Semua data', { italic: true, color: W.abu }),
      judul(`${semua.length} pengajuan · diambil ${waktu(info.waktu)}`, { italic: true, color: W.abu }),
      kosong(),
      K.map(([k]) => isi(k, { ...dasar, bold: true, color: W.putih, fill: W.hijau, align: 'center', wrap: true })),
    ];
    const barisHeader = rows.length;
    let no = 0;
    for (const d of grup) {
      for (const p of d.poktan) {
        const g = Array.from({ length: N }, () => isi('', { ...dasar, fill: W.hijauMuda }));
        g[0] = isi(`${d.nama} — ${p.nama} — ${p.item.length} pengajuan`, { ...dasar, fill: W.hijauMuda, bold: true, color: W.hijauTua });
        rows.push(g);
        for (const x of p.item) {
          no++;
          const b = x.b;
          rows.push([
            isi(no, { ...dasar, align: 'center' }), isi(d.nama, dasar), isi(p.nama, dasar), isi(b.nama, { ...dasar, bold: true }),
            isi(b.nik, { ...dasar, align: 'center' }),
            isi(x.masalah.map(teksMasalah).join('; '), { ...dasar, color: W.merah }),
            isi(Math.max(...x.masalah.map((m) => m.luas)), { ...dasar, fmt: '0.00', align: 'right' }),
            isi(b.status, { ...dasar, fill: b.statusId === 1 ? W.biruMuda : W.hijauMuda, color: b.statusId === 1 ? W.biru : W.hijauTua }),
            isi(x.aksi === 'batal' ? 'Batal' : x.aksi === 'hapus' ? 'Hapus' : '-', { ...dasar, align: 'center' }),
            isi(String(b.id), { ...dasar, align: 'center', color: W.abu }),
          ]);
        }
      }
    }
    const akhir = rows.length;
    rows.push(kosong());
    [['Keterangan:', { bold: true, size: 10 }],
      ['• Padi dan jagung seharusnya diisi 2 PT dalam setahun.', { size: 10, color: W.abu }],
      ['• Kopi tanaman tahunan, cukup diisi 1 PT.', { size: 10, color: W.abu }],
      ['• Aksi Batal: menarik pengajuan dari Korluh agar bisa diperbaiki.', { size: 10, color: W.abu }],
      ['• Aksi Hapus: menghapus pengajuan yang belum dikirim ke Korluh.', { size: 10, color: W.abu }],
      ['• Alat bantu tidak resmi, bukan aplikasi Kementan.', { size: 10, color: W.abu }],
    ].forEach(([v, g]) => rows.push(judul(v, g)));
    return [{ nama: 'Cek PT', kolom: K.map(([, w]) => w), baris: rows, tinggi: { 0: 24, [barisHeader - 1]: 30 }, bekukan: barisHeader,
      filter: semua.length ? `A${barisHeader}:J${akhir}` : null, lanskap: true, judulCetak: `${barisHeader}:${barisHeader}` }];
  }

  // ─── Status upload per poktan ──────────────────────────────────────────────
  /** info: { waktu, tahun, filterTeks } · list: hasil ErdkkUpload.saring · ringkas: ErdkkUpload.perDesa(list) */
  function susunUpload(info, list, ringkas, teksKomoditas) {
    const K = [['No', 5], ['Desa', 18], ['Kelompok Tani', 26], ['Status Upload', 14], ['Jumlah Pengajuan', 11], ['Komoditas yang Diupload', 44], ['Catatan', 26]];
    const N = K.length;
    const kosong = () => Array.from({ length: N }, () => null);
    const judul = (v, s) => { const r = kosong(); r[0] = isi(v, s); return r; };
    const t = ringkas.total;
    const rows = [
      judul('STATUS UPLOAD RDKK PER KELOMPOK TANI', { bold: true, size: 15, color: W.hijauTua }),
      judul(`Tahun ${info.tahun || ''} · sudah upload = punya ≥1 pengajuan aktif`, { bold: true }),
      judul(info.filterTeks || 'Semua', { italic: true, color: W.abu }),
      judul(`${t.total} kelompok: ${t.sudah} sudah upload, ${t.belum} belum · diambil ${waktu(info.waktu)}`, { italic: true, color: W.abu }),
      kosong(),
      K.map(([k]) => isi(k, { ...dasar, bold: true, color: W.putih, fill: W.hijau, align: 'center', wrap: true })),
    ];
    const barisHeader = rows.length;
    let no = 0, desa = null;
    for (const p of list) {
      if (p.desa !== desa) {
        desa = p.desa;
        const d = ringkas.desa.find((x) => x.desa === desa) || { sudah: 0, total: 0 };
        const g = Array.from({ length: N }, () => isi('', { ...dasar, fill: W.hijauMuda }));
        g[0] = isi(`${desa} — ${d.sudah} dari ${d.total} sudah upload`, { ...dasar, fill: W.hijauMuda, bold: true, color: W.hijauTua });
        rows.push(g);
      }
      no++;
      rows.push([
        isi(no, { ...dasar, align: 'center' }), isi(p.desa, dasar), isi(p.nama, { ...dasar, bold: true }),
        isi(p.sudah ? 'Sudah' : 'Belum', { ...dasar, bold: true, align: 'center', fill: p.sudah ? W.hijauMuda : W.kuningMuda, color: p.sudah ? W.hijauTua : W.merah }),
        isi(p.pengajuan || '', { ...dasar, align: 'center' }),
        isi(teksKomoditas(p), { ...dasar, wrap: true }),
        isi([p.kwt && 'KWT', p.dobelMaster && 'Nama tercatat dobel di master', p.diluarMaster && 'Tidak ditemukan di master poktan'].filter(Boolean).join('; '), { ...dasar, color: W.abu, wrap: true }),
      ]);
    }
    const akhir = rows.length;
    rows.push(kosong());
    [['Keterangan:', { bold: true, size: 10 }],
      ['• Sudah upload = punya minimal 1 pengajuan (status apa pun kecuali ditolak/batal/Not Valid).', { size: 10, color: W.abu }],
      ['• Daftar kelompok dari menu Master Data → Kelompok Tani; dicocokkan dengan nama desa + nama poktan.', { size: 10, color: W.abu }],
      ['• Alat bantu tidak resmi, bukan aplikasi Kementan.', { size: 10, color: W.abu }],
    ].forEach(([v, g]) => rows.push(judul(v, g)));
    const s1 = { nama: 'Status Upload', kolom: K.map(([, w]) => w), baris: rows, tinggi: { 0: 24, [barisHeader - 1]: 30 }, bekukan: barisHeader,
      filter: list.length ? `A${barisHeader}:G${akhir}` : null, lanskap: true, judulCetak: `${barisHeader}:${barisHeader}` };
    const H = ['Desa', 'Jumlah Kelompok', 'Sudah Upload', 'Belum Upload', '% Sudah'];
    const rr = [
      [isi('RINGKASAN PER DESA', { bold: true, size: 13, color: W.hijauTua }), null, null, null, null],
      [isi(info.filterTeks || 'Semua', { italic: true, color: W.abu }), null, null, null, null],
      [null, null, null, null, null],
      H.map((k) => isi(k, { ...dasar, bold: true, color: W.putih, fill: W.hijau, align: 'center', wrap: true })),
      ...ringkas.desa.map((d) => [isi(d.desa, dasar), isi(d.total, { ...dasar, align: 'center' }), isi(d.sudah, { ...dasar, align: 'center', color: W.hijauTua, bold: true }),
        isi(d.belum, { ...dasar, align: 'center', color: d.belum ? W.merah : W.abu, bold: !!d.belum }), isi(d.total ? d.sudah / d.total : 0, { ...dasar, fmt: '0%', align: 'center' })]),
      [isi('JUMLAH', { ...dasar, bold: true, fill: W.hijauMuda }), isi(t.total, { ...dasar, bold: true, fill: W.hijauMuda, align: 'center' }),
        isi(t.sudah, { ...dasar, bold: true, fill: W.hijauMuda, align: 'center' }), isi(t.belum, { ...dasar, bold: true, fill: W.hijauMuda, align: 'center' }),
        isi(t.total ? t.sudah / t.total : 0, { ...dasar, bold: true, fill: W.hijauMuda, fmt: '0%', align: 'center' })],
    ];
    return [s1, { nama: 'Ringkasan per Desa', kolom: [22, 12, 12, 12, 10], baris: rr, tinggi: { 0: 22, 3: 30 } }];
  }

  // ─── Rekap rencana kebutuhan pupuk bersubsidi (format rekap kabupaten) ─────
  /**
   * info: { tahun, kecamatan, kabupaten, waktu, filterTeks } · r: hasil ErdkkRekap.rekapPupuk
   * Lembar "All KOMODITAS" (satu baris per komoditas) + satu lembar per komoditas (rincian per desa).
   * Tata letak mengikuti template: kop baris 1–6, "Satuan Kg" baris 9, header baris 10–11, data mulai baris 12.
   * JUMLAH PETANI (NIK) = NIK unik per komoditas/desa. Baris JUMLAH = SUM kolom (petani yang ada di >1 komoditas/desa
   * terhitung lebih dari sekali); baris TOTAL TANPA DOBEL = jumlah petani sebenarnya. Kolom pupuk dinamis dari r.kolom.
   */
  function susunPupuk(info, r) {
    const BARIS_DATA = 11; // indeks 0 → baris Excel 12
    const kop = { bold: true, size: 13, align: 'center' };
    const hd = { ...dasar, bold: true, align: 'center', wrap: true, fill: W.hijauMuda };
    const nGaya = { ...dasar, fmt: '#,##0', align: 'right' };
    const lGaya = { ...dasar, fmt: '#,##0.00', align: 'right' };
    const tGaya = { bold: true, fill: W.hijauMuda };
    const nP = r.kolom.length;
    const H = kolomHuruf;

    function kerangka(N, komoditas, kolNilai) {
      const kosong = () => Array.from({ length: N }, () => null);
      const baris = Array.from({ length: BARIS_DATA }, kosong);
      baris[0][0] = isi('REKAP RENCANA KEBUTUHAN PUPUK BERSUBSIDI', kop);
      baris[1][0] = isi(`TAHUN ${info.tahun || ''}`, kop);
      // kolNilai: All → kolom B, per komoditas → kolom C (sama dengan template)
      const label = (ri, l, v) => { baris[ri][0] = isi(l, { bold: true }); baris[ri][kolNilai] = isi(`: ${v || '-'}`, { bold: true }); };
      label(3, 'KECAMATAN', info.kecamatan);
      label(4, 'KABUPATEN', info.kabupaten);
      if (komoditas) label(5, 'KOMODITAS', komoditas);
      baris[6][0] = isi(`${info.filterTeks || ''} · diambil ${waktu(info.waktu)} dari e-RDKK`, { italic: true, size: 9, color: W.abu });
      baris[8][Math.max(0, N - 2)] = isi('Satuan Kg', { italic: true, align: 'right' });
      const gabung = [`A1:${H(N - 1)}1`, `A2:${H(N - 1)}2`];
      if (N >= 2) gabung.push(`${H(N - 2)}9:${H(N - 1)}9`);
      return { baris, kosong, gabung };
    }
    /** Header 2 baris: kolom tetap (digabung vertikal) + LUAS TANAM/(HA) + JENIS PUPUK di atas nama-nama pupuk. */
    function header(t, tetap) {
      const kLuas = tetap.length;
      t.baris[9] = [...tetap.map((x) => isi(x, hd)), isi('LUAS TANAM', hd), ...(nP ? [isi('JENIS PUPUK', hd), ...Array(nP - 1).fill(isi('', hd))] : [])];
      t.baris[10] = [...tetap.map(() => isi('', hd)), isi('(HA)', hd), ...r.kolom.map(([, l]) => isi(l, hd))];
      tetap.forEach((_, c) => t.gabung.push(`${H(c)}10:${H(c)}11`));
      if (nP > 1) t.gabung.push(`${H(kLuas + 1)}10:${H(kLuas + nP)}10`);
    }
    const sum = (kol, akhir, ada) => (ada ? `SUM(${H(kol)}${BARIS_DATA + 1}:${H(kol)}${akhir})` : undefined);
    const tot = (v, gaya, f) => ({ v, s: { ...gaya, ...tGaya }, f });

    // Lembar ringkasan semua komoditas: KOMODITAS | NIK | LUAS | pupuk…
    const N1 = 3 + nP;
    const a = kerangka(N1, '', 1);
    header(a, ['KOMODITAS', 'JUMLAH PETANI (NIK)']);
    for (const k of r.komoditas) {
      a.baris.push([isi(k.komoditas, { ...dasar, bold: true }), isi(k.total.nik, nGaya), isi(k.total.luasTanam, lGaya),
        ...r.kolom.map(([p]) => isi(k.total.pupuk[p] || 0, nGaya))]);
    }
    const akhir1 = a.baris.length;
    const ada1 = r.komoditas.length > 0;
    // Baris JUMLAH: semua kolom = SUM kolom di atasnya. Jumlah petani sebenarnya di baris TOTAL TANPA DOBEL.
    a.baris.push([isi('JUMLAH', { ...dasar, ...tGaya, align: 'center' }), tot(r.komoditas.reduce((t, k) => t + k.total.nik, 0), nGaya, sum(1, akhir1, ada1)),
      tot(r.total.luasTanam, lGaya, sum(2, akhir1, ada1)), ...r.kolom.map(([p], i) => tot(r.total.pupuk[p] || 0, nGaya, sum(3 + i, akhir1, ada1)))]);
    const abuT = { ...dasar, italic: true, fill: W.abuMuda };
    a.baris.push([isi('TOTAL TANPA DOBEL', { ...abuT, align: 'center' }), isi(r.tanpaDobel.nik, { ...abuT, fmt: '#,##0', align: 'right' }),
      ...Array(1 + nP).fill(isi('', abuT))]);
    a.baris.push(a.kosong());
    [
      'Keterangan:',
      '• JUMLAH PETANI (NIK) = banyaknya petani yang menanam komoditas tersebut, dihitung dari NIK (bukan jumlah baris pengajuan).',
      '  Satu petani yang punya beberapa baris pengajuan untuk komoditas yang sama tetap dihitung 1 orang.',
      '• Baris JUMLAH = penjumlahan angka di atasnya. Petani yang menanam lebih dari satu komoditas (mis. jagung dan kopi)',
      '  terhitung di tiap komoditasnya, sehingga angka ini lebih besar dari jumlah orang sebenarnya.',
      '• TOTAL TANPA DOBEL = jumlah petani sebenarnya; setiap NIK hanya dihitung sekali walau menanam beberapa komoditas.',
      '• Luas tanam = PT1 + PT2 + PT3 (ha). Kebutuhan pupuk = jumlah PT1–PT3 (kg). NPK FK = NPK Formula. Jenis pupuk mengikuti data e-RDKK.',
      '• Alat bantu tidak resmi (Asisten PPL), bukan aplikasi Kementerian Pertanian.',
    ].forEach((t, i) => { const x = a.kosong(); x[0] = isi(t, { size: 9, bold: i === 0, color: i ? W.abu : undefined }); a.baris.push(x); });
    const lembar = [{ nama: 'All KOMODITAS', kolom: [20, 14, 13, ...r.kolom.map(() => 13)], baris: a.baris, gabung: a.gabung,
      tinggi: { 0: 20, 1: 20, 9: 30 }, judulCetak: '10:11' }];

    // Satu lembar per komoditas: NO | DESA | NIK | LUAS | pupuk…
    const N2 = 4 + nP;
    for (const k of r.komoditas) {
      const b = kerangka(N2, k.komoditas, 2);
      header(b, ['NO', 'DESA', 'JUMLAH PETANI (NIK)']);
      k.desa.forEach((d, i) => {
        b.baris.push([isi(i + 1, { ...dasar, align: 'center' }), isi(d.nama, dasar), isi(d.nik, nGaya), isi(d.luasTanam, lGaya),
          ...r.kolom.map(([p]) => isi(d.pupuk[p] || 0, nGaya))]);
      });
      const akhir = b.baris.length;
      const ada = k.desa.length > 0;
      b.baris.push([isi('JUMLAH', { ...dasar, ...tGaya, align: 'center' }), isi('', { ...dasar, ...tGaya }),
        tot(k.desa.reduce((t, d) => t + d.nik, 0), nGaya, sum(2, akhir, ada)), tot(k.total.luasTanam, lGaya, sum(3, akhir, ada)),
        ...r.kolom.map(([p], i) => tot(k.total.pupuk[p] || 0, nGaya, sum(4 + i, akhir, ada)))]);
      b.gabung.push(`A${akhir + 1}:B${akhir + 1}`);
      b.baris.push([isi('TOTAL TANPA DOBEL', { ...abuT, align: 'center' }), isi('', abuT), isi(k.total.nik, { ...abuT, fmt: '#,##0', align: 'right' }),
        ...Array(1 + nP).fill(isi('', abuT))]);
      b.gabung.push(`A${akhir + 2}:B${akhir + 2}`);
      b.baris.push(b.kosong());
      [
        'Keterangan:',
        `• JUMLAH PETANI (NIK) = banyaknya petani di desa tersebut yang menanam ${k.komoditas}, dihitung dari NIK (bukan jumlah baris pengajuan).`,
        '  Satu petani yang punya beberapa baris pengajuan di desa yang sama tetap dihitung 1 orang.',
        '• Baris JUMLAH = penjumlahan angka per desa. Petani yang terdaftar di lebih dari satu desa terhitung di tiap desanya.',
        `• TOTAL TANPA DOBEL = jumlah petani ${k.komoditas} sebenarnya se-kecamatan; setiap NIK hanya dihitung sekali.`,
        '• Luas tanam = PT1 + PT2 + PT3 (ha). Kebutuhan pupuk = jumlah PT1–PT3 (kg).',
      ].forEach((t, i) => { const x = b.kosong(); x[0] = isi(t, { size: 9, bold: i === 0, color: i ? W.abu : undefined }); b.baris.push(x); });
      lembar.push({ nama: k.komoditas, kolom: [5, 22, 14, 12, ...r.kolom.map(() => 12)], baris: b.baris, gabung: b.gabung,
        tinggi: { 0: 20, 1: 20, 9: 30 }, judulCetak: '10:11' });
    }
    return lembar;
  }

  function kolomHuruf(i) { // 0 → A, 26 → AA
    let s = '';
    for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
    return s;
  }

  const api = { susun, susunRekap, susunCekMt, susunUpload, susunPupuk, waktu };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ErdkkLaporan = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
