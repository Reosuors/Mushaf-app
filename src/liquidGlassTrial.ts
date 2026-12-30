/**
 * Liquid Glass trial bridge.
 * Mushaf's colours, palette and layout stay exactly as they are; this only
 * applies the kit's theme to the existing UI: glass material on Mushaf's own
 * panels, the kit's floating pill tab bar on Mushaf's own nav element, and the
 * kit's segmented control / slider / toggle components on Mushaf's own inputs.
 * Nothing is moved, removed or recoloured.
 */
declare global {
  interface Window { LiquidGlass?: { init: (root?: ParentNode) => void } }
}

const TOKENS = ['--bg2', '--bg3', '--bg4'];

function canonical(color: string): string {
  const probe = document.createElement('div');
  probe.style.color = color.trim();
  document.body.appendChild(probe);
  const out = getComputedStyle(probe).color;
  probe.remove();
  return out;
}

let lastKey = '';

/* A glass pane needs a pane's size. Small chips, labels and pill badges that
   happen to share a surface colour must keep their own flat paint, otherwise
   every one of them grows a gold hairline box around its text. */
const MIN_PANE_W = 132;
const MIN_PANE_H = 52;

function tagSurfaces(wanted: Set<string>) {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
    if (el.tagName === 'HTML' || el.tagName === 'BODY') continue;
    // Inputs keep their own paint: a backdrop-filter on an input would lift it
    // above its absolutely-positioned icon siblings (that hid the search icon).
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') continue;
    // Full-screen surfaces carry their own paint and must stay opaque.
    if (el.hasAttribute('data-lg-skip') || el.closest('[data-lg-skip]')) continue;
    const s = getComputedStyle(el);
    const rounded = parseFloat(s.borderRadius) >= 8 || parseFloat(s.borderTopLeftRadius) >= 8;
    const r = el.getBoundingClientRect();
    const paneSized = r.width >= MIN_PANE_W && r.height >= MIN_PANE_H;
    if (wanted.has(s.backgroundColor) && rounded && paneSized) {
      el.classList.add('lg-surface');
    } else if (el.classList.contains('lg-surface')) {
      // It shrank or was restyled (a sheet switching to its running view, for
      // one): drop the pane so no orphan frame is left behind.
      el.classList.remove('lg-surface');
    }
  }
}

function tagNav(): string {
  const nav = document.getElementById('bottom-navigation-bar');
  if (!nav) return '';
  nav.classList.add('lg-tabbar');
  if (!nav.querySelector('.lg-tabbar__indicator')) {
    const ind = document.createElement('span');
    ind.className = 'lg-tabbar__indicator';
    nav.insertBefore(ind, nav.firstChild);
  }
  let active: Element | null = null;
  nav.querySelectorAll('button').forEach((b) => {
    b.classList.add('lg-tab');
    const on = b.className.includes('gold2');
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) active = b;
  });
  // The kit measures from the page direction; Mushaf sets direction on its own
  // wrapper, so mirror it onto the root.
  const dir = getComputedStyle(nav).direction === 'rtl' ? 'rtl' : 'ltr';
  if (document.documentElement.dir !== dir) document.documentElement.dir = dir;
  return (active ? (active as Element).id : 'none') + '|' + dir + '|' + nav.clientWidth;
}

function tagSegmented(): string {
  const out: string[] = [];
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
    if (el.closest('#bottom-navigation-bar') || el.classList.contains('lg-segmented')) continue;
    const btns = Array.from(el.querySelectorAll<HTMLElement>(':scope > button, :scope > * > button'));
    if (btns.length < 2 || btns.length > 5) continue;
    const s = getComputedStyle(el);
    const radius = parseFloat(s.borderRadius);
    const display = s.display;
    const bgBefore = s.backgroundColor;
    if (radius < 10 || display !== 'flex') continue;
    // A real segmented control: equal-width neighbours sharing one track.
    // A loose row of chips (different widths, one filled) keeps its own look.
    const widths = btns.map((b) => b.getBoundingClientRect().width);
    const max = Math.max(...widths);
    const min = Math.min(...widths);
    if (!max || (max - min) / max > 0.2) continue;
    // A real segmented control spans its row. A narrow two-button switch inside
    // a tight card would overflow once the kit's own padding is applied, so it
    // keeps its own layout.
    if (el.getBoundingClientRect().width < 200) {
      el.classList.remove('lg-segmented');
      continue;
    }
    const fills = btns.map((b) => getComputedStyle(b).backgroundColor);
    el.classList.add('lg-segmented');
    btns.forEach((b, i) => {
      // Pin each button's own colour before the kit's component CSS can reset it.
      if (fills[i] && fills[i] !== 'rgba(0, 0, 0, 0)') b.style.backgroundColor = fills[i];
      if (!b.hasAttribute('aria-selected')) {
        b.setAttribute('aria-selected', b.className.includes('gold') ? 'true' : 'false');
      }
    });
    if (bgBefore && bgBefore !== 'rgba(0, 0, 0, 0)') el.style.backgroundColor = bgBefore;
    out.push(String(btns.length));
  }
  return out.join(',');
}

function tagDialogs() {
  document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]').forEach((d) => {
    d.classList.add('lg-sheet');
    d.classList.add('lg-dialog');
  });
}

function tagInputs() {
  // Sliders and toggles live inside settings sheets. The kit wraps them in its
  // own track/thumb, which changes their look, so they are left to their own
  // component wiring rather than auto-tagged here.
}

export function installLiquidGlass() {
  if (!document.getElementById('lg-trial-bg')) {
    const backdrop = document.createElement('div');
    backdrop.id = 'lg-trial-bg';
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.appendChild(backdrop);
  }

  const cs = getComputedStyle(document.documentElement);
  const wanted = new Set(TOKENS.map((t) => canonical(cs.getPropertyValue(t))).filter(Boolean));

  const mo = new MutationObserver(() => schedule());

  const sweep = () => {
    mo.disconnect();
    try {
      tagSurfaces(wanted);
      const key = tagNav() + '|' + tagSegmented();
      tagDialogs();
      tagInputs();
      if (key !== lastKey) {
        lastKey = key;
        window.LiquidGlass?.init(document);
      }
    } finally {
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    }
  };

  let timer = 0;
  function schedule() {
    window.clearTimeout(timer);
    timer = window.setTimeout(sweep, 90);
  }

  sweep();
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  window.addEventListener('load', schedule);
  window.addEventListener('resize', schedule);
}
