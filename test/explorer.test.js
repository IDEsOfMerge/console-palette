'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  loadThemeDataset,
  jacobiEigenSymmetric,
  computeClassicalMds2d,
  enrichDatasetWithSimilarity,
} = require('../scripts/generate-explorer');

const ROOT_DIR = path.join(__dirname, '..');

describe('explorer: Classical MDS & eigensolver math', () => {
  it('recovers exact eigenvalues and orthogonal eigenvectors on a symmetric matrix', () => {
    const A = [
      [4, 1, 1],
      [1, 3, 0],
      [1, 0, 2],
    ];
    const eigs = jacobiEigenSymmetric(A);
    assert.equal(eigs.length, 3);
    // Eigenvalues sorted descending and sum equals trace (4 + 3 + 2 = 9)
    assert.ok(eigs[0].val >= eigs[1].val && eigs[1].val >= eigs[2].val);
    const trace = eigs.reduce((s, e) => s + e.val, 0);
    assert.ok(Math.abs(trace - 9) < 1e-8, `Expected trace 9, got ${trace}`);
    // Verify A * v = lambda * v for each eigenpair
    for (const { val, vec } of eigs) {
      for (let i = 0; i < 3; i++) {
        const av = A[i][0] * vec[0] + A[i][1] * vec[1] + A[i][2] * vec[2];
        assert.ok(Math.abs(av - val * vec[i]) < 1e-7);
      }
    }
  });

  it('reconstructs pairwise Euclidean distances up to rigid transform via computeClassicalMds2d', () => {
    // 4 points forming a 3x4 rectangle in 2D
    const pts = [
      [0, 0],
      [3, 0],
      [3, 4],
      [0, 4],
    ];
    const D = pts.map((a) => pts.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])));
    const { coords, v1, v2 } = computeClassicalMds2d(D);
    assert.ok(Math.abs(v1 + v2 - 100) < 0.2, `2D rectangle should explain ~100% variance, got ${v1 + v2}`);
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const dRec = Math.hypot(coords[i][0] - coords[j][0], coords[i][1] - coords[j][1]);
        assert.ok(Math.abs(dRec - D[i][j]) < 1e-5, `Distance (${i},${j}) mismatch: ${dRec} vs ${D[i][j]}`);
      }
    }
  });
});

describe('explorer: 78-theme CIEDE2000 similarity & MDS metadata invariants', () => {
  const dataset = loadThemeDataset();
  const mdsMeta = enrichDatasetWithSimilarity(dataset);

  it('computes valid Light (39) and Dark (38 polychromatic + Game Boy Dark outlier) MDS coordinates', () => {
    assert.equal(dataset.length, 78);
    assert.ok(mdsMeta.light.v1 > 20 && mdsMeta.light.v2 > 10 && mdsMeta.light.v1 + mdsMeta.light.v2 <= 100);
    assert.ok(mdsMeta.dark.v1 > 20 && mdsMeta.dark.v2 > 10 && mdsMeta.dark.v1 + mdsMeta.dark.v2 <= 100);

    const lightThemes = dataset.filter((t) => t.mode === 'light');
    const darkThemes = dataset.filter((t) => t.mode === 'dark');
    assert.equal(lightThemes.length, 39);
    assert.equal(darkThemes.length, 39);

    for (const t of dataset) {
      assert.ok(t.mds, `Missing mds metadata on ${t.slug}`);
      if (t.slug === 'gameboy-dark') {
        assert.equal(t.mds.outlier, true);
        assert.ok(t.mds.meanDe > 35 && t.mds.meanDe < 50);
      } else {
        assert.equal(Boolean(t.mds.outlier), false);
        assert.ok(Number.isFinite(t.mds.x) && Number.isFinite(t.mds.y));
        assert.ok(t.mds.nx >= 0 && t.mds.nx <= 1);
        assert.ok(t.mds.ny >= 0 && t.mds.ny <= 1);
      }
    }

    // Consistent semantic pole orientation: Xbox on +x, NES on +y in both modes
    const bySlug = new Map(dataset.map((t) => [t.slug, t]));
    assert.ok(bySlug.get('xbox-light').mds.x > 0);
    assert.ok(bySlug.get('xbox-dark').mds.x > 0);
    assert.ok(bySlug.get('nes-light').mds.y > 0);
    assert.ok(bySlug.get('nes-dark').mds.y > 0);
  });

  it('populates sorted non-self same-mode nearest neighbors and polychromatic farthest neighbor for every theme', () => {
    const bySlug = new Map(dataset.map((t) => [t.slug, t]));
    for (const t of dataset) {
      assert.equal(t.neighbors.length, 4, `${t.slug} should have 4 nearest neighbors`);
      for (let i = 0; i < t.neighbors.length; i++) {
        const nb = t.neighbors[i];
        assert.notEqual(nb.slug, t.slug);
        assert.equal(bySlug.get(nb.slug).mode, t.mode);
        assert.ok(nb.de > 0);
        if (i > 0) assert.ok(nb.de >= t.neighbors[i - 1].de);
      }
      assert.ok(t.farthest && t.farthest.slug !== t.slug);
      assert.notEqual(t.farthest.slug, 'gameboy-dark');
      assert.ok(t.farthest.de >= t.neighbors[t.neighbors.length - 1].de);
    }

    // Known close hardware siblings pair directly
    assert.equal(bySlug.get('switch2-dark').neighbors[0].slug, 'switch-dark');
    assert.equal(bySlug.get('genesis-light').neighbors[0].slug, 'mastersystem-light');
  });
});

const vm = require('node:vm');

function hasExternalResourceUrl(html) {
  if (/<(?:script|img)\b[^>]+(?:src|href)=["']https?:\/\//i.test(html)) return true;
  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  return linkTags.some(
    (tag) => /\bhref=["']https?:\/\//i.test(tag) && !/\brel=["']canonical["']/i.test(tag)
  );
}

describe('explorer: built HTML bundles & export formats', () => {
  for (const rel of ['site/index.html', 'assets/explorer/explorer.html']) {
    it(`${rel} embeds MDS map, neighbor bar, all 8 export formats, OKLab |ΔL|, disclaimer, and zero external resources`, () => {
      const html = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      assert.ok(html.includes('id="map-strip"'));
      assert.ok(html.includes('id="mds-svg"'));
      assert.ok(html.includes('id="neighbor-bar"'));
      assert.ok(html.includes('const MDS_META = '));
      assert.ok(html.includes('<th>OKLab |ΔL|</th>'));
      assert.ok(html.includes('function oklabDeltaL('));
      assert.ok(html.includes('Independent tribute — not affiliated with or endorsed by any hardware manufacturer.'));
      assert.ok(html.includes('https://github.com/IDEsOfMerge/console-palette/releases/latest'));
      assert.equal(html.includes('vscode:extension/'), false, `${rel} must not contain broken vscode:extension/ link`);
      for (const opt of ['vscode', 'ghostty', 'wezterm', 'alacritty', 'windowsterminal', 'kitty', 'iterm2', 'css']) {
        assert.ok(html.includes(`value="${opt}"`), `${rel} missing export option "${opt}"`);
      }
      assert.equal(hasExternalResourceUrl(html), false);
    });
  }

  it('site/index.html includes canonical link, Twitter Card metadata, and properly escaped meta ampersands', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'site', 'index.html'), 'utf8');
    assert.ok(html.includes('<link rel="canonical" href="https://idesofmerge.github.io/console-palette/" />'));
    assert.ok(html.includes('<meta name="twitter:title"'));
    assert.ok(html.includes('<meta name="twitter:description"'));
    const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
    for (const tag of metaTags) {
      assert.equal(/&(?!(?:amp|lt|gt|quot|#39|#x[0-9a-f]+|#[0-9]+);)/i.test(tag), false, `Unescaped & in meta tag: ${tag}`);
    }
  });

  it('parseUrlHash safely decodes valid hashes and never throws on malformed percent-encoding like #%E0%A4%A', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'site', 'index.html'), 'utf8');
    const safeDecodeMatch = html.match(/function safeDecode\([\s\S]*?\n      \}/);
    const parseHashMatch = html.match(/function parseUrlHash\([\s\S]*?\n      \}/);
    assert.ok(safeDecodeMatch, 'Expected safeDecode function in site/index.html');
    assert.ok(parseHashMatch, 'Expected parseUrlHash function in site/index.html');

    const sandbox = {};
    vm.runInNewContext(`${safeDecodeMatch[0]}\n${parseHashMatch[0]}\nthis.parseUrlHash = parseUrlHash;`, sandbox);

    assert.deepEqual(
      { ...sandbox.parseUrlHash('#playdate-light&compare=atari2600-light&cvd=deutan&map=light') },
      { slug: 'playdate-light', compare: 'atari2600-light', cvd: 'deutan', map: 'light' }
    );
    assert.doesNotThrow(() => sandbox.parseUrlHash('#%E0%A4%A'));
    assert.deepEqual({ ...sandbox.parseUrlHash('#%E0%A4%A') }, { slug: '%E0%A4%A' });
    assert.deepEqual(
      { ...sandbox.parseUrlHash('#snes-dark&compare=%E0%A4%A&%E0%A4%A=bad') },
      { slug: 'snes-dark', compare: '%E0%A4%A', '%E0%A4%A': 'bad' }
    );
    assert.deepEqual({ ...sandbox.parseUrlHash('') }, {});
  });
});
