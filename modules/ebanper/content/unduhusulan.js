// ================= TOMBOL "UNDUH USULAN (FILTER LANJUTAN)" DI DAFTAR USULAN E-BANPER ================= \\
// Hanya muncul di /penyuluh/daftar-usulan. Mengambil SEMUA baris tabel Daftar Usulan (per 100 baris, GET saja),
// lalu filter multi-pilih di sisi browser (mis. semua kecuali Draft & Rejected) dan unduh Excel.
// Tidak pernah mengirim, mengubah, atau menghapus usulan.

(function () {
  'use strict';
  if (!/^\/penyuluh\/daftar-usulan\/?$/.test(location.pathname)) return;
  if (window.__asistenEbanperUsulan) return;
  window.__asistenEbanperUsulan = true;

  const API = window.EbanperApi, U = window.EbanperUsulan;
  const PER_HAL = 100, MAKS_HAL = 300;

  const st = {
    buka: false, tahap: 'awal', // awal | memuat | siap
    baris: [], total: 0, kabupaten: '', waktu: null, progres: '', galat: '', berhenti: false,
    f: { cari: '', keluar: {} }, preset: 'semua', terbuka: new Set(['status']), cariOpsi: {},
  };
  const sibuk = () => st.tahap === 'memuat';
  const fmt = (n) => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });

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
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  // ─── Kerangka laci ─────────────────────────────────────────────────────────
  const host = h('div', { id: 'asisten-ebanper-usulan' });
  const akar = host.attachShadow({ mode: 'open' });
  akar.append(
    h('link', { rel: 'stylesheet', href: chrome.runtime.getURL('modules/ebanper/content/panel.css') }),
    h('link', { rel: 'stylesheet', href: chrome.runtime.getURL('modules/ebanper/content/unduhusulan.css') }));
  const fab = h('button', { class: 'fab fab-usulan', type: 'button', onclick: () => setBuka(true),
    title: 'Asisten PPL — Unduh daftar usulan dengan filter lanjutan' }, '⬇ Unduh Usulan');
  const latar = h('div', { class: 'latar', onclick: () => setBuka(false) });
  const laci = h('aside', { class: 'laci', role: 'dialog', 'aria-label': 'Unduh Usulan CPCL' });
  akar.append(fab, latar, laci);
  document.body.append(host);

  // Tombol di samping "Export Excel" bawaan (kalau ketemu); tombol melayang tetap ada sebagai cadangan
  let tombolSisip = null;
  function sisipTombol() {
    if (tombolSisip && tombolSisip.isConnected) return true;
    const asli = [...document.querySelectorAll('button, a')].find((e) => /export\s*excel/i.test(e.textContent || ''));
    if (!asli) return false;
    const wadah = h('span', { id: 'asisten-ebanper-usulan-tombol', style: 'display:inline-block;margin-left:8px;vertical-align:middle' });
    const sr = wadah.attachShadow({ mode: 'open' });
    sr.append(h('style', {}, `button{font:600 13px "Public Sans",system-ui,sans-serif;padding:7px 14px;border:0;border-radius:6px;
      background:#008d4c;color:#fff;cursor:pointer;box-shadow:0 2px 6px rgba(0,141,76,.3)}button:hover{background:#00733e}`),
    h('button', { type: 'button', onclick: () => setBuka(true), title: 'Asisten PPL: unduh semua usulan dengan filter multi-pilih' },
      '⬇ Unduh Usulan (Filter Lanjutan)'));
    asli.insertAdjacentElement('afterend', wadah);
    tombolSisip = wadah;
    return true;
  }
  let coba = 0;
  const pantauTombol = setInterval(() => { if (sisipTombol() || ++coba > 40) clearInterval(pantauTombol); }, 500);
  new MutationObserver(() => { if (tombolSisip && !tombolSisip.isConnected) sisipTombol(); })
    .observe(document.body, { childList: true, subtree: true });

  window.Asisten.pantau('ebanper', (nyala) => {
    if (!nyala && st.buka) setBuka(false);
    host.style.display = nyala ? '' : 'none';
    if (tombolSisip) tombolSisip.style.display = nyala ? 'inline-block' : 'none';
  });

  function setBuka(b) {
    st.buka = b;
    laci.classList.toggle('buka', b);
    latar.classList.toggle('buka', b);
    fab.hidden = b;
    if (b && st.tahap === 'awal') return muat();
    render();
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.buka) setBuka(false); });

  // ─── Ambil semua halaman tabel ─────────────────────────────────────────────
  function teksSel(td) {
    const c = td.cloneNode(true);
    c.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    c.querySelectorAll('span, div, small, a, b, strong, i').forEach((e) => e.after(' '));
    return c.textContent;
  }

  async function muat() {
    Object.assign(st, { tahap: 'memuat', galat: '', progres: 'Menyiapkan…', berhenti: false });
    render();
    const baris = [];
    try {
      let header = null, pertamaSebelum = null;
      for (let hal = 1; hal <= MAKS_HAL; hal++) {
        if (st.berhenti) throw new Error('dihentikan');
        st.progres = `Membaca halaman ${hal} · ${baris.length} usulan terbaca…`;
        render();
        const html = await API.ambilHtml(`/penyuluh/daftar-usulan/table?per_page=${PER_HAL}&page=${hal}`);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        if (!header) header = [...doc.querySelectorAll('thead th')].map((th) => th.textContent);
        if (!header.length) throw new Error('Tabel Daftar Usulan tidak ditemukan. Pastikan Anda login sebagai penyuluh.');
        const tr = [...doc.querySelectorAll('tbody tr')].filter((r) => r.children.length >= 20);
        if (!tr.length) break;
        const hasil = tr.map((r) => {
          const a = r.querySelector('a[href*="readiness-criteria"]');
          return U.barisDariSel(header, [...r.children].map(teksSel), a && a.getAttribute('href'));
        });
        const kunciPertama = `${hasil[0].noreg}|${hasil[0].idRc}`;
        if (kunciPertama === pertamaSebelum) break; // server mengulang halaman yang sama
        pertamaSebelum = kunciPertama;
        baris.push(...hasil);
        if (tr.length < PER_HAL) break;
      }
      const kab = baris.find((b) => b.kabupaten);
      Object.assign(st, {
        baris, total: baris.length, waktu: new Date().toISOString(), tahap: 'siap',
        kabupaten: kab ? window.EbanperLaporan.rapikanWilayah(`Kab. ${kab.kabupaten.replace(/^Kota /, '')}`) : '',
      });
      if (!baris.length) st.galat = 'Tidak ada usulan yang terbaca dari akun ini.';
      terapkanPreset(st.preset);
    } catch (e) {
      console.error('[Asisten e-Banper usulan]', e);
      st.galat = e.message === 'dihentikan' ? 'Pengambilan dihentikan. Klik "Muat ulang data" untuk mengambil semua usulan.'
        : e instanceof API.SesiHabis || e instanceof API.ServerSibuk ? e.message : `Terjadi kesalahan: ${e.message}`;
      st.tahap = st.baris.length ? 'siap' : 'awal';
    }
    render();
  }

  function terapkanPreset(id) {
    st.preset = id;
    st.f.keluar.status = U.presetStatus(id, st.baris);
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
          h('div', { class: 'judul' }, 'Unduh Usulan CPCL'),
          h('div', { class: 'sub' }, st.kabupaten
            ? `${st.kabupaten} · ${fmt(st.total)} usulan terbaca` : 'Filter lanjutan · semua halaman sekaligus')),
        h('button', { class: 'tutup', type: 'button', 'aria-label': 'Tutup', onclick: () => setBuka(false) }, '✕')),
      h('div', { class: 'isi' },
        st.galat && h('div', { class: 'galat', role: 'alert' }, st.galat),
        sibuk() && h('section', { class: 'progres', 'aria-live': 'polite' },
          h('div', { class: 'progres-judul' }, 'Mengambil semua usulan…'),
          h('div', { class: 'progres-ket' }, st.progres),
          h('div', { class: 'progres-ket kecil' }, 'Hanya membaca tabel Daftar Usulan, tidak ada usulan yang dikirim atau diubah.')),
        st.tahap === 'siap' && st.baris.length && viewFilter()),
      viewAksi());
    const isiBaru = laci.querySelector('.isi');
    if (isiBaru && posisi) isiBaru.scrollTop = posisi;
    if (fokus) {
      const el = akar.querySelector(`[name="${fokus}"]`);
      if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); }
    }
  }

  function viewFilter() {
    const hasil = U.saring(st.baris, st.f);
    const perGrup = { lolos: 0, proses: 0, tolak: 0, draft: 0 };
    for (const b of hasil) perGrup[b.grup]++;
    const waktu = new Date(st.waktu);

    const preset = h('div', { class: 'preset' }, U.PRESET.map((p) => h('button', {
      type: 'button', class: st.preset === p.id ? 'aktif' : '',
      onclick: () => { terapkanPreset(p.id); render(); },
    }, p.label)));

    const ringkas = h('div', { class: 'ringkas' },
      h('div', { class: 'ringkas-angka' }, h('b', {}, fmt(hasil.length)), ` dari ${fmt(st.total)} usulan akan diunduh`),
      h('div', { class: 'ringkas-chip' },
        h('span', { class: 'chip hijau' }, `Verified/Final ${perGrup.lolos}`),
        h('span', { class: 'chip kuning' }, `Diproses ${perGrup.proses}`),
        h('span', { class: 'chip merah' }, `Rejected ${perGrup.tolak}`),
        h('span', { class: 'chip abu' }, `Draft ${perGrup.draft}`)));

    const grup = U.DIMENSI.map((d) => viewDimensi(d));
    return [
      h('p', { class: 'diperbarui' }, `Data per ${waktu.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} ` +
        `pukul ${waktu.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}. Centang = ikut diunduh, hilangkan centang = dikecualikan.`),
      h('div', { class: 'label-bagian' }, 'Pilihan cepat status'),
      preset,
      h('section', { class: 'filter' },
        h('input', { type: 'search', name: 'cari', placeholder: 'Cari no reg, nama poktan, pengusul, desa, bantuan…', value: st.f.cari,
          oninput: (e) => { st.f.cari = e.target.value; render(); } })),
      ringkas,
      h('div', { class: 'label-bagian' }, 'Filter rinci (bisa pilih banyak)'),
      grup,
      h('button', { type: 'button', class: 'reset', onclick: () => { st.f = { cari: '', keluar: {} }; st.preset = 'semua'; render(); } },
        'Reset semua filter'),
    ];
  }

  function viewDimensi(d) {
    const ops = U.opsi(st.baris, st.f, d.kunci);
    const kel = st.f.keluar[d.kunci] || new Set();
    const nKeluar = ops.filter((o) => kel.has(o.nilai)).length;
    const buka = st.terbuka.has(d.kunci);
    const cari = (st.cariOpsi[d.kunci] || '').toLowerCase();
    const tampil = cari ? ops.filter((o) => o.nilai.toLowerCase().includes(cari)) : ops;
    const ubah = (fn) => {
      const s = new Set(st.f.keluar[d.kunci] || []);
      fn(s);
      st.f.keluar[d.kunci] = s;
      if (d.kunci === 'status') st.preset = '';
      render();
    };
    return h('section', { class: `dimensi${buka ? ' buka' : ''}` },
      h('button', { type: 'button', class: 'dimensi-kepala', 'aria-expanded': String(buka),
        onclick: () => { buka ? st.terbuka.delete(d.kunci) : st.terbuka.add(d.kunci); render(); } },
      h('span', {}, d.label),
      h('span', { class: `dimensi-ket${nKeluar ? ' aktif' : ''}` },
        nKeluar ? `${ops.length - nKeluar} dari ${ops.length} dipilih` : `Semua (${ops.length})`),
      h('span', { class: 'panah' }, buka ? '▴' : '▾')),
      buka && h('div', { class: 'dimensi-isi' },
        h('div', { class: 'dimensi-alat' },
          ops.length > 10 && h('input', { type: 'search', name: `cari-${d.kunci}`, placeholder: `Cari ${d.label.toLowerCase()}…`,
            value: st.cariOpsi[d.kunci] || '', oninput: (e) => { st.cariOpsi[d.kunci] = e.target.value; render(); } }),
          h('button', { type: 'button', onclick: () => ubah((s) => tampil.forEach((o) => s.delete(o.nilai))) }, 'Centang semua'),
          h('button', { type: 'button', onclick: () => ubah((s) => tampil.forEach((o) => s.add(o.nilai))) }, 'Hapus centang'),
          ops.length > 1 && h('button', { type: 'button', title: 'Balik pilihan', onclick: () => ubah((s) => tampil.forEach((o) => (s.has(o.nilai) ? s.delete(o.nilai) : s.add(o.nilai)))) }, 'Balik')),
        h('ul', { class: 'opsi' }, tampil.map((o) => h('li', { class: o.n ? '' : 'nol' },
          h('label', {},
            h('input', { type: 'checkbox', checked: !kel.has(o.nilai),
              onchange: (e) => ubah((s) => (e.target.checked ? s.delete(o.nilai) : s.add(o.nilai))) }),
            h('span', { class: `opsi-nama${d.kunci === 'status' ? ` st-${U.grupStatus(o.nilai)}` : ''}` }, o.nilai),
            h('span', { class: 'opsi-n' }, fmt(o.n)))))),
        !tampil.length && h('p', { class: 'kosong' }, 'Tidak ada pilihan yang cocok.')));
  }

  function viewAksi() {
    const tombol = [];
    if (sibuk()) {
      tombol.push(h('button', { class: 'kedua', type: 'button', disabled: st.berhenti, onclick: () => { st.berhenti = true; render(); } },
        st.berhenti ? 'Menghentikan…' : 'Hentikan'));
    } else {
      const n = st.baris.length ? U.saring(st.baris, st.f).length : 0;
      if (st.baris.length) tombol.push(h('button', { class: 'utama', type: 'button', disabled: !n, onclick: unduh }, `Unduh Excel (${fmt(n)} usulan)`));
      tombol.push(h('button', { class: st.baris.length ? 'kedua' : 'utama', type: 'button', onclick: muat }, st.baris.length ? 'Muat ulang data' : 'Ambil semua usulan'));
    }
    return h('footer', { class: 'aksi' }, tombol,
      h('p', { class: 'aksi-ket' }, 'Hanya membaca data e-Banper dengan akun Anda. Alat bantu tidak resmi, bukan aplikasi Kementerian Pertanian.'));
  }

  function unduh() {
    const baris = U.saring(st.baris, st.f);
    const t = new Date();
    const dua = (x) => String(x).padStart(2, '0');
    const tgl = `${t.getFullYear()}-${dua(t.getMonth() + 1)}-${dua(t.getDate())} ${dua(t.getHours())}.${dua(t.getMinutes())}`;
    const isi = window.AsistenExcel.buat(U.susun({ kabupaten: st.kabupaten, waktu: t.toISOString(), total: st.total }, baris, st.f));
    const url = URL.createObjectURL(new Blob([isi], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const label = st.preset ? (U.PRESET.find((p) => p.id === st.preset) || {}).label : 'Filter Khusus';
    const nama = `Usulan e-Banper - ${(st.kabupaten || 'Kabupaten')} - ${label || 'Filter'} - ${tgl}.xlsx`.replace(/[\\/:*?"<>|]/g, '');
    const a = h('a', { href: url, download: nama });
    akar.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
})();
