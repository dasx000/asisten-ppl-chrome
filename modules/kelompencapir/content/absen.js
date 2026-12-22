// ================= KELOMPENCAPIR · HALAMAN ABSENSI · FILTER KABUPATEN & KECAMATAN ================= \\
// Halaman Absensi mengunci Kabupaten & Kecamatan dan memaku query tabel ke wilayah sendiri (lihat absenhook.js).
// Modul ini: (1) membuka & mengisi dropdown Kabupaten → Kecamatan → Desa dari API wilayah situs, (2) menyuntik
// hook konteks-halaman yang menimpa parameter permintaan DataTable sesuai pilihan, (3) memicu muat ulang tabel
// saat filter diganti. Dibuat terpisah dari halaman Rekap karena cara muat ulang datanya berbeda.

(function () {
  'use strict';
  if (window.__asistenKelompencapirAbsen) return;
  window.__asistenKelompencapirAbsen = true;
  // Hanya di halaman Absensi.
  if (!/\/kelompencapir\/absen\/?$/.test(location.pathname)) return;

  const API_KAB = '/kelompencapir/api/wilayah/kabupaten?provinsi_kode=';
  const API_KEC = '/kelompencapir/api/wilayah/kecamatan?kabupaten_kode=';
  const API_DESA = '/kelompencapir/api/wilayah/desa?kecamatan_kode=';
  const PROV_BAWAAN = '18'; // Lampung

  const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

  async function cariSelect(id, batas = 15000) {
    const mulai = Date.now();
    while (Date.now() - mulai < batas) {
      const el = document.getElementById(id);
      if (el) return el;
      await tunggu(300);
    }
    return null;
  }

  async function ambil(url) {
    let galat;
    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error('Format wilayah tidak dikenal');
        return data;
      } catch (e) { galat = e; await tunggu(1000); }
    }
    throw galat;
  }

  // ─── Lencana "Asisten PPL" ──────────────────────────────────────────────
  const WARNA = {
    memuat: ['#fff7e6', '#b26a00', '#f0c36d'],
    aktif: ['#e8f5ee', '#14733f', '#9fd5b5'],
    galat: ['#fdecec', '#b42318', '#f3a8a2'],
  };
  let lencana = null;
  function pasangLencana(ref) {
    if (lencana && lencana.isConnected) return lencana;
    lencana = document.createElement('span');
    lencana.id = 'asisten-ppl-absen';
    Object.assign(lencana.style, {
      display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: '8px', padding: '1px 8px',
      borderRadius: '999px', border: '1px solid', fontSize: '11px', fontWeight: '600', lineHeight: '18px',
      verticalAlign: 'middle', whiteSpace: 'nowrap', userSelect: 'none',
    });
    const wadah = ref.closest('.col, [class*="col-"], .form-group, .mb-3') || ref.parentElement;
    const label = (ref.id && document.querySelector(`label[for="${ref.id}"]`)) || (wadah && wadah.querySelector('label'));
    if (label) label.append(lencana); else ref.after(lencana);
    return lencana;
  }
  function setLencana(ref, tahap, teks, judul, onclick) {
    const el = pasangLencana(ref);
    const [bg, fg, bd] = WARNA[tahap];
    Object.assign(el.style, { background: bg, color: fg, borderColor: bd, cursor: onclick ? 'pointer' : 'default' });
    el.textContent = teks; el.title = judul; el.onclick = onclick || null;
  }
  function hapusLencana() { if (lencana) { lencana.remove(); lencana = null; } }

  // ─── Isi dropdown ────────────────────────────────────────────────────────
  function isiOpsi(sel, items, labelSemua, kodeKey, namaKey) {
    const frag = document.createDocumentFragment();
    if (labelSemua !== null) frag.append(new Option(labelSemua, ''));
    items.forEach((it) => frag.append(new Option(it[namaKey], it[kodeKey])));
    sel.replaceChildren(frag);
  }
  async function muatKec(kec, kabKode, pilih) {
    if (!kabKode) { kec.replaceChildren(new Option('-- Semua Kecamatan --', '')); kec.value = ''; return 0; }
    const data = await ambil(API_KEC + encodeURIComponent(kabKode));
    isiOpsi(kec, data, '-- Semua Kecamatan --', 'kecamatan_kode', 'kecamatan_nama');
    kec.value = [...kec.options].some((o) => o.value === pilih) ? pilih : '';
    return data.length;
  }
  async function muatDesa(desa, kecKode, pilih) {
    if (!kecKode) { desa.replaceChildren(new Option('-- Semua Desa --', '')); desa.value = ''; return 0; }
    const data = await ambil(API_DESA + encodeURIComponent(kecKode));
    isiOpsi(desa, data, '-- Semua Desa --', 'desa_kode', 'desa_nama');
    desa.value = [...desa.options].some((o) => o.value === pilih) ? pilih : '';
    return data.length;
  }

  // ─── Hook konteks halaman & muat ulang tabel ──────────────────────────────
  function suntikHook() {
    if (document.getElementById('asisten-absen-hook')) return;
    const s = document.createElement('script');
    s.id = 'asisten-absen-hook';
    s.src = chrome.runtime.getURL('modules/kelompencapir/page/absenhook.js');
    (document.head || document.documentElement).appendChild(s);
  }
  let timerMuat = null;
  function muatUlang() {
    clearTimeout(timerMuat);
    timerMuat = setTimeout(() => document.dispatchEvent(new CustomEvent('asisten-absen-reload')), 120);
  }

  let asli = null;      // snapshot dropdown bawaan untuk dikembalikan saat modul dimatikan
  let terbuka = false;
  let penjaga = null;
  let sibuk = false;

  function snapshot(el) { return { opsi: [...el.options].map((o) => o.cloneNode(true)), nilai: el.value, kunci: el.disabled }; }
  function pulihkan(el, s) {
    el.replaceChildren(...s.opsi.map((o) => o.cloneNode(true)));
    el.value = s.nilai; el.disabled = s.kunci; el.removeAttribute('title');
    el.style.outline = ''; el.style.outlineOffset = '';
  }
  function bukaKunci(el) {
    el.disabled = false; el.removeAttribute('disabled');
    el.style.outline = '2px solid #9fd5b5'; el.style.outlineOffset = '1px';
  }

  async function buka(kab, kec, desa) {
    if (terbuka) return;
    setLencana(kab, 'memuat', '⏳ Asisten PPL: memuat…', 'Memuat daftar wilayah');
    const provSel = document.getElementById('filterProvinsi');
    const prov = (provSel && /^\d{2}$/.test(provSel.value) ? provSel.value : '') || PROV_BAWAAN;
    let dataKab;
    try { dataKab = await ambil(API_KAB + encodeURIComponent(prov)); }
    catch (e) {
      setLencana(kab, 'galat', '⚠ Asisten PPL: gagal, klik coba lagi',
        `Gagal memuat kabupaten (${e.message}). Klik untuk coba lagi.`, () => { terbuka = false; buka(kab, kec, desa); });
      return;
    }
    if (!asli) asli = { kab: snapshot(kab), kec: snapshot(kec), desa: snapshot(desa) };

    // Kabupaten: daftar semua, pertahankan kabupaten sendiri sbg pilihan awal (aktivasi netral).
    isiOpsi(kab, dataKab, '-- Semua Kabupaten --', 'kabupaten_kode', 'kabupaten_nama');
    bukaKunci(kab);
    kab.title = 'Dibuka oleh Asisten PPL: bisa pilih kabupaten lain se-provinsi';
    kab.value = [...kab.options].some((o) => o.value === asli.kab.nilai) ? asli.kab.nilai : kab.options[0].value;
    // Kecamatan & Desa: pertahankan wilayah sendiri bila ada → tampilan awal sama seperti bawaan.
    try {
      await muatKec(kec, kab.value, asli.kec.nilai);
      bukaKunci(kec); kec.title = 'Dibuka oleh Asisten PPL';
      await muatDesa(desa, kec.value, asli.desa.nilai);
      bukaKunci(desa); desa.title = 'Dibuka oleh Asisten PPL';
    } catch (e) {
      setLencana(kab, 'galat', '⚠ Asisten PPL: gagal muat kecamatan/desa, klik coba lagi',
        `Gagal memuat wilayah (${e.message}). Klik untuk coba lagi.`, () => { terbuka = false; tutup(kab, kec, desa); buka(kab, kec, desa); });
      return;
    }

    document.documentElement.setAttribute('data-asisten-absen', 'on');
    suntikHook();
    setLencana(kab, 'aktif', `🔓 Asisten PPL · ${dataKab.length} kabupaten`,
      'Filter Kabupaten & Kecamatan dibuka oleh ekstensi Asisten PPL (bukan fitur bawaan halaman Absensi). Matikan lewat ikon ekstensi di toolbar.');
    terbuka = true;

    // Ganti kabupaten → muat ulang kecamatan (Semua) + reset desa + reload tabel.
    if (!kab.__asistenAbsenBound) {
      kab.__asistenAbsenBound = true;
      kab.addEventListener('change', async () => {
        if (!terbuka || sibuk) return; sibuk = true;
        setLencana(kab, 'memuat', '⏳ Asisten PPL: memuat kecamatan…', 'Memuat kecamatan kabupaten baru');
        try { await muatKec(kec, kab.value, ''); await muatDesa(desa, '', ''); muatUlang(); }
        catch (e) { console.warn('[Asisten PPL] gagal muat kecamatan:', e); }
        finally {
          sibuk = false;
          setLencana(kab, 'aktif', `🔓 Asisten PPL · ${kab.options.length} kabupaten`,
            'Filter Kabupaten & Kecamatan dibuka oleh ekstensi Asisten PPL.');
        }
      });
    }
    // Ganti kecamatan → muat ulang desa (Semua) + reload.
    if (!kec.__asistenAbsenBound) {
      kec.__asistenAbsenBound = true;
      kec.addEventListener('change', async () => {
        if (!terbuka || sibuk) return; sibuk = true;
        try { await muatDesa(desa, kec.value, ''); muatUlang(); }
        catch (e) { console.warn('[Asisten PPL] gagal muat desa:', e); }
        finally { sibuk = false; }
      });
    }
    // Ganti desa → reload.
    if (!desa.__asistenAbsenBound) {
      desa.__asistenAbsenBound = true;
      desa.addEventListener('change', () => { if (terbuka) muatUlang(); });
    }

    // Jaga kalau situs mengunci ulang dropdown.
    penjaga = new MutationObserver(() => {
      if (!terbuka) return;
      [kab, kec, desa].forEach((el) => { if (el.disabled) { el.disabled = false; el.removeAttribute('disabled'); } });
    });
    [kab, kec, desa].forEach((el) => penjaga.observe(el, { attributes: true, attributeFilter: ['disabled'] }));
    // Aktivasi netral: nilai dropdown = wilayah sendiri, jadi tidak perlu reload paksa di sini.
  }

  function tutup(kab, kec, desa) {
    hapusLencana();
    if (!terbuka) { if (asli) { pulihkan(kab, asli.kab); pulihkan(kec, asli.kec); pulihkan(desa, asli.desa); } return; }
    terbuka = false;
    if (penjaga) { penjaga.disconnect(); penjaga = null; }
    document.documentElement.setAttribute('data-asisten-absen', 'off');
    if (!asli) return;
    pulihkan(kab, asli.kab); pulihkan(kec, asli.kec); pulihkan(desa, asli.desa);
    muatUlang(); // kembali ke tampilan wilayah sendiri
  }

  (async () => {
    const kab = await cariSelect('filterKabupaten');
    const kec = document.getElementById('filterKecamatan');
    const desa = document.getElementById('filterDesa');
    if (!kab || !kec || !desa) return;
    window.Asisten.pantau('kelompencapirabsen', (nyala) => (nyala ? buka(kab, kec, desa) : tutup(kab, kec, desa)));
  })();
})();
