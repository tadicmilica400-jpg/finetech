const SECTIONS = [['overview', 'Overview', overview], ['simulation', 'Urban Simulation', simulation], ['hpc', 'HPC Performance', hpc], ['risk', 'Monte Carlo & Risk', risk], ['routes', 'Route Optimization', routes], ['methodology', 'Methodology', methodology]];
// Demonstration order for the 3 to 5 minute presentation
const STEPS = [
  ['Problem: koliko traje obilazak grada?', 'simulation', () => { S.tab.simulation = 'replay'; S.run = DATA.replay_normal ? 'normal' : S.run; if (replayPlayer.t >= replayPlayer.end) replayPlayer.t = 0; replayPlayer.play(); }],
  ['Ubrzanje simulacije pomoću OpenMP-a', 'hpc', () => { S.time = 'total'; S.weak = false; }],
  ['Preciznost Monte Karlo metoda', 'risk', () => { S.tab.risk = 'variance'; S.conv = 'error'; S.metric = 'mean_s'; }],
  ['Neizvesnost i rizik', 'risk', () => { S.tab.risk = 'spread'; }],
  ['Pilot i ciljna preciznost', 'risk', () => { S.tab.risk = 'adaptive'; S.pilot = campaign === 'extended' ? 40 : 20; S.eps = 20; }],
  ['Izbor i poređenje ruta', 'routes', () => { S.tab.routes = 'map'; S.stops = Math.max(...R.routes.scores.map(r => r.stops)); S.algo = 'two_opt'; }],
  ['Direktna provera u simulatoru','routes',()=>{ S.tab.routes = 'direct'; }],
  ['Najvažniji rezultati', 'overview', () => {}]
];
if (DATA.summaryOnly) {
  SECTIONS.splice(SECTIONS.findIndex(([id]) => id === 'simulation'), 1);
  STEPS[0] = ['Koliko vremena štedi bolji redosled obilaska?', 'overview', () => {}];
}
const nodes = {};
let step = -1, began = 0;

function refresh() {
  paints.forEach(p => p());
  nodes[S.sec].refresh?.();
  redraw(nodes[S.sec]);
}
function go(id) {
  if (!nodes[id]) id = 'overview';
  if (S.sec !== id) nodes[S.sec].leave?.();
  S.sec = id;
  for (const k in nodes) nodes[k].classList.toggle('on', k === id);
  document.querySelectorAll('#nav button').forEach(b => b.dataset.go === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#main').scrollTop = 0;
  history.replaceState(null, '', '#' + id);
  refresh();
}
function show(i) {
  step = Math.max(0, Math.min(STEPS.length - 1, i));
  const [title, id, prepare] = STEPS[step];
  $('#step-title').textContent = title;
  $('#dots').replaceChildren(...STEPS.map((_, k) => el('i', { class: k === step ? 'on' : '' })));
  $('#dots').setAttribute('aria-label', `Korak ${step + 1} od ${STEPS.length}`);
  go(id); prepare(); refresh();
}
function present(on) {
  document.body.classList.toggle('present', on);
  if (on) {
    began = Date.now(); Object.assign(S, { metric: 'mean_s', series: R.hpc.series.at(-1).id, methods: new Set(Object.keys(METHOD)) }); show(0);
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    step = -1;
    if (document.fullscreenElement) document.exitFullscreen();
    refresh();
  }
}
const presenting = () => step >= 0;
setInterval(() => { if (presenting()) { const s = Math.floor((Date.now() - began) / 1000); $('#elapsed').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; } }, 500);

for (const [id, name, build] of SECTIONS) {
  try { nodes[id] = build(); } catch (error) {
    console.error(error);
    nodes[id] = el('section', { id }, el('div', { class: 'head' }, el('h2', {}, name)), el('div', { class: 'missing' }, 'Ova sekcija ne može da se prikaže jer joj nedostaju podaci: ' + error.message));
  }
  $('#main').append(nodes[id]);
  $('#nav').append(el('button', { 'data-go': id, onclick: () => go(id) }, name));
}
const filter = el('select', {id:'campaign', 'aria-label':'Kampanja'},
  el('option', {value:'extended'}, 'Extended'), el('option',{value:'standard'},'Standard'));
filter.value = campaign;
filter.onchange = () => {
  const url = new URL(location.href);
  url.searchParams.set('campaign',filter.value);
  location.assign(url);
};
$('#present').before(filter);
$('.brand').onclick = () => go('overview');
$('#present').onclick = () => present(true);
$('#leave').onclick = () => present(false);
$('#prev').onclick = () => show(step - 1);
$('#next').onclick = () => show(step + 1);
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && presenting()) present(false); });
addEventListener('keydown', e => {
  if (e.target.matches('input') || e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key;
  if (k === 'p' || k === 'P') present(!presenting());
  else if (presenting() && ['ArrowRight', 'PageDown'].includes(k)) { e.preventDefault(); show(step + 1); }
  else if (presenting() && ['ArrowLeft', 'PageUp'].includes(k)) { e.preventDefault(); show(step - 1); }
  else if (presenting() && k === 'Escape') present(false);
  else if (!presenting() && k >= '1' && k <= String(SECTIONS.length)) go(SECTIONS[k - 1][0]);
  else if (k === ' ' && S.sec === 'simulation' && S.tab.simulation === 'replay' && !e.target.matches('button')) { e.preventDefault(); replayPlayer.toggle(); }
});
let pending;
addEventListener('resize', () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(refresh); });
S.metric = 'mean_s';
document.fonts.ready.then(() => Promise.all(['400', '500', '600'].map(w => document.fonts.load(w + ' 16px Fira')))).then(() => go(location.hash.slice(1) || 'overview'), () => go('overview'));
go(location.hash.slice(1) || 'overview');
