// Home: shows how much data the database holds.
const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const count = db.prepare(`
    SELECT (SELECT COUNT(*) FROM list)    AS lists,
           (SELECT COUNT(*) FROM ranking) AS rankings,
           (SELECT COUNT(*) FROM country) AS countries,
           (SELECT COUNT(*) FROM site)    AS sites
  `).get();

  res.send(`
    <h2>What is in the database</h2>
    <dl class="counts">
      <div class="main-count">
        <dt>Ranking entries</dt>
        <dd>${count.rankings.toLocaleString('en-US')}</dd>
      </div>
      <div><dt>Lists</dt><dd>${count.lists}</dd></div>
      <div><dt>Countries</dt><dd>${count.countries}</dd></div>
      <div><dt>Sites</dt><dd>${count.sites}</dd></div>
    </dl>
  `);
});

module.exports = router;
