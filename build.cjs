// Genera index.html a partir de src/template.html y del código de los paneles de Grafana (Business Text):
// src/radio-panel.js/.css (radioenlaces) y src/olt-panel.js/.css (OLT), el mismo código que corre en Grafana.
// Uso: node build.cjs
const fs = require('node:fs'), path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, 'src', name), 'utf8').replace(/\r\n/g, '\n');
// Cada panel se ejecuta dentro de una función: su parte de Grafana (context.element) no corre en la demo, y sus
// nombres (model, html…) quedan separados.
const wrap = (name, file, exported) => `const ${name} = (function (context, module) {
${read(file)}
return {${exported}};
})(undefined, undefined);`;
const page = read('template.html')
    .replace('/*RADIO_JS*/', () => wrap('RP', 'radio-panel.js', 'model, html, drawPath, drawChart, LINKS'))
    .replace('/*OLT_JS*/', () => wrap('OP', 'olt-panel.js', 'model, html, drawSpark'))
    .replace('/*RADIO_CSS*/', () => read('radio-panel.css'))
    .replace('/*OLT_CSS*/', () => read('olt-panel.css'));
fs.writeFileSync(path.join(__dirname, 'index.html'), page);
console.log(`index.html: ${(page.length / 1024).toFixed(1)} KB`);
