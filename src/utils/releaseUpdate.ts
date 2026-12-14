export const RELEASE_API = 'https://api.github.com/repos/Reosuors/Mushaf-app/releases/latest';
export const DOWNLOAD_URL = 'https://mishafapp32.vercel.app/download';
export type ReleaseAsset = 'Mushaf.apk' | 'Mushaf-Setup.exe' | 'Mushaf.dmg';

function versionParts(value: unknown): number[] | null {
  if (typeof value !== 'string' || !/^v?\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(value)) return null;
  return value.replace(/^v/, '').split('.').map(Number);
}

/** A carried-forward installer is deliberately unlabeled. Only announce a fresh platform build. */
export function availableUpdate(installed: string, release: unknown, asset: ReleaseAsset): string | null {
  if (!release || typeof release !== 'object') return null;
  const r = release as { tag_name?: unknown; draft?: boolean; prerelease?: boolean; assets?: unknown };
  if (r.draft || r.prerelease || !Array.isArray(r.assets)) return null;
  const current = versionParts(installed);
  const next = versionParts(r.tag_name);
  if (!current || !next) return null;
  const diff = next.findIndex((n, i) => n !== current[i]);
  if (diff < 0 || next[diff] < current[diff]) return null;
  const version = next.join('.');
  const label = `Mushaf ${version}`;
  const ready = r.assets.some((a) => a && a.name === asset && a.state === 'uploaded' && a.size > 0 && a.label === label);
  return ready ? version : null;
}
