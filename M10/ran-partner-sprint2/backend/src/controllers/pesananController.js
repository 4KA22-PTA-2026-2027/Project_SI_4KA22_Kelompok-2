const s = require('../services/pesananService');

exports.simpan = async (req, res) => res.status(201).json({ pesan: 'Pesanan berhasil disimpan', ...(await s.simpanPesanan(req.body || {}, req.pengguna)) });
exports.daftar = async (req, res) => res.json(await s.daftar(req.query));
exports.detail = async (req, res) => res.json(await s.detail(req.params.no));
exports.ubahStatus = async (req, res) => res.json({ pesan: 'Status pesanan diperbarui', ...(await s.ubahStatus(req.params.no, req.body || {})) });
