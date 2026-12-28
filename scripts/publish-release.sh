#!/usr/bin/env bash
# Create a draft with no carried-forward assets; promote only when every direct package is freshly built.
set -euo pipefail
VERSION="$1"; FILE="$2"; NAME="$3"; TAG="v$VERSION"
[[ "$VERSION" =~ ^1\.0\.[0-9]+$ ]] || { echo 'Invalid release version' >&2; exit 2; }
case "$NAME" in Mushaf.apk|Mushaf-Setup.exe|Mushaf.dmg|Mushaf.aab|Mushaf-linux-x86_64.AppImage) ;; *) exit 2;; esac
export GH_REPO="${GITHUB_REPOSITORY:?}"
stage=$(mktemp -d); trap 'rm -rf -- "$stage"' EXIT
cp "$FILE" "$stage/$NAME"
current=$(gh release view --json tagName -q .tagName 2>/dev/null || true)
if [[ "$current" =~ ^v1\.0\.([0-9]+)$ ]] && (( 10#${VERSION##*.} <= 10#${BASH_REMATCH[1]} )); then
  echo 'Will not change a latest or older release.' >&2; exit 1
fi
for attempt in 1 2 3 4 5; do
  if gh release view "$TAG" >/tmp/mushaf-release-present 2>&1; then break; fi
  if gh release create "$TAG" --title "Mushaf $VERSION" --target "$GITHUB_SHA" --draft --latest=false --notes 'في تحديث جديد لمصحف.'; then break; fi
  sleep "$((attempt * 3))"
done
own_sha=$(gh release view "$TAG" --json targetCommitish -q .targetCommitish)
[[ "$own_sha" == "$GITHUB_SHA" ]] || { echo 'Existing release has another commit; stopping.' >&2; exit 1; }
gh release upload "$TAG" "$stage/$NAME#Mushaf $VERSION" --clobber
if gh release view "$TAG" --json assets | jq -e --arg label "Mushaf $VERSION" '
  [.assets[] | select(.label == $label and .size > 0 and .state == "uploaded") | .name] as $names
  | (["Mushaf.apk","Mushaf-Setup.exe","Mushaf.dmg"] - $names | length) == 0' ; then
  gh release edit "$TAG" --draft=false --latest
else
  echo 'Still a draft: waiting for the other fresh direct builds.'
fi
