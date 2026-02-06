const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');

const dbPath = path.resolve(__dirname, '../geolibri.db');
const schemaPath = path.resolve(__dirname, '../db_schema.sql');

const db = new sqlite3.Database(dbPath);

const schema = fs.readFileSync(schemaPath, 'utf8');

db.serialize(() => {
    // 1. Create Tables
    db.exec(schema, (err) => {
        if (err) {
            console.error("Error creating schema:", err);
            return;
        }
        console.log("Schema created.");

        // 2. Check if data exists, if not, populate
        db.get("SELECT count(*) as count FROM users", (err, row) => {
            if (row.count === 0) {
                console.log("Populating with dummy data...");
                populateData();
            } else {
                console.log("Database already populated.");
            }
        });
    });
});

function populateData() {
    const users = [
        ['admin', 'admin@geolibri.it', 'admin', 'admin', 41.9028, 12.4964, 'Sede Centrale'], // Admin Account
        ['Rossi', 'mario@example.com', 'password123', 'user', 41.9028, 12.4964, 'Roma, Centro'],
        ['Verdi', 'luigi@example.com', 'password123', 'user', 41.8905, 12.4942, 'Roma, Colosseo'],
        ['Bianchi', 'anna@example.com', 'password123', 'user', 45.4642, 9.1900, 'Milano, Duomo']
    ];

    const stmtUser = db.prepare("INSERT INTO users (username, email, password, role, lat, lon, address) VALUES (?, ?, ?, ?, ?, ?, ?)");
    users.forEach(user => stmtUser.run(user));
    stmtUser.finalize();

    const books = [
        [2, 'Il Nome della Rosa', 'Umberto Eco', 1980, 'Romanzo', 'https://placehold.co/150x220?text=Nome+della+Rosa'],
        [2, 'Divina Commedia', 'Dante Alighieri', 1320, 'Classico', 'https://placehold.co/150x220?text=Divina+Commedia'],
        [3, 'I Promessi Sposi', 'Alessandro Manzoni', 1827, 'Romanzo', 'https://placehold.co/150x220?text=Promessi+Sposi'],
        [4, 'Design Patterns', 'Gang of Four', 1994, 'Informatica', 'https://placehold.co/150x220?text=Design+Patterns']
    ];

    const stmtBook = db.prepare("INSERT INTO books (user_id, title, author, year, category, image_path) VALUES (?, ?, ?, ?, ?, ?)");
    books.forEach(book => stmtBook.run(book));
    stmtBook.finalize();

    console.log("Dummy data inserted.");
}
