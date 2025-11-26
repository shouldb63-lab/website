require('dotenv').config();
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const multer = require('multer');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const UPLOADS = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS);

const upload = multer({ dest: UPLOADS });
const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOADS));
app.use(express.static(path.join(__dirname, '../frontend')));

// Simple DB (file: data.db)
const DB_FILE = path.join(__dirname, 'data.db');
const db = new sqlite3.Database(DB_FILE);

// init tables
db.serialize(()=>{
  db.run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT,
    title TEXT,
    url TEXT,
    icon TEXT,
    views INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
});

// In-memory token store (token -> {expires: timestamp})
const tokens = {};
function generateToken(){ return crypto.randomBytes(24).toString('hex'); }
function cleanTokens(){
  const now = Date.now();
  for(const t of Object.keys(tokens)){
    if(tokens[t].expires <= now) delete tokens[t];
  }
}
setInterval(cleanTokens, 60_000);

// Public search: by query or code
app.get('/api/products', (req,res)=>{
  const q = (req.query.q || '').trim();
  if (!q) {
    db.all("SELECT * FROM products ORDER BY created_at DESC LIMIT 50", [], (err, rows)=>{
      if (err) return res.status(500).json({error: err.message});
      res.json(rows);
    });
    return;
  }
  db.all("SELECT * FROM products WHERE code = ? OR title LIKE ? OR url LIKE ? LIMIT 100", [q, `%${q}%`, `%${q}%`], (err, rows)=>{
    if (err) return res.status(500).json({error: err.message});
    res.json(rows);
  });
});

// View single product (increment views)
app.get('/api/product/:id', (req,res)=>{
  const id = req.params.id;
  db.get("SELECT * FROM products WHERE id = ?", [id], (err,row)=>{
    if (err) return res.status(500).json({error: err.message});
    if (!row) return res.status(404).json({error: 'Not found'});
    db.run("UPDATE products SET views = views + 1 WHERE id = ?", [id]);
    row.views = row.views + 1;
    res.json(row);
  });
});

// Admin token login
app.post('/api/admin/login', (req,res)=>{
  const { password } = req.body;
  const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';
  if(!password) return res.status(400).json({ error: 'password required' });
  if(password !== ADMIN_PASS) return res.status(401).json({ error: 'invalid password' });
  const token = generateToken();
  const ttl = 24*60*60*1000; // 24 hours
  tokens[token] = { expires: Date.now() + ttl };
  res.json({ token, expires_in: ttl/1000 });
});

// Admin auth middleware (token-based)
function requireAdmin(req,res,next){
  const auth = req.headers['authorization'] || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if(!m) return res.status(401).json({ error: 'missing token' });
  const token = m[1];
  if(!tokens[token]) return res.status(401).json({ error: 'invalid or expired token' });
  next();
}

// Add product (with optional icon upload)
app.post('/api/admin/product', requireAdmin, upload.single('icon'), (req,res)=>{
  const { code, title, url } = req.body;
  let iconPath = null;
  if (req.file) {
    iconPath = '/uploads/' + req.file.filename;
  }
  db.run("INSERT INTO products (code, title, url, icon) VALUES (?,?,?,?)", [code, title, url, iconPath], function(err){
    if (err) return res.status(500).json({error: err.message});
    res.json({id: this.lastID});
  });
});

// Update product
app.put('/api/admin/product/:id', requireAdmin, upload.single('icon'), (req,res)=>{
  const id = req.params.id;
  const { code, title, url } = req.body;
  if (req.file) {
    const iconPath = '/uploads/' + req.file.filename;
    db.run("UPDATE products SET code = ?, title = ?, url = ?, icon = ? WHERE id = ?", [code, title, url, iconPath, id], function(err){
      if (err) return res.status(500).json({error: err.message});
      res.json({changed: this.changes});
    });
  } else {
    db.run("UPDATE products SET code = ?, title = ?, url = ? WHERE id = ?", [code, title, url, id], function(err){
      if (err) return res.status(500).json({error: err.message});
      res.json({changed: this.changes});
    });
  }
});

// Delete
app.delete('/api/admin/product/:id', requireAdmin, (req,res)=>{
  db.run("DELETE FROM products WHERE id = ?", [req.params.id], function(err){
    if (err) return res.status(500).json({error: err.message});
    res.json({deleted: this.changes});
  });
});

// Top viewed
app.get('/api/admin/stats/top', requireAdmin, (req,res)=>{
  db.all("SELECT * FROM products ORDER BY views DESC LIMIT 20", [], (err, rows)=>{
    if (err) return res.status(500).json({error: err.message});
    res.json(rows);
  });
});

// Simple search by code (admin/public)
app.get('/api/search/code/:code', (req,res)=>{
  const code = req.params.code;
  db.all("SELECT * FROM products WHERE code = ? LIMIT 100", [code], (err, rows)=>{
    if (err) return res.status(500).json({error: err.message});
    res.json(rows);
  });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=>console.log('Server listening on',PORT));
