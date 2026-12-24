// Requirement 2: number of supercomputers in each segment of one list.
const express = require('express');
const db = require('../db');
const { escapeHtml, listOptions } = require('../html');

const router = express.Router();

// GET /segments: the form. The newest list is selected at the start.
router.get('/', (req, res) => {
  res.send(`
    <h2>Supercomputers by segment</h2>
    <form hx-get="/segments/results" hx-target="#results" hx-trigger="load, change">
      <label>List
        <select name="list">${listOptions()}</select>
      </label>
    </form>
    <div id="results"></div>
  `);
});

// GET /segments/results?list=43: the table, largest segment first.
router.get('/results', (req, res) => {
  const list = String(req.query.list ?? '');

  const rows = db.prepare(`
    SELECT s.name AS segment, COUNT(*) AS computers
    FROM ranking r
    JOIN segment s ON s.segment_id = r.segment_id
    WHERE r.list_id = :list
    GROUP BY s.segment_id
    ORDER BY computers DESC, s.name
  `).all({ list });

  if (rows.length === 0) {
    return res.send('<p>No data for this list.</p>');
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
