// Jalankan (dari root): npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../core/duplikasi.js');
const R = require('../core/rekap.js');
const L = require('../core/laporan.js');
const X = require('../../../common/excel.js');

let id = 1;
const b = (desa, poktan, status, mt, extra = {}) => {
  const x = { id: id++, year: 2027, farmer_name: 'P' + id, farmer_nik: '18' + id, subsector: 'TANAMAN PANGAN', farmer_group_id: poktan,
    farmer_group_name: 'POKTAN ' + poktan, sub_district_code: desa, district_code: desa.slice(0, 6),
    status: { id: status, name: { 1: 'Belum dikirim ke Korluh', 2: 'Menunggu persetujuan Korluh', 95: 'Not Valid' }[status] }, ...extra };
  mt.forEach(([kom, luas, urea, npk], i) => {
    x[`mt${i + 1}_commodity`] = kom; x[`mt${i + 1}_planting_area`] = String(luas);
    x[`mt${i + 1}_urea`] = urea; x[`mt${i + 1}_npk`] = npk; x[`mt${i + 1}_npk_formula`] = 0; x[`mt${i + 1}_organic`] = 0;
  });
  return x;
};
const NAMA = new Map([['1808022008', 'TANJUNG BULAN'], ['1808022001', 'DATAR BANCONG']]);
const DATA = [
  b('1808022008', 1, 2, [['JAGUNG', 0.5, 125, 150], ['JAGUNG', 0.5, 125, 150]]), // jagung 0,5 ha (bukan 1,0), urea 250
  b('1808022008', 1, 1, [['JAGUNG', 0.5, 125, 150], ['JAGUNG', 0.5, 125, 150]]), // salinan dobel → tetap dihitung
  b('1808022008', 1, 2, [['PADI', 1, 200, 200], ['PADI', 0.75, 150, 150]]), // luas beda antar PT → ambil terbesar 1,0
  b('1808022008', 2, 2, [['KOPI', 2, 100, 100]]),
  b('1808022001', 3, 2, [['PADI', 0.25, 50, 50], ['JAGUNG', 0.25, 60, 60]]), // beda komoditas → masuk ke masing-masing
  b('1808022001', 3, 95, [['PADI', 9, 0, 0]]), // Not Valid → dikecualikan bawaan
].map(D.normalisasi);

test('perKomoditas: luas sekali per komoditas (maks antar PT), pupuk dijumlah PT', () => {
  assert.deepEqual(R.perKomoditas(DATA[0]).map((x) => [x.komoditas, x.luas, x.pupuk.urea, x.pupuk.npk]), [['JAGUNG', 0.5, 250, 300]]);
  assert.deepEqual(R.perKomoditas(DATA[2]).map((x) => [x.komoditas, x.luas, x.pupuk.urea]), [['PADI', 1, 350]]);
  assert.deepEqual(R.perKomoditas(DATA[4]).map((x) => [x.komoditas, x.luas]), [['PADI', 0.25], ['JAGUNG', 0.25]]);
});

test('rekap bertingkat desa → poktan → komoditas, Not Valid dikecualikan bawaan, dobel ikut dihitung', () => {
  const r = R.rekap(R.saringBaris(DATA, {}), NAMA);
  assert.deepEqual(r.desa.map((d) => d.nama), ['DATAR BANCONG', 'TANJUNG BULAN']);
  const tb = r.desa[1];
  assert.equal(tb.total.luas, 4); // 0,5 + 0,5 + 1 + 2
  assert.equal(tb.total.petani, 4);
  const p1 = tb.poktan.find((p) => p.id === '1');
  assert.deepEqual(p1.komoditas.map((k) => [k.komoditas, k.petani, k.luas]), [['JAGUNG', 2, 1], ['PADI', 1, 1]]);
  assert.equal(r.total.luas, 4.5);
  assert.equal(r.total.petani, 6); // baris DATAR BANCONG punya 2 komoditas → 2 entri
  assert.deepEqual(r.perKomoditas.map((k) => [k.komoditas, k.luas]), [['KOPI', 2], ['JAGUNG', 1.25], ['PADI', 1.25]]);
});

test('filter desa, poktan, status', () => {
  const luas = (f) => R.rekap(R.saringBaris(DATA, f), NAMA).total.luas;
  assert.equal(luas({ desa: '1808022001' }), 0.5);
  assert.equal(luas({ poktan: '2' }), 2);
  assert.equal(luas({ status: '1' }), 0.5);
  assert.equal(luas({ status: 'semua' }), 13.5); // termasuk Not Valid 9 ha
  const p = R.pilihan(DATA, NAMA, '1808022001');
  assert.deepEqual(p.poktan.map((x) => x.id), ['3']);
  assert.deepEqual(p.status.map((x) => x.id), ['1', '2', '95']);
});

test('Excel rekap: subtotal, total, dan lembar per komoditas', () => {
  const r = R.rekap(R.saringBaris(DATA, {}), NAMA);
  const teks = new TextDecoder().decode(X.buat(L.susunRekap({ waktu: '2026-10-11T04:00:00Z', tahun: 2027, filterTeks: 'Semua desa' }, r)));
  assert.match(teks, /SUBTOTAL TANJUNG BULAN/);
  assert.match(teks, />TOTAL</);
  assert.match(teks, /RINGKASAN PER KOMODITAS/);
  assert.match(teks, /<v>4\.5<\/v>/);
});

test('filter komoditas: baris campuran (padi PT1 + jagung PT2) hanya dihitung komoditas terpilih', () => {
  const luas = (kom) => R.rekap(R.saringBaris(DATA, { komoditas: kom }), NAMA, kom);
  const padi = luas('PADI');
  assert.equal(padi.total.luas, 1.25); // 1 (Tanjung Bulan) + 0,25 (Datar Bancong, baris campuran)
  assert.deepEqual(padi.perKomoditas.map((k) => k.komoditas), ['PADI']);
  assert.equal(luas('JAGUNG').total.luas, 1.25); // 0,5 + 0,5 + 0,25
  assert.equal(luas('KOPI').total.petani, 1);
  assert.deepEqual(R.pilihan(DATA, NAMA).komoditas.map((k) => k.id), ['JAGUNG', 'KOPI', 'PADI']);
});

test('luas tanam = jumlah PT1+PT2+PT3, berdampingan dengan luas per tahun', () => {
  assert.equal(R.perKomoditas(DATA[0])[0].luasTanam, 1); // jagung 0,5 di PT1 & PT2
  assert.equal(R.perKomoditas(DATA[2])[0].luasTanam, 1.75); // padi 1 + 0,75
  const r = R.rekap(R.saringBaris(DATA, {}), NAMA);
  assert.equal(r.total.luas, 4.5);
  assert.equal(r.total.luasTanam, 6.25); // jagung 1 + 1, padi 1,75, kopi 2 (1 PT), campuran 0,25 + 0,25
  const teks = new TextDecoder().decode(X.buat(L.susunRekap({ filterTeks: 'x' }, r)));
  assert.match(teks, /Luas Tanam PT1\+PT2\+PT3/);
});

test('namaDesa: utama /api/wilayah (semua desa), cadangan /api/areas-sub-district', async () => {
  const A = require('../core/api.js');
  const res = (body) => ({ status: 200, text: async () => JSON.stringify(body) });
  const wilayah = { draw: 1, recordsTotal: 2, data: [
    { sub_district_code: '1808022008', sub_district: 'KOTAWAY', district_code: '180802' },
    { sub_district_code: '1808022014', sub_district: 'SUKAJADI', district_code: '180802' }] };
  const areas = { data: [{ sub_district_code: '1808022008', sub_district: 'KOTAWAY' }] }; // hanya sebagian desa
  const panggil = [];
  const f = async (u) => { panggil.push(u.split('?')[0]); return res(u.startsWith('/api/wilayah') ? wilayah : areas); };
  const p = await A.namaDesa(['180802'], { fetch: f, desa: ['1808022008', '1808022014'] });
  assert.equal(p.get('1808022014'), 'SUKAJADI');
  assert.deepEqual(panggil, ['/api/wilayah']); // semua sudah ada → cadangan tidak dipanggil
  // /api/wilayah gagal → cadangan areas-sub-district
  const g = async (u) => (u.startsWith('/api/wilayah') ? { status: 404, text: async () => 'x' } : res(areas));
  const q = await A.namaDesa(['180802'], { fetch: g, desa: ['1808022008'] });
  assert.equal(q.get('1808022008'), 'KOTAWAY');
});

test('rekapPupuk: komoditas & pupuk dinamis, baris vs NIK unik, semua desa tampil (0), Excel format rekap kabupaten', () => {
  const nikSama = { farmer_nik: '1808000000000001' };
  const baris = [
    b('1808022008', 1, 2, [['PADI', 1, 200, 300], ['PADI', 1, 200, 300]], { mt1_za: 50, mt1_sp36: 0, mt1_poc: 0, ...nikSama }),
    b('1808022008', 1, 2, [['CABAI', 0.5, 0, 225]], { subsector: 'HORTIKULTURA', mt1_pupuk_hayati: 7 }), // jenis pupuk baru
    b('1808022001', 3, 2, [['KOPI', 2, 0, 400]], { subsector: 'PERKEBUNAN' }),
    b('1808022001', 3, 2, [['JAGUNG', 0.5, 150, 200], ['PADI', 0.25, 50, 75]], nikSama), // NIK sama, desa lain, baris campuran
  ].map(D.normalisasi);
  assert.ok(D.kunciPupuk({ mt1_commodity: 'X', mt1_planting_area: 1, mt1_urea: 1, mt2_pupuk_hayati: 2, mt1_commodity_id: 3 }).includes('pupuk_hayati'));
  const desa = [{ kode: '1808022001', nama: 'DATAR BANCONG' }, { kode: '1808022008', nama: 'TANJUNG BULAN' }, { kode: '1808022014', nama: 'SUKAJADI' }];
  const r = R.rekapPupuk(R.saringBaris(baris, {}), desa, NAMA);
  assert.deepEqual(r.komoditas.map((k) => k.komoditas), ['PADI', 'JAGUNG', 'CABAI', 'KOPI']);
  // pupuk utama tampil walau 0, SP-36/POC kosong disembunyikan, pupuk baru yang ada isinya ikut muncul
  assert.deepEqual(r.kolom.map(([, l]) => l), ['UREA', 'NPK', 'NPK FK', 'ZA', 'ORGANIK', 'PUPUK HAYATI']);
  const padi = r.komoditas[0];
  assert.equal(padi.total.baris, 2);
  assert.equal(padi.total.nik, 1); // dua baris padi milik NIK yang sama
  assert.equal(padi.total.luasTanam, 2.25);
  assert.equal(padi.total.pupuk.urea, 450);
  assert.equal(padi.total.pupuk.za, 50);
  assert.deepEqual(padi.desa.map((d) => [d.nama, d.baris, d.nik]), [['DATAR BANCONG', 1, 1], ['TANJUNG BULAN', 1, 1], ['SUKAJADI', 0, 0]]);
  assert.equal(r.total.baris, 5); // baris campuran dihitung di padi & jagung
  assert.deepEqual(r.tanpaDobel, { baris: 4, nik: 3 });
  assert.equal(r.komoditas[2].total.pupuk.pupuk_hayati, 7);
  assert.deepEqual(R.rekapPupuk(baris, desa, NAMA, 'KOPI').komoditas.map((k) => k.komoditas), ['KOPI']);
  // Excel
  const sheets = L.susunPupuk({ tahun: 2027, kecamatan: 'KASUI', kabupaten: 'WAY KANAN', filterTeks: 'x' }, r);
  assert.deepEqual(sheets.map((s) => s.nama), ['All KOMODITAS', 'PADI', 'JAGUNG', 'CABAI', 'KOPI']);
  const teks = new TextDecoder().decode(X.buat(sheets));
  assert.match(teks, /REKAP RENCANA KEBUTUHAN PUPUK BERSUBSIDI/);
  assert.match(teks, /<f>SUM\(B12:B15\)<\/f>/); // JUMLAH NIK = SUM kolom
  assert.doesNotMatch(teks, /JUMLAH BARIS/); // kolom baris sudah dihapus
  assert.match(teks, /TOTAL TANPA DOBEL/);
  assert.match(teks, /PUPUK HAYATI/);
  assert.match(teks, /: WAY KANAN/);
});
