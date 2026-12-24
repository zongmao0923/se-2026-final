// Application tier: starts Express and connects URLs to route files.
const express = require('express');
const path = require('node:path');

const app = express();
const port = process.env.PORT || 3000;

// Send index.html, style.css and other files in public/ to the browser.
app.use(express.static(path.join(__dirname, 'public')));

// Send htmx from node_modules, so the site also works without internet access.
app.use('/htmx', express.static(path.join(__dirname, 'node_modules/htmx.org/dist')));

// Send the Archivo font from node_modules for the same reason.
app.use('/font', express.static(path.join(__dirname, 'node_modules/@fontsource-variable/archivo')));

// Each feature has its own file in routes/ and returns a piece of HTML.
app.use('/home', require('./routes/home'));
app.use('/average', require('./routes/average'));
app.use('/segments', require('./routes/segments'));
app.use('/sites', require('./routes/sites'));
app.use('/country-segments', require('./routes/country-segments'));
app.use('/search', require('./routes/search'));
app.use('/trend', require('./routes/trend'));
app.use('/manufacturers', require('./routes/manufacturers'));

app.listen(port, () => {
  console.log(`Open http://localhost:${port}`);
});
