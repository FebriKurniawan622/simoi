import express from 'express';
import pool from '../config/db.js';

const router = express.Router();

// Ambil daftar semua barang (bisa filter ?low_stock=true)
router.get('/items', async (req, res, next) => {
    try {
        let query = 'SELECT * FROM items ORDER BY item_name ASC';
        if (req.query.low_stock === 'true') {
            query = 'SELECT * FROM items WHERE stock <= min_stock ORDER BY stock ASC';
        }
        const [rows] = await pool.query(query);
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

// Tambah barang baru ke master inventori
router.post('/items', async (req, res, next) => {
    try {
        const { sku, item_name, unit = 'pcs', stock = 0, min_stock = 5 } = req.body;
        if (!sku || !item_name) {
            return res.status(400).json({ error: 'SKU dan nama barang wajib diisi.' });
        }

        const [result] = await pool.query(
            'INSERT INTO items (sku, item_name, unit, stock, min_stock) VALUES (?, ?, ?, ?, ?)',
            [sku, item_name, unit, Number(stock), Number(min_stock)]
        );

        res.status(201).json({
            id: result.insertId,
            sku,
            item_name,
            unit,
            stock: Number(stock),
            min_stock: Number(min_stock)
        });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'SKU barang sudah terdaftar.' });
        }
        next(err);
    }
});

// Catat transaksi stok masuk (IN) atau stok keluar (OUT)
router.post('/movements', async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
        const { item_id, type, quantity, notes = '', created_by = null } = req.body;
        const qty = Number(quantity);

        if (!item_id || !['IN', 'OUT'].includes(type) || !Number.isInteger(qty) || qty <= 0) {
            return res.status(400).json({
                error: 'Data tidak valid. Gunakan type "IN" atau "OUT" dan quantity bilangan bulat > 0.'
            });
        }

        await conn.beginTransaction();

        const [[item]] = await conn.query('SELECT * FROM items WHERE id = ? FOR UPDATE', [item_id]);
        if (!item) {
            await conn.rollback();
            return res.status(404).json({ error: 'Barang tidak ditemukan.' });
        }

        if (type === 'OUT' && item.stock < qty) {
            await conn.rollback();
            return res.status(400).json({
                error: `Stok tidak mencukupi. Stok tersedia: ${item.stock} ${item.unit}.`
            });
        }

        const newStock = type === 'IN' ? item.stock + qty : item.stock - qty;

        await conn.query('UPDATE items SET stock = ? WHERE id = ?', [newStock, item_id]);
        const [mov] = await conn.query(
            'INSERT INTO stock_movements (item_id, type, quantity, notes, created_by) VALUES (?, ?, ?, ?, ?)',
            [item_id, type, qty, notes, created_by]
        );

        await conn.commit();

        res.status(201).json({
            movement_id: mov.insertId,
            item_id,
            item_name: item.item_name,
            type,
            quantity: qty,
            previous_stock: item.stock,
            current_stock: newStock,
            low_stock_alert: newStock <= item.min_stock
        });
    } catch (err) {
        await conn.rollback();
        next(err);
    } finally {
        conn.release();
    }
});

// Riwayat keluar-masuk stok
router.get('/movements', async (req, res, next) => {
    try {
        const [rows] = await pool.query(`
            SELECT m.*, i.sku, i.item_name, i.unit
            FROM stock_movements m
            JOIN items i ON m.item_id = i.id
            ORDER BY m.created_at DESC
        `);
        res.json(rows);
    } catch (err) {
        next(err);
    }
});

export default router;