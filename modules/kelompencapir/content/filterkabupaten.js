// ================= KELOMPENCAPIR (survey.pertanian.go.id): BUKA FILTER KABUPATEN ================= \\
// Di halaman Rekap, dropdown Kabupaten dikunci ke kabupaten akun sendiri. Modul ini membukanya dan mengisi semua
// kabupaten di provinsi yang sama (API wilayah milik situs). Saat kabupaten diganti, modul ini memuat ulang daftar
// kecamatan untuk kabupaten itu lalu memicu situs memuat ulang daftar desa & datanya (lewat event "change"), jadi
// tidak ada data yang diubah atau dikirim. Dibuat mengikuti pola modul Filter Kecamatan.

(function () {
  'use strict';
  if (window.__asistenKelompencapirKab) return;
  window.__asistenKelompencapirKab = true;
  // Hanya aktif di halaman Rekap. Halaman lain (Absensi, dsb.) memakai kode berbeda dan filternya sudah jalan sendiri.
  if (!/\/kelompencapir\/rekap\/?$/.test(location.pathname)) return;


  const API_KAB = '/kelompencapir/api/wilayah/kabupaten?provinsi_kode=';
  const API_KEC = '/kelompencapir/api/wilayah/kecamatan?kabupaten_kode=';
  const PROV_BAWAAN = '18'; // Lampung, dipakai bila kode provinsi tidak terbaca dari halaman

  const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

  // Tunggu dropdown muncul (halaman merender filter setelah dimuat)
  async function cariSelect(id, batas = 15000) {
    const mulai = Date.now();
    while (Date.now() - mulai < batas) {
      const el = document.getElementById(id);
      if (el) return el;
      await tunggu(300);
    }
    return null;
  }

  async function ambilWilayah(url) {
    let galat;
    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error('Format data wilayah tidak dikenal');
        return data;
      } catch (e) {
        galat = e;
        await tunggu(1000);
      }
    }
    throw galat;
  }

  // ─── Penanda "Asisten PPL" di samping label Kabupaten ──────────────────────
  const WARNA = {
    memuat: ['#fff7e6', '#b26a00', '#f0c36d'],
    aktif: ['#e8f5ee', '#14733f', '#9fd5b5'],
    galat: ['#fdecec', '#b42318', '#f3a8a2'],
  };
  let lencana = null;

  function pasangLencana(kab) {
    if (lencana && lencana.isConnected) return lencana;
    lencana = document.createElement('span');
    lencana.id = 'asisten-ppl-kab';
    Object.assign(lencana.style, {
      display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: '8px', padding: '1px 8px',
      borderRadius: '999px', border: '1px solid', fontSize: '11px', fontWeight: '600', lineHeight: '18px',
      verticalAlign: 'middle', whiteSpace: 'nowrap', userSelect: 'none',
    });
    const wadah = kab.closest('.col, [class*="col-"], .form-group, .mb-3') || kab.parentElement;
    const label = (kab.id && document.querySelector(`label[for="${kab.id}"]`)) || (wadah && wadah.querySelector('label'));
    if (label) label.append(lencana);
    else kab.after(lencana);
    return lencana;
  }

  function setLencana(kab, tahap, teks, judul, onclick) {
    const el = pasangLencana(kab);
    const [bg, fg, bd] = WARNA[tahap];
    Object.assign(el.style, { background: bg, color: fg, borderColor: bd, cursor: onclick ? 'pointer' : 'default' });
    el.textContent = teks;
    el.title = judul;
    el.onclick = onclick || null;
  }

  function hapusLencana() {
    if (lencana) { lencana.remove(); lencana = null; }
  }

  let asli = null;      // salinan dropdown bawaan, untuk dikembalikan saat modul dimatikan
  let terbuka = false;
  let penjaga = null;   // MutationObserver: buka lagi kalau situs mengunci ulang
  let sibukGanti = false;

  // Saat kabupaten diganti, isi ulang dropdown Kecamatan untuk kabupaten itu, lalu minta situs memuat ulang data.
  async function gantiKabupaten(kab) {
    if (sibukGanti) return;
    sibukGanti = true;
    const kec = document.getElementById('filterKecamatan');
    const desa = document.getElementById('filterDesa');
    try {
      if (kec && kab.value) {
        setLencana(kab, 'memuat', '⏳ Asisten PPL: memuat kecamatan…', 'Memuat daftar kecamatan kabupaten baru');
        const daftarKec = await ambilWilayah(API_KEC + encodeURIComponent(kab.value));
        const frag = document.createDocumentFragment();
        frag.append(new Option('-- Semua Kecamatan --', ''));
        daftarKec.forEach((k) => frag.append(new Option(k.kecamatan_nama, k.kecamatan_kode)));
        kec.replaceChildren(frag);
        kec.disabled = false;
        kec.removeAttribute('disabled');
        kec.value = '';
        // Samakan angka pada lencana modul Filter Kecamatan bila modul itu juga aktif
        const lenKec = document.getElementById('asisten-ppl-kec');
        if (lenKec) lenKec.textContent = `🔓 Asisten PPL · ${daftarKec.length} kecamatan`;
        if (desa) desa.replaceChildren(new Option('-- Semua Desa --', ''));
        // Picu situs memuat ulang desa & data untuk "Semua Kecamatan" di kabupaten baru
        kec.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (kec) {
        // "Semua Kabupaten" dipilih: tidak ada daftar kecamatan spesifik, set ke Semua.
        kec.replaceChildren(new Option('-- Semua Kecamatan --', ''));
        kec.disabled = false;
        kec.removeAttribute('disabled');
        kec.value = '';
        const lenKec = document.getElementById('asisten-ppl-kec');
        if (lenKec) lenKec.textContent = '🔓 Asisten PPL · semua kecamatan';
        if (desa) desa.replaceChildren(new Option('-- Semua Desa --', ''));
        kec.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        // Tidak ada dropdown kecamatan: picu langsung dari kabupaten
        kab.dispatchEvent(new Event('change', { bubbles: true }));
      }
      setLencana(kab, 'aktif', `🔓 Asisten PPL · ${asli && asli.jml ? asli.jml : ''} kabupaten`.trim(),
        'Filter Kabupaten dibuka oleh ekstensi Asisten PPL (bukan fitur bawaan situs). Matikan lewat ikon ekstensi di toolbar.');
    } catch (e) {
      console.warn('[Asisten PPL] Gagal memuat kecamatan kabupaten baru:', e);
      setLencana(kab, 'galat', '⚠ Asisten PPL: gagal muat kecamatan, klik coba lagi',
        `Gagal memuat kecamatan (${e.message}). Klik untuk mencoba lagi.`, () => gantiKabupaten(kab));
    } finally {
      sibukGanti = false;
    }
  }

  async function buka(kab) {
    if (terbuka) return;
    const provSel = document.getElementById('filterProvinsi');
    const prov = (provSel && /^\d{2}$/.test(provSel.value) ? provSel.value : '') || PROV_BAWAAN;

    setLencana(kab, 'memuat', '⏳ Asisten PPL: memuat…', 'Asisten PPL sedang memuat daftar kabupaten');
    let data;
    try {
      data = await ambilWilayah(API_KAB + encodeURIComponent(prov));
    } catch (e) {
      console.warn('[Asisten PPL] Gagal memuat daftar kabupaten:', e);
      setLencana(kab, 'galat', '⚠ Asisten PPL: gagal, klik coba lagi',
        `Gagal memuat daftar kabupaten (${e.message}). Klik untuk mencoba lagi.`, () => buka(kab));
      return;
    }
    if (!asli) asli = { opsi: [...kab.options].map((o) => o.cloneNode(true)), nilai: kab.value, kunci: kab.disabled, jml: data.length };
    else asli.jml = data.length;

    const nilaiLama = kab.value;
    const frag = document.createDocumentFragment();
    frag.append(new Option('-- Semua Kabupaten --', ''));
    data.forEach((k) => frag.append(new Option(k.kabupaten_nama, k.kabupaten_kode)));
    kab.replaceChildren(frag);
    kab.disabled = false;
    kab.removeAttribute('disabled');
    kab.title = 'Dibuka oleh Asisten PPL: bisa pilih kabupaten lain di provinsi ini';
    kab.style.outline = '2px solid #9fd5b5';
    kab.style.outlineOffset = '1px';
    setLencana(kab, 'aktif', `🔓 Asisten PPL · ${data.length} kabupaten`,
      'Filter Kabupaten dibuka oleh ekstensi Asisten PPL (bukan fitur bawaan situs). Matikan lewat ikon ekstensi di toolbar.');
    // Pertahankan kabupaten yang sedang tampil supaya data tidak berubah tanpa diminta
    if ([...kab.options].some((o) => o.value === nilaiLama)) kab.value = nilaiLama;
    terbuka = true;

    penjaga = new MutationObserver(() => {
      if (terbuka && kab.disabled) { kab.disabled = false; kab.removeAttribute('disabled'); }
    });
    penjaga.observe(kab, { attributes: true, attributeFilter: ['disabled'] });

    // Pasang pendengar perubahan kabupaten (sekali). Situs sendiri tidak mengisi ulang kecamatan saat kabupaten
    // berubah (biasanya terkunci), jadi modul ini yang mengisinya.
    if (!kab.__asistenGanti) {
      kab.__asistenGanti = true;
      kab.addEventListener('change', () => { if (terbuka) gantiKabupaten(kab); });
    }
  }

  function tutup(kab) {
    hapusLencana();
    kab.style.outline = '';
    kab.style.outlineOffset = '';
    if (!terbuka) return;
    terbuka = false;
    if (penjaga) { penjaga.disconnect(); penjaga = null; }
    if (!asli) return;
    const berubah = kab.value !== asli.nilai;
    kab.replaceChildren(...asli.opsi.map((o) => o.cloneNode(true)));
    kab.value = asli.nilai;
    kab.disabled = asli.kunci;
    kab.removeAttribute('title');
    // Bila kabupaten sempat berganti, kembalikan tampilan ke kabupaten sendiri
    if (berubah) {
      const kec = document.getElementById('filterKecamatan');
      if (kec) gantiKabupaten(kab);
      else kab.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  (async () => {
    const kab = await cariSelect('filterKabupaten');
    if (!kab) return; // bukan halaman yang punya filter kabupaten
    window.Asisten.pantau('kelompencapirkab', (nyala) => (nyala ? buka(kab) : tutup(kab)));
  })();
})();
