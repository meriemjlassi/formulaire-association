
require('dotenv').config();
const envoyerEmail = require('./email');
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const app = express();

app.use(cors());
app.use(express.json());

// Vérification de la configuration
if (!process.env.ADMIN_PASSWORD || !process.env.JWT_SECRET) {
    console.error('Erreur : configuration .env manquante');
    process.exit(1);
}

// Test du serveur
app.get('/', (req, res) => {
    res.send('Backend Association fonctionne !');
});

// ======================================
// 1. CONNEXION ADMIN
// ======================================

app.post('/api/admin/login', (req, res) => {

    const { password } = req.body;

    if (password !== process.env.ADMIN_PASSWORD) {
        return res.status(401).json({
            message: 'Mot de passe incorrect'
        });
    }

    const token = jwt.sign(
        { role: 'admin' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
    );

    res.json({
        message: 'Connexion réussie',
        token: token
    });
});

// ======================================
// 2. PROTECTION DES ROUTES ADMIN
// ======================================

function verifierAdmin(req, res, next) {

    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            message: 'Accès interdit : connexion requise'
        });
    }

    const token = authHeader.split(' ')[1];

    try {

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        if (decoded.role !== 'admin') {
            return res.status(403).json({
                message: 'Accès réservé à l administration'
            });
        }

        next();

    } catch (error) {

        return res.status(401).json({
            message: 'Session expirée ou token invalide'
        });
    }
}

// ======================================
// 3. ENVOI DES DEMANDES D ADHESION
// ======================================

app.post('/api/adhesions', async (req, res) => {

    const data = req.body;

    const nom = data['الإسم'];
    const prenom = data['اللقب'];
    const email = data['البريد الإلكتروني'];

    if (!nom || !prenom || !email) {
        return res.status(400).json({
            message: 'Nom, prénom et email obligatoires'
        });
    }

    try {

        const result = await pool.query(
            `INSERT INTO adhesions
            (nom, prenom, email, donnees)
            VALUES ($1, $2, $3, $4)
            RETURNING id, date_inscription, statut`,
            [nom, prenom, email, data]
        );

        res.status(201).json({
            message: 'تم تسجيل مطلب الانخراط بنجاح!',
            id: result.rows[0].id,
            date: result.rows[0].date_inscription,
            statut: result.rows[0].statut
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message: 'حدث خطأ أثناء تسجيل المطلب'
        });
    }
});

// ======================================
// 4. AFFICHER TOUS LES ADHESIONS
// ======================================

app.get('/api/admin/adhesions', verifierAdmin, async (req, res) => {

    try {

        const recherche = req.query.recherche || '';

        const result = await pool.query(
            `SELECT id, nom, prenom, email,
                    date_inscription, statut
             FROM adhesions
             WHERE nom ILIKE $1
                OR prenom ILIKE $1
                OR email ILIKE $1
             ORDER BY id DESC`,
            [`%${recherche}%`]
        );

        res.json(result.rows);

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message: 'Erreur lors du chargement des demandes'
        });
    }
});

// ======================================
// 5. AFFICHER LES DETAILS D UNE DEMANDE
// ======================================

app.get('/api/admin/adhesions/:id', verifierAdmin, async (req, res) => {

    try {

        const result = await pool.query(
            `SELECT * FROM adhesions WHERE id = $1`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Demande introuvable'
            });
        }

        res.json(result.rows[0]);

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message: 'Erreur lors du chargement'
        });
    }
});

// ======================================
// 6. ACCEPTER OU REFUSER UNE DEMANDE
// ======================================

app.patch('/api/admin/adhesions/:id/statut', verifierAdmin, async (req, res) => {

    const { statut } = req.body;

    if (!['Acceptée', 'Refusée', 'En attente'].includes(statut)) {
        return res.status(400).json({
            message: 'Statut invalide'
        });
    }

    try {

        const result = await pool.query(
            `UPDATE adhesions
             SET statut = $1
             WHERE id = $2
             RETURNING id, nom, prenom, statut`,
            [statut, req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Demande introuvable'
            });
        }

        res.json({
            message: 'Statut modifié avec succès',
            demande: result.rows[0]
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message: 'Erreur lors de la modification'
        });
    }
});


// ======================================
// 7. ENVOI EMAIL MANUEL PAR ADMIN
// ======================================

app.post('/api/admin/send-email', verifierAdmin, async (req, res) => {

    const { destinataire, sujet, message } = req.body;

    if (!destinataire || !sujet || !message) {
        return res.status(400).json({
            message: 'Destinataire, sujet et message obligatoires'
        });
    }

    try {

        await envoyerEmail(destinataire, sujet, message);

        res.json({
            message: 'Email envoyé avec succès !'
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            message: 'Erreur lors de l envoi de l email'
        });
    }
});
// ======================================
// 8. LANCEMENT DU SERVEUR
// ======================================

const PORT = 3000;

app.listen(PORT, () => {
    console.log(`Serveur lancé sur http://localhost:${PORT}`);
});
