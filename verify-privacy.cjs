'use strict';

// Offline preflight. Report only fixed rule names and approved filenames.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {isUtf8} = require('node:buffer');

const files = Object.freeze([
  '.gitignore', '.gitattributes', 'README.md', 'Hemlight.html',
  'test-hemlight.cjs', 'verify-privacy.cjs',
  'docs/PROJECT_HANDOFF.md', 'docs/hemlight.png'
]);
const coverHash = '8fb36061808132b9a3deae51c0967656cabf2480ae6d8869762ea8f431312eea';
const policy = "default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'";

class PrivacyError extends Error {}
function check(ok, reason) {
  if (!ok) throw new PrivacyError(reason);
}

// Heuristics catch accidental disclosures. Review the diff before sharing.
const commonRules = [
  ['email or handle', /\x40(?!(?:media|keyframes|supports|layer)(?=\s|\())[\w.-]+/i],
  ['contact details', /\b(?:full[ _-]?name|user[ _-]?(?:name|id)|author|owner|e-?mail|phone|mobile|address|date of birth|contact|handle)["']?\s*[:=]\s*\S/i],
  ['phone number', /(?:^|[^\w])(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]\d{4}\b|\+\d{10,15}\b|\b\d{10,11}\b/],
  ['machine path', /(?:\b[a-z]:[\\/]|\\\\[\w.-]+\\|\/(?:users|home|root|mnt|tmp|private|var|volumes|opt|workspace)\/|\x25userprofile\x25|\$(?:home|env:userprofile)\b|~[\\/])/i],
  ['remote reference', /(?:\b(?:https?|wss?|s?ftp|file|mailto|tel|ssh|javascript|blob):|\/\/[\w.-]+(?:[/:]|\.[a-z]{2,}\b)|\bwww\.[\w-]+\.)/i],
  ['network address', /\b(?:\d{1,3}\.){3}\d{1,3}\b|\blocalhost:\d+/i],
  ['credential', /(?:-----BEGIN [\w ]*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|sk[-_]|xox[baprs]-|AKIA|ASIA)[a-z0-9_-]{12,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+|\bbearer\s+[\w.-]{8,})/i],
  ['secret assignment', /\b(?:password|passwd|secret|token|api[ _-]?key|access[ _-]?(?:key|token)|client[ _-]?secret|authorization|private[ _-]?key)["']?\s*[:=]\s*\S/i]
];

function checkGame(source) {
  const cover = /<script>\s*document\.getElementById\('cover'\)\.src='data:image\/png;base64,([A-Za-z0-9+/=]+)';\s*<\/script>/.exec(source);
  check(cover, 'missing or malformed embedded cover');
  const png = Buffer.from(cover[1], 'base64');
  check(png.toString('base64') === cover[1] && createHash('sha256').update(png).digest('hex') === coverHash,
    'cover changed and requires a new metadata review');
  let text = source.slice(0, cover.index) + source.slice(cover.index + cover[0].length);
  const meta = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*\/?>/.exec(text);
  check(meta && meta[1] === policy &&
    /^<!doctype html>\s*<html[^>]*>\s*<head>\s*(?:<meta (?:charset="utf-8"|name="viewport" content="[^"]*")\s*\/?>\s*)*$/i.test(text.slice(0, meta.index)),
    'missing, late or changed content security policy');
  text = text.replace(meta[0], '')
    .replace(/\sxmlns="http\x3a\/\/www\.w3\.org\/2000\/svg"/g, '')
    .replace(/\sxmlns:xlink="http\x3a\/\/www\.w3\.org\/1999\/xlink"/g, '')
    .replace(/\bxlink:href="#[\w-]+"/g, '')
    .replace(/\burl\(#[\w-]+\)/g, '');
  check((text.match(/<script\b/gi) || []).length === 1 && text.includes('<script>'),
    'unexpected executable script');
  check(!/<(?:base|link|iframe|embed|object|form|a|audio|video|source|track)\b|\bhttp-equiv\b|\b(?:src|srcset|href|poster|action|formaction|ping|background|srcdoc)\s*=|\bdata:|\x40import\b|\b(?:url|image-set)\s*\(/i.test(text),
    'unexpected asset or navigation');
  // Only these three calls may touch the game's own progress record.
  const calls = [
    "window.localStorage.getItem('hemlight.v1')",
    "window.localStorage.setItem('hemlight.v1',JSON.stringify(record))",
    "window.localStorage.removeItem('hemlight.v1')"
  ];
  if (text.includes('localStorage')) {
    check(text.includes("const record={level,board:board.join(''),moves,finished:[...finished],usedHints:[...usedHints]};"),
      'unexpected progress fields');
    for (const call of calls) {
      check(text.includes(call), 'unexpected progress access');
      text = text.replace(call, '');
    }
  }
  check(!/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|WebTransport|RTCPeerConnection|sendBeacon|navigator|location|postMessage|BroadcastChannel|Worker|SharedWorker|serviceWorker|importScripts|localStorage|sessionStorage|indexedDB|openDatabase|caches|cookie|cookieStore|storage|analytics|telemetry|gtag|dataLayer|mixpanel|amplitude|sentry)\b/i.test(text),
    'network, analytics or storage API');
  check(!/\b(?:open|import|eval|Function|Image)\s*\(|\b(?:setAttribute|createElement)\s*\(\s*['"](?:src|href|script|iframe|link|img)['"]|\\(?:u\{?|x)[\da-f]{2}/i.test(text),
    'dynamic loading or encoded script');
  return text;
}

function verifyFile(name, bytes) {
  check(files.includes(name), 'file outside allowlist');
  if (name === 'docs/hemlight.png') {
    check(Buffer.isBuffer(bytes) && createHash('sha256').update(bytes).digest('hex') ===
      'f6a7d48d19c6ea2ef8da5ceeb34fc667488efd7ea8bca00a95f26d855ab70bc0',
      'gameplay capture changed and requires a new review');
    return true;
  }
  check(Buffer.isBuffer(bytes) && isUtf8(bytes) && !bytes.includes(0), 'expected UTF-8 text');
  const source = bytes.toString('utf8');
  // Only the README may carry one standalone link to the published game.
  // Check the exact line before normalization and scan every other reference.
  const playLink = /^\[Play Hemlight in your browser\]\(https[:]\/\/portfolio-site-orpin-five-52\.vercel\.app\/play\/hemlight\/\)$/m;
  const body = name === 'README.md' ? source.replace(playLink, '') : source;
  const text = (name === 'Hemlight.html' ? checkGame(body) : body).normalize('NFKC');
  for (const [reason, pattern] of commonRules) check(!pattern.test(text), name + ' contains possible ' + reason);
  return true;
}

function verifyIndex(requireAll) {
  const git = (...args) => execFileSync('git', args, {
    cwd: __dirname, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']
  });
  const seen = new Set();
  const entries = git('ls-files', '--stage', '-z').toString('utf8').split('\0').filter(Boolean);
  for (const entry of entries) {
    const match = /^100644 ([\da-f]+) 0\t(.+)$/.exec(entry);
    check(match && files.includes(match[2]) && !seen.has(match[2]), 'unexpected Git path, mode or conflict');
    seen.add(match[2]);
    verifyFile(match[2], git('cat-file', 'blob', match[1]));
  }
  if (requireAll) check(seen.size === files.length, 'incomplete Git index');
}

function main() {
  const staged = process.argv[2] === '--staged';
  check(process.argv.length === (staged ? 3 : 2), 'usage: node verify-privacy.cjs [--staged]');
  for (const name of files) {
    const file = path.join(__dirname, name);
    const stat = fs.lstatSync(file, {throwIfNoEntry: false});
    check(stat && stat.isFile() && !stat.isSymbolicLink(), name + ' is missing or is not a regular file');
    verifyFile(name, fs.readFileSync(file));
  }
  if (staged || fs.existsSync(path.join(__dirname, '.git'))) verifyIndex(staged);
  console.log('Privacy checks passed for all ' + files.length + ' approved files' + (staged ? ' and the complete Git index.' : '.'));
}

module.exports = {files, verifyFile};
if (require.main === module) {
  try { main(); } catch (error) {
    console.error('Privacy check failed:', error instanceof PrivacyError ? error.message : 'could not validate files or Git index');
    process.exitCode = 1;
  }
}
