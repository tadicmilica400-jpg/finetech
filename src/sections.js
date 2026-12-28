const campaign = new URLSearchParams(location.search).get('campaign') === 'standard' ? 'standard' : 'extended';
const R = DATA.results[campaign], SHORT = { plain: 'Običan', antithetic: 'Antitetički', stratified: 'Stratifikovani' };
const METHOD = { plain: 'Običan Monte Karlo', antithetic: 'Antitetičko uzorkovanje', stratified: 'Stratifikovano uzorkovanje' };
const ALGO = { baseline: 'Početna ruta', nearest_neighbor: 'Najbliži sused', two_opt: '2-opt', exact: 'Potpuna pretraga' };
const color = id => css('--' + id);
const low = s => s[0].toLowerCase() + s.slice(1);
const best = (list, f) => list.reduce((a, b) => f(b) < f(a) ? b : a);
const need = (value, what) => value ? null : el('div', { class: 'missing' }, `Nedostaje ${what}. Ostali delovi stranice rade bez tog fajla.`);
const S = { sec: 'overview', series: null, weak: false, time: 'total', methods: new Set(['plain', 'antithetic', 'stratified']), conv: 'mean', metric: 'mean_s', spread: 'antithetic', eps: null, pilot: null, stops: 5, algo: 'two_opt', lambda: 1, run: 'normal', tab: { simulation: 'replay', risk: 'variance', routes: 'map' } };
const paints = [];
const change = fn => v => { fn(v); refresh(); };
const control = (...a) => { const n = segment(...a); paints.push(n.paint); return n; };

/* ---------- Overview ---------- */
function overview() {
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const H = Object.fromEntries(R.headline.map(h => [h.id, h]));
  const tile = (h, section, name, value, pair, ...small) => h ? el('button', { onclick: () => go(section) },
    el('span', { class: 'name' }, name), el('span', { class: 'value' }, value), el('span', { class: 'pair' }, pair),
    ...small.map(s => el('small', {}, s))) : el('div', {}, need(false, name));
  const { speedup: a, variance: b, route: c, evaluations: d } = H;
  const results = el('div', { class: 'results' },
    tile(a, 'hpc', 'Ubrzanje celog ogleda', a && nf(a.value, 2) + '×', a && `${nf(a.before, 2)} s → ${nf(a.after, 2)} s`,
      a && `${a.n} scenarija, ${niti(a.p)}, medijana ${a.reps} merenja`, 'Referenca: isti program na jednoj niti'),
    tile(b, 'risk', 'Manja varijansa procene sredine uz antitetičke parove', b && pct(b.value, 2), b && `${nf(b.before, 1)} → ${nf(b.after, 1)} s²`,
      b && `${b.n} scenarija, empirijski između ${b.reps} replikacija`, 'Referenca: običan Monte Karlo'),
    tile(c, 'routes', 'Kraća tura u punom simulatoru', c && pct(c.value, 2), c && `${nf(c.before/60,2)} → ${nf(c.after/60,2)} min`,
      c && `${c.stops} međustanica, ${c.n} uparenih scenarija`, 'Referenca: početni redosled obilaska'),
    tile(d, 'routes', 'Manje evaluacija ruta, 2-opt algoritam', d && pct(d.value, 2), d && `${d.before} → ${d.after} ruta`,
      d && `${d.stops} međustanica, ${d.same ? 'nađen isti redosled' : 'nađen drugačiji redosled'}`, 'Referenca: potpuna pretraga'));
  const step = (section, name, text) => el('button', { onclick: () => go(section) }, el('b', {}, name), el('span', {}, text));
  const scen = R.mc.distribution ? Object.values(R.mc.distribution.methods).reduce((s, m) => s + m.n, 0) : null;
  const flow = el('div', { class: 'flow' },
    step('risk', 'Generisanje scenarija', '9 ulaza po scenariju'),
    DATA.summaryOnly ? step('hpc', 'Paralelna simulacija', 'OpenMP · vreme i ubrzanje') : step('simulation', 'Paralelna simulacija', 'OpenMP · replay Beograda'),
    step('risk', 'Statistička analiza', scen ? `3 metode, ${nf(scen)} poziva` : '3 metode'),
    step('routes', 'Optimizacija ruta', `${d.before} mogućih redosleda`),
    step('routes', 'Nezavisna validacija', `Matrice i ${c.n} parova u simulatoru`));
  const k = R.mc.combined.find(v => v.code === 'C'), base = R.mc.combined.find(v => v.code === 'A');
  const node = el('section', { id: 'overview' },
    el('div', { class: 'hero' }, canvas, el('div', { class: 'words' },
      el('h1', {}, el('b', {}, 'FineTech'), el('span', {}, 'Urban Mobility & ', el('i', {}, 'High-Performance Computing'))),
      el('p', { class: 'sub' }, 'Koliko vremena štedi bolji redosled obilaska?'),
      el('p', { class: 'what' }, el('strong', {}, nf(k.time_ratio_to_A,2)+'× '), `brži računski deo · običan MC, osnovni kod na 1 niti prema optimizovanom na ${niti(k.threads)}. Odnos proseka (${nf(base.time_s,2)} → ${nf(k.time_s,2)} s), ${k.reps} ponavljanja, prosečno N = ${nf(k.avg_calls,1)}. Bez učitavanja mreže i izvoza izveštaja.`),
      el('p', { class: 'note' }, DATA.summaryOnly ? 'FineTech · Pametni Beograd · '+R.campaign.mode : 'FineTech')),
      DATA.summaryOnly ? durationComparison() : el('span', { class: 'osm' }, '© OpenStreetMap contributors, ODbL')),
    results, flow);
  if (DATA.summaryOnly) return node;
  const map = new CityMap(canvas, { soft: true, focus: () => innerWidth <= 900 ? [-500, -1950, 1500, 950] : [-500, -2130, 1400, 1130, .24, .5] });
  const order = R.routes.scores.find(r => r.method === 'two_opt' && r.criterion === 'cvar95' && r.stops === Math.max(...R.routes.scores.map(q => q.stops)))?.route.split(' > ');
  node.refresh = () => {
    const ctx = map.start(); if (!ctx) return;
    const legs = order && routePath(order);
    if (innerWidth > 900) {
      const g = ctx.createLinearGradient(map.w * .3, 0, map.w * .56, 0), ground = css('--ground');
      g.addColorStop(0, ground); g.addColorStop(1, ground + '00'); ctx.fillStyle = g; ctx.fillRect(0, 0, map.w, map.h);
    }
    if (legs) legs.forEach(l => map.path(ctx, l, color('two_opt'), .28 * rem()));
    if (order) map.stops(ctx, order, color('two_opt'));
  };
  return node;
}


function simulation() {}
/* ---------- HPC Performance ---------- */
function hpc() {
  const all = R.hpc.series; S.series = all.at(-1).id;
  const cur = () => all.find(s => s.id === S.series), T = () => S.time;
  const timeName = () => S.time === 'block' ? 'Monte Karlo blok' : 'ceo ogled';
  const navy = () => css('--navy');
  const xAxis = s => ({ min: 0, max: Math.max(...s.points.map(p => p.p)) * 1.04, ticks: s.points.map(p => p.p), label: 'Broj niti' });
  const reps = s => `medijana ${s.reps === 1 ? 'nije dostupna, jedno merenje' : `${s.reps} merenja`} po tački`;
  const time = card(() => {
    const s = cur(), m = T(), top = best(s.points, p => p[m]), one = s.points.find(p => p.p === 1);
    return {
      title: 'Vreme prema broju niti',
      take: `${s.n} scenarija: ${nf(one[m], 2)} s na jednoj niti, ${nf(top[m], 2)} s na ${niti(top.p)}.`,
      legend: [[navy(), `Izmereno, ${timeName()}`], [css('--old'), m === 'block' ? 'Ceo ogled' : 'Monte Karlo blok']],
      draw(box) {
        const max = Math.max(...s.points.map(p => Math.max(p.total_max, p.block_max))) * 1.06;
        const f = frame(box, { x: xAxis(s), y: { min: 0, max, format: v => nf(v) + ' s' } });
        const other = m === 'block' ? 'total' : 'block';
        f.line(s.points.map(p => [p.p, p[other]]), css('--old'));
        s.points.forEach(p => f.dot(p.p, p[other], css('--old'), null, .24));
        s.points.forEach(p => f.range(p.p, p[m + '_min'], p[m + '_max'], navy(), { opacity: .45 }));
        f.line(s.points.map(p => [p.p, p[m]]), navy());
        s.points.forEach(p => f.dot(p.p, p[m], navy(), `${niti(p.p)}\nBlok ${nf(p.block, 2)} s (${nf(p.block_min, 2)} do ${nf(p.block_max, 2)})\nCeo ogled ${nf(p.total, 2)} s (${nf(p.total_min, 2)} do ${nf(p.total_max, 2)})`));
      },
      table: [['Niti', 'Blok (s)', 'Najmanje', 'Najviše', 'Ceo ogled (s)', 'Najmanje', 'Najviše'], s.points.map(p => [p.p, nf(p.block, 3), nf(p.block_min, 3), nf(p.block_max, 3), nf(p.total, 3), nf(p.total_min, 3), nf(p.total_max, 3)])],
      source: s.source + ', ' + reps(s)
    };
  });
  const speed = card(() => {
    const s = cur(), m = T() + '_speedup', top = best(s.points, p => -p[m]);
    return {
      title: 'Ubrzanje · ' + timeName(), take: `Najveće izmereno ubrzanje je ${nf(top[m], 2)}× na ${niti(top.p)}. Idealno bi bilo ${top.p}×.`,
      legend: [[navy(), 'Izmereno'], [css('--soft'), 'Teorijski ideal, S(p) = p', 'dash']],
      draw(box) {
        const most = Math.max(...s.points.map(p => p.p));
        const f = frame(box, { x: xAxis(s), y: { min: 0, max: most * 1.04, format: v => nf(v) + '×' } });
        f.line([[0, 0], [most, most]], css('--soft'), { 'stroke-dasharray': `${.4 * f.r} ${.3 * f.r}`, 'stroke-width': .08 * f.r });
        f.line(s.points.map(p => [p.p, p[m]]), navy());
        s.points.forEach(p => f.dot(p.p, p[m], navy(), `${niti(p.p)}\nIzmereno ${nf(p[m], 2)}×\nIdealno ${p.p}×`));
        f.text(f.X(top.p), f.Y(top[m]) - .75 * f.r, nf(top[m], 2) + '×', { 'text-anchor': 'middle', 'font-weight': 600, 'font-size': 1.1 * f.r, ...f.halo });
      },
      table: [['Niti', 'Blok', 'Ceo ogled', 'Ideal'], s.points.map(p => [p.p, nf(p.block_speedup, 2) + '×', nf(p.total_speedup, 2) + '×', p.p + '×'])],
      source: s.source + '. S(p) = T(1) / T(p), izračunato iz medijana'
    };
  });
  const eff = card(() => {
    const s = cur(), m = T() + '_efficiency', multi = s.points.filter(p => p.p > 1), a = multi[0], b = multi[multi.length - 1], one = s.points[0];
    const why = b.scenario_mean ? ` Scenario traje ${nf(one.scenario_mean, 2)} s na jednoj niti, a ${nf(b.scenario_mean, 2)} s kad radi ${niti(b.p)}.` : '';
    return {
      title: 'Paralelna efikasnost, E(p) = S(p) / p', take: `Efikasnost je ${pct(a[m], 0)} na ${niti(a.p)} i ${pct(b[m], 0)} na ${niti(b.p)}.${why}`,
      draw(box) {
        const f = frame(box, { x: xAxis(s), y: { min: 0, max: 1.05, ticks: [0, .25, .5, .75, 1], format: v => pct(v, 0) } });
        f.line(s.points.map(p => [p.p, p[m]]), navy());
        s.points.forEach(p => {
          f.dot(p.p, p[m], navy(), `${niti(p.p)}\nEfikasnost ${pct(p[m])}` + (p.imbalance ? `\nNajopterećenija nit / prosek: ${nf(p.imbalance, 2)}` : ''));
          if (p.p > 1) f.text(f.X(p.p), f.Y(p[m]) - .75 * f.r, pct(p[m], 0), { 'text-anchor': 'middle', ...f.halo });
        });
      },
      table: [['Niti', 'Blok', 'Ceo ogled', 'Prosek scenarija (s)', 'Neravnoteža', 'Učitavanje mape (s)'], s.points.map(p => [p.p, pct(p.block_efficiency), pct(p.total_efficiency), nf(p.scenario_mean, 3), nf(p.imbalance, 2), nf(p.network, 2)])],
      source: s.source
    };
  });
  const impl = card(() => {
    const d = R.hpc.implementation.find(i => i.n === cur().n) || R.hpc.implementation[0], m = T();
    if (!d) return { title: 'Uticaj izmena implementacije', draw: b => b.append(need(false, 'serija C u scaling.csv')) };
    const x = (a, b) => nf(d[a][m] / d[b][m], 2) + '×';
    const row = (k, name, c) => ({ name, value: d[k][m], color: c, label: nf(d[k][m], 2) + ' s', note: `${name}\nMedijana ${nf(d[k][m], 2)} s (${nf(d[k][m + '_min'], 2)} do ${nf(d[k][m + '_max'], 2)})` });
    const names = { baseline: 'Polazna', io: 'Samo direktan prenos', storage: 'Samo memorijske izmene', static: 'Sve izmene, static', optimized: 'Sve izmene, dynamic' };
    return {
      title: 'Uticaj izmena implementacije', take: `Isti posao, ${d.n} scenarija, ${timeName()}.`,
      draw: box => bars(box, [row('b1', 'Polazni kod, 1 nit', css('--old')), row('o1', 'Optimizovan, 1 nit', navy()), row('bp', `Polazni kod, ${niti(d.p)}`, css('--old')), row('op', `Optimizovan, ${niti(d.p)}`, navy())], { labelWidth: 11.5, valueWidth: 5 }),
      extra: el('div', { class: 'factors' }, el('div', {}, el('b', {}, x('b1', 'o1')), el('span', {}, 'izmene koda')), el('div', {}, el('b', {}, x('o1', 'op')), el('span', {}, 'paralelizacija')), el('div', {}, el('b', {}, x('b1', 'op')), el('span', {}, 'zajedno'))),
      table: [['Varijanta', 'Niti', 'Blok (s)', 'Ceo ogled (s)'], [['Polazna', 1, nf(d.b1.block, 3), nf(d.b1.total, 3)], ['Sve izmene, dynamic', 1, nf(d.o1.block, 3), nf(d.o1.total, 3)], ...d.steps.map(q => [names[q.variant] || q.variant, q.p, nf(q.block, 3), nf(q.total, 3)]), ['Sve izmene, dynamic', d.p, nf(d.op.block, 3), nf(d.op.total, 3)]]],
      source: d.source + `, medijana ${d.reps} merenja`
    };
  });
  const h = R.hpc.hardware, omp = { 201511: '4.5', 201811: '5.0', 202011: '5.1', 202111: '5.2' }[h.openmp] || h.openmp;
  const machine = el('dl', { class: 'machine' });
  const weak = el('div', {class:'report'});
  const strong = el('div', { class: 'grid g22' }, time, speed, eff, impl);
  const node = el('section', { id: 'hpc' },
    el('div', { class: 'head' }, el('h2', {}, 'HPC Performance'),
      control(() => [[false,'Jako'],[true,'Slabo']], () => S.weak, change(v => { S.weak = v; })),
      el('span', { class: 'field', id:'sizes' }, 'Scenariji', control(() => all.map(s => [s.id, String(s.n)]), () => S.weak ? null : S.series, change(v => { S.series = v; S.weak = false; }))),
      el('span', { class: 'field' }, 'Vreme', control(() => [['block', 'Monte Karlo blok'], ['total', 'Ceo ogled']], () => S.time, change(v => { S.time = v; })))),
    strong, weak, machine);
  node.refresh = () => {
    const s = cur(), w = R.hpc.weak, field = T() === 'block' ? 'batch' : 'total';
    strong.hidden = S.weak;
    weak.hidden = !S.weak;
    $('#sizes').hidden = S.weak;
    if (S.weak) weak.replaceChildren(
      el('h3', {}, 'Slabo skaliranje · ' + timeName() + ' · ' + w[0].n + ' scenarija po niti'),
      el('p', {}, 'Pri idealnom slabom skaliranju vreme ostaje konstantno. Efikasnost je odnos početnog vremena i vremena na p niti.'),
      table(['Niti','N','Medijana (s)','Minimum (s)','Maksimum (s)','Efikasnost'],w.map(q =>
        [q.p,q.n,...['_s','_min_s','_max_s'].map(k=>nf(q[field+k],3)),pct(q[field+'_efficiency'],2)])),
      el('p',{class:'note'}, `Pri ${w.at(-1).p} niti ostaje ${pct(w.at(-1)[field+'_efficiency'],2)} početne efikasnosti. Serija B · scaling.csv.`));
    machine.replaceChildren(...[['Procesor', String(h.cpu).replace(/\((R|TM)\)/g, '')], ['Jezgra', `${h.physical} fizičkih, ${h.logical} logičkih procesora`], ['RAM', nf(h.ram_gib, 1) + ' GiB'], ['Kompajler', `${h.os}, ${h.compiler}, ${h.build} -O3`], ['OpenMP', omp], ['Serija', `${S.weak ? 'N = 4p' : s.n+' scenarija'}, ${s.reps} ${plural(s.reps, 'merenje', 'merenja', 'merenja')} po tački, ${s.campaign}`]].map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b))));
  };
  return node;

}

/* ---------- Monte Carlo & Risk ---------- */
function risk() {
  const P = R.mc.points, sizes = [...new Set(P.map(p => p.n))], top = Math.max(...sizes), ref = R.mc.reference;
  const on = () => Object.keys(METHOD).filter(m => S.methods.has(m));
  const keys = () => on().map(m => [color(m), METHOD[m]]);
  const slot = (n, m) => sizes.indexOf(n) + (Object.keys(METHOD).indexOf(m) - 1) * .22;
  const xN = { min: -.5, max: sizes.length - .5, ticks: sizes.map((_, i) => i), format: i => nf(sizes[i]), label: 'Broj simulacija' };
  const get = (m, n) => P.find(p => p.method === m && p.n === n);
  const se = (list = Object.keys(METHOD)) => best(list.map(m => get(m, top)), p => p.se);
  const conv = card(() => {
    const show = P.filter(p => S.methods.has(p.method)), mode = S.conv, reps = P[0].reps;
    const w = se(on()), plain = get('plain', top);
    const pickMode = segment(() => [['mean', 'Procena'], ['error', 'Greška']], () => S.conv, change(v => { S.conv = v; }));
    return {
      title: 'Konvergencija', control: pickMode,
      take: mode === 'mean' ? DATA.summaryOnly ? `Proseci iz ${reps} replikacija. Trake označavaju prosek poluširina približnih 95% intervala za svaki N.` : `Svaka tačka je jedna od ${reps} nezavisnih replikacija. Linija spaja prosečne granice približnih 95% intervala za dati N.`
        : `Pri ${top} simulacija najmanju standardnu grešku ima ${low(METHOD[w.method])}: ${nf(w.se, 1)} s` + (w.method !== 'plain' ? `, prema ${nf(plain.se, 1)} s za običan Monte Karlo.` : '.'),
      legend: [...keys(), ...(ref && mode === 'mean' ? [[css('--soft'), `Referenca, ${nf(ref.n)} scenarija`, 'dash']] : [])],
      draw(box) {
        if (mode === 'error') {
          const f = frame(box, { x: xN, y: { min: 0, max: Math.max(...show.map(p => p.se)) * 1.12, format: v => nf(v) + ' s' } });
          for (const m of on()) {
            const pts = show.filter(p => p.method === m);
            f.line(pts.map(p => [sizes.indexOf(p.n), p.se]), color(m));
            pts.forEach(p => f.dot(sizes.indexOf(p.n), p.se, color(m), `${METHOD[m]}\nN = ${p.n}\nProsečna standardna greška ${nf(p.se, 2)} s`, .34));
          }
          return;
        }
        const half = p => DATA.summaryOnly ? 1.96 * p.se : p.intervals.reduce((s, i) => s + (i[1] - i[0]) / 2, 0) / p.reps;
        const lo = Math.min(...show.map(p => Math.min(...(p.estimates || []), p.mean_s.average - half(p)))), hi = Math.max(...show.map(p => Math.max(...(p.estimates || []), p.mean_s.average + half(p))));
        const f = frame(box, { x: xN, y: { min: Math.floor(lo / 20 - .3) * 20, max: Math.ceil(hi / 20) * 20 }, left: 4, top: 2 });
        if (ref) { f.line([[-.5, ref.mean_s], [sizes.length - .5, ref.mean_s]], css('--soft'), { 'stroke-dasharray': '8 5', 'stroke-width': 1.5 }); }
        show.forEach(p => {
          const x = slot(p.n, p.method), avg = p.mean_s.average;
          f.range(x, avg - half(p), avg + half(p), color(p.method), { opacity: .4, 'stroke-width': .5 * f.r });
          if (DATA.summaryOnly) f.dot(x, avg, color(p.method), `${METHOD[p.method]} · N = ${p.n}\nProsek ${nf(avg, 2)} s`, .38);
          else p.estimates.forEach((v, i) => f.dot(x, v, color(p.method), `${METHOD[p.method]}, N = ${p.n}\nReplikacija ${i + 1}: ${nf(v, 1)} s\n95% interval ${nf(p.intervals[i][0], 1)} do ${nf(p.intervals[i][1], 1)} s\nProsek replikacija ${nf(avg, 1)} s`, .3));
        });
        f.text(f.L - 3.6 * f.r, .9 * f.r, 'Očekivano trajanje (s)', { fill: css('--soft') });
      },
      table: [['Metoda', 'N', 'Prosek (s)', 'Prosečna SE (s)', 'Vreme (s)', 'Replikacije'], show.map(p => [SHORT[p.method], p.n, nf(p.mean_s.average, 1), nf(p.se, 2), nf(p.time, 2), p.reps])],
      source: R.mc.source
    };
  });
  const cost = card(() => {
    const show = P.filter(p => S.methods.has(p.method)), at = on().map(m => get(m, top)), w = se(on());
    const t = at.map(p => p.time), same = Math.max(...t) / Math.min(...t) < 1.1;
    const others = at.filter(p => p !== w);
    return {
      title: 'Standardna greška i vreme',
      take: others.length ? `${same ? 'Za približno isto vreme' : `Pri ${top} simulacija`} (${nf(Math.min(...t), 1)} do ${nf(Math.max(...t), 1)} s) najprecizniju procenu daje ${low(METHOD[w.method])}, sa standardnom greškom ${nf(w.se, 1)} s.` : `Greška opada sa vremenom računanja.`,
      legend: keys(),
      draw(box) {
        const f = frame(box, { x: { min: 0, max: Math.max(...P.map(p => p.time)) * 1.1, format: v => nf(v, v % 1 ? 1 : 0), label: `Vreme računanja na ${niti(P[0].threads)} (s)` }, y: { min: 0, max: Math.max(...P.map(p => p.se)) * 1.12, format: v => nf(v) + ' s' } });
        for (const m of on()) {
          const pts = show.filter(p => p.method === m);
          f.line(pts.map(p => [p.time, p.se]), color(m));
          pts.forEach(p => f.dot(p.time, p.se, color(m), `${METHOD[m]}\nN = ${p.n}\n${nf(p.time, 2)} s računanja\nStandardna greška ${nf(p.se, 2)} s`, .34));
        }
      },
      table: [['Metoda', 'N', 'Vreme (s)', 'SE (s)','RMSE (s)','RE'], show.map(p => [SHORT[p.method], p.n, nf(p.time, 3), nf(p.se, 2),nf(p.rmse,2),nf(p.re,2)])], source: R.mc.source + " · efficiency.csv, RMSE prema procenjenoj referenci"
    };
  });
  const names = { mean_s: 'Očekivano trajanje', p_late: 'Verovatnoća kašnjenja', cvar95_s: 'CVaR 95%' };
  const vr = card(() => {
    const within = S.metric === 'within', k = S.metric, val = p => within ? p.within_ratio : p[k]?.ratio, reps = P[0].reps;
    const show = P.filter(p => S.methods.has(p.method) && p.method !== 'plain' && val(p));
    const word = v => v < 1 ? `${pct(1 - v, 2)} manja` : `${pct(v-1,2)} veća`;
    const at = show.filter(p => p.n === top), worse = show.filter(p => val(p) > 1).length;
    return {
      title: 'Odnos varijansi',
      control: segment(() => [['within', 'Trajanje, SE²'], ['mean_s', 'Trajanje'], ['p_late', 'Kašnjenje'], ['cvar95_s', 'CVaR']], () => S.metric, change(v => { S.metric = v; })),
      take: (at.length ? `Pri ${top} simulacija: ` + at.map(p => `${low(SHORT[p.method])} ${word(val(p))}`).join(', ') + '. ' : 'Uključi još jednu metodu za poređenje. ')
        + (within ? 'Procena varijanse sredine unutar replikacije.' : `Varijansa između ${reps} replikacija, gruba procena${worse ? `. U ${worse} od ${show.length} slučajeva je veća nego kod običnog` : ''}.`),
      legend: [...on().filter(m => m !== 'plain').map(m => [color(m), METHOD[m]]), [css('--soft'), 'Običan Monte Karlo = 1', 'dash']],
      draw(box) {
        const v = show.map(val), lo = Math.min(.25, ...v) * .5, hi = Math.max(4, ...v) * 1.25;
        const f = frame(box, { x: xN, y: { log: true, min: lo, max: hi, ticks: [.05, .1, .25, .5, 1, 2, 4, 10, 20].filter(q => q >= lo && q <= hi), format: q => nf(q, q < .1 ? 2 : q < 1 && q !== .5 && q !== .1 ? 2 : q < 1 ? 1 : 0) + '×' } });
        f.line([[-.5, 1], [sizes.length - .5, 1]], css('--soft'), { 'stroke-dasharray': '8 5', 'stroke-width': 1.5 });
        show.forEach(p => {
          const x = sizes.indexOf(p.n) + (p.method === 'antithetic' ? -.13 : .13), q = val(p);
          f.range(x, 1, q, color(p.method), { 'stroke-width': .16 * f.r });
          f.dot(x, q, color(p.method), `${METHOD[p.method]}, N = ${p.n}\nVarijansa je ${nf(q, 2)} puta varijansa običnog\n${q < 1 ? 'Smanjenje ' + pct(1 - q) : 'Povećanje ' + pct(q - 1, 0)}`, .36);
          f.text(f.X(x), f.Y(q) + (q < 1 ? 1.25 : -.65) * f.r, nf(q, 2) + '×', { 'text-anchor': 'middle', ...f.halo });
        });
      },
      table: [['Metoda', 'N', 'Trajanje, SE²', 'Trajanje', 'Kašnjenje', 'CVaR 95%'], P.map(p => [SHORT[p.method], p.n, nf(p.within_ratio, 3), nf(p.mean_s?.ratio, 3), nf(p.p_late?.ratio, 3), nf(p.cvar95_s?.ratio, 3)])],
      source: R.mc.source + '. Odnos prema običnom Monte Karlu pri istom N, manje je bolje'
    };
  });
  const methods = el('div', { class: 'grid mc3' }, conv, cost, vr);
  const comparison = el('div', {class:'report'});
  const metrics = [['mean_s','Sredina'],['p_late','Kašnjenje'],['cvar95_s','CVaR95']];
  const topRows = P.filter(p => p.n === top);
  comparison.append(
    el('h3', {}, `Smanjenje empirijske varijanse prema običnom MC · N = ${top} · ${P[0].reps} replikacija`),
    el('div',{class:'balance'}, ...metrics.flatMap(([k, label]) => topRows.slice(1).map(p => {
      const v = 1 - p[k].ratio;
      return el('div',{},el('span',{},label),el('span',{style:'color:'+color(p.method)},SHORT[p.method]),
        el('div',{class:'axis'},el('i',{style:`background:${color(p.method)};width:${Math.abs(v)*50}%;left:${50+Math.min(0,v)*50}%`})),
        el('strong',{},pct(v,2)));
    }))),
    el('p', {class:'note'},'Levo od nule raste varijansa. Antitetički parovi najviše pomažu sredini. Za CVaR95 je ovde povoljnija stratifikacija.'),
    table(['Metoda','Vreme (s)','SE (s)','Var. sredine (s²)','Var. P','Var. CVaR (s²)','RMSE (s)','RE'],topRows.map(p =>
      [SHORT[p.method],nf(p.time,2),nf(p.se,2),nf(p.mean_s.variance,2),nf(p.p_late.variance,6),nf(p.cvar95_s.variance,2),nf(p.rmse,2),nf(p.re,2)])),
    el('p',{class:'note'},`SE je prosek po replikacijama. RMSE sredine koristi referencu od ${nf(ref.n)} simulacija (SE ${nf(ref.se_s,2)} s). RE poredi proizvod varijanse sredine i vremena sa običnim MC. Izvori su mc_replications.csv i efficiency.csv.`));

  const D = R.mc.distribution;
  const hist = D && card(() => {
    const d = D.methods[S.spread], b = d.hist, max = Math.max(...Object.values(D.methods).flatMap(m => m.hist.mass)) * 1.28;
    return {
      title: 'Raspodela trajanja ture', take: `Ista tura sa tri međustanice. U ${pct(d.late, 0)} scenarija prosečno trajanje prelazi rok od ${nf(D.deadline)} s.`,
      legend: [[color(S.spread), METHOD[S.spread]], [css('--ink'), 'Iznad VaR 95%, najgorih 5% ishoda']],
      draw(box) {
        const f = frame(box, { x: { min: D.low, max: D.high, ticks: ticks(D.low, D.high, 6), label: 'Trajanje ture bez poseta (s)' }, y: { min: 0, max, format: v => pct(v, 0) } });
        b.mass.forEach((m, i) => {
          const a = b.low + i * b.width, z = a + b.width, x = f.X(a) + 1, w = f.X(z) - f.X(a) - 2;
          if (!m) return;
          const bar = f.add('rect', { x, y: f.Y(m), width: w, height: f.B - f.Y(m), fill: color(S.spread), rx: .1 * f.r });
          if (z > d.var95) { const s = Math.max(a, d.var95); f.add('rect', { x: Math.max(x, f.X(s)), y: f.Y(m), width: x + w - Math.max(x, f.X(s)), height: f.B - f.Y(m), fill: css('--ink'), rx: .1 * f.r }); }
          f.hover(bar, `${nf(a)} do ${nf(z)} s\n${pct(m)} mase scenarija`);
        });
        const marks = [[D.deadline, 'Rok', 0, 'end'], [d.mean, 'Očekivano', 1, 'start'], [d.var95, 'VaR 95%', 0, 'end'], [d.cvar95, 'CVaR 95%', 1, 'start']];
        for (const [v, name, k, anchor] of marks) {
          const y = f.T + (k ? 2.2 : .5) * f.r;
          f.add('line', { x1: f.X(v), x2: f.X(v), y1: y - .5 * f.r, y2: f.B, stroke: css('--ink'), 'stroke-width': 1.6, 'stroke-dasharray': name === 'Rok' ? '8 5' : undefined });
          f.text(f.X(v) + (anchor === 'end' ? -.4 : .4) * f.r, y + .3 * f.r, `${name} ${nf(v)} s`, { 'text-anchor': anchor, 'font-weight': 500, 'font-size': f.r, ...f.halo });
        }
      },
      table: [['Trajanje (s)', ...Object.keys(D.methods).map(m => SHORT[m])], b.mass.map((_, i) => [`${nf(b.low + i * b.width)} do ${nf(b.low + (i + 1) * b.width)}`, ...Object.values(D.methods).map(m => pct(m.hist.mass[i]))])],
      source: D.source + `. Objedinjeno ${d.reps} replikacija po ${D.n} scenarija, uz težine scenarija`
    };
  });
  const stat = el('div', { class: 'card big' });
  const riskView = el('div', { class: 'grid riskgrid' }, D ? [hist, stat] : need(false, 'D/data/scenarios.csv iz kampanje'));

  /* Adaptive sampling: only tested combinations can be selected */
  const A = R.adaptive;
  const initial = A.find(c=>c.pilot===40 && c.epsilon===20) || A[0];
  S.eps = initial.epsilon; S.pilot = initial.pilot;
  const config = () => A.find(a => a.epsilon === S.eps && a.pilot === S.pilot) || A[0];
  const epsilons = [...new Set(A.map(a => a.epsilon))].sort((a, b) => a - b), pilots = [...new Set(A.map(a => a.pilot))].sort((a, b) => a - b);
  const width = A.length && card(() => {
    const c = config(), ms = c.methods.filter(m => S.methods.has(m.method)), missed = ms.reduce((s, m) => s + m.reps - m.hits, 0), runs = ms.reduce((s, m) => s + m.reps, 0);
    if (DATA.summaryOnly) return precisionSummary(c, ms, missed, runs);
    const xs = ms.flatMap((m, i) => [[m, i * 2, 'adaptivno'], [m, i * 2 + 1, 'fiksno']]);
    return {
      title: 'Ostvarena preciznost po pokretanju',
      take: `Cilj je poluširina 95% intervala do ${nf(c.epsilon)} s. Adaptivno pravilo ga promašuje u ${missed} od ${runs} pokretanja.`,
      legend: [...ms.map(m => [color(m.method), METHOD[m.method]]), [css('--soft'), `Cilj ε = ${nf(c.epsilon)} s`, 'dash']],
      draw(box) {
        const most = Math.max(c.epsilon, ...ms.flatMap(m => [...m.runs, ...m.fixed_runs].map(r => r.width))) * 1.12;
        const f = frame(box, { x: { min: -.6, max: ms.length * 2 - .4, ticks: false }, y: { min: 0, max: most, format: v => nf(v) + ' s' }, bottom: 3.2 });
        f.line([[-.6, c.epsilon], [ms.length * 2 - .4, c.epsilon]], css('--soft'), { 'stroke-dasharray': '8 5', 'stroke-width': 1.5 });
        xs.forEach(([m, x, kind]) => {
          f.text(f.X(x), f.B + 1.25 * f.r, kind, { 'text-anchor': 'middle' });
          (kind === 'fiksno' ? m.fixed_runs : m.runs).forEach((r, i, a) => {
            const px = x + (i - (a.length - 1) / 2) * .13;
            f.dot(px, r.width, r.hit ? color(m.method) : css('--surface'), `${METHOD[m.method]}, ${kind}\nReplikacija ${r.rep}: ±${nf(r.width, 1)} s\n${r.hit ? 'Cilj dostignut' : 'Cilj nije dostignut'}` + (r.calls ? `\n${r.calls} simulacija` : ''), .36);
            if (!r.hit) f.s.append(svg('circle', { cx: f.X(px), cy: f.Y(r.width), r: .32 * f.r, fill: 'none', stroke: color(m.method), 'stroke-width': .15 * f.r, 'pointer-events': 'none' }));
          });
        });
        ms.forEach((m, i) => f.text(f.X(i * 2 + .5), f.B + 2.6 * f.r, SHORT[m.method], { 'text-anchor': 'middle', 'font-weight': 500 }));
      },
      extra: el('p', { class: 'note', style: 'margin-top:.4rem' }, 'Pun krug: cilj dostignut. Prazan krug: cilj nije dostignut.'),
      table: [['Metoda', 'Repl.', 'Traženo', 'Izvršeno sa pilotom', '± (s)', 'Vreme (s)', 'Cilj'], ms.flatMap(m => m.runs.map(r => [SHORT[m.method], r.rep, r.requested, r.calls, nf(r.width, 1), nf(r.time, 2), r.hit ? 'da' : 'ne']))],
      source: c.source
    };
  });
  const adaptTable = el('div', { class: 'card big' });
  const adapt = el('div', { class: 'grid adapt' }, A.length ? [width, adaptTable] : need(false, 'adaptive_replications.csv'));
  const chooser = el('span', { class: 'field' }, 'Metode', control(() => Object.keys(METHOD).map(m => [m, SHORT[m]]), () => null, change(m => {
    S.methods.has(m) ? S.methods.size > 1 && S.methods.delete(m) : S.methods.add(m);
  })));
  const spreadPick = el('span', { class: 'field' }, 'Metoda', control(() => Object.keys(METHOD).map(m => [m, SHORT[m]]), () => S.spread, change(v => { S.spread = v; })));
  const epsPick = el('span', { class: 'field' }, 'Cilj ε', control(() => epsilons.map(e => [e, nf(e) + ' s']), () => S.eps, change(v => { S.eps = v; if (!A.some(a => a.epsilon === v && a.pilot === S.pilot)) S.pilot = A.find(a => a.epsilon === v).pilot; })));
  const pilotPick = el('span', { class: 'field' }, 'Pilot', control(() => pilots.map(p => [p, String(p), !A.some(a => a.pilot === p && a.epsilon === S.eps)]), () => S.pilot, change(v => { S.pilot = v; })));
  const node = el('section', { id: 'risk' },
    el('div', { class: 'head' }, el('h2', {}, 'Monte Carlo & Risk'),
      control(() => [['variance','Varijansa i RE'],['methods', 'Poređenje'], ['spread', 'Raspodela i rizik'], ['adaptive', 'Adaptivno']], () => S.tab.risk, change(v => { S.tab.risk = v; }), 'tabs'),
      chooser, spreadPick, epsPick, pilotPick),
    comparison, methods, riskView, adapt);
  node.refresh = () => {
    const t = S.tab.risk;
    methods.hidden = t !== 'methods'; riskView.hidden = spreadPick.hidden = t !== 'spread'; adapt.hidden = epsPick.hidden = pilotPick.hidden = t !== 'adaptive'; comparison.hidden = t !== 'variance'; chooser.hidden = ['spread','variance'].includes(t);
    chooser.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', S.methods.has(Object.keys(METHOD)[i])));
    if (D) {
      const d = D.methods[S.spread], w = d.weights;
      stat.replaceChildren(el('h3', {}, 'Mere rizika'), table(['', 'Vrednost'], [['Očekivano trajanje', nf(d.mean, 1) + ' s'], [`Verovatnoća kašnjenja`, pct(d.late)], ['VaR 95%', nf(d.var95, 1) + ' s'], ['CVaR 95%', nf(d.cvar95, 1) + ' s']]),
        el('p', { style: 'margin-top:1rem' }, 'CVaR 95% je očekivano trajanje u najnepovoljnijih 5% ishoda.'),
        el('p', { class: 'note', style: 'margin-top:.8rem' }, `${nf(d.n)} scenarija iz ${d.reps} replikacija. ` + (S.spread === 'stratified' ? `Stratumi po potražnji imaju verovatnoće 25%, 50% i 25%. Težina scenarija je ${w.length > 1 ? `od ${nf(w[0], 4)} do ${nf(w[w.length - 1], 4)}` : nf(w[0], 4)} i ulazi u histogram i sve mere.` : 'Svi scenariji imaju istu težinu.')),
        el('p', { class: 'note aux', style: 'margin-top:.8rem' }, `Jedan ishod je prosek šest turista u jednom scenariju. U sve tri metode zajedno potražnja je ${D.demand.low} puta niska, ${D.demand.normal} puta srednja i ${D.demand.high} puta visoka.`));
    }
    if (A.length) {
      const c = config(), ms = c.methods.filter(m => S.methods.has(m.method));
      const row = (name, f) => [name, ...ms.map(f)];
      const hits = (a, b) => el('span', { class: a === b ? 'hit' : 'miss' }, `${a === b ? '✓' : '!'} ${a} od ${b}`);
      adaptTable.replaceChildren(el('h3', {}, 'Adaptivno i fiksni budžet'), el('p', { class: 'note', style: 'margin:.2rem 0 .5rem' }, `${c.label}. Prosek po replikacijama, ${niti(c.threads)}, najviše ${c.limit} simulacija.`),
        table(['', ...ms.map(m => SHORT[m.method])], [
          row('Potrebno u glavnoj fazi', m => nf(m.requested, 1)), row('Izvršeno, sa pilotom', m => nf(m.calls, 1)), row('Vreme, sa pilotom', m => nf(m.time, 2) + ' s'),
          row('Preciznost (±)', m => nf(m.width, 1) + ' s'), row('Cilj dostignut', m => hits(m.hits, m.reps)), row('Zaustavio budžet', m => `${m.capped} od ${m.reps}`),
          row(`Fiksno, simulacija`, m => nf(m.fixed_calls)), row('Fiksno, vreme', m => nf(m.fixed_time, 2) + ' s'), row('Fiksno, preciznost (±)', m => nf(m.fixed_width, 1) + ' s'), row('Fiksno, cilj dostignut', m => hits(m.fixed_hits, m.reps)),
          row('Razlika u vremenu', m => (m.time < m.fixed_time ? '−' : '+') + pct(Math.abs(1 - m.time / m.fixed_time),2))]),
        ...ms.filter(m=>m.method==='antithetic').map(m=>el('strong',{class:'callout'},`Antitetički · ${m.hits}/${m.reps} pogodaka, ${m.reps-m.hits} promašaja · ${nf(m.calls,1)} poziva · ${pct(Math.abs(1-m.time/m.fixed_time),2)} ${m.time<m.fixed_time?'kraće':'duže'} vreme`)),
        el('p', { class: 'note', style: 'margin-top:.55rem' }, 'Mali pilot može potceniti varijansu. Uz promašaje nema dokaza o uštedi pri istoj preciznosti. Ni svi pogoci ne garantuju uspeh.'));
    }
  };
  return node;

}

/* ---------- Route Optimization ---------- */
const BRIEF = { baseline: 'Početna', nearest_neighbor: 'Najbliži', two_opt: '2-opt', exact: 'Potpuna' };
function routes() {
  const Q = R.routes.scores, stopsList = [...new Set(Q.map(r => r.stops))].sort(), lambdas = [...new Set(Q.map(r => r.weight))].sort((a, b) => a - b);
  const ids = Object.keys(ALGO), row = (m, split = 'validation', w = 1, stops = S.stops) => Q.find(r => r.method === m && r.split === split && r.weight === w && r.stops === stops && r.criterion === 'cvar95');
  const canvas = el('canvas', { role: 'img', 'aria-label': 'Izabrana ruta na mapi' }), side = el('div', { class: 'side' });
  const map = new CityMap(canvas, { focus: () => [-560, -1960, 1560, 980] });
  const badge = el('div', { class: 'badge' });
  const player = new Player(() => paint()); player.speed = 200;
  const recorded = () => { const o = row(S.algo).route; return ['normal', 'initial', 'nearest'].map(k => DATA['replay_' + k]).find(r => r && r.order.join(' > ') === o); };
  const play = el('button', { class: 'go', onclick: () => player.toggle() }), where = el('span', { class: 'note' });
  function paint() {
    if (DATA.summaryOnly) return compareOrders(rankPanel, row('baseline'), row(S.algo));
    if (!DATA.map) { play.hidden = true; badge.textContent = ALGO[S.algo]; where.textContent = 'Nedostaje dashboard/data/map.json. Redosled i rezultati su u tabeli desno.'; return; }
    const ctx = map.start(); if (!ctx) return;
    const order = row(S.algo).route.split(' > '), legs = routePath(order), c = color(S.algo), run = recorded(), r = rem();
    const others = [...new Set(ids.map(m => row(m).route))].filter(o => o !== order.join(' > '));
    const moving = run && player.t > 0, trip = run?.trips[0];
    if (legs) legs.forEach(l => map.path(ctx, l, c, .34 * r, moving ? .3 : .85));
    else map.path(ctx, order.map(n => DATA.map.attractions.find(a => a.name === n).at), c, .16 * r);
    // Departure can precede the first recorded position. Do not invent a point.
    const track = moving && run.tourists.find(q => q.id === trip.id);
    const t = moving && trip.depart + player.t;
    const now = track && touristAt(track, t);
    if (now) {
      const walked = track.parts.flatMap(p => p[2]).filter(p => p[0] <= t).map(p => [p[1], p[2]]);
      if (walked.length) map.path(ctx, [...walked, now.at], c, .4 * r);
      map.stops(ctx, order, c, S.algo === 'nearest_neighbor' ? css('--ink') : '#fff', now.done ? 99 : now.stop);
      if (!now.done) map.dot(ctx, now.at[0], now.at[1], .5 * r, '#13242f', .14 * r);
    } else map.stops(ctx, order, c, S.algo === 'nearest_neighbor' ? css('--ink') : '#fff');
    if (run) player.end = trip.arrive - trip.depart;
    play.hidden = !run; play.textContent = player.on ? 'Pauza' : player.t >= player.end && player.t ? 'Ponovo' : 'Pusti obilazak';
    where.textContent = !legs ? 'Shematski prikaz redosleda, prave linije nisu pešačke putanje.' : moving ? `Interpolirani replay turiste · ${clock(player.t)}, sa posetama.` : 'Putanja iz snimka · vreme u tabeli je procena sa matrica.';
    badge.textContent = ALGO[S.algo] + (others.length ? '' : ', isti redosled kod svih algoritama');
  }
  const small = (title, value, label, take) => card(() => {
    const data = ids.map(m => row(m)), v = data.map(value);
    return {
      title, take: take && take(), draw: box => bars(box, data.map((d, i) => ({ name: BRIEF[d.method], note: `${ALGO[d.method]}: ${label(v[i])}`, value: v[i], color: color(d.method), label: label(v[i]) })), { labelWidth: 4.3, valueWidth: 4.4, thick: 1 }),
      table: [['Algoritam', title], data.map((d, i) => [ALGO[d.method], label(v[i])])], source: R.routes.source
    };
  });
  const minis = el('div', { class: 'minis' },
    small('Očekivano trajanje', r => r.mean_s, v => nf(v) + ' s'),
    small('Rizik, CVaR 95%', r => r.cvar95_s, v => nf(v) + ' s'),
    small('Broj evaluacija ruta', r => r.train_evaluations, v => nf(v)),
    small('Vreme optimizacije', r => r.train_solver_ms * 1000, v => nf(v, 1) + ' µs'));
  const rankPanel = el('div', {class:'rank-panel'});
  const mapView = el('div', { class: 'grid routes' },
    DATA.summaryOnly ? rankPanel : el('div', { class: 'stage' }, el('div', { class: 'mapbox' }, canvas, badge, el('span', { class: 'osm' }, '© OpenStreetMap contributors, ODbL')), el('div', { class: 'transport' }, play, where)), side, minis);

  /* Risk weight */
  const five = Math.max(...stopsList);
  const lamChart = card(() => {
    const data = ids.map(m => row(m, 'validation', S.lambda)), max = Math.max(...ids.flatMap(m => lambdas.map(w => row(m, 'validation', w).objective_s)));
    return {
      title: `J(R) = E[T] + ${nf(S.lambda, S.lambda % 1 ? 1 : 0)} · CVaR95`, take: 'Pun deo trake je očekivano trajanje, svetliji deo je dodatak za rizik. Manja vrednost je bolja.',
      draw: box => bars(box, data.map(d => ({ name: ALGO[d.method], value: d.objective_s, label: nf(d.objective_s) + ' s', parts: [{ value: d.mean_s, color: color(d.method) }, { value: S.lambda * d.cvar95_s, color: color(d.method), opacity: .45 }], note: `${ALGO[d.method]}\nE[T] ${nf(d.mean_s, 1)} s\nCVaR95 ${nf(d.cvar95_s, 1)} s\nJ ${nf(d.objective_s, 1)} s` })), { max, labelWidth: 9.5, valueWidth: 5.5, thick: 1.5 }),
      table: [['Algoritam', 'E[T] (s)', 'CVaR95 (s)', 'J (s)'], data.map(d => [ALGO[d.method], nf(d.mean_s, 1), nf(d.cvar95_s, 1), nf(d.objective_s, 1)])], source: R.routes.source
    };
  });
  const chosen = el('div', { class: 'card' });
  const spreadCard = card(() => {
    const items = [...new Map(ids.map(m => [row(m).route, m])).entries()].map(([route, m]) => [m === 'exact' && row('two_opt').route === route ? 'two_opt' : m, R.routes.spread[route]]).filter(q => q[1]);
    const lo = Math.min(...items.map(i => i[1].low)), hi = Math.max(...items.map(i => i[1].low + i[1].width * i[1].mass.length)), n = row('baseline').n;
    const same = row('two_opt').route === row('exact').route;
    const name = m => m === 'two_opt' && same ? '2-opt i potpuna pretraga' : ALGO[m];
    const a = R.routes.spread[row('baseline').route], b = R.routes.spread[row('two_opt').route], apart = b.low + b.width * b.mass.length <= a.low;
    return {
      title: 'Raspodela trajanja na izdvojenim matricama', take: `${n} nezavisnih matrica, koje nisu korišćene pri izboru.` + (apart ? ' Najsporiji scenario izabrane rute brži je od najbržeg scenarija početne.' : ''),
      legend: items.map(([m]) => [color(m), name(m)]),
      draw(box) {
        const f = frame(box, { x: { min: lo, max: hi, ticks: ticks(lo, hi, 6), label: 'Trajanje ture bez poseta (s)' }, y: { min: 0, max: Math.max(...items.flatMap(i => i[1].mass)) * 1.1, format: v => pct(v, 0) } });
        for (const [m, h] of items) h.mass.forEach((v, i) => {
          if (!v) return; const x = h.low + i * h.width;
          f.hover(f.add('rect', { x: f.X(x) + 1, y: f.Y(v), width: f.X(x + h.width) - f.X(x) - 2, height: f.B - f.Y(v), fill: color(m), 'fill-opacity': .8, rx: 2 }), `${name(m)}\n${nf(x)} do ${nf(x + h.width)} s\n${pct(v)} scenarija`);
        });
      },
      table: [['Algoritam', 'Sredina', 'SD', 'VaR95', 'CVaR95'], ids.map(m => row(m)).map(d => [ALGO[d.method], nf(d.mean_s, 1), nf(d.sd_s, 1), nf(d.var95_s, 1), nf(d.cvar95_s, 1)])], source: R.routes.spread_source
    };
  });
  const full = el('div', { class: 'card big' });
  const lamView = el('div', { class: 'grid lam' }, lamChart, chosen, spreadCard, full);
  const stopPick = el('span', { class: 'field' }, 'Međustanice', control(() => stopsList.map(s => [s, String(s)]), () => S.stops, change(v => { S.stops = v; player.on = false; player.t = 0; })));
  const lamPick = el('span', { class: 'field' }, 'Težina rizika λ', control(() => lambdas.map(l => [l, nf(l, l % 1 ? 1 : 0)]), () => S.lambda, change(v => { S.lambda = v; })));
  const V = R.routes.validation, direct = el('div',{class:'report'});
  const base = V.rows.baseline, selected = V.rows.exact;
  direct.append(el('h3',{}, 'Direktna provera punim simulatorom · pet međustanica'),
    el('strong',{class:'saving'}, `${nf(-V.delta/60,2)} min · ${pct(-V.delta/base.mean_s,2)} kraće`),
    el('p',{},`Tri redosleda u istih ${V.n} novih scenarija, po šest turista. Kretanje i čekanje bez vremena poseta. Rok je ${nf(base.deadline_s/60)} min za prosek grupe.`),
    table(['Redosled','Sredina (min)','SD (min)','Kašnjenje','Završeno'],['baseline','nearest_neighbor','exact'].map(k=>{
      const r=V.rows[k];return [k==='exact'?'Izabrani (2-opt i potpuna)':ALGO[k],nf(r.mean_s/60,2),nf(r.sd_s/60,2),pct(r.p_late),r.completed+'/'+r.planned];
    })),
    el('p',{},'Poseban ogled za obe kampanje. Proverena su tri kandidata. Globalni optimum u punom simulatoru ostaje nepoznat.'),
    el('p',{class:'note'},V.source));
  const node = el('section', { id: 'routes' },
    el('div', { class: 'head' }, el('h2', {}, 'Route Optimization'), control(() => [['map', 'Rute i algoritmi'], ['lambda', 'Uticaj rizika'], ['direct','Puni simulator']], () => S.tab.routes, change(v => { S.tab.routes = v; }), 'tabs'), stopPick, lamPick), mapView, lamView, direct);
  node.refresh = () => {
    const onMap = S.tab.routes === 'map';
    direct.hidden = S.tab.routes !== 'direct';
    stopPick.hidden = !direct.hidden;
    mapView.hidden = !onMap; lamView.hidden = lamPick.hidden = S.tab.routes !== 'lambda';
    if (!direct.hidden) {player.on=false; return;}
    if (onMap) {
      const d = row(S.algo), e = row('exact'), b = row('baseline'), order = d.route.split(' > '), same = d.route === e.route;
      const verdict = S.algo === 'two_opt' && same ? `2-opt je ovde našao isti redosled kao potpuna pretraga, uz ${d.train_evaluations} umesto ${e.train_evaluations} evaluacija. To nije garancija za druge ture.`
        : S.algo === 'exact' ? 'Potpuna pretraga ocenjuje svaki mogući redosled, pa je rezultat optimalan na trening scenarijima.'
        : S.algo === 'baseline' ? 'Zadati redosled bez optimizacije, referenca za poređenje.'
        : `Na treningu je vrednost cilja ${pct(d.train_gap_pct / 100)} iznad optimuma.`;
      side.replaceChildren(
        el('div', { class: 'algos' }, ids.map(m => el('button', { 'aria-pressed': String(S.algo === m), onclick: () => { S.algo = m; player.on = false; player.t = 0; refresh(); } }, key(color(m)), ALGO[m]))),
        el('ol', { class: 'order', style: `--c:${color(S.algo)};--on:${S.algo === 'nearest_neighbor' ? '#13242f' : '#fff'}` }, order.map((o, i) => el('li', {}, el('i', {}, i + 1), place(o)))),
        el('dl', { class: 'stats' }, [['Očekivano trajanje', `${nf(d.mean_s, 1)} s` + (d.route === b.route ? '' : ` (−${pct(1 - d.mean_s / b.mean_s,2)})`)], ['Standardna devijacija', nf(d.sd_s, 1) + ' s'], ['VaR 95%', nf(d.var95_s, 1) + ' s'], ['CVaR 95%', nf(d.cvar95_s, 1) + ' s'], [`Verovatnoća prekoračenja 3.000 s`, pct(d.p_late, 0)], ['Evaluacija ruta', nf(d.train_evaluations)], ['Vreme optimizacije', nf(d.train_solver_ms * 1000, 1) + ' µs']].flatMap(([a, v]) => [el('dt', {}, a), el('dd', {}, v)])),
        el('p', {}, verdict), el('p', { class: 'note aux' }, `Ocena na ${d.n} nezavisnih matrica scenarija. Ruta je izabrana na drugih ${row('exact', 'train').n}. Iste matrice u obe kampanje. Bez poseta.`));
      paint();
      return;
    }
    player.on = false;
    const picks = lambdas.map(w => row('exact', 'train', w).route), stable = new Set(picks).size === 1;
    const orders = [...new Set(picks)];
    chosen.replaceChildren(el('h3', {}, 'Optimalna ruta za svako λ'),
      el('p', { class: 'verdict', style: 'margin:.6rem 0 .9rem' }, stable ? 'Povećanje λ ne menja izabrani redosled.' : 'Izabrani redosled zavisi od λ.'),
      el('div', { class: 'chosen' }, orders.flatMap(o => [el('b', {}, 'λ = ' + lambdas.filter((_, i) => picks[i] === o).map(l => nf(l, l % 1 ? 1 : 0)).join('; ')), el('span', {}, o.split(' > ').map(place).join(' → '))])),
      stable ? el('p', { class: 'note', style: 'margin-top:.9rem' }, row('exact').route === best(ids.map(m => row(m)), r => r.cvar95_s).route ? 'U ovom skupu ista ruta ima najnižu sredinu i CVaR95.' : '') : null);
    full.replaceChildren(el('h3',{},'Izdvojene matrice'),el('p',{style:'margin:1rem 0'},'Izbor i validacija koriste različite skupove. Standard i Extended ponavljaju iste matrice. Za pet međustanica postoji i zasebna provera bez matrične aproksimacije.'),
      el('button',{class:'go',onclick:()=>{S.tab.routes='direct';refresh();}},'Puni simulator'));








  };
  node.leave = () => { player.on = false; };
  return node;
}

/* ---------- Methodology ---------- */
function methodology() {
  const block = (title, ...kids) => el('article', {}, el('h3', {}, title), kids.map(k => typeof k === 'string' ? el('p', {}, k) : k));
  const list = (...items) => el('ul', {}, items.map(i => el('li', {}, i)));
  const C = R.campaign, h = R.hpc.hardware, main = R.hpc.series, sizes = [...new Set(R.mc.points.map(p => p.n))];
  const date = new Date(C.started);
  return el('section', { id: 'methodology' }, el('div', { class: 'head' }, el('h2', {}, 'Methodology')),
    el('div', { class: 'method' },
      block('Arhitektura sistema', 'C++17 simulator, Monte Karlo modul i optimizator čine jedan tok. Ova stranica samo čita njihove izlazne fajlove i ne pokreće eksperimente.'),
      block('Generisanje scenarija', 'Svaki scenario dobija devet uniformnih brojeva. Oni određuju nivo potražnje, intenzitet tri vrste saobraćaja, četiri brzine i trajanje poseta.'),
      block('OpenMP paralelizacija', 'Paralelna je petlja po scenarijima, sa rasporedom dynamic i blokom 1. Mreža se učitava jednom i niti je samo čitaju. Svaki scenario ima svoje stanje i seed, pa rezultat ne zavisi od broja niti.'),
      block('Dve definicije vremena', 'Blok obuhvata simulacije i matrice. Ceo ogled uključuje i serijsko učitavanje mape, statistiku i upis. Ubrzanje se uvek računa unutar iste definicije.'),
      block('Antitetičko uzorkovanje', 'Scenariji idu u parovima, sa ulazima U i 1 − U. Standardna greška računa se iz proseka parova.'),
      block('Stratifikovano uzorkovanje', 'Uzorak je podeljen po potražnji na stratume verovatnoće 25%, 50% i 25%. Sve mere koriste težine scenarija.'),
      block('Adaptivno uzorkovanje', 'Pilot procenjuje varijansu i bira veličinu novog, nezavisnog uzorka. Cilj je poluširina intervala 1,96 · SE ≤ ε. Pilot ulazi u ukupan trošak.'),
      block('Statističke mere rizika', list('Kašnjenje: udeo scenarija u kojima je prosek turista duži od 3.000 s.', 'VaR 95%: najmanje trajanje sa kumulativnom masom od bar 95%.', 'CVaR 95%: očekivano trajanje u najnepovoljnijih 5% ishoda.')),
      block('Algoritmi optimizacije', 'Potpuna pretraga ocenjuje sve permutacije. Najbliži sused gradi jednu rutu. 2-opt polazi od nje i okreće delove rute dok ima poboljšanja. Cilj je J(R) = E[T] + λ · CVaR95.', 'Rute se biraju na trening scenarijima, a ocenjuju na nezavisnim.'),
      block('Eksperimentalne konfiguracije', list(`Kampanja „${C.mode}“, ${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}.` + (C.checks ? ` ${nf(C.checks.jobs)} koraka i ${nf(C.checks.actual_calls)} simulacija.` : ''), `Skaliranje: ${main.map(s => s.n).join(' i ')} scenarija, ${main[0]?.reps} merenja po tački.`, `Metode: N = ${sizes.join(', ')}, ${R.mc.points[0].reps} replikacija.`, `${String(h.cpu).replace(/\((R|TM)\)/g, '')}, Windows 11.`, 'Smoke i minimal su preliminarne provere.')),
      DATA.summaryOnly ? block('Direktna validacija', 'Tri redosleda, 20 uparenih scenarija i po šest turista. Merimo kretanje i čekanje bez trajanja poseta.') : block('Snimci simulacije', 'Mapa i kretanje potiču iz pet pokretanja simulatora (configs/dashboard), po jedno za svaku konfiguraciju. Služe za prikaz i ne ulaze u merenja brzine ni u statistiku.'),
      block('Ograničenja istraživanja', list(...['Potražnja, semafori i širine trotoara su pretpostavke, bez terenske kalibracije.', 'Osetljivost na pojedinačne ulaze nije izolovana.',
        `${R.mc.points[0].reps} replikacija je malo za pouzdano poređenje varijansi, posebno za CVaR.`, !R.mc.reference && 'Nema nezavisne referentne vrednosti sa velikim brojem scenarija.',
        'Rok od 3.000 s ima smisla samo za turu sa tri međustanice.', 'Brzina je merena na jednom laptopu. Temperatura i frekvencija nisu beležene.'].filter(Boolean))),
      block('Izvori i ponovljeni uzorci', el('p', {}, 'Kampanja ', el('code', {}, C.name), '. Prvih deset replikacija i matrice se ponavljaju. Uzorci se ne sabiraju.'),
        el('p', {}, 'Tabele ispod grafikona dostupne su preko dugmeta „Podaci“. Zasebni ogled je u results/figures/task5/summary.csv.'))),
    R.missing.length || DATA.absent ? el('div', { class: 'missing' }, 'Nedostaju fajlovi: ' + [...R.missing, ...(DATA.absent || [])].join(', ')) : null);
}
