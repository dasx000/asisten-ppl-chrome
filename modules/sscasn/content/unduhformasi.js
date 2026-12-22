// ================= TOMBOL "UNDUH FORMASI" DI SSCASN (daftar-formasi) ================= \\
// Situs SSCASN tidak bisa mengunduh formasi yang sudah difilter. Modul ini mengambil semua formasi dari API publik
// yang sama dipakai halaman (/portal/api/spf, GET saja), mengikuti filter yang sedang aktif di halaman (sebisanya),
// lalu bisa difilter lagi multi-pilih dan diunduh sebagai Excel, PDF, atau CSV ringan. Kolom persyaratan dibuang.

(function () {
  'use strict';
  if (!/^\/daftar-formasi\/?/.test(location.pathname)) return;
  if (window.__asistenSscasnFormasi) return;
  window.__asistenSscasnFormasi = true;

  const S = window.SscasnFormasi;
  const st = {
    buka: false, tahap: 'awal', // awal | memuat | siap
    baris: [], total: 0, waktu: null, progres: '', galat: '',
    f: { cari: '', pendidikan: '', keluar: {} }, terbuka: new Set(), cariOpsi: {},
    sinkron: null, jobdesc: false, pendidikanCsv: 'lengkap',
  };
  const fmt = (n) => Number(n || 0).toLocaleString('id-ID');

  function h(tag, props, ...anak) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of anak.flat(Infinity)) {
      if (c == null || c === false || c === true || c === 0) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  // ─── Kerangka laci ─────────────────────────────────────────────────────────
  const host = h('div', { id: 'asisten-sscasn-formasi' });
  const akar = host.attachShadow({ mode: 'open' });
  akar.append(h('link', { rel: 'stylesheet', href: chrome.runtime.getURL('modules/sscasn/content/unduhformasi.css') }));
  const fab = h('button', { class: 'fab', type: 'button', onclick: () => setBuka(true),
    title: 'Asisten PPL — Unduh formasi yang sudah difilter (Excel / PDF / CSV)' }, '⬇ Unduh Formasi');
  const latar = h('div', { class: 'latar', onclick: () => setBuka(false) });
  const laci = h('aside', { class: 'laci', role: 'dialog', 'aria-label': 'Unduh Formasi SSCASN' });
  akar.append(fab, latar, laci);
  document.body.append(host);

  window.Asisten.pantau('sscasn', (nyala) => {
    if (!nyala && st.buka) setBuka(false);
    host.style.display = nyala ? '' : 'none';
  });

  function setBuka(b) {
    st.buka = b;
    laci.classList.toggle('buka', b);
    latar.classList.toggle('buka', b);
    fab.hidden = b;
    if (b && st.tahap === 'awal') return muat();
    if (b && st.tahap === 'siap') ikutiHalaman(false);
    render();
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.buka) setBuka(false); });

  // ─── Ambil data ────────────────────────────────────────────────────────────
  async function ambilJson() {
    let galat;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch(S.API_FORMASI, { cache: 'no-cache' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
      } catch (e) { galat = e; await new Promise((ok) => setTimeout(ok, 1500)); }
    }
    // Cadangan: salinan yang disimpan halaman sendiri (Cache Storage "formasi-cache"), kalau ada
    try {
      const c = await caches.open('formasi-cache');
      const r = await c.match(S.API_FORMASI);
      if (r) return await r.json();
    } catch (_) { /* abaikan */ }
    throw galat;
  }

  async function muat() {
    Object.assign(st, { tahap: 'memuat', galat: '', progres: 'Mengunduh daftar formasi dari API SSCASN (±20 MB, mohon tunggu)…' });
    render();
    try {
      const json = await ambilJson();
      st.progres = 'Menyusun data…';
      render();
      const baris = S.dariApi(json);
      Object.assign(st, { baris, total: baris.length, waktu: new Date().toISOString(), tahap: 'siap' });
      if (!baris.length) st.galat = 'API tidak mengembalikan formasi.';
      ikutiHalaman(true);
    } catch (e) {
      console.error('[Asisten SSCASN]', e);
      st.galat = `Gagal mengambil data formasi: ${e.message}. Coba muat ulang halaman lalu klik "Ambil data" lagi.`;
      st.tahap = st.baris.length ? 'siap' : 'awal';
    }
    render();
  }

  // ─── Baca filter yang sedang aktif di halaman SSCASN ───────────────────────
  const PLACEHOLDER = /^(--.*--|pilih\b.*|semua\b.*|all)$/i;
  function nilaiKontrol(el) {
    if (!el) return '';
    const kontrol = /^(SELECT|INPUT)$/.test(el.tagName) ? el : el.querySelector('select, input:not([type="hidden"]), input');
    let v = '';
    if (kontrol && kontrol.tagName === 'SELECT') {
      const o = kontrol.selectedOptions && kontrol.selectedOptions[0];
      v = o && o.value !== '' ? o.textContent : '';
    } else if (kontrol) v = kontrol.value;
    if (!v) { // combobox kustom: teks tombol/nilai tampil
      const t = el.querySelector('[class*="single-value"], [class*="singleValue"], [class*="selected"], button span, button');
      v = t ? t.textContent : '';
    }
    v = String(v || '').replace(/\s+/g, ' ').trim();
    return PLACEHOLDER.test(v) ? '' : v;
  }
  const cariFilter = (kata) => {
    const el = [...document.querySelectorAll('[id^="filter-"]')].find((e) => kata.test(e.id));
    return nilaiKontrol(el);
  };
  function bacaPenyimpanan(kunci) {
    const out = [];
    for (const s of [sessionStorage, localStorage]) {
      try {
        const v = s.getItem(kunci);
        if (v == null) continue;
        try {
          const j = JSON.parse(v);
          if (j && typeof j === 'object') out.push(...Object.values(j).filter((x) => typeof x === 'string' || typeof x === 'number').map(String));
          else out.push(String(j));
        } catch (_) { out.push(v); }
      } catch (_) { /* abaikan */ }
    }
    return out;
  }
  function teksAktif(kunci) {
    return [...document.querySelectorAll(`[class*="${kunci}"], [id*="${kunci}"], [data-state="active"][role="tab"], [aria-selected="true"]`)]
      .map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter((t) => t && t.length < 200);
  }
  function totalDiHalaman() {
    const m = (document.body.innerText || '').match(/Total\s+([\d.]+)\s+formasi/i);
    return m ? Number(m[1].replace(/\./g, '')) : null;
  }
  function jumlahDiHalaman() {
    const t = document.body.innerText || '';
    const m = t.match(/Menampilkan\s+([\d.]+)\s+formasi/i) || t.match(/([\d.]+)\s+formasi\s+sesuai\s+filter/i)
      || t.match(/Total\s+([\d.]+)\s+formasi/i);
    return m ? Number(m[1].replace(/\./g, '')) : null;
  }

  function ikutiHalaman(paksa) {
    if (!st.baris.length) return;
    const bacaan = {
      event: [...bacaPenyimpanan('formasi-event-active'), ...teksAktif('formasi-event-active')],
      subevent: [...bacaPenyimpanan('formasi-subevent-active'), ...teksAktif('formasi-subevent-active')],
      totalHalaman: totalDiHalaman(),
      lokasi: cariFilter(/lokasi/i), jenisFormasi: cariFilter(/jenis/i), jabatan: cariFilter(/jabatan/i), pendidikan: cariFilter(/pendidikan/i),
    };
    const tanda = JSON.stringify(bacaan);
    if (!paksa && st.sinkron && st.sinkron.tanda === tanda) return; // filter halaman tidak berubah, pertahankan pilihan panel
    const hasil = S.dariHalaman(st.baris, bacaan);
    st.f = hasil.f;
    st.sinkron = { tanda, terbaca: hasil.terbaca, tidakCocok: hasil.tidakCocok, jumlahHalaman: jumlahDiHalaman() };
  }

  // ─── Render ────────────────────────────────────────────────────────────────
  function render() {
    if (!st.buka) return;
    const isiLama = laci.querySelector('.isi');
    const posisi = isiLama ? isiLama.scrollTop : 0;
    const fokus = akar.activeElement && akar.activeElement.name;
    laci.replaceChildren(
      h('header', { class: 'kepala' },
        h('div', {},
          h('div', { class: 'judul' }, 'Unduh Formasi SSCASN'),
          h('div', { class: 'sub' }, st.total ? `${fmt(st.total)} formasi terbaca dari API` : 'Excel · PDF · CSV ringan untuk analisis')),
        h('button', { class: 'tutup', type: 'button', 'aria-label': 'Tutup', onclick: () => setBuka(false) }, '✕')),
      h('div', { class: 'isi' },
        !!st.galat && h('div', { class: 'galat', role: 'alert' }, st.galat),
        st.tahap === 'memuat' && h('section', { class: 'progres', 'aria-live': 'polite' },
          h('div', { class: 'progres-judul' }, 'Mengambil semua formasi…'),
          h('div', { class: 'progres-ket' }, st.progres)),
        st.tahap === 'siap' && st.baris.length > 0 && viewFilter()),
      viewAksi());
    const isiBaru = laci.querySelector('.isi');
    if (isiBaru && posisi) isiBaru.scrollTop = posisi;
    if (fokus) {
      const el = akar.querySelector(`[name="${fokus}"]:checked`) || akar.querySelector(`[name="${fokus}"]`);
      if (el) {
        el.focus();
        // Kursor ke akhir teks hanya untuk kotak ketik (radio/checkbox tidak mendukung setSelectionRange)
        if (/^(text|search)$/.test(el.type) && el.value) {
          try { el.setSelectionRange(el.value.length, el.value.length); } catch (_) { /* abaikan */ }
        }
      }
    }
  }

  function viewSinkron(hasil) {
    const s = st.sinkron;
    if (!s) return null;
    const beda = s.jumlahHalaman != null && s.jumlahHalaman !== hasil.length;
    return h('section', { class: `sinkron${beda || s.tidakCocok.length ? ' beda' : ''}` },
      h('div', { class: 'sinkron-judul' }, s.terbaca.length ? '✓ Mengikuti filter di halaman' : 'Filter halaman tidak terbaca'),
      s.terbaca.length ? h('ul', {}, s.terbaca.map(([a, b]) => h('li', {}, h('b', {}, `${a}: `), b)))
        : h('p', {}, 'Semua formasi ditampilkan. Atur filter di bawah, atau pilih filter di halaman lalu klik "Ikuti filter halaman".'),
      s.tidakCocok.length > 0 && h('p', {}, `Tidak cocok dengan data: ${s.tidakCocok.join('; ')}`),
      beda && h('p', {}, `Halaman menunjukkan ${fmt(s.jumlahHalaman)} formasi, panel ${fmt(hasil.length)}. Periksa lagi filter di bawah sebelum mengunduh.`),
      h('div', { class: 'sinkron-aksi' },
        h('button', { type: 'button', class: 'kecil', onclick: () => { ikutiHalaman(true); render(); } }, '↻ Ikuti filter halaman')));
  }

  function viewFilter() {
    const hasil = S.saring(st.baris, st.f);
    const waktu = new Date(st.waktu);
    return [
      h('p', { class: 'diperbarui' }, `Data per ${waktu.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} ` +
        `pukul ${waktu.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}. Centang = ikut diunduh.`),
      viewSinkron(hasil),
      h('section', { class: 'filter' },
        h('input', { type: 'search', name: 'cari', placeholder: 'Kata kunci: jabatan, instansi, lokasi…', value: st.f.cari,
          oninput: (e) => { st.f.cari = e.target.value; render(); } }),
        h('input', { type: 'search', name: 'pendidikan', placeholder: 'Pendidikan memuat… (mis. agroteknologi, S-1 pertanian)', value: st.f.pendidikan,
          oninput: (e) => { st.f.pendidikan = e.target.value; render(); } })),
      h('div', { class: 'ringkas' },
        h('div', { class: 'ringkas-angka' }, h('b', {}, fmt(hasil.length)), ` formasi · total kebutuhan ${fmt(S.totalKebutuhan(hasil))}`)),
      h('div', { class: 'label-bagian' }, 'Filter rinci (bisa pilih banyak)'),
      S.DIMENSI.map(viewDimensi),
      h('button', { type: 'button', class: 'reset', onclick: () => { st.f = { cari: '', pendidikan: '', keluar: {} }; render(); } }, 'Reset semua filter'),
      h('div', { class: 'label-bagian' }, 'Pilihan unduhan'),
      h('label', { class: 'cek' }, h('input', { type: 'checkbox', checked: st.jobdesc, onchange: (e) => { st.jobdesc = e.target.checked; render(); } }),
        'Sertakan uraian tugas (jobdesc) di Excel & CSV — matikan agar CSV lebih hemat token'),
      h('div', { class: 'pilih-csv' },
        h('span', {}, 'Kolom pendidikan di CSV:'),
        [['lengkap', 'Lengkap'], ['ringkas', 'Ringkas (hemat)'], ['tanpa', 'Tidak ikut']].map(([v, l]) => h('label', { class: 'cek' },
          h('input', { type: 'radio', name: 'pendidikan-csv', checked: st.pendidikanCsv === v, onchange: () => { st.pendidikanCsv = v; render(); } }), l))),
      h('p', { class: 'kecil-ket' }, 'Ringkas: hanya jurusan yang cocok dengan kotak "Pendidikan memuat…", sisanya ditulis "(+N jurusan lain)". ' +
        'Daftar jurusan lengkap bisa memakan ±90% ukuran CSV. Kalau hasilnya ≤ 30 formasi, otomatis ditulis lengkap.'),
      h('ul', { class: 'format' },
        h('li', {}, h('b', {}, 'Excel'), ' — lengkap + lembar Ringkasan per instansi/lokasi/jabatan.'),
        h('li', {}, h('b', {}, 'PDF'), ' — tabel siap cetak (lanskap). Di jendela cetak pilih "Simpan sebagai PDF".'),
        h('li', {}, h('b', {}, 'CSV ringan'), ' — teks polos tanpa gaya, paling hemat untuk dianalisis Claude.')),
    ];
  }

  function viewDimensi(d) {
    const ops = S.opsi(st.baris, st.f, d.kunci);
    const kel = st.f.keluar[d.kunci] || new Set();
    const nMasuk = ops.filter((o) => !kel.has(o.nilai)).length;
    const buka = st.terbuka.has(d.kunci);
    const cari = (st.cariOpsi[d.kunci] || '').toLowerCase();
    const tampil = (cari ? ops.filter((o) => o.nilai.toLowerCase().includes(cari)) : ops).slice(0, 500);
    const ubah = (fn) => { const s = new Set(st.f.keluar[d.kunci] || []); fn(s); st.f.keluar[d.kunci] = s; render(); };
    return h('section', { class: `dimensi${buka ? ' buka' : ''}` },
      h('button', { type: 'button', class: 'dimensi-kepala', 'aria-expanded': String(buka),
        onclick: () => { buka ? st.terbuka.delete(d.kunci) : st.terbuka.add(d.kunci); render(); } },
      h('span', {}, d.label),
      h('span', { class: `dimensi-ket${nMasuk < ops.length ? ' aktif' : ''}` },
        nMasuk < ops.length ? (nMasuk === 1 ? ops.find((o) => !kel.has(o.nilai)).nilai.slice(0, 40) : `${nMasuk} dari ${ops.length} dipilih`) : `Semua (${ops.length})`),
      h('span', { class: 'panah' }, buka ? '▴' : '▾')),
      buka && h('div', { class: 'dimensi-isi' },
        h('div', { class: 'dimensi-alat' },
          ops.length > 10 && h('input', { type: 'search', name: `cari-${d.kunci}`, placeholder: `Cari ${d.label.toLowerCase()}…`,
            value: st.cariOpsi[d.kunci] || '', oninput: (e) => { st.cariOpsi[d.kunci] = e.target.value; render(); } }),
          h('button', { type: 'button', onclick: () => ubah((s) => tampil.forEach((o) => s.delete(o.nilai))) }, 'Centang semua'),
          h('button', { type: 'button', onclick: () => ubah((s) => tampil.forEach((o) => s.add(o.nilai))) }, 'Hapus centang'),
          ops.length > 1 && h('button', { type: 'button', onclick: () => ubah((s) => tampil.forEach((o) => (s.has(o.nilai) ? s.delete(o.nilai) : s.add(o.nilai)))) }, 'Balik')),
        h('ul', { class: 'opsi' }, tampil.map((o) => h('li', { class: o.n ? '' : 'nol' },
          h('label', {},
            h('input', { type: 'checkbox', checked: !kel.has(o.nilai), onchange: (e) => ubah((s) => (e.target.checked ? s.delete(o.nilai) : s.add(o.nilai))) }),
            h('span', { class: 'opsi-nama' }, o.nilai),
            h('span', { class: 'opsi-n' }, fmt(o.n)))))),
        !tampil.length && h('p', { class: 'kosong' }, 'Tidak ada pilihan yang cocok.'),
        tampil.length === 500 && h('p', { class: 'kosong' }, 'Menampilkan 500 pilihan pertama — ketik di kotak cari untuk mempersempit.')));
  }

  function viewAksi() {
    const tombol = [];
    if (st.tahap !== 'memuat') {
      const n = st.baris.length ? S.saring(st.baris, st.f).length : 0;
      if (st.baris.length) {
        tombol.push(
          h('button', { class: 'utama', type: 'button', disabled: !n, onclick: () => unduh('xlsx') }, `Excel (${fmt(n)})`),
          h('button', { class: 'utama pdf', type: 'button', disabled: !n, onclick: () => unduh('pdf') }, 'PDF'),
          h('button', { class: 'utama csv', type: 'button', disabled: !n, onclick: () => unduh('csv') }, 'CSV ringan'));
      }
      tombol.push(h('button', { class: st.baris.length ? 'kedua' : 'utama', type: 'button', onclick: muat }, st.baris.length ? 'Muat ulang data' : 'Ambil data formasi'));
    }
    return h('footer', { class: 'aksi' }, tombol,
      h('p', { class: 'aksi-ket' }, 'Hanya membaca data publik daftar formasi SSCASN. Alat bantu tidak resmi, bukan aplikasi BKN.'));
  }

  function namaBerkas(ext) {
    const t = new Date(), dua = (x) => String(x).padStart(2, '0');
    const tgl = `${t.getFullYear()}-${dua(t.getMonth() + 1)}-${dua(t.getDate())} ${dua(t.getHours())}.${dua(t.getMinutes())}`;
    const filt = S.teksFilter(st.f, st.baris).map(([, v]) => v).filter((v) => !/^Semua kecuali/.test(v) && !v.includes(';'));
    const label = filt.length ? filt.join(' - ').slice(0, 90) : 'Semua';
    return `Formasi SSCASN - ${label} - ${tgl}.${ext}`.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ');
  }

  function simpan(isi, tipe, nama) {
    const url = URL.createObjectURL(new Blob([isi], { type: tipe }));
    const a = h('a', { href: url, download: nama });
    akar.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }

  function unduh(jenis) {
    const baris = S.saring(st.baris, st.f);
    const meta = { waktu: new Date().toISOString(), total: st.total };
    const opsiK = { jobdesc: st.jobdesc };
    if (jenis === 'xlsx') {
      simpan(window.AsistenExcel.buat(S.susun(meta, baris, st.f, st.baris, opsiK)),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', namaBerkas('xlsx'));
    } else if (jenis === 'csv') {
      simpan('\ufeff' + S.csv(baris, { ...opsiK, pendidikan: st.pendidikanCsv === 'ringkas' && baris.length <= 30 ? 'lengkap' : st.pendidikanCsv, kataPendidikan: st.f.pendidikan }), 'text/csv;charset=utf-8', namaBerkas('csv'));
    } else {
      const url = URL.createObjectURL(new Blob([S.htmlPdf(meta, baris, st.f, st.baris)], { type: 'text/html;charset=utf-8' }));
      const w = window.open(url, '_blank');
      if (!w) st.galat = 'Jendela PDF diblokir browser. Izinkan pop-up untuk sscasn.bkn.go.id lalu coba lagi.';
      else {
        st.galat = '';
        const cetak = () => { try { setTimeout(() => w.print(), 400); } catch (_) { /* pengguna tekan Ctrl+P */ } };
        try { if (w.document.readyState === 'complete' && w.location.href !== 'about:blank') cetak(); else w.addEventListener('load', cetak); } catch (_) { /* abaikan */ }
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      render();
    }
  }
})();
