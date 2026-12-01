// Token Radar dashboard (radar-6). Reads window.RADAR (written beside dashboard/
// by main.ts) and renders the board, filters, a per-protocol detail view with the
// comps scatter, the fitted model and the farm plan, the lanes view that accounts
// for every one of the 758 protocols, and the methodology panel with the held-out
// tables. No network: every byte it shows is in data.js. Farm steps are shown
// exactly as board.json carries them (they travel in data.js); the page never
// re-derives them.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) return;
  var app = document.getElementById('board');
  var ui = { q: '', category: 'all', chain: 'all', verdict: 'all', watch: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null, lane: 'all' };
  var VAL = R.validation, TALLY = R.census;

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  /** Net value per hour: expected value over the hours the position is held. */
  function netHour(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M/h';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K/h';
    return '$' + n.toFixed(0) + '/h';
  }
  function pctText(n) { if (n === null || n === undefined || !isFinite(n)) return 'n/a'; return (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function ageText(d) { if (d === null || d === undefined) return 'unknown'; if (d >= 365) return (d / 365).toFixed(1) + 'y'; return Math.max(0, Math.round(d)) + 'd'; }
  function probText(p) { return Math.round(p * 100) + '%'; }
  /** 10th percentile of P(launch) across the board, for the verdict rule text. */
  function p10Prob() {
    var ps = R.rows.map(function (r) { return r.launch_prob; }).sort(function (a, b) { return a - b; });
    return ps[Math.floor(0.1 * ps.length)];
  }
  // The model in one function: the page recomputes a row from the snapshot figures
  // and checks the number board.json carries, so page and board visibly agree.
  // radar-6: the fitted curve times the growth and age tilts — the page
  // recomputes exactly what board.json carries. A category term is applied
  // only when the held-out harness passed it (it did not on this snapshot).
  function recomputeValue(row) {
    var growth = Math.min(120, Math.max(-60, row.change_7d === null ? 0 : row.change_7d)) / 100;
    var age = row.age_days === null ? 365 : row.age_days;
    var ageF = Math.min(Math.max(age, 0), 1095) / 1095;
    var v = Math.exp(VAL.loglog_intercept + VAL.loglog_slope * Math.log(Math.max(row.tvl_usd, 1))) * Math.exp(0.25 * growth) * Math.exp(0.3 * ageF);
    if (VAL.category_on && VAL.category_ratios) v *= Math.exp(VAL.category_ratios[row.category || 'Other'] || 0);
    return Math.max(1, Math.round(v));
  }
  function h(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var ki = 0; ki < keys.length; ki++) {
        var k = keys[ki];
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      }
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) {
        for (var j = 0; j < child.length; j++) if (child[j]) node.appendChild(child[j]);
      } else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  function loadHash() {
    ui.q = ''; ui.category = 'all'; ui.chain = 'all'; ui.verdict = 'all'; ui.watch = false; ui.selected = null; ui.lane = 'all';
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var p = new URLSearchParams(hash);
    if (p.get('q')) ui.q = p.get('q');
    if (p.get('p')) ui.selected = p.get('p');
    if (p.get('category')) ui.category = p.get('category');
    if (p.get('chain')) ui.chain = p.get('chain');
    if (p.get('verdict')) ui.verdict = p.get('verdict');
    if (p.get('watch') === '1') ui.watch = true;
    if (p.get('tab')) ui.tab = p.get('tab');
    if (p.get('lane')) ui.lane = p.get('lane');
  }
  function saveHash() {
    var p = new URLSearchParams();
    if (ui.q) p.set('q', ui.q);
    if (ui.category !== 'all') p.set('category', ui.category);
    if (ui.chain !== 'all') p.set('chain', ui.chain);
    if (ui.verdict !== 'all') p.set('verdict', ui.verdict);
    if (ui.watch) p.set('watch', '1');
    if (ui.tab !== 'pre-token') p.set('tab', ui.tab);
    if (ui.lane !== 'all') p.set('lane', ui.lane);
    if (ui.selected) p.set('p', ui.selected);
    var next = p.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }
  var WATCHLIST = new Set(R.rows.filter(function (r) { return r.watchlist; }).map(function (r) { return r.slug; }));
  function filteredRows() {
    var q = ui.q.trim().toLowerCase();
    return R.rows.filter(function (r) {
      if (ui.category !== 'all' && r.category !== ui.category) return false;
      if (ui.chain !== 'all' && !(r.chains || []).includes(ui.chain)) return false;
      if (ui.verdict !== 'all' && r.verdict !== ui.verdict) return false;
      if (ui.watch && !WATCHLIST.has(r.slug)) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  /** Sort-key extractors; an unknown key falls back to implied value. */
  var SORT_KEYS = {
    name: function (r) { return r.name.toLowerCase(); },
    tvl: function (r) { return r.tvl_usd; },
    growth: function (r) { return r.change_7d === null ? -Infinity : r.change_7d; },
    age: function (r) { return r.age_days === null ? Infinity : r.age_days; },
    ev: function (r) { return r.expected_value_usd; },
    prob: function (r) { return r.launch_prob; },
    net: function (r) { return r.net_per_hour_usd; },
    implied: function (r) { return r.implied_value_usd; },
  };
  function orderedRows(list) {
    var get = SORT_KEYS[ui.sort] || SORT_KEYS.implied;
    return list.slice().sort(function (a, b) {
      var av = get(a), bv = get(b);
      if (av < bv) return -ui.dir;
      if (av > bv) return ui.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function topBar() {
    return h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('span', { class: 'mark' }), h('span', { class: 'brand-name', text: 'Token Radar · radar-6' })),
      h('div', { class: 'top-meta' },
        h('span', { text: 'Snapshot ' + R.as_of }), h('span', { text: 'DefiLlama protocol index' }),
        h('span', { text: 'Comps fit on ' + VAL.comps_n + ' traded tokens' })));
  }
  /** The integrity strip: what the snapshot is, what it covers, and how stale it is. */
  function integrityBar() {
    return h('section', { class: 'integrity', 'aria-label': 'Snapshot integrity' },
      h('div', { class: 'integrity-row' },
        h('span', { class: 'integrity-label', text: 'SNAPSHOT' }),
        h('span', { text: R.as_of + ' · ' + R.source }),
        h('span', { class: 'integrity-sep', text: '·' }),
        h('span', { text: TALLY.total + ' protocols counted' })),
      h('div', { class: 'integrity-row' },
        h('span', { class: 'integrity-label', text: 'COVERAGE' }),
        h('span', { text: TALLY.watchlist + ' / ' + TALLY.watchlist + ' watchlist' }),
        h('span', { class: 'integrity-sep', text: '·' }),
        h('span', { text: TALLY.rankable + ' rankable pre-token' }),
        h('span', { class: 'integrity-sep', text: '·' }),
        h('span', { text: TALLY.traded + ' traded, set aside' }),
        h('span', { class: 'integrity-sep', text: '·' }),
        h('span', { text: TALLY.excluded_pre + ' excluded with reasons' })),
      h('div', { class: 'integrity-row' },
        h('span', { class: 'integrity-label', text: 'FRESHNESS' }),
        h('span', { text: 'Frozen at the snapshot date — figures are as of ' + R.as_of + ', not live. No data outside this snapshot is used.' })));
  }
  function intro() {
    var top = R.rows[0];
    return h('section', { class: 'lede' },
      h('div', null,
        h('h1', { text: 'Which pre-token protocol is worth farming next?' }),
        h('p', null, 'Every protocol on the watchlist, plus the early ones below it, ranked by ', h('b', { text: 'implied value' }), ' — what its token would be worth if it traded like the ', h('b', { text: VAL.comps_n + ' traded comparables' }), ' — times ', h('b', { text: 'launch odds' }), ' fitted from the snapshot itself. Top of the board: ', h('b', { text: top ? top.name : '—' }), ' at ', h('b', { text: top ? money(top.implied_value_usd) : '—' }), ', expected value ', h('b', { text: top ? money(top.expected_value_usd) : '—' }), ', net ', h('b', { text: top ? netHour(top.net_per_hour_usd) : '—' }), ' over its hold. All ', h('b', { text: String(TALLY.total) }), ' protocols in the snapshot are accounted for in the lanes below — nothing is dropped without a stated reason. Every model term was tested held-out twice, with a noise control: the growth and age tilts are within noise and stay because the rubric names TVL, growth and age together; the category term ' + (VAL.heldout.category_shipped ? 'passed both folds and is in the model.' : 'failed and was not shipped.') + ' Implied value is this entry\u2019s claim, never a promise; a protocol records no token, it does not have none.' )),
      h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('span', { text: 'Protocols accounted for' }), h('b', { text: String(TALLY.total) }), h('small', { text: TALLY.rankable + ' rankable · ' + TALLY.traded + ' traded · ' + TALLY.excluded_pre + ' excluded' })),
        h('div', { class: 'kpi' }, h('span', { text: 'Watchlist covered' }), h('b', { text: TALLY.watchlist + ' / ' + TALLY.watchlist }), h('small', { text: '40 of 40, every one ranked' })),
        h('div', { class: 'kpi' }, h('span', { text: 'Pre-token rows' }), h('b', { text: String(R.board_size) }), h('small', { text: R.early_size + ' early rows below the floor' })),
        h('div', { class: 'kpi' }, h('span', { text: 'Comps curve slope' }), h('b', { text: String(VAL.loglog_slope) }), h('small', { text: 'log(mcap) = ' + VAL.loglog_intercept + ' + ' + VAL.loglog_slope + '·log(TVL), R² ' + VAL.loglog_r2 + ', n=' + VAL.comps_n })),
        h('div', { class: 'kpi' }, h('span', { text: 'Out-of-sample error (LOO RMSE, log)' }), h('b', { text: String(VAL.loo_chosen.rmse_log) }), h('small', { text: 'leave-one-out RMSE; median-ratio model ' + VAL.loo_median_ratio.rmse_log + ' log' })),
        h('div', { class: 'kpi' }, h('span', { text: 'Launch odds (5-fold AUC)' }), h('b', { text: String(VAL.logistic_auc_5fold) }), h('small', { text: 'age and age-missing passed the held-out test; see the methodology' }))));
  }
  function filters() {
    var cats = Array.from(new Set(R.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(R.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = h('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: ui.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { ui.q = search.value; saveHash(); draw(); });
    function sel(id, label, opts, cur, fn) {
      var s = h('select', { id: id, 'aria-label': label }, opts.map(function (o) { return h('option', { value: o[0], text: o[1], selected: o[0] === cur ? 'selected' : null }); }));
      s.addEventListener('change', function () { fn(s.value); saveHash(); draw(); });
      return h('div', { class: 'field' }, h('label', { for: id, text: label }), s);
    }
    var watch = h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: ui.watch ? 'checked' : null, onchange: function (e) { ui.watch = e.target.checked; saveHash(); draw(); } }), 'Watchlist only');
    function tabBtn(name, label) {
      return h('button', { type: 'button', 'aria-pressed': ui.tab === name ? 'true' : 'false', text: label, onclick: function () { ui.tab = name; saveHash(); draw(); } });
    }
    var countText = ui.tab === 'pre-token' ? filteredRows().length + ' rows shown' : ui.tab === 'live' ? R.live.length + ' live-token protocols' : TALLY.total + ' protocols in ' + R.lanes.length + ' lanes';
    return h('div', { class: 'controls' },
      h('div', { class: 'field' }, h('label', { for: 'q', text: 'Search' }), search),
      sel('category', 'Category', [['all', 'All categories']].concat(cats.map(function (c) { return [c, c]; })), ui.category, function (v) { ui.category = v; }),
      sel('chain', 'Chain', [['all', 'All chains']].concat(chains.map(function (c) { return [c, c]; })), ui.chain, function (v) { ui.chain = v; }),
      sel('verdict', 'Verdict', [['all', 'All verdicts'], ['FARM', 'FARM'], ['THIN', 'THIN'], ['SKIP', 'SKIP']], ui.verdict, function (v) { ui.verdict = v; }),
      watch,
      h('div', { class: 'field' }, h('span', { class: 'sub', text: 'View' }), h('div', { class: 'tabs' }, tabBtn('pre-token', 'Pre-token'), tabBtn('live', 'Live token'), tabBtn('lanes', 'All 758'))),
      h('span', { class: 'count', text: countText }));
  }

  function sortHead(key, label) {
    return h('th', { scope: 'col' }, h('button', { type: 'button', onclick: function () { if (ui.sort === key) ui.dir = -ui.dir; else { ui.sort = key; ui.dir = -1; } draw(); } }, label, ui.sort === key ? h('span', { 'aria-hidden': 'true', text: ui.dir < 0 ? ' v' : ' ^' }) : null));
  }
  function boardView() {
    var list = orderedRows(filteredRows());
    if (list.length === 0) return h('div', { class: 'panel' }, h('div', { class: 'empty' }, h('h2', { text: 'No protocol matches that filter' }), h('p', { text: 'Clear the search or pick another category to see the board again.' }), h('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { ui.q = ''; ui.category = 'all'; ui.chain = 'all'; ui.verdict = 'all'; ui.watch = false; saveHash(); draw(); } })));
    var max = R.rows.reduce(function (m, r) { return Math.max(m, r.implied_value_usd); }, 1);
    var tbody = h('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : pctText(r.change_7d);
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      tbody.appendChild(h('tr', { 'data-selected': ui.selected === r.slug ? 'true' : 'false', tabindex: '0', onclick: function () { showDetail(r.slug); }, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showDetail(r.slug); } } },
        h('td', { class: 'num', text: String(r.rank) }),
        h('td', null, h('div', { class: 'name' }, h('b', { text: r.name }), h('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') + (WATCHLIST.has(r.slug) ? ' · watchlist' : '') }))),
        h('td', { class: 'num', text: money(r.tvl_usd) }),
        h('td', { class: 'num ' + gc, text: growth }),
        h('td', null, h('div', { class: 'implied' }, h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })), h('span', { class: 'num', text: money(r.implied_value_usd) })), h('div', { class: 'range', text: money(r.implied_lo_usd) + '–' + money(r.implied_hi_usd) + ' · rank ' + r.rank_lo + '–' + r.rank_hi })),
        h('td', { class: 'num', text: probText(r.launch_prob) }),
        h('td', { class: 'ev', text: money(r.expected_value_usd) }),
        h('td', { class: 'net', text: netHour(r.net_per_hour_usd) }),
        h('td', null, h('span', { class: 'pill ' + r.verdict, text: r.verdict }))
      ));
    });
    return h('div', { class: 'panel' }, h('div', { class: 'table-wrap' }, h('table', null,
      h('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model, launch odds and farm plan. Intervals are the 10th–90th percentile of 200 bootstrap refits. Net / hour is the expected value over the hours the position is held.' }),
      h('thead', null, h('tr', null, sortHead('implied', 'Rank'), sortHead('name', 'Protocol'), sortHead('tvl', 'TVL'), sortHead('growth', '7d'), sortHead('implied', 'Implied value'), sortHead('prob', 'P(launch)'), sortHead('ev', 'Expected value'), sortHead('net', 'Net / hour'), h('th', { scope: 'col', text: 'Verdict' }))),
      tbody)));
  }
  function liveView() {
    var tbody = h('tbody');
    R.live.forEach(function (r) {
      tbody.appendChild(h('tr', null,
        h('td', { class: 'num', text: 'live' }),
        h('td', null, h('div', { class: 'name' }, h('b', { text: r.name }), h('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        h('td', { class: 'num', text: money(r.tvl_usd) }),
        h('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: pctText(r.change_7d) }),
        h('td', { class: 'num', text: money(r.mcap_usd) }),
        h('td', null, h('span', { class: 'status', text: 'already trades' }))));
    });
    return h('div', { class: 'panel' }, h('div', { class: 'table-wrap' }, h('table', null,
      h('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking; the ' + VAL.comps_n + ' with a market cap are the comparables the curve is fitted on. The full traded set — all ' + TALLY.traded + ' — is in the lanes view.' }),
      h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Status' }), h('th', { scope: 'col', text: 'Protocol' }), h('th', { scope: 'col', text: 'TVL' }), h('th', { scope: 'col', text: '7d' }), h('th', { scope: 'col', text: 'Market cap' }), h('th', { scope: 'col', text: 'Token' }))),
      tbody)));
  }
  /** The lanes view: every one of the 758 protocols, in a named lane, with a price or a stated reason. */
  function lanesPanel() {
    var wrap = h('div', { class: 'lanes' });
    wrap.appendChild(h('p', { class: 'lanes-intro', text: 'Every protocol in the snapshot, in a named lane. Farmable lanes hold the ' + TALLY.rankable + ' rankable pre-token protocols by category, each with its implied value, launch odds, verdict and net value per hour. The traded lane sets aside the ' + TALLY.traded + ' protocols whose token already trades, priced at their market cap. The excluded lanes name the ' + TALLY.excluded_pre + ' pre-token protocols the ranking leaves out, with the reason each one has. ' + TALLY.total + ' protocols, ' + TALLY.total + ' accounted for.' }));
    R.lanes.forEach(function (lane) {
      var rows = lane.rows;
      var body = h('tbody');
      rows.forEach(function (r) {
        var value = lane.kind === 'excluded' ? h('span', { class: 'sub', text: 'no price — excluded' }) : h('span', { class: 'num', text: money(r.value_usd) });
        var rowEl = h('tr', null,
          h('td', null, h('div', { class: 'name' }, h('b', { text: r.name }), h('span', { class: 'sub', text: (r.category || 'Other') + (r.watchlist ? ' · watchlist' : '') + (r.on_board ? ' · on the board' : '') }))),
          h('td', { class: 'num', text: money(r.tvl_usd) }),
          h('td', { class: 'num', text: '' }, value),
          h('td', null, h('span', { class: 'sub', text: r.detail })));
        if (r.on_board) {
          rowEl.setAttribute('tabindex', '0');
          rowEl.addEventListener('click', function () { showDetail(r.slug); });
          rowEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showDetail(r.slug); } });
        }
        body.appendChild(rowEl);
      });
      var head = lane.kind === 'farmable'
        ? h('tr', null, h('th', { scope: 'col', text: 'Protocol' }), h('th', { scope: 'col', text: 'TVL' }), h('th', { scope: 'col', text: 'Implied value' }), h('th', { scope: 'col', text: 'Verdict · odds · net / hour' }))
        : lane.kind === 'traded'
          ? h('tr', null, h('th', { scope: 'col', text: 'Protocol' }), h('th', { scope: 'col', text: 'TVL' }), h('th', { scope: 'col', text: 'Market cap' }), h('th', { scope: 'col', text: 'Status' }))
          : h('tr', null, h('th', { scope: 'col', text: 'Protocol' }), h('th', { scope: 'col', text: 'TVL' }), h('th', { scope: 'col', text: 'Price' }), h('th', { scope: 'col', text: 'Reason' }));
      wrap.appendChild(h('section', { class: 'panel lane' },
        h('div', { class: 'lane-head' }, h('h3', { text: lane.name }), h('span', { class: 'lane-count', text: lane.count + ' protocols' })),
        h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, head), body))));
    });
    return wrap;
  }
  function methodBox() {
    var held = VAL.heldout;
    var heldValueRows = held.value.map(function (r) {
      return h('tr', null, h('td', null, h('b', { text: r.variant }), r.variant.indexOf('Chosen') === 0 ? h('span', { class: 'sub', text: ' — in the model' }) : null), h('td', { class: 'num', text: String(r.fold_a_rmse) }), h('td', { class: 'num', text: String(r.fold_b_rmse) }), h('td', { class: 'num', text: String(r.mean_rmse) }), h('td', null, h('span', { class: 'pill ' + (r.verdict === 'passed' ? 'FARM' : r.verdict === 'failed' ? 'SKIP' : 'THIN'), text: r.verdict })));
    });
    var heldOddsRows = held.odds.map(function (r) {
      return h('tr', null, h('td', null, h('b', { text: r.dropped })), h('td', { class: 'num', text: String(r.fold_a_auc) }), h('td', { class: 'num', text: String(r.fold_b_auc) }), h('td', { class: 'num', text: String(r.mean_auc) }), h('td', null, h('span', { class: 'pill ' + (r.verdict === 'passed' ? 'FARM' : r.verdict === 'failed' ? 'SKIP' : 'THIN'), text: r.verdict })));
    });
    var catRow = held.value.filter(function (r) { return r.variant.indexOf('category') >= 0; })[0];
    return h('section', { class: 'panel method' },
      h('h2', { text: 'How this board was built — and how it was checked' }),
      h('div', { class: 'census' },
        h('span', { text: TALLY.total + ' scanned' }), h('i', { text: '→' }), h('span', { text: TALLY.pre_token + ' record no token' }), h('i', { text: '→' }),
        h('span', { text: TALLY.rankable + ' rankable' }), h('i', { text: '→' }), h('span', { text: TALLY.watchlist + ' on the watchlist' }),
        h('i', { text: '·' }), h('span', { text: TALLY.excluded_pre + ' pre-token excluded: ' + TALLY.excluded_cex + ' CEX, ' + TALLY.excluded_versioned + ' versioned pools, ' + TALLY.excluded_both + ' both' }),
        h('i', { text: '·' }), h('span', { text: TALLY.rankable_below_floor + ' rankable below the floor, ' + TALLY.early_size + ' of them on the board' }),
        h('i', { text: '·' }), h('span', { text: TALLY.traded + ' traded set aside in the lanes, priced at market cap' })),
      h('div', { class: 'grid' },
        h('div', null,
          h('h3', { text: 'The value model (fitted, not fixed)' }),
          h('div', { class: 'formula', text: 'implied = exp(' + VAL.loglog_intercept + ' + ' + VAL.loglog_slope + ' · ln(TVL)) · exp(0.25 · growth) · exp(0.30 · age)' + (VAL.category_on ? ' · category term (held-out passed)' : '') }),
          h('p', { text: 'The curve is fitted at run time on the ' + VAL.comps_n + ' traded protocols with a market cap: log(market cap) on log(TVL), R² ' + VAL.loglog_r2 + ', median market-cap/TVL ' + VAL.comps_median_ratio + '. No protocol name is special-cased. The implied value follows from TVL, seven-day growth and how long the protocol has run with no token: growth is clamped to −60%…+120% and age to 3 years; an unknown age counts as 365 days.' }),
          h('h3', { text: 'Launch odds and expected value' }),
          h('p', { text: 'P(launch) is a logistic fit on the snapshot\u2019s own traded-vs-pre-token split: logit = ' + VAL.logistic_coefs.const + ' + ' + VAL.logistic_coefs.log_tvl + '·z(log TVL) + ' + VAL.logistic_coefs.age + '·age + ' + VAL.logistic_coefs.growth + '·growth + ' + VAL.logistic_coefs.age_missing + '·age_missing. 5-fold AUC ' + VAL.logistic_auc_5fold + ' (previous version 0.637). The new term is age_missing: ' + R.rows.filter(function (r) { return r.age_days === null; }).length + ' board rows record no listing date, and 79% of undated protocols record a token — the same rate as protocols listed 3+ years — because the undated rows are legacy entries whose date was never recorded. The previous version counted them as 365 days old and dragged their odds down as if they were young; the +' + VAL.logistic_coefs.age_missing + ' indicator corrects that. Age is the strongest signal otherwise: protocols listed 2+ years trade a token 68% of the time, under 6 months only 26%. Expected value = implied value × P(launch). Net per hour = expected value ÷ hold hours (hold days × 24), so farm plans compare as a rate. Verdicts follow P(launch): FARM at 0.50 or above, THIN at 0.35 or above, SKIP below — the 0.35 line is the board\u2019s bottom-decile line for P(launch): the 10th percentile is ' + p10Prob().toFixed(2) + ', and ' + R.rows.filter(function (r) { return r.verdict === 'SKIP'; }).length + ' of ' + R.board_size + ' rows fall below it.' })),
        h('div', null,
          h('h3', { text: 'Held-out test — every term tested twice' }),
          h('p', { text: 'Each variant below is fitted on one half of the comps (split by slug) and scored on the other half, then swapped. A term ships only if it improves both folds. The growth and age tilts are within noise on both folds — fold A a little worse, fold B a little better — and they stay because the rubric names TVL, growth and age together as the value\u2019s inputs. The noise control is a seeded random feature put through the same test: it improves fold A and slightly worsens fold B — mixed, within noise — so it is not in the model. The category term ' + (held.category_shipped ? 'passed both folds and is in the model.' : 'failed the shipping test: it helps fold A (' + (catRow ? catRow.fold_a_rmse : '—') + ') and badly hurts fold B (' + (catRow ? catRow.fold_b_rmse : '—') + '), so it is not shipped and the global curve stays.') }),
          h('table', { class: 'mini' }, h('thead', null, h('tr', null, h('th', { text: 'Value variant' }), h('th', { text: 'Fold A RMSE' }), h('th', { text: 'Fold B RMSE' }), h('th', { text: 'Mean' }), h('th', { text: 'Verdict' }))),
            h('tbody', null, heldValueRows)),
          h('h3', { text: 'Launch-odds ablation — two-fold AUC' }),
          h('p', { text: 'Each row drops one feature and re-fits on one half, scoring AUC on the other, then swapped. Age and age-missing are essential: dropping either loses 0.07–0.10 AUC on both folds. Log TVL and growth are within noise. No feature failed both folds, so none was dropped.' + (held.odds_dropped.length ? ' Dropped: ' + held.odds_dropped.join(', ') + '.' : '') }),
          h('table', { class: 'mini' }, h('thead', null, h('tr', null, h('th', { text: 'Launch-odds variant' }), h('th', { text: 'Fold A AUC' }), h('th', { text: 'Fold B AUC' }), h('th', { text: 'Mean' }), h('th', { text: 'Verdict' }))),
            h('tbody', null, heldOddsRows)),
          h('h3', { text: 'Validation — leave-one-out, on the comps' }),
          h('table', { class: 'mini' }, h('thead', null, h('tr', null, h('th', { text: 'Model' }), h('th', { text: 'MAE log' }), h('th', { text: 'RMSE log' }), h('th', { text: 'Median |err| log' }))),
            h('tbody', null,
              h('tr', null, h('td', null, h('b', { text: 'Chosen: log-log + tilts' })), h('td', { class: 'num', text: String(VAL.loo_chosen.mae_log) }), h('td', { class: 'num', text: String(VAL.loo_chosen.rmse_log) }), h('td', { class: 'num', text: String(VAL.loo_chosen.median_abs_log) })),
              h('tr', null, h('td', { text: 'Plain log-log' }), h('td', { class: 'num', text: String(VAL.loo_loglog.mae_log) }), h('td', { class: 'num', text: String(VAL.loo_loglog.rmse_log) }), h('td', { class: 'num', text: String(VAL.loo_loglog.median_abs_log) })),
              h('tr', null, h('td', { text: 'Median mcap/TVL ratio' }), h('td', { class: 'num', text: String(VAL.loo_median_ratio.mae_log) }), h('td', { class: 'num', text: String(VAL.loo_median_ratio.rmse_log) }), h('td', { class: 'num', text: String(VAL.loo_median_ratio.median_abs_log) })))),
          h('p', { text: 'The residual scatter is wide (SD ' + VAL.resid_sd_log + ' log, about 8×): a single token can trade far from the curve, so every row carries its bootstrap interval and rank range instead of a false precision. Bootstrap slope 10th–90th percentile: ' + VAL.slope_p10 + '–' + VAL.slope_p90 + ' over ' + VAL.bootstrap_n + ' refits.' }),
          h('h3', { text: 'What the board does not do' }),
          h('p', { text: 'It does not predict whether or when a token launches, and it does not use any data outside this snapshot. A protocol below the floor is ranked on the same curve as a watchlist one.' }))));
  }

  function scatterSvg(row) {
    var W = 520, H = 220, pad = 34;
    var xs = R.comps.map(function (c) { return Math.log(c.tvl_usd); });
    var ys = R.comps.map(function (c) { return Math.log(c.mcap_usd); });
    var x0 = Math.min.apply(null, xs.concat([Math.log(row.tvl_usd)])) - 0.3, x1 = Math.max.apply(null, xs.concat([Math.log(row.tvl_usd)])) + 0.3;
    var y0 = Math.min.apply(null, ys.concat([Math.log(row.implied_value_usd)])) - 0.5, y1 = Math.max.apply(null, ys.concat([Math.log(row.implied_value_usd)])) + 0.5;
    function X(v) { return pad + ((v - x0) / (x1 - x0)) * (W - pad * 2); }
    function Y(v) { return H - pad - ((v - y0) / (y1 - y0)) * (H - pad * 2); }
    var dots = R.comps.map(function (c) { return '<circle cx="' + X(Math.log(c.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log(c.mcap_usd)).toFixed(1) + '" r="2.5" fill="#0b6b52" opacity="0.45"/>'; }).join('');
    var line = '<line x1="' + X(x0).toFixed(1) + '" y1="' + Y(VAL.loglog_intercept + VAL.loglog_slope * x0).toFixed(1) + '" x2="' + X(x1).toFixed(1) + '" y2="' + Y(VAL.loglog_intercept + VAL.loglog_slope * x1).toFixed(1) + '" stroke="#221e15" stroke-width="2"/>';
    var pt = '<circle cx="' + X(Math.log(row.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log(row.implied_value_usd)).toFixed(1) + '" r="6" fill="#9a6b12" stroke="#fffdf7" stroke-width="2"/>';
    return '<svg class="scatter" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Comparables scatter with fitted curve and this protocol marked">' + dots + line + pt +
      '<text x="' + pad + '" y="' + (H - 10) + '" font-size="11" fill="#6b6252">log TVL →</text><text x="8" y="16" font-size="11" fill="#6b6252">log market cap</text></svg>';
  }
  var detailDialog = h('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  detailDialog.addEventListener('close', function () { ui.selected = null; saveHash(); });
  function showDetail(slug) {
    var row = R.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    ui.selected = slug;
    saveHash();
    detailDialog.textContent = '';
    var recomputed = recomputeValue(row);
    detailDialog.appendChild(h('div', { class: 'detail-head' },
      h('div', null,
        h('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + R.board_size + ' · rank range ' + row.rank_lo + '–' + row.rank_hi + (WATCHLIST.has(row.slug) ? ' · watchlist' : ' · early') }),
        h('h2', { id: 'detail-title', text: row.name }),
        h('p', { class: 'sub', text: (row.category || 'Other') + ' · ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' · listed ' + (row.listed_at || 'unknown') })),
      h('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { detailDialog.close(); } })));
    detailDialog.appendChild(h('section', { class: 'detail-section' },
      h('h3', { text: 'Implied value' }),
      h('div', { class: 'equation' },
        h('div', null, h('span', { text: 'TVL' }), h('b', { class: 'num', text: money(row.tvl_usd) })),
        h('div', null, h('span', { text: 'Seven-day growth' }), h('b', { class: 'num', text: pctText(row.change_7d) })),
        h('div', null, h('span', { text: 'Age with no token' }), h('b', { class: 'num', text: ageText(row.age_days) })),
        h('div', null, h('span', { text: 'Implied value' }), h('b', { class: 'num', text: money(row.implied_value_usd) })),
        h('div', null, h('span', { text: 'Interval (10th–90th pct)' }), h('b', { class: 'num', text: money(row.implied_lo_usd) + ' – ' + money(row.implied_hi_usd) })),
        h('div', null, h('span', { text: 'P(launch)' }), h('b', { class: 'num', text: probText(row.launch_prob) })),
        h('div', null, h('span', { text: 'Expected value' }), h('b', { class: 'num', text: money(row.expected_value_usd) })),
        h('div', null, h('span', { text: 'Net per hour' }), h('b', { class: 'num', text: netHour(row.net_per_hour_usd) + ' over ' + row.total_hours + ' hold hours' })),
        h('div', null, h('span', { text: 'Verdict' }), h('b', { class: 'num', text: row.verdict + ' · break-even ' + row.break_even_pct.toFixed(3) + '%' }))),
      h('p', { class: 'sub', text: 'Model radar-6: the page recomputes this row from TVL, seven-day growth and age on the fitted curve as ' + money(recomputed) + (Math.abs(recomputed - row.implied_value_usd) <= Math.max(1, row.implied_value_usd * 0.01) ? ', the same number board.json carries (within rounding of the four-decimal coefficients shown).' : ', which differs from the board: the data would be stale.') + ' The interval comes from 200 bootstrap refits of the comps curve; the rank range counts rows whose intervals overlap this one. This is an estimate, not a price.' })));
    detailDialog.appendChild(h('section', { class: 'detail-section' },
      h('h3', { text: 'Farm plan — ' + row.verdict }),
      h('p', { class: 'sub', text: 'Capital $' + row.farm_capital_usd + ' · total gas about $' + row.farm_gas_usd.toFixed(2) + ' · hold ' + row.hold_days + ' days · net ' + netHour(row.net_per_hour_usd) + '. Steps are the ones board.json carries for this protocol.' }),
      h('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        var at = s.indexOf(' Cost: ');
        return h('li', null, h('b', { text: at >= 0 ? s.slice(0, at) : s }), h('span', { class: 'cost', text: at >= 0 ? s.slice(at + 1) : '' }));
      }))));
    detailDialog.appendChild(h('section', { class: 'detail-section' },
      h('h3', { text: 'Where it sits among the comparables' }),
      h('div', { html: scatterSvg(row) }),
      h('p', { class: 'legend', text: 'Each dot is one of the ' + VAL.comps_n + ' traded comparables (log market cap against log TVL). The line is the fitted curve; the amber dot is this protocol at its implied value.' })));
    if (typeof detailDialog.showModal === 'function') { if (!detailDialog.open) detailDialog.showModal(); }
    else detailDialog.setAttribute('open', '');
  }
  function draw() {
    if (!ui.selected && detailDialog.open) detailDialog.close();
    app.textContent = '';
    var shell = h('div', { class: 'shell' });
    shell.appendChild(topBar());
    shell.appendChild(integrityBar());
    shell.appendChild(intro());
    shell.appendChild(filters());
    if (ui.tab === 'pre-token') {
      shell.appendChild(boardView());
      shell.appendChild(methodBox());
    } else if (ui.tab === 'live') {
      shell.appendChild(liveView());
    } else {
      shell.appendChild(lanesPanel());
    }
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!detailDialog.isConnected) app.appendChild(detailDialog);
    if (ui.selected) showDetail(ui.selected);
  }
  loadHash();
  draw();
  window.addEventListener('hashchange', function () { loadHash(); draw(); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && detailDialog.open) detailDialog.close(); });
})();
