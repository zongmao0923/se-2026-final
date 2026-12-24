// Extra feature: how one country changes over all the lists.
const express = require('express');
const db = require('../db');
const { listName, countryOptions } = require('../html');

const router = express.Router();

// Draw a column chart as SVG, one column per list.
// data is an array of { list, year, month, value }, oldest first.
function columnChart(title, data, format) {
  const step = 50;     // horizontal space for one list
  const bottom = 190;  // y position of the zero line
  const full = 150;    // height of the tallest column
  const width = step * data.length;
  const highest = data.reduce((a, b) => (b.value > a.value ? b : a));

  const columns = data.map((d, i) => {
    const x = i * step;
    const height = (d.value / highest.value) * full;
    const middle = x + step / 2;
    return `
      <g>
        <title>${d.list}: ${format(d.value)}</title>
        <rect class="hover-area" x="${x}" y="20" width="${step}" height="${bottom - 20}"></rect>
        <rect class="column" x="${x + 13}" y="${bottom - height}" width="24" height="${height}"></rect>
        ${d === highest ? `<text x="${middle}" y="${bottom - height - 8}">${format(d.value)}</text>` : ''}
        ${d.month === 6 ? `<text class="year" x="${middle}" y="${bottom + 20}">${d.year}</text>` : ''}
      </g>`;
  }).join('');

  return `
    <h3>${title}</h3>
    <div class="chart">
      <svg viewBox="0 0 ${width} 220" role="img" aria-label="${title}. The table below has every value.">
        ${columns}
        <line x1="0" y1="${bottom}" x2="${width}" y2="${bottom}"></line>
      </svg>
    </div>`;
}

// GET /trend: the form.
router.get('/', (req, res) => {
  res.send(`
    <h2>Country trend</h2>
    <form hx-get="/trend/results" hx-target="#results" hx-trigger="load, change">
      <label>Country
        <select name="country">${countryOptions()}</select>
      </label>
    </form>
    <div id="results"></div>
  `);
});

// GET /trend/results?country=1: two charts and a table.
// LEFT JOIN keeps the lists in which the country has no computers, so they show 0.
router.get('/results', (req, res) => {
  const country = String(req.query.country ?? '');

  const rows = db.prepare(`
    SELECT l.year, l.month,
           COUNT(x.rmax) AS computers,
           COALESCE(SUM(x.rmax), 0) AS total
    FROM list l
    LEFT JOIN (
        SELECT r.list_id, r.rmax
        FROM ranking r
        JOIN site s ON s.site_id = r.site_id
        WHERE s.country_id = :country
    ) x ON x.list_id = l.list_id
    GROUP BY l.list_id
    ORDER BY l.year, l.month
  `).all({ country });

  if (rows.every((row) => row.computers === 0)) {
    return res.send('<p>No data for this country.</p>');
  }

  // 1 PFlop/s = 1,000,000 GFlop/s, which is easier to read for totals.
  const points = rows.map((row) => ({
    list: listName(row.year, row.month),
    year: row.year,
    month: row.month,
    computers: row.computers,
    petaflops: row.total / 1_000_000,
  }));
  const whole = (n) => n.toLocaleString('en-US');
  const decimal = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  res.send(`
    ${columnChart('Supercomputers in the TOP500', points.map((p) => ({ ...p, value: p.computers })), whole)}
    ${columnChart('Total Rmax (PFlop/s)', points.map((p) => ({ ...p, value: p.petaflops })), decimal)}
    <p class="note">Each year has two columns: June, then November. The highest value is labelled.</p>
    <table>
      <thead>
        <tr>
          <th>List</th>
          <th class="number">Computers</th>
          <th class="number">Total Rmax (PFlop/s)</th>
        </tr>
      </thead>
      <tbody>
        ${points.map((p) => `
          <tr>
            <td>${p.list}</td>
            <td class="number">${whole(p.computers)}</td>
            <td class="number">${decimal(p.petaflops)}</td>
          </tr>`).join('')}
      </tbody>
    </table>
  `);
});

module.exports = router;
