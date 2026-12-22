// Jalankan (dari root): npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core/caripetani.js');

// DOM tiruan minimal untuk uraiAnggota (tanpa jsdom)
const sel = (t) => ({ textContent: t });
function docTiruan(judul, baris) {
  const tr = baris.map((b) => ({ querySelectorAll: () => b.map(sel) }));
  const tabel = { querySelectorAll: (q) => (q.startsWith('thead') ? judul.map(sel) : tr) };
  return { getElementById: () => tabel, querySelector: () => tabel };
}
const JUDUL = ['No', 'Aksi', 'Nama', 'NIK', 'Jenis Kelamin', 'Tempat Lahir', 'Tgl Lahir', 'No HP'];
const NIK1 = '1808000000000001', NIK2 = '1808000000000002';

test('normal: abaikan besar-kecil, tanda baca & spasi ganda', () => {
  assert.equal(C.normal("  Siti  Nur'aini, S.P. "), 'SITI NURAINI SP');
  assert.equal(C.normal('Muh. Ali-Akbar'), 'MUH ALI AKBAR');
});

test('uraiAnggota: kolom dari judul tabel, cadangan susunan bawaan, lewati baris kosong', () => {
  const d = docTiruan(JUDUL, [['1', '', 'SITI NURAINI', NIK1, 'P', 'Kasui', '1-1-1980', '0812'], ['Tidak ada data']]);
  assert.deepEqual(C.uraiAnggota(d), [{ nama: 'SITI NURAINI', nik: NIK1, hp: '0812' }]);
  const tukar = docTiruan(['No', 'NIK', 'Nama Anggota', 'Aksi'], [['1', NIK2, 'BUDI', '']]);
  assert.deepEqual(C.uraiAnggota(tukar), [{ nama: 'BUDI', nik: NIK2, hp: '' }]);
});

const pk = (nama, desa, ip) => ({ nama, desa, ip, id: ip, url: `https://simluh.pertanian.go.id/listpoktananggota?ip=${ip}` });
const POKTAN = [pk('Maju', 'KEDATON', 'a'), pk('Sido Tani', 'DATAR BANCONG', 'b'), pk('Rusak', 'KEDATON', 'c')];
const ISI = {
  a: [['1', '', 'SITI NURAINI', NIK1, '', '', '', '0812111'], ['2', '', 'NURHASANAH', NIK2, '', '', '', '']],
  b: [['1', '', 'Ahmad Siti', '1808000000000003', '', '', '', ''], ['2', '', 'SITI NURAINI', NIK1, '', '', '', '']],
};

test('muat → gabung → cari: kata urutan bebas, filter kampung, cari NIK/HP, gagal dicatat', async () => {
  const cache = new Map();
  const diminta = [];
  const { gagal } = await C.muat({ poktan: POKTAN, cache, paralel: 2,
    ambilDoc: async (url) => { diminta.push(url); const ip = url.split('ip=')[1]; if (!ISI[ip]) throw new Error('HTTP 500'); return docTiruan(JUDUL, ISI[ip]); } });
  assert.equal(diminta.length, 3);
  assert.deepEqual(gagal, [{ poktan: 'Rusak', pesan: 'HTTP 500' }]);
  const data = C.gabung(cache, POKTAN);
  assert.equal(data.length, 4);

  assert.deepEqual(C.cari(data, 'siti').map((a) => `${a.nama}|${a.poktan}`), ['SITI NURAINI|Maju', 'SITI NURAINI|Sido Tani', 'Ahmad Siti|Sido Tani']);
  assert.deepEqual(C.cari(data, 'nur siti').map((a) => a.poktan), ['Maju', 'Sido Tani']);
  assert.deepEqual(C.cari(data, 'siti', 'KEDATON').map((a) => a.nama), ['SITI NURAINI']);
  assert.deepEqual(C.cari(data, 'nur').map((a) => a.nama), ['NURHASANAH', 'SITI NURAINI', 'SITI NURAINI']);
  assert.deepEqual(C.cari(data, '00000002').map((a) => a.nama), ['NURHASANAH']);
  assert.deepEqual(C.cari(data, '0812 111').map((a) => a.nama), ['SITI NURAINI']);
  assert.deepEqual(C.cari(data, '  '), []);
  assert.equal(C.hitungNik(data)[NIK1], 2);

  // pemuatan kedua hanya mengambil yang belum ada di cache (yang gagal dicoba lagi)
  diminta.length = 0;
  await C.muat({ poktan: POKTAN, cache, ambilDoc: async (url) => { diminta.push(url); return docTiruan(JUDUL, []); } });
  assert.deepEqual(diminta, [POKTAN[2].url]);
});

test('muat: galat fatal menghentikan semua', async () => {
  class Fatal extends Error {}
  await assert.rejects(C.muat({ poktan: POKTAN, cache: new Map(), ambilDoc: async () => { throw new Fatal('sesi'); }, galatFatal: (e) => e instanceof Fatal }), Fatal);
});
