// Layer stack list: select, show/hide, duplicate, delete, drag to reorder. Top of list = top of stack.

import { ALGOS } from '../schema.js';

/**
 * @param {HTMLElement} ul
 * @param {object} actions { select(id), toggle(id), duplicate(id), remove(id), move(fromIdx, toIdx) }
 */
export function renderLayerList(ul, layers, selectedId, actions) {
  ul.innerHTML = '';
  layers.forEach((l, idx) => {
    const li = document.createElement('li');
    li.draggable = true;
    li.className = (l.id === selectedId ? 'active ' : '') + (l.visible ? '' : 'hidden-layer');
    li.innerHTML = `
      <button class="eye" title="Afficher / masquer">${l.visible ? '◉' : '○'}</button>
      <span class="swatch" style="background:${l.color}"></span>
      <span class="lname"></span>
      <span class="litem-actions">
        <button class="mini" data-a="dup" title="Dupliquer">⧉</button>
        <button class="mini danger" data-a="del" title="Supprimer">✕</button>
      </span>`;
    const name = li.querySelector('.lname');
    name.textContent = l.name;
    const small = document.createElement('small');
    small.textContent = ALGOS[l.algo].label.replace(/ \(.*\)$/, '');
    name.appendChild(small);

    li.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (e.target.closest('.eye')) actions.toggle(l.id);
      else if (a === 'dup') actions.duplicate(l.id);
      else if (a === 'del') actions.remove(l.id);
      else actions.select(l.id);
    });

    li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/layer', String(idx)); e.dataTransfer.effectAllowed = 'move'; });
    li.addEventListener('dragover', (e) => {
      if (!e.dataTransfer.types.includes('text/layer')) return;
      e.preventDefault();
      li.classList.add('drag-over');
    });
    li.addEventListener('dragleave', () => li.classList.remove('drag-over'));
    li.addEventListener('drop', (e) => {
      li.classList.remove('drag-over');
      const from = parseInt(e.dataTransfer.getData('text/layer'), 10);
      if (Number.isFinite(from) && from !== idx) actions.move(from, idx);
      e.preventDefault();
      e.stopPropagation();
    });
    ul.appendChild(li);
  });
}
