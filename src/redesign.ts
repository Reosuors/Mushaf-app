import mosque from './kit/mosque-night.svg?raw';

/** Paints the reference mockup's night scene behind the whole app. */
export function installRedesignBackdrop() {
  const host = document.getElementById('lg-trial-bg');
  if (!host || host.dataset.mosque) return;
  host.innerHTML = mosque;
  host.dataset.mosque = '1';
}
