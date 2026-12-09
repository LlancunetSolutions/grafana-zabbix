// Panel HTML de OLT (Grafana, panel Business Text). En Grafana recibe `context` del complemento:
// context.element (el panel), context.panelData.series (series de la fuente Zabbix) y context.grafana.theme.
// Lee los ítems de resumen de las plantillas de OLT: "<Marca>: ONT total|online|offline…" por OLT y "PON <nombre>: …" por PON.
const DETAIL = '#olt-detalle';
const STALE_MS = 30 * 60 * 1000, RX_WARN = -25, RX_CRIT = -27;
const METRIC = {'ONT total': 'total', 'ONT online': 'online', 'ONT offline (includes dying gasp)': 'offline', 'ONT dying gasp': 'dying',
  'ONT with low Rx': 'low', 'worst ONT Rx': 'worst', 'CPU utilization': 'cpu', 'cpu': 'cpu', 'temperature': 'temp'};

const esc = v => String(v ?? '—').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmt = v => v === undefined || v === null || !isFinite(Number(v)) ? '—' : Math.round(Number(v)).toLocaleString('es-MX');
const values = f => (f && f.values ? (Array.isArray(f.values) ? f.values : (f.values.toArray ? f.values.toArray() : Array.from(f.values))) : []);
const natural = (a, b) => a.localeCompare(b, 'es', {numeric: true});
const rxLevel = v => v === undefined ? 'none' : v >= RX_WARN ? 'ok' : v >= RX_CRIT ? 'warn' : 'bad';
// Estado de un PON: rojo con 5 o más ONT caídas (probable corte de ramal) o Rx crítico; ámbar con 2 a 4 caídas o Rx
// bajo; una sola ONT apagada es un abonado, no un problema del PON. La OLT toma el estado de su peor PON.
const RANK = {none: 0, ok: 1, warn: 2, bad: 3};
const ponState = s => s.total === undefined ? 'none' : (s.offline >= 5 || rxLevel(s.worst) === 'bad') ? 'bad'
  : (s.offline >= 2 || s.low > 0 || rxLevel(s.worst) === 'warn') ? 'warn' : 'ok';
const oltState = o => o.olt.total === undefined ? 'none' : !o.pons.length ? ponState(o.olt)
  : o.pons.map(ponState).reduce((a, b) => RANK[b] > RANK[a] ? b : a, 'ok');
const state = s => s.pons ? oltState(s) : ponState(s);
const WORD = {ok: 'Sin caídas', warn: 'Con caídas o Rx bajo', bad: 'Revisar', none: 'Sin datos recientes'};

/** Series de Zabbix -> [{host, title, site, model, olt: {métricas}, hist: [[ms, en línea]], pons: [{name, ...}], hw}] */
function model(series, now) {
  const hosts = {};
  for (const frame of series || []) {
    const time = (frame.fields || []).find(f => f.type === 'time');
    for (const field of frame.fields || []) {
      if (field === time) continue;
      const labels = field.labels || {};
      const host = labels.host || (field.config && field.config.custom && field.config.custom.scopedVars && field.config.custom.scopedVars.__zbx_host_name && field.config.custom.scopedVars.__zbx_host_name.value);
      const item = labels.item || frame.name || (field.config && field.config.displayNameFromDS) || field.name || '';
      if (!host) continue;
      let scope, key, m;
      if ((m = /^PON (.+): (.+)$/.exec(item)) && METRIC[m[2]]) { scope = 'pon:' + m[1]; key = METRIC[m[2]]; }
      else if ((m = /^(Huawei|VSOL): (.+)$/.exec(item)) && METRIC[m[2]]) { scope = 'olt'; key = METRIC[m[2]]; }
      else if ((m = /^Board (.+): (cpu|temperature)$/.exec(item))) { scope = 'hw'; key = METRIC[m[2]]; }
      else continue;
      const ts = values(time), vs = values(field), points = [];
      for (let i = 0; i < vs.length; i++) if (vs[i] !== null && vs[i] !== undefined && isFinite(Number(vs[i]))) points.push([Number(ts[i]), Number(vs[i])]);
      if (!points.length) continue;
      const h = hosts[host] = hosts[host] || {host, vendor: '', seen: false, olt: {}, pons: {}, hw: {cpu: [], temp: []}, hist: []};
      if (scope === 'olt') { h.vendor = m[1]; h.seen = true; }
      // La CPU de las VSOL llega como métrica del equipo, igual que la de cada tarjeta Huawei.
      if (scope === 'olt' && key === 'cpu') scope = 'hw';
      const last = points[points.length - 1], fresh = last[0] >= now - STALE_MS;
      if (scope === 'hw') { if (fresh) h.hw[key].push(last[1]); continue; }
      const target = scope === 'olt' ? h.olt : (h.pons[scope.slice(4)] = h.pons[scope.slice(4)] || {name: scope.slice(4)});
      if (fresh) target[key] = last[1];
      if (scope === 'olt' && key === 'online') h.hist = points;
    }
  }
  // Una OLT que dejó de responder sigue en el panel, marcada "Sin datos recientes": no debe desaparecer.
  return Object.values(hosts).filter(h => h.seen).map(h => {
    const pop = /PoP[._ ]?\d+/i.exec(h.host);
    const site = h.host.replace(/^OLT[_ ]?(Huawei|VSOL)?[_ ]?/i, '').replace(/PoP[._ ]?\d+\s*[-_]?\s*/i, '').replace(/\s*-\s*OLT.*$/i, '').trim();
    const mdl = /MA5\d{3}[A-Z0-9-]*|V?1600G\w*/i.exec(h.host);
    const pons = Object.values(h.pons).sort((a, b) => natural(a.name, b.name));
    const max = list => list.length ? Math.max(...list) : undefined;
    return {host: h.host, title: pop ? pop[0] : h.host, site: site || '', model: [h.vendor, mdl ? mdl[0].toUpperCase() : ''].filter(Boolean).join(' '),
      olt: h.olt, hist: h.hist, pons, cpu: max(h.hw.cpu), temp: max(h.hw.temp)};
  }).sort((a, b) => natural(a.title, b.title));
}

function html(olts) {
  const sum = k => olts.reduce((n, o) => n + (Number(o.olt[k]) || 0), 0);
  const total = sum('total'), online = sum('online'), offline = sum('offline'), dying = sum('dying'), low = sum('low');
  const worsts = olts.map(o => o.olt.worst).filter(v => v !== undefined), worst = worsts.length ? Math.min(...worsts) : undefined;
  const pons = olts.flatMap(o => o.pons.map(p => ({...p, olt: o})));
  const hot = pons.filter(p => p.offline > 0).sort((a, b) => b.offline - a.offline)[0];
  const finding = !total ? 'Sin datos recientes de las OLT'
    : `${fmt(online)} de ${fmt(total)} ONT en línea` + (hot ? ` · más caídas en ${hot.olt.title} ${hot.name} (${fmt(hot.offline)})` : ' · sin ONT caídas');
  const kpi = (k, v, cls = '', s = '') => `<div class="ol-kpi"><span>${esc(k)}</span><b class="${cls}">${esc(v)}</b>${s ? `<small>${esc(s)}</small>` : ''}</div>`;
  const pct = (a, b) => b ? (a / b * 100) : 0;
  const cards = olts.map((o, i) => {
    const s = o.olt, st = oltState(o), av = pct(s.online || 0, s.total || 0);
    const url = `${DETAIL}?var-olt=${encodeURIComponent(o.host)}`;
    const cell = p => {
      const ps = state(p);
      const tip = `${p.name}: ${fmt(p.online)} de ${fmt(p.total)} en línea, ${fmt(p.offline)} fuera de línea, peor Rx ${p.worst === undefined ? '—' : p.worst.toFixed(1) + ' dBm'}`;
      return `<a class="ol-pon ol-b-${ps}" href="${esc(url + '&var-pon=' + encodeURIComponent(p.name))}" title="${esc(tip)}"><span>${esc(p.name.replace(/^GPON\s?/i, ''))}</span><b>${p.offline ? '−' + fmt(p.offline) : fmt(p.total)}</b></a>`;
    };
    return `<article class="ol-card">
      <div class="ol-head"><h2><a href="${esc(url)}" title="Abrir el detalle de la OLT">${esc(o.title)}</a> <small>${esc(o.site)}</small></h2><span class="ol-state ol-${st}">● ${WORD[st]}</span></div>
      <div class="ol-meta">${esc(o.model || 'OLT')} · ${o.pons.length} PON</div>
      <div class="ol-main">
        <div class="ol-big"><b>${fmt(s.online)}</b><span>de ${fmt(s.total)} ONT en línea</span>
          <div class="ol-av"><i style="width:${av.toFixed(1)}%"></i></div><small>${s.total ? av.toFixed(1) + ' % disponibles' : '—'}</small></div>
        <div class="ol-facts">
          <div><span>Fuera de línea</span><b class="ol-${s.offline ? (st === 'bad' ? 'bad' : 'warn') : 'ok'}">${fmt(s.offline)}</b></div>
          <div><span>Dying gasp</span><b class="ol-${s.dying ? 'warn' : 'ok'}">${fmt(s.dying)}</b></div>
          <div><span>Rx bajo</span><b class="ol-${s.low ? 'warn' : 'ok'}">${fmt(s.low)}</b></div>
          <div><span>Peor Rx</span><b class="ol-${rxLevel(s.worst)}">${s.worst === undefined ? '—' : s.worst.toFixed(1)} <small>dBm</small></b></div>
        </div>
      </div>
      <div class="ol-spark"><h3>ONT en línea <span>en el periodo</span></h3><div class="ol-fig" data-i="${i}"></div></div>
      <div class="ol-ponwrap"><h3>Puertos PON <span>número = ONT; −n = ONT caídas</span></h3><div class="ol-pons">${o.pons.map(cell).join('') || '<span class="ol-empty">Sin resumen por PON</span>'}</div></div>
      <div class="ol-hw"><span>CPU máx. de tarjetas <b>${o.cpu === undefined ? '—' : fmt(o.cpu) + ' %'}</b></span><span>Temperatura máx. <b>${o.temp === undefined ? '—' : fmt(o.temp) + ' °C'}</b></span></div>
    </article>`;
  }).join('');
  return `<h1 class="ol-finding">${esc(finding)}</h1>
    <div class="ol-kpis">${kpi('OLT', String(olts.length))}${kpi('ONT', fmt(total))}${kpi('En línea', fmt(online), 'ol-ok', total ? pct(online, total).toFixed(1) + ' %' : '')}${kpi('Fuera de línea', fmt(offline), offline ? 'ol-bad' : 'ol-ok')}${kpi('Dying gasp', fmt(dying), dying ? 'ol-warn' : 'ol-ok')}${kpi('Rx bajo', fmt(low), low ? 'ol-warn' : 'ol-ok')}${kpi('Peor Rx', worst === undefined ? '—' : worst.toFixed(1) + ' dBm', 'ol-' + rxLevel(worst))}</div>
    <div class="ol-cards">${cards}</div>`;
}

// Evolución de ONT en línea: área al tamaño real de su caja, con la última cifra al final.
function drawSpark(el, o) {
  const W = el.clientWidth, H = el.clientHeight, pts = o.hist || [];
  if (!W || !H) return;
  if (pts.length < 2) { el.innerHTML = '<div class="ol-empty">Sin historial en el periodo</div>'; return; }
  const t0 = pts[0][0], t1 = pts[pts.length - 1][0];
  let lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1]));
  const pad = Math.max(1, (hi - lo) * 0.15); lo -= pad; hi += pad;
  const x = t => 2 + (t - t0) / ((t1 - t0) || 1) * (W - 70), y = v => 4 + (hi - v) / ((hi - lo) || 1) * (H - 10);
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('');
  const minP = pts.reduce((a, b) => b[1] < a[1] ? b : a);
  const last = pts[pts.length - 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}"><path d="${line} L${x(t1)} ${H - 2} L${x(t0)} ${H - 2} Z" class="ol-area"/><path d="${line}" class="ol-line"/>
    ${minP[1] < last[1] ? `<circle cx="${x(minP[0])}" cy="${y(minP[1])}" r="3" class="ol-dot"/><text x="${Math.min(W - 120, Math.max(4, x(minP[0]) - 30))}" y="${Math.min(H - 4, y(minP[1]) + 16)}" class="ol-note">mín. ${fmt(minP[1])}</text>` : ''}
    <text x="${W - 64}" y="${Math.max(12, Math.min(H - 4, y(last[1]) + 4))}" class="ol-last">${fmt(last[1])}</text></svg>`;
}

if (typeof module !== 'undefined' && module) module.exports = {model, html, drawSpark, state, oltState, ponState};
if (typeof context !== 'undefined' && context && context.element) {
  const root = context.element.querySelector('.ol') || context.element;
  root.classList.toggle('ol-dark', !!(context.grafana && context.grafana.theme && context.grafana.theme.isDark));
  const olts = model(context.panelData && context.panelData.series, Date.now());
  root.innerHTML = html(olts);
  const ro = new ResizeObserver(entries => entries.forEach(e => { const o = olts[e.target.dataset.i]; if (o) drawSpark(e.target, o); }));
  root.querySelectorAll('.ol-fig').forEach(el => ro.observe(el));
  return () => ro.disconnect();
}
