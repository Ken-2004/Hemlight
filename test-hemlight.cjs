'use strict';
// Run with Node 20 or newer. Pass an extracted game as the optional first argument.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, 'Hemlight.html'), 'utf8');
const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g),
  match => new vm.Script(match[1], {filename:'Hemlight.html'}));
assert.equal(scripts.length, 2);
const markup = html.split('<script>')[0];
const ids = Array.from(markup.matchAll(/\bid="([^"]+)"/g), match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'Duplicate DOM id');
assert.match(markup, /<main\b(?=[^>]*\bhidden\b)(?=[^>]*id="game")/);
for (const id of ['help', 'end', 'map', 'confirmReset']) {
  const tag = markup.match(new RegExp('<dialog\\b[^>]*\\bid="' + id + '"[^>]*>'))?.[0];
  const label = tag?.match(/aria-labelledby="([^"]+)"/)?.[1];
  assert(tag && (ids.includes(label) || tag.includes('aria-label="')), 'Unnamed dialog ' + id);
}

// A fresh realm simulates reloading from disk. Only the chosen progress store survives.
const saveKey = 'hemlight.v1';
function boot(store = new Map()) {
  const timers = [], listeners = {};
  class Element {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.dataset = {};
      this.style = {setProperty(k, v) { this[k] = v; }};
      this.classList = new Set();
      this.classList.remove = this.classList.delete;
      this.classList.toggle = (k, on = !this.classList.has(k)) => {
        if (on) this.classList.add(k);
        else this.classList.delete(k);
        return on;
      };
      this.open = this.hidden = this.disabled = false;
      this.textContent = '';
    }
    get innerText() { return String(this.textContent); }
    set innerText(v) { this.textContent = v; }
    focus() { document.activeElement = this; }
    setAttribute(k, v) { this[k] = String(v); }
    getAttribute(k) { return this[k] ?? null; }
    removeAttribute(k) { delete this[k]; }
    appendChild(e) { this.children.push(e); return e; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    addEventListener(name, fn) { this['on' + name] = fn; }
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  const nodes = {};
  for (const m of markup.matchAll(/<([\w-]+)\b([^>]*?\bid="([^"]+)"[^>]*)>/g)) {
    const e = nodes[m[3]] = new Element(m[1]);
    e.hidden = /\shidden\b/.test(m[2]);
    e.disabled = /\sdisabled\b/.test(m[2]);
  }
  const document = {
    getElementById: id => nodes[id],
    createElement: tag => new Element(tag),
    addEventListener(name, fn) { listeners[name] = fn; },
    documentElement: new Element('html'), body: new Element('body')
  };
  const window = {
    reduced: false,
    scrollTo(x, y) { this.scrollY = y; },
    matchMedia() { return {matches:this.reduced}; },
    localStorage: {
      getItem: key => store.get(key) ?? null,
      setItem(key, value) { store.set(key, String(value)); },
      removeItem(key) { store.delete(key); }
    }
  };
  const ctx = vm.createContext({document, window, console,
    setTimeout(fn, delay) { timers.push({fn, delay}); return timers.length; }});
  scripts.forEach(script => script.runInContext(ctx));
  assert(nodes.cover.src.startsWith('data:image/png;base64,'));
  const g = vm.runInContext('({levels, assess, buttons, tiles, chapters, ' +
    'get board(){return board.join("")}, get level(){return level}, get moves(){return moves}, ' +
    'get finished(){return finished}, get usedHints(){return usedHints}, get locked(){return locked}})', ctx);
  const key = (key, extra = {}) => listeners.keydown({key, target:document.body, ...extra});
  const press = i => g.buttons[i].onclick();
  const click = id => nodes[id].onclick();
  const pick = i => nodes.picker.onchange({target:{value:String(i)}});
  const focused = id => assert.equal(document.activeElement, nodes[id], 'Expected focus on ' + id);
  return {g, nodes, window, timers, key, press, click, pick, focused};
}

// Independent oracle: use explicit same-wing neighbors and compare sorted inventory strings.
// It never reads the game's weights, distances, remaining inventory or win predicates.
const neighbors = [[1], [0, 2], [1], [4], [3, 5], [4]];
const weights = {'.':0, C:1, K:2, B:1};
function enumerate(g) {
  const all = [];
  for (let n = 0; n < 4 ** 6; n++) {
    const board = [...n.toString(4).padStart(6, '0')].map(c => '.CKB'[c]);
    const [a,b,c,d,e,f] = board.map(v => weights[v]);
    const cold = [], wrong = [];
    board.forEach((v, i) => {
      if (v === 'C' && !neighbors[i].some(j => board[j] === 'K')) cold.push(i);
      if (v === 'B' && i !== 0 && i !== 5) wrong.push(i);
    });
    all.push({board, kit:board.filter(v => v !== '.').sort().join(''),
      left:3*a + 2*b + c, right:d + 2*e + 3*f, cold, wrong});
  }
  assert.equal(g.levels.length, 15);
  const solutions = Array.from(g.levels, (lv, i) => {
    const fixed = lv.fixed || [], blocked = lv.blocked || [], start = lv.start || '......';
    const reserved = [...fixed, ...blocked];
    assert.equal(new Set(reserved).size, reserved.length);
    assert(reserved.every(k => Number.isInteger(k) && k >= 0 && k < 6));
    assert.match(start, /^[.KCB]{6}$/);
    assert(fixed.every(k => start[k] !== '.') && blocked.every(k => start[k] === '.'));
    assert(lv.title && lv.story && lv.hint && Number.isInteger(lv.wind));
    assert(!g.assess([...start], lv).win, 'Already solved crossing ' + (i + 1));
    const kit = [...lv.kit].sort().join(''), winners = [];
    for (const {board, kit:stock, left, right, cold, wrong} of all) {
      const win = stock === kit && left === right + lv.wind && !cold.length && !wrong.length &&
        fixed.every(k => board[k] === start[k]) && blocked.every(k => board[k] === '.');
      const actual = g.assess([...board], lv);
      if (actual.win !== win || actual.left !== left || actual.right !== right + lv.wind ||
          actual.cold.join() !== cold.join() || actual.wrong.join() !== wrong.join()) {
        assert.fail('Rule mismatch on crossing ' + (i + 1) + ' for board ' + board.join(''));
      }
      if (win) winners.push(board.join(''));
    }
    assert(winners.length, 'Unsolvable crossing ' + (i + 1));
    return winners;
  });
  assert.deepEqual(solutions.map(list => list.length), [2,4,2,1,1, 2,1,1,1,1, 2,1,1,1,1]);
  assert(g.levels.some(lv => lv.fixed?.length) && g.levels.some(lv => lv.blocked?.length));
  console.log('15 crossings, 61,440 boards checked against independent rules. Solutions per crossing:', solutions.map(list => list.length).join(', '));
  return solutions;
}

function firstSteps(session) {
  const {g, nodes, click, key, press, focused} = session;
  key('2');
  assert.equal(g.board, '');
  click('begin');
  focused('chap');
  assert.equal(Number(nodes.lw.textContent), 2);
  assert.equal(Number(nodes.rw.textContent), 4);
  for (const event of [{repeat:true}, {ctrlKey:true}, {metaKey:true}, {altKey:true}, {target:{tagName:'SELECT'}}]) {
    key('2', event);
    assert.equal(g.board, '..K.K.');
  }
  for (const [open, dialog, close] of [['rules','help','ok'], ['mapOpen','map','mapClose']]) {
    click(open);
    assert(nodes[dialog].open);
    key('2');
    assert.equal(g.board, '..K.K.');
    click(close);
    assert(!nodes[dialog].open);
  }
  key('c'); key('2');
  assert(!nodes.launch.disabled);
  key('z');
  assert(nodes.launch.disabled);
  press(2); press(2);
  assert.equal(g.board[2], '.');
  click('undo');
  assert.equal(g.board[2], 'K');
  press(2); press(3);
  assert.equal(g.board[3], 'K');
  click('reset');
  assert.equal(g.board, '..K.K.');
  assert(nodes.undo.disabled);
  press(1);
  assert(!nodes.launch.disabled);
  click('home');
  focused('begin');
  key('z');
  click('begin');
  focused('chap');
  assert.equal(g.board, '.CK.K.');
}

function solve(session, winners) {
  const {g, nodes, press, key} = session;
  const lv = g.levels[g.level], lockedSlots = [...(lv.fixed || []), ...(lv.blocked || [])];
  const target = winners.find(s => [...g.board].every((v, i) => v === '.' || v === s[i])) || winners[0];
  const before = g.board;
  for (const i of lockedSlots) {
    assert(g.buttons[i].disabled, 'Reserved spot should be disabled');
    // Exercise the handlers directly as well as checking the DOM guard.
    press(i); press(i); key(String(i + 1));
    assert.equal(g.board, before);
  }
  key('Escape');
  for (const [i, v] of [...g.board].entries()) {
    if (v !== '.' && target[i] !== v) { press(i); press(i); }
  }
  for (const [i, v] of [...target].entries()) {
    if (v === '.' || g.board[i] === v) continue;
    assert(!g.tiles[v].disabled && !g.buttons[i].disabled);
    if (i % 2) { key(v); key(String(i + 1)); }
    else { g.tiles[v].onclick(); press(i); }
    assert.equal(g.board[i], v);
  }
  assert.equal(g.board, target);
  assert(!nodes.launch.disabled);
  const movable = [...target].findIndex((v, i) => v !== '.' && !lockedSlots.includes(i));
  assert(movable >= 0);
  for (const i of lockedSlots) {
    press(movable); press(i); key('Escape');
    assert.equal(g.board, target, 'Cannot swap into a reserved spot');
  }
  if (g.level === 4) {
    press(0); press(1);
    assert(nodes.launch.disabled);
    session.click('undo');
    assert(!nodes.launch.disabled);
    assert.equal(g.board, target);
  }
}

function takeoff(session, reduced = false) {
  const {g, click, key, press, pick, nodes, window, timers, focused} = session;
  window.reduced = reduced;
  window.scrollY = 360;
  const board = g.board, chapter = g.level, seen = g.finished.size;
  assert.equal(nodes.launch.textContent, seen === 14 ? 'Fly home' : 'Take flight');
  click('launch');
  assert(g.locked && nodes.fly.inert && nodes.picker.disabled && nodes.launch.disabled);
  assert(nodes.fly.classList.has('flying'));
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, reduced ? 80 : 820);
  click('launch'); key('z'); press(0); click('home'); click('reset'); click('rules'); pick((chapter + 1) % 15);
  assert.equal(g.board, board);
  assert.equal(g.level, chapter);
  assert(!nodes.game.hidden && !nodes.help.open);
  assert.equal(timers.length, 1);
  assert.equal(g.finished.size, seen + 1);
  timers.shift().fn();
  assert(!g.locked && !nodes.fly.inert && !nodes.picker.disabled && !nodes.fly.classList.has('flying'));
  assert(g.finished.has(chapter));
  if (!nodes.end.open) {
    focused('chap');
    assert.equal(window.scrollY, 0);
  }
}

function campaign(session, winners, store) {
  const {g, nodes, click, key, focused} = session;
  firstSteps(session);
  takeoff(session);
  for (let i = 1; i < 15; i++) {
    assert.equal(g.level, i);
    if (i === 1) {
      key('Escape');
      assert.match(nodes.message.textContent, /tray/i);
      click('hint');
      assert(g.usedHints.has(i));
      assert(nodes.message.textContent.includes(g.levels[i].hint));
    }
    solve(session, winners[i]);
    takeoff(session, i % 2 === 1);
  }
  assert(nodes.end.open);
  const before = g.board;
  key('z');
  assert.equal(g.board, before);
  assert.equal(g.usedHints.size, 1);
  const completed = bootAndBegin(new Map(store));
  assert.equal(completed.g.finished.size, 15);
  assert(completed.nodes.end.open, 'A finished journey should reopen its ending');
  assert.equal(completed.g.board, before);
  const score=completed.g.moves;
  completed.nodes.end.oncancel({preventDefault(){}});
  assert(!completed.nodes.end.open);
  assert.equal(completed.g.finished.size,15);
  assert.equal(completed.g.usedHints.size,1);
  assert.equal(completed.g.moves,score);
  assert.equal(completed.nodes.launch.textContent,'View ending');
  click('again');
  focused('chap');
  assert.equal(g.level, 0);
  assert.equal(g.finished.size, 0);
  assert.equal(g.usedHints.size, 0);
  click('mapOpen');
  const choices = [];
  function findChoices(node) {
    if (node.tagName === 'BUTTON') choices.push(node);
    for (const child of node.children || []) findChoices(child);
  }
  findChoices(nodes.mapList);
  assert.equal(choices.length, 15);
  assert(!choices[14].disabled);
  choices[14].onclick();
  assert(!nodes.map.open);
  for (const i of [14, ...Array.from({length:14}, (_, index) => index)]) {
    assert.equal(g.level, i);
    solve(session, winners[i]);
    takeoff(session, true);
  }
  assert(nodes.end.open);
  const last = g.board;
  const saved = store.get(saveKey);
  click('stay');
  focused('chap');
  assert.equal(g.board, last);
  assert.equal(g.finished.size, 15);
  session.pick(1);
  click('hint');key('k');key('2');
  assert.equal(store.get(saveKey),saved);
  assert.equal(bootAndBegin(store).g.finished.size,15);
  assert.equal(g.usedHints.size,0);
  click('launch');
  assert(nodes.end.open);
  click('again');
  assert.equal(g.level,0);
  assert.equal(g.finished.size,0);
}

function reloadChecks(winners) {
  const store = new Map();
  const session = boot(store);
  assert.equal(store.size, 0);
  session.click('begin');
  session.press(1);
  session.click('launch');
  assert(session.g.locked);
  const inFlight = store.get(saveKey);
  session.timers.shift().fn();
  const reload = boot(new Map([[saveKey, inFlight]]));
  reload.click('begin');
  assert.equal(reload.g.level, 0);
  assert.equal(reload.g.board, '.CK.K.');
  session.click('hint');
  session.key('k'); session.key('3');
  const copy = boot(store);
  copy.click('begin');
  assert.equal(copy.g.level, 1);
  assert.equal(copy.g.board, session.g.board);
  assert.equal(copy.g.moves, session.g.moves);
  assert(copy.g.finished.has(0) && copy.g.usedHints.has(1));
  copy.click('home');
  copy.click('resetProgress');
  assert(copy.nodes.confirmReset.open);
  copy.click('keep');
  assert(!copy.nodes.confirmReset.open);
  assert.equal(bootAndBegin(store).g.level, 1);
  copy.click('resetProgress');
  copy.click('forget');
  const reset = bootAndBegin(store);
  assert.equal(reset.g.level, 0);
  assert.equal(reset.g.finished.size, 0);
  assert.equal(reset.g.usedHints.size, 0);
  for (const raw of ['{', 'null', JSON.stringify({level:99, board:'......', moves:0, finished:[], usedHints:[]}),
      JSON.stringify({level:3, board:'KKKKKK', moves:0, finished:[], usedHints:[]}),
      JSON.stringify({level:5, board:'K.....', moves:0, finished:[], usedHints:[]}),
      JSON.stringify({level:7, board:'......', moves:0, finished:[], usedHints:[]})]) {
    const safe = bootAndBegin(new Map([[saveKey, raw]]));
    assert.equal(safe.g.level, 0);
    assert.equal(safe.g.board, '..K.K.');
  }
  const unavailable = () => { throw Error('Progress unavailable'); };
  const offline = bootAndBegin({get:unavailable, set:unavailable, delete:unavailable});
  solve(offline, winners[0]);
  takeoff(offline);
  assert.equal(offline.g.level, 1);
}
function bootAndBegin(store) {
  const session = boot(store);
  session.click('begin');
  return session;
}

async function audioChecks({window, nodes, click}) {
  click('sound');
  assert.equal(nodes.sound.textContent, 'Sound unavailable');
  assert.equal(nodes.sound.getAttribute('aria-pressed'), 'false');
  let stopped = 0, closed = 0, resumed = 0;
  const param = () => ({setValueAtTime(){}, exponentialRampToValueAtTime(){}});
  class FakeAudio {
    state = 'suspended';
    currentTime = 0;
    async resume() { resumed++; this.state = 'running'; }
    async close() { closed++; }
    createOscillator() { return {frequency:{}, connect(){}, start(){}, stop(){stopped++;}}; }
    createGain() { return {gain:param(), connect(){}}; }
  }
  window.AudioContext = FakeAudio;
  click('sound'); await Promise.resolve();
  assert.equal(resumed, 1);
  assert.equal(stopped, 1);
  assert.equal(nodes.sound.textContent, 'Sound on');
  click('sound');
  assert.equal(closed, 1);
  assert.equal(nodes.sound.textContent, 'Sound off');
  click('sound'); click('sound'); await Promise.resolve();
  assert.equal(stopped, 1);
  window.AudioContext = class extends FakeAudio { async resume() { throw Error('unavailable'); } };
  click('sound'); await new Promise(resolve => setImmediate(resolve));
  assert.equal(nodes.sound.textContent, 'Sound unavailable');
  assert.equal(closed, 3);
}

async function main() {
  const store = new Map(), session = boot(store);
  const winners = enumerate(session.g);
  campaign(session, winners, store);
  reloadChecks(winners);
  await audioChecks(session);
  console.log('Two campaigns passed. Checked input, locked spots, focus, motion, undo, hints, flight, replay, saves and simulated audio.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
