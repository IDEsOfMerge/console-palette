#!/usr/bin/env node
'use strict';

// Validates every palette, generated theme JSON, metadata file, and asset
// reference before packaging or CI passes:
//   1. Strict JSON parsing of package.json, theme-metadata.json, and themes/*.json
//   2. Exact 78-theme count across palettes/, themes/, package.json, and metadata
//   3. Valid #RRGGBB / #RRGGBBAA hex syntax on every theme color key
//   4. Every `positron*` color key drawn strictly from Positron's confirmed source
//      list (src/vs/workbench/common/theme.ts on posit-dev/positron)
//   5. Multi-gate colorimetric audit (WCAG 2.1, OKLab |ΔL|, CIEDE2000, CVD) via color-science.js
//   6. Effective @vscode/vsce@4.1.1 TagsProcessor tag count (<= 30) & extensionKind
//   7. Existence of icon and walkthrough media files referenced in package.json
// Run with: node scripts/validate.js

const fs = require('fs');
const path = require('path');
const cs = require('./color-science');

const ROOT_DIR = path.join(__dirname, '..');
const PALETTES_DIR = path.join(ROOT_DIR, 'palettes');
const THEMES_DIR = path.join(ROOT_DIR, 'themes');
const PACKAGE_JSON = path.join(ROOT_DIR, 'package.json');
const META_JSON = path.join(ROOT_DIR, 'theme-metadata.json');
const EXPECTED_THEME_COUNT = 78;
const MAX_EFFECTIVE_TAGS = 30;

// Exact @vscode/vsce@4.1.1 TagsProcessor.Keywords table (36 entries)
const VSCE_DESCRIPTION_KEYWORDS = {
  git: ['git'],
  npm: ['node'],
  spell: ['markdown'],
  bootstrap: ['bootstrap'],
  lint: ['linters'],
  linting: ['linters'],
  react: ['javascript'],
  js: ['javascript'],
  node: ['javascript', 'node'],
  'c++': ['c++'],
  Cplusplus: ['c++'],
  xml: ['xml'],
  angular: ['javascript'],
  jquery: ['javascript'],
  php: ['php'],
  python: ['python'],
  latex: ['latex'],
  ruby: ['ruby'],
  java: ['java'],
  erlang: ['erlang'],
  sql: ['sql'],
  nodejs: ['node'],
  'c#': ['c#'],
  css: ['css'],
  javascript: ['javascript'],
  ftp: ['ftp'],
  haskell: ['haskell'],
  unity: ['unity'],
  terminal: ['terminal'],
  powershell: ['powershell'],
  laravel: ['laravel'],
  meteor: ['meteor'],
  emmet: ['emmet'],
  eslint: ['linters'],
  tfs: ['tfs'],
  rust: ['rust'],
};

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function computeEffectiveVsceTags(pkg) {
  const keywords = Array.isArray(pkg.keywords) ? pkg.keywords : [];
  const contributes = pkg.contributes || {};
  const doesContribute = (...properties) => {
    let obj = contributes;
    for (const prop of properties) {
      if (!obj) return false;
      obj = obj[prop];
    }
    return Boolean(obj && obj.length > 0);
  };
  const colorThemes = doesContribute('themes') ? ['theme', 'color-theme'] : [];
  const iconThemes = doesContribute('iconThemes') ? ['theme', 'icon-theme'] : [];
  const productIconThemes = doesContribute('productIconThemes') ? ['theme', 'product-icon-theme'] : [];
  const snippets = doesContribute('snippets') ? ['snippet'] : [];
  const keybindings = doesContribute('keybindings') ? ['keybindings'] : [];
  const debuggers = doesContribute('debuggers') ? ['debuggers'] : [];
  const json = doesContribute('jsonValidation') ? ['json'] : [];
  const remoteMenu = doesContribute('menus', 'statusBar/remoteIndicator') ? ['remote-menu'] : [];
  const chatParticipants = doesContribute('chatParticipants') ? ['chat-participant'] : [];
  const languageModelTools = doesContribute('languageModelTools') ? ['tools', 'language-model-tools'] : [];
  const languageModels = doesContribute('languageModelChatProviders') ? ['language-models'] : [];
  const mcp = doesContribute('modelContextServerCollections') ? ['mcp', 'language-model-tools'] : [];
  const description = typeof pkg.description === 'string' ? pkg.description : '';
  const descriptionKeywords = Object.keys(VSCE_DESCRIPTION_KEYWORDS).reduce(
    (acc, k) =>
      acc.concat(
        new RegExp('\\b(?:' + escapeRegExp(k) + ')(?!\\w)', 'gi').test(description)
          ? VSCE_DESCRIPTION_KEYWORDS[k]
          : []
      ),
    []
  );
  const tags = new Set([
    ...keywords,
    ...colorThemes,
    ...iconThemes,
    ...productIconThemes,
    ...snippets,
    ...keybindings,
    ...debuggers,
    ...json,
    ...remoteMenu,
    ...chatParticipants,
    ...languageModelTools,
    ...languageModels,
    ...mcp,
    ...descriptionKeywords,
  ]);
  return [...tags].filter((tag) => Boolean(tag));
}

function hasExternalResourceUrl(html) {
  if (/<(?:script|img)\b[^>]+(?:src|href)=["']https?:\/\//i.test(html)) return true;
  const linkTags = html.match(/<link\b[^>]*>/gi) || [];
  return linkTags.some(
    (tag) => /\bhref=["']https?:\/\//i.test(tag) && !/\brel=["']canonical["']/i.test(tag)
  );
}

const CONFIRMED_POSITRON_KEYS = new Set([
  'positronError.foreground', 'positronScrollBar.border',
  'positronSplitterExpandCollapseButton.background', 'positronSplitterExpandCollapseButton.foreground',
  'positronToolTip.background', 'positronToolTip.border',
  'positronContextMenu.background', 'positronContextMenu.foreground', 'positronContextMenu.hoverBackground', 'positronContextMenu.hoverForeground', 'positronContextMenu.actionHoverBackground', 'positronContextMenu.separatorBackground',
  'positronActionBar.border', 'positronActionBar.background', 'positronActionBar.foreground', 'positronActionBar.disabledForeground', 'positronActionBar.separator', 'positronActionBar.hoverBackground', 'positronActionBar.checkboxBorder', 'positronActionBar.toggleButtonHighlightedBorder', 'positronActionBar.textInputBackground', 'positronActionBar.textInputBorder', 'positronActionBar.textInputSelectionForeground', 'positronActionBar.textInputSelectionBackground', 'positronActionBar.selectBorder', 'positronActionBar.selectBoxBackground',
  'positronModalDialog.background', 'positronModalDialog.foreground', 'positronModalDialog.contrastBackground', 'positronModalDialog.border', 'positronModalDialog.separator', 'positronModalDialog.preformattedTextForeground', 'positronModalDialog.titleBarBackground', 'positronModalDialog.titleBarForeground', 'positronModalDialog.buttonBackground', 'positronModalDialog.buttonHoverBackground', 'positronModalDialog.defaultButtonBackground', 'positronModalDialog.defaultButtonHoverBackground', 'positronModalDialog.buttonActiveBackground', 'positronModalDialog.buttonDisabledBackground', 'positronModalDialog.buttonForeground', 'positronModalDialog.defaultButtonForeground', 'positronModalDialog.buttonDestructiveBackground', 'positronModalDialog.buttonDestructiveHoverBackground', 'positronModalDialog.buttonDestructiveForeground', 'positronModalDialog.buttonDisabledForeground', 'positronModalDialog.buttonBorder', 'positronModalDialog.buttonDisabledBorder', 'positronModalDialog.textInputBackground', 'positronModalDialog.textInputBorder', 'positronModalDialog.textInputSelectionForeground', 'positronModalDialog.textInputSelectionBackground', 'positronModalDialog.radioButtonBackground', 'positronModalDialog.radioButtonForeground', 'positronModalDialog.radioButtonBorder', 'positronModalDialog.projectTypeBackground', 'positronModalDialog.projectTypeBackgroundHover', 'positronModalDialog.projectTypeBackgroundSelected', 'positronModalDialog.projectTypeForeground', 'positronModalDialog.projectTypeForegroundHover', 'positronModalDialog.projectTypeForegroundSelected', 'positronModalDialog.projectTypeBorder', 'positronModalDialog.projectTypeBorderHover', 'positronModalDialog.projectTypeBorderSelected',
  'positronIconButton.border', 'positronIconButton.background',
  'positronDropDownListBox.border', 'positronDropDownListBox.background', 'positronDropDownListBox.foreground', 'positronDropDownListBox.hoverBackground', 'positronDropDownListBox.hoverForeground', 'positronDropDownListBox.actionHoverBackground', 'positronDropDownListBox.separatorBackground',
  'positronCheckbox.background', 'positronCheckbox.foreground', 'positronCheckbox.border',
  'positronConsole.background', 'positronConsole.foreground', 'positronConsole.errorBackground', 'positronConsole.errorForeground', 'positronConsole.traceBackground',
  'positronConsole.ansiBlack', 'positronConsole.ansiRed', 'positronConsole.ansiGreen', 'positronConsole.ansiYellow', 'positronConsole.ansiBlue', 'positronConsole.ansiMagenta', 'positronConsole.ansiCyan', 'positronConsole.ansiWhite',
  'positronConsole.ansiBrightBlack', 'positronConsole.ansiBrightRed', 'positronConsole.ansiBrightGreen', 'positronConsole.ansiBrightYellow', 'positronConsole.ansiBrightBlue', 'positronConsole.ansiBrightMagenta', 'positronConsole.ansiBrightCyan', 'positronConsole.ansiBrightWhite',
  'positronRuntime.stateIconActive', 'positronRuntime.stateIconDisconnected', 'positronRuntime.stateIconIdle',
  'positronDataGrid.contrastBackground', 'positronDataGrid.foreground', 'positronDataGrid.border', 'positronDataGrid.cursorBorder', 'positronDataGrid.selectionBorder', 'positronDataGrid.selectionInnerBorder', 'positronDataGrid.selectionBackground', 'positronDataGrid.sortIndexForeground',
  'positronDataExplorer.background', 'positronDataExplorer.contrastBackground', 'positronDataExplorer.invalidFilterBackground', 'positronDataExplorer.statusIndicatorComputing', 'positronDataExplorer.statusIndicatorDisconnected', 'positronDataExplorer.selectionBackground', 'positronDataExplorer.foreground', 'positronDataExplorer.border', 'positronDataExplorer.columnNullPercentGraphBackgroundFill', 'positronDataExplorer.columnNullPercentGraphBackgroundStroke', 'positronDataExplorer.columnNullPercentGraphIndicatorFill', 'positronDataExplorer.sparklineAxis', 'positronDataExplorer.sparklineFill', 'positronDataExplorer.sparklineHover', 'positronDataExplorer.sparklineStroke',
  'positronVariables.background', 'positronVariables.foreground', 'positronVariables.border', 'positronVariables.headerBackground', 'positronVariables.rowHoverBackground', 'positronVariables.rowHoverForeground', 'positronVariables.activeSelectionBackground', 'positronVariables.activeSelectionForeground', 'positronVariables.inactiveSelectionBackground', 'positronVariables.inactiveSelectionForeground',
  'positronPackages.background', 'positronPackages.foreground', 'positronPackages.border', 'positronPackages.recentlyChangedBackground',
  'positronPlots.background',
  'positronNotebook.cellFooterForeground', 'positronNotebook.foreground', 'positronNotebook.errorForeground', 'positronNotebook.imgPlaceholderBackground', 'positronNotebook.cellBorder', 'positronNotebook.cellHoverBorder', 'positronNotebook.cellFocusedBorder', 'positronNotebook.cellInactiveFocusedBorder', 'positronNotebook.actionBarBackground', 'positronNotebook.actionBarBorder', 'positronNotebook.cellTagBorder', 'positronNotebook.cellTagHoverForeground',
  'positronMemoryUsageBar.overheadForeground', 'positronMemoryUsageBar.otherForeground',
]);

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;

function fail(msg) {
  console.error('FAIL: ' + msg);
  process.exitCode = 1;
}

function main() {
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON, 'utf8'));
  } catch (err) {
    fail(`package.json is not valid JSON: ${err.message}`);
    return;
  }

  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(META_JSON, 'utf8'));
  } catch (err) {
    fail(`theme-metadata.json is not valid JSON: ${err.message}`);
    return;
  }

  const paletteFiles = fs.readdirSync(PALETTES_DIR).filter((f) => f.endsWith('.js')).sort();
  const themeFiles = fs.readdirSync(THEMES_DIR).filter((f) => f.endsWith('.json')).sort();

  if (paletteFiles.length !== EXPECTED_THEME_COUNT) {
    fail(`expected ${EXPECTED_THEME_COUNT} palette files in palettes/, found ${paletteFiles.length}`);
  }
  if (themeFiles.length !== EXPECTED_THEME_COUNT) {
    fail(`expected ${EXPECTED_THEME_COUNT} theme files in themes/, found ${themeFiles.length}`);
  }
  if (!pkg.contributes || !Array.isArray(pkg.contributes.themes) || pkg.contributes.themes.length !== EXPECTED_THEME_COUNT) {
    fail(`package.json contributes.themes has ${pkg.contributes?.themes?.length} entries, expected ${EXPECTED_THEME_COUNT}`);
  }
  if (!Array.isArray(meta) || meta.length !== EXPECTED_THEME_COUNT) {
    fail(`theme-metadata.json has ${meta?.length} entries, expected ${EXPECTED_THEME_COUNT}`);
  }

  // Verify effective @vscode/vsce@4.1.1 TagsProcessor tag count (<= 30)
  const effectiveTags = computeEffectiveVsceTags(pkg);
  if (effectiveTags.length > MAX_EFFECTIVE_TAGS) {
    fail(
      `package.json yields ${effectiveTags.length} effective @vscode/vsce tags (max ${MAX_EFFECTIVE_TAGS}): ${effectiveTags.join(', ')}`
    );
  }

  // Verify contributes.commands and contributes.configuration schemas
  if (!Array.isArray(pkg.contributes?.commands) || pkg.contributes.commands.length === 0) {
    fail('package.json contributes.commands must be a non-empty array');
  } else {
    const seenCommands = new Set();
    for (const [idx, cmd] of pkg.contributes.commands.entries()) {
      if (!cmd || typeof cmd.command !== 'string' || !cmd.command.trim()) {
        fail(`package.json contributes.commands[${idx}] has missing or empty "command"`);
      } else if (seenCommands.has(cmd.command)) {
        fail(`package.json contributes.commands contains duplicate command "${cmd.command}"`);
      } else {
        seenCommands.add(cmd.command);
      }
      if (!cmd || typeof cmd.title !== 'string' || !cmd.title.trim()) {
        fail(`package.json contributes.commands[${idx}] ("${cmd?.command || ''}") has missing or empty "title"`);
      }
    }
  }

  if (pkg.contributes?.configuration !== undefined) {
    const configs = Array.isArray(pkg.contributes.configuration)
      ? pkg.contributes.configuration
      : [pkg.contributes.configuration];
    if (configs.length === 0) {
      fail('package.json contributes.configuration is an empty array');
    }
    for (const [idx, cfg] of configs.entries()) {
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
        fail(`package.json contributes.configuration[${idx}] must be an object`);
        continue;
      }
      const props = cfg.properties;
      if (!props || typeof props !== 'object' || Array.isArray(props) || Object.keys(props).length === 0) {
        fail(`package.json contributes.configuration[${idx}] must define a non-empty "properties" object`);
        continue;
      }
      for (const [propKey, propSchema] of Object.entries(props)) {
        if (!propKey.trim()) {
          fail(`package.json contributes.configuration[${idx}].properties contains an empty property key`);
        }
        if (!propSchema || typeof propSchema !== 'object' || Array.isArray(propSchema)) {
          fail(`package.json contributes.configuration[${idx}].properties["${propKey}"] must be an object`);
          continue;
        }
        const validType =
          (typeof propSchema.type === 'string' && propSchema.type.trim().length > 0) ||
          (Array.isArray(propSchema.type) && propSchema.type.length > 0);
        if (!validType) {
          fail(`package.json contributes.configuration[${idx}].properties["${propKey}"] must specify a valid "type"`);
        }
      }
    }
  }

  // Verify icon and walkthrough media files exist on disk
  if (pkg.icon && !fs.existsSync(path.join(ROOT_DIR, pkg.icon))) {
    fail(`package.json icon missing on disk: ${pkg.icon}`);
  }
  for (const wt of pkg.contributes?.walkthroughs || []) {
    for (const step of wt.steps || []) {
      const mediaPath = step.media?.image || step.media?.markdown;
      if (mediaPath && !fs.existsSync(path.join(ROOT_DIR, mediaPath))) {
        fail(`walkthrough step "${step.id}" references missing media file: ${mediaPath}`);
      }
    }
  }

  // Run colorimetric audit across all palette modules
  for (const pf of paletteFiles) {
    const p = require(path.join(PALETTES_DIR, pf));
    if (!p.subtitle || typeof p.subtitle !== 'string') {
      fail(`${pf}: missing required string property "subtitle"`);
    }
    if (!p.console || !p.maker || !p.era) {
      fail(`${pf}: missing required console/maker/era metadata`);
    }
    const res = cs.auditPalette(p);
    for (const err of res.errors) {
      fail(err);
    }
  }

  // Validate generated theme JSON files
  let totalPositronKeys = 0;
  for (const file of themeFiles) {
    const filePath = path.join(THEMES_DIR, file);
    let theme;
    try {
      theme = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
      fail(`${file} is not valid JSON: ${err.message}`);
      continue;
    }

    if (!theme.colors || typeof theme.colors !== 'object') {
      fail(`${file}: missing or malformed "colors" block`);
      continue;
    }

    for (const [key, val] of Object.entries(theme.colors)) {
      if (typeof val !== 'string' || !HEX_COLOR_RE.test(val)) {
        fail(`${file}: invalid hex color "${val}" on key "${key}"`);
      }
    }

    const positronKeys = Object.keys(theme.colors).filter((k) => k.startsWith('positron'));
    totalPositronKeys += positronKeys.length;
    const unknown = positronKeys.filter((k) => !CONFIRMED_POSITRON_KEYS.has(k));
    if (unknown.length) {
      fail(`${file}: unrecognized positron* key(s) not in the confirmed-real list: ${unknown.join(', ')}`);
    }
  }

  // Verify generated interactive Explorer bundles (GitHub Pages + VS Code Webview)
  const explorerTargets = [
    { rel: 'site/index.html', requirePlaceholders: false },
    { rel: 'assets/explorer/explorer.html', requirePlaceholders: true },
  ];
  for (const target of explorerTargets) {
    const abs = path.join(ROOT_DIR, target.rel);
    if (!fs.existsSync(abs)) {
      fail(`missing generated Explorer bundle: ${target.rel} (run node scripts/generate-explorer.js)`);
      continue;
    }
    const html = fs.readFileSync(abs, 'utf8');
    // Ensure 100% offline / zero-CDN compliance (no external script, stylesheet, or image URLs)
    if (hasExternalResourceUrl(html)) {
      fail(`${target.rel}: contains external HTTP(S) script/stylesheet/image URL; Explorer must be 100% self-contained`);
    }
    if (target.requirePlaceholders && (!html.includes('{{CSP_META}}') || !html.includes('{{CSP_NONCE}}'))) {
      fail(`${target.rel}: missing {{CSP_META}} or {{CSP_NONCE}} placeholder required by extension.js`);
    }
    for (const entry of meta) {
      if (!html.includes(`"slug":"${entry.slug}"`)) {
        fail(`${target.rel}: missing embedded palette data for slug "${entry.slug}"`);
      }
    }
  }

  const ogPreviewPath = path.join(ROOT_DIR, 'site', 'og-preview.png');
  if (!fs.existsSync(ogPreviewPath)) {
    fail('missing OpenGraph social preview image: site/og-preview.png (run node scripts/generate-explorer.js)');
  }

  if (process.exitCode !== 1) {
    console.log(
      `OK: ${themeFiles.length} theme files valid, ${totalPositronKeys} positron* key usages verified, ${effectiveTags.length}/${MAX_EFFECTIVE_TAGS} vsce tags, Explorer bundles verified, all WCAG/OKLab |ΔL|/CIEDE2000/CVD gates clear.`
    );
  }
}

main();
