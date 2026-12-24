// Requirement 1: ordered average of Rmax in each region and each list.
const express = require('express');
const db = require('../db');
const { escapeHtml, listName, listOptions } = require('../html');

const router = express.Router();

// GET /average: the form. It loads the results now and again after every change.
router.get('/', (req, res) => {
  res.send(`
    <h2>Average Rmax by region</h2>
    <form hx-get="/average/results" hx-target="#results" hx-trigger="load, change">
      <label>List
        <select name="list">
          <option value="">All lists</option>
          ${listOptions()}
        </select>
      </label>
    </form>
    <div id="results"></div>
  `);
});

// GET /average/results?list=43: the table. An empty list means all lists.
router.get('/results', (req, res) => {
  const list = String(req.query.list ?? '');

  const rows = db.prepare(`
    SELECT l.year, l.month, g.name AS region,
           COUNT(*) AS computers, AVG(r.rmax) AS average
    FROM ranking r
    JOIN list l    ON l.list_id = r.list_id
    JOIN site s    ON s.site_id = r.site_id
    JOIN country c ON c.country_id = s.country_id
    JOIN region g  ON g.region_id = c.region_id
    WHERE :list = '' OR l.list_id = :list
    GROUP BY l.list_id, g.region_id
    ORDER BY l.year DESC, l.month DESC, average DESC
  `).all({ list });

  if (rows.length === 0) {
    return res.send('<p>No data for this list.</p>');
  }

  res.send(`
    <table>
      <thead>
        <tr>
          <th>List</th><th>Region</th>
          <th class="number">Computers</th>
          <th class="number">Average Rmax (GFlop/s)</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((row) => `
          <tr>
            <td>${listName(row.year, row.month)}</td>
            <td>${escapeHtml(row.region)}</td>
            <td class="number">${row.computers}</td>
            <td class="number">${Math.round(row.average).toLocaleString('en-US')}</td>
          </tr>`).join('')}
      </tbody>
    </table>
  `);
});

module.exports = router;
