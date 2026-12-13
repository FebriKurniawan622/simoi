import express from 'express';
import pool from '../config/db.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Middleware khusus role superadmin
function requireSuperAdmin(req, res, next) {
    const role = String(req.user?.role || '').toLowerCase();
    if (role !== 'superadmin') {
        return res.status(403).json({
            error: 'Akses ditolak. Fitur System Logs hanya tersedia untuk superadmin.'
        });
    }
    return next();
}

// GET /api/logs — Ambil catatan dari tabel system_logs khusus superadmin
router.get('/', authenticateToken, requireSuperAdmin, async (req, res, next) => {
    try {
        const level = String(req.query.level || '').trim().toUpperCase();
        const moduleName = String(req.query.module || '').trim().toUpperCase();
        const search = String(req.query.q || '').trim();
        const limitRaw = Number.parseInt(req.query.limit ?? '200', 10);
        const limit = Number.isFinite(limitRaw)
            ? Math.min(Math.max(limitRaw, 1), 1000)
            : 200;

        const conditions = [];
        const params = [];

        if (level && level !== 'ALL') {
            conditions.push('UPPER(l.level) = ?');
            params.push(level);
        }

        if (moduleName && moduleName !== 'ALL') {
            conditions.push('UPPER(l.module) = ?');
            params.push(moduleName);
        }

        if (search) {
            conditions.push(
                '(l.action LIKE ? OR l.details LIKE ? OR l.module LIKE ? OR COALESCE(u.email, \'\') LIKE ? OR COALESCE(u.name, \'\') LIKE ?)'
            );
            const likeVal = `%${search}%`;
            params.push(likeVal, likeVal, likeVal, likeVal, likeVal);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        const sql = `
            SELECT
                l.id,
                l.user_id,
                COALESCE(u.email, '') AS user_email,
                COALESCE(u.name, '') AS user_name,
                l.level,
                l.module,
                l.action,
                l.details,
                l.created_at
            FROM system_logs l
            LEFT JOIN users u ON u.id = l.user_id
            ${whereClause}
            ORDER BY l.created_at DESC, l.id DESC
            LIMIT ?
        `;

        params.push(limit);

        const [rows] = await pool.query(sql, params);

        return res.json({
            logs: rows,
            count: rows.length
        });
    } catch (err) {
        return next(err);
    }
});

export default router;