
require('dotenv').config();

const nodemailer = require('nodemailer');

// ======================================
// CONFIGURATION GMAIL
// ======================================

if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
    throw new Error('EMAIL_USER ou EMAIL_PASSWORD manquant dans .env');
}

const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,

    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
    }
});

// ======================================
// TEST CONNEXION GMAIL
// ======================================

transporter.verify()
    .then(() => {
        console.log('Connexion Gmail réussie !');
    })
    .catch(error => {
        console.error('Erreur connexion Gmail :', error.message);
    });

// ======================================
// ENVOI EMAIL
// ======================================

async function envoyerEmail(destinataire, sujet, message) {

    const info = await transporter.sendMail({

        from: `"إدارة الجمعية" <${process.env.EMAIL_USER}>`,

        to: destinataire,

        subject: sujet,

        text: message

    });

    console.log('Email envoyé :', info.messageId);

    return info;

}

module.exports = envoyerEmail;
