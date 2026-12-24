// Extra feature: manufacturers of one list, ordered by number of computers.
const express = require('express');
const db = require('../db');
const { escapeHtml, listOptions, shareCell } = require('../html');

const router = express.Router();

// GET /manufacturers: the form. The newest list is selected at the start.
router.get('/', (req, res) => {
  res.send(`
    <h2>Manufacturers</h2>
    <form hx-get="/manufacturers/results" hx-target="#results" hx-trigger="load, change">
      <label>List
        <select name="list">${listOptions()}</select>
      </label>
    </form>
    <div id="results"></div>
  `);
});

// GET /manufacturers/results?list=43: the table.
// RANK gives manufacturers with the same number of computers the same place.
router.get('/results', (req, res) => {
  const list = String(req.query.list ?? '');

  const rows = db.prepare(`
    SELECT RANK() OVER (ORDER BY COUNT(*) DESC) AS place,
           m.name AS manufacturer,
           COUNT(*) AS computers,
           SUM(r.rmax) AS total
    FROM ranking r
    JOIN manufacturer m ON m.manufacturer_id = r.manufacturer_id
    WHERE r.list_id = :list
    GROUP BY m.manufacturer_id
    ORDER BY computers DESC, total DESC
  `).all({ list });

  if (rows.length === 0) {
    return res.send('<p>No data for this list.</p>');
  }

  const all = rows.reduce((sum, row) => sum + row.computers, 0);
  const petaflops = (gigaflops) => (gigaflops / 1_000_000)
    .toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  res.send(`
    <p>Manufacturers found: ${rows.length}. Joint names, such as IBM/Lenovo, are counted separately.</p>
    <table>
      <thead>
        <tr>
          <th class="number">Place</th><th>Manufacturer</th>
          <th class="number">Computers</th><th>Share</th>
          <th class="number">Total Rmax (PFlop/s)</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((row) => `
          <tr>
            <td class="number">${row.place}</td>
            <td>${escapeHtml(row.manufacturer)}</td>
            <td class="number">${row.computers}</td>
            ${shareCell(row.computers, all)}
            <td class="number">${petaflops(row.total)}</td>
          </tr>`).join('')}
      </tbody>
    </table>
  `);
});

module.exports = router;
