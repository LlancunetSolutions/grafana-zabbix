// Genera widget/demo-data.js: el HTML del widget Network dibujado por su propio controlador y su vista (render.php),
// con los datos ficticios de fake-zabbix.cjs, y el último valor de cada ítem numérico para simular el historial.
// Requiere PHP 8.3 y la carpeta ui/ del código fuente de Zabbix 7.4; solo hace falta al cambiar los datos o el widget.
//   PHP_BIN=<php> ZABBIX_UI=<zabbix/ui> WIDGET_DIR=<laka-network-switch> node widget/build-widget.cjs
'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {execFileSync} = require('node:child_process');
const {build} = require('./fake-zabbix.cjs');

for (const name of ['PHP_BIN', 'ZABBIX_UI', 'WIDGET_DIR']) if (!process.env[name]) throw new Error(`Falta ${name}`);
const now = Math.floor(Date.now() / 1000);
const fake = build(now);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'widget-demo-'));
const input = path.join(tmp, 'fake.json'), output = path.join(tmp, 'render.json');
fs.writeFileSync(input, JSON.stringify(fake));
const ext = path.join(path.dirname(process.env.PHP_BIN), 'ext');
process.stdout.write(execFileSync(process.env.PHP_BIN, ['-d', 'memory_limit=1G', '-d', `extension_dir=${ext}`, '-d', 'extension=mbstring',
  path.join(__dirname, 'render.php'), process.env.ZABBIX_UI, process.env.WIDGET_DIR, input, output], {encoding: 'utf8'}));
const rendered = JSON.parse(fs.readFileSync(output, 'utf8'));
fs.rmSync(tmp, {recursive: true, force: true});

// Ítems numéricos que el widget puede graficar: [último valor, unidades, tipo, hostid].
const items = {};
for (const i of fake.items) {
  if ((i.value_type === '0' || i.value_type === '3') && i.lastvalue !== '' && !/\.(walk|state|onts\.|status\[|board\.state)/.test(i.key_)) {
    items[i.itemid] = [Number(i.lastvalue), i.units, Number(i.value_type), i.hostid];
  }
}
const events = fake.problems.map(p => {
  const t = fake.triggers.find(x => x.triggerid === p.objectid);
  return [t.hosts[0].hostid, Number(p.clock), Number(p.severity), p.name];
});
const widgets = {};
for (const w of fake.widgets) widgets[w.id] = {name: rendered[w.id].name, body: rendered[w.id].body, fields: w.fields, details: rendered[w.id].details};
const data = {generated: now, widgets, items, events};
const file = path.join(__dirname, 'demo-data.js');
fs.writeFileSync(file, '// Generado por widget/build-widget.cjs: datos ficticios.\nwindow.WIDGET_DEMO = ' + JSON.stringify(data) + ';\n');
console.log(`demo-data.js: ${(fs.statSync(file).size / 1024).toFixed(0)} KB, ${Object.keys(items).length} ítems numéricos`);

// Copia del widget (JavaScript y CSS sin cambios) junto con su licencia.
const vendor = path.join(__dirname, '..', 'vendor', 'laka-network');
fs.mkdirSync(vendor, {recursive: true});
fs.copyFileSync(path.join(process.env.WIDGET_DIR, 'assets', 'js', 'class.widget.js'), path.join(vendor, 'class.widget.js'));
fs.copyFileSync(path.join(process.env.WIDGET_DIR, 'assets', 'css', 'widget.css'), path.join(vendor, 'widget.css'));
const manifest = JSON.parse(fs.readFileSync(path.join(process.env.WIDGET_DIR, 'manifest.json'), 'utf8'));
fs.writeFileSync(path.join(vendor, 'VERSION'), manifest.version + '\n');
