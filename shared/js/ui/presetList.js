// Preset list shared by tools: user presets + built-ins.
// Click = apply. Optional "+" = append (when actions.append is given). User presets get a delete button.

/**
 * @param {HTMLElement} ul
 * @param {{ builtin: object[], user: object[], meta?: (p) => string, actions: { apply, append?, remove } }} opts
 */
export function renderPresetList(ul, { builtin, user, meta, actions }) {
  ul.innerHTML = '';

  const section = (title) => {
    const li = document.createElement('li');
    li.className = 'sep';
    li.textContent = title;
    ul.appendChild(li);
  };

  const item = (p, isBuiltin) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="pname"></span><span class="ptag"></span>
      ${actions.append ? '<button class="mini" data-a="add" title="Ajouter les calques au-dessus">+</button>' : ''}
      ${isBuiltin ? '' : '<button class="mini danger" data-a="del" title="Supprimer">✕</button>'}`;
    li.querySelector('.pname').textContent = p.name;
    li.querySelector('.ptag').textContent = meta ? meta(p) : '';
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
    user.forEach((p) => item(p, false));
  }
  section('Inclus');
  builtin.forEach((p) => item(p, true));
}
