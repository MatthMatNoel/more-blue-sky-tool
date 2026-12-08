// Generic preset storage for any tool: localStorage + JSON import/export.
// A preset is { id, name, savedAt, format, ...payload }. The tool decides the payload
// (e.g. { layers } or { params }) and must normalize it on load, so presets survive schema changes.

export function createPresetStore({ key, app, format = 1, validate = () => true }) {
  const valid = (p) => p && typeof p.name === 'string' && validate(p);
  const newId = () => 'u-' + Math.random().toString(36).slice(2, 10);

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(raw) ? raw.filter(valid) : [];
    } catch {
      return [];
    }
  }

  function save(list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  /** Same name → overwritten. */
  function add(name, payload) {
    const list = load();
    const existing = list.find((p) => p.name === name);
    const entry = { id: existing?.id || newId(), name, format, savedAt: Date.now(), ...payload };
    save(existing ? list.map((p) => (p.id === existing.id ? entry : p)) : [...list, entry]);
    return entry;
  }

  function remove(id) {
    save(load().filter((p) => p.id !== id));
  }

  function exportJSON() {
    return JSON.stringify({ app, format, presets: load() }, null, 2);
  }

  /** Merge presets from JSON text. Same name → replaced. Returns count imported. */
  function importJSON(text) {
    const data = JSON.parse(text);
    if (data && data.app && data.app !== app) throw new Error(`Presets for "${data.app}", not "${app}"`);
    const incoming = (Array.isArray(data) ? data : data.presets || [data]).filter(valid);
    const list = load();
    for (const p of incoming) {
      const entry = { ...p, id: newId(), format, savedAt: Date.now() };
      const i = list.findIndex((x) => x.name === p.name);
      if (i >= 0) list[i] = entry; else list.push(entry);
    }
    save(list);
    return incoming.length;
  }

  return { load, add, remove, exportJSON, importJSON };
}
