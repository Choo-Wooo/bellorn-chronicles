// Server profile rules 1.1. Independent of the six-slot comparison score.
(() => {
  'use strict';
  // Class HP, weapon power/HP, +0 armor totals (primary, HP, armor, toughness).
  const jobs = [
    {id:13, name:'워로드', set:'도가니 기사', gear:[12, 9, 4.5, 3, 20, 16, 2]},
    {id:2, name:'버서커', set:'붉은 꽃의 검성', gear:[8, 9, 4.5, 5, 18, 12, 1]},
    {id:14, name:'템플러', set:'용살자', gear:[8, 9, 4.5, 5, 18, 14, 1]},
    {id:3, name:'레인저', set:'황금 사냥단', gear:[2, 9, 4, 5, 18, 12, 1]},
    {id:4, name:'호크아이', set:'황금 사냥단', gear:[2, 9, 4, 5, 18, 12, 1]},
    {id:5, name:'소서러', set:'어둠의 군주', gear:[0, 8.5, 4.4, 6, 18, 10, 1]},
    {id:6, name:'워록', set:'어둠의 군주', gear:[0, 8.5, 4.4, 6, 18, 10, 1]},
    {id:1, name:'팔라딘', set:'여명의 성흔', gear:[12, 8, 4.5, 5, 20, 11, 1]},
    {id:15, name:'샤먼', set:'여명의 성흔', gear:[4, 8, 4.5, 5, 20, 11, 1]}
  ];
  const magic = id => [1, 5, 6, 15].includes(id);
  function preset(id) {
    const [bonus, weapon, weaponHP, primary, hp, armor, toughness] = jobs.find(j => j.id === id).gear;
    const tank = id === 13, parts = 1.3675, set = 1.02 ** 15;
    const main = (magic(id) ? 8 : 6) + .15 * 29 + 3 + weapon * 1.03 ** 15
      + primary * parts + (tank ? 0 : 1.5 * set);
    const health = 20 + bonus + .2 * 29 + 6 + weaponHP * set + hp * parts + (tank ? 4 * set : 0);
    return {level:30, main:tank ? .85 * main : main, health, armor:armor * parts,
      toughness:toughness * parts, resource:.2};
  }

  // Axis, limit, full allocation before role/level adjustments (U, H, Ar, T, g).
  const axes = [
    ['농부', 150, [0,8,0,0,0]], ['어부', 150, [2,0,0,0,.12]],
    ['광부', 150, [0,0,4,2,0]], ['사냥꾼', 150, [4,0,0,0,0]],
    ['장인 전문화', 80, [1,2,0,0,0]], ['요리', 60, [0,2,0,0,.08]],
    ['탈것 조련', 60, [0,2,0,2,0]], ['거점 탐험', 80, [0,0,2,0,0]],
    ['시즌 1 이야기', 60, [1.5,0,0,0,0]], ['생활 도감', 60, [1.5,2,0,0,0]]
  ];
  const paths = {
    0:axes.map(() => 0), 100:[30,30,0,0,0,0,0,40,0,0],
    300:[60,60,60,60,0,0,0,60,0,0], 600:[110,110,110,110,40,20,20,80,0,0],
    1000:axes.map(axis => axis[1])
  };
  const curve = [[0,0], [100,.30], [300,2/3], [600,.85], [1000,1]];
  const sum = values => values.reduce((a,b) => a + b, 0);
  function growth(points) {
    if (points <= 0) return 0;
    for (let i = 1; i < curve.length; i++) {
      const [lo, start] = curve[i-1], [hi, end] = curve[i];
      if (points <= hi) return start + (end - start) * (points - lo) / (hi - lo);
    }
    return 1;
  }
  function calculate(id, {level, main, health, armor, toughness, resource}, points) {
    const tank = id === 13, priest = id === 1 || id === 15, a = tank ? .85 : 1;
    function role(u, h, ar, t, g) {
      const defense = 5*h + 14*ar + 20*t;
      return tank ? 1.9*defense + 16*u : 58*u + .64*defense + (priest ? 400*g : 0);
    }
    const raw = 100 + 40*level + role(main, health, armor, toughness, resource);
    const base = Math.round(raw), budget = Math.floor(18*base/82);
    const limits = [1, level/30, .30*health/16, .35*main/(10*a),
      (base + budget - raw) / role(10*a, 16, 6, 4, .20)];
    const k = Math.max(0, Math.min(...limits));
    const cause = ['', '레벨', '체력', '주력', 'CP 18%'][limits.indexOf(k)];
    const shared = .90 * growth(sum(points));
    const effects = [a,1,1,1,1].map((scale, stat) => scale * k * sum(
      axes.map(([, max, vector], i) => vector[stat] * (shared + .10 * points[i] / max))
    ));
    const final = Math.round(raw + role(...effects));
    return {base, final, effects, k, cause, share:100*(final-base)/final};
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {jobs, preset, paths, calculate};
    return;
  }

  const tabs = [...document.querySelectorAll('.profile-tabs button')];
  function activate(tab) {
    for (const item of tabs) {
      const active = item === tab;
      item.setAttribute('aria-selected', active);
      item.tabIndex = active ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !active;
    }
    tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', e => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
      e.preventDefault();
      activate(tabs[e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1-i]);
    });
  });

  const el = key => document.getElementById('profile-' + key);
  const format = (n, digits = 2) => n.toLocaleString('ko-KR', {maximumFractionDigits:digits});
  const job = el('job');
  for (const j of jobs) job.add(new Option(j.name + ' · ' + j.id, j.id));
  job.value = '5';
  const sliders = axes.map(([name,max], i) => {
    const label = document.createElement('label');
    const slider = document.createElement('input');
    Object.assign(slider, {type:'range', min:0, max, step:1, value:paths[300][i]});
    const value = document.createElement('b');
    label.append(name, value, slider);
    el('axes').append(label);
    return {slider, value};
  });
  const buttons = [...el('paths').children];
  const fields = Object.keys(preset(+job.value));
  const display = value => String(+value.toFixed(4));
  const outputs = ['base','final','gain','share','k','u','hp','ar','t','g'];
  function render() {
    const id = +job.value, input = preset(id);
    const primary = magic(id) ? '마력' : '공격력';
    el('stat').textContent = primary;
    el('main-label').textContent = primary + (magic(id) ? ' (M)' : ' (A)');
    const points = sliders.map(({slider,value}) => {
      value.textContent = slider.value + ' / ' + slider.max;
      return slider.valueAsNumber;
    });
    el('points').textContent = '영웅 점수 ' + format(sum(points)) + ' / 1,000점';
    for (const btn of buttons) {
      btn.setAttribute('aria-pressed', points.every((p,i) => p === paths[btn.dataset.points][i]));
    }
    // Keep full precision for each unedited preset field, even after other inputs change.
    const custom = fields.some(key => el(key).dataset.edited);
    el('equipment').textContent = custom ? '직접 입력 · 장비와 수련을 포함한 영웅의 가호 적용 전 수치'
      : 'S급 +15 · ' + jobs.find(j => j.id === id).set + ' 4세트 · 수련 29점';
    for (const field of fields) {
      if (el(field).dataset.edited) input[field] = el(field).valueAsNumber;
    }
    if (fields.some(key => !el(key).validity.valid || input[key] > Number.MAX_SAFE_INTEGER / 1000)) {
      outputs.forEach(key => el(key).textContent = '—');
      el('tip').textContent = '전투 레벨은 1~30의 정수로, 나머지 능력치는 0 이상의 유효한 숫자로 채워 주세요.';
      return;
    }
    const {base,final,share,k,cause,effects} = calculate(id,input,points);
    el('base').textContent = format(base);
    el('final').textContent = format(final);
    el('gain').textContent = '영웅의 가호 +' + format(final-base);
    el('share').textContent = share.toFixed(2) + '%';
    el('k').textContent = (cause ? cause + ' 보정 · ' : '') + format(k,4) + ' (' + format(100*k,1) + '%)';
    ['u','hp','ar','t','g'].forEach((key,i) => {
      el(key).textContent = '+' + format(effects[i], i === 4 ? 4 : 2);
    });
    el('hp').textContent += ' (하트 ' + format(effects[1]/2) + '칸)';
    el('tip').textContent = '영웅의 가호 비중은 증가한 CP를 최종 CP로 나눈 값입니다. 장비 비교 점수와 합산하지 않습니다.';
  }
  function loadPreset() {
    for (const [key,value] of Object.entries(preset(+job.value))) {
      el(key).value = display(value);
      delete el(key).dataset.edited;
    }
    render();
  }
  fields.forEach(key => el(key).addEventListener('input', () => {
    el(key).dataset.edited = 'true';
    render();
  }));
  job.addEventListener('change', loadPreset);
  el('preset').addEventListener('click', loadPreset);
  el('axes').addEventListener('input', render);
  buttons.forEach(btn => btn.addEventListener('click', () => {
    sliders.forEach(({slider},i) => slider.value = paths[btn.dataset.points][i]);
    render();
  }));
  loadPreset();
})();
