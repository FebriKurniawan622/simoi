import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { writeLog } from '../utils/logger.js';

const router = express.Router();

// Login pengguna SIMOI
router.post('/login', async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email dan password wajib diisi.' });
        }

        const [[user]] = await pool.query(
            'SELECT id, name, email, password, role, is_active FROM users WHERE email = ?',
            [email]
        );

        if (!user || !user.is_active) {
            await writeLog({
                level: 'WARN',
                module: 'AUTH',
                action: 'LOGIN_FAILED',
                details: `Percobaan login gagal untuk email: ${email}`
            });
            return res.status(401).json({ error: 'Email atau password salah.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            await writeLog({
                userId: user.id,
                level: 'WARN',
                module: 'AUTH',
                action: 'LOGIN_WRONG_PASSWORD',
                details: `Password salah untuk user ID ${user.id} (${email})`
            });
            return res.status(401).json({ error: 'Email atau password salah.' });
        }

        const token = jwt.sign(
            { id: user.id, name: user.name, email: user.email, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '12h' }
        );

        await writeLog({
            userId: user.id,
            level: 'INFO',
            module: 'AUTH',
            action: 'LOGIN_SUCCESS',
            details: `User ${user.email} (${user.role}) berhasil login`
        });

        res.json({
            message: 'Login berhasil.',
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (err) {
        next(err);
    }
});

// Cek profil user dari token aktif
router.get('/me', authenticateToken, async (req, res) => {
    res.json({ user: req.user });
});

export default router;