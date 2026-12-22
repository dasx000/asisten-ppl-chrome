// Jalankan (dari root): npm test
const test = require('node:test');
const assert = require('node:assert/strict');
global.AsistenExcel = require('../../../common/excel.js');
const U = require('../core/usulan.js');

const HEADER = ['No', 'Noreg', 'Nama Cpcl', 'Jenis Cpcl', 'Wilayah', 'Pengusul', 'Sumber Usulan', 'Jenis Usulan', 'Kode Eselon1',
  'Kode Eselon2', 'Nama Program', 'Nama Kegiatan', 'Nama Ro', 'Nama Kro', 'Nama Komponen', 'Nama Skomponen', 'Nama Subsektor',
  'Bidang', 'Nama Komoditas', 'Tahun', 'Satuan', 'Volume Cpcl', 'Volume Rancangan Pusat', 'Nilai Brmp', 'Nilai Pusat',
  'Hasil Penilaian (Ms/Tms)', 'Status', 'Komentar Ditolak', 'Polygon', 'Detail Readiness Criteria'];

const sel = (o = {}) => {
  const d = { noreg: 'REG/1', nama: 'POKTAN A', kec: 'Kasui', desa: 'Kedaton', jenis: 'Usulan Baru', status: 'Final', ro: 'Kawasan Padi', vol: '10,00', poly: ' Belum ada data ', ...o };
  return ['1', ` ${d.noreg} `, d.nama, 'poktan SIMLUHTAN', `Prov. LAMPUNG\nKab. WAY KANAN\nKec. ${d.kec}\nDes. ${d.desa}`, 'Dinas X', 'DINAS',
    d.jenis, 'DTP-00', 'DTP-0002', 'Program', 'Keg', d.ro, 'KRO', 'Komp', d.ro, 'Tanaman Pangan', 'TP', 'Padi', '2026', 'Hektar',
    d.vol, '3.496,00', '-', '-', '', ` ${d.status} `, '-', d.poly, 'Lihat Detail'];
};
const b = (o, id = 7) => U.barisDariSel(HEADER, sel(o), `https://ebanper.pertanian.go.id/penyuluh/daftar-usulan/readiness-criteria/${id}`);

test('parse sel tabel', () => {
  const r = b({ poly: 'Luas: 9,04 ha\nJarak: 12 m' });
  assert.equal(r.noreg, 'REG/1');
  assert.equal(r.kecamatan, 'Kasui');
  assert.equal(r.desa, 'Kedaton');
  assert.equal(r.kabupaten, 'WAY KANAN');
  assert.equal(r.volume, 10);
  assert.equal(r.volumePusat, 3496);
  assert.equal(r.nilaiBrmp, null);
  assert.equal(r.grup, 'lolos');
  assert.equal(r.idRc, '7');
  assert.equal(r.luasPolygon, 9.04);
  assert.equal(r.adaPolygon, 'Ada polygon');
  assert.equal(b().adaPolygon, 'Belum ada polygon');
  assert.equal(b({ jenis: '-' }).jenisUsulan, '');
});

test('grup status', () => {
  assert.equal(U.grupStatus('Rejected (Penyuluh/Dinas Provinsi)'), 'tolak');
  assert.equal(U.grupStatus('Rejected (BRMP)'), 'tolak');
  assert.equal(U.grupStatus('Draft'), 'draft');
  assert.equal(U.grupStatus('Verified (BRMP)'), 'lolos');
  assert.equal(U.grupStatus('Submitted'), 'proses');
  assert.equal(U.grupStatus('Approved (Penyuluh/Dinas Provinsi)'), 'proses');
});

const data = [
  b({ status: 'Final' }, 1), b({ status: 'Draft' }, 2), b({ status: 'Rejected (BRMP)' }, 3),
  b({ status: 'Rejected (Penyuluh/Dinas Provinsi)', kec: 'Baradatu', desa: 'X' }, 4), b({ status: 'Submitted', jenis: '-' }, 5),
  b({ status: 'Verified (BRMP)', ro: 'Kawasan Jagung' }, 6),
];

test('preset: semua kecuali draft & rejected', () => {
  const f = { cari: '', keluar: { status: U.presetStatus('tanpa-draft-tolak', data) } };
  assert.deepEqual(U.saring(data, f).map((x) => x.status), ['Final', 'Submitted', 'Verified (BRMP)']);
  assert.ok(f.keluar.status.has('Rejected (Direktorat Teknis)'));
  const fin = { keluar: { status: U.presetStatus('final', data) } };
  assert.deepEqual(U.saring(data, fin).map((x) => x.idRc), ['1']);
  assert.equal(U.saring(data, { keluar: { status: U.presetStatus('semua', data) } }).length, 6);
});

test('filter multi dimensi, jenis kosong, cari, faset', () => {
  const f = { cari: '', keluar: { jenisUsulan: new Set([U.KOSONG]), kecamatan: new Set(['Baradatu']) } };
  assert.deepEqual(U.saring(data, f).map((x) => x.idRc), ['1', '2', '3', '6']);
  assert.deepEqual(U.saring(data, { cari: 'jagung', keluar: {} }).map((x) => x.idRc), ['6']);
  const ops = U.opsi(data, f, 'kecamatan');
  assert.deepEqual(ops.map((o) => [o.nilai, o.n]), [['Baradatu', 1], ['Kasui', 4]]);
  const st = U.opsi(data, { keluar: {} }, 'status');
  assert.equal(st[0].nilai, 'Draft');
  assert.ok(st.some((o) => o.nilai === 'Rejected (Direktorat Teknis)' && o.n === 0));
});

test('susun excel valid', () => {
  const f = { cari: '', keluar: { status: U.presetStatus('tanpa-draft-tolak', data) } };
  const baris = U.saring(data, f);
  const sh = U.susun({ kabupaten: 'Kabupaten Way Kanan', waktu: '2026-11-27T07:00:00Z', total: data.length }, baris, f);
  assert.equal(sh.length, 3);
  assert.equal(sh[0].baris.length, 4 + baris.length);
  assert.match(sh[0].filter, /^A4:[A-Z]+7$/);
  assert.match(JSON.stringify(sh[2].baris), /Kecuali: .*Draft/);
  const u8 = global.AsistenExcel.buat(sh);
  assert.ok(u8.length > 1000);
});
