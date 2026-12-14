// Prueba de humo de index.html sin navegador: ejecuta el script con un DOM mínimo simulado y recorre las vistas.
// Uso: node test.cjs
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const script = page.match(/<script>\n([\s\S]*)<\/script>/)[1];
// Both demos retain the company branding and expose a direct return to LAKA.
assert.match(page, /Llancunet Solutions/);
assert.match(page, /<a class="back-laka" href="https:\/\/llancunetsolutions\.github\.io\/laka-dashboards\/">← Volver a dashboards de LAKA<\/a>/);

const elements = new Map(), written = [];
function element(key) {
  if (elements.has(key)) return elements.get(key);
  const el = {key, dataset: {}, hidden: false, value: '', clientWidth: 640, clientHeight: 180, _html: '', textContent: '',
    classList: {toggle() {}, add() {}, remove() {}, contains: () => false}, style: {}, addEventListener() {}, setAttribute() {}, contains: () => false,
    querySelector: sel => element(key + ' ' + sel), querySelectorAll: () => []};
  Object.defineProperty(el, 'innerHTML', {get: () => el._html, set: v => { el._html = v; written.push([key, v]); }});
  elements.set(key, el);
  return el;
}
const location = {hash: ''};
const listeners = {};
const sandbox = {
  document: {getElementById: id => element('#' + id), querySelector: sel => element(sel), querySelectorAll: () => [], addEventListener() {},
    documentElement: {dataset: {}}},
  location, addEventListener: (type, fn) => { listeners[type] = fn; }, window: {scrollTo() {}},
  matchMedia: () => ({matches: true, addEventListener() {}}), setInterval() {}, ResizeObserver: class { observe() {} disconnect() {} },
  Date, Math, Number, String, JSON, Array, Object, Set, Map, console
};
new Function(...Object.keys(sandbox), script)(...Object.values(sandbox));
for (const view of ['radioenlaces', 'olt-panel', 'olt', 'olt-detalle', 'plantillas', 'inicio']) {
  location.hash = '#' + view;
  listeners.hashchange();
}
const text = key => (elements.get(key) || {})._html || (elements.get(key) || {}).textContent || '';
assert.match(text('#home-stats'), /OLT monitoreadas/);
assert.match(text('#radio'), /enlaces arriba|Revisar/);
assert.match(text('#radio'), /Centro ↔ Norte/);
assert.match(text('#radio'), /Nivel vs\. ideal/);
assert.match(text('#olt-rows'), /OLT Centro/);
assert.match(text('#oltpanel'), /ONT en línea/);
assert.match(text('#oltpanel'), /PoP\.1/);
assert.match(text('#oltpanel'), /Huawei MA5800-X7/);
assert.match(text('#oltpanel'), /#olt-detalle\?var-olt=/);
// Enlace del panel de OLT: abre el detalle con la OLT y el PON elegidos.
location.hash = '#olt-detalle?var-olt=' + encodeURIComponent('PoP.2 - Norte - OLT Huawei MA5683T') + '&var-pon=' + encodeURIComponent('GPON 0/1/3');
listeners.hashchange();
assert.equal(elements.get('#sel-olt').value, 'norte');
assert.equal(elements.get('#sel-pon').value, 'GPON 0/1/3');
assert.match(text('#ont-table tbody'), /Abonado \d+/);
assert.match(text('#tpl'), /MA5800-X7/);
assert.ok(!written.some(([, v]) => /undefined|NaN/.test(v.replace(/data-[a-z-]+="[^"]*"/g, ''))), 'hay "undefined" o "NaN" en el HTML: ' +
  (written.find(([, v]) => /undefined|NaN/.test(v)) || [''])[0]);
console.log('título OLT:', elements.get('#olt-title').textContent);
console.log('panel de OLT:', text('#oltpanel').match(/<h1[^>]*>([^<]*)/)[1]);
console.log('radioenlaces:', text('#radio').match(/<h1[^>]*>([^<]*)/)[1]);
console.log('PASS: las seis vistas se generan sin errores, sin "undefined" ni "NaN" y con regreso a LAKA.');
