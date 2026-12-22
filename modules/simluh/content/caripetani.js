// ================= KARTU "CARI PETANI" DI HALAMAN LIST KELOMPOK TANI SIMLUH ================= \\
// Cari nama (atau NIK / No HP) anggota di semua poktan kecamatan, dengan filter kampung (desa).
// Data diambil dari halaman daftar anggota tiap poktan (GET, hanya membaca), dimuat sekali per buka halaman.
// Data berisi NIK: hanya disimpan di memori tab ini, tidak disimpan di browser. Yang diingat hanya kampung terakhir.

(function () {
  'use strict';
  if (window.__asistenSimluhCariPetani) return;
  window.__asistenSimluhCariPetani = true;
  if (!/^\/listpoktan\/?$/i.test(location.pathname)) return;
  const tabelAsli = document.getElementById('tblPoktan');
  if (!tabelAsli) return;

  const U = window.SimluhUnduhPoktan, C = window.SimluhCariPetani;
  const PARALEL = 4, BATAS_TAMPIL = 200;

  function h(tag, props, ...anak) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'selected') el.selected = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of anak.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  class SesiHabis extends Error {
    constructor() { super('Sesi login SIMLUH habis. Login ulang, lalu buka lagi List Kelompok Tani.'); }
  }
  const halamanLogin = (teks) => /name=["']password["']/i.test(teks) && /name=["']username["']/i.test(teks);
  const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

  /** GET halaman (sesi login) → Document. Ulang 2x untuk error sementara. */
  async function ambilDoc(url) {
    const jeda = [2000, 6000];
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(url, { credentials: 'include', cache: 'no-store' });
        if (r.status >= 500) throw new TypeError(`server SIMLUH bermasalah (HTTP ${r.status})`);
        if (r.status >= 400) throw new Error(`ditolak server (HTTP ${r.status})`);
        const teks = await r.text();
        if (halamanLogin(teks)) throw new SesiHabis();
        return new DOMParser().parseFromString(teks, 'text/html');
      } catch (e) {
        if (!(e instanceof TypeError) || i >= jeda.length) throw e instanceof TypeError ? new Error(e.message || 'koneksi terputus') : e;
        await tidur(jeda[i]);
      }
    }
  }

  const st = { buka: true, poktan: [], desa: [], kec: '', siap: false, galatDaftar: '',
    kueri: '', kampung: '', memuat: false, p: null, gagal: [], galat: '', cache: new Map() };
  const kunciKampung = () => `simluh.cariPetani.kampung.${new URLSearchParams(location.search).get('kode_kec') || 'x'}`;

  // ─── Kerangka ──────────────────────────────────────────────────────────────
  const host = h('div', { id: 'asisten-simluh-caripetani' });
  const akar = host.attachShadow({ mode: 'open' });
  akar.append(h('link', { rel: 'stylesheet', href: chrome.runtime.getURL('modules/simluh/content/caripetani.css') }));
  const kartu = h('section', { class: 'kartu' });
  akar.append(kartu);
  const kartuUnduh = document.getElementById('asisten-simluh-unduhpoktan');
  const kartuTabel = tabelAsli.closest('.card');
  const baris = kartuTabel && kartuTabel.closest('.row');
  if (kartuUnduh) kartuUnduh.before(host);
  else if (baris) baris.before(host);
  else if (kartuTabel) kartuTabel.before(host);
  else tabelAsli.before(host);

  window.Asisten.pantau('simluh', (nyala) => { host.style.display = nyala ? '' : 'none'; });

  // ─── Daftar poktan & kampung ───────────────────────────────────────────────
  async function muatDaftar() {
    try {
      const doc = await ambilDoc(location.href);
      st.poktan = U.uraiDaftar(doc);
      st.kec = U.namaKecamatan(doc) || U.namaKecamatan(document);
    } catch (e) {
      st.galatDaftar = e instanceof SesiHabis ? e.message : `Daftar poktan tidak terbaca: ${e.message}`;
    }
    if (!st.poktan.length && !st.galatDaftar) st.galatDaftar = 'Daftar poktan tidak terbaca. Muat ulang halaman ini.';
    st.desa = U.daftarDesa(st.poktan);
    try {
      const v = await chrome.storage.local.get(kunciKampung());
      if (st.desa.some((d) => d.desa === v[kunciKampung()])) st.kampung = v[kunciKampung()];
    } catch (e) { /* abaikan */ }
    st.siap = true;
    render();
  }

  const poktanKampung = () => st.poktan.filter((p) => !st.kampung || p.desa === st.kampung);
  const sudahDimuat = () => poktanKampung().every((p) => st.cache.has(p.ip));

  /** Muat anggota poktan di kampung terpilih yang belum ada di memori. */
  async function muatAnggota() {
    if (st.memuat || !st.siap || sudahDimuat()) return;
    st.memuat = true; st.galat = ''; st.gagal = [];
    render();
    try {
      const r = await C.muat({
        poktan: poktanKampung(), cache: st.cache, ambilDoc, paralel: PARALEL,
        onProgres: (p) => { st.p = p; renderHasil(); renderProgres(); },
        galatFatal: (e) => e instanceof SesiHabis,
      });
      st.gagal = r.gagal;
    } catch (e) {
      console.error('[Asisten SIMLUH] Cari Petani', e);
      st.galat = e instanceof SesiHabis ? e.message : `Terjadi kesalahan: ${e.message}`;
    }
    st.memuat = false;
    render();
    if (!sudahDimuat() && !st.galat && !st.gagal.length) muatAnggota(); // kampung diganti saat memuat
  }

  // ─── Tampilan ──────────────────────────────────────────────────────────────
  const elKueri = h('input', { type: 'search', class: 'cari', placeholder: 'Ketik nama petani (atau NIK / No HP)…', autocomplete: 'off',
    oninput: (e) => { st.kueri = e.target.value; muatAnggota(); renderHasil(); } });
  const elKampung = h('select', { class: 'pilih', onchange: (e) => {
    st.kampung = e.target.value;
    try { chrome.storage.local.set({ [kunciKampung()]: st.kampung }); } catch (er) { /* abaikan */ }
    if (st.kueri.trim()) muatAnggota();
    render();
  } });
  const elProgres = h('div', { class: 'progres' });
  const elHasil = h('div', { class: 'hasil' });

  function render() {
    const fokus = akar.activeElement === elKueri;
    renderIsi();
    if (fokus && !elKueri.disabled) elKueri.focus();
  }

  function renderIsi() {
    kartu.classList.toggle('tutup', !st.buka);
    const kepala = h('button', { type: 'button', class: 'kepala', 'aria-expanded': st.buka ? 'true' : 'false', onclick: () => { st.buka = !st.buka; render(); if (st.buka) elKueri.focus(); } },
      h('div', {},
        h('h3', {}, 'Cari Petani'),
        h('p', { class: 'sub' }, `Asisten PPL · cari nama anggota di semua poktan${st.kec ? ` · Kecamatan ${st.kec}` : ''}`)),
      h('span', { class: 'panah', 'aria-hidden': 'true' }, st.buka ? '▴' : '▾'));
    if (!st.buka) { kartu.replaceChildren(kepala); return; }

    elKampung.replaceChildren(
      h('option', { value: '', selected: !st.kampung }, `Semua kampung${st.desa.length ? ` (${st.desa.length})` : ''}`),
      ...st.desa.map((d) => h('option', { value: d.desa, selected: st.kampung === d.desa }, `${d.desa} · ${d.poktan} poktan`)));
    elKampung.disabled = !st.siap || !st.desa.length;
    elKueri.disabled = !st.siap || !st.poktan.length;

    kartu.replaceChildren(...[
      kepala,
      h('div', { class: 'baris-cari' },
        h('label', { class: 'kolom lebar' }, h('span', { class: 'label' }, 'Nama petani'), elKueri),
        h('label', { class: 'kolom' }, h('span', { class: 'label' }, 'Kampung'), elKampung)),
      !st.siap ? h('p', { class: 'sub' }, 'Memuat daftar poktan…') : null,
      st.galatDaftar && h('p', { class: 'galat' }, st.galatDaftar),
      elProgres,
      st.galat && h('p', { class: 'galat' }, st.galat),
      st.gagal.length > 0 && h('p', { class: 'peringatan' },
        `${st.gagal.length} poktan gagal dibaca (${st.gagal.slice(0, 3).map((g) => g.poktan).join(', ')}${st.gagal.length > 3 ? ', …' : ''}), jadi anggotanya belum ikut dicari. `,
        h('button', { type: 'button', class: 'tautan', onclick: muatAnggota }, 'Coba lagi')),
      elHasil,
    ].filter((x) => x instanceof Node));
    renderProgres();
    renderHasil();
  }

  function renderProgres() {
    const p = st.p;
    if (!st.memuat || !p) { elProgres.replaceChildren(); return; }
    elProgres.replaceChildren(
      h('div', { class: 'bar' }, h('i', { style: `width:${p.total ? Math.round((p.selesai / p.total) * 100) : 0}%` })),
      h('div', { class: 'status' }, h('span', { class: 'putar', 'aria-hidden': 'true' }),
        h('p', {}, `Membaca anggota poktan ${p.selesai}/${p.total}… hasil langsung muncul sambil berjalan.`)));
  }

  /** Tebalkan bagian nama yang cocok dengan kata kueri. */
  function sorot(nama, kueri) {
    const kata = C.normal(kueri).split(' ').filter((k) => k && !/^\d+$/.test(k));
    if (!kata.length) return [nama];
    const re = new RegExp(`(${kata.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    return nama.split(re).map((b, i) => (i % 2 ? h('mark', {}, b) : b));
  }

  function renderHasil() {
    const q = st.kueri.trim();
    if (!q || !st.siap) {
      elHasil.replaceChildren(st.siap && st.poktan.length ? h('p', { class: 'sub petunjuk' },
        `Ketik minimal 2 huruf. Kata boleh tidak berurutan dan boleh potongan, misalnya "sit nur" menemukan SITI NURAINI. ` +
        'Saat pertama mencari, anggota tiap poktan dibaca dulu (hanya sekali selama halaman ini terbuka).') : '');
      return;
    }
    if (C.normal(q).replace(/\s/g, '').length < 2) { elHasil.replaceChildren(); return; }
    const data = C.gabung(st.cache, poktanKampung());
    const hasil = C.cari(data, q, st.kampung);
    const dobel = C.hitungNik(C.gabung(st.cache, st.poktan));
    const lengkap = sudahDimuat();
    const ket = h('p', { class: 'sub ringkas' },
      hasil.length ? `${hasil.length.toLocaleString('id-ID')} anggota cocok` : (lengkap ? 'Tidak ada anggota yang cocok' : 'Belum ada yang cocok'),
      st.kampung ? ` di ${st.kampung}` : ' di semua kampung',
      lengkap ? ` · dari ${data.length.toLocaleString('id-ID')} anggota` : ' · masih membaca…',
      hasil.length > BATAS_TAMPIL ? ` · ditampilkan ${BATAS_TAMPIL} teratas, perjelas nama` : '');
    if (!hasil.length) { elHasil.replaceChildren(ket); return; }
    elHasil.replaceChildren(ket, h('div', { class: 'gulir' }, h('table', {},
      h('thead', {}, h('tr', {}, ['No', 'Nama', 'NIK', 'No HP', 'Poktan', 'Kampung'].map((t) => h('th', {}, t)))),
      h('tbody', {}, hasil.slice(0, BATAS_TAMPIL).map((a, i) => h('tr', {},
        h('td', { class: 'no' }, i + 1),
        h('td', { class: 'nama' }, sorot(a.nama, q),
          dobel[a.nik] > 1 ? h('span', { class: 'lencana', title: 'NIK ini tercatat di lebih dari satu poktan' }, `di ${dobel[a.nik]} poktan`) : null),
        h('td', { class: 'mono' }, a.nik || '–'),
        h('td', { class: 'mono' }, a.hp || '–'),
        h('td', {}, h('a', { href: a.url, target: '_blank', rel: 'noopener', title: 'Buka daftar anggota poktan ini di tab baru' }, a.poktan)),
        h('td', {}, a.desa)))))));
  }

  render();
  muatDaftar();
})();
