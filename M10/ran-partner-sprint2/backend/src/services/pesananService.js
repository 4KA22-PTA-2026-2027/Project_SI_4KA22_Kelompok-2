const crypto = require('crypto');
const env = require('../config/env');
const { pool, withTransaction } = require('../config/db');
const m = require('../models/pesananModel');
const stokModel = require('../models/stokModel');
const pembayaranModel = require('../models/pembayaranModel');
const { badRequest, notFound } = require('../utils/httpError');
const { teks, bulat, Pemeriksa, NO_WA_RE, tanggalValid } = require('../utils/validators');

const METODE_BAYAR = ['tunai', 'qris', 'transfer', 'tempo'];
const CARA_SERAH = ['cod', 'kurir', 'ambil_di_toko'];
const STATUS_PESANAN_PROGRES = ['baru', 'dipacking', 'dikirim', 'diambil', 'selesai'];
const BIAYA_PO_PER_BOTOL = 5000;

function formatMysqlDatetime(dt) {
  const y = dt.getFullYear();
  const mo = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const h = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  const s = String(dt.getSeconds()).padStart(2, '0');
  return `${y}-${mo}-${d} ${h}:${mi}:${s}`;
}

function validasiPesanan(body) {
  const v = new Pemeriksa();
  const nama_pembeli = teks(body.nama_pembeli);
  const kontak = teks(body.kontak).replace(/[\s-]/g, '');
  const jenis_pembeli = bulat(body.jenis_pembeli);
  const tipe = bulat(body.tipe);
  const metode_bayar = teks(body.metode_bayar).toLowerCase();
  const catatan = teks(body.catatan);
  const catatan_tempo = teks(body.catatan_tempo);
  const jatuh_tempo = teks(body.jatuh_tempo);

  if (jenis_pembeli !== 0 && jenis_pembeli !== 1) v.tambah('jenis_pembeli', 'Pilih jenis pembeli');
  if (tipe !== 0 && tipe !== 1) v.tambah('tipe', 'Pilih tipe pesanan (Ready atau PO)');
  if (!nama_pembeli) v.tambah('nama_pembeli', 'Nama pembeli wajib diisi');
  else if (nama_pembeli.length > 100) v.tambah('nama_pembeli', 'Nama pembeli maksimal 100 karakter');
  if (!kontak || !NO_WA_RE.test(kontak)) v.tambah('kontak', 'Nomor WhatsApp tidak valid (contoh: 081234567890)');
  if (!METODE_BAYAR.includes(metode_bayar)) v.tambah('metode_bayar', 'Pilih metode pembayaran');
  if (catatan.length > 255) v.tambah('catatan', 'Catatan maksimal 255 karakter');
  if (catatan_tempo.length > 255) v.tambah('catatan_tempo', 'Catatan tempo maksimal 255 karakter');
  if (jatuh_tempo && !tanggalValid(jatuh_tempo)) v.tambah('jatuh_tempo', 'Tanggal jatuh tempo tidak valid');

  const py = body.penyerahan && typeof body.penyerahan === 'object' ? body.penyerahan : {};
  const cara_serah = teks(py.cara_serah).toLowerCase();
  let lokasi_cod = teks(py.lokasi_cod);
  let alamat = teks(py.alamat);
  let kurir = teks(py.kurir);
  let no_resi = teks(py.no_resi);
  let ongkos_kirim = py.ongkos_kirim === undefined || py.ongkos_kirim === '' ? 0 : bulat(py.ongkos_kirim);

  if (!CARA_SERAH.includes(cara_serah)) {
    v.tambah('cara_serah', 'Pilih metode pengambilan');
  } else if (cara_serah === 'cod') {
    const loc = lokasi_cod || alamat;
    if (!loc) v.tambah('lokasi_cod', 'Alamat atau lokasi wajib diisi');
    else if (loc.length > 100) v.tambah('lokasi_cod', 'Lokasi COD maksimal 100 karakter');
    lokasi_cod = loc;
    alamat = null;
    kurir = null;
    no_resi = null;
    ongkos_kirim = 0;
  } else if (cara_serah === 'kurir') {
    const al = alamat || lokasi_cod;
    if (!al) v.tambah('alamat', 'Alamat atau lokasi wajib diisi');
    else if (al.length > 255) v.tambah('alamat', 'Alamat maksimal 255 karakter');
    if (kurir.length > 30) v.tambah('kurir', 'Nama kurir maksimal 30 karakter');
    if (no_resi.length > 30) v.tambah('no_resi', 'Nomor resi maksimal 30 karakter');
    if (Number.isNaN(ongkos_kirim) || ongkos_kirim < 0) v.tambah('ongkos_kirim', 'Ongkos kirim tidak boleh negatif');
    alamat = al;
    lokasi_cod = null;
  } else {
    // ambil_di_toko: kosongkan data pengiriman (6a UC-05)
    lokasi_cod = null;
    alamat = null;
    kurir = null;
    no_resi = null;
    ongkos_kirim = 0;
  }

  const rawItem = Array.isArray(body.item) ? body.item : [];
  if (rawItem.length === 0) v.tambah('item', 'Keranjang belanja masih kosong');
  const gabung = new Map();
  rawItem.forEach((x, idx) => {
    const id_produk = bulat(x.id_produk);
    const jumlah = bulat(x.jumlah);
    if (Number.isNaN(id_produk) || id_produk <= 0) {
      v.tambah(`item.${idx}.id_produk`, 'Produk tidak valid');
    } else if (Number.isNaN(jumlah) || jumlah <= 0) {
      v.tambah(`item.${idx}.jumlah`, 'Jumlah harus lebih dari 0');
    } else {
      gabung.set(id_produk, (gabung.get(id_produk) || 0) + jumlah);
    }
  });
  v.selesai();

  const item = Array.from(gabung.entries()).map(([id_produk, jumlah]) => ({ id_produk, jumlah }));
  return {
    nama_pembeli,
    kontak,
    jenis_pembeli,
    tipe,
    metode_bayar,
    catatan,
    catatan_tempo: catatan_tempo || null,
    jatuh_tempo: jatuh_tempo || null,
    penyerahan: { cara_serah, lokasi_cod, kurir, no_resi, alamat, ongkos_kirim },
    item,
  };
}

/**
 * UC-05 Simpan Pesanan (Pseudocode 7.1 & Rumus Bagian 8 SDD).
 * - Menghitung harga satuan (PO + Rp5.000/botol), total, dan keuntungan di server.
 * - Mengurangi stok dan mencatat mutasi 'keluar' bila tipe = Ready (1).
 * - Tidak mengurangi stok bila tipe = PO (0).
 */
async function simpanPesanan(body, pengguna) {
  const data = validasiPesanan(body);
  const biayaPO = data.tipe === 0 ? BIAYA_PO_PER_BOTOL : 0;

  return withTransaction(async (conn) => {
    const idList = data.item.map((x) => x.id_produk);
    const produkRows = await m.kunciDaftarProduk(conn, idList);
    const petaProduk = new Map(produkRows.map((p) => [p.id_produk, p]));

    let subtotal = 0;
    let keuntungan = 0;
    const detailRows = [];

    for (const reqItem of data.item) {
      const p = petaProduk.get(reqItem.id_produk);
      if (!p || p.produk_aktif !== 1 || p.aroma_aktif !== 1) {
        throw badRequest('Salah satu produk tidak ditemukan atau sedang nonaktif', { item: 'Produk tidak tersedia' });
      }
      if (data.tipe === 1 && p.stok < reqItem.jumlah) {
        throw badRequest(
          `Stok ${p.nama_aroma} (${p.ukuran_ml} ml) tidak cukup, sisa stok: ${p.stok}`,
          { item: `Stok tidak cukup, sisa stok: ${p.stok}` }
        );
      }
      const harga_satuan = Number(p.harga_jual) + biayaPO;
      const harga_modal = Number(p.harga_modal);
      subtotal += reqItem.jumlah * harga_satuan;
      keuntungan += reqItem.jumlah * (harga_satuan - harga_modal);

      detailRows.push({
        id_produk: p.id_produk,
        jumlah: reqItem.jumlah,
        harga_satuan,
        harga_modal,
        stok_lama: p.stok,
      });
    }

    const total = subtotal + data.penyerahan.ongkos_kirim;
    const no_pesanan = await m.buatNomorUnik(conn);
    const token_bukti = crypto.randomBytes(32).toString('hex');

    await m.simpanHeaderPesanan(conn, {
      no_pesanan,
      nama_pembeli: data.nama_pembeli,
      kontak: data.kontak,
      jenis_pembeli: data.jenis_pembeli,
      tipe: data.tipe,
      status_pesanan: 'baru',
      metode_bayar: data.metode_bayar,
      status_bayar: 0,
      total,
      keuntungan,
      catatan: data.catatan,
      catatan_tempo: data.catatan_tempo,
      jatuh_tempo: data.jatuh_tempo,
      token_bukti,
      id_pengguna: pengguna.id,
    });

    await m.simpanDetailPesanan(conn, no_pesanan, detailRows);
    await m.simpanPenyerahan(conn, { no_pesanan, ...data.penyerahan });

    // KF-08 & D-13: hanya pesanan Ready (tipe = 1) yang mengurangi stok
    if (data.tipe === 1) {
      for (const d of detailRows) {
        const stok_sesudah = d.stok_lama - d.jumlah;
        await stokModel.setStok(conn, d.id_produk, stok_sesudah);
        await stokModel.tulisMutasi(conn, {
          id_produk: d.id_produk,
          no_pesanan,
          id_pengguna: pengguna.id,
          jenis: 'keluar',
          jumlah: -d.jumlah,
          stok_sesudah,
          alasan: no_pesanan,
        });
      }
    }

    // D-17 & D-18: siapkan baris pembayaran menunggu untuk QRIS (15 menit) dan Transfer Bank
    if (data.metode_bayar === 'transfer') {
      await pembayaranModel.buatPembayaran(conn, {
        no_pesanan,
        metode: 'transfer',
        jumlah: total,
        sumber: 'manual',
        status: 'menunggu',
        id_pengguna: pengguna.id,
      });
    } else if (data.metode_bayar === 'qris') {
      const kedaluwarsa = new Date(Date.now() + 15 * 60 * 1000);
      await pembayaranModel.buatPembayaran(conn, {
        no_pesanan,
        metode: 'qris',
        jumlah: total,
        sumber: 'manual',
        status: 'menunggu',
        kedaluwarsa_pada: formatMysqlDatetime(kedaluwarsa),
        id_pengguna: pengguna.id,
      });
    }

    const detail = await m.detailPesanan(conn, no_pesanan);
    return {
      ...detail,
      rekening: env.usaha,
    };
  });
}

async function daftar(q = {}) {
  const statusBayar = q.status_bayar === '1' || q.status_bayar === 'lunas' ? 1 : (q.status_bayar === '0' || q.status_bayar === 'belum_lunas' ? 0 : undefined);
  const tipe = q.tipe === '1' || q.tipe === 'ready' ? 1 : (q.tipe === '0' || q.tipe === 'po' ? 0 : undefined);
  const pesanan = await m.daftarPesanan({
    cari: teks(q.cari),
    tanggal: teks(q.tanggal),
    mulai: teks(q.mulai),
    sampai: teks(q.sampai),
    status_pesanan: teks(q.status_pesanan),
    status_bayar: statusBayar,
    metode: teks(q.metode),
    tipe,
    status_tampilan: teks(q.status_tampilan),
  });
  return { pesanan };
}

async function detail(no_pesanan) {
  const no = teks(no_pesanan);
  const d = await m.detailPesanan(pool, no);
  if (!d) throw notFound('Pesanan tidak ditemukan');
  return {
    ...d,
    rekening: env.usaha,
  };
}

async function ubahStatus(no_pesanan, body) {
  const no = teks(no_pesanan);
  const status = teks(body.status_pesanan).toLowerCase();
  if (!STATUS_PESANAN_PROGRES.includes(status)) {
    throw badRequest('Status pesanan tidak valid', { status_pesanan: 'Status tidak valid' });
  }
  const kurir = teks(body.kurir);
  const no_resi = teks(body.no_resi);

  return withTransaction(async (conn) => {
    const p = await m.kunciPesanan(conn, no);
    if (!p) throw notFound('Pesanan tidak ditemukan');
    if (p.status_pesanan === 'dibatalkan') {
      throw badRequest('Pesanan yang sudah dibatalkan tidak dapat diubah statusnya');
    }
    await m.ubahStatusPesanan(conn, no, status);
    if (kurir || no_resi) {
      await m.ubahInfoPengiriman(conn, no, { kurir: kurir || null, no_resi: no_resi || null });
    }
    return m.detailPesanan(conn, no);
  });
}

module.exports = {
  simpanPesanan,
  daftar,
  detail,
  ubahStatus,
  BIAYA_PO_PER_BOTOL,
  formatMysqlDatetime,
};
