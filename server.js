import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import pool from './src/config/db.js';
import { authenticateToken } from './src/middlewares/authMiddleware.js';
import authRoutes from './src/routes/authRoutes.js';
import hrisRoutes from './src/routes/hrisRoutes.js';
import archiveRoutes from './src/routes/archiveRoutes.js';
import inventoryRoutes from './src/routes/inventoryRoutes.js';
import invoiceRoutes from './src/routes/invoiceRoutes.js';
import logRoutes from './src/routes/logRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Pastikan direktori penyimpanan arsip dan slip gaji selalu berupa folder
for (const subDir of ['archives', 'payslips']) {
    const fullDir = path.resolve(__dirname, 'storage', subDir);
    if (!fs.existsSync(fullDir)) {
        fs.mkdirSync(fullDir, { recursive: true });
    }
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Health check sistem & koneksi database
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ status: 'OK', database: 'connected' });
    } catch (err) {
        res.status(500).json({ status: 'ERROR', database: 'disconnected', error: err.message });
    }
});

// Route autentikasi publik (/api/auth/login, /api/auth/me)
app.use('/api/auth', authRoutes);

// Route modul operasional SIMOI
app.use('/api/hris', authenticateToken, hrisRoutes);
app.use('/api/archive', authenticateToken, archiveRoutes);
app.use('/api/inventory', authenticateToken, inventoryRoutes);
app.use('/api/invoices', authenticateToken, invoiceRoutes);
app.use('/api/logs', logRoutes);

// Handler error terpusat
app.use((err, req, res, next) => {
    const timestamp = new Date().toISOString();
    console.error(`[ERROR] ${timestamp} - ${err.stack || err.message || err}`);
    const statusCode = err.status || err.statusCode || 500;
    res.status(statusCode).json({
        error: err.message || 'Terjadi kesalahan internal pada server.'
    });
});

app.listen(PORT, () => {
    console.log(`SIMOI berjalan di http://localhost:${PORT}`);
});