import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { api, qs, rupiah, formatTanggal, hariIniIso } from '../api';
import { useToast } from '../components/Toast';
import Dialog from '../components/Dialog';
import { Field, Kepala, StatCard } from '../components/ui';
import {
  IconReceipt,
  IconPlus,
  IconSearch,
  IconWallet,
  IconClock,
  IconCheckCircle,
  IconPencil,
  IconTrash,
  IconCalendar,
} from '../components/icons';

/** L-21 Pengeluaran (Kasir: Form & Daftar Hari Ini; Pemilik: Daftar, Ubah Status, Edit, Hapus). */
export default function Pengeluaran() {
  const { pengguna } = useAuth();
  const toast = useToast();
  const pemilik = pengguna.peran === 'pemilik';

  const [cari, setCari] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [mulai, setMulai] = useState('');
  const [sampai, setSampai] = useState('');
  const [data, setData] = useState({
    ringkasan: { total_pengeluaran: 0, belum_lunas: 0, sudah_lunas: 0 },
    pengeluaran: [],
  });
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  // Form Pengeluaran (L-21 Kasir & Tambah/Edit Pemilik)
  const [form, setForm] = useState({ tanggal: hariIniIso(), keperluan: '', keterangan: '', jumlah: '', status_bayar: 1 });
  const [galatForm, setGalatForm] = useState({});
  const [simpanProses, setSimpanProses] = useState(false);

  // Modal Tambah/Edit (Pemilik), Modal Ubah Status (L-21 Gambar 6.41), Dialog Hapus
  const [modalForm, setModalForm] = useState(null); // { mode: 'baru' | 'edit', id? }
  const [modalStatus, setModalStatus] = useState(null); // row pengeluaran
  const [statusPilihan, setStatusPilihan] = useState(1);
  const [hapusRow, setHapusRow] = useState(null);

  const muat = useCallback(() => {
    setMemuat(true);
    api
      .get(`/api/pengeluaran${qs({ cari, status: statusFilter, mulai, sampai })}`)
      .then((d) => {
        setData(d);
        setGalat('');
        setMemuat(false);
      })
      .catch((e) => {
        setGalat(e.message);
        setMemuat(false);
      });
  }, [cari, statusFilter, mulai, sampai]);

  useEffect(() => {
    const t = setTimeout(muat, 180);
    return () => clearTimeout(t);
  }, [muat]);

  function validasiForm(f) {
    const g = {};
    if (!f.tanggal) g.tanggal = 'Tanggal wajib diisi';
    if (!f.keperluan.trim()) g.keperluan = 'Keperluan pengeluaran wajib diisi';
    const nominal = Number(f.jumlah);
    if (!Number.isInteger(nominal) || nominal <= 0) g.jumlah = 'Nominal pengeluaran harus lebih dari 0';
    setGalatForm(g);
    return Object.keys(g).length === 0;
  }

  async function submitForm(e) {
    e.preventDefault();
    if (!validasiForm(form)) return;
    setSimpanProses(true);
    try {
      if (modalForm?.mode === 'edit') {
        await api.put(`/api/pengeluaran/${modalForm.id}`, {
          ...form,
          jumlah: Number(form.jumlah),
        });
        toast('Pengeluaran berhasil diperbarui');
        setModalForm(null);
      } else {
        await api.post('/api/pengeluaran', {
          ...form,
          jumlah: Number(form.jumlah),
        });
        toast('Pengeluaran berhasil dicatat');
        setForm({ tanggal: hariIniIso(), keperluan: '', keterangan: '', jumlah: '', status_bayar: 1 });
        setModalForm(null);
      }
      muat();
    } catch (err) {
      if (err.galat) setGalatForm(err.galat);
      toast(err.message, 'galat');
    } finally {
      setSimpanProses(false);
    }
  }

  async function simpanUbahStatus() {
    if (!modalStatus) return;
    setSimpanProses(true);
    try {
      await api.patch(`/api/pengeluaran/${modalStatus.id_pengeluaran}/status`, { status_bayar: statusPilihan });
      toast('Status pengeluaran diperbarui');
      setModalStatus(null);
      muat();
    } catch (err) {
      toast(err.message, 'galat');
    } finally {
      setSimpanProses(false);
    }
  }

  async function konfirmasiHapus() {
    if (!hapusRow) return;
    try {
      await api.del(`/api/pengeluaran/${hapusRow.id_pengeluaran}`);
      toast('Pengeluaran berhasil dihapus');
      setHapusRow(null);
      muat();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  const r = data.ringkasan;

  return (
    <div className="halaman-pengeluaran">
      <Kepala
        judul="Pengeluaran"
        sub={
          pemilik
            ? 'Catatan dibuat oleh Kasir dan Pemilik. Pemilik memantau dan memperbarui status pembayarannya.'
            : 'Pencatatan biaya operasional toko oleh kasir.'
        }
        icon={<IconReceipt size={22} />}
        kanan={
          pemilik && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setForm({ tanggal: hariIniIso(), keperluan: '', keterangan: '', jumlah: '', status_bayar: 1 });
                setGalatForm({});
                setModalForm({ mode: 'baru' });
              }}
            >
              <IconPlus size={16} />
              <span>Catat Pengeluaran</span>
            </button>
          )
        }
      />

      {/* Ringkasan untuk Pemilik (SDD Gambar 6.40) */}
      {pemilik && (
        <div className="kisi-kartu kisi-kartu-3">
          <StatCard
            judul="Total pengeluaran"
            nilai={rupiah(r.total_pengeluaran)}
            ket="Periode filter aktif"
            icon={<IconWallet size={18} />}
          />
          <StatCard
            judul="Belum lunas"
            nilai={String(r.belum_lunas).padStart(2, '0')}
            ket="Menunggu pembayaran"
            icon={<IconClock size={18} />}
            status={r.belum_lunas > 0 ? 'danger' : 'default'}
          />
          <StatCard
            judul="Sudah lunas"
            nilai={String(r.sudah_lunas).padStart(2, '0')}
            ket="Pengeluaran selesai"
            icon={<IconCheckCircle size={18} />}
            status="success"
          />
        </div>
      )}

      {/* Tampilan Kasir: Form Pengeluaran langsung sesuai SDD Gambar 6.39 */}
      {!pemilik && (
        <div className="panel panel-form-pengeluaran" style={{ marginBottom: 24 }}>
          <h2 style={{ marginBottom: 14 }}>Form Pengeluaran</h2>
          <form onSubmit={submitForm} noValidate>
            <div className="baris2">
              <Field label="Tanggal" galat={galatForm.tanggal} icon={<IconCalendar size={14} />}>
                <input
                  type="date"
                  value={form.tanggal}
                  onChange={(e) => setForm((s) => ({ ...s, tanggal: e.target.value }))}
                  className={galatForm.tanggal ? 'salah' : ''}
                />
              </Field>
              <Field label="Keperluan" galat={galatForm.keperluan}>
                <input
                  type="text"
                  placeholder="Contoh: Bahan kemasan, Listrik toko"
                  value={form.keperluan}
                  onChange={(e) => setForm((s) => ({ ...s, keperluan: e.target.value }))}
                  className={galatForm.keperluan ? 'salah' : ''}
                />
              </Field>
            </div>
            <Field label="Keterangan (Opsional)" galat={galatForm.keterangan}>
              <textarea
                rows={2}
                placeholder="Masukkan keterangan tambahan..."
                value={form.keterangan}
                onChange={(e) => setForm((s) => ({ ...s, keterangan: e.target.value }))}
              />
            </Field>
            <div className="baris2" style={{ alignItems: 'end' }}>
              <Field label="Nominal (Rp)" galat={galatForm.jumlah}>
                <div className="input-prefix-wrap">
                  <span className="input-prefix">Rp</span>
                  <input
                    type="number"
                    min={1}
                    placeholder="Masukkan nominal"
                    value={form.jumlah}
                    onChange={(e) => setForm((s) => ({ ...s, jumlah: e.target.value }))}
                    className={galatForm.jumlah ? 'salah' : ''}
                  />
                </div>
              </Field>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
                <button type="submit" className="btn" disabled={simpanProses}>
                  {simpanProses ? 'Menyimpan...' : 'Simpan Pengeluaran'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Filter & Daftar Pengeluaran */}
      <div className="bar-filter">
        <div className="input-search-wrap">
          <IconSearch size={16} className="search-icon" />
          <input
            type="search"
            placeholder="Cari keperluan atau keterangan..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ maxWidth: 170 }}>
          <option value="">Semua Status</option>
          <option value="lunas">Lunas</option>
          <option value="belum_lunas">Belum Lunas</option>
        </select>
        <input type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} aria-label="Dari tanggal" style={{ maxWidth: 155 }} />
        <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} aria-label="Sampai tanggal" style={{ maxWidth: 155 }} />
        {(mulai || sampai) && (
          <button type="button" className="btn garis" onClick={() => { setMulai(''); setSampai(''); }}>
            Reset Tanggal
          </button>
        )}
      </div>

      {galat && <div className="kotak-galat">{galat}</div>}

      <div className="panel">
        {memuat ? (
          <div className="kosong">Memuat data pengeluaran...</div>
        ) : data.pengeluaran.length === 0 ? (
          <div className="kosong">Belum ada catatan pengeluaran.</div>
        ) : (
          <div className="tabel-gulir">
            <table>
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Keperluan</th>
                  <th>Dicatat Oleh</th>
                  <th>Nominal</th>
                  <th>Status</th>
                  {pemilik && <th>Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {data.pengeluaran.map((row) => (
                  <tr key={row.id_pengeluaran}>
                    <td>{formatTanggal(row.tanggal, true)}</td>
                    <td>
                      <strong>{row.keperluan}</strong>
                      {row.keterangan && <div className="petunjuk-teks">{row.keterangan}</div>}
                    </td>
                    <td>
                      {row.nama_pencatat} <span className="petunjuk-teks">({row.peran_pencatat === 'pemilik' ? 'Pemilik' : 'Kasir'})</span>
                    </td>
                    <td><strong>{rupiah(row.jumlah)}</strong></td>
                    <td>
                      <span className={`lencana ${Number(row.status_bayar) === 1 ? 'hijau' : 'merah'}`}>
                        <span className="lencana-dot" />
                        <span>{Number(row.status_bayar) === 1 ? 'Lunas' : 'Belum Lunas'}</span>
                      </span>
                    </td>
                    {pemilik && (
                      <td>
                        <div className="aksi-tabel">
                          <button
                            type="button"
                            className="btn-ikon"
                            onClick={() => {
                              setModalStatus(row);
                              setStatusPilihan(Number(row.status_bayar));
                            }}
                          >
                            <span>Ubah Status</span>
                          </button>
                          <button
                            type="button"
                            className="btn-ikon"
                            title="Edit pengeluaran"
                            onClick={() => {
                              setForm({
                                tanggal: String(row.tanggal).slice(0, 10),
                                keperluan: row.keperluan,
                                keterangan: row.keterangan || '',
                                jumlah: String(row.jumlah),
                                status_bayar: Number(row.status_bayar),
                              });
                              setGalatForm({});
                              setModalForm({ mode: 'edit', id: row.id_pengeluaran });
                            }}
                          >
                            <IconPencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn-ikon bahaya"
                            title="Hapus pengeluaran"
                            onClick={() => setHapusRow(row)}
                          >
                            <IconTrash size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Pengeluaran untuk Pemilik */}
      {modalForm && (
        <div className="latar" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={submitForm} noValidate>
            <h3>{modalForm.mode === 'edit' ? 'Edit Pengeluaran' : 'Catat Pengeluaran'}</h3>
            <Field label="Tanggal" galat={galatForm.tanggal}>
              <input
                type="date"
                value={form.tanggal}
                onChange={(e) => setForm((s) => ({ ...s, tanggal: e.target.value }))}
              />
            </Field>
            <Field label="Keperluan" galat={galatForm.keperluan}>
              <input
                type="text"
                value={form.keperluan}
                onChange={(e) => setForm((s) => ({ ...s, keperluan: e.target.value }))}
              />
            </Field>
            <Field label="Keterangan (Opsional)">
              <input
                type="text"
                value={form.keterangan}
                onChange={(e) => setForm((s) => ({ ...s, keterangan: e.target.value }))}
              />
            </Field>
            <Field label="Nominal (Rp)" galat={galatForm.jumlah}>
              <input
                type="number"
                min={1}
                value={form.jumlah}
                onChange={(e) => setForm((s) => ({ ...s, jumlah: e.target.value }))}
              />
            </Field>
            <Field label="Status Pembayaran">
              <select
                value={form.status_bayar}
                onChange={(e) => setForm((s) => ({ ...s, status_bayar: Number(e.target.value) }))}
              >
                <option value={1}>Lunas</option>
                <option value={0}>Belum Lunas</option>
              </select>
            </Field>
            <div className="modal-aksi">
              <button type="button" className="btn garis" onClick={() => setModalForm(null)}>Batal</button>
              <button type="submit" className="btn" disabled={simpanProses}>
                {simpanProses ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal L-21 Ubah Status Pengeluaran (SDD Gambar 6.41) */}
      {modalStatus && (
        <div className="latar" role="dialog" aria-modal="true">
          <div className="modal">
            <h3>Ubah Status Pengeluaran</h3>
            <p className="petunjuk-teks" style={{ marginBottom: 14 }}>
              Perbarui status pembayaran pengeluaran yang dicatat.
            </p>
            <div className="detail-kv-list" style={{ marginBottom: 16 }}>
              <div className="detail-kv"><span>Tanggal</span><strong>{formatTanggal(modalStatus.tanggal)}</strong></div>
              <div className="detail-kv"><span>Keperluan</span><strong>{modalStatus.keperluan}</strong></div>
              <div className="detail-kv"><span>Dicatat oleh</span><strong>{modalStatus.nama_pencatat}</strong></div>
              <div className="detail-kv"><span>Nominal</span><strong className="teks-emas">{rupiah(modalStatus.jumlah)}</strong></div>
            </div>

            <Field label="Status Pembayaran">
              <div className="radio-card-grid2">
                <button
                  type="button"
                  className={`radio-card danger-opt ${statusPilihan === 0 ? 'aktif' : ''}`}
                  onClick={() => setStatusPilihan(0)}
                >
                  <span>Belum Lunas</span>
                </button>
                <button
                  type="button"
                  className={`radio-card success-opt ${statusPilihan === 1 ? 'aktif' : ''}`}
                  onClick={() => setStatusPilihan(1)}
                >
                  <span>Lunas</span>
                </button>
              </div>
            </Field>

            <div className="modal-aksi">
              <button type="button" className="btn garis" onClick={() => setModalStatus(null)}>Batal</button>
              <button type="button" className="btn" disabled={simpanProses} onClick={simpanUbahStatus}>
                {simpanProses ? 'Menyimpan...' : 'Simpan Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      {hapusRow && (
        <Dialog
          judul="Hapus Catatan Pengeluaran?"
          onTutup={() => setHapusRow(null)}
          aksi={
            <>
              <button type="button" className="btn garis" onClick={() => setHapusRow(null)}>Batal</button>
              <button type="button" className="btn bahaya-solid" onClick={konfirmasiHapus}>Hapus</button>
            </>
          }
        >
          <p>
            Catatan "{hapusRow.keperluan}" sebesar {rupiah(hapusRow.jumlah)} akan dihapus permanen.
          </p>
        </Dialog>
      )}
    </div>
  );
}
