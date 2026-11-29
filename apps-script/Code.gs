/**
 * Device Tracker – Google Sheet sync backend.
 *
 * Paste this into Extensions > Apps Script of the Google Sheet you want to use,
 * set a TOKEN in Project Settings > Script properties, then deploy as a Web app
 * (Execute as: Me, Who has access: Anyone). See README.md for the full steps.
 *
 * Sheets it creates and uses:
 *   Locations  – one row per location (the app reads and writes this one)
 *   Devices    – one row per device line, rebuilt on every save (for pivots / reports)
 *   Options    – the Levels, Map and Devices dropdown choices
 *   Deleted    – a copy of every location removed from the app, with the time it was removed
 */

var LOC_HEADERS = ['Location', 'Level', 'Map', 'Grid', 'Devices', 'Total qty', 'Notes', 'Updated', 'Grid col', 'Grid row', 'Items JSON'];
var DEV_HEADERS = ['Location', 'Level', 'Map', 'Grid', 'Device', 'Qty', 'Notes', 'Updated'];
var OPT_HEADERS = ['Levels', 'Map', 'Devices'];

function doGet(e) {
  return handle_(function () {
    checkToken_(e.parameter.token);
    return readAll_();
  });
}

function doPost(e) {
  return handle_(function () {
    var req = JSON.parse(e.postData.contents || '{}');
    checkToken_(req.token);
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      applyOps_(req.ops || []);
      rebuildDevices_();
    } finally {
      lock.releaseLock();
    }
    return readAll_();
  });
}

/* ---------- helpers ---------- */

function handle_(fn) {
  var out;
  try {
    out = fn();
    out.ok = true;
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function checkToken_(token) {
  var want = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!want) throw new Error('No TOKEN set in Script properties');
  if (String(token || '') !== want) throw new Error('Wrong sync key');
}

function sheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function pad_(n) { n = String(n); while (n.length < 3) n = '0' + n; return n; }

function clean_(s, max) { s = String(s == null ? '' : s); if (/^[=+\-@]/.test(s)) s = "'" + s; return s.slice(0, max || 500); }

function itemsFrom_(body) {
  var items = Array.isArray(body.items) ? body.items : [];
  return items.filter(function (x) { return x && x.type; }).slice(0, 50).map(function (x) {
    return { type: clean_(x.type, 100), qty: Math.max(1, Math.min(999, Math.round(Number(x.qty)) || 1)) };
  });
}

function locRow_(num, b) {
  var items = itemsFrom_(b);
  var col = clean_(b.col, 2), row = clean_(b.row, 3);
  return [
    'Location ' + pad_(num), clean_(b.level, 100), clean_(b.map, 100),
    col && row ? col + '-' + row : '',
    items.map(function (x) { return x.type + ' x' + x.qty; }).join('; '),
    items.reduce(function (a, x) { return a + x.qty; }, 0),
    clean_(b.notes, 2000), clean_(b.updated, 40) || new Date().toISOString(),
    col, row, JSON.stringify(items)
  ];
}

function numOf_(cell) { var m = String(cell).match(/(\d+)\s*$/); return m ? Number(m[1]) : 0; }

function applyOps_(ops) {
  var loc = sheet_('Locations', LOC_HEADERS);
  var data = loc.getDataRange().getValues();
  var rowByNum = {};
  for (var i = 1; i < data.length; i++) { var n = numOf_(data[i][0]); if (n) rowByNum[n] = i + 1; }
  var toDelete = [];

  ops.forEach(function (op) {
    var path = String(op.path || '');
    if (path === 'config/options') {
      if (op.body) writeOptions_(op.body);
      return;
    }
    var m = path.match(/^devices\/(\d{1,6})$/);
    if (!m) return;
    var num = Number(m[1]);
    if (op.body === null) {
      if (rowByNum[num]) toDelete.push(rowByNum[num]);
      return;
    }
    var values = locRow_(num, op.body);
    if (rowByNum[num]) {
      loc.getRange(rowByNum[num], 1, 1, values.length).setValues([values]);
    } else {
      loc.appendRow(values);
      rowByNum[num] = loc.getLastRow();
    }
  });

  if (toDelete.length) {
    var del = sheet_('Deleted', ['Removed at'].concat(LOC_HEADERS));
    var now = new Date();
    toDelete.sort(function (a, b) { return b - a; }).forEach(function (r) {
      var vals = loc.getRange(r, 1, 1, LOC_HEADERS.length).getValues()[0];
      del.appendRow([now].concat(vals));
      loc.deleteRow(r);
    });
  }

  if (loc.getLastRow() > 2) {
    loc.getRange(2, 1, loc.getLastRow() - 1, LOC_HEADERS.length).sort({ column: 1, ascending: true });
  }
}

function writeOptions_(body) {
  var sh = sheet_('Options', OPT_HEADERS);
  var cols = ['level', 'map', 'type'].map(function (k) {
    return (Array.isArray(body[k]) ? body[k] : []).slice(0, 200).map(function (v) { return clean_(v, 100); });
  });
  var rows = Math.max(1, cols[0].length, cols[1].length, cols[2].length);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 3).clearContent();
  var grid = [];
  for (var r = 0; r < rows; r++) grid.push([cols[0][r] || '', cols[1][r] || '', cols[2][r] || '']);
  sh.getRange(2, 1, rows, 3).setValues(grid);
}

function rebuildDevices_() {
  var loc = sheet_('Locations', LOC_HEADERS);
  var dev = sheet_('Devices', DEV_HEADERS);
  var data = loc.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < data.length; i++) {
    var r = data[i], items = [];
    try { items = JSON.parse(r[10] || '[]'); } catch (e) {}
    var base = [r[0], clean_(r[1], 100), clean_(r[2], 100), clean_(r[3], 10)];
    if (!items.length) out.push(base.concat(['', '', clean_(r[6], 2000), r[7]]));
    items.forEach(function (x) { out.push(base.concat([clean_(x.type, 100), x.qty, clean_(r[6], 2000), r[7]])); });
  }
  if (dev.getLastRow() > 1) dev.getRange(2, 1, dev.getLastRow() - 1, DEV_HEADERS.length).clearContent();
  if (out.length) dev.getRange(2, 1, out.length, DEV_HEADERS.length).setValues(out);
}

function readAll_() {
  var loc = sheet_('Locations', LOC_HEADERS);
  var data = loc.getDataRange().getValues();
  var locations = [];
  for (var i = 1; i < data.length; i++) {
    var r = data[i], num = numOf_(r[0]);
    if (!num) continue;
    var items = [];
    try { items = JSON.parse(r[10] || '[]'); } catch (e) {}
    locations.push({
      num: num, level: String(r[1]), map: String(r[2]), col: String(r[8]), row: String(r[9]),
      notes: String(r[6]), items: items, updated: r[7] instanceof Date ? r[7].toISOString() : String(r[7])
    });
  }
  var options = null;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var opt = ss.getSheetByName('Options');
  if (opt && opt.getLastRow() > 1) {
    var od = opt.getRange(2, 1, opt.getLastRow() - 1, 3).getValues();
    options = { level: [], map: [], type: [] };
    od.forEach(function (row) {
      if (row[0] !== '') options.level.push(String(row[0]));
      if (row[1] !== '') options.map.push(String(row[1]));
      if (row[2] !== '') options.type.push(String(row[2]));
    });
  }
  return { locations: locations, options: options, serverTime: new Date().toISOString() };
}
