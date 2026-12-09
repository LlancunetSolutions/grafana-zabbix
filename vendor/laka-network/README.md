# Widget Network para Zabbix

© LAKA Soluciones Tecnológicas · Autor: Willian Tola · Licencia GPLv3 (ver `LICENSE`).

Copia sin modificar del JavaScript (`class.widget.js`) y del CSS (`widget.css`) del módulo `laka-network-switch`,
versión indicada en `VERSION`, adaptado por Llancunet Solutions para sus OLT y radioenlaces. La página `widget.html`
de esta demostración lo ejecuta en el navegador.

El HTML de la consola (`widget/demo-data.js`) lo generó el controlador y la vista PHP del propio widget con datos
inventados, mediante `widget/render.php` y `widget/build-widget.cjs`. El entorno de dashboard de Zabbix que el widget
necesita (clase base, peticiones de historial) está simulado en `widget/runtime.js`.

Este código se distribuye bajo la GNU General Public License versión 3: puede usarse, estudiarse, modificarse y
redistribuirse bajo esos mismos términos.
