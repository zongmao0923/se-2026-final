// Data tier: opens the SQLite database that the ETL created.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const file = process.env.DB_PATH || path.join(__dirname, '..', 'top500.db');

// The website only reads data, so the database is opened read-only.
module.exports = new DatabaseSync(file, { readOnly: true });
