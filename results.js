// The public page has no coordinates, individual trajectories or media.
function durationComparison() {
  const v = R.routes.validation;
  const labels = [['baseline','Početna ruta'], ['nearest_neighbor','Najbliži sused'], ['exact','Izabrana ruta']];
  return el('button', {class:'duration-panel', onclick: () => {
    S.tab.routes = 'direct';
    go('routes');
  }},
    el('span', {class:'eyebrow'}, 'Puni simulator  /  ' + v.n + ' uparenih scenarija'),
    el('strong', {}, nf(-v.delta / 60, 2) + ' min kraće'),
    el('span', {}, 'Prosečno trajanje obilaska bez vremena poseta'),
    ...labels.map(([id, name]) => {
      const seconds = v.rows[id].mean_s;
      return el('span', {class:'duration-row'}, name,
        el('b', {}, nf(seconds / 60, 2) + ' min'),
        el('span', {class:'track'}, el('i', {style:'width:' + 100 * seconds / v.rows.baseline.mean_s + '%'})));
    }),
    el('span', {class:'more'}, 'Pogledaj direktnu validaciju'));
}

function compareOrders(box, base, selected) {
  const a = base.route.split(' > ').slice(1,-1);
  const b = selected.route.split(' > ').slice(1,-1);
  const ink = color(selected.method);
  const lines = svg('svg', {viewBox:'0 0 300 300',preserveAspectRatio:'none','aria-hidden':'true'});
  const y = i => (i + .5) * 300 / a.length;
  a.forEach((name, i) => {
    const j = b.indexOf(name);
    lines.append(svg('path', {d:`M0 ${y(i)} C125 ${y(i)} 175 ${y(j)} 300 ${y(j)}`,
      stroke:i===j ? '#9eadb6' : ink, fill:'none', 'stroke-width':3}));
  });
  const column = (order, c) => el('ol', {style:'--accent:'+c}, order.map((name,i) =>
    el('li',{},el('b',{},i+1),place(name))));
  box.replaceChildren(el('h3',{},'Redosled između Trga republike i Slavije'),
    el('div',{class:'rank-titles'},el('strong',{},'Početna ruta'),el('strong',{},ALGO[selected.method])),
    el('div',{class:'ranks'},column(a,color('baseline')),lines,column(b,ink)),
    el('p',{class:'note'},'Linije povezuju istu stanicu u dva redosleda. Brojevi označavaju mesto u obilasku.'));
}

function precisionSummary(c, ms, missed, runs) {
  const data = ms.flatMap(m => [
    [m.method,'Adaptivno',m.width,m.hits,m.reps],
    [m.method,'Fiksno',m.fixed_width,m.fixed_hits,m.reps]
  ]);
  return {
    title:'Prosečna poluširina 95% intervala',
    take:`Cilj ±${nf(c.epsilon)} s. Adaptivni postupak promašuje cilj u ${missed} od ${runs} pokretanja.`,
    draw: box => bars(box,data.map(([method,label,value,hits,reps]) => ({
      name:SHORT[method]+' · '+label.toLowerCase(), value, color:color(method),
      label:nf(value,2)+' s', note:`${METHOD[method]} · ${label}\n${hits}/${reps} pogodaka`
    })),{labelWidth:13,valueWidth:5}),
    table:[['Metoda','Budžet','± (s)','Pogoci'],data.map(([method,label,value,hits,reps]) =>
      [SHORT[method],label,nf(value,2),hits+'/'+reps])],
    source:c.source
  };
}
