// Offline rules and interaction checks. Run with Node 20 or newer.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const html=fs.readFileSync(require('node:path').join(__dirname,'Hemlight.html'),'utf8'),scripts=Array.from(html.matchAll(/<script>([\s\S]+?)<\/script>/g),m=>m[1]);
assert.equal(scripts.length,2);
assert.match(html,/<main hidden id="game">/);
assert.match(html,/<dialog id="help" aria-labelledby="help-title">/);
assert.match(html,/<dialog id="end" aria-labelledby="end-title">/);
const nodes={},ids=Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
class E{
 focus(){ctx.document.activeElement=this}
 constructor(){this.children=[];this.style={};this.classList=new Set();this.classList.remove=this.classList.delete;this.open=false;this.hidden=false}
 setAttribute(k,v){this[k]=v}getAttribute(k){return this[k]}
 appendChild(e){this.children.push(e)}showModal(){this.open=true}close(){this.open=false}
}
ids.forEach(i=>{assert(!nodes[i],i);nodes[i]=new E()});
nodes.game.hidden=true;
const timers=[];
const ctx={console,assert,timers,document:{getElementById:id=>nodes[id],createElement:k=>new E(),addEventListener:(k,f)=>{ctx[k]=f}},
 window:{reduced:false,scrollTo(x,y){this.scrollY=y},matchMedia(){return{matches:this.reduced}}},
 setTimeout:(fn,delay)=>timers.push({fn,delay})};
vm.createContext(ctx);scripts.forEach(js=>vm.runInContext(js,ctx));
assert(nodes.cover.src.startsWith('data:image/png;base64,'));
vm.runInContext(`
const key=k=>keydown({key:k,target:{tagName:'BODY'}}),press=i=>buttons[i].onclick();
const focused=id=>assert.equal(document.activeElement,$(id));
function takeoff(reduced=false){
 window.reduced=reduced;window.scrollY=360;
 const before=board.join(''),chapter=level,seen=finished.size;
 $('launch').onclick();
 assert(locked&&$('fly').inert&&$('picker').disabled&&$('launch').disabled);
 assert($('fly').classList.has('flying'));
 assert.equal(timers.length,1);assert.equal(timers[0].delay,reduced?80:820);
 $('launch').onclick();key('z');press(0);$('home').onclick();$('reset').onclick();$('rules').onclick();
 $('picker').onchange({target:{value:(level+1)%5}});
 assert.equal(board.join(''),before);assert.equal(level,chapter);assert(!$('game').hidden&&!$('help').open);
 assert.equal(timers.length,1);assert.equal(finished.size,seen+1);
 timers.shift().fn();
 assert(!locked&&!$('fly').inert&&!$('picker').disabled&&!$('fly').classList.has('flying'));
 assert(chapters[chapter].textContent.includes('✓'));
 if(!$('end').open){focused('chap');assert.equal(window.scrollY,0)}
}
const checkTypes=['.','K','C','B'];
const counts=[];
for(const lv of levels){
 let ok=[];
 for(let n=0;n<4096;n++){
   let state=Array.from({length:6},(_,i)=>checkTypes[n>>(i*2)&3]);
   if(assess(state,lv).win)ok.push(state.join(''));
 }
 counts.push(ok.length);console.log(lv.title,ok.join(', '));
}
assert.equal(counts.join(','),'2,4,2,1,1');
key('2');assert.equal(board.length,0);
$('begin').onclick();focused('chap');assert.equal($('lw').textContent,2);assert.equal($('rw').textContent,4);
for(const event of [{repeat:true},{ctrlKey:true},{metaKey:true},{altKey:true},{target:{tagName:'SELECT'}}]){
 keydown({key:'2',target:{tagName:'BODY'},...event});assert.equal(board.join(''),'..K.K.');
}
$('rules').onclick();key('2');assert.equal(board.join(''),'..K.K.');$('ok').onclick();
key('c');key('2');assert(!$('launch').disabled);key('z');assert($('launch').disabled);
press(2);press(2);assert.equal(board[2],'.');$('undo').onclick();assert.equal(board[2],'K');press(2);press(3);assert.equal(board[3],'K');$('reset').onclick();
assert.equal(board.join(''),'..K.K.');press(1);assert.equal($('launch').disabled,false);
$('home').onclick();focused('begin');key('z');$('begin').onclick();focused('chap');assert.equal(board.join(''),'.CK.K.');
takeoff();assert.equal(level,1);key('Escape');assert($('message').textContent.includes('tray'));
$('hint').onclick();assert($('message').textContent.includes('far right'));
function place(s){[...s].forEach((v,i)=>{if(v!=='.'){if(selected!==v)tiles[v].onclick();press(i)}});assert.equal(board.join(''),s);assert.equal($('launch').disabled,false)}
place('.KCK.B');takeoff(true);place('CKC.CK');takeoff();place('BCKCK.');takeoff(true);
place('CKCKCB');press(0);press(1);assert($('launch').disabled);$('undo').onclick();assert(!$('launch').disabled);
assert.equal($('launch').textContent,'Fly home');takeoff();assert($('end').open);
key('z');assert.equal(board.join(''),'CKCKCB');assert($('journey').textContent.includes('1 with hints'));
$('again').onclick();focused('chap');assert.equal(level,0);assert.equal(finished.size,0);assert.equal(usedHints.size,0);
$('picker').focus();$('picker').onchange({target:{value:4}});focused('picker');
place('CKCKCB');assert.equal($('launch').textContent,'Take flight');takeoff();assert(!$('end').open);assert.equal(level,0);
press(1);takeoff();place('.KCK.B');takeoff();place('CKC.CK');takeoff();place('BCKCK.');
assert.equal($('launch').textContent,'Fly home');takeoff(true);assert($('end').open);
$('stay').onclick();focused('chap');assert.equal(board.join(''),'BCKCK.');assert.equal(finished.size,0);
takeoff();assert(!$('end').open);assert.equal(level,4);
$('sound').onclick();assert(mute);assert.equal($('sound').textContent,'Sound unavailable');
assert.equal($('sound').getAttribute('aria-pressed'),'false');
console.log('All five boards and 20,480 board checks passed. Keyboard, click, undo, reset, hint, move, removal, swap, restart, chapter sequence and skip checked.');
`,ctx);

async function audioChecks(){
 let stopped=0,closed=0,resumed=0;
 const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
 class FakeAudio{
  state='suspended';currentTime=0;
  async resume(){resumed++;this.state='running'}
  async close(){closed++}
  createOscillator(){return {frequency:{},connect(){},start(){},stop(){stopped++}}}
  createGain(){return {gain:param(),connect(){}}}
 }
 ctx.window.AudioContext=FakeAudio;nodes.sound.onclick();await Promise.resolve();
 assert.equal(resumed,1);assert.equal(stopped,1);assert.equal(nodes.sound.textContent,'Sound on');
 nodes.sound.onclick();assert.equal(closed,1);assert.equal(nodes.sound.textContent,'Sound off');
 nodes.sound.onclick();nodes.sound.onclick();await Promise.resolve();assert.equal(stopped,1);
 ctx.window.AudioContext=class extends FakeAudio{async resume(){throw Error('unavailable')}};
 nodes.sound.onclick();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(nodes.sound.textContent,'Sound unavailable');assert.equal(closed,3);
 console.log('Focus, input lock, reduced motion, out-of-order completion, replay and simulated audio passed.');
}
audioChecks().catch(error=>{console.error(error);process.exitCode=1});
