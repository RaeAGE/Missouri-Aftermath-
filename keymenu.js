// The settings page for keyboard and mouse: pick an action, press what should do it. Works with arrows or the mouse.
import { ACTIONS, binds, labelOf, listen, rebind, resetBinds } from './binds.js';

export function createKeyMenu(root) {
  const page = document.createElement('div');
  page.id = 'keys';
  page.innerHTML = '<div class="settings-title">KEYBOARD &amp; MOUSE</div>';
  root.append(page);
  let open = false, selected = 0, waiting = false;

  const rows = [...ACTIONS.map(([, name]) => name), 'Reset All Keys', 'Back'].map((name, i) => {
    const el = document.createElement('div');
    el.className = 'settings-row';
    el.innerHTML = '<span></span><kbd></kbd>';
    el.firstChild.textContent = name;
    // Released, not pressed: pressing here must not count as the new key.
    el.addEventListener('mouseup', (e) => { if (e.button === 0 && !waiting) { selected = i; use(); } });
    el.addEventListener('mouseenter', () => { if (!waiting && selected !== i) { selected = i; render(); } });
    page.append(el);
    return el;
  });
  const help = document.createElement('div');
  help.className = 'settings-help';
  page.append(help);

  function render() {
    rows.forEach((el, i) => {
      el.classList.toggle('selected', i === selected);
      if (ACTIONS[i]) el.lastChild.textContent = waiting && i === selected ? 'PRESS A KEY' : labelOf(binds[ACTIONS[i][0]]);
    });
    help.textContent = waiting ? 'Press any key, mouse button or wheel. Esc keeps the old one.' : 'Arrows and Enter, or click. A key already in use swaps places.';
  }
  function use() {
    if (selected === ACTIONS.length) resetBinds();
    else if (selected > ACTIONS.length) { close(); return; }
    else {
      waiting = true;
      listen((code) => { waiting = false; if (code !== 'Escape') rebind(ACTIONS[selected][0], code); render(); });
    }
    render();
  }
  function show() { open = true; selected = 0; waiting = false; root.classList.add('on-keys'); render(); }
  function close() { open = waiting = false; listen(null); root.classList.remove('on-keys'); }

  // `step`: 1 up, 2 down. `press`: confirm. `back`: leave.
  function update(step, press, back) {
    if (waiting) return;
    if (back) close();
    else if (step === 1 || step === 2) { selected = (selected + (step === 1 ? rows.length - 1 : 1)) % rows.length; render(); }
    else if (press) use();
  }
  return { show, close, update, isOpen: () => open };
}
