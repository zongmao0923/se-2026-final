// Requirement 3: sites in one country.
const express = require('express');
const db = require('../db');
const { escapeHtml, countryOptions } = require('../html');

const router = express.Router();

// GET /sites: the form.
router.get('/', (req, res) => {
  res.send(`
    <h2>Sites by country</h2>
    <form hx-get="/sites/results" hx-target="#results" hx-trigger="load, change">
      <label>Country
        <select name="country">${countryOptions()}</select>
      </label>
    </form>
    <div id="results"></div>
  `);
});

// GET /sites/results?country=1: the table, in order of site name.
// Some sites have the same name but different ids, so they are grouped by name.
// A computer stays in many lists, so DISTINCT counts each one only once.
router.get('/results', (req, res) => {
  const country = String(req.query.country ?? '');

  const rows = db.prepare(`
    SELECT s.name AS site, COUNT(DISTINCT r.system_id) AS computers
    FROM site s
    JOIN ranking r ON r.site_id = s.site_id
    WHERE s.country_id = :country
    GROUP BY s.name
    ORDER BY s.name
  `).all({ country });

  if (rows.length === 0) {
    return res.send('<p>No data for this country.</p>');
  }

  res.send(`
    <p>Sites found: ${rows.length}. Computers are counted across all lists.</p>
    <table>
      <thead>
        <tr><th>Site</th><th class="number">Computers</th></tr>
      </thead>
      <tbody>
        ${rows.map((row) => `
          <tr>
            <td>${escapeHtml(row.site)}</td>
            <td class="number">${row.computers}</td>
          </tr>`).join('')}
      </tbody>
    </table>
  `);
});

module.exports = router;
