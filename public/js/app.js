// Auth & Navigation
async function logout() {
    try {
        await fetch('/api/logout', { method: 'POST' });
    } catch (e) { console.error(e); }
    localStorage.removeItem('geolibri_user');
    localStorage.removeItem('geolibri_token');
    window.location.href = 'index.html';
}

// Socket.io Initialization
let socket;
if (typeof io !== 'undefined') {
    socket = io();
}

// RESTORE SESSION (Auto-Login via Cookie)
(async function initAuth() {
    const userStr = localStorage.getItem('geolibri_user');
    const path = window.location.pathname;

    // Check if we are on the login page (root or index.html) and NOT logged in locally
    const isLoginPage = path === '/' || path.includes('index.html');
    console.log(isLoginPage,userStr);
    if (userStr && isLoginPage) {
        // Try to restore from cookie
        try {
            const res = await fetch('/api/auth/restore');
            const data = await res.json();
            if (data.success) {
                localStorage.setItem('geolibri_token', data.token);
                // Redirect if needed, or just let the page logic run (but we might be on index)
                if (data.user.role === 'admin') window.location.href = 'stats.html';
                else window.location.href = 'dashboard.html';
            }
        } catch (e) { console.error("Auto-login failed", e); }
    }
})();

// Helper for Authenticated Requests
async function authFetch(url, options = {}) {
    const token = localStorage.getItem('geolibri_token');
    if (token) {
        options.headers = { 
            ...options.headers, 
            'Authorization': `Bearer ${token}` 
        };
    }
    const res = await fetch(url, options);
    if (res.status === 401 || res.status === 403) {
        // Token expired or invalid
        logout();
        return null;
    }
    return res;
}

// Check auth on protected pages
const userStr = localStorage.getItem('geolibri_user');
const user = userStr ? JSON.parse(userStr) : null;
const path = window.location.pathname;

if (!user && !path.includes('index.html')) {
    window.location.href = 'index.html';
}

// --- Role-Based Access Control & Navigation ---

if (user) {
    // 1. Redirect logic based on Role and Current Page
    if (user.role === 'admin') {
        // Admin trying to access User pages -> Redirect to Stats
        if (path.includes('dashboard.html') || path.includes('profile.html')) {
            window.location.href = 'stats.html';
        }
    } else {
        // Regular User trying to access Admin pages -> Redirect to Dashboard
        if (path.includes('stats.html')) {
            alert("Accesso negato: Area riservata agli amministratori.");
            window.location.href = 'dashboard.html';
        }
    }

    // 2. Navigation Menu Visibility
    document.addEventListener('DOMContentLoaded', () => {
        // Register User on Socket
        if (user && socket) {
            socket.emit('register_user', user.id);
            
            socket.on('new_notification', (data) => {
                // Play sound or show toast? For now, standard alert + refresh
                // alert(data.message); // Too intrusive?
                // Just refresh badge
                checkNotifications();
                
                // Optional: visual cue
                const badge = document.getElementById('notif-badge');
                if (badge) {
                    badge.style.backgroundColor = '#e74c3c';
                    setTimeout(() => badge.style.backgroundColor = 'red', 500);
                }
            });
        }

        // Handle Avatar and Stats Link
        const userAvatarImg = document.getElementById('user-avatar-img');
        const navStats = document.getElementById('nav-stats');

        if (userAvatarImg) {
            const name = user.username || 'User';
            userAvatarImg.src = `https://ui-avatars.com/api/?name=${name}&background=random&color=fff&size=128`;
        }

        if (user.role === 'admin') {
            if (navStats) {
                navStats.classList.remove('d-none');
                navStats.classList.add('d-block');
                navStats.style.display = 'inline-block';
            }
        } else {
            if (navStats) navStats.classList.add('d-none');
        }

        // Start Polling Notifications
        checkNotifications();
        setInterval(checkNotifications, 30000); // Check every 30s
    });
}

// User Menu Dropdown Logic
function toggleUserMenu() {
    const menu = document.getElementById('user-menu-dropdown');
    if (menu) {
        menu.classList.toggle('show');
        menu.classList.remove('d-none');
    }
}

// Notification Logic
async function checkNotifications() {
    if (!user) return;
    try {
        const res = await authFetch(`/api/notifications?user_id=${user.id}`);
        if (!res) return;
        const notifs = await res.json();
        
        const badge = document.getElementById('notif-badge');
        if (badge) {
            if (notifs.length > 0) {
                badge.innerText = notifs.length;
                badge.classList.remove('d-none');
            } else {
                badge.classList.add('d-none');
            }
        }
        window.currentNotifications = notifs; // Store for modal
    } catch (err) { console.error(err); }
}

function toggleNotifications() {
    const modal = document.getElementById('notification-modal');
    const list = document.getElementById('notification-list');
    
    if (!modal || !window.currentNotifications) return;
    
    list.innerHTML = '';
    if (window.currentNotifications.length === 0) {
        list.innerHTML = '<p class="text-muted text-center">Nessuna notifica.</p>';
    } else {
        window.currentNotifications.forEach(n => {
            const div = document.createElement('div');
            
            if (n.type === 'request') {
                div.className = 'notification-item';
                div.innerHTML = `
                    <div class="font-bold">Richiesta di Prestito</div>
                    <p class="text-muted text-sm">@${n.requester_name} vuole "<strong>${n.book_title}</strong>" per ${n.duration} giorni.</p>
                    <div class="d-flex gap-05 mt-05">
                        <button onclick="handleRequest(${n.id}, 'accepted')" class="btn-success btn-sm">Accetta</button>
                        <button onclick="handleRequest(${n.id}, 'rejected')" class="btn-danger btn-sm">Rifiuta</button>
                    </div>
                `;
            } else if (n.type === 'alert') {
                div.className = 'notification-item alert';
                const msg = n.days_left < 0 ? 'SCADUTO!' : (n.days_left === 0 ? 'SCADE OGGI!' : 'Scade domani!');
                div.innerHTML = `
                    <div class="font-bold" style="color:#c0392b">${msg}</div>
                    <p>Ricordati di restituire "<strong>${n.book_title}</strong>".</p>
                `;
            }
            list.appendChild(div);
        });
    }
    
    modal.style.display = 'block';
}

async function handleRequest(id, status) {
    try {
        const res = await authFetch(`/api/borrow/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status })
        });
        if (res && res.ok) {
            alert(status === 'accepted' ? 'Richiesta accettata!' : 'Richiesta rifiutata.');
            document.getElementById('notification-modal').style.display = 'none';
            checkNotifications(); // Refresh
        }
    } catch (err) { console.error(err); }
}

// Request Borrow Flow
function requestBorrow(bookId) {
    // Open Duration Modal instead of Alert
    const modal = document.getElementById('request-modal');
    if (modal) {
        document.getElementById('req-book-id').value = bookId;
        // Try to find book title from DOM if possible, or fetch. For now generic.
        document.getElementById('request-book-title').innerText = "Seleziona la durata del prestito.";
        modal.style.display = 'block';
    }
}

// Submit Request
const formRequest = document.getElementById('form-request-borrow');
if (formRequest) {
    formRequest.addEventListener('submit', async (e) => {
        e.preventDefault();
        const bookId = document.getElementById('req-book-id').value;
        const duration = document.getElementById('req-duration').value;
        const currentUser = JSON.parse(localStorage.getItem('geolibri_user'));
        
        if (!currentUser) return;

        try {
            const res = await authFetch('/api/borrow', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    book_id: bookId, 
                    requester_id: currentUser.id, 
                    duration: duration 
                })
            });
            if (!res) return;
            const data = await res.json();
            if (data.success) {
                alert('Richiesta inviata al proprietario!');
                document.getElementById('request-modal').style.display = 'none';
                document.getElementById('book-detail-modal').style.display = 'none'; // Close book modal too
            } else {
                alert('Errore: ' + data.error);
            }
        } catch (err) { console.error(err); }
    });
}

// Load Borrowed Books (Profile)
async function loadBorrowedBooks() {
    const list = document.getElementById('borrowed-books-list');
    if (!list || !user) return;
    
    const res = await fetch(`/api/borrowed?user_id=${user.id}`);
    const json = await res.json();
    
    list.innerHTML = '';
    if (json.data.length === 0) {
        list.innerHTML = '<p class="text-muted">Non hai libri in prestito al momento.</p>';
        return;
    }
    
    const now = new Date();
    
    json.data.forEach(b => {
        const endDate = new Date(b.end_date);
        const diffTime = endDate - now;
        const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        let statusColor = '#27ae60'; // Green
        let statusText = `${daysLeft} giorni rimanenti`;
        
        if (daysLeft <= 1) {
            statusColor = '#e74c3c'; // Red
            statusText = daysLeft < 0 ? `Scaduto da ${Math.abs(daysLeft)} giorni` : (daysLeft === 0 ? 'Scade OGGI' : 'Scade domani');
        } else if (daysLeft <= 3) {
            statusColor = '#f39c12'; // Orange
        }

        const div = document.createElement('div');
        div.className = 'borrowed-book-card';
        div.innerHTML = `
            <img src="${b.image_path}" style="width:60px; height:80px; object-fit:cover; border-radius:4px;">
            <div style="flex:1;">
                <div class="font-bold">${b.title}</div>
                <small class="text-muted">di ${b.author}</small><br>
                <small>Proprietario: @${b.owner_name}</small>
            </div>
            <div class="text-right">
                <div style="font-weight:bold; color:${statusColor}; font-size:0.9rem;">${statusText}</div>
                <small class="text-muted">Restituzione: ${endDate.toLocaleDateString()}</small>
            </div>
        `;
        list.appendChild(div);
    });
}

// Close dropdown when clicking outside
window.onclick = function(event) {
    if (!event.target.closest('.nav-avatar')) {
        const dropdowns = document.getElementsByClassName("dropdown-menu");
        for (let i = 0; i < dropdowns.length; i++) {
            const openDropdown = dropdowns[i];
            if (openDropdown.classList.contains('show')) {
                openDropdown.classList.remove('show');
            }
        }
    }
}

// Initialize specific page logic
if (window.location.href.includes('profile.html')) {
    loadBorrowedBooks();
}

// Login Logic
const formLogin = document.getElementById('form-login');
if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        const rememberMe = document.getElementById('login-remember').checked;
        
        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password, rememberMe })
            });
            const data = await res.json();
            if (data.success) {
                localStorage.setItem('geolibri_user', JSON.stringify(data.user));
                localStorage.setItem('geolibri_token', data.token);
                
                // Redirect based on Role
                if (data.user.role === 'admin') {
                    window.location.href = 'stats.html';
                } else {
                    window.location.href = 'dashboard.html';
                }
            } else {
                alert(data.message);
            }
        } catch (err) {
            console.error(err);
        }
    });
}

// Register Logic
let regMap, regMarker;

// Initialize registration map when the form becomes visible
function initRegisterMap() {
    if (regMap) return; // Already initialized

    // Default to Rome if no location
    const defaultLat = 41.9028;
    const defaultLon = 12.4964;

    regMap = L.map('map-register').setView([defaultLat, defaultLon], 13);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(regMap);

    regMarker = L.marker([defaultLat, defaultLon], { draggable: true }).addTo(regMap);

    // Update hidden inputs on drag
    regMarker.on('dragend', function(e) {
        const coord = e.target.getLatLng();
        document.getElementById('reg-lat').value = coord.lat;
        document.getElementById('reg-lon').value = coord.lng;
    });

    // Set initial values
    document.getElementById('reg-lat').value = defaultLat;
    document.getElementById('reg-lon').value = defaultLon;
    
    // Fix map rendering issues when unhidden
    setTimeout(() => { regMap.invalidateSize(); }, 200);
}

// Address Autocomplete Logic
const addressInput = document.getElementById('reg-address');
const suggestionsList = document.getElementById('address-suggestions');
let debounceTimer;

if (addressInput) {
    addressInput.addEventListener('input', (e) => {
        const query = e.target.value;
        if (query.length < 3) {
            suggestionsList.style.display = 'none';
            return;
        }

        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(async () => {
            try {
                const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`);
                const data = await res.json();
                
                suggestionsList.innerHTML = '';
                if (data.length > 0) {
                    suggestionsList.style.display = 'block';
                    data.forEach(item => {
                        const li = document.createElement('li');
                        li.textContent = item.display_name;
                        li.addEventListener('click', () => {
                            // Select address
                            addressInput.value = item.display_name;
                            suggestionsList.style.display = 'none';
                            
                            // Move map and marker
                            const lat = parseFloat(item.lat);
                            const lon = parseFloat(item.lon);
                            
                            if (regMap && regMarker) {
                                regMap.setView([lat, lon], 16);
                                regMarker.setLatLng([lat, lon]);
                                document.getElementById('reg-lat').value = lat;
                                document.getElementById('reg-lon').value = lon;
                            }
                        });
                        suggestionsList.appendChild(li);
                    });
                } else {
                    suggestionsList.style.display = 'none';
                }
            } catch (err) {
                console.error("Geocoding error:", err);
            }
        }, 500); // 500ms debounce
    });
    
    // Hide suggestions when clicking outside
    document.addEventListener('click', (e) => {
        if (e.target !== addressInput && e.target !== suggestionsList) {
            suggestionsList.style.display = 'none';
        }
    });
}


const formReg = document.getElementById('form-register');
if (formReg) {
    formReg.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('reg-username').value;
        
        // Validation: Username cannot be an email
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (emailRegex.test(username) || username.includes('@')) {
            alert("L'username non può essere un indirizzo email. Per favore scegli un nickname.");
            return;
        }

        const body = {
            username: username,
            email: document.getElementById('reg-email').value,
            password: document.getElementById('reg-password').value,
            lat: document.getElementById('reg-lat').value,
            lon: document.getElementById('reg-lon').value,
            address: document.getElementById('reg-address').value
        };
        
        if (!body.lat || !body.lon) {
            alert("Per favore seleziona una posizione sulla mappa.");
            return;
        }

        try {
            const res = await fetch('/api/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            const data = await res.json();
            if (data.id) {
                alert('Registrazione completata! Ora accedi.');
                toggleAuth();
            } else {
                alert('Errore: ' + data.error);
            }
        } catch (err) {
            console.error(err);
        }
    });
}

// Map & Search Logic
let map;
let markers = [];
let radiusCircle;

function initMap() {
    const mapContainer = document.getElementById('map');
    if (!mapContainer) return;

    const user = JSON.parse(localStorage.getItem('geolibri_user'));
    const initialView = user ? [user.lat, user.lon] : [41.9028, 12.4964]; // Default Rome

    map = L.map('map').setView(initialView, 12);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    // Add marker for current user
    if (user) {
        const userMarker = L.marker([user.lat, user.lon]).addTo(map)
            .bindPopup("<b>Tu sei qui</b>").openPopup();
        
        // Add class to change color
        userMarker._icon.classList.add('marker-red');
        
        // Initial Radius Circle
        const initialRadiusKm = document.getElementById('search-radius').value || 10;
        radiusCircle = L.circle([user.lat, user.lon], {
            color: 'blue',
            fillColor: '#30f',
            fillOpacity: 0.1,
            radius: initialRadiusKm * 1000
        }).addTo(map);
    }
}

// Event Listener for Radius Slider
const radiusInput = document.getElementById('search-radius');
if (radiusInput) {
    radiusInput.addEventListener('input', (e) => {
        // Update text
        document.getElementById('radius-val').innerText = e.target.value + ' km';
        
        // Update Map Circle
        if (radiusCircle) {
            radiusCircle.setRadius(e.target.value * 1000);
        }
    });

    // Trigger search when user stops sliding (on change)
    radiusInput.addEventListener('change', () => {
        searchBooks();
    });
}

// Event Listener for Search Input (Real-time with Debounce)
const searchInput = document.getElementById('search-query');
let searchDebounceTimer;

if (searchInput) {
    searchInput.addEventListener('input', () => {
        clearTimeout(searchDebounceTimer);
        // "Polling" / Debounce: wait 500ms after last keystroke
        searchDebounceTimer = setTimeout(() => {
            searchBooks();
        }, 500); 
    });
}

async function searchBooks() {
    const query = document.getElementById('search-query').value;
    const radius = document.getElementById('search-radius').value;
    const user = JSON.parse(localStorage.getItem('geolibri_user'));

    let url = `/api/books?q=${encodeURIComponent(query)}`;
    if (user) {
        url += `&lat=${user.lat}&lon=${user.lon}&radius=${radius}`;
    }

    try {
        const res = await fetch(url);
        const json = await res.json();
        
        let booksToShow = json.data;
        
        // Filter out my own books
        if (user) {
            booksToShow = booksToShow.filter(book => book.user_id !== user.id);
        }

        renderBooks(booksToShow);
    } catch (err) {
        console.error(err);
    }
}

function renderBooks(books) {
    const grid = document.getElementById('book-grid');
    grid.innerHTML = '';
    
    // Clear old markers (except user's)
    markers.forEach(m => map.removeLayer(m));
    markers = [];

    if (books.length === 0) {
        grid.innerHTML = '<p>Nessun libro trovato in questa zona.</p>';
        return;
    }

    // Group books by User for Map Markers
    const booksByUser = {};
    
    books.forEach(book => {
        // 1. Render Book Card (List View)
        const card = document.createElement('div');
        card.className = 'book-card cursor-pointer';
        
        // On click, open modal
        card.onclick = () => openBookModal(book);

        card.innerHTML = `
            <img src="${book.image_path}" alt="${book.title}">
            <div class="book-info">
                <div class="book-title text-truncate" title="${book.title}">${book.title}</div>
                <div class="book-author">${book.author} (${book.year})</div>
                <small>${book.category} - ${book.username}</small>
                <br>
                <small>${book.distance ? Math.round(book.distance) + ' km da te' : ''}</small>
            </div>
        `;
        grid.appendChild(card);

        // 2. Group for Map
        if (!booksByUser[book.user_id]) {
            booksByUser[book.user_id] = {
                username: book.username,
                lat: book.user_lat,
                lon: book.user_lon,
                books: []
            };
        }
        booksByUser[book.user_id].books.push(book);
    });

    // Create One Marker Per User
    if (map) {
        Object.values(booksByUser).forEach(userData => {
            const marker = L.marker([userData.lat, userData.lon]).addTo(map);
            
            // Tooltip on Hover
            marker.bindTooltip(`<b>${userData.username}</b><br>${userData.books.length} Libri disponibili`, {
                permanent: false,
                direction: 'top'
            });

            // On Click -> Open User Profile Modal
            marker.on('click', () => {
                openUserProfileModal(userData);
            });
            
            markers.push(marker);
        });
    }
}

function openUserProfileModal(userData) {
    const modal = document.getElementById('user-profile-modal');
    const content = document.getElementById('user-profile-content');
    
    let booksHtml = '';
    userData.books.forEach(book => {
        booksHtml += `
            <div style="border:1px solid #eee; padding:0.5rem; border-radius:4px; display:flex; gap:0.5rem; align-items:center; cursor:pointer;" onclick='openBookModal(${JSON.stringify(book)})'>
                <img src="${book.image_path}" style="width:50px; height:70px; object-fit:cover;">
                <div style="width: calc(100% - 70px);">
                    <div class="font-bold text-truncate" title="${book.title}">${book.title}</div>
                    <small class="text-muted">${book.category}</small>
                </div>
            </div>
        `;
    });

    content.innerHTML = `
        <h2 class="text-center">La Libreria di ${userData.username}</h2>
        <p class="text-center text-muted mb-1">Questo utente condivide ${userData.books.length} libri</p>
        
        <div class="d-flex flex-col gap-05" style="max-height: 400px; overflow-y: auto;">
            ${booksHtml}
        </div>
    `;

    modal.style.display = 'block';
}

function closeUserProfileModal() {
    document.getElementById('user-profile-modal').style.display = 'none';
}

async function openBookModal(book) {
    const modal = document.getElementById('book-detail-modal');
    const content = document.getElementById('modal-content');
    const currentUser = JSON.parse(localStorage.getItem('geolibri_user'));
    
    // Fetch details including request status
    let bookDetails = null;
    try {
        const res = await fetch(`/api/books/${book.id}?requester_id=${currentUser ? currentUser.id : ''}`);
        bookDetails = await res.json();
    } catch (e) { console.error(e); }

    if (!bookDetails) return;

    let buttonHtml = `<button onclick="requestBorrow(${book.id})" class="btn-success btn-lg">Richiedi Prestito</button>`;
    let extraInfoHtml = '';

    // Logic for Buttons and Status
    if (currentUser && currentUser.id === bookDetails.user_id) {
        // I am the OWNER
        buttonHtml = ''; // Owners can't borrow their own book
        if (bookDetails.loan_status === 'accepted') {
            const endDate = new Date(bookDetails.loan_end_date).toLocaleDateString();
            extraInfoHtml = `
                <div style="background:#eef9f0; padding:1rem; border-radius:4px; margin-top:1rem; border:1px solid #ccebd5;">
                    <strong style="color:#27ae60;">Attualmente in prestito</strong>
                    <p class="mb-0">A: <strong>@${bookDetails.borrower_name}</strong></p>
                    <p class="mb-0 text-sm">Scadenza: ${endDate}</p>
                </div>
            `;
        }
    } else {
        // I am a VIEWER
        if (bookDetails.loan_status === 'accepted') {
             // If I am the borrower
             if (bookDetails.request_status === 'accepted') {
                 buttonHtml = `<button disabled class="btn-success btn-lg" style="opacity:0.7; cursor:not-allowed;">In Prestito (Tu)</button>`;
             } else {
                 buttonHtml = `<button disabled class="btn-secondary btn-lg" style="opacity:0.7; cursor:not-allowed;">Attualmente Non Disponibile</button>`;
             }
        } else if (bookDetails.request_status === 'pending') {
            buttonHtml = `<button disabled class="btn-secondary btn-lg" style="opacity:0.7; cursor:not-allowed;">Richiesta In Attesa</button>`;
        }
    }

    content.innerHTML = `
        <div class="text-center">
            <img src="${bookDetails.image_path}" alt="${bookDetails.title}" class="modal-book-img">
        </div>
        <h2 class="mt-1">${bookDetails.title}</h2>
        <h4 class="text-muted">${bookDetails.author} (${bookDetails.year})</h4>
        <p><strong>Categoria:</strong> ${bookDetails.category}</p>
        <p><strong>Proprietario:</strong> @${bookDetails.username}</p>
        <p><strong>Distanza:</strong> ${bookDetails.distance ? Math.round(bookDetails.distance) + ' km' : 'N/A'}</p>
        
        ${extraInfoHtml}

        <div class="mt-2 text-right">
             ${buttonHtml}
        </div>
    `;
    
    modal.style.display = 'block';
}

function closeBookModal() {
    document.getElementById('book-detail-modal').style.display = 'none';
}