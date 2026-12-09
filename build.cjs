// Genera index.html a partir de src/template.html y del código del panel de radioenlaces (src/radio-panel.js/.css),
// el mismo que corre en Grafana con Business Text. Uso: node build.cjs
const fs = require('node:fs'), path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, 'src', name), 'utf8').replace(/\r\n/g, '\n');
// El código del panel se ejecuta dentro de una función: su parte de Grafana (context.element) no corre en la demo.
const radio = `const {model, html, drawPath, drawChart, LINKS} = (function (context, module) {
${read('radio-panel.js').replace(/^const DETAIL = .*$/m, "const DETAIL = '#radioenlaces';")}
return {model, html, drawPath, drawChart, LINKS};
})(undefined, undefined);`;
const page = read('template.html').replace('/*RADIO_JS*/', () => radio).replace('/*RADIO_CSS*/', () => read('radio-panel.css'));
fs.writeFileSync(path.join(__dirname, 'index.html'), page);
console.log(`index.html: ${(page.length / 1024).toFixed(1)} KB`);
