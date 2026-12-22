// ================= KELOMPENCAPIR (survey.pertanian.go.id): BUKA FILTER KECAMATAN ================= \\
// Di halaman Rekap, dropdown Kecamatan dikunci ke kecamatan akun sendiri. Modul ini membukanya dan mengisi semua
// kecamatan di kabupaten yang sama (API wilayah milik situs). Saat kecamatan diganti, situs sendiri yang memuat ulang
// daftar desa dan datanya (lewat event "change"), jadi tidak ada data yang diubah atau dikirim.

(function () {
  'use strict';
  if (window.__asistenKelompencapirKec) return;
  window.__asistenKelompencapirKec = true;
  // Hanya aktif di halaman Rekap. Halaman lain (Absensi, dsb.) memakai kode berbeda dan filternya sudah jalan sendiri.
  if (!/\/kelompencapir\/rekap\/?$/.test(location.pathname)) return;


  const API_KEC = '/kelompencapir/api/wilayah/kecamatan?kabupaten_kode=';
  const KAB_BAWAAN = '1808'; // Way Kanan, dipakai bila kode kabupaten tidak terbaca dari halaman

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

  async function ambilKecamatan(kab) {
    let galat;
    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch(API_KEC + encodeURIComponent(kab), { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error('Format data kecamatan tidak dikenal');
        return data;
      } catch (e) {
        galat = e;
        await tunggu(1000);
      }
    }
    throw galat;
  }

  // ─── Penanda "Asisten PPL" di samping label Kecamatan ──────────────────────
  const WARNA = {
    memuat: ['#fff7e6', '#b26a00', '#f0c36d'],
    aktif: ['#e8f5ee', '#14733f', '#9fd5b5'],
    galat: ['#fdecec', '#b42318', '#f3a8a2'],
  };
  let lencana = null;

  function pasangLencana(kec) {
    if (lencana && lencana.isConnected) return lencana;
    lencana = document.createElement('span');
    lencana.id = 'asisten-ppl-kec';
    Object.assign(lencana.style, {
      display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: '8px', padding: '1px 8px',
      borderRadius: '999px', border: '1px solid', fontSize: '11px', fontWeight: '600', lineHeight: '18px',
      verticalAlign: 'middle', whiteSpace: 'nowrap', userSelect: 'none',
    });
    const wadah = kec.closest('.col, [class*="col-"], .form-group, .mb-3') || kec.parentElement;
    const label = (kec.id && document.querySelector(`label[for="${kec.id}"]`)) || (wadah && wadah.querySelector('label'));
    if (label) label.append(lencana);
    else kec.after(lencana);
    return lencana;
  }

  function setLencana(kec, tahap, teks, judul, onclick) {
    const el = pasangLencana(kec);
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

  async function buka(kec) {
    if (terbuka) return;
    const kabSel = document.getElementById('filterKabupaten');
    const kab = (kabSel && /^\d{4}$/.test(kabSel.value) ? kabSel.value : '') || KAB_BAWAAN;

    setLencana(kec, 'memuat', '⏳ Asisten PPL: memuat…', 'Asisten PPL sedang memuat daftar kecamatan');
    let data;
    try {
      data = await ambilKecamatan(kab);
    } catch (e) {
      console.warn('[Asisten PPL] Gagal memuat daftar kecamatan:', e);
      setLencana(kec, 'galat', '⚠ Asisten PPL: gagal, klik coba lagi',
        `Gagal memuat daftar kecamatan (${e.message}). Klik untuk mencoba lagi.`, () => buka(kec));
      return;
    }
    if (!asli) asli = { opsi: [...kec.options].map((o) => o.cloneNode(true)), nilai: kec.value, kunci: kec.disabled };

    const nilaiLama = kec.value;
    const frag = document.createDocumentFragment();
    frag.append(new Option('-- Semua Kecamatan --', ''));
    data.forEach((k) => frag.append(new Option(k.kecamatan_nama, k.kecamatan_kode)));
    kec.replaceChildren(frag);
    kec.disabled = false;
    kec.removeAttribute('disabled');
    kec.title = 'Dibuka oleh Asisten PPL: bisa pilih kecamatan lain di kabupaten ini';
    kec.style.outline = '2px solid #9fd5b5';
    kec.style.outlineOffset = '1px';
    setLencana(kec, 'aktif', `🔓 Asisten PPL · ${data.length} kecamatan`,
      'Filter Kecamatan dibuka oleh ekstensi Asisten PPL (bukan fitur bawaan situs). Matikan lewat ikon ekstensi di toolbar.');
    // Pertahankan kecamatan yang sedang tampil supaya data tidak berubah tanpa diminta
    if ([...kec.options].some((o) => o.value === nilaiLama)) kec.value = nilaiLama;
    terbuka = true;

    penjaga = new MutationObserver(() => {
      if (terbuka && kec.disabled) { kec.disabled = false; kec.removeAttribute('disabled'); }
    });
    penjaga.observe(kec, { attributes: true, attributeFilter: ['disabled'] });

    if (kec.value !== nilaiLama) kec.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function tutup(kec) {
    hapusLencana();
    kec.style.outline = '';
    kec.style.outlineOffset = '';
    if (!terbuka) return;
    terbuka = false;
    if (penjaga) { penjaga.disconnect(); penjaga = null; }
    if (!asli) return;
    const berubah = kec.value !== asli.nilai;
    kec.replaceChildren(...asli.opsi.map((o) => o.cloneNode(true)));
    kec.value = asli.nilai;
    kec.disabled = asli.kunci;
    kec.removeAttribute('title');
    if (berubah) kec.dispatchEvent(new Event('change', { bubbles: true }));
  }

  (async () => {
    const kec = await cariSelect('filterKecamatan');
    if (!kec) return; // bukan halaman yang punya filter kecamatan
    window.Asisten.pantau('kelompencapir', (nyala) => (nyala ? buka(kec) : tutup(kec)));
  })();
})();
