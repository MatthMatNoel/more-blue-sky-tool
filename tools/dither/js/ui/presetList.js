// Preset list: built-ins + user presets. Click = replace stack, "+" = append layers.

import { BUILTIN, loadUserPresets } from '../presets.js';

/**
 * @param {object} actions { apply(preset), append(preset), remove(id) }
 */
export function renderPresetList(ul, actions) {
  ul.innerHTML = '';
  const user = loadUserPresets();

  const section = (title) => {
    const li = document.createElement('li');
    li.className = 'sep';
    li.textContent = title;
    ul.appendChild(li);
  };

  const item = (p) => {
    const li = document.createElement('li');
    li.title = `${p.layers.length} calque${p.layers.length > 1 ? 's' : ''}`;
    li.innerHTML = `<span class="pname"></span><span class="ptag">${p.layers.length}</span>
      <button class="mini" data-a="add" title="Ajouter les calques au-dessus">+</button>
      ${p.builtin ? '' : '<button class="mini danger" data-a="del" title="Supprimer">✕</button>'}`;
    li.querySelector('.pname').textContent = p.name;
    li.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'add') actions.append(p);
      else if (a === 'del') actions.remove(p);
      else actions.apply(p);
    });
    ul.appendChild(li);
  };

  if (user.length) {
    section('Mes presets');
    user.forEach(item);
  }
  section('Inclus');
  BUILTIN.forEach(item);
}
