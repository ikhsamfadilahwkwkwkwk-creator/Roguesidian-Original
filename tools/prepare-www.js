/* Copies the web game into www/ (Capacitor webDir). roguesidian.html is the source page; Capacitor needs index.html, so it ships as both. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const html = path.join(root, 'roguesidian.html');
if (!fs.existsSync(html)) throw new Error('roguesidian.html missing');
fs.copyFileSync(html, path.join(out, 'index.html')); fs.copyFileSync(html, path.join(out, 'roguesidian.html'));
['app.webmanifest', 'sw.js'].forEach((f) => fs.copyFileSync(path.join(root, f), path.join(out, f)));
['src', 'assets'].forEach((d) => fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true }));
console.log('www ready');
