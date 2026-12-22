// Jalankan (dari root): npm test
const test = require('node:test');
const assert = require('node:assert/strict');
global.AsistenExcel = require('../../../common/excel.js');
const S = require('../core/formasi.js');

const api = (o = {}) => ({
  id: 'id-1', event_id: 'ev-1', nama_event: 'Seleksi CASN 2026', rekrutmen_id: 'rk-1', instansi: 'Kementerian Pertanian',
  jenis_pengadaan: 'CPNS', jenis_formasi: 'UMUM', periode: 1, jabatan_kode: 'JF1', nama_jabatan: 'Penyuluh Pertanian Ahli Pertama',
  group_pendidikan: null, nama_pendidikan: 'S-1 AGROTEKNOLOGI, S-1 AGRIBISNIS', lokasi_formasi: 'Kab. Way Kanan', is_disabilitas: null,
  jumlah: 2, usia_min: 18, usia_max: 35, jobdesc: '<p>Melakukan&nbsp;penyuluhan</p>', penghasilan_min: 4000000, penghasilan_max: 6000000,
  is_butuh_str: 0, persyaratan: [{ id: 1, nama: 'Wajib ijazah' }], ...o,
});
const DATA = S.dariApi({ status: 200, data: [
  api(),
  api({ id: 'id-2', lokasi_formasi: 'Kab. Lampung Barat', jumlah: 3, nama_pendidikan: 'S-1 PETERNAKAN' }),
  api({ id: 'id-3', event_id: 'ev-2', nama_event: 'Seleksi Guru 2026', rekrutmen_id: 'rk-2', jenis_pengadaan: 'PPPK Guru',
    instansi: 'Kementerian Sosial', nama_jabatan: 'Guru, "Agama"', jumlah: 1, jobdesc: null }),
] });

test('ringkas membuang persyaratan & merapikan jobdesc', () => {
  assert.equal(DATA.length, 3);
  assert.equal('persyaratan' in DATA[0], false);
  assert.equal(DATA[0].jobdesc, 'Melakukan penyuluhan');
  assert.equal(DATA[0].butuhStr, 'Tidak');
  assert.equal(DATA[0].disabilitas, '');
  assert.equal(DATA[0].periode, '1');
  assert.throws(() => S.dariApi({ data: null }));
});

test('saring: dimensi, pendidikan, kata kunci', () => {
  const f = { cari: '', pendidikan: '', keluar: { seleksi: S.hanya(DATA, 'seleksi', 'Seleksi CASN 2026') } };
  assert.equal(S.saring(DATA, f).length, 2);
  assert.equal(S.saring(DATA, { ...f, pendidikan: 'agribisnis' }).length, 1);
  assert.equal(S.saring(DATA, { ...f, cari: 'lampung barat' }).length, 1);
  assert.equal(S.totalKebutuhan(S.saring(DATA, f)), 5);
  const o = S.opsi(DATA, f, 'seleksi');
  assert.deepEqual(o.map((x) => [x.nilai, x.n]), [['Seleksi CASN 2026', 2], ['Seleksi Guru 2026', 1]]);
});

test('dariHalaman: event id dari penyimpanan, sub-event, lokasi', () => {
  const r = S.dariHalaman(DATA, { event: ['ev-1'], subevent: ['CPNS'], lokasi: 'kab. way kanan', jabatan: 'Tidak Ada' });
  const hasil = S.saring(DATA, r.f);
  assert.equal(hasil.length, 1);
  assert.equal(hasil[0].id, 'id-1');
  assert.deepEqual(r.terbaca.map((x) => x[0]), ['Seleksi / Event', 'Jenis Pengadaan', 'Lokasi Formasi']);
  assert.equal(r.tidakCocok.length, 1);
  // teks tab aktif
  const r2 = S.dariHalaman(DATA, { event: ['Seleksi Guru 2026 (1 formasi)'] });
  assert.equal(S.saring(DATA, r2.f).length, 1);
  // rekrutmen_id sebagai sub-event
  const r3 = S.dariHalaman(DATA, { event: ['ev-2'], subevent: ['rk-2'] });
  assert.equal(S.saring(DATA, r3.f)[0].pengadaan, 'PPPK Guru');
});

test('csv ringan: kutip, tanpa ID, kolom kosong dibuang, opsi jobdesc', () => {
  const c = S.csv(DATA, { jobdesc: false });
  const [kepala, ...isi] = c.trim().split('\n');
  assert.ok(!kepala.includes('ID Formasi'));
  assert.ok(!kepala.includes('Grup Pendidikan')); // semua kosong
  assert.ok(!kepala.includes('Jobdesc'));
  assert.ok(!kepala.includes('Disabilitas'));
  assert.equal(isi.length, 3);
  assert.ok(c.includes('"Guru, ""Agama"""'));
  assert.ok(c.includes('"S-1 AGROTEKNOLOGI, S-1 AGRIBISNIS"'));
  assert.ok(S.csv(DATA, { jobdesc: true }).split('\n')[0].includes('Jobdesc'));
  assert.ok(!c.toLowerCase().includes('wajib ijazah'));
});

test('excel & pdf tersusun', () => {
  const f = { cari: '', pendidikan: '', keluar: {} };
  const sh = S.susun({ waktu: '2026-11-28T10:00:00Z', total: 3 }, DATA, f, DATA, { jobdesc: true });
  assert.equal(sh.length, 3);
  assert.equal(sh[0].baris.length, 4 + 3);
  const xlsx = AsistenExcel.buat(sh);
  assert.equal(xlsx[0], 0x50);
  const html = S.htmlPdf({ waktu: '2026-11-28T10:00:00Z', total: 3 }, DATA, f, DATA);
  assert.ok(html.includes('Penyuluh Pertanian Ahli Pertama'));
  assert.ok(html.includes('Guru, &quot;Agama&quot;'));
  assert.ok(!html.includes('Wajib ijazah'));
});

test('pendidikan ringkas / tanpa di CSV', () => {
  const t = 'S-1 A | S-1 AGRONOMI | S-1 B | S-1 C | S-1 AGRONOMI DAN HORTIKULTURA';
  assert.equal(S.pendidikanRingkas(t, 'agronomi'), 'S-1 AGRONOMI | S-1 AGRONOMI DAN HORTIKULTURA (+3 jurusan lain)');
  assert.equal(S.pendidikanRingkas(t, ''), '5 jurusan');
  assert.equal(S.pendidikanRingkas('S-1 A | S-1 B', 'x'), 'S-1 A | S-1 B');
  assert.ok(!S.csv(DATA, { pendidikan: 'tanpa' }).split('\n')[0].includes('Pendidikan'));
  assert.ok(S.csv(DATA, { pendidikan: 'ringkas' }).split('\n')[0].includes('Pendidikan (ringkas)'));
});

test('filter pendidikan: frasa dalam satu prodi', () => {
  const D = S.dariApi({ data: [
    { id: 'a', nama_pendidikan: 'S-1 ILMU HUKUM | S-1 PERTANIAN', jumlah: 1 },
    { id: 'b', nama_pendidikan: 'S-1 ILMU PERTANIAN', jumlah: 1 },
  ] });
  const r = S.saring(D, { pendidikan: 'ilmu pertanian', keluar: {} });
  assert.deepEqual(r.map((x) => x.id), ['b']);
  assert.deepEqual(S.saring(D, { pendidikan: 's-1 pertanian', keluar: {} }).map((x) => x.id), ['a']);
  assert.equal(S.saring(D, { pendidikan: 'pertanian', keluar: {} }).length, 2);
});

test('seleksi ditebak dari Total N formasi; pendidikan dari halaman = persis', () => {
  const D = S.dariApi({ data: [
    { id: '1', nama_event: 'Nasional', jenis_pengadaan: 'CPNS', nama_pendidikan: 'S-1 ILMU KOMUNIKASI', jumlah: 1 },
    { id: '2', nama_event: 'Nasional', jenis_pengadaan: 'CPNS', nama_pendidikan: 'S-1 ILMU KOMUNIKASI DAN MEDIA', jumlah: 1 },
    { id: '3', nama_event: 'Guru', jenis_pengadaan: 'PPPK Guru', nama_pendidikan: 'S-1 ILMU KOMUNIKASI', jumlah: 1 },
  ] });
  const r = S.dariHalaman(D, { totalHalaman: 2, pendidikan: 'S-1 ILMU KOMUNIKASI' });
  assert.deepEqual(S.saring(D, r.f).map((x) => x.id), ['1']);
  // diketik ulang manual → mode memuat
  assert.equal(S.saring(D, { ...r.f, pendidikan: 'ilmu komunikasi' }).length, 2);
});

test('pilihan filter diurutkan dari formasi terbanyak', () => {
  const D = S.dariApi({ data: [
    { id: '1', lokasi_formasi: 'A', jumlah: 1 }, { id: '2', lokasi_formasi: 'B', jumlah: 1 },
    { id: '3', lokasi_formasi: 'B', jumlah: 1 }, { id: '4', lokasi_formasi: '', jumlah: 1 },
    { id: '5', lokasi_formasi: '', jumlah: 1 }, { id: '6', lokasi_formasi: '', jumlah: 1 },
  ] });
  assert.deepEqual(S.opsi(D, { keluar: {} }, 'lokasi').map((o) => o.nilai), ['B', 'A', S.KOSONG]);
});
