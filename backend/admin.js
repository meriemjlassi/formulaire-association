
const API = 'http://localhost:3000/api/admin';

let token = null;
let demandes = [];

const loginSection = document.getElementById('loginSection');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const requestsTable = document.getElementById('requestsTable');
const dashboardMessage = document.getElementById('dashboardMessage');

// ======================================
// 1. API FETCH
// ======================================

function apiFetch(url, options = {}) {

    return fetch(url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            ...options.headers
        }
    });

}

// ======================================
// 2. CONNEXION ADMIN
// ======================================

loginForm.addEventListener('submit', async function(event) {

    event.preventDefault();

    loginMessage.textContent = 'جاري تسجيل الدخول...';

    try {

        const response = await fetch(`${API}/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                password: document.getElementById('adminPassword').value
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        token = data.token;

        loginSection.hidden = true;
        dashboard.hidden = false;

        await chargerDemandes();

    } catch (error) {

        loginMessage.textContent = error.message;

    }

});

// ======================================
// 3. CHARGER LES DEMANDES
// ======================================

async function chargerDemandes(recherche = '') {

    dashboardMessage.textContent = 'جاري تحميل المطالب...';

    try {

        const response = await apiFetch(
            `${API}/adhesions?recherche=${encodeURIComponent(recherche)}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        demandes = data;

        afficherDemandes();

        dashboardMessage.textContent = '';

    } catch (error) {

        dashboardMessage.textContent = error.message;

    }

}

// ======================================
// 4. AFFICHER LES DEMANDES
// ======================================

function afficherDemandes() {

    requestsTable.replaceChildren();

    let attente = 0;
    let acceptees = 0;
    let refusees = 0;

    demandes.forEach(demande => {

        if (demande.statut === 'Acceptée') {
            acceptees++;
        } else if (demande.statut === 'Refusée') {
            refusees++;
        } else {
            attente++;
        }

        const tr = document.createElement('tr');

        const valeurs = [
            demande.id,
            demande.nom,
            demande.prenom,
            demande.email,
            demande.date_inscription
                ? new Date(demande.date_inscription).toLocaleDateString('fr-FR')
                : '',
            demande.statut || 'En attente'
        ];

        valeurs.forEach(valeur => {

            const td = document.createElement('td');

            td.textContent = valeur ?? '';

            tr.appendChild(td);

        });

        // ACTIONS

        const actions = document.createElement('td');

        const boutons = document.createElement('div');

        boutons.className = 'action-buttons';

        // ======================================
        // BOUTON DETAILS
        // ======================================

        const details = document.createElement('button');

        details.textContent = 'تفاصيل';

        details.className = 'details-btn';

        details.addEventListener('click', () => {
            voirDetails(demande.id);
        });

        boutons.appendChild(details);

        // ======================================
        // BOUTON ACCEPTER
        // ======================================

        const accepter = document.createElement('button');

        accepter.textContent = 'قبول';

        accepter.className = 'accept-btn';

        accepter.addEventListener('click', () => {
            modifierStatut(demande.id, 'Acceptée');
        });

        boutons.appendChild(accepter);

        // ======================================
        // BOUTON REFUSER
        // ======================================

        const refuser = document.createElement('button');

        refuser.textContent = 'رفض';

        refuser.className = 'reject-btn';

        refuser.addEventListener('click', () => {
            modifierStatut(demande.id, 'Refusée');
        });

        boutons.appendChild(refuser);

        // ======================================
        // BOUTON ENVOYER EMAIL
        // ======================================

        const emailBtn = document.createElement('button');

        emailBtn.textContent = 'إرسال Email';

        emailBtn.className = 'details-btn';

        emailBtn.addEventListener('click', () => {

            document.getElementById('emailModal').hidden = false;

            document.getElementById('emailDestinataire').value =
                demande.email || '';

            document.getElementById('emailSujet').value =
                'مطلب الانخراط بالجمعية';

            document.getElementById('emailMessage').value =
                `السلام عليكم ${demande.prenom} ${demande.nom}،

نشكركم على اهتمامكم بالجمعية.

مع تحيات إدارة الجمعية.`;

            document.getElementById('emailStatus').textContent = '';

        });

        boutons.appendChild(emailBtn);

        // AJOUTER LES ACTIONS

        actions.appendChild(boutons);

        tr.appendChild(actions);

        requestsTable.appendChild(tr);

    });

    // ======================================
    // STATISTIQUES
    // ======================================

    document.getElementById('totalCount').textContent = demandes.length;

    document.getElementById('pendingCount').textContent = attente;

    document.getElementById('acceptedCount').textContent = acceptees;

    document.getElementById('rejectedCount').textContent = refusees;

}

// ======================================
// 5. VOIR LES DETAILS
// ======================================

async function voirDetails(id) {

    try {

        const response = await apiFetch(`${API}/adhesions/${id}`);

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        const detailsSection = document.getElementById('detailsSection');

        const detailsContent = document.getElementById('detailsContent');

        detailsContent.replaceChildren();

        const infos = data.donnees || {};

        Object.entries(infos).forEach(([cle, valeur]) => {

            const p = document.createElement('p');

            const strong = document.createElement('strong');

            strong.textContent = cle + ' : ';

            p.appendChild(strong);

            p.appendChild(document.createTextNode(valeur ?? ''));

            detailsContent.appendChild(p);

        });

        detailsSection.hidden = false;

        detailsSection.scrollIntoView({
            behavior: 'smooth'
        });

    } catch (error) {

        dashboardMessage.textContent = error.message;

    }

}

// ======================================
// 6. MODIFIER LE STATUT
// ======================================

async function modifierStatut(id, statut) {

    const confirmation = confirm(
        `هل أنت متأكدة من ${statut === 'Acceptée' ? 'قبول' : 'رفض'} المطلب رقم ${id}؟`
    );

    if (!confirmation) return;

    try {

        const response = await apiFetch(`${API}/adhesions/${id}/statut`, {
            method: 'PATCH',
            body: JSON.stringify({ statut })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        dashboardMessage.textContent = data.message;

        await chargerDemandes(
            document.getElementById('searchInput').value
        );

    } catch (error) {

        dashboardMessage.textContent = error.message;

    }

}

// ======================================
// 7. RECHERCHE
// ======================================

document.getElementById('searchBtn').addEventListener('click', () => {

    chargerDemandes(
        document.getElementById('searchInput').value
    );

});

document.getElementById('searchInput').addEventListener('keydown', event => {

    if (event.key === 'Enter') {

        chargerDemandes(event.target.value);

    }

});

// ======================================
// 8. ACTUALISER
// ======================================

document.getElementById('refreshBtn').addEventListener('click', () => {

    chargerDemandes(
        document.getElementById('searchInput').value
    );

});

// ======================================
// 9. FERMER LES DETAILS
// ======================================

document.getElementById('closeDetails').addEventListener('click', () => {

    document.getElementById('detailsSection').hidden = true;

});

// ======================================
// 10. DECONNEXION
// ======================================

document.getElementById('logoutBtn').addEventListener('click', () => {

    token = null;

    demandes = [];

    dashboard.hidden = true;

    loginSection.hidden = false;

    document.getElementById('adminPassword').value = '';

    loginMessage.textContent = '';

});

// ======================================
// 11. OUVRIR GMAIL POUR ENVOYER EMAIL
// ======================================

document.getElementById('emailForm').addEventListener('submit', function(event) {

    event.preventDefault();

    const destinataire =
        document.getElementById('emailDestinataire').value.trim();

    const sujet =
        document.getElementById('emailSujet').value.trim();

    const message =
        document.getElementById('emailMessage').value.trim();

    const status = document.getElementById('emailStatus');

    if (!destinataire || !sujet || !message) {

        status.textContent = 'الرجاء تعمير جميع الخانات';

        return;

    }

    const url =
        'https://mail.google.com/mail/?view=cm&fs=1' +
        '&to=' + encodeURIComponent(destinataire) +
        '&su=' + encodeURIComponent(sujet) +
        '&body=' + encodeURIComponent(message);

    const gmailWindow = window.open(url, '_blank');

    if (gmailWindow) {

        document.getElementById('emailModal').hidden = true;

        status.textContent = '';

    } else {

        status.textContent =
            'تعذر فتح Gmail. الرجاء السماح بالنوافذ المنبثقة في المتصفح.';

    }

});

// ======================================
// 12. ANNULER EMAIL
// ======================================

document.getElementById('cancelEmail').addEventListener('click', () => {

    document.getElementById('emailModal').hidden = true;

});
