# Rapporto Tecnico: GeoLibri - Geolocalizzazione Culturale

## 1. Analisi del Contesto
Il progetto "GeoLibri" nasce per rispondere all'esigenza di valorizzare il patrimonio librario privato, spesso inutilizzato, favorendo lo scambio e la consultazione locale. L'ambito scelto è quello di una comunità urbana diffusa (città/quartiere), dove la prossimità geografica facilita lo scambio fisico dei volumi.

## 2. Requisiti
### Funzionali
- **Registrazione Utente**: Creazione profilo con username, email e coordinate geografiche (simulate per privacy e semplicità prototipale).
- **Gestione Patrimonio**: Caricamento libri con metadati (Titolo, Autore, Anno, Categoria) e immagine di copertina.
- **Ricerca Spaziale**: Filtrare i libri disponibili entro un raggio (es. 10km) dalla posizione dell'utente.
- **Dashboard**: Visualizzazione su mappa interattiva dei libri disponibili.

### Non Funzionali
- **Privacy**: Le coordinate esatte non vengono esposte pubblicamente in chiaro nell'interfaccia, ma usate per calcolare la distanza e posizionare marker approssimativi.
- **Accessibilità**: Interfaccia ad alto contrasto, struttura semantica HTML5, design responsive.
- **Performance**: Backend leggero in Node.js per risposte rapide API.

## 3. Architettura e Tecnologie
- **Backend**: Node.js con Express. Framework leggero e flessibile per la gestione delle API REST.
- **Database**: SQLite. Scelto per la sua portabilità (file-based) e semplicità di configurazione nel prototipo, pur supportando SQL standard.
- **Frontend**: HTML5, CSS3 (Custom), JavaScript (Vanilla). Nessun framework pesante (React/Angular) per mantenere il codice leggibile e leggero per scopi didattici.
- **Librerie Esterne**:
    - `Leaflet.js`: Per le mappe interattive (OpenStreetMap).
    - `Chart.js`: Per la visualizzazione delle statistiche.
    - `Multer`: Middleware Node.js per l'upload di file (copertine).

## 4. Design UX e Accessibilità
- **Layout**: Utilizzo di CSS Grid/Flexbox per un layout fluido che si adatta a schermi desktop e mobile.
- **Colori**: Palette neutra (Beige/Carta) con accenti forti (Blu scuro/Arancione) per garantire leggibilità.
- **Feedback**: Messaggi chiari di successo/errore nelle operazioni di login e caricamento.

## 5. Struttura del Database
- **Users**: Memorizza credenziali e posizione (Lat/Lon).
- **Books**: Memorizza metadati libro e path dell'immagine caricata. Relazione 1:N con Users.
- **BorrowRequests**: (Tabella predisposta) per gestire le richieste di prestito.

## 6. Istruzioni di Installazione
1. Installare Node.js.
2. Eseguire `npm install` nella cartella del progetto.
3. Inizializzare il DB (se non presente) con `node src/db_init.js`.
4. Avviare il server con `node server.js`.
5. Aprire `http://localhost:3000`.
