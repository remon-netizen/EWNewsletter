/* EMO Watch: trend analysis page. Reads the JSON block built by analysis.html
   (each issue's tagged items + _data/taxonomy.yml) and draws everything client-side. */
(function () {
  'use strict';
  var raw = JSON.parse(document.getElementById('an-data').textContent);
  var TAX = raw.taxonomy || {};
  var DAY = 864e5;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function slug(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9 \-]/g, '').trim().replace(/ /g, '-');
  }
  function label(group, key) {
    var g = TAX[group] || {};
    return (g[key] && g[key].label) || key;
  }
  function arr(v) { return Array.isArray(v) ? v : (v ? [v] : []); }
  function parseDate(s) { var m = /(\d{4})-(\d{2})-(\d{2})/.exec(String(s)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
  function fmtDate(t, long) {
    return new Date(t).toLocaleDateString('en-GB', long ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' });
  }
  function weekStart(t) { var d = new Date(t).getUTCDay(); return t - ((d + 6) % 7) * DAY; }

  /* Flatten issues into items, each with its date and a link to its tile on the issue page.
     An item's own date (when the event was reported) wins over its issue's date, so catch-up
     issues that cover several weeks do not pile everything onto one day. */
  var ALL = [];
  raw.issues.forEach(function (iss) {
    var it_t = parseDate(iss.date), seen = {};
    (iss.items || []).forEach(function (it) {
      var sec = slug(it.section || '');
      seen[sec] = (seen[sec] || 0) + 1;
      var t = it.date ? parseDate(it.date) : NaN;
      if (isNaN(t)) t = it_t;
      ALL.push({
        title: it.title, conf: it.confidence || '', domain: it.domain || 'other', theatre: it.theatre || 'russia-ukraine',
        tactics: arr(it.tactics), actors: arr(it.actors), regions: arr(it.regions), systems: arr(it.systems),
        t: t, issue: iss.issue, url: iss.url + (sec ? '#' + sec + '-' + seen[sec] : '')
      });
    });
  });
  var ISSUES = raw.issues.filter(function (i) { return (i.items || []).length; });
  var NOW = ALL.reduce(function (m, i) { return Math.max(m, i.t); }, 0);
  /* Trend labels need a run of daily issues and a few items behind them, or one story flips a label */
  var MIN_ISSUES = 14, MIN_ITEMS = 3;
  var TRENDS_ON = ISSUES.length >= MIN_ISSUES;

  var tip = document.getElementById('an-tip');
  function showTip(e, html) {
    tip.innerHTML = html; tip.hidden = false;
    var x = e.clientX + 14, y = e.clientY + 14, w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > innerWidth - 8) x = e.clientX - w - 14;
    if (y + h > innerHeight - 8) y = e.clientY - h - 14;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { tip.hidden = true; }
  document.addEventListener('mousemove', function (e) {
    var el = e.target.closest && e.target.closest('[data-tip]');
    if (el) showTip(e, el.getAttribute('data-tip')); else hideTip();
  });
  /* Touch screens have no hover: a tap shows the tooltip, a tap elsewhere hides it */
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse') return;
    var el = e.target.closest && e.target.closest('[data-tip]');
    if (el) showTip(e, el.getAttribute('data-tip')); else hideTip();
  });
  addEventListener('scroll', function () { if (!tip.hidden && matchMedia('(hover: none)').matches) hideTip(); }, { passive: true });

  function count(items, key) {
    var m = {};
    items.forEach(function (i) { arr(i[key]).forEach(function (k) { m[k] = (m[k] || 0) + 1; }); });
    return m;
  }
  function sorted(m) { return Object.keys(m).sort(function (a, b) { return m[b] - m[a] || a.localeCompare(b); }); }
  function itemLink(i) {
    return '<a href="' + esc(i.url) + '">' + esc(i.title) + '</a> <span class="an-when">#' + esc(i.issue) + ' · ' + fmtDate(i.t) + '</span>';
  }
  function mix(items) {
    var c = { confirmed: 0, reported: 0, claimed: 0 };
    items.forEach(function (i) { if (c[i.conf] != null) c[i.conf]++; });
    var s = '';
    ['confirmed', 'reported', 'claimed'].forEach(function (k) { if (c[k]) s += '<span class="m-' + k + '" style="flex:' + c[k] + '"></span>'; });
    return '<div class="mixbar" data-tip="' + esc(c.confirmed + ' confirmed · ' + c.reported + ' reported · ' + c.claimed + ' claimed') + '">' + s + '</div>';
  }

  /* Weekly buckets across the window */
  function weeks(items) {
    if (!items.length) return [];
    var lo = weekStart(items.reduce(function (m, i) { return Math.min(m, i.t); }, Infinity));
    var hi = weekStart(NOW), out = [];
    for (var w = lo; w <= hi; w += 7 * DAY) out.push(w);
    return out;
  }

  function trend(key) {
    var a = 0, b = 0, ever = 0;
    ALL.forEach(function (i) {
      if (i.tactics.indexOf(key) < 0) return;
      var age = (NOW - i.t) / DAY;
      if (age < 14) a++; else if (age < 28) b++; else ever++;
    });
    if (!a && !b) return { k: 'quiet', l: 'Quiet', n: 'Nothing in the last 28 days' };
    if (a + b < MIN_ITEMS) return { k: 'quiet', l: 'Too few items', n: a + ' in the last 14 days, ' + b + ' in the 14 before: too few to call a trend' };
    if (!b) return ever ? { k: 'up', l: 'Returning', n: a + ' in the last 14 days, none in the 14 before' }
                        : { k: 'new', l: 'New', n: 'First seen in the last 14 days' };
    var note = a + ' in the last 14 days vs ' + b + ' in the 14 before';
    if (!a) return { k: 'down', l: 'Fading', n: note };
    if (a - b >= 2 && a >= b * 1.25) return { k: 'up', l: 'Rising', n: note };
    if (b - a >= 2 && a <= b * 0.75) return { k: 'down', l: 'Fading', n: note };
    return { k: 'flat', l: 'Steady', n: note };
  }

  function spark(items, wk) {
    var W = 120, H = 32, n = wk.length;
    if (n < 2) return '';
    var v = wk.map(function (w) { return items.filter(function (i) { return weekStart(i.t) === w; }).length; });
    var max = Math.max.apply(null, v) || 1;
    var pts = v.map(function (y, k) { return [4 + k * (W - 8) / (n - 1), H - 4 - y * (H - 8) / max]; });
    var d = pts.map(function (p, k) { return (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('');
    var dots = pts.map(function (p, k) {
      return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (v[k] ? 3 : 0) + '"/>' +
        '<rect x="' + (p[0] - (W - 8) / (2 * (n - 1))).toFixed(1) + '" y="0" width="' + ((W - 8) / (n - 1)).toFixed(1) + '" height="' + H +
        '" fill="transparent" data-tip="' + esc('Week of ' + fmtDate(wk[k]) + ': ' + v[k] + ' item' + (v[k] === 1 ? '' : 's')) + '"/>';
    }).join('');
    return '<svg class="an-spark" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><path d="' + d + '"/>' + dots + '</svg>';
  }

  function renderStats(items) {
    var iss = {}, sys = {};
    items.forEach(function (i) { iss[i.issue] = 1; i.systems.forEach(function (s) { sys[s] = 1; }); });
    var tact = sorted(count(items, 'tactics'));
    document.getElementById('an-stats').innerHTML =
      '<div><b>' + Object.keys(iss).length + '</b><span>issues</span></div>' +
      '<div><b>' + items.length + '</b><span>tagged items</span></div>' +
      '<div><b>' + Object.keys(sys).length + '</b><span>named systems</span></div>' +
      '<div class="an-stat-wide"><b>' + (tact[0] ? esc(label('tactics', tact[0])) : '–') + '</b><span>most reported tactical problem</span></div>';
    var bl = document.getElementById('an-baseline');
    bl.hidden = TRENDS_ON;
    bl.textContent = 'Only ' + ISSUES.length + ' issue' + (ISSUES.length === 1 ? '' : 's') +
      ' so far, so these are first signals rather than trends. Rising and fading labels appear after ' + MIN_ISSUES + ' daily issues.';
  }

  function renderTactics(items, wk) {
    var m = count(items, 'tactics'), keys = sorted(m);
    Object.keys(TAX.tactics || {}).forEach(function (k) { if (!m[k]) keys.push(k); });
    document.getElementById('an-tactics').innerHTML = keys.map(function (k) {
      var its = items.filter(function (i) { return i.tactics.indexOf(k) >= 0; });
      var tr = trend(k), def = (TAX.tactics || {})[k] || {};
      if (!its.length) {
        return '<article class="an-tac an-empty"><header><h3>' + esc(label('tactics', k)) + '</h3><span class="an-n">0</span></header>' +
          '<p class="an-desc">' + esc(def.desc || '') + '</p></article>';
      }
      var dom = count(its, 'domain'), sys = count(its, 'systems');
      var latest = its.slice().sort(function (a, b) { return b.t - a.t; }).slice(0, 3);
      return '<article class="an-tac"><header><h3>' + esc(label('tactics', k)) + '</h3><span class="an-n">' + its.length + '</span></header>' +
        '<p class="an-desc">' + esc(def.desc || '') + '</p>' +
        '<div class="an-row">' + (TRENDS_ON ? '<span class="an-trend an-' + tr.k + '" data-tip="' + esc(tr.n) + '">' + tr.l + '</span>' : '<span class="an-trend an-quiet" data-tip="' + esc('Trend labels appear once there are ' + MIN_ISSUES + ' daily issues') + '">Building baseline</span>') + spark(its, wk) + '</div>' +
        mix(its) +
        '<p class="an-sub">Technology</p><div class="an-chips">' + sorted(dom).map(function (d) { return '<span>' + esc(label('domains', d)) + ' <b>' + dom[d] + '</b></span>'; }).join('') + '</div>' +
        (Object.keys(sys).length ? '<p class="an-sub">Systems</p><div class="an-chips">' + sorted(sys).slice(0, 5).map(function (s) { return '<span>' + esc(s) + (sys[s] > 1 ? ' <b>' + sys[s] + '</b>' : '') + '</span>'; }).join('') + '</div>' : '') +
        '<p class="an-sub">Latest</p><ul class="an-items">' + latest.map(function (i) { return '<li>' + itemLink(i) + '</li>'; }).join('') + '</ul></article>';
    }).join('');
  }

  function renderHeat(items) {
    var doms = sorted(count(items, 'domain')), tacs = sorted(count(items, 'tactics'));
    var cell = {}, max = 1;
    items.forEach(function (i) { i.tactics.forEach(function (t) {
      var k = i.domain + '|' + t; cell[k] = (cell[k] || 0) + 1; max = Math.max(max, cell[k]); }); });
    var h = '<thead><tr><th></th>' + tacs.map(function (t) { return '<th scope="col"><span>' + esc(label('tactics', t)) + '</span></th>'; }).join('') + '</tr></thead><tbody>';
    doms.forEach(function (d) {
      h += '<tr><th scope="row">' + esc(label('domains', d)) + '</th>';
      tacs.forEach(function (t) {
        var n = cell[d + '|' + t] || 0, lvl = n ? Math.min(6, Math.ceil(n / max * 6)) : 0;
        h += '<td>' + (n ? '<button class="an-cell l' + lvl + '" data-d="' + esc(d) + '" data-t="' + esc(t) + '" data-tip="' +
          esc('<b>' + esc(label('domains', d)) + '</b> × <b>' + esc(label('tactics', t)) + '</b><br>' + n + ' item' + (n === 1 ? '' : 's')) + '">' + n + '</button>' : '') + '</td>';
      });
      h += '</tr>';
    });
    var tbl = document.getElementById('an-heat');
    tbl.innerHTML = h + '</tbody>';
    var drill = document.getElementById('an-drill');
    drill.hidden = true;
    tbl.onclick = function (e) {
      var b = e.target.closest('.an-cell'); if (!b) return;
      tbl.querySelectorAll('.an-cell.on').forEach(function (c) { c.classList.remove('on'); });
      b.classList.add('on');
      var d = b.dataset.d, t = b.dataset.t;
      var its = items.filter(function (i) { return i.domain === d && i.tactics.indexOf(t) >= 0; }).sort(function (a, b) { return b.t - a.t; });
      drill.hidden = false;
      drill.innerHTML = '<h3>' + esc(label('domains', d)) + ' × ' + esc(label('tactics', t)) + '</h3><ul class="an-items">' +
        its.map(function (i) { return '<li><span class="tag tag-' + esc(i.conf) + '">' + esc(i.conf) + '</span> ' + itemLink(i) + '</li>'; }).join('') + '</ul>';
    };
  }

  function renderTime(items, wk) {
    var dm = count(items, 'domain'), top = sorted(dm).slice(0, 4);
    var series = top.concat(sorted(dm).length > 4 ? ['_other'] : []);
    function sname(s) { return s === '_other' ? 'Other' : label('domains', s); }
    function bucket(i) { return top.indexOf(i.domain) >= 0 ? i.domain : '_other'; }
    var rows = wk.map(function (w) {
      var r = { w: w, total: 0 };
      series.forEach(function (s) { r[s] = 0; });
      items.forEach(function (i) { if (weekStart(i.t) === w) { r[bucket(i)]++; r.total++; } });
      return r;
    });
    document.getElementById('an-time-legend').innerHTML = series.map(function (s, k) {
      return '<span><i class="s' + (s === '_other' ? 'x' : k + 1) + '"></i>' + esc(sname(s)) + '</span>'; }).join('');
    var W = 560, H = 220, L = 28, B = 24, T = 8, max = Math.max.apply(null, rows.map(function (r) { return r.total; }).concat([1]));
    var step = max <= 5 ? 1 : Math.ceil(max / 4);
    var top_ = Math.ceil(max / step) * step, n = rows.length || 1, slot = (W - L) / n, bw = Math.min(28, slot * 0.6);
    var y = function (v) { return H - B - v * (H - B - T) / top_; };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="an-bars" role="img" aria-label="Tagged items per week by technology">';
    for (var g = 0; g <= top_; g += step) s += '<line class="an-grid" x1="' + L + '" x2="' + W + '" y1="' + y(g) + '" y2="' + y(g) + '"/><text class="an-ax" x="' + (L - 6) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + g + '</text>';
    var every = Math.ceil(n / 8);
    rows.forEach(function (r, k) {
      var x = L + k * slot + (slot - bw) / 2, base = y(0), segs = series.filter(function (sr) { return r[sr]; });
      segs.forEach(function (sr, j) {
        var h = r[sr] * (H - B - T) / top_, gap = j < segs.length - 1 ? 2 : 0, top2 = base - h;
        var cls = 's' + (sr === '_other' ? 'x' : series.indexOf(sr) + 1);
        if (j === segs.length - 1) {
          var rr = Math.min(4, h / 2, bw / 2);
          s += '<path class="' + cls + '" d="M' + x + ' ' + base + 'V' + (top2 + rr) + 'Q' + x + ' ' + top2 + ' ' + (x + rr) + ' ' + top2 + 'H' + (x + bw - rr) + 'Q' + (x + bw) + ' ' + top2 + ' ' + (x + bw) + ' ' + (top2 + rr) + 'V' + base + 'Z"/>';
        } else {
          s += '<rect class="' + cls + '" x="' + x + '" y="' + top2 + '" width="' + bw + '" height="' + Math.max(0, h - gap) + '"/>';
        }
        base = top2;
      });
      var tipHtml = '<b>Week of ' + fmtDate(r.w) + '</b><br>' + series.filter(function (sr) { return r[sr]; }).map(function (sr) { return esc(sname(sr)) + ': ' + r[sr]; }).join('<br>') + (r.total ? '' : 'No items');
      s += '<rect x="' + (L + k * slot) + '" y="' + T + '" width="' + slot + '" height="' + (H - B - T) + '" fill="transparent" data-tip="' + esc(tipHtml) + '"/>';
      if (k % every === 0) s += '<text class="an-ax" x="' + (L + k * slot + slot / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + fmtDate(r.w) + '</text>';
    });
    document.getElementById('an-time').innerHTML = s + '<line class="an-base" x1="' + L + '" x2="' + W + '" y1="' + y(0) + '" y2="' + y(0) + '"/></svg>';
    document.getElementById('an-time-table').innerHTML = '<table><thead><tr><th>Week of</th>' + series.map(function (sr) { return '<th>' + esc(sname(sr)) + '</th>'; }).join('') + '<th>Total</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td>' + fmtDate(r.w, true) + '</td>' + series.map(function (sr) { return '<td>' + r[sr] + '</td>'; }).join('') + '<td>' + r.total + '</td></tr>'; }).join('') + '</tbody></table>';
  }

  function renderActors(items) {
    var tacs = sorted(count(items, 'tactics'));
    var h = '<div class="an-legend"><span><i class="s1"></i>Ukraine</span><span><i class="s2"></i>Russia</span><span><i class="sx"></i>Others</span></div><div class="an-hbars">';
    tacs.forEach(function (t) {
      var its = items.filter(function (i) { return i.tactics.indexOf(t) >= 0; });
      var u = 0, r = 0, o = 0;
      its.forEach(function (i) { i.actors.forEach(function (a) { if (a === 'ukraine') u++; else if (a === 'russia') r++; else o++; }); });
      var tot = u + r + o || 1;
      h += '<div class="an-hrow" data-tip="' + esc('<b>' + esc(label('tactics', t)) + '</b><br>Ukraine ' + u + ' · Russia ' + r + ' · Others ' + o) + '"><span class="an-hl">' + esc(label('tactics', t)) + '</span><span class="an-split">' +
        (u ? '<i class="s1" style="flex:' + u + '"></i>' : '') + (r ? '<i class="s2" style="flex:' + r + '"></i>' : '') + (o ? '<i class="sx" style="flex:' + o + '"></i>' : '') +
        '</span><span class="an-hv">' + Math.round(u / tot * 100) + ' / ' + Math.round(r / tot * 100) + '</span></div>';
    });
    document.getElementById('an-actors').innerHTML = h + '</div><p class="an-note">Share of actor tags per problem, Ukraine / Russia, in percent. An item can name more than one actor.</p>';
  }

  function renderSystems(items) {
    var m = count(items, 'systems'), keys = sorted(m);
    if (!keys.length) { document.getElementById('an-systems').innerHTML = '<p class="an-note">No named systems in this window.</p>'; return; }
    document.getElementById('an-systems').innerHTML = '<table class="an-sys"><thead><tr><th>System</th><th>Items</th><th>Seen</th><th>Tactical problems</th></tr></thead><tbody>' +
      keys.slice(0, 15).map(function (k) {
        var its = items.filter(function (i) { return i.systems.indexOf(k) >= 0; }).sort(function (a, b) { return a.t - b.t; });
        var first = its[0].t, last = its[its.length - 1].t, tc = sorted(count(its, 'tactics'));
        return '<tr><td><b>' + esc(k) + '</b></td><td class="num">' + m[k] + '</td><td class="an-when">' + fmtDate(first) + (last !== first ? ' – ' + fmtDate(last) : '') +
          '</td><td>' + tc.slice(0, 3).map(function (t) { return esc(label('tactics', t)); }).join(', ') + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function renderRegions(items) {
    var m = count(items, 'regions');
    delete m.general;
    var keys = sorted(m), max = keys.length ? m[keys[0]] : 1;
    document.getElementById('an-regions').innerHTML = keys.length ? '<div class="an-hbars">' + keys.map(function (k) {
      return '<div class="an-hrow"><span class="an-hl">' + esc(label('regions', k)) + '</span><span class="an-bar1"><i style="width:' + (m[k] / max * 100) + '%"></i></span><span class="an-hv">' + m[k] + '</span></div>';
    }).join('') + '</div><p class="an-note">Items that are not tied to a place are left out.</p>' : '<p class="an-note">No placed items in this window.</p>';
  }

  var state = { days: 0, theatre: '' };
  function render() {
    var days = state.days, th = state.theatre;
    var items = ALL.filter(function (i) { return (!days || (NOW - i.t) / DAY < days) && (!th || i.theatre === th); });
    var wk = weeks(items);
    renderStats(items); renderTactics(items, wk); renderHeat(items); renderTime(items, wk);
    renderActors(items); renderSystems(items); renderRegions(items);
  }

  /* Only offer theatres that have items, so the bar does not fill with empty choices */
  var present = {};
  ALL.forEach(function (i) { present[i.theatre] = true; });
  document.querySelectorAll('[data-theatre]').forEach(function (b) { if (!b.dataset.theatre || present[b.dataset.theatre]) b.hidden = false; });

  document.querySelectorAll('.an-bar').forEach(function (bar) {
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      bar.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('on', c === b); });
      if ('window' in b.dataset) state.days = +b.dataset.window;
      if ('theatre' in b.dataset) state.theatre = b.dataset.theatre;
      render();
    });
  });
  render();
})();
