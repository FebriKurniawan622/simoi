import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import pool from '../config/db.js';
import { writeLog } from '../utils/logger.js';

const router = express.Router();

const archiveDir = path.resolve('storage', 'archives');

function ensureArchiveDir() {
    if (!fs.existsSync(archiveDir)) {
        fs.mkdirSync(archiveDir, { recursive: true });
    }
}

ensureArchiveDir();

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        try {
            ensureArchiveDir();
            cb(null, archiveDir);
        } catch (err) {
            cb(err);
        }
    },
    filename: (req, file, cb) => {
        const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
        cb(null, `${Date.now()}_${safeName}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 } // batas 10 MB per dokumen
});

function handleSingleUpload(req, res, next) {
    upload.single('file')(req, res, (err) => {
        if (!err) return next();
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'Ukuran file maksimal 10 MB.' });
        }
        return next(err);
    });
}

// Ambil daftar arsip dokumen
router.get('/', async (req, res, next) => {
    try {
        const [rows] = await pool.query('SELECT * FROM documents ORDER BY uploaded_at DESC');
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// Upload & simpan metadata dokumen baru
router.post('/upload', handleSingleUpload, async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'File dokumen wajib diunggah.' });
        }

        const { title, category = 'Umum' } = req.body;
        const docTitle = (title && title.trim()) || req.file.originalname;
        const uploadedBy = req.user?.id || req.body.uploaded_by || null;

        const [result] = await pool.query(
            'INSERT INTO documents (title, category, file_name, file_path, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)',
            [docTitle, category, req.file.filename, req.file.path, req.file.size, uploadedBy]
        );

        await writeLog({
            userId: uploadedBy,
            level: 'INFO',
            module: 'ARCHIVE',
            action: 'UPLOAD_DOCUMENT',
            details: `Mengunggah dokumen "${docTitle}" (${req.file.filename})`
        });

        res.status(201).json({
            id: result.insertId,
            title: docTitle,
            category,
            file_name: req.file.filename,
            file_path: req.file.path,
            file_size: req.file.size
        });
    } catch (err) {
        next(err);
    }
});

// Unduh file arsip berdasarkan ID dokumen
router.get('/download/:id', async (req, res, next) => {
    try {
        const [[doc]] = await pool.query('SELECT * FROM documents WHERE id = ?', [req.params.id]);
        if (!doc) {
            return res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        }

        const absolutePath = path.resolve(doc.file_path);
        if (!fs.existsSync(absolutePath)) {
            return res.status(404).json({ error: 'File fisik dokumen tidak ditemukan di storage.' });
        }

        res.download(absolutePath, doc.file_name);
    } catch (err) {
        next(err);
    }
});

export default router;