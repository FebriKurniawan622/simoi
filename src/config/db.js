import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const isRemoteHost =
    Boolean(process.env.DB_HOST) &&
    process.env.DB_HOST !== '127.0.0.1' &&
    process.env.DB_HOST !== 'localhost';

const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'simoi_db',
    ssl: isRemoteHost
        ? {
              minVersion: 'TLSv1.2',
              rejectUnauthorized: true,
          }
        : undefined,
    waitForConnections: true,
    connectionLimit: 10,
});

export default pool;