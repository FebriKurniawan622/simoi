import express from 'express';
import pool from '../config/db.js';
import PDFDocument from 'pdfkit';
import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';

const router = express.Router();

const payslipDir = path.resolve('storage', 'payslips');
if (!fs.existsSync(payslipDir)) {
    fs.mkdirSync(payslipDir, { recursive: true });
}

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

// Ambil daftar karyawan aktif
router.get('/employees', async (req, res, next) => {
    try {
        const [rows] = await pool.query('SELECT * FROM employees WHERE status = "active" ORDER BY nik ASC');
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// Ambil daftar slip gaji yang sudah dibuat
router.get('/payslips', async (req, res, next) => {
    try {
        const [rows] = await pool.query(`
            SELECT
                p.*,
                e.nik,
                e.full_name,
                e.email,
                e.department,
                e.position
            FROM payslips p
            JOIN employees e ON e.id = p.employee_id
            ORDER BY p.created_at DESC
        `);
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// Generate Slip Gaji PDF otomatis
router.post('/payslips/generate', async (req, res, next) => {
    try {
        const { employee_id, period, deductions = 0 } = req.body;
        const deductionAmount = Number(deductions || 0);

        if (!employee_id || !period || Number.isNaN(deductionAmount) || deductionAmount < 0) {
            return res.status(400).json({ error: 'Karyawan, periode, dan potongan (>= 0) wajib diisi.' });
        }

        const [[emp]] = await pool.query('SELECT * FROM employees WHERE id = ?', [employee_id]);
        if (!emp) {
            return res.status(404).json({ error: 'Karyawan tidak ditemukan.' });
        }

        const baseSalary = Number(emp.base_salary || 0);
        const allowance = Number(emp.allowance || 0);
        const netSalary = baseSalary + allowance - deductionAmount;

        const fileName = `slip_${emp.nik}_${period}.pdf`;
        const filePath = path.join('storage', 'payslips', fileName);
        const absoluteFilePath = path.resolve(filePath);

        const doc = new PDFDocument({ margin: 50 });
        const writeStream = fs.createWriteStream(absoluteFilePath);
        doc.pipe(writeStream);

        doc.fontSize(16).text('SLIP GAJI KARYAWAN - SIMOI', { align: 'center' });
        doc.moveDown();
        doc.fontSize(11).text(`Periode     : ${period}`);
        doc.text(`NIK         : ${emp.nik}`);
        doc.text(`Nama        : ${emp.full_name}`);
        doc.text(`Departemen  : ${emp.department || '-'}`);
        doc.text(`Jabatan     : ${emp.position || '-'}`);
        doc.moveDown();
        doc.text(`Gaji Pokok  : Rp ${baseSalary.toLocaleString('id-ID')}`);
        doc.text(`Tunjangan   : Rp ${allowance.toLocaleString('id-ID')}`);
        doc.text(`Potongan    : Rp ${deductionAmount.toLocaleString('id-ID')}`);
        doc.moveDown();
        doc.fontSize(13).text(`Total Diterima (Take Home Pay): Rp ${netSalary.toLocaleString('id-ID')}`);
        doc.end();

        await new Promise((resolve, reject) => {
            writeStream.on('finish', resolve);
            writeStream.on('error', reject);
        });

        await pool.query(`
            INSERT INTO payslips
                (employee_id, period, base_salary, allowance, deductions, net_salary, file_path, sent_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
            ON DUPLICATE KEY UPDATE
                base_salary = VALUES(base_salary),
                allowance = VALUES(allowance),
                deductions = VALUES(deductions),
                net_salary = VALUES(net_salary),
                file_path = VALUES(file_path),
                sent_status = 'pending',
                sent_at = NULL
        `, [employee_id, period, baseSalary, allowance, deductionAmount, netSalary, filePath]);

        res.json({
            message: `Slip gaji ${emp.full_name} (${period}) berhasil dibuat.`,
            file: fileName,
            netSalary
        });
    } catch (err) {
        next(err);
    }
});

// Unduh file PDF slip gaji
router.get('/payslips/:id/download', async (req, res, next) => {
    try {
        const [[slip]] = await pool.query('SELECT * FROM payslips WHERE id = ?', [req.params.id]);
        if (!slip || !slip.file_path) {
            return res.status(404).json({ error: 'File slip gaji tidak ditemukan.' });
        }

        const absolutePath = path.resolve(slip.file_path);
        if (!fs.existsSync(absolutePath)) {
            return res.status(404).json({ error: 'File fisik PDF tidak ada di folder storage/payslips.' });
        }

        res.download(absolutePath, path.basename(absolutePath));
    } catch (err) {
        next(err);
    }
});

// Kirim slip gaji PDF ke email karyawan
router.post('/payslips/:id/send-email', async (req, res, next) => {
    try {
        const [[slip]] = await pool.query(`
            SELECT p.*, e.full_name, e.email
            FROM payslips p
            JOIN employees e ON e.id = p.employee_id
            WHERE p.id = ?
        `, [req.params.id]);

        if (!slip) {
            return res.status(404).json({ error: 'Data slip gaji tidak ditemukan.' });
        }
        if (!slip.email) {
            return res.status(400).json({ error: 'Email karyawan belum terdaftar.' });
        }
        if (!slip.file_path || !fs.existsSync(path.resolve(slip.file_path))) {
            return res.status(404).json({ error: 'File PDF slip gaji belum tersedia.' });
        }

        await transporter.sendMail({
            from: `"HRIS SIMOI" <${process.env.SMTP_USER}>`,
            to: slip.email,
            subject: `Slip Gaji Periode ${slip.period} - ${slip.full_name}`,
            text: [
                `Halo ${slip.full_name},`,
                '',
                `Berikut terlampir slip gaji Anda untuk periode ${slip.period}.`,
                `Gaji Pokok : Rp ${Number(slip.base_salary).toLocaleString('id-ID')}`,
                `Tunjangan  : Rp ${Number(slip.allowance).toLocaleString('id-ID')}`,
                `Potongan   : Rp ${Number(slip.deductions).toLocaleString('id-ID')}`,
                `Diterima   : Rp ${Number(slip.net_salary).toLocaleString('id-ID')}`,
                '',
                'Salam,',
                'Tim HR & Operasional SIMOI'
            ].join('\n'),
            attachments: [
                {
                    filename: path.basename(slip.file_path),
                    path: path.resolve(slip.file_path)
                }
            ]
        });

        await pool.query(
            'UPDATE payslips SET sent_status = "sent", sent_at = NOW() WHERE id = ?',
            [slip.id]
        );

        res.json({ message: `Slip gaji berhasil dikirim ke ${slip.email}.` });
    } catch (err) {
        next(err);
    }
});

export default router;