# Llancunet Solutions · Monitoreo de red con Zabbix y Grafana

Demostración interactiva del monitoreo de la red de acceso de un proveedor de internet: OLT GPON y radioenlaces
troncales, con plantillas de Zabbix por modelo de equipo y tableros de Grafana.

**Ver la demo:** https://llancunetsolutions.github.io/zabbix-grafana-demo/

Todos los datos son ficticios y se generan en el navegador: nodos, abonados, direcciones IP (rango de documentación
192.0.2.0/24) y valores. Ningún equipo real está conectado a esta página.

## Qué muestra

| Vista | Contenido |
|---|---|
| Inicio | Resumen de toda la red: OLT, ONT en línea y fuera de línea, radioenlaces y peor Rx. |
| Radioenlaces | Panel HTML de Grafana (Business Text): trayecto de torre a torre, señal de AP y STA sobre la escala de umbrales, SNR o nivel frente a la potencia ideal, capacidad, MCS, tráfico y gráficas de 24 h. |
| OLT · Panel | Panel HTML de Grafana (Business Text): una tarjeta por OLT con ONT en línea y disponibilidad, caídas, dying gasp, Rx bajo, peor Rx, evolución y el mapa de puertos PON coloreado por estado; cada casilla abre el detalle de ese PON. |
| OLT · Resumen | Una fila por OLT: total de ONT, en línea, fuera de línea, dying gasp, Rx bajo, peor Rx, evolución de 24 h y fuera de línea por PON. |
| OLT · Detalle | Una OLT y un PON: comparación entre PON, tabla de abonados con estado, Rx de la ONT y en la OLT y distancia, y el Rx de cada ONT en 24 h. |
| Plantillas Zabbix | Catálogo de plantillas por modelo: Huawei MA5608T / MA5683T / MA5800-X7, VSOL V1600G1B / GS / GT, Ubiquiti Wave y airFiber 5XHD, MikroTik. |

## Cómo está hecha

- `src/template.html`: la página (HTML, CSS y JavaScript sin dependencias, salvo la tipografía Inter).
- `src/radio-panel.js`, `src/olt-panel.js` y sus `.css`: el mismo código de los paneles de radioenlaces y de OLT que corre en Grafana con
  Business Text; en la demo recibe series ficticias con la forma de la fuente de datos de Zabbix.
- `build.cjs`: genera `index.html`.
- `test.cjs`: prueba de humo sin navegador (recorre las vistas y busca valores vacíos).

```
node build.cjs
node test.cjs
```

## Consola en Zabbix (widget Network)

`widget.html` muestra la consola de OLT y de radioenlaces dentro de Zabbix con el widget **Network** de
**LAKA Soluciones Tecnológicas** (GPLv3), adaptado por Llancunet Solutions. Se ejecuta el JavaScript y el CSS reales
del widget (`vendor/laka-network/`, con su licencia); el HTML lo generó su propio controlador PHP a partir de datos
ficticios con las mismas claves que crean las plantillas. Para regenerarlo hace falta PHP 8.3 y la carpeta `ui/` del
código fuente de Zabbix 7.4:

```
PHP_BIN=<php> ZABBIX_UI=<zabbix/ui> WIDGET_DIR=<laka-network-switch> node widget/build-widget.cjs
```

## Contacto

Llancunet Solutions · https://github.com/LlancunetSolutions
