// Requirement 4: number of supercomputers in each segment of one country and one list.
const express = require('express');
const db = require('../db');
const { escapeHtml, listOptions, countryOptions } = require('../html');

const router = express.Router();

// GET /country-segments: the form. Changing either choice loads the results again.
router.get('/', (req, res) => {
  res.send(`
    <h2>Segments by country</h2>
    <form hx-get="/country-segments/results" hx-target="#results" hx-trigger="load, change">
      <label>Country
        <select name="country">${countryOptions()}</select>
      </label>
      <label>List
        <select name="list">${listOptions()}</select>
      </label>
    </form>
    <div id="results"></div>
  `);
});

// GET /country-segments/results?country=1&list=43: the table, largest segment first.
router.get('/results', (req, res) => {
  const country = String(req.query.country ?? '');
  const list = String(req.query.list ?? '');

  const rows = db.prepare(`
    SELECT g.name AS segment, COUNT(*) AS computers
    FROM ranking r
    JOIN segment g ON g.segment_id = r.segment_id
    JOIN site s    ON s.site_id = r.site_id
    WHERE r.list_id = :list AND s.country_id = :country
    GROUP BY g.segment_id
    ORDER BY computers DESC, g.name
  `).all({ list, country });

  // This is normal: many countries are not in every list.
  if (rows.length === 0) {
    return res.send('<p>This country has no supercomputers in this list.</p>');
  }

  res.send(`
    <table>
      <thead>
        <tr><th>Segment</th><th class="number">Computers</th></tr>
      </thead>
      <tbody>
        ${rows.map((row) => `
          <tr>
            <td>${escapeHtml(row.segment)}</td>
            <td class="number">${row.computers}</td>
          </tr>`).join('')}
      </tbody>
    </table>
  `);
});

module.exports = router;
