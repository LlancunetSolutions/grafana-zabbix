// Panel HTML de radioenlaces (Grafana, panel Business Text). En Grafana recibe `context` del complemento:
// context.element (el panel), context.panelData.series (series de la fuente Zabbix) y context.grafana.theme.
// La configuración de enlaces (LINKS) se inserta al generar el tablero; en la demo la carga index.html.
const LINKS = /*LINKS*/[];
const DETAIL = '#radioenlaces';
const LOW = -65, CRIT = -75, MIN = -90, MAX = -30, STALE_MS = 10 * 60 * 1000;

const esc = v => String(v ?? '—').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = (v, d = 0) => v === undefined || v === null || v === '' || !isFinite(Number(v)) ? '—' : Number(v).toFixed(d);
const rate = v => {
  const n = Number(v);
  if (v === undefined || v === null || !isFinite(n)) return '—';
  for (const [s, u] of [[1e9, 'Gbps'], [1e6, 'Mbps'], [1e3, 'kbps']]) if (n >= s) return (n / s).toFixed(n / s >= 100 ? 0 : 1) + ' ' + u;
  return n.toFixed(0) + ' bps';
};
const level = d => d === undefined ? 'none' : d >= LOW ? 'ok' : d >= CRIT ? 'warn' : 'bad';
const WORD = {ok: 'Disponible', warn: 'Señal baja', bad: 'Señal crítica', none: 'Sin datos recientes'};
const pos = d => Math.max(0, Math.min(100, (d - MIN) / (MAX - MIN) * 100));
const values = f => (f && f.values ? (Array.isArray(f.values) ? f.values : (f.values.toArray ? f.values.toArray() : Array.from(f.values))) : []);

/** Series de Zabbix -> {host: {v: {métrica: último valor reciente}, h: {métrica: [[ms, valor]]}}}. */
function model(series, now) {
  const hosts = {};
  for (const frame of series || []) {
    const time = (frame.fields || []).find(f => f.type === 'time');
    for (const field of frame.fields || []) {
      if (field === time) continue;
      const labels = field.labels || {};
      const host = labels.host || (field.config && field.config.custom && field.config.custom.scopedVars && field.config.custom.scopedVars.__zbx_host_name && field.config.custom.scopedVars.__zbx_host_name.value);
      const item = labels.item || frame.name || (field.config && field.config.displayNameFromDS) || field.name || '';
      const m = /: ([A-Za-z0-9]+)$/.exec(item);
      if (!host || !m) continue;
      const metric = m[1];
      const ts = values(time), vs = values(field);
      const r = hosts[host] = hosts[host] || {v: {}, h: {}, t: {}};
      const points = [];
      for (let i = 0; i < vs.length; i++) if (vs[i] !== null && vs[i] !== undefined && vs[i] !== '') points.push([Number(ts[i]), vs[i]]);
      if (!points.length) continue;
      const last = points[points.length - 1];
      // Solo lecturas recientes cuentan como estado actual; el historial se dibuja igual.
      if (!(last[0] < now - STALE_MS)) { r.v[metric] = typeof last[1] === 'string' && /^-?\d+(\.\d+)?$/.test(last[1]) ? Number(last[1]) : last[1]; r.t[metric] = last[0]; }
      if (typeof last[1] === 'number') r.h[metric] = points;
    }
  }
  return LINKS.map(l => {
    const ap = hosts[l.ap] || {v: {}, h: {}}, sta = hosts[l.sta] || {v: {}, h: {}};
    // La IP de gestión de cada extremo es la que informa el otro extremo como "IP del remoto".
    ap.ip = sta.v.ip; sta.ip = ap.v.ip;
    const s = [ap.v.signalDbm, sta.v.signalDbm].filter(v => typeof v === 'number');
    // Grafana promedia por tramo: la peor señal se muestra en dBm enteros.
    return {...l, ap, sta, worst: s.length === 2 ? Math.round(Math.min(...s)) : undefined};
  });
}

function html(links) {
  const ready = links.filter(l => l.worst !== undefined);
  const radios = links.reduce((n, l) => n + (l.ap.v.signalDbm !== undefined) + (l.sta.v.signalDbm !== undefined), 0);
  const worst = ready.slice().sort((a, b) => a.worst - b.worst)[0];
  const backup = links.filter(l => l.ap.v.activeLink === 'backup' || l.sta.v.activeLink === 'backup').length;
  const traffic = links.reduce((t, l) => t + (Number(l.ap.v.txBytes) || 0) + (Number(l.sta.v.txBytes) || 0), 0);
  const allOk = ready.length === links.length && ready.every(l => level(l.worst) === 'ok');
  const finding = !ready.length ? 'Sin datos recientes de los radioenlaces'
    : allOk ? `Los ${links.length} enlaces arriba · peor señal ${worst.worst} dBm en ${worst.title}`
      : `Revisar ${worst.title}: ${worst.worst} dBm`;
  const kpi = (k, v, s) => `<div class="lr-kpi"><span>${esc(k)}</span><b>${esc(v)}</b>${s ? `<small>${esc(s)}</small>` : ''}</div>`;
  const quality = r => r.v.snrDb !== undefined
    ? `SNR ${num(r.v.snrDb)} dB · remota ${num(r.v.remoteSignalDbm)} dBm`
    : r.v.signalLevelPct !== undefined
      ? `Nivel vs. ideal ${num(r.v.signalLevelPct)} / ${num(r.v.signalLevelChain1Pct)} % · remota ${num(r.v.remoteSignalDbm)} dBm`
      : `Remota ${num(r.v.remoteSignalDbm)} dBm`;
  const end = (r, role) => `<div class="lr-end"><div class="lr-role">${role}${r.ip ? ' · ' + esc(r.ip) : ''}</div>
    <div class="lr-dbm lr-${level(r.v.signalDbm)}">${num(r.v.signalDbm)}<small>dBm</small></div><div class="lr-q">${esc(quality(r))}</div></div>`;
  const marks = l => [['AP', l.ap.v.signalDbm], ['STA', l.sta.v.signalDbm]].filter(m => m[1] !== undefined)
    .map(([n, d], k) => `<span class="lr-mark" style="left:calc(${pos(d)}% - 1px)"><i class="${k ? 'lr-below' : ''}">${n}</i></span>`).join('');
  const freq = v => v === undefined ? '—' : (v / 1000).toFixed(v >= 10000 ? 2 : 3) + ' GHz';
  const cards = links.map((l, i) => {
    const st = level(l.worst), wave = l.ap.v.snrDb !== undefined || l.ap.v.activeLink !== undefined;
    const fw = String(l.ap.v.version ?? '—').replace(/^GMC\.ipq5018\./, '').replace(/\.[0-9a-f]{8}\..*$/, '');
    const url = `${DETAIL}?var-enlace=${encodeURIComponent(l.base)}&var-extremo=AP`;
    return `<article class="lr-card">
      <div class="lr-head"><h2><a href="${esc(url)}" title="Abrir el detalle AP/STA">${esc(l.title)}</a></h2><span class="lr-state lr-${st}">● ${WORD[st]}</span></div>
      <div class="lr-meta">${esc(l.ap.v.model || l.model)} · ${freq(l.ap.v.frequency)} · canal ${num(l.ap.v.channelWidth)} MHz · ${wave
        ? 'ruta ' + (l.ap.v.activeLink === 'backup' ? 'de respaldo' : l.ap.v.activeLink === 'main' ? 'principal' : '—')
        : 'latencia ' + num(l.ap.v.latencyMs) + ' ms'}</div>
      <div class="lr-path" data-i="${i}"></div>
      <div class="lr-ends">${end(l.ap, 'AP')}${end(l.sta, 'STA')}</div>
      <div class="lr-scale">${marks(l)}</div>
      <div class="lr-ticks"><span>−90</span><span>−75</span><span>−65</span><span>−30 dBm</span></div>
      <div class="lr-facts">
        <div><span>Capacidad AP Tx / Rx</span><b>${num(l.ap.v.txCapacityMbps)} / ${num(l.ap.v.rxCapacityMbps)} Mbps</b></div>
        <div><span>MCS Tx / Rx</span><b>${num(l.ap.v.txMcs)} / ${num(l.ap.v.rxMcs)}</b></div>
        <div><span>Tráfico AP Tx / Rx</span><b>${rate(l.ap.v.txBytes)} / ${rate(l.ap.v.rxBytes)}</b></div>
      </div>
      <div class="lr-spark"><h3>Señal <span>AP y STA, dBm</span></h3><div class="lr-fig" data-chart="signal" data-i="${i}"></div></div>
      <div class="lr-spark"><h3>Tráfico del AP <span><b class="lr-tx">Tx</b> · <b class="lr-rx">Rx</b></span></h3><div class="lr-fig" data-chart="traffic" data-i="${i}"></div></div>
      <div class="lr-hw"><span>CPU <b>${num(l.ap.v.cpu)} % / ${num(l.sta.v.cpu)} %</b></span><span>Memoria <b>${num(l.ap.v.memory)} % / ${num(l.sta.v.memory)} %</b></span><span>Firmware <b>${esc(fw)}</b></span></div>
    </article>`;
  }).join('');
  return `<h1 class="lr-finding">${esc(finding)}</h1>
    <div class="lr-kpis">${kpi('Enlaces disponibles', `${ready.length}/${links.length}`)}${kpi('Radios con datos', `${radios}/${links.length * 2}`)}${kpi('Peor señal', worst ? `${worst.worst} dBm` : '—', worst ? worst.title : '')}${kpi('Tráfico total transmitido', rate(traffic), 'suma de los radios')}${kpi('Enlaces en respaldo', String(backup), backup ? '' : 'todos en el principal')}</div>
    <div class="lr-links">${cards}</div>`;
}

// Trayecto de torre a torre y mini gráficas: SVG al tamaño real de su caja.
function drawPath(el, l) {
  const W = el.clientWidth, H = el.clientHeight, st = level(l.worst);
  if (!W || !H) return;
  const a = 34, b = W - 34, top = 22, base = H - 10, y = top + 10, mid = (a + b) / 2;
  let hills = `M0 ${H} L0 ${base}`;
  for (let k = 0, s = 7 + Number(el.dataset.i) * 13; k <= 12; k++) { s = s * 16807 % 2147483647; hills += ` L${W * k / 12} ${base - 6 - (s % 22)}`; }
  const tower = x => `<path d="M${x - 9} ${base} L${x} ${top} L${x + 9} ${base}" class="lr-tower"/><path d="M${x - 6} ${base - 18} L${x + 6} ${base - 34} M${x + 6} ${base - 18} L${x - 6} ${base - 34}" class="lr-brace"/><rect x="${x - 4}" y="${top + 4}" width="8" height="12" rx="2" class="lr-dish"/>`;
  const km = l.ap.v.distanceM !== undefined ? (l.ap.v.distanceM / 1000).toFixed(2) + ' km' : '';
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trayecto ${esc(l.title)}">
    <path d="${hills} L${W} ${H} Z" class="lr-ground"/>
    <ellipse cx="${mid}" cy="${y}" rx="${(b - a) / 2}" ry="13" class="lr-beam lr-f-${st}"/>
    <line x1="${a}" y1="${y}" x2="${b}" y2="${y}" class="lr-ray lr-s-${st}"/>${tower(a)}${tower(b)}
    <text x="${mid}" y="${y + 30}" text-anchor="middle" class="lr-km">${km}</text>
    <text x="${a + 14}" y="${H - 14}" class="lr-site">${esc(l.apSite)}</text>
    <text x="${b - 14}" y="${H - 14}" text-anchor="end" class="lr-site">${esc(l.staSite)}</text></svg>`;
}
function drawChart(el, l) {
  const W = el.clientWidth, H = el.clientHeight, sig = el.dataset.chart === 'signal';
  if (!W || !H) return;
  const series = sig ? [[l.ap.h.signalDbm, 'lr-s-ok'], [l.sta.h.signalDbm, 'lr-s-tx']] : [[l.ap.h.txBytes, 'lr-s-tx'], [l.ap.h.rxBytes, 'lr-s-rx']];
  const pts = series.flatMap(s => s[0] || []);
  if (!pts.length) { el.innerHTML = '<div class="lr-empty">Sin datos en el periodo</div>'; return; }
  const t0 = Math.min(...pts.map(p => p[0])), t1 = Math.max(...pts.map(p => p[0]));
  let lo = Math.min(...pts.map(p => p[1])), hi = Math.max(...pts.map(p => p[1]));
  if (sig) { lo = Math.floor(lo - 3); hi = Math.ceil(hi + 3); } else { lo = 0; hi = hi * 1.1 || 1; }
  const x = t => 2 + (t - t0) / ((t1 - t0) || 1) * (W - 64), yv = v => 4 + (hi - v) / ((hi - lo) || 1) * (H - 10);
  const line = s => s.map((p, k) => `${k ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${yv(p[1]).toFixed(1)}`).join('');
  const first = series[0][0] || [], last = first[first.length - 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}"><line x1="0" x2="${W - 60}" y1="${H - 2}" y2="${H - 2}" class="lr-axis"/>
    ${series.map(([s, c], k) => s ? `${!sig && k === 0 ? `<path d="${line(s)} L${x(s[s.length - 1][0])} ${H - 2} L${x(s[0][0])} ${H - 2} Z" class="lr-area"/>` : ''}<path d="${line(s)}" class="lr-line ${c}"/>` : '').join('')}
    ${last ? `<text x="${W - 56}" y="${Math.max(12, Math.min(H - 4, yv(last[1]) + 4))}" class="lr-last">${sig ? Number(last[1]).toFixed(0) + ' dBm' : rate(last[1])}</text>` : ''}</svg>`;
}

if (typeof module !== 'undefined') module.exports = {model, html, LINKS};
if (typeof context !== 'undefined' && context.element) {
  const root = context.element.querySelector('.lr') || context.element;
  root.classList.toggle('lr-dark', !!(context.grafana && context.grafana.theme && context.grafana.theme.isDark));
  const links = model(context.panelData && context.panelData.series, Date.now());
  root.innerHTML = html(links);
  const ro = new ResizeObserver(entries => entries.forEach(e => {
    const l = links[e.target.dataset.i];
    if (l) e.target.dataset.chart ? drawChart(e.target, l) : drawPath(e.target, l);
  }));
  root.querySelectorAll('.lr-path,.lr-fig').forEach(el => ro.observe(el));
  return () => ro.disconnect();
}
