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

// Build a table cell with a bar and a percentage, for example 150 of 500 is 30.0%.
function shareCell(part, total) {
  const share = (part / total * 100).toFixed(1);
  return `<td class="share"><span class="bar" style="width: ${share * 0.75}%"></span>${share}%</td>`;
}

// Build the table of segments that two features share.
function segmentTable(rows) {
  const total = rows.reduce((sum, row) => sum + row.computers, 0);
  return `
    <table>
      <thead>
        <tr><th>Segment</th><th class="number">Computers</th><th>Share</th></tr>
      </thead>
      <tbody>
        ${rows.map((row) => `
          <tr>
            <td>${escapeHtml(row.segment)}</td>
            <td class="number">${row.computers}</td>
            ${shareCell(row.computers, total)}
          </tr>`).join('')}
      </tbody>
    </table>
  `;
}

module.exports = { escapeHtml, listName, listOptions, countryOptions, shareCell, segmentTable };
