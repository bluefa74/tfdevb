const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASS = process.env.ADMIN_PASS || 'tfdev2025';
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json({ limit: '20mb' }));
app.use(express.static(path.join(__dirname, '.')));

// ── Data helpers ──────────────────────────────────────────
function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return { products: [], transactions: {} };
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch { return { products: [], transactions: {} }; }
}
function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ── Auth middleware ───────────────────────────────────────
function adminAuth(req, res, next) {
  const token = req.headers['x-admin-token'];
  if (token !== crypto.createHash('sha256').update(ADMIN_PASS).digest('hex')) {
    return res.status(401).json({ error: 'Non autorisé' });
  }
  next();
}

// ── API: Auth ─────────────────────────────────────────────
app.post('/api/auth/login', (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASS) {
    const token = crypto.createHash('sha256').update(ADMIN_PASS).digest('hex');
    res.json({ token });
  } else {
    res.status(401).json({ error: 'Mot de passe incorrect' });
  }
});

// ── API: Products ─────────────────────────────────────────
app.get('/api/products', (req, res) => {
  const { products } = readData();
  // Never send rarData to public
  const safe = products.map(({ rarData, ...p }) => p);
  res.json(safe);
});

app.post('/api/products', adminAuth, (req, res) => {
  const data = readData();
  const product = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    createdAt: Date.now(),
    ...req.body
  };
  data.products.unshift(product);
  writeData(data);
  const { rarData, ...safe } = product;
  res.json(safe);
});

app.delete('/api/products/:id', adminAuth, (req, res) => {
  const data = readData();
  data.products = data.products.filter(p => p.id !== req.params.id);
  writeData(data);
  res.json({ ok: true });
});

// ── API: Transactions ─────────────────────────────────────
app.post('/api/transactions/verify', (req, res) => {
  const { txId, productTitle } = req.body;
  const { products, transactions } = readData();
  const tx = transactions[txId?.toUpperCase()];
  if (!tx) return res.json({ ok: false, error: 'Transaction non trouvée.' });
  const product = products.find(p => p.id === tx.productId);
  if (!product) return res.json({ ok: false, error: 'Produit introuvable.' });
  if (!product.rarData) return res.json({ ok: false, error: 'Fichier non disponible. Contactez l\'admin.' });
  res.json({ ok: true, title: product.title, rarData: product.rarData });
});

app.post('/api/transactions/validate', adminAuth, (req, res) => {
  const { txId, productId } = req.body;
  const data = readData();
  data.transactions[txId.toUpperCase()] = { productId, validatedAt: Date.now() };
  writeData(data);
  res.json({ ok: true });
});

app.get('/api/transactions', adminAuth, (req, res) => {
  const { transactions, products } = readData();
  res.json({ transactions, products: products.map(({ rarData, ...p }) => p) });
});

// ── Catch-all ─────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => console.log(`TFDEV running on port ${PORT}`));
