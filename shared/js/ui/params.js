// Parameter panel generated from a param schema. Built once; sync() updates values + visibility.
// Shared by every tool. Double-click a label to reset that param to its default.
//
// schema = {
//   params: [{ key, group, type: number|enum|bool|color|text, label, default, ... , when(values) }],
//   groups: ['Algorithm', ...], closedGroups: ['Mask'],
//   algos: { key: { label, family } }, familyLabels: { family: 'Section title' },  // for the 'algo' param
//   help: { key: 'tooltip' }, swatches: ['#fff', ...],
// }

const isVisible = (p, values) => !p.when || p.when(values);

/**
 * @param {HTMLElement} root
 * @param {object} schema
 * @param {(key:string, value:any, opts:{coalesce:boolean}) => void} onChange
 * @param {(p:object, v:any) => any} coerce schema-aware value coercion
 */
export function createParamPanel(root, schema, onChange, coerce) {
  const { params: PARAMS, groups: GROUPS, closedGroups = [], help: HELP = {} } = schema;
  const SWATCHES = schema.swatches || ['#ffffff', '#000000', '#1257ff', '#1a1aff', '#5aa0ff', '#f2c9a6', '#d0507e'];
  const ctx = { HELP, SWATCHES, coerce, schema };
  const rows = new Map(); // key → { row, set(v) }
  root.innerHTML = '';

  for (const group of GROUPS) {
    const det = document.createElement('details');
    det.className = 'pgroup';
    det.open = !closedGroups.includes(group);
    det.innerHTML = `<summary class="label">${group}</summary><div class="rows"></div>`;
    const box = det.querySelector('.rows');
    for (const p of PARAMS.filter((x) => x.group === group)) {
      const r = p.key === 'algo' && schema.algos ? algoControl(p, onChange, schema) : control(p, onChange, ctx);
      rows.set(p.key, r);
      box.appendChild(r.row);
    }
    root.appendChild(det);
  }

  return {
    sync(layer) {
      for (const p of PARAMS) {
        const r = rows.get(p.key);
        r.row.classList.toggle('hidden', !isVisible(p, layer));
        r.row.classList.toggle('changed', p.key !== 'algo' && layer[p.key] !== p.default);
        r.set(layer[p.key]);
      }
    },
  };
}

function rowShell(p, full, HELP) {
  const row = document.createElement('div');
  row.className = 'prow' + (full ? ' full' : '');
  const label = document.createElement('label');
  label.textContent = p.label;
  if (HELP[p.key]) label.title = HELP[p.key];
  row.appendChild(label);
  return { row, label };
}

function control(p, onChange, { HELP, SWATCHES, coerce }) {
  const emit = (v, coalesce = false) => onChange(p.key, coerce(p, v), { coalesce });

  if (p.type === 'number') {
    const { row, label } = rowShell(p, false, HELP);
    const range = document.createElement('input');
    range.type = 'range';
    range.min = p.min; range.max = p.max; range.step = p.step;
    const num = document.createElement('input');
    num.className = 'num';
    num.inputMode = 'decimal';
    const fmt = (v) => (p.step >= 1 ? String(Math.round(v)) : (+v).toFixed(2));
    range.addEventListener('input', () => { num.value = fmt(range.value); emit(+range.value, true); });
    num.addEventListener('change', () => emit(parseFloat(num.value)));
    num.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const mult = e.shiftKey ? 10 : 1;
      emit(parseFloat(num.value) + (e.key === 'ArrowUp' ? 1 : -1) * p.step * mult, true);
    });
    label.addEventListener('dblclick', () => emit(p.default));
    row.append(range, num);
    return {
      row,
      set(v) {
        if (document.activeElement !== range) range.value = v;
        if (document.activeElement !== num) num.value = fmt(v);
      },
    };
  }

  if (p.type === 'enum' && p.options.length <= 4) {
    const { row, label } = rowShell(p, true, HELP);
    const seg = document.createElement('div');
    seg.className = 'seg';
    const btns = p.options.map((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.optionLabels?.[o] || o;
      b.title = b.textContent;
      b.addEventListener('click', () => emit(o));
      seg.appendChild(b);
      return b;
    });
    label.addEventListener('dblclick', () => emit(p.default));
    row.appendChild(seg);
    return { row, set(v) { btns.forEach((b, i) => b.classList.toggle('on', p.options[i] === v)); } };
  }

  if (p.type === 'enum') {
    const { row, label } = rowShell(p, true, HELP);
    const sel = document.createElement('select');
    sel.className = 'input';
    for (const o of p.options) sel.add(new Option(p.optionLabels?.[o] || o, o));
    sel.addEventListener('change', () => emit(sel.value));
    label.addEventListener('dblclick', () => emit(p.default));
    row.appendChild(sel);
    return { row, set(v) { sel.value = v; } };
  }

  if (p.type === 'bool') {
    const { row, label } = rowShell(p, true, HELP);
    const t = document.createElement('button');
    t.type = 'button';
    t.className = 'toggle';
    let cur = false;
    t.addEventListener('click', () => emit(!cur));
    label.addEventListener('dblclick', () => emit(p.default));
    row.appendChild(t);
    return { row, set(v) { cur = v; t.classList.toggle('on', v); } };
  }

  if (p.type === 'text') {
    const { row, label } = rowShell(p, true, HELP);
    const inp = document.createElement('input');
    inp.className = 'input';
    inp.spellcheck = false;
    inp.maxLength = p.maxLength || 64;
    inp.title = 'Du plus clair au plus dense';
    inp.addEventListener('input', () => inp.value && emit(inp.value, true));
    label.addEventListener('dblclick', () => emit(p.default));
    row.appendChild(inp);
    return { row, set(v) { if (document.activeElement !== inp) inp.value = v; } };
  }

  if (p.type === 'color') {
    const { row, label } = rowShell(p, true, HELP);
    const wrap = document.createElement('div');
    wrap.className = 'color-row';
    const pick = document.createElement('input');
    pick.type = 'color';
    const hex = document.createElement('input');
    hex.className = 'hex';
    hex.spellcheck = false;
    pick.addEventListener('input', () => emit(pick.value, true));
    hex.addEventListener('change', () => emit(hex.value.startsWith('#') ? hex.value : '#' + hex.value));
    const swatches = document.createElement('div');
    swatches.className = 'swatches';
    wrap.append(pick, hex, swatches);
    for (const c of SWATCHES) {
      const s = document.createElement('button');
      s.type = 'button';
      s.className = 'sw';
      s.style.background = c;
      s.title = c;
      s.addEventListener('click', () => emit(c));
      swatches.appendChild(s);
    }
    label.addEventListener('dblclick', () => emit(p.default));
    row.appendChild(wrap);
    return {
      row,
      set(v) {
        if (document.activeElement !== pick) pick.value = v;
        if (document.activeElement !== hex) hex.value = v;
      },
    };
  }
}

function algoControl(p, onChange, { algos: ALGOS, familyLabels: FAMILY_LABELS = {} }) {
  const row = document.createElement('div');
  row.className = 'algo-grid';
  const btns = {};
  let lastFam = null;
  for (const [k, a] of Object.entries(ALGOS)) {
    const famLabel = FAMILY_LABELS[a.family] || '';
    if (famLabel && famLabel !== lastFam) {
      const f = document.createElement('div');
      f.className = 'fam';
      f.textContent = famLabel;
      row.appendChild(f);
      lastFam = famLabel;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = a.label;
    b.title = a.label;
    b.addEventListener('click', () => onChange('algo', k, { coalesce: false }));
    row.appendChild(b);
    btns[k] = b;
  }
  return { row, set(v) { for (const k in btns) btns[k].classList.toggle('on', k === v); } };
}
