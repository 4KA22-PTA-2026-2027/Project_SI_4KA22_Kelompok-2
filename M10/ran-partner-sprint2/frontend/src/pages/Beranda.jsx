import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, angka, rupiah, formatTanggal } from '../api';
import { useAuth } from '../auth';
import { Foto, Kepala, LencanaKondisi, StatCard } from '../components/ui';
import {
  IconBoxes,
  IconAlertTriangle,
  IconAlertCircle,
  IconBottle,
  IconArrowRight,
  IconCheckCircle,
  IconSliders,
  IconCrown,
  IconShield,
  IconReceipt,
  IconCreditCard,
  IconBarChart,
} from '../components/icons';

/** L-02 Beranda sesuai peran. Sprint 1: ringkasan stok dan peringatan stok (KF-06). */
export default function Beranda() {
  const { pengguna } = useAuth();
  const [data, setData] = useState(null);
  const [perhatian, setPerhatian] = useState([]);
  const [galat, setGalat] = useState('');
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    Promise.all([
      api.get('/api/beranda'),
      api.get('/api/stok?kondisi=habis'),
      api.get('/api/stok?kondisi=menipis'),
    ])
      .then(([b, habis, menipis]) => {
        if (!batal) {
          setData(b);
          setPerhatian([...habis.stok, ...menipis.stok]);
          setMemuat(false);
        }
      })
      .catch((e) => {
        if (!batal) {
          setGalat(e.message);
          setMemuat(false);
        }
      });
    return () => {
      batal = true;
    };
  }, []);

  const pemilik = pengguna.peran === 'pemilik';

  return (
    <div className="halaman-beranda">
      {/* Banner Ringkasan Atas */}
      <div className="banner-atelier">
        <div className="banner-konten">
          <div className="banner-badge">
            {pemilik ? <IconCrown size={13} /> : <IconShield size={13} />}
            <span>PORTAL OPERASIONAL {pengguna.peran.toUpperCase()}</span>
          </div>
          <h1 className="banner-judul">
            Selamat Datang, <span className="teks-emas">{pengguna.nama}</span>
          </h1>
          <p className="banner-sub">
            {pemilik
              ? 'Pantau pergerakan persediaan, aroma aktif, dan kesiapan operasional koleksi parfum RAN Partner.'
              : 'Pantau ketersediaan stok fisik dan varian parfum sebelum melayani pesanan pelanggan.'}
          </p>
        </div>
        <div className="banner-visual-wrap" aria-hidden="true">
          <img
            src="/assets/beranda-banner.svg"
            alt="RAN Partner Perfume"
            className="banner-visual-img"
          />
        </div>
      </div>

      <Kepala
        judul="Beranda"
        sub={
          pemilik
            ? 'Ringkasan usaha dan peringatan stok'
            : 'Ringkasan aktivitas operasional hari ini'
        }
        kanan={
          <div className="pengguna-info">
            <b>{pengguna.peran.toUpperCase()}</b>
            {pengguna.nama}
          </div>
        }
      />

      {galat && (
        <div className="kotak-galat">
          <IconAlertCircle size={18} />
          <span>{galat}</span>
        </div>
      )}

      {memuat && !data && (
        <div className="panel panel-memuat">
          <IconBottle size={36} className="animasi-putar" />
          <p>Memuat ringkasan data inventaris...</p>
        </div>
      )}

      {data && (
        <>
          <div className="kisi-kartu">
            <StatCard
              judul="Total Unit Stok"
              nilai={angka(data.stok.total_unit)}
              ket={`${data.stok.jumlah_varian} varian • ${data.stok.jumlah_aroma} aroma aktif`}
              icon={<IconBoxes size={22} />}
              status="gold"
            />
            <StatCard
              judul="Stok Menipis"
              nilai={String(data.stok.menipis).padStart(2, '0')}
              ket="Stok lebih dari 0 dan mencapai batas minimum"
              icon={<IconAlertTriangle size={22} />}
              status="amber"
            />
            <StatCard
              judul="Stok Habis"
              nilai={String(data.stok.habis).padStart(2, '0')}
              ket="Perlu pengadaan ulang"
              icon={<IconAlertCircle size={22} />}
              status="crimson"
            />
            {pemilik && (
              <StatCard
                judul="Jenis Aroma"
                nilai={String(data.produk.jenis_aroma).padStart(2, '0')}
                ket={`${data.produk.produk_nonaktif} varian nonaktif`}
                icon={<IconBottle size={22} />}
                status="emerald"
              />
            )}
          </div>

          {/* Section: Stok Perlu Diperiksa */}
          <div className="panel panel-perhatian">
            <div className="panel-kepala-bar">
              <div className="panel-judul-wrap">
                <span className="panel-icon-circle amber">
                  <IconAlertTriangle size={18} />
                </span>
                <div>
                  <h2>Stok perlu diperiksa</h2>
                  <p className="redup">
                    Varian yang habis atau sudah mencapai batas minimum persediaan.
                  </p>
                </div>
              </div>
              <span className="lencana-hitung">
                {perhatian.length} Item
              </span>
            </div>

            {perhatian.length === 0 ? (
              <div className="kosong-elegan">
                <div className="kosong-icon-wrap hijau">
                  <IconCheckCircle size={32} />
                </div>
                <h3>Semua stok dalam kondisi aman</h3>
                <p>Tidak ada varian parfum yang habis atau mencapai batas minimum stok.</p>
              </div>
            ) : (
              <div className="daftar-perhatian">
                {perhatian.map((s) => (
                  <div className="kartu-item-stok" key={s.id_produk}>
                    <div className="item-kiri">
                      <Foto src={s.foto} nama={s.nama_aroma} size={46} />
                      <div className="item-deskripsi">
                        <div className="item-nama">{s.nama_aroma}</div>
                        <div className="item-meta">
                          <span className="badge-ml">{s.ukuran_ml} ml</span>
                          <span className="pemisah">•</span>
                          <span>
                            Sisa: <strong className={s.stok === 0 ? 'teks-merah' : 'teks-kuning'}>{s.stok} botol</strong>
                          </span>
                          <span className="pemisah">•</span>
                          <span className="teks-redup">Minimum: {s.batas_stok_minimal} botol</span>
                        </div>
                      </div>
                    </div>
                    <div className="item-kanan">
                      <LencanaKondisi kondisi={s.kondisi} />
                      {pemilik && (
                        <Link
                          className="btn garis kecil btn-icon"
                          to={`/stok/ubah?produk=${s.id_produk}`}
                          title="Koreksi stok produk ini"
                        >
                          <IconSliders size={13} />
                          <span>Ubah</span>
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="panel-footer-aksi">
              <Link className="btn garis kecil btn-icon" to="/stok">
                <span>Buka daftar stok</span>
                <IconArrowRight size={14} />
              </Link>
            </div>
          </div>

          {/* Section: Ringkasan Penjualan & Aktivitas Transaksi Terbaru (Sprint 2 sesuai SDD Gambar 6.5) */}
          <div className="kisi-kartu kisi-kartu-3">
            <StatCard
              judul="Transaksi Hari Ini"
              nilai={String(data.hari_ini?.transaksi || 0)}
              ket="Pesanan aktif hari ini"
              icon={<IconReceipt size={20} />}
              status="gold"
            />
            <StatCard
              judul="Menunggu Pembayaran"
              nilai={String(data.ringkasan_pembayaran?.total_tertunda || 0)}
              ket={`${data.ringkasan_pembayaran?.belum_lunas || 0} tempo • ${data.ringkasan_pembayaran?.menunggu_pembayaran || 0} menunggu`}
              icon={<IconCreditCard size={20} />}
              status={data.ringkasan_pembayaran?.total_tertunda > 0 ? 'amber' : 'emerald'}
            />
            <StatCard
              judul="Penjualan Hari Ini"
              nilai={rupiah(data.hari_ini?.penjualan || 0)}
              ket={`Pengeluaran: ${rupiah(data.hari_ini?.pengeluaran || 0)}`}
              icon={<IconBarChart size={20} />}
              status="emerald"
            />
          </div>

          <div className="beranda-transaksi-grid">
            <div className="panel">
              <div className="panel-kepala-bar">
                <div className="panel-judul-wrap">
                  <span className="panel-icon-circle emas">
                    <IconReceipt size={18} />
                  </span>
                  <div>
                    <h2>Aktivitas Transaksi Terbaru</h2>
                    <p className="redup">Transaksi yang terakhir tercatat di sistem.</p>
                  </div>
                </div>
                <Link className="btn garis kecil btn-icon" to="/pembayaran">
                  <span>Lihat Pembayaran</span>
                  <IconArrowRight size={14} />
                </Link>
              </div>

              {!data.aktivitas_terbaru?.length ? (
                <div className="kosong">Belum ada transaksi tercatat.</div>
              ) : (
                <div className="wadah-tabel">
                  <table className="tabel">
                    <thead>
                      <tr>
                        <th style={{ width: 175 }}>Invoice</th>
                        <th style={{ width: 120 }}>Tanggal</th>
                        <th>Pelanggan</th>
                        <th className="angka" style={{ width: 130 }}>Total</th>
                        <th style={{ width: 125 }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.aktivitas_terbaru.map((t) => (
                        <tr key={t.no_pesanan}>
                          <td>
                            <Link to={`/pesanan/${t.no_pesanan}`} className="kode-pill">
                              {t.no_pesanan}
                            </Link>
                          </td>
                          <td>{formatTanggal(t.tanggal, true)}</td>
                          <td><strong>{t.nama_pembeli}</strong></td>
                          <td className="angka"><strong className="teks-emas">{rupiah(t.total)}</strong></td>
                          <td>
                            <span className={`lencana ${Number(t.status_bayar) === 1 ? 'hijau' : t.status_pesanan === 'dibatalkan' ? 'merah' : 'kuning'}`}>
                              <span className="lencana-dot" />
                              <span>{Number(t.status_bayar) === 1 ? 'Lunas' : t.status_pesanan === 'dibatalkan' ? 'Dibatalkan' : 'Belum Lunas'}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="panel">
              <h2 style={{ marginBottom: 14 }}>Ringkasan Pembayaran</h2>
              <div className="detail-kv-list">
                <div className="detail-kv">
                  <span>Menunggu pembayaran / konfirmasi</span>
                  <strong className="teks-emas">{data.ringkasan_pembayaran?.menunggu_pembayaran || 0} transaksi</strong>
                </div>
                <div className="detail-kv">
                  <span>Belum lunas (Tempo)</span>
                  <strong className="teks-kuning">{data.ringkasan_pembayaran?.belum_lunas || 0} transaksi</strong>
                </div>
                <div className="detail-kv">
                  <span>Pembayaran gagal / kedaluwarsa</span>
                  <strong className="teks-merah">{data.ringkasan_pembayaran?.pembayaran_gagal || 0} transaksi</strong>
                </div>
              </div>
              <div className="panel-footer-aksi" style={{ marginTop: 18 }}>
                <Link className="btn kecil blok" to="/katalog">
                  <span>Catat Pesanan Baru</span>
                  <IconArrowRight size={14} />
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
