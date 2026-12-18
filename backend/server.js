
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');


const pool = require('./db');

const app = express();

// ======================================
// 1. CONFIGURATION ET SECURITE
// ======================================

app.disable('x-powered-by');

if (
    !process.env.ADMIN_PASSWORD ||
    process.env.ADMIN_PASSWORD.length < 12 ||
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET.length < 32
) {
    console.error(
        'Erreur : ADMIN_PASSWORD (12 caractères minimum) et JWT_SECRET (32 minimum) requis dans .env'
    );
    process.exit(1);
}

app.use(helmet());

// Autoriser uniquement les origines configurées
const originsAutorisees = (
    process.env.FRONTEND_ORIGINS ||
    'http://localhost:5500,http://127.0.0.1:5500'
)
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin: function (origin, callback) {
        // Autoriser les outils locaux comme Postman sans Origin
        if (!origin || originsAutorisees.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error('Origine non autorisée'));
    },
    methods: ['GET', 'POST', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

// Limite la taille des requêtes JSON
app.use(express.json({ limit: '20kb' }));

// ======================================
// 2. RATE LIMITING
// ======================================

// Protection contre les tentatives répétées de connexion
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: {
        message: 'Trop de tentatives. Réessayez dans 15 minutes.'
    },
    standardHeaders: true,
    legacyHeaders: false
});

// Protection contre le spam de formulaires
const adhesionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: {
        message: 'Trop de demandes envoyées. Réessayez plus tard.'
    },
    standardHeaders: true,
    legacyHeaders: false
});

// Limiter les demandes d'envoi d'emails
const emailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: {
        message: 'Trop de demandes d email. Réessayez plus tard.'
    },
    standardHeaders: true,
    legacyHeaders: false
});

// ======================================
// 3. TEST DU SERVEUR
// ======================================

app.get('/', (req, res) => {
    res.json({
        message: 'Backend Association fonctionne !'
    });
});

// ======================================

// ======================================
// 5. PROTECTION DES ROUTES ADMIN
// ======================================

function verifierAdmin(req, res, next) {

    const authHeader = req.headers.authorization;

    if (
        !authHeader ||
        !authHeader.startsWith('Bearer ')
    ) {
        return res.status(401).json({
            message: 'Connexion requise'
        });
    }

    const token = authHeader.slice(7);

    try {

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ['HS256']
            }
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
// 6. ENVOI DES DEMANDES D ADHESION
// ======================================

app.post('/api/adhesions', adhesionLimiter, async (req, res) => {

    const data = req.body;

    // Vérifier que les données sont un objet JSON
    if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data)
    ) {
        return res.status(400).json({
            message: 'Données invalides'
        });
    }

    const nom = data['الإسم'];
    const prenom = data['اللقب'];
    const email = data['البريد الإلكتروني'];

    // Vérification des champs obligatoires
    if (
        typeof nom !== 'string' ||
        typeof prenom !== 'string' ||
        typeof email !== 'string'
    ) {
        return res.status(400).json({
            message: 'Nom, prénom et email obligatoires'
        });
    }

    const nomValide = nom.trim();
    const prenomValide = prenom.trim();
    const emailValide = email.trim().toLowerCase();

    if (
        nomValide.length < 1 ||
        nomValide.length > 100 ||
        prenomValide.length < 1 ||
        prenomValide.length > 100
    ) {
        return res.status(400).json({
            message: 'Nom ou prénom invalide'
        });
    }

    const regexEmail =
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
        emailValide.length > 254 ||
        !regexEmail.test(emailValide)
    ) {
        return res.status(400).json({
            message: 'Adresse email invalide'
        });
    }

    try {

        const result = await pool.query(
            `INSERT INTO adhesions
            (nom, prenom, email, donnees)
            VALUES ($1, $2, $3, $4)
            RETURNING id, date_inscription, statut`,
            [
                nomValide,
                prenomValide,
                emailValide,
                data
            ]
        );

        res.status(201).json({
            message: 'تم تسجيل مطلب الانخراط بنجاح!',
            id: result.rows[0].id,
            date: result.rows[0].date_inscription,
            statut: result.rows[0].statut
        });

    } catch (error) {

        console.error('Erreur lors de l insertion en base');

        res.status(500).json({
            message: 'حدث خطأ أثناء تسجيل المطلب'
        });
    }
});

// ======================================
// 7. AFFICHER LES DEMANDES ADMIN
// ======================================

app.get(
    '/api/admin/adhesions',
    verifierAdmin,
    async (req, res) => {

        try {

            const recherche =
                typeof req.query.recherche === 'string'
                    ? req.query.recherche.trim().slice(0, 100)
                    : '';

            const result = await pool.query(
                `SELECT id, nom, prenom, email,
                        date_inscription, statut
                 FROM adhesions
                 WHERE nom ILIKE $1
                    OR prenom ILIKE $1
                    OR email ILIKE $1
                 ORDER BY id DESC
                 LIMIT 100`,
                [`%${recherche}%`]
            );

            res.json(result.rows);

        } catch (error) {

            console.error('Erreur lors du chargement des demandes');

            res.status(500).json({
                message: 'Erreur lors du chargement des demandes'
            });
        }
    }
);

// ======================================
// 8. DETAILS D UNE DEMANDE
// ======================================

app.get(
    '/api/admin/adhesions/:id',
    verifierAdmin,
    async (req, res) => {

        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                message: 'Identifiant invalide'
            });
        }

        try {

            const result = await pool.query(
                `SELECT id, nom, prenom, email,
                        date_inscription, statut, donnees
                 FROM adhesions
                 WHERE id = $1`,
                [id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: 'Demande introuvable'
                });
            }

            res.json(result.rows[0]);

        } catch (error) {

            console.error('Erreur lors du chargement des détails');

            res.status(500).json({
                message: 'Erreur lors du chargement'
            });
        }
    }
);

// ======================================
// 9. MODIFIER LE STATUT
// ======================================

app.patch(
    '/api/admin/adhesions/:id/statut',
    verifierAdmin,
    async (req, res) => {

        const id = Number(req.params.id);
        const { statut } = req.body || {};

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                message: 'Identifiant invalide'
            });
        }

        if (
            !['Acceptée', 'Refusée', 'En attente']
                .includes(statut)
        ) {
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
                [statut, id]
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

            console.error('Erreur lors de la modification du statut');

            res.status(500).json({
                message: 'Erreur lors de la modification'
            });
        }
    }
);

// ======================================
// 10. ENVOI EMAIL ADMIN
// ======================================

app.post(
    '/api/admin/send-email',
    verifierAdmin,
    emailLimiter,
    async (req, res) => {

        const { destinataire, sujet, message } = req.body || {};

        if (
            typeof destinataire !== 'string' ||
            typeof sujet !== 'string' ||
            typeof message !== 'string' ||
            destinataire.length > 254 ||
            sujet.length > 200 ||
            message.length > 5000
        ) {
            return res.status(400).json({
                message: 'Données email invalides'
            });
        }

        const regexEmail =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!regexEmail.test(destinataire.trim())) {
            return res.status(400).json({
                message: 'Adresse email invalide'
            });
        }

        if (
            !sujet.trim() ||
            !message.trim()
        ) {
            return res.status(400).json({
                message: 'Sujet et message obligatoires'
            });
        }

        try {

            await envoyerEmail(
                destinataire.trim(),
                sujet.trim(),
                message.trim()
            );

            res.json({
                message: 'Email envoyé avec succès !'
            });

        } catch (error) {

            console.error('Erreur lors de l envoi email');

            res.status(500).json({
                message: 'Erreur lors de l envoi de l email'
            });
        }
    }
);

// ======================================
// 11. GESTION DES ERREURS
// ======================================

app.use((err, req, res, next) => {

    if (err.message === 'Origine non autorisée') {
        return res.status(403).json({
            message: 'Origine non autorisée'
        });
    }

    if (err.type === 'entity.too.large') {
        return res.status(413).json({
            message: 'Données trop volumineuses'
        });
    }

    console.error('Erreur serveur inattendue');

    res.status(500).json({
        message: 'Erreur interne du serveur'
    });
});

// ======================================
// 12. LANCEMENT DU SERVEUR
// ======================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Serveur lancé sur le port ${PORT}`);
});
