// Datos ficticios con la forma que devuelve la API de Zabbix (host.get, item.get, trigger.get, problem.get) para las
// plantillas de OLT Huawei y de radioenlaces. Los nombres, IP y valores son inventados; las claves y los nombres de los
// ítems son los que crean las plantillas reales, así el widget los reconoce como en producción.
'use strict';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const IFOPER = [['1', 'up'], ['2', 'down'], ['3', 'testing'], ['4', 'unknown'], ['5', 'dormant'], ['6', 'notPresent'], ['7', 'lowerLayerDown']];
const ONU_STATUS = [['0', 'Desconocido'], ['1', 'En linea'], ['2', 'Fuera de linea'], ['3', 'Dying gasp (sin energia)']];
const DOWN_CAUSE = [['1', 'LOS (perdida de senal)'], ['2', 'LOSi / LOBi (perdida de senal o rafaga)'], ['9', 'Reinicio'],
  ['13', 'Dying gasp (sin energia)'], ['31', 'Reinicio por comando'], ['32', 'Reinicio por boton de la ONT']];
const map = list => ({mappings: list.map(([value, newvalue]) => ({type: '0', value, newvalue}))});

const FIRST = ['María', 'José', 'Ana', 'Luis', 'Carmen', 'Jorge', 'Rosa', 'Pedro', 'Elena', 'Miguel', 'Lucía', 'Andrés',
  'Patricia', 'Raúl', 'Sofía', 'Diego', 'Gloria', 'Óscar', 'Daniela', 'Víctor', 'Teresa', 'Hugo', 'Beatriz', 'Iván'];
const LAST = ['Pérez', 'Soto', 'Rojas', 'Muñoz', 'Díaz', 'Vargas', 'Castro', 'Flores', 'Reyes', 'Morales', 'Ortiz', 'Silva',
  'Torres', 'Ramos', 'Herrera', 'Medina', 'Aguilar', 'Navarro', 'Campos', 'Vega', 'Ríos', 'Fuentes', 'Paredes', 'Salas'];
const BUSINESS = ['Panadería El Trigal', 'Ferretería Central', 'Farmacia San Roque', 'Colegio Los Andes', 'Taller Mecánico Ruta 5',
  'Hostal Mirador', 'Clínica Dental Sonrisa', 'Minimarket La Esquina', 'Oficina Contable Ríos', 'Café del Puerto'];

function build(now) {
  const hosts = [], items = [], triggers = [], problems = [];
  let itemid = 100000, triggerid = 500000, eventid = 900000;
  const add = (hostid, key, name, value, opts = {}) => {
    const item = {itemid: String(++itemid), hostid, name, key_: key, lastvalue: value === null ? '' : String(value),
      prevvalue: opts.prev === undefined ? (value === null ? '' : String(value)) : String(opts.prev),
      lastclock: String(value === null ? 0 : now - (opts.age ?? Math.floor(Math.random() * 50))),
      units: opts.units || '', value_type: String(opts.type ?? 0), state: '0', status: '0', valuemap: opts.valuemap || {mappings: []}};
    items.push(item);
    return item;
  };
  const trigger = (item, hostid, description, priority, clock) => {
    const id = String(++triggerid);
    triggers.push({triggerid: id, description, priority: String(priority), value: '1', functions: [{itemid: item.itemid}], hosts: [{hostid}]});
    problems.push({eventid: String(++eventid), objectid: id, name: description, severity: String(priority), acknowledged: '0', suppressed: '0', clock: String(clock)});
  };
  const host = (hostid, name, ip, group, template, location) => {
    const h = {hostid, host: name, name, status: '0', maintenance_status: '0',
      interfaces: [{available: '1', error: '', ip, dns: '', main: '1', type: '2'}], tags: [],
      hostgroups: [group], parentTemplates: [template], inventory: {location, site_address_a: '', site_city: '', site_state: '', site_country: ''}};
    hosts.push(h);
    return h;
  };

  // ---------------------------------------------------------------- OLT Huawei
  const OLT_GROUP = {groupid: '101', name: 'Demo/OLT'};
  const OLTS = [
    {hostid: '10101', name: 'PoP.1 - Centro - OLT Huawei MA5800-X7', ip: '192.0.2.11', model: 'MA5800-X7', slots: [6, 7], ports: 16, per: [22, 32], traffic: false, seed: 11},
    {hostid: '10102', name: 'PoP.2 - Norte - OLT Huawei MA5683T', ip: '192.0.2.12', model: 'MA5608T', slots: [1], ports: 16, per: [3, 12], traffic: true, seed: 12},
    {hostid: '10103', name: 'PoP.3 - Sur - OLT Huawei MA5608T', ip: '192.0.2.13', model: 'MA5608T', slots: [2], ports: 8, per: [4, 10], traffic: true, seed: 13}
  ];
  // Falla activa coherente con el resto de la demo: un ramal del PON GPON 0/7/9 de la OLT Centro sin señal hace 1 h 30 min.
  const FAULT = {hostid: '10101', pon: 'GPON 0/7/9', count: 9, since: now - 5400};
  for (const olt of OLTS) {
    const r = rng(olt.seed), pick = list => list[Math.floor(r() * list.length)];
    const template = {templateid: '20' + olt.seed, name: `Huawei ${olt.model} GPON by SNMP`};
    host(olt.hostid, olt.name, olt.ip, OLT_GROUP, template, olt.name.split(' - ')[1]);
    const P = 'olt.huawei.ma5800.';
    add(olt.hostid, P + 'system.description', 'Huawei: system description', `Huawei Integrated Access Software ${olt.model}`, {type: 1});
    add(olt.hostid, P + 'system.name', 'Huawei: system name', olt.name.split(' - ').slice(1).join('-').replace(/\s+/g, ''), {type: 1});
    add(olt.hostid, P + 'system.uptime', 'Huawei: uptime', Math.floor(86400 * (40 + r() * 300)), {type: 3, units: 'uptime'});

    // Tarjetas: control y servicio.
    const boards = [[0, olt.model === 'MA5800-X7' ? 'H901MPLA' : 'H901MPSC', 'control'], ...olt.slots.map(s => [s, olt.model === 'MA5800-X7' ? 'H901GPHF' : 'H902GPHF', 'gpon'])];
    for (const [slot, board] of boards) {
      const index = String(4194304000 + slot * 8192), label = `Board ${index} ${board}`;
      add(olt.hostid, `${P}board.cpu[${index}]`, `${label}: cpu`, (slot === 0 ? 18 : 9) + Math.round(r() * 14), {units: '%'});
      add(olt.hostid, `${P}board.memory[${index}]`, `${label}: memory`, 38 + Math.round(r() * 22), {units: '%'});
      add(olt.hostid, `${P}board.temperature[${index}]`, `${label}: temperature`, 38 + Math.round(r() * 9), {units: '°C'});
      add(olt.hostid, `${P}board.state[${index}]`, `${label}: state`, 2, {type: 3});
    }

    // Interfaces: puertos de subida y puertos GPON.
    const iface = (index, name, oper, speed, bpsIn, bpsOut, alias = '') => {
      const label = `Interface ${name}: `;
      add(olt.hostid, `${P}interface.alias[${index}]`, label + 'Description', alias, {type: 1});
      add(olt.hostid, `${P}interface.oper[${index}]`, label + 'Operational status', oper, {type: 3, valuemap: map(IFOPER)});
      add(olt.hostid, `${P}interface.admin[${index}]`, label + 'Administrative status', 1, {type: 3, valuemap: map(IFOPER)});
      add(olt.hostid, `${P}interface.speed[${index}]`, label + 'Link speed', speed, {type: 3, units: 'bps'});
      add(olt.hostid, `${P}interface.in[${index}]`, label + 'Incoming traffic', Math.round(bpsIn), {units: 'bps'});
      add(olt.hostid, `${P}interface.out[${index}]`, label + 'Outgoing traffic', Math.round(bpsOut), {units: 'bps'});
      add(olt.hostid, `${P}interface.in.errors[${index}]`, label + 'Incoming errors', 0, {units: 'eps'});
      add(olt.hostid, `${P}interface.out.errors[${index}]`, label + 'Outgoing errors', 0, {units: 'eps'});
    };
    const uplinkSlot = olt.model === 'MA5800-X7' ? 9 : 0;
    let totalDown = 0;
    const ponRows = [];
    for (const slot of olt.slots) for (let port = 0; port < olt.ports; port++) {
      const index = String(4194304000 + slot * 8192 + port * 256), name = `GPON 0/${slot}/${port}`;
      const count = olt.per[0] + Math.floor(r() * (olt.per[1] - olt.per[0] + 1));
      ponRows.push({index, name, count});
    }
    // Totales por OLT para el resumen.
    const sum = {total: 0, online: 0, offline: 0, dyinggasp: 0, low: 0, worst: -99};
    for (const pon of ponRows) {
      const fault = olt.hostid === FAULT.hostid && pon.name === FAULT.pon;
      const ps = {total: 0, online: 0, offline: 0, dyinggasp: 0, low: 0, worst: -99};
      let down = 0, up = 0;
      for (let onu = 0; onu < pon.count; onu++) {
        const key = `${pon.index}.${onu}`;
        const client = r() < 0.12 ? pick(BUSINESS) : `${pick(LAST)} ${pick(LAST)}, ${pick(FIRST)}`;
        const label = `${client} | PON ${pon.name} ONT ${onu}: `;
        // Estado: falla del ramal, algunas ONT apagadas por el cliente y unas pocas con señal baja.
        let status = 1, cause = r() < 0.5 ? 9 : 31, since = now - Math.floor(86400 * (1 + r() * 40));
        if (fault && onu >= pon.count - FAULT.count) { status = 2; cause = 1; since = FAULT.since; }
        else if (r() < 0.012) { status = 3; cause = 13; since = now - Math.floor(3600 * (2 + r() * 60)); }
        else if (r() < 0.008) { status = 2; cause = 2; since = now - Math.floor(3600 * (1 + r() * 30)); }
        const online = status === 1;
        let rx = -16 - r() * 8.5;
        if (online && r() < 0.008) rx = -25.2 - r() * 2.6;
        const distance = 300 + Math.floor(r() * 9000);
        const s = add(olt.hostid, `${P}ont.status[${key}]`, label + 'status', status, {type: 3, valuemap: map(ONU_STATUS)});
        add(olt.hostid, `${P}ont.lastDownCause[${key}]`, label + 'lastDownCause', cause, {type: 1, valuemap: map(DOWN_CAUSE)});
        add(olt.hostid, `${P}ont.distance[${key}]`, label + 'distance', online ? distance : null, {type: 3, units: 'm'});
        add(olt.hostid, `${P}ont.rxPower[${key}]`, label + 'rxPower', online ? rx.toFixed(2) : null, {units: 'dBm'});
        add(olt.hostid, `${P}ont.oltRxPower[${key}]`, label + 'oltRxPower', online ? (rx - 2.5 - r() * 2).toFixed(2) : null, {units: 'dBm'});
        if (olt.model !== 'MA5800-X7') {
          add(olt.hostid, `${P}ont.txPower[${key}]`, label + 'txPower', online ? (2 + r() * 0.6).toFixed(2) : null, {units: 'dBm'});
        }
        add(olt.hostid, `${P}ont.temperature[${key}]`, label + 'temperature', online ? 38 + Math.round(r() * 14) : null, {units: '°C'});
        add(olt.hostid, `${P}ont.voltage[${key}]`, label + 'voltage', online ? (3.24 + r() * 0.1).toFixed(2) : null, {units: 'V'});
        add(olt.hostid, `${P}ont.bias[${key}]`, label + 'bias', online ? (8 + r() * 6).toFixed(1) : null, {units: 'mA'});
        if (olt.traffic) {
          const d = online ? Math.round(1e5 + r() * r() * r() * 3.5e7) : 0, u = online ? Math.round(d * (0.05 + r() * 0.2)) : 0;
          down += d; up += u;
          add(olt.hostid, `${P}ont.downBytes[${key}]`, label + 'Downstream', d, {units: 'bps'});
          add(olt.hostid, `${P}ont.upBytes[${key}]`, label + 'Upstream', u, {units: 'bps'});
        }
        else if (online) { const d = 1e5 + r() * r() * r() * 3.5e7; down += d; up += d * 0.12; }
        ps.total++;
        if (online) { ps.online++; if (rx < -25) ps.low++; ps.worst = Math.max(-99, ps.worst === -99 ? rx : Math.min(ps.worst, rx)); }
        else { ps.offline++; if (status === 3) ps.dyinggasp++; }
        if (fault && status === 2 && cause === 1) trigger(s, olt.hostid, `${client} | ${pon.name} ONT ${onu}: offline for 30m`, 2, FAULT.since + 1800);
        else if (online && rx < -27) trigger(s, olt.hostid, `${client} | ${pon.name} ONT ${onu}: low optical RX`, 2, now - 7200);
      }
      iface(pon.index, pon.name, ps.online ? 1 : 2, 2488320000, up, down);
      totalDown += down;
      const label = `PON ${pon.name}: `;
      add(olt.hostid, `laka.optic.tx[${pon.index}]`, label + 'txPower', (3.6 + r() * 1.6).toFixed(2), {units: 'dBm'});
      add(olt.hostid, `${P}pon.optics.temperature[${pon.index}]`, label + 'temperature', 40 + Math.round(r() * 8), {units: '°C'});
      add(olt.hostid, `${P}pon.optics.voltage[${pon.index}]`, label + 'voltage', (3.28 + r() * 0.06).toFixed(2), {units: 'V'});
      add(olt.hostid, `${P}pon.optics.bias[${pon.index}]`, label + 'bias', (14 + r() * 8).toFixed(1), {units: 'mA'});
      for (const [m, n, v] of [['total', 'ONT total', ps.total], ['online', 'ONT online', ps.online],
        ['offline', 'ONT offline (includes dying gasp)', ps.offline], ['dyinggasp', 'ONT dying gasp', ps.dyinggasp],
        ['rx.low', 'ONT with low Rx', ps.low]]) add(olt.hostid, `${P}pon.onts.${m}[${pon.index}]`, label + n, v, {type: 3});
      add(olt.hostid, `${P}pon.onts.rx.worst[${pon.index}]`, label + 'worst ONT Rx', ps.worst === -99 ? null : ps.worst.toFixed(2), {units: 'dBm'});
      for (const k of ['total', 'online', 'offline', 'dyinggasp', 'low']) sum[k] += ps[k];
      if (ps.worst !== -99) sum.worst = sum.worst === -99 ? ps.worst : Math.min(sum.worst, ps.worst);
    }
    for (let port = 0; port < 2; port++) {
      const index = String(4194304000 + uplinkSlot * 8192 + port * 64);
      iface(index, `ethernet0/${uplinkSlot}/${port}`, 1, 10000000000, port === 0 ? totalDown * 1.02 : 2.4e5, port === 0 ? totalDown * 0.13 : 1.1e5,
        port === 0 ? 'Subida al router del PoP' : 'Respaldo');
    }
    for (const [m, n, v] of [['total', 'ONT total', sum.total], ['online', 'ONT online', sum.online],
      ['offline', 'ONT offline (includes dying gasp)', sum.offline], ['dyinggasp', 'ONT dying gasp', sum.dyinggasp],
      ['rx.low', 'ONT with low Rx', sum.low]]) add(olt.hostid, `${P}onts.${m}`, 'Huawei: ' + n, v, {type: 3});
    add(olt.hostid, `${P}onts.rx.worst`, 'Huawei: worst ONT Rx', sum.worst.toFixed(2), {units: 'dBm'});
  }

  // ---------------------------------------------------------------- Radioenlaces
  const RADIO_GROUP = {groupid: '102', name: 'Demo/Enlaces troncales'};
  const LINKS = [
    {ap: ['10201', 'Centro-Norte AP', '192.0.2.21', 'Nodo Centro'], sta: ['10202', 'Centro-Norte STA', '192.0.2.22', 'Nodo Norte'],
      family: 'af60', model: 'Wave-LR', fw: 'v3.4.4', sig: -39, dist: 4735, cap: 1386, freq: 68040, width: 2160, seed: 21, traffic: 3.1e8},
    {ap: ['10203', 'Norte-Valle AP', '192.0.2.23', 'Nodo Norte'], sta: ['10204', 'Norte-Valle STA', '192.0.2.24', 'Nodo Valle'],
      family: 'af60', model: 'Wave-LR', fw: 'v3.4.4', sig: -49, dist: 4695, cap: 924, freq: 65880, width: 2160, seed: 22, traffic: 1.4e8},
    {ap: ['10205', 'Valle-Rio AP', '192.0.2.25', 'Nodo Valle'], sta: ['10206', 'Valle-Rio STA', '192.0.2.26', 'Nodo Río'],
      family: 'afltu', model: 'AF-5XHD', fw: 'v1.5.7', sig: -58, dist: 4438, cap: 540, freq: 6105, width: 40, seed: 23, traffic: 7.6e7}
  ];
  const mac = (r) => Array.from({length: 6}, (_, i) => i === 0 ? 24 : Math.floor(r() * 256)).join('.');
  for (const link of LINKS) {
    const r = rng(link.seed);
    const wave = link.family === 'af60';
    const template = {templateid: wave ? '2101' : '2102', name: wave ? 'Ubiquiti AF60 Wave by SNMP' : 'Ubiquiti airFiber 5XHD by SNMP'};
    const ends = [link.ap, link.sta].map(([hostid, name, ip, site]) => ({hostid, name, ip, site, mac: mac(r)}));
    ends.forEach(e => host(e.hostid, e.name, e.ip, RADIO_GROUP, template, e.site));
    ends.forEach((end, side) => {
      const other = ends[1 - side], h = end.hostid;
      const rfName = wave ? 'wlan0' : 'ath0', rfIndex = wave ? String(2 + side) : '7', dev = '1';
      const D = 'laka.radio.';
      add(h, `${D}model[${dev}]`, 'Radio: model', link.model, {type: 1});
      add(h, `${D}version[${dev}]`, 'Radio: version', link.fw, {type: 1});
      add(h, `${D}memory[${dev}]`, 'Radio: memory', 32 + Math.round(r() * 20), {units: '%'});
      add(h, `${D}cpu[${dev}]`, 'Radio: cpu', 6 + Math.round(r() * 18), {units: '%'});
      add(h, `${D}uptime[${dev}]`, 'Radio: uptime', Math.floor(86400 * (20 + r() * 90)), {units: 'uptime'});
      add(h, `${D}role[${dev}]`, 'Radio: role', side === 0 ? 0 : 1);
      add(h, `${D}frequency[${dev}]`, 'Radio: frequency', link.freq, {units: 'MHz'});
      add(h, `${D}channelWidth[${dev}]`, 'Radio: channelWidth', link.width, {units: 'MHz'});
      add(h, `${D}peer.count`, 'Radio: connected endpoint count', 1, {type: 3});
      const idx = `${rfIndex}.${other.mac}${wave ? '.1' : ''}`, label = `${other.name} | RF ${rfIndex}: `;
      const sig = link.sig + (side ? -1 : 0) + Math.round(r() * 2), remote = link.sig + (side ? 0 : -1);
      const P = (m, v, units = '', type = 0) => add(h, `${D}peer.${m}[${idx}]`, label + m, v, {units, type});
      P('signalDbm', sig, 'dBm');
      P('txCapacityMbps', Math.round(link.cap * (0.96 + r() * 0.04)), 'Mbps');
      P('rxCapacityMbps', Math.round(link.cap * (0.94 + r() * 0.05)), 'Mbps');
      P('txMcs', wave ? 9 : 7); P('rxMcs', wave ? 9 : 7);
      P('ip', other.ip, '', 1);
      P('remoteModel', link.model, '', 1);
      P('distanceM', link.dist, 'm');
      P('remoteSignalDbm', remote, 'dBm');
      P('linkUptimeSec', Math.floor(86400 * (5 + r() * 30)), 'uptime');
      const tx = link.traffic * (side ? 0.18 : 1) * (0.9 + r() * 0.2), rx = link.traffic * (side ? 1 : 0.18) * (0.9 + r() * 0.2);
      P('txBytes', Math.round(tx), 'bps'); P('rxBytes', Math.round(rx), 'bps');
      if (wave) {
        P('snrDb', 24 - Math.round((-39 - link.sig) / 2), 'dB'); P('remoteSnrDb', 23 - Math.round((-39 - link.sig) / 2), 'dB');
        P('activeLink', 'main', '', 1);
      }
      else {
        P('signalChain1Dbm', sig - 1, 'dBm'); P('remoteSignalChain1Dbm', remote - 2, 'dBm');
        P('latencyMs', 2 + Math.round(r() * 2), 'ms');
        P('idealSignalDbm', -54, 'dBm');
        P('signalLevelPct', Math.round(100 * Math.pow(10, (sig + 54) / 20)), '%');
        P('signalLevelChain1Pct', Math.round(100 * Math.pow(10, (sig - 1 + 54) / 20)), '%');
        P('remoteSignalLevelPct', Math.round(100 * Math.pow(10, (remote + 54) / 20)), '%');
      }
      // Interfaces del radio (plantilla Radio Interfaces by SNMP).
      for (const [index, name, speed, bIn, bOut, type] of [[rfIndex, rfName, link.cap * 1e6, rx, tx, 71], [wave ? '1' : '2', 'eth0', 1e9 * (wave ? 10 : 1), tx, rx, 6]]) {
        const l = `Interface ${name}: `;
        add(h, `net.if.name[ifName.${index}]`, l + 'Name', name, {type: 1});
        add(h, `laka.radio.if.oper[${index}]`, l + 'Operational status', 1, {type: 3, valuemap: map(IFOPER)});
        add(h, `laka.radio.if.admin[${index}]`, l + 'Administrative status', 1, {type: 3, valuemap: map(IFOPER)});
        add(h, `laka.radio.if.alias[${index}]`, l + 'Description', '', {type: 1});
        add(h, `laka.radio.if.type[${index}]`, l + 'Type', type, {type: 3});
        add(h, `net.if.speed[ifHighSpeed.${index}]`, l + 'Link speed', Math.round(speed), {type: 3, units: 'bps'});
        add(h, `net.if.in[ifHCInOctets.${index}]`, l + 'Incoming traffic', Math.round(bIn), {units: 'bps'});
        add(h, `net.if.out[ifHCOutOctets.${index}]`, l + 'Outgoing traffic', Math.round(bOut), {units: 'bps'});
        add(h, `laka.radio.if.in.errors[${index}]`, l + 'Incoming errors', 0, {units: 'eps'});
        add(h, `laka.radio.if.out.errors[${index}]`, l + 'Outgoing errors', 0, {units: 'eps'});
      }
    });
  }

  const widgets = [
    {id: 'olt', name: 'OLT', fields: {groupids: [OLT_GROUP.groupid], language: 2, initial_view: 0}},
    {id: 'radio', name: 'Radioenlaces', fields: {groupids: [RADIO_GROUP.groupid], language: 2, initial_view: 1}}
  ];
  return {now, hosts, items, triggers, problems, widgets};
}

module.exports = {build};
if (require.main === module) process.stdout.write(JSON.stringify(build(Number(process.argv[2]) || Math.floor(Date.now() / 1000))));
