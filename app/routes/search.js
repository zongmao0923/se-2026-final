// Requirement 5: computers of one list with a rank between a minimum and a maximum.
const express = require('express');
const db = require('../db');
const { escapeHtml, listOptions } = require('../html');

const router = express.Router();

// GET /search: the form. It shows ranks 1 to 10 first, then waits for the button.
router.get('/', (req, res) => {
  res.send(`
    <h2>Search by rank</h2>
    <form hx-get="/search/results" hx-target="#results" hx-trigger="load, submit">
      <label>List
        <select name="list">${listOptions()}</select>
      </label>
      <label>Lowest rank number
        <input type="number" name="min" value="1" min="1" max="500" required>
      </label>
      <label>Highest rank number
        <input type="number" name="max" value="10" min="1" max="500" required>
      </label>
      <button>Search</button>
    </form>
    <div id="results"></div>
  `);
});

// GET /search/results?list=43&min=1&max=10: the table, in order of rank.
router.get('/results', (req, res) => {
  const list = String(req.query.list ?? '');
  const min = Number(req.query.min);
  const max = Number(req.query.max);

  // The browser checks the numbers too, but a URL can be typed by hand.
  const valid = (n) => Number.isInteger(n) && n >= 1 && n <= 500;
  if (!valid(min) || !valid(max)) {
    return res.send('<p class="error">Enter whole numbers from 1 to 500.</p>');
  }
  if (min > max) {
    return res.send('<p class="error">The first number must not be larger than the second.</p>');
  }

  const rows = db.prepare(`
    SELECT r.rank, p.name AS computer, m.name AS manufacturer,
           s.name AS site, c.name AS country, r.total_cores, r.rmax
    FROM ranking r
    JOIN computer p     ON p.computer_id = r.computer_id
    JOIN manufacturer m ON m.manufacturer_id = r.manufacturer_id
    JOIN site s         ON s.site_id = r.site_id
    JOIN country c      ON c.country_id = s.country_id
    WHERE r.list_id = :list AND r.rank BETWEEN :min AND :max
    ORDER BY r.rank
  `).all({ list, min, max });

  if (rows.length === 0) {
    return res.send('<p>No data for this list.</p>');
  }

  res.send(`
    <p>Computers found: ${rows.length}</p>
    <table>
      <thead>
        <tr>
          <th class="number">Rank</th><th>Computer</th><th>Manufacturer</th>
          <th>Site</th><th>Country</th>
          <th class="number">Cores</th>
          <th class="number">Rmax (GFlop/s)</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((row) => `
          <tr>
            <td class="number">${row.rank}</td>
            <td>${escapeHtml(row.computer)}</td>
            <td>${escapeHtml(row.manufacturer)}</td>
            <td>${escapeHtml(row.site)}</td>
            <td>${escapeHtml(row.country)}</td>
            <td class="number">${row.total_cores.toLocaleString('en-US')}</td>
            <td class="number">${Math.round(row.rmax).toLocaleString('en-US')}</td>
          </tr>`).join('')}
      </tbody>
    </table>
  `);
});

module.exports = router;
