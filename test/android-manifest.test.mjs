import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('Android preparation registers the media service and both permissions even with preexisting location permission', () => {
  const root = mkdtempSync(join(tmpdir(), 'mushaf-manifest-'));
  try {
    const app = join(root, 'android/app');
    const src = join(app, 'src/main');
    const java = join(src, 'java/com/ahmad/mushaf');
    mkdirSync(java, { recursive: true });
    mkdirSync(join(root, 'scripts'));
    cpSync('scripts/prepare-widget-android.py', join(root, 'scripts/prepare-widget-android.py'));
    cpSync('android-widget', join(root, 'android-widget'), { recursive: true });
    writeFileSync(join(java, 'MainActivity.java'), 'package com.ahmad.mushaf;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {}\n');
    writeFileSync(join(app, 'build.gradle'), '');
    const manifest = join(src, 'AndroidManifest.xml');
    writeFileSync(manifest, `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
      <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
      <application></application>
    </manifest>`);
    for (let i = 0; i < 2; i++) {
      const r = spawnSync('python3', [join(root, 'scripts/prepare-widget-android.py')], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr || String(r.error || ''));
    }
    const text = readFileSync(manifest, 'utf8');
    for (const name of ['ACCESS_FINE_LOCATION', 'RECORD_AUDIO', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK']) {
      assert.equal(text.split(`android:name="android.permission.${name}"`).length - 1, 1, name);
    }
    assert.equal(text.split('android:name="android.speech.RecognitionService"').length - 1, 1);
    assert.match(readFileSync(join(java, 'MainActivity.java'), 'utf8'), /registerPlugin\(RecitePlugin\.class\)/);
    // The manifest now declares the service fully qualified (the leading-dot form resolved to a
    // class Android could not find), so accept either spelling and require the media playback type.
    assert.match(text, /android:name="(?:\.|com\.ahmad\.mushaf\.)PlaybackService"[^>]+android:foregroundServiceType="mediaPlayback"/);
    assert.match(readFileSync(join(java, 'MainActivity.java'), 'utf8'), /registerPlugin\(AudioServicePlugin\.class\)/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
