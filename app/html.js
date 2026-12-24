// Small helpers that the routes share to build HTML.
const db = require('./db');

// Stop text from the database or the user from being read as HTML tags.
function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Turn a year and month into a readable name, for example "June 2018".
function listName(year, month) {
  return `${month === 6 ? 'June' : 'November'} ${year}`;
}

// Build the <option> tags for choosing a list, newest first.
function listOptions() {
  return db.prepare('SELECT list_id, year, month FROM list ORDER BY year DESC, month DESC')
    .all()
    .map((l) => `<option value="${l.list_id}">${listName(l.year, l.month)}</option>`)
    .join('');
}

// Build the <option> tags for choosing a country, in order of name.
function countryOptions() {
  return db.prepare('SELECT country_id, name FROM country ORDER BY name')
    .all()
    .map((c) => `<option value="${c.country_id}">${escapeHtml(c.name)}</option>`)
    .join('');
}

module.exports = { escapeHtml, listName, listOptions, countryOptions };
