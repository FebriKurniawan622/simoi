import pool from '../config/db.js';

export async function writeLog({
    userId = null,
    level = 'INFO',
    module = 'SYSTEM',
    action,
    details = ''
}) {
    try {
        await pool.query(
            `INSERT INTO system_logs (user_id, level, module, action, details)
             VALUES (?, ?, ?, ?, ?)`,
            [userId, level, module, action, String(details)]
        );
    } catch (err) {
        console.error('[LOGGER ERROR] Gagal menulis ke system_logs:', err.message);
    }
}