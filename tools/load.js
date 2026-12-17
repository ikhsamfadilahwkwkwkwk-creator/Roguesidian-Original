/* Loads the DOM-free game modules into one vm context (window === global) so logic can be tested in Node. */
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function load(files, extra) {
  const store = {};
  const ctx = { console, Math, JSON, Date, setTimeout, clearTimeout, setInterval, clearInterval, performance: { now: () => Date.now() }, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } };
  ctx.window = ctx; ctx.global = ctx; Object.assign(ctx, extra || {});
  vm.createContext(ctx);
  (files || ['util', 'roster_data', 'assetlist', 'castle_data', 'data', 'meta', 'save', 'battle']).forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'), ctx, { filename: f + '.js' }));
  ctx._store = store; return ctx;
};
