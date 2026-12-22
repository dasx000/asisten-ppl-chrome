// ===== KELOMPENCAPIR · HALAMAN ABSENSI · HOOK KONTEKS HALAMAN ===== \\
// Berjalan di dunia halaman (punya akses jQuery & DataTables milik situs). Halaman Absensi memaku
// provinsi/kabupaten/kecamatan ke wilayah akun sendiri di dalam fungsi ajax DataTable, sehingga mengganti
// dropdown tidak berpengaruh. Hook ini menimpa parameter itu dengan nilai dropdown — HANYA bila modul
// Asisten PPL untuk halaman ini sedang aktif (ditandai atribut data-asisten-absen="on" oleh content script).
// Tidak ada data yang dikirim atau diubah; hanya parameter filter permintaan yang sudah dibuat situs.
(function () {
  'use strict';
  if (window.__asistenAbsenHook) return;
  window.__asistenAbsenHook = true;
  if (!window.jQuery) return;
  const $ = window.jQuery;
  const SEL = '#dataTable';

  const aktif = () => document.documentElement.getAttribute('data-asisten-absen') === 'on';
  const nilai = (id) => { const e = document.getElementById(id); return e ? e.value : undefined; };

  // preXhr dipicu situs tepat sebelum tiap permintaan DataTable, setelah objek data dibentuk → kita timpa.
  $(document).on('preXhr.dt', SEL, function (e, settings, data) {
    if (!aktif()) return; // modul mati → biarkan nilai bawaan situs (wilayah sendiri)
    const kab = nilai('filterKabupaten'); if (kab) data.kabupaten = kab;
    const kec = nilai('filterKecamatan'); if (kec !== undefined) data.kecamatan = kec; // '' = semua kecamatan
    const desa = nilai('filterDesa'); if (desa !== undefined) data.desa = desa;        // '' = semua desa
  });

  // Content script (dunia terisolasi) minta muat ulang lewat event DOM ini.
  document.addEventListener('asisten-absen-reload', function () {
    try { $(SEL).DataTable().ajax.reload(null, false); } catch (err) { /* tabel belum siap */ }
  });
})();
