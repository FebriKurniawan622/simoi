import express from 'express';
import pool from '../config/db.js';

const router = express.Router();

// Ambil daftar semua invoice (opsional filter ?status=unpaid|paid|overdue)
router.get('/', async (req, res, next) => {
    try {
        const { status } = req.query;
        let sql = 'SELECT * FROM invoices';
        const params = [];

        if (status && ['unpaid', 'paid', 'overdue'].includes(status)) {
            sql += ' WHERE status = ?';
            params.push(status);
        }

        sql += ' ORDER BY created_at DESC';
        const [rows] = await pool.query(sql, params);
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// Buat invoice customer baru
router.post('/', async (req, res, next) => {
    try {
        const {
            invoice_number,
            customer_name,
            customer_email = null,
            issue_date,
            due_date,
            total_amount
        } = req.body;

        const amount = Number(total_amount);
        if (!customer_name || !issue_date || !due_date || Number.isNaN(amount) || amount <= 0) {
            return res.status(400).json({
                error: 'customer_name, issue_date, due_date, dan total_amount (> 0) wajib diisi.'
            });
        }

        const invNumber =
            invoice_number && String(invoice_number).trim() !== ''
                ? String(invoice_number).trim()
                : `INV-${Date.now()}`;

        const [result] = await pool.query(
            `INSERT INTO invoices 
                (invoice_number, customer_name, customer_email, issue_date, due_date, total_amount, status) 
             VALUES (?, ?, ?, ?, ?, ?, 'unpaid')`,
            [invNumber, customer_name, customer_email, issue_date, due_date, amount]
        );

        res.status(201).json({
            id: result.insertId,
            invoice_number: invNumber,
            customer_name,
            customer_email,
            issue_date,
            due_date,
            total_amount: amount,
            status: 'unpaid'
        });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'Nomor invoice sudah digunakan.' });
        }
        next(err);
    }
});

// Perbarui status pembayaran invoice (unpaid | paid | overdue)
router.patch('/:id/status', async (req, res, next) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!['unpaid', 'paid', 'overdue'].includes(status)) {
            return res.status(400).json({
                error: 'Status tidak valid. Gunakan "unpaid", "paid", atau "overdue".'
            });
        }

        const [result] = await pool.query('UPDATE invoices SET status = ? WHERE id = ?', [status, id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Invoice tidak ditemukan.' });
        }

        res.json({ id: Number(id), status, message: 'Status invoice berhasil diperbarui.' });
    } catch (err) {
        next(err);
    }
});

export default router;