
const pool = require('./db');

async function testConnection() {
    try {
        const result = await pool.query('SELECT NOW()');

        console.log('PostgreSQL connecté !');
        console.log(result.rows[0]);

    } catch (error) {
        console.error('Erreur de connexion :', error.message);
    } finally {
        await pool.end();
    }
}

testConnection();
