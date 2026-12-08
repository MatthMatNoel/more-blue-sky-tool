// Phone support shared by tools: bottom-sheet tabs, long-press, saving files.
// Layout itself is in shared/css/ui.css (@media max-width: 760px).

export const MOBILE_QUERY = '(max-width: 760px)';
export const isMobile = () => matchMedia(MOBILE_QUERY).matches;

/**
 * Adds a tab bar under the stage. On phones only one side panel is shown at a time;
 * tapping the active tab collapses the sheet to give the preview the full height.
 * @param {HTMLElement} layout the .layout element
 * @param {{ label: string, panel: HTMLElement }[]} tabs
 */
export function setupMobileTabs(layout, tabs) {
  const nav = document.createElement('nav');
  nav.className = 'mobile-tabs';
  const buttons = tabs.map((t, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t.label;
    b.addEventListener('click', () => select(i, true));
    nav.appendChild(b);
    return b;
  });
  layout.appendChild(nav);

  let current = 0;
  function select(i, fromTap) {
    const collapsed = layout.classList.contains('sheet-collapsed');
    if (fromTap && i === current && !collapsed) {
      layout.classList.add('sheet-collapsed');
    } else {
      layout.classList.remove('sheet-collapsed');
      current = i;
    }
    tabs.forEach((t, k) => t.panel.classList.toggle('mobile-active', k === current));
    buttons.forEach((b, k) => b.classList.toggle('on', k === current && !layout.classList.contains('sheet-collapsed')));
  }
  select(0, false);
  return { select: (i) => select(i, false) };
}

/**
 * Press and hold on an element (touch or mouse). Cancelled if the finger moves (scrolling).
 */
export function onLongPress(el, start, end, delay = 220) {
  let timer = 0, active = false, x = 0, y = 0;
  const cancel = () => {
    clearTimeout(timer);
    if (active) { active = false; end(); }
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return; // desktop has Space / the Compare button
    x = e.clientX; y = e.clientY;
    timer = setTimeout(() => { active = true; start(); }, delay);
  });
  el.addEventListener('pointermove', (e) => {
    if (!active && Math.hypot(e.clientX - x, e.clientY - y) > 10) clearTimeout(timer);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => el.addEventListener(t, cancel));
  el.addEventListener('contextmenu', (e) => { if (active) e.preventDefault(); });
}

/**
 * Save a file. On phones, opens the share sheet when possible (→ "Save image", Files…),
 * otherwise falls back to a normal download.
 */
export async function saveFile(blob, filename) {
  if (isMobile() && navigator.canShare) {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return; // user closed the sheet
        // NotAllowedError (gesture expired after a long export) → plain download
      }
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
