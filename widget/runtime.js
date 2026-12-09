// Entorno mínimo de un dashboard de Zabbix para ejecutar el widget Network sin servidor: la clase base CWidget,
// Curl y las peticiones a zabbix.php, que se responden con historial ficticio generado en el navegador.
'use strict';
(function () {
  const DEMO = window.WIDGET_DEMO;

  window.Curl = class Curl {
    constructor(url) { this.url = url; this.args = {}; }
    setArgument(name, value) { this.args[name] = value; }
    getUrl() { return this.url + '?' + new URLSearchParams(this.args); }
  };

  // Lo que el widget usa de la clase base de Zabbix: _target, el ciclo de vida y processUpdateResponse.
  window.CWidget = class CWidget {
    constructor(target, id) { this._target = target; this._widgetid = id; this._body = target.querySelector('.dashboard-grid-widget-contents'); }
    onStart() {}
    onActivate() {}
    onDeactivate() {}
    onClearContents() {}
    getUpdateRequestData() { const w = DEMO.widgets[this._widgetid]; return {name: w.name, fields: w.fields}; }
    processUpdateResponse(response) { this._body.innerHTML = response.body || ''; }
  };

  // ---------------------------------------------------------------- historial ficticio
  // Mismo formato que WidgetHistory.php. La forma de cada serie depende de las unidades: el tráfico sigue el ciclo del
  // día (mínimo de madrugada, máximo de noche) y termina en el último valor del ítem; potencias y temperaturas oscilan
  // poco alrededor de su valor.
  const PERIODS = {'1h': 3600, '6h': 21600, '12h': 43200, '24h': 86400, '7d': 604800};
  const hash = text => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const noise = (seed, t) => { const x = Math.sin(seed * 12.9898 + t * 78.233) * 43758.5453; return x - Math.floor(x); };
  const daily = clock => {
    const hour = ((clock / 3600) % 24 + 24 - 3) % 24;  // hora local aproximada (UTC−3)
    return 0.25 + 0.75 * Math.max(0, Math.sin(Math.PI * (hour - 6) / 18)) ** 1.6;
  };
  function value(itemid, clock, now) {
    const [last, units] = DEMO.items[itemid];
    const seed = hash(itemid);
    if (units === 'bps' || units === 'Mbps') {
      const scale = last / Math.max(0.05, daily(now));
      return Math.max(0, scale * daily(clock) * (0.85 + 0.3 * noise(seed, Math.floor(clock / 300))));
    }
    const spread = units === 'dBm' || units === 'dB' ? 0.6 : units === '%' ? Math.max(2, last * 0.15) : Math.abs(last) * 0.03;
    return last + (noise(seed, Math.floor(clock / 600)) - 0.5) * 2 * spread;
  }
  function points(itemid, from, till, now) {
    if (!DEMO.items[itemid]) return [];
    const step = till - from > 2 * 86400 ? 3600 : Math.max(60, Math.round((till - from) / 240 / 60) * 60);
    const out = [];
    for (let clock = Math.ceil(from / step) * step; clock <= till; clock += step) {
      const v = value(itemid, clock, now);
      const peak = step >= 3600 ? v * (1.05 + 0.1 * noise(hash(itemid) + 7, clock)) : v;
      out.push([clock, Math.round(v * 100) / 100, Math.round(peak * 100) / 100]);
    }
    if (out.length) out[out.length - 1] = [out[out.length - 1][0], DEMO.items[itemid][0], DEMO.items[itemid][0]];
    return out;
  }
  function stats(list) {
    if (!list.length) return {avg: null, max: null, p95: null, last: null};
    const avg = list.map(p => p[1]).sort((a, b) => a - b);
    return {avg: avg.reduce((a, b) => a + b, 0) / avg.length, max: Math.max(...list.map(p => p[2])),
      p95: avg[Math.max(0, Math.ceil(avg.length * 0.95) - 1)], last: list[list.length - 1][1]};
  }
  function history(p) {
    const now = Math.floor(Date.now() / 1000);
    if (p.mode && p.mode !== 'chart') {
      const ids = [].concat(p['itemids[]'] || p.itemids || []).map(String).filter(id => DEMO.items[id]);
      const result = {mode: p.mode, series: {}, time_till: now};
      if (p.mode === 'sparks') {
        for (const id of ids) result.series[id] = Array.from({length: 24}, (_, i) => Math.round(value(id, now - 6 * 3600 + i * 900 + 450, now) * 10) / 10);
      }
      else if (p.mode === 'heat') {
        const from = (Math.floor(now / 3600) - 24) * 3600;
        result.time_from = from;
        for (const id of ids) result.series[id] = Array.from({length: 24}, (_, i) => Math.round(value(id, from + i * 3600 + 1800, now) * 1.15 * 10) / 10);
      }
      else for (const id of ids) result.series[id] = {max: DEMO.items[id][0] * 1.6, since: now - 90 * 86400};
      return result;
    }
    const period = PERIODS[p.period] ? p.period : '12h';
    let till = now, from = now - PERIODS[period], label = period;
    if (Number(p.from) > 0 && Number(p.till) > Number(p.from) + 60) {
      from = Number(p.from); till = Math.min(Number(p.till), now); label = till - from > 2 * 86400 ? '7d' : 'custom';
    }
    const payload = {in: [], out: [], in_prev: [], out_prev: [], stats: {}, units: 'bps', period: label, time_from: from,
      time_till: till, source: label === '7d' ? 'trends' : 'history',
      events: DEMO.events.filter(e => e[0] === String(p.hostid) && e[1] >= from && e[1] <= till).map(e => e.slice(1))};
    for (const direction of ['in', 'out']) {
      const id = String(p[direction + '_itemid'] || '');
      const item = DEMO.items[id];
      if (!item) continue;
      let multiplier = 1, units = item[1];
      if (/^[KMG]bps$/.test(units)) { multiplier = {K: 1e3, M: 1e6, G: 1e9}[units[0]]; units = 'bps'; }
      payload.units = units || payload.units;
      const list = points(id, from, till, now).map(([c, a, m]) => [c, a * multiplier, m * multiplier]);
      payload[direction] = list;
      payload.stats[direction] = stats(list);
      if (String(p.compare) === '1') {
        payload[direction + '_prev'] = list.map(([c, a, m]) => [c, a * (0.9 + 0.2 * noise(hash(id) + 3, c)), m]);
      }
    }
    return payload;
  }

  // ---------------------------------------------------------------- zabbix.php
  const realFetch = window.fetch.bind(window);
  const reply = object => Promise.resolve(new Response(JSON.stringify(object), {headers: {'Content-Type': 'application/json'}}));
  window.fetch = (url, options = {}) => {
    if (typeof url !== 'string' || !url.startsWith('zabbix.php')) return realFetch(url, options);
    const action = new URLSearchParams(url.split('?')[1]).get('action');
    let params = {};
    const body = options.body || '';
    try { params = typeof body === 'string' && body.trim().startsWith('{') ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body)); }
    catch (e) { params = {}; }
    if (action === 'widget.laka_network_switch.history') {
      // Los parámetros array llegan como itemids[]=1&itemids[]=2.
      if (typeof body === 'string' && body.includes('itemids')) params['itemids[]'] = new URLSearchParams(body).getAll('itemids[]');
      return reply({main_block: JSON.stringify({ok: true, data: history(params), error: ''})});
    }
    if (action === 'widget.laka_network_switch.view' && params.laka_detail) {
      const widget = Object.values(DEMO.widgets).find(w => w.details && w.details[params.laka_detail]);
      return reply({body: widget ? widget.details[params.laka_detail] : ''});
    }
    const message = 'No disponible en la demostración: no hay un servidor Zabbix detrás de esta página.';
    if (action === 'widget.laka_network_switch.view') return reply({body: `<div class="laka-empty">${message}</div>`});
    return reply({main_block: JSON.stringify({ok: false, data: {}, error: message})});
  };

  // ---------------------------------------------------------------- montaje
  window.mountWidget = (id, target) => {
    const widget = new window.CWidgetLakaNetworkSwitch(target, id);
    widget.onStart();
    widget.processUpdateResponse({body: DEMO.widgets[id].body});
    widget.onActivate();
    return widget;
  };
})();
