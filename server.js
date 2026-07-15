const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const app = express();

app.use(express.json());
app.use(cors());
const db = new sqlite3.Database('./kas.db');

// 1. BIKIN TABEL
db.run(`CREATE TABLE IF NOT EXISTS warga (
  id INTEGER PRIMARY KEY AUTOINCREMENT, 
  nama TEXT, 
  no_rumah TEXT,
  target INTEGER DEFAULT 50000
)`);

db.run(`CREATE TABLE IF NOT EXISTS pembayaran (
  id INTEGER PRIMARY KEY AUTOINCREMENT, 
  id_warga INTEGER,
  tanggal TEXT, 
  jumlah INTEGER,
  keterangan TEXT,
  FOREIGN KEY (id_warga) REFERENCES warga(id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS kas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, 
  tanggal TEXT, 
  keterangan TEXT, 
  jenis TEXT, 
  jumlah INTEGER
)`);

db.run(`CREATE TABLE IF NOT EXISTS kas_agustus (
  id INTEGER PRIMARY KEY AUTOINCREMENT, 
  tanggal TEXT, 
  keterangan TEXT, 
  jumlah INTEGER
)`);

// 2. LOGIN
const USER = "bendahara";
const PASS = "12345";
app.post('/login', (req, res) => {
  const {user, pass} = req.body;
  res.json({sukses: user === USER && pass === PASS});
});

// 3. API WARGA
app.get('/warga', (req, res) => {
  db.all(`SELECT w.*, 
    IFNULL(SUM(p.jumlah),0) as sudah_bayar, 
    (w.target - IFNULL(SUM(p.jumlah),0)) as kurang 
    FROM warga w LEFT JOIN pembayaran p ON w.id = p.id_warga 
    GROUP BY w.id ORDER BY w.no_rumah`, [], (err, rows) => res.json(rows));
});

app.post('/warga', (req, res) => {
  db.run("INSERT INTO warga (nama, no_rumah) VALUES (?,?)", [req.body.nama, req.body.no_rumah]);
  res.json({sukses:true});
});

app.delete('/warga/:id', (req, res) => {
  db.run("DELETE FROM warga WHERE id=?", [req.params.id]);
  db.run("DELETE FROM pembayaran WHERE id_warga=?", [req.params.id]);
  res.json({sukses:true});
});

// 4. API IMPORT CSV
app.post('/import-warga', (req, res) => {
  const data = req.body.data;
  const stmt = db.prepare("INSERT INTO warga (nama, no_rumah) VALUES (?,?)");
  data.forEach(d => stmt.run(d.nama, d.no_rumah));
  stmt.finalize();
  res.json({sukses:true, jumlah: data.length});
});

// 5. API PEMBAYARAN IURAN WARGA
app.post('/bayar', (req, res) => {
  const {id_warga, tanggal, jumlah} = req.body;
  db.run("INSERT INTO pembayaran (id_warga, tanggal, jumlah, keterangan) VALUES (?,?,?,'Iuran Agustusan')", [id_warga, tanggal, jumlah]);
  res.json({sukses:true});
});

app.get('/riwayat-pembayaran', (req, res) => {
  db.all(`SELECT p.id, p.tanggal, p.jumlah, w.nama, w.no_rumah 
          FROM pembayaran p 
          JOIN warga w ON p.id_warga = w.id 
          ORDER BY p.tanggal DESC, p.id DESC`, [], (err, rows) => {
    res.json(rows);
  });
});

app.delete('/pembayaran/:id', (req, res) => {
  db.run("DELETE FROM pembayaran WHERE id=?", [req.params.id], () => res.json({sukses:true}));
});

// 6. API KAS AGUSTUSAN (PENGELUARAN)
app.get('/kas-agustus', (req, res) => {
  db.all("SELECT * FROM kas_agustus ORDER BY id DESC", [], (err, rows) => res.json(rows));
});

app.post('/kas-agustus', (req, res) => {
  const {tanggal, keterangan, jumlah} = req.body;
  db.run("INSERT INTO kas_agustus (tanggal, keterangan, jumlah) VALUES (?,?,?)", [tanggal, keterangan, jumlah]);
  res.json({sukses:true});
});

app.delete('/kas-agustus/:id', (req, res) => {
  db.run("DELETE FROM kas_agustus WHERE id=?", [req.params.id], (err) => res.json({sukses:true}));
});

app.get('/total-agustus', (req, res) => {
  db.get("SELECT SUM(jumlah) as total_keluar FROM kas_agustus", [], (err, row) => {
    res.json({total_keluar: row.total_keluar || 0});
  });
});

// 7. API KAS UMUM
app.get('/kas', (req, res) => { 
  db.all("SELECT * FROM kas ORDER BY id DESC", [], (err, rows) => res.json(rows)); 
});

app.post('/kas', (req, res) => {
  const {tanggal, keterangan, jenis, jumlah} = req.body;
  db.run("INSERT INTO kas (tanggal, keterangan, jenis, jumlah) VALUES (?,?,?,?)", [tanggal, keterangan, jenis, jumlah]);
  res.json({sukses: true});
});

app.put('/kas/:id', (req, res) => {
  const {tanggal, keterangan, jenis, jumlah} = req.body;
  db.run("UPDATE kas SET tanggal=?, keterangan=?, jenis=?, jumlah=? WHERE id=?", [tanggal, keterangan, jenis, jumlah, req.params.id]);
  res.json({sukses: true});
});

app.delete('/kas/:id', (req, res) => { 
  db.run("DELETE FROM kas WHERE id=?", [req.params.id]); 
  res.json({sukses: true}); 
});

app.get('/total', (req, res) => {
  db.get(`SELECT 
    SUM(CASE WHEN jenis='pemasukan' THEN jumlah ELSE 0 END) as total_masuk, 
    SUM(CASE WHEN jenis='pengeluaran' THEN jumlah ELSE 0 END) as total_keluar 
    FROM kas`, [], (err, row) => {
      const saldo = (row.total_masuk || 0) - (row.total_keluar || 0);
      res.json({...row, saldo});
    });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server jalan di port ${PORT}`));