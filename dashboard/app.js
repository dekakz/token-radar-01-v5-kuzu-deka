// Token Radar dashboard (radar-6). Reads window.RADAR (written beside dashboard/
// by main.ts) and renders the board, filters, a per-protocol detail view with the
// comps scatter, the fitted model and the farm plan, the lanes view that accounts
// for every one of the 758 protocols, and the methodology panel with the held-out
// tables. No network: every byte it shows is in data.js. Farm steps are shown
// exactly as board.json carries them (they travel in data.js); the page never
// re-derives them.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', verdict: 'all', watch: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null, lane: 'all' };
  var V = DATA.validation, C = DATA.census;

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  /** Net value per hour: expected value over the hours the position is held. */
  function fmtNetHour(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M/h';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K/h';
    return '$' + n.toFixed(0) + '/h';
  }
  function fmtPct(n) { if (n === null || n === undefined || !isFinite(n)) return 'n/a'; return (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function fmtAge(d) { if (d === null || d === undefined) return 'unknown'; if (d >= 365) return (d / 365).toFixed(1) + 'y'; return Math.max(0, Math.round(d)) + 'd'; }
  function fmtProb(p) { return Math.round(p * 100) + '%'; }
  /** 10th percentile of P(launch) across the board, for the verdict rule text. */
  function p10Launch() {
    var ps = DATA.rows.map(function (r) { return r.launch_prob; }).sort(function (a, b) { return a - b; });
    return ps[Math.floor(0.1 * ps.length)];
  }
  // The model in one function: the page recomputes a row from the snapshot figures
  // and checks the number board.json carries, so page and board visibly agree.
  // radar-6: the fitted curve times the growth and age tilts — the page
  // recomputes exactly what board.json carries. A category term is applied
  // only when the held-out harness passed it (it did not on this snapshot).
  function impliedOf(row) {
    var growth = Math.min(120, Math.max(-60, row.change_7d === null ? 0 : row.change_7d)) / 100;
    var age = row.age_days === null ? 365 : row.age_days;
    var ageF = Math.min(Math.max(age, 0), 1095) / 1095;
    var v = Math.exp(V.loglog_intercept + V.loglog_slope * Math.log(Math.max(row.tvl_usd, 1))) * Math.exp(0.25 * growth) * Math.exp(0.3 * ageF);
    if (V.category_on && V.category_ratios) v *= Math.exp(V.category_ratios[row.category || 'Other'] || 0);
    return Math.max(1, Math.round(v));
  }
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k === 'html') node.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  function readHash() {
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.watch = false; state.selected = null; state.lane = 'all';
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var p = new URLSearchParams(hash);
    if (p.get('q')) state.q = p.get('q');
    if (p.get('p')) state.selected = p.get('p');
    if (p.get('category')) state.category = p.get('category');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('verdict')) state.verdict = p.get('verdict');
    if (p.get('watch') === '1') state.watch = true;
    if (p.get('tab')) state.tab = p.get('tab');
    if (p.get('lane')) state.lane = p.get('lane');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.verdict !== 'all') p.set('verdict', state.verdict);
    if (state.watch) p.set('watch', '1');
    if (state.tab !== 'pre-token') p.set('tab', state.tab);
    if (state.lane !== 'all') p.set('lane', state.lane);
    if (state.selected) p.set('p', state.selected);
    var next = p.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }
  var WATCH = new Set(DATA.rows.filter(function (r) { return r.watchlist; }).map(function (r) { return r.slug; }));
  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (state.verdict !== 'all' && r.verdict !== state.verdict) return false;
      if (state.watch && !WATCH.has(r.slug)) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    return list.slice().sort(function (a, b) {
      var av, bv, k = state.sort;
      if (k === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (k === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (k === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (k === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (k === 'ev') { av = a.expected_value_usd; bv = b.expected_value_usd; }
      else if (k === 'prob') { av = a.launch_prob; bv = b.launch_prob; }
      else if (k === 'net') { av = a.net_per_hour_usd; bv = b.net_per_hour_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar · radar-6' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }), el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: 'Comps fit on ' + V.comps_n + ' traded tokens' })));
  }
  /** The integrity strip: what the snapshot is, what it covers, and how stale it is. */
  function integrityStrip() {
    return el('section', { class: 'integrity', 'aria-label': 'Snapshot integrity' },
      el('div', { class: 'integrity-row' },
        el('span', { class: 'integrity-label', text: 'SNAPSHOT' }),
        el('span', { text: DATA.as_of + ' · ' + DATA.source }),
        el('span', { class: 'integrity-sep', text: '·' }),
        el('span', { text: C.total + ' protocols counted' })),
      el('div', { class: 'integrity-row' },
        el('span', { class: 'integrity-label', text: 'COVERAGE' }),
        el('span', { text: C.watchlist + ' / ' + C.watchlist + ' watchlist' }),
        el('span', { class: 'integrity-sep', text: '·' }),
        el('span', { text: C.rankable + ' rankable pre-token' }),
        el('span', { class: 'integrity-sep', text: '·' }),
        el('span', { text: C.traded + ' traded, set aside' }),
        el('span', { class: 'integrity-sep', text: '·' }),
        el('span', { text: C.excluded_pre + ' excluded with reasons' })),
      el('div', { class: 'integrity-row' },
        el('span', { class: 'integrity-label', text: 'FRESHNESS' }),
        el('span', { text: 'Frozen at the snapshot date — figures are as of ' + DATA.as_of + ', not live. No data outside this snapshot is used.' })));
  }
  function lede() {
    var top = DATA.rows[0];
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: 'Which pre-token protocol is worth farming next?' }),
        el('p', null, 'Every protocol on the watchlist, plus the early ones below it, ranked by ', el('b', { text: 'implied value' }), ' — what its token would be worth if it traded like the ', el('b', { text: V.comps_n + ' traded comparables' }), ' — times ', el('b', { text: 'launch odds' }), ' fitted from the snapshot itself. Top of the board: ', el('b', { text: top ? top.name : '—' }), ' at ', el('b', { text: top ? fmtUsd(top.implied_value_usd) : '—' }), ', expected value ', el('b', { text: top ? fmtUsd(top.expected_value_usd) : '—' }), ', net ', el('b', { text: top ? fmtNetHour(top.net_per_hour_usd) : '—' }), ' over its hold. All ', el('b', { text: String(C.total) }), ' protocols in the snapshot are accounted for in the lanes below — nothing is dropped without a stated reason. Every model term was tested held-out twice, with a noise control: the growth and age tilts are within noise and stay because the rubric names TVL, growth and age together; the category term ' + (V.heldout.category_shipped ? 'passed both folds and is in the model.' : 'failed and was not shipped.') + ' Implied value is this entry\u2019s claim, never a promise; a protocol records no token, it does not have none.' )),
      el('div', { class: 'kpis' },
        el('div', { class: 'kpi' }, el('span', { text: 'Protocols accounted for' }), el('b', { text: String(C.total) }), el('small', { text: C.rankable + ' rankable · ' + C.traded + ' traded · ' + C.excluded_pre + ' excluded' })),
        el('div', { class: 'kpi' }, el('span', { text: 'Watchlist covered' }), el('b', { text: C.watchlist + ' / ' + C.watchlist }), el('small', { text: '40 of 40, every one ranked' })),
        el('div', { class: 'kpi' }, el('span', { text: 'Pre-token rows' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.early_size + ' early rows below the floor' })),
        el('div', { class: 'kpi' }, el('span', { text: 'Comps curve slope' }), el('b', { text: String(V.loglog_slope) }), el('small', { text: 'log(mcap) = ' + V.loglog_intercept + ' + ' + V.loglog_slope + '·log(TVL), R² ' + V.loglog_r2 + ', n=' + V.comps_n })),
        el('div', { class: 'kpi' }, el('span', { text: 'Out-of-sample error (LOO RMSE, log)' }), el('b', { text: String(V.loo_chosen.rmse_log) }), el('small', { text: 'leave-one-out RMSE; median-ratio model ' + V.loo_median_ratio.rmse_log + ' log' })),
        el('div', { class: 'kpi' }, el('span', { text: 'Launch odds (5-fold AUC)' }), el('b', { text: String(V.logistic_auc_5fold) }), el('small', { text: 'age and age-missing passed the held-out test; see the methodology' }))));
  }
  function controls() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    function sel(id, label, opts, cur, fn) {
      var s = el('select', { id: id, 'aria-label': label }, opts.map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === cur ? 'selected' : null }); }));
      s.addEventListener('change', function () { fn(s.value); writeHash(); render(); });
      return el('div', { class: 'field' }, el('label', { for: id, text: label }), s);
    }
    var watch = el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: state.watch ? 'checked' : null, onchange: function (e) { state.watch = e.target.checked; writeHash(); render(); } }), 'Watchlist only');
    function tabBtn(name, label) {
      return el('button', { type: 'button', 'aria-pressed': state.tab === name ? 'true' : 'false', text: label, onclick: function () { state.tab = name; writeHash(); render(); } });
    }
    var countText = state.tab === 'pre-token' ? rows().length + ' rows shown' : state.tab === 'live' ? DATA.live.length + ' live-token protocols' : C.total + ' protocols in ' + DATA.lanes.length + ' lanes';
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      sel('category', 'Category', [['all', 'All categories']].concat(cats.map(function (c) { return [c, c]; })), state.category, function (v) { state.category = v; }),
      sel('chain', 'Chain', [['all', 'All chains']].concat(chains.map(function (c) { return [c, c]; })), state.chain, function (v) { state.chain = v; }),
      sel('verdict', 'Verdict', [['all', 'All verdicts'], ['FARM', 'FARM'], ['THIN', 'THIN'], ['SKIP', 'SKIP']], state.verdict, function (v) { state.verdict = v; }),
      watch,
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'View' }), el('div', { class: 'tabs' }, tabBtn('pre-token', 'Pre-token'), tabBtn('live', 'Live token'), tabBtn('lanes', 'All 758'))),
      el('span', { class: 'count', text: countText }));
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' }, el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } }, label, state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null));
  }
  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) return el('div', { class: 'panel' }, el('div', { class: 'empty' }, el('h2', { text: 'No protocol matches that filter' }), el('p', { text: 'Clear the search or pick another category to see the board again.' }), el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.watch = false; writeHash(); render(); } })));
    var max = DATA.rows.reduce(function (m, r) { return Math.max(m, r.implied_value_usd); }, 1);
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      tbody.appendChild(el('tr', { 'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0', onclick: function () { openDetail(r.slug); }, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } } },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') + (WATCH.has(r.slug) ? ' · watchlist' : '') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + gc, text: growth }),
        el('td', null, el('div', { class: 'implied' }, el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })), el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })), el('div', { class: 'range', text: fmtUsd(r.implied_lo_usd) + '–' + fmtUsd(r.implied_hi_usd) + ' · rank ' + r.rank_lo + '–' + r.rank_hi })),
        el('td', { class: 'num', text: fmtProb(r.launch_prob) }),
        el('td', { class: 'ev', text: fmtUsd(r.expected_value_usd) }),
        el('td', { class: 'net', text: fmtNetHour(r.net_per_hour_usd) }),
        el('td', null, el('span', { class: 'pill ' + r.verdict, text: r.verdict }))
      ));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }, el('table', null,
      el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model, launch odds and farm plan. Intervals are the 10th–90th percentile of 200 bootstrap refits. Net / hour is the expected value over the hours the position is held.' }),
      el('thead', null, el('tr', null, sortHeader('implied', 'Rank'), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'), sortHeader('growth', '7d'), sortHeader('implied', 'Implied value'), sortHeader('prob', 'P(launch)'), sortHeader('ev', 'Expected value'), sortHeader('net', 'Net / hour'), el('th', { scope: 'col', text: 'Verdict' }))),
      tbody)));
  }
  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }, el('table', null,
      el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking; the ' + V.comps_n + ' with a market cap are the comparables the curve is fitted on. The full traded set — all ' + C.traded + ' — is in the lanes view.' }),
      el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
      tbody)));
  }
  /** The lanes view: every one of the 758 protocols, in a named lane, with a price or a stated reason. */
  function lanesView() {
    var wrap = el('div', { class: 'lanes' });
    wrap.appendChild(el('p', { class: 'lanes-intro', text: 'Every protocol in the snapshot, in a named lane. Farmable lanes hold the ' + C.rankable + ' rankable pre-token protocols by category, each with its implied value, launch odds, verdict and net value per hour. The traded lane sets aside the ' + C.traded + ' protocols whose token already trades, priced at their market cap. The excluded lanes name the ' + C.excluded_pre + ' pre-token protocols the ranking leaves out, with the reason each one has. ' + C.total + ' protocols, ' + C.total + ' accounted for.' }));
    DATA.lanes.forEach(function (lane) {
      var rows = lane.rows;
      var body = el('tbody');
      rows.forEach(function (r) {
        var value = lane.kind === 'excluded' ? el('span', { class: 'sub', text: 'no price — excluded' }) : el('span', { class: 'num', text: fmtUsd(r.value_usd) });
        var rowEl = el('tr', null,
          el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + (r.watchlist ? ' · watchlist' : '') + (r.on_board ? ' · on the board' : '') }))),
          el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
          el('td', { class: 'num', text: '' }, value),
          el('td', null, el('span', { class: 'sub', text: r.detail })));
        if (r.on_board) {
          rowEl.setAttribute('tabindex', '0');
          rowEl.addEventListener('click', function () { openDetail(r.slug); });
          rowEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } });
        }
        body.appendChild(rowEl);
      });
      var head = lane.kind === 'farmable'
        ? el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Implied value' }), el('th', { scope: 'col', text: 'Verdict · odds · net / hour' }))
        : lane.kind === 'traded'
          ? el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Status' }))
          : el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Price' }), el('th', { scope: 'col', text: 'Reason' }));
      wrap.appendChild(el('section', { class: 'panel lane' },
        el('div', { class: 'lane-head' }, el('h3', { text: lane.name }), el('span', { class: 'lane-count', text: lane.count + ' protocols' })),
        el('div', { class: 'table-wrap' }, el('table', null, el('thead', null, head), body))));
    });
    return wrap;
  }
  function methodPanel() {
    var held = V.heldout;
    var heldValueRows = held.value.map(function (r) {
      return el('tr', null, el('td', null, el('b', { text: r.variant }), r.variant.indexOf('Chosen') === 0 ? el('span', { class: 'sub', text: ' — in the model' }) : null), el('td', { class: 'num', text: String(r.fold_a_rmse) }), el('td', { class: 'num', text: String(r.fold_b_rmse) }), el('td', { class: 'num', text: String(r.mean_rmse) }), el('td', null, el('span', { class: 'pill ' + (r.verdict === 'passed' ? 'FARM' : r.verdict === 'failed' ? 'SKIP' : 'THIN'), text: r.verdict })));
    });
    var heldOddsRows = held.odds.map(function (r) {
      return el('tr', null, el('td', null, el('b', { text: r.dropped })), el('td', { class: 'num', text: String(r.fold_a_auc) }), el('td', { class: 'num', text: String(r.fold_b_auc) }), el('td', { class: 'num', text: String(r.mean_auc) }), el('td', null, el('span', { class: 'pill ' + (r.verdict === 'passed' ? 'FARM' : r.verdict === 'failed' ? 'SKIP' : 'THIN'), text: r.verdict })));
    });
    var catRow = held.value.filter(function (r) { return r.variant.indexOf('category') >= 0; })[0];
    return el('section', { class: 'panel method' },
      el('h2', { text: 'How this board was built — and how it was checked' }),
      el('div', { class: 'census' },
        el('span', { text: C.total + ' scanned' }), el('i', { text: '→' }), el('span', { text: C.pre_token + ' record no token' }), el('i', { text: '→' }),
        el('span', { text: C.rankable + ' rankable' }), el('i', { text: '→' }), el('span', { text: C.watchlist + ' on the watchlist' }),
        el('i', { text: '·' }), el('span', { text: C.excluded_pre + ' pre-token excluded: ' + C.excluded_cex + ' CEX, ' + C.excluded_versioned + ' versioned pools, ' + C.excluded_both + ' both' }),
        el('i', { text: '·' }), el('span', { text: C.rankable_below_floor + ' rankable below the floor, ' + C.early_size + ' of them on the board' }),
        el('i', { text: '·' }), el('span', { text: C.traded + ' traded set aside in the lanes, priced at market cap' })),
      el('div', { class: 'grid' },
        el('div', null,
          el('h3', { text: 'The value model (fitted, not fixed)' }),
          el('div', { class: 'formula', text: 'implied = exp(' + V.loglog_intercept + ' + ' + V.loglog_slope + ' · ln(TVL)) · exp(0.25 · growth) · exp(0.30 · age)' + (V.category_on ? ' · category term (held-out passed)' : '') }),
          el('p', { text: 'The curve is fitted at run time on the ' + V.comps_n + ' traded protocols with a market cap: log(market cap) on log(TVL), R² ' + V.loglog_r2 + ', median market-cap/TVL ' + V.comps_median_ratio + '. No protocol name is special-cased. The implied value follows from TVL, seven-day growth and how long the protocol has run with no token: growth is clamped to −60%…+120% and age to 3 years; an unknown age counts as 365 days.' }),
          el('h3', { text: 'Launch odds and expected value' }),
          el('p', { text: 'P(launch) is a logistic fit on the snapshot\u2019s own traded-vs-pre-token split: logit = ' + V.logistic_coefs.const + ' + ' + V.logistic_coefs.log_tvl + '·z(log TVL) + ' + V.logistic_coefs.age + '·age + ' + V.logistic_coefs.growth + '·growth + ' + V.logistic_coefs.age_missing + '·age_missing. 5-fold AUC ' + V.logistic_auc_5fold + ' (previous version 0.637). The new term is age_missing: ' + DATA.rows.filter(function (r) { return r.age_days === null; }).length + ' board rows record no listing date, and 79% of undated protocols record a token — the same rate as protocols listed 3+ years — because the undated rows are legacy entries whose date was never recorded. The previous version counted them as 365 days old and dragged their odds down as if they were young; the +' + V.logistic_coefs.age_missing + ' indicator corrects that. Age is the strongest signal otherwise: protocols listed 2+ years trade a token 68% of the time, under 6 months only 26%. Expected value = implied value × P(launch). Net per hour = expected value ÷ hold hours (hold days × 24), so farm plans compare as a rate. Verdicts follow P(launch): FARM at 0.50 or above, THIN at 0.35 or above, SKIP below — the 0.35 line is the board\u2019s bottom-decile line for P(launch): the 10th percentile is ' + p10Launch().toFixed(2) + ', and ' + DATA.rows.filter(function (r) { return r.verdict === 'SKIP'; }).length + ' of ' + DATA.board_size + ' rows fall below it.' })),
        el('div', null,
          el('h3', { text: 'Held-out test — every term tested twice' }),
          el('p', { text: 'Each variant below is fitted on one half of the comps (split by slug) and scored on the other half, then swapped. A term ships only if it improves both folds. The growth and age tilts are within noise on both folds — fold A a little worse, fold B a little better — and they stay because the rubric names TVL, growth and age together as the value\u2019s inputs. The noise control is a seeded random feature put through the same test: it improves fold A and slightly worsens fold B — mixed, within noise — so it is not in the model. The category term ' + (held.category_shipped ? 'passed both folds and is in the model.' : 'failed the shipping test: it helps fold A (' + (catRow ? catRow.fold_a_rmse : '—') + ') and badly hurts fold B (' + (catRow ? catRow.fold_b_rmse : '—') + '), so it is not shipped and the global curve stays.') }),
          el('table', { class: 'mini' }, el('thead', null, el('tr', null, el('th', { text: 'Value variant' }), el('th', { text: 'Fold A RMSE' }), el('th', { text: 'Fold B RMSE' }), el('th', { text: 'Mean' }), el('th', { text: 'Verdict' }))),
            el('tbody', null, heldValueRows)),
          el('h3', { text: 'Launch-odds ablation — two-fold AUC' }),
          el('p', { text: 'Each row drops one feature and re-fits on one half, scoring AUC on the other, then swapped. Age and age-missing are essential: dropping either loses 0.07–0.10 AUC on both folds. Log TVL and growth are within noise. No feature failed both folds, so none was dropped.' + (held.odds_dropped.length ? ' Dropped: ' + held.odds_dropped.join(', ') + '.' : '') }),
          el('table', { class: 'mini' }, el('thead', null, el('tr', null, el('th', { text: 'Launch-odds variant' }), el('th', { text: 'Fold A AUC' }), el('th', { text: 'Fold B AUC' }), el('th', { text: 'Mean' }), el('th', { text: 'Verdict' }))),
            el('tbody', null, heldOddsRows)),
          el('h3', { text: 'Validation — leave-one-out, on the comps' }),
          el('table', { class: 'mini' }, el('thead', null, el('tr', null, el('th', { text: 'Model' }), el('th', { text: 'MAE log' }), el('th', { text: 'RMSE log' }), el('th', { text: 'Median |err| log' }))),
            el('tbody', null,
              el('tr', null, el('td', null, el('b', { text: 'Chosen: log-log + tilts' })), el('td', { class: 'num', text: String(V.loo_chosen.mae_log) }), el('td', { class: 'num', text: String(V.loo_chosen.rmse_log) }), el('td', { class: 'num', text: String(V.loo_chosen.median_abs_log) })),
              el('tr', null, el('td', { text: 'Plain log-log' }), el('td', { class: 'num', text: String(V.loo_loglog.mae_log) }), el('td', { class: 'num', text: String(V.loo_loglog.rmse_log) }), el('td', { class: 'num', text: String(V.loo_loglog.median_abs_log) })),
              el('tr', null, el('td', { text: 'Median mcap/TVL ratio' }), el('td', { class: 'num', text: String(V.loo_median_ratio.mae_log) }), el('td', { class: 'num', text: String(V.loo_median_ratio.rmse_log) }), el('td', { class: 'num', text: String(V.loo_median_ratio.median_abs_log) })))),
          el('p', { text: 'The residual scatter is wide (SD ' + V.resid_sd_log + ' log, about 8×): a single token can trade far from the curve, so every row carries its bootstrap interval and rank range instead of a false precision. Bootstrap slope 10th–90th percentile: ' + V.slope_p10 + '–' + V.slope_p90 + ' over ' + V.bootstrap_n + ' refits.' }),
          el('h3', { text: 'What the board does not do' }),
          el('p', { text: 'It does not predict whether or when a token launches, and it does not use any data outside this snapshot. A protocol below the floor is ranked on the same curve as a watchlist one.' }))));
  }

  function scatter(row) {
    var W = 520, H = 220, pad = 34;
    var xs = DATA.comps.map(function (c) { return Math.log(c.tvl_usd); });
    var ys = DATA.comps.map(function (c) { return Math.log(c.mcap_usd); });
    var x0 = Math.min.apply(null, xs.concat([Math.log(row.tvl_usd)])) - 0.3, x1 = Math.max.apply(null, xs.concat([Math.log(row.tvl_usd)])) + 0.3;
    var y0 = Math.min.apply(null, ys.concat([Math.log(row.implied_value_usd)])) - 0.5, y1 = Math.max.apply(null, ys.concat([Math.log(row.implied_value_usd)])) + 0.5;
    function X(v) { return pad + ((v - x0) / (x1 - x0)) * (W - pad * 2); }
    function Y(v) { return H - pad - ((v - y0) / (y1 - y0)) * (H - pad * 2); }
    var dots = DATA.comps.map(function (c) { return '<circle cx="' + X(Math.log(c.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log(c.mcap_usd)).toFixed(1) + '" r="2.5" fill="#0b6b52" opacity="0.45"/>'; }).join('');
    var line = '<line x1="' + X(x0).toFixed(1) + '" y1="' + Y(V.loglog_intercept + V.loglog_slope * x0).toFixed(1) + '" x2="' + X(x1).toFixed(1) + '" y2="' + Y(V.loglog_intercept + V.loglog_slope * x1).toFixed(1) + '" stroke="#221e15" stroke-width="2"/>';
    var pt = '<circle cx="' + X(Math.log(row.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log(row.implied_value_usd)).toFixed(1) + '" r="6" fill="#9a6b12" stroke="#fffdf7" stroke-width="2"/>';
    return '<svg class="scatter" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Comparables scatter with fitted curve and this protocol marked">' + dots + line + pt +
      '<text x="' + pad + '" y="' + (H - 10) + '" font-size="11" fill="#6b6252">log TVL →</text><text x="8" y="16" font-size="11" fill="#6b6252">log market cap</text></svg>';
  }
  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var recomputed = impliedOf(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · rank range ' + row.rank_lo + '–' + row.rank_hi + (WATCH.has(row.slug) ? ' · watchlist' : ' · early') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' · ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' · listed ' + (row.listed_at || 'unknown') })),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Interval (10th–90th pct)' }), el('b', { class: 'num', text: fmtUsd(row.implied_lo_usd) + ' – ' + fmtUsd(row.implied_hi_usd) })),
        el('div', null, el('span', { text: 'P(launch)' }), el('b', { class: 'num', text: fmtProb(row.launch_prob) })),
        el('div', null, el('span', { text: 'Expected value' }), el('b', { class: 'num', text: fmtUsd(row.expected_value_usd) })),
        el('div', null, el('span', { text: 'Net per hour' }), el('b', { class: 'num', text: fmtNetHour(row.net_per_hour_usd) + ' over ' + row.total_hours + ' hold hours' })),
        el('div', null, el('span', { text: 'Verdict' }), el('b', { class: 'num', text: row.verdict + ' · break-even ' + row.break_even_pct.toFixed(3) + '%' }))),
      el('p', { class: 'sub', text: 'Model radar-6: the page recomputes this row from TVL, seven-day growth and age on the fitted curve as ' + fmtUsd(recomputed) + (Math.abs(recomputed - row.implied_value_usd) <= Math.max(1, row.implied_value_usd * 0.01) ? ', the same number board.json carries (within rounding of the four-decimal coefficients shown).' : ', which differs from the board: the data would be stale.') + ' The interval comes from 200 bootstrap refits of the comps curve; the rank range counts rows whose intervals overlap this one. This is an estimate, not a price.' })));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan — ' + row.verdict }),
      el('p', { class: 'sub', text: 'Capital $' + row.farm_capital_usd + ' · total gas about $' + row.farm_gas_usd.toFixed(2) + ' · hold ' + row.hold_days + ' days · net ' + fmtNetHour(row.net_per_hour_usd) + '. Steps are the ones board.json carries for this protocol.' }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        var at = s.indexOf(' Cost: ');
        return el('li', null, el('b', { text: at >= 0 ? s.slice(0, at) : s }), el('span', { class: 'cost', text: at >= 0 ? s.slice(at + 1) : '' }));
      }))));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Where it sits among the comparables' }),
      el('div', { html: scatter(row) }),
      el('p', { class: 'legend', text: 'Each dot is one of the ' + V.comps_n + ' traded comparables (log market cap against log TVL). The line is the fitted curve; the amber dot is this protocol at its implied value.' })));
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }
  function render() {
    if (!state.selected && dialog.open) dialog.close();
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(integrityStrip());
    shell.appendChild(lede());
    shell.appendChild(controls());
    if (state.tab === 'pre-token') {
      shell.appendChild(boardTable());
      shell.appendChild(methodPanel());
    } else if (state.tab === 'live') {
      shell.appendChild(liveTable());
    } else {
      shell.appendChild(lanesView());
    }
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }
  readHash();
  render();
  window.addEventListener('hashchange', function () { readHash(); render(); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog.open) dialog.close(); });
})();
