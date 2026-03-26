// === Initialisation et Données ===
const DEFAULT_JOBS = [
    { id: 1, title: 'Développeur Web', location: 'Lomé', type: 'CDI', author: 'Maxim Yerbès' },
    { id: 2, title: 'Assistant Marketing', location: 'Kara', type: 'CDD', author: 'Maxim Yerbès' },
    { id: 3, title: 'Stage RH', location: 'Lomé', type: 'Stage', author: 'Maxim Yerbès' },
    { id: 4, title: 'Stage Offices', location: 'Lomé', type: 'Stage', author: 'Maxim Yerbès' }
];

const storage = {
    get: (key) => JSON.parse(localStorage.getItem(key)) || null,
    set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
};

if (!storage.get('hitTogo_jobs')) {
    storage.set('hitTogo_jobs', DEFAULT_JOBS);
}
if (!storage.get('hitTogo_applications')) {
    storage.set('hitTogo_applications', []);
}
if (!storage.get('hitTogo_users')) {
    storage.set('hitTogo_users', [
        { username: 'admin', password: 'admin123', role: 'admin' }
    ]);
}
if (!storage.get('hitTogo_profiles')) {
    storage.set('hitTogo_profiles', {});
}

let currentRole = null;
let currentUser = null;
let selectedJobForApplication = null; // Object {title, location, type}

// === Sécurité & Hachage ===
function sanitizeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

async function hashPassword(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Fonction de hachage initiale pour les mots de passe en clair (migration)
async function migratePasswords() {
    let users = storage.get('hitTogo_users') || [];
    let modified = false;
    for (let user of users) {
        // Si le mot de passe n'est pas un hash SHA-256 (64 caractères hex)
        if (user.password && user.password.length !== 64) {
            user.password = await hashPassword(user.password);
            modified = true;
        }
    }
    if (modified) {
        storage.set('hitTogo_users', users);
    }
}

// DOM Elements
const views = {
    login: document.getElementById('login-view'),
    main: document.getElementById('main-view')
};

const nav = {
    profile: document.getElementById('nav-profile'),
    admin: document.getElementById('nav-admin'),
    links: document.querySelectorAll('#main-nav a[data-target]'),
    menu: document.getElementById('main-nav')
};

const sections = document.querySelectorAll('.content-section');
const quickLinks = document.querySelectorAll('.quick-link-card');

function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    document.getElementById('toast-message').textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3500);
}

function initApp() {
    const session = storage.get('hitTogo_session');
    if (session) {
        currentRole = session.role;
        currentUser = session.username;
        setupUIForRole();
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const usernameInput = document.getElementById('username').value.trim();
    const passwordInput = document.getElementById('password').value;

    const users = storage.get('hitTogo_users') || [];
    const hashedInput = await hashPassword(passwordInput);
    const validUser = users.find(u => u.username === usernameInput && u.password === hashedInput);

    if (validUser) {
        currentRole = validUser.role;
        currentUser = validUser.username;
        // Incrémentation compteur connexion
        validUser.loginCount = (validUser.loginCount || 0) + 1;
        storage.set('hitTogo_users', users);
    } else {
        document.getElementById('login-error').classList.remove('hidden');
        return;
    }

    storage.set('hitTogo_session', { role: currentRole, username: currentUser });

    const profiles = storage.get('hitTogo_profiles') || {};
    if (currentRole === 'user' && !profiles[currentUser]) {
        profiles[currentUser] = { name: currentUser, targetJob: '', status: 'En recherche' };
        storage.set('hitTogo_profiles', profiles);
    }

    document.getElementById('login-error').classList.add('hidden');

    const profileName = profiles[currentUser] ? profiles[currentUser].name : currentUser;
    showToast(`Bienvenue, ${profileName} !`);

    setupUIForRole();
}

async function handleRegister(e) {
    e.preventDefault();
    const lastname = document.getElementById('reg-lastname').value.trim();
    const firstname = document.getElementById('reg-firstname').value.trim();
    const birthdate = document.getElementById('reg-birthdate').value;
    const genre = document.getElementById('reg-genre').value;
    const jobStatus = document.getElementById('reg-job-status').value;
    const maritalStatus = document.getElementById('reg-marital-status').value;
    const residence = document.getElementById('reg-residence').value.trim();
    const usernameInput = document.getElementById('reg-username').value.trim();
    const passwordInput = document.getElementById('reg-password').value;

    const users = storage.get('hitTogo_users') || [];
    const existing = users.find(u => u.username === usernameInput);

    if (existing) {
        document.getElementById('register-error').classList.remove('hidden');
        return;
    }

    const hashedPass = await hashPassword(passwordInput);
    users.push({
        username: usernameInput,
        password: hashedPass,
        role: 'user',
        loginCount: 1
    });
    storage.set('hitTogo_users', users);

    currentRole = 'user';
    currentUser = usernameInput;
    storage.set('hitTogo_session', { role: currentRole, username: currentUser });

    const profiles = storage.get('hitTogo_profiles') || {};
    profiles[currentUser] = {
        name: `${firstname} ${lastname}`,
        firstname,
        lastname,
        birthdate,
        genre,
        jobStatus,
        maritalStatus,
        residence,
        targetJob: '',
        status: jobStatus
    };
    storage.set('hitTogo_profiles', profiles);

    document.getElementById('register-error').classList.add('hidden');

    // Affichage message de succès et redirection différée
    const successMsg = document.getElementById('register-success');
    successMsg.classList.remove('hidden');

    // Désactiver le bouton en attendant
    const submitBtn = e.target.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    setTimeout(() => {
        successMsg.classList.add('hidden');
        if (submitBtn) submitBtn.disabled = false;
        document.getElementById('register-form').reset();

        showToast(`Bienvenue, ${currentUser} !`);
        setupUIForRole();
    }, 1500);
}

// Connexion Sociale Simulée
window.handleSocialLogin = function (provider) {
    const defaultUsername = provider === 'google' ? 'jean.dupont@gmail.com' : 'apple.user@icloud.com';
    const users = storage.get('hitTogo_users') || [];
    let existing = users.find(u => u.username === defaultUsername);

    if (!existing) {
        existing = { username: defaultUsername, password: 'oauth_password', role: 'user', loginCount: 0 };
        users.push(existing);
    }

    existing.loginCount = (existing.loginCount || 0) + 1;
    storage.set('hitTogo_users', users);

    currentRole = 'user';
    currentUser = defaultUsername;
    storage.set('hitTogo_session', { role: currentRole, username: currentUser });

    const profiles = storage.get('hitTogo_profiles') || {};
    if (!profiles[currentUser]) {
        const displayName = provider === 'google' ? 'Jean Dupont' : 'Apple User';
        profiles[currentUser] = { name: displayName, targetJob: '', status: 'En recherche' };
        storage.set('hitTogo_profiles', profiles);
    }

    const profileName = profiles[currentUser].name;
    showToast(`Bienvenue, ${profileName} !`);

    setupUIForRole();
};

function setupUIForRole() {
    views.login.classList.add('hidden');
    views.main.classList.remove('hidden');

    if (currentRole === 'admin') {
        nav.admin.classList.remove('hidden');
        nav.profile.classList.add('hidden');
    } else {
        nav.admin.classList.add('hidden');
        nav.profile.classList.remove('hidden');
    }

    navigateTo('hero-section');
    renderJobs();
    if (currentRole === 'admin') {
        renderAdminApplications();
        renderAdminUsers();
    } else {
        renderProfile();
    }
}

function handleLogout() {
    localStorage.removeItem('hitTogo_session');
    currentRole = null;
    currentUser = null;
    document.getElementById('login-form').reset();
    views.main.classList.add('hidden');
    views.login.classList.remove('hidden');
}

function navigateTo(sectionId) {
    sections.forEach(sec => {
        if (sec.id === sectionId) sec.classList.add('active');
        else sec.classList.remove('active');
    });

    nav.links.forEach(link => {
        if (link.dataset.target === sectionId) link.classList.add('active');
        else link.classList.remove('active');
    });
}

function showJobDetail(job) {
    selectedJobForApplication = job;
    document.getElementById('detail-job-title').textContent = job.title;
    document.getElementById('detail-job-meta').textContent = `${job.location} | ${job.type}`;
    navigateTo('offer-detail-section');
}

function prepareApplication() {
    if (!selectedJobForApplication) return;
    document.getElementById('apply-form').reset();
    document.getElementById('file-name-display').textContent = 'Aucun fichier choisi';

    if (currentRole === 'user') {
        const profiles = storage.get('hitTogo_profiles') || {};
        const profile = profiles[currentUser];
        if (profile && profile.name) document.getElementById('apply-name').value = profile.name;
    }
    navigateTo('apply-section');
}

function renderJobs() {
    let jobs = storage.get('hitTogo_jobs') || [];
    const grid = document.getElementById('offers-grid');
    grid.innerHTML = '';

    const fDomain = (document.getElementById('filter-domain')?.value || '').toLowerCase();
    const fLoc = (document.getElementById('filter-location')?.value || '').toLowerCase();
    const fType = (document.getElementById('filter-type')?.value || '').toLowerCase();

    if (fDomain) jobs = jobs.filter(j => j.title.toLowerCase().includes(fDomain));
    if (fLoc) jobs = jobs.filter(j => j.location.toLowerCase().includes(fLoc));
    if (fType) jobs = jobs.filter(j => j.type.toLowerCase().includes(fType));

    if (jobs.length === 0) {
        const terms = [fDomain, fLoc, fType].filter(t => t).join(' - ');
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; color: var(--color-text-light); padding: 3rem 1rem;">
                <p style="font-size: 1.2rem; margin-bottom: 0.5rem; color: var(--color-navy);">Aucun résultat trouvé pour "<strong>${terms}</strong>"</p>
                <p style="font-size: 0.95rem;">Veuillez modifier ou réduire vos critères de recherche.</p>
            </div>
        `;
        return;
    }

    jobs.forEach((job, index) => {
        const card = document.createElement('div');
        card.className = 'job-card';
        // Utilisation sécurisée : template parts
        card.innerHTML = `
            <div class="job-card-title">${sanitizeHTML(job.title)}</div>
            <div class="job-card-meta">${sanitizeHTML(job.location)} | ${sanitizeHTML(job.type)}</div>
            <div class="job-card-footer">
                <div class="job-author">
                    <span class="yellow-dot"></span>
                    ${sanitizeHTML(job.author || 'HIT-T Togo')}
                </div>
                <button class="btn-outline view-offer-btn" data-index="${index}">Voir l'Offre</button>
            </div>
        `;
        grid.appendChild(card);
    });

    document.querySelectorAll('.view-offer-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = e.target.dataset.index;
            showJobDetail(jobs[index]);
        });
    });
}

// ... Profil et Admin renders similaires ...
function renderProfile() {
    const profiles = storage.get('hitTogo_profiles') || {};
    const profile = profiles[currentUser] || { name: currentUser, targetJob: '', status: 'En recherche' };

    document.getElementById('display-name').textContent = profile.name;
    document.getElementById('display-target-job').textContent = profile.targetJob || 'Non défini';
    document.getElementById('display-status').textContent = profile.status;

    // Ajout des infos détaillées si elles existent
    const profileDisplay = document.getElementById('profile-display');
    const existingExtra = profileDisplay.querySelector('.profile-extra-info');
    if (existingExtra) existingExtra.remove();

    const extraInfo = document.createElement('div');
    extraInfo.className = 'profile-extra-info';
    extraInfo.innerHTML = `
        <p><strong>Date de naissance :</strong> ${sanitizeHTML(profile.birthdate || 'N/A')}</p>
        <p><strong>Genre :</strong> ${sanitizeHTML(profile.genre || 'N/A')}</p>
        <p><strong>Situation matrimoniale :</strong> ${sanitizeHTML(profile.maritalStatus || 'N/A')}</p>
        <p><strong>Résidence :</strong> ${sanitizeHTML(profile.residence || 'N/A')}</p>
    `;
    profileDisplay.insertBefore(extraInfo, document.getElementById('edit-profile-btn'));

    const applications = storage.get('hitTogo_applications');
    const userApps = applications.filter(app => app.applicant === currentUser);
    const list = document.getElementById('user-applications-list');
    list.innerHTML = '';

    if (userApps.length === 0) {
        list.innerHTML = '<p class="feedback-msg" style="color:var(--color-text-light)">Aucune candidature envoyée.</p>';
        return;
    }

    userApps.reverse().forEach(app => {
        const item = document.createElement('div');
        let statusClass = app.status === 'Acceptée' ? 'accepted' : (app.status === 'Refusée' ? 'rejected' : '');
        item.className = `app-item ${statusClass}`;
        item.innerHTML = `
            <div class="app-info">
                <h4>${sanitizeHTML(app.jobTitle)}</h4>
                <p>Statut: <strong>${sanitizeHTML(app.status)}</strong></p>
            </div>
        `;
        list.appendChild(item);
    });
}

function renderAdminApplications() {
    const applications = storage.get('hitTogo_applications');
    const list = document.getElementById('admin-applications-list');
    list.innerHTML = '';

    if (applications.length === 0) {
        list.innerHTML = '<p class="feedback-msg" style="color:var(--color-text-light)">Aucune candidature reçue.</p>';
        return;
    }

    [...applications].reverse().forEach(app => {
        const item = document.createElement('div');
        let statusClass = app.status === 'Acceptée' ? 'accepted' : (app.status === 'Refusée' ? 'rejected' : '');
        item.className = `app-item ${statusClass}`;

        let actionsHtml = '';
        if (app.status === 'En attente') {
            actionsHtml = `
                <div class="app-actions">
                    <button class="btn-primary btn-small accept-btn" style="background:#4CAF50" data-id="${sanitizeHTML(app.id)}">Accepter</button>
                    <button class="btn-danger btn-small reject-btn" data-id="${sanitizeHTML(app.id)}">Refuser</button>
                </div>
            `;
        }

        item.innerHTML = `
            <div class="app-info">
                <h4>${sanitizeHTML(app.jobTitle)}</h4>
                <p>Candidat: ${sanitizeHTML(app.applicantName)} (${sanitizeHTML(app.email)}) - Tél: ${sanitizeHTML(app.phone || 'N/A')}</p>
                <p>Fichier: ${sanitizeHTML(app.fileName)}</p>
                <p>Statut: <strong>${sanitizeHTML(app.status)}</strong></p>
            </div>
            ${actionsHtml}
        `;
        list.appendChild(item);
    });

    document.querySelectorAll('.accept-btn').forEach(btn => {
        btn.addEventListener('click', (e) => updateApplicationStatus(e.target.dataset.id, 'Acceptée'));
    });
    document.querySelectorAll('.reject-btn').forEach(btn => {
        btn.addEventListener('click', (e) => updateApplicationStatus(e.target.dataset.id, 'Refusée'));
    });
}

function renderAdminUsers() {
    const users = storage.get('hitTogo_users') || [];
    const list = document.getElementById('admin-users-list');
    list.innerHTML = '';

    if (users.length === 0) return;

    users.forEach(user => {
        const item = document.createElement('div');
        item.className = 'app-item';

        let actionsHtml = '';
        if (user.username !== currentUser) { // On ne peut pas se supprimer soi-même
            actionsHtml = `
                <div class="app-actions">
                    <button class="btn-danger btn-small delete-user-btn" data-username="${sanitizeHTML(user.username)}">Supprimer</button>
                </div>
            `;
        }

        item.innerHTML = `
            <div class="app-info">
                <h4>👤 ${sanitizeHTML(user.username)}</h4>
                <p>Rôle: <strong>${sanitizeHTML(user.role)}</strong> | Connexions: <strong>${sanitizeHTML(user.loginCount || 0)}</strong></p>
            </div>
            ${actionsHtml}
        `;
        list.appendChild(item);
    });

    // Écouteurs suppression
    document.querySelectorAll('.delete-user-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const usernameToDelete = e.target.dataset.username;
            if (confirm(`Êtes-vous sûr de vouloir supprimer ${usernameToDelete} ?`)) {
                deleteUser(usernameToDelete);
            }
        });
    });
}

function deleteUser(usernameToDelete) {
    let users = storage.get('hitTogo_users') || [];
    users = users.filter(u => u.username !== usernameToDelete);
    storage.set('hitTogo_users', users);

    // Cleanup applications and profile if needed
    let profiles = storage.get('hitTogo_profiles') || {};
    delete profiles[usernameToDelete];
    storage.set('hitTogo_profiles', profiles);

    renderAdminUsers();
}

async function handleAdminAddUser(e) {
    e.preventDefault();
    const username = document.getElementById('admin-new-user').value.trim();
    const password = document.getElementById('admin-new-pass').value;
    const role = document.getElementById('admin-new-role').value;

    const users = storage.get('hitTogo_users') || [];
    if (users.find(u => u.username === username)) {
        alert("Ce compte existe déjà.");
        return;
    }

    const hashedPass = await hashPassword(password);
    users.push({ username, password: hashedPass, role, loginCount: 0 });
    storage.set('hitTogo_users', users);

    // Init profile
    const profiles = storage.get('hitTogo_profiles') || {};
    profiles[username] = { name: username, targetJob: '', status: 'En recherche' };
    storage.set('hitTogo_profiles', profiles);

    const feedback = document.getElementById('admin-user-feedback');
    feedback.textContent = 'Utilisateur créé avec succès !';
    feedback.classList.remove('hidden');
    document.getElementById('admin-add-user-form').reset();

    setTimeout(() => feedback.classList.add('hidden'), 3000);
    renderAdminUsers();
}

function handleAddJob(e) {
    e.preventDefault();
    const title = document.getElementById('job-title').value;
    const location = document.getElementById('job-location').value;
    const type = document.getElementById('job-type').value;

    const jobs = storage.get('hitTogo_jobs');
    jobs.push({
        id: Date.now(),
        title,
        location,
        type,
        author: 'Admin'
    });
    storage.set('hitTogo_jobs', jobs);

    const feedback = document.getElementById('add-job-feedback');
    feedback.textContent = 'Offre ajoutée avec succès !';
    feedback.classList.remove('hidden');
    document.getElementById('add-job-form').reset();
    setTimeout(() => feedback.classList.add('hidden'), 3000);

    renderJobs();
}

function handleApply(e) {
    e.preventDefault();
    if (!selectedJobForApplication) return;

    const name = document.getElementById('apply-name').value;
    const email = document.getElementById('apply-email').value;
    const phone = document.getElementById('apply-phone').value;
    const fileInput = document.getElementById('apply-file');
    const fileName = fileInput.files[0] ? fileInput.files[0].name : 'Inconnu';

    const applications = storage.get('hitTogo_applications');
    const newApp = {
        id: Date.now(),
        jobTitle: selectedJobForApplication.title,
        applicant: currentUser || 'guest',
        applicantName: name,
        email: email,
        phone: phone,
        fileName: fileName,
        status: 'En attente'
    };

    const progressContainer = document.getElementById('upload-progress');
    const progressBar = progressContainer.querySelector('.progress-bar');
    const submitBtn = e.target.querySelector('button[type="submit"]');

    progressContainer.classList.remove('hidden');
    submitBtn.disabled = true;
    progressBar.style.width = '0%';

    let progress = 0;
    const interval = setInterval(() => {
        progress += 10;
        progressBar.style.width = `${progress}%`;

        if (progress >= 100) {
            clearInterval(interval);
            applications.push(newApp);
            storage.set('hitTogo_applications', applications);

            const feedback = document.getElementById('apply-feedback');
            feedback.textContent = 'Candidature envoyée avec succès !';
            feedback.classList.remove('hidden');

            setTimeout(() => {
                progressContainer.classList.add('hidden');
                feedback.classList.add('hidden');
                submitBtn.disabled = false;

                if (currentRole === 'user') renderProfile();
                if (currentRole === 'admin') renderAdminApplications();

                navigateTo('offers-section');
            }, 2000);
        }
    }, 100);
}

function handleProfileEdit(e) {
    e.preventDefault();
    const profiles = storage.get('hitTogo_profiles') || {};
    profiles[currentUser] = {
        name: document.getElementById('edit-name').value,
        targetJob: document.getElementById('edit-target-job').value,
        status: document.getElementById('edit-status').value
    };
    storage.set('hitTogo_profiles', profiles);
    renderProfile();
    toggleProfileEditMode(false);
}

function updateApplicationStatus(appId, newStatus) {
    const applications = storage.get('hitTogo_applications');
    const appIndex = applications.findIndex(a => a.id.toString() === appId.toString());
    if (appIndex !== -1) {
        applications[appIndex].status = newStatus;
        storage.set('hitTogo_applications', applications);
        renderAdminApplications();
    }
}

function toggleProfileEditMode(comp) {
    const displayMode = document.getElementById('profile-display');
    const editMode = document.getElementById('profile-edit-form');
    if (comp) {
        const profiles = storage.get('hitTogo_profiles') || {};
        const profile = profiles[currentUser] || { name: currentUser, targetJob: '', status: 'En recherche' };
        document.getElementById('edit-name').value = profile.name;
        document.getElementById('edit-target-job').value = profile.targetJob;
        document.getElementById('edit-status').value = profile.status;
        displayMode.classList.add('hidden');
        editMode.classList.remove('hidden');
    } else {
        displayMode.classList.remove('hidden');
        editMode.classList.add('hidden');
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    await migratePasswords();
    initApp();

    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('register-form').addEventListener('submit', handleRegister);

    document.getElementById('go-to-register-btn').addEventListener('click', () => {
        document.getElementById('login-container-inner').classList.add('hidden');
        document.getElementById('register-container-inner').classList.remove('hidden');
    });
    document.getElementById('go-to-login-btn').addEventListener('click', () => {
        document.getElementById('register-container-inner').classList.add('hidden');
        document.getElementById('login-container-inner').classList.remove('hidden');
    });

    document.getElementById('logout-btn').addEventListener('click', (e) => {
        e.preventDefault();
        handleLogout();
    });

    nav.links.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            navigateTo(e.target.dataset.target);
        });
    });

    quickLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            const currentActive = document.querySelector('.quick-link-card.active');
            if (currentActive) currentActive.classList.remove('active');
            e.currentTarget.classList.add('active');
            navigateTo(e.currentTarget.dataset.target);
        });
    });

    document.getElementById('explore-offers-btn').addEventListener('click', () => {
        navigateTo('offers-section');
    });

    document.getElementById('postuler-maintenant-btn').addEventListener('click', () => {
        prepareApplication();
    });

    document.getElementById('apply-file').addEventListener('change', (e) => {
        const display = document.getElementById('file-name-display');
        display.textContent = e.target.files.length > 0 ? e.target.files[0].name : 'Aucun fichier choisi';
    });

    // Burger Menu Logic
    const burger = document.getElementById('burger-menu');
    if (burger && nav.menu) {
        burger.addEventListener('click', () => {
            nav.menu.classList.toggle('show-nav');
            burger.classList.toggle('active');
        });
        nav.menu.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                nav.menu.classList.remove('show-nav');
                burger.classList.remove('active');
            });
        });
    }

    // Password Visibility Toggle
    document.querySelectorAll('.toggle-password').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.dataset.target;
            const input = document.getElementById(targetId);
            if (input.type === 'password') {
                input.type = 'text';
                btn.textContent = '🙈';
            } else {
                input.type = 'password';
                btn.textContent = '👁️';
            }
        });
    });

    document.getElementById('apply-form').addEventListener('submit', handleApply);
    document.getElementById('add-job-form').addEventListener('submit', handleAddJob);
    document.getElementById('profile-edit-form').addEventListener('submit', handleProfileEdit);

    // Nouveaux boutons Admin
    if (document.getElementById('admin-add-user-form')) {
        document.getElementById('admin-add-user-form').addEventListener('submit', handleAdminAddUser);
    }

    document.getElementById('edit-profile-btn').addEventListener('click', () => toggleProfileEditMode(true));
    document.getElementById('cancel-edit-btn').addEventListener('click', () => toggleProfileEditMode(false));

    // Filtres en temps réel
    document.getElementById('filter-domain')?.addEventListener('input', renderJobs);
    document.getElementById('filter-location')?.addEventListener('input', renderJobs);
    document.getElementById('filter-type')?.addEventListener('input', renderJobs);

    const searchBtn = document.querySelector('.btn-search');
    if (searchBtn) searchBtn.addEventListener('click', renderJobs);
});
