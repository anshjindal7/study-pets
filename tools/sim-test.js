// Headless test: runs the scene for many ticks and reports which behaviours happened.
const path = require('path');
const ctx2d = () => ({ clearRect() {}, fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, drawImage() {}, putImageData() {},
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), set fillStyle(v) {}, set imageSmoothingEnabled(v) {} });
globalThis.document = { createElement: () => ({ getContext: ctx2d }) };
require(path.join(__dirname, '..', 'web', 'pixel-dogs.js'));
require(path.join(__dirname, '..', 'web', 'scene.js'));
const sc = globalThis.StudyPupScene.createScene({ width: 852, height: 144, getContext: ctx2d }, { scale: 3 });
const seen = {}, poses = {};
let stuck = 0, last = '';
for (let i = 0; i < 60000; i++) {
  if (i === 30000) sc.setMode('study');
  if (i === 31000) sc.setMode('normal');
  if (i === 32000) sc.setMode('hungry');
  if (i === 33000) sc.setMode('fed');
  sc.step(); sc.draw();
  for (const d of sc.dogs) {
    seen[d.act] = (seen[d.act] || 0) + 1; poses[d.pose] = 1;
    if (!(d.x >= -5 && d.x <= 852 / 3)) throw new Error('dog left the stage at x=' + d.x);
    if (Number.isNaN(d.x) || Number.isNaN(d.energy)) throw new Error('NaN state');
  }
  const k = sc.dogs.map(d => d.act + Math.round(d.x)).join();
  stuck = k === last ? stuck + 1 : 0; last = k;
  if (stuck > 2500 && !['study', 'sad', 'sleep', 'nap'].includes(sc.dogs[0].act)) throw new Error('stuck at ' + k + ' tick ' + i);
}
// Drag test: pick up dog 0, carry it, drop it; it should fall, land and stay put.
const S = 3, d0 = sc.dogs[0];
sc.setMode('normal');
for (const [d, x] of [[sc.dogs[0], 40], [sc.dogs[1], 200]]) Object.assign(d, { x, follow: null, target: null, after: null, bounce: false, busy: false, act: 'idle', timer: 50, lift: 0 });
const cx = (d0.x + 24) * S, cy = 144 - 15 * S;
if (sc.pointerDown(cx, cy) !== 0) throw new Error('press missed the dog');
for (let k = 1; k <= 20; k++) { sc.pointerMove(cx + k * 10, cy - k * 2); sc.step(); }
if (d0.act !== 'held' || d0.lift <= 0) throw new Error('dog not held');
const dropX = d0.x; sc.pointerUp();
for (let k = 0; k < 60; k++) sc.step();
if (d0.lift !== 0 || d0.stay <= 0 || Math.abs(d0.x - dropX) > 26) throw new Error('drop failed: x ' + d0.x + ' vs ' + dropX + ' lift ' + d0.lift + ' stay ' + d0.stay);
let far = 0;
for (let k = 0; k < 3000; k++) { sc.step(); if (d0.stay > 0 && Math.abs(d0.x - dropX) > 30) throw new Error('wandered off while staying'); if (!d0.stay) far = Math.max(far, Math.abs(d0.x - dropX)); }
if (d0.stay !== 0 || far < 40) throw new Error('moved dog never roamed again (stay ' + d0.stay + ', max distance ' + far + ')');
// A drag whose mouse-up is lost lets go by itself.
const d2 = sc.dogs[0], gx = (d2.x + 24) * S;
sc.pointerDown(gx, cy); sc.pointerMove(gx + 30, cy - 10);
for (let k = 0; k < 400; k++) sc.step();
if (d2.held || d2.lift !== 0) throw new Error('lost mouse-up left the dog hanging');
if (sc.pointerDown(cx + 400, 2) !== -1) throw new Error('press on empty space hit a dog');
sc.pointerUp();
// A click (no drag) pets.
const d1 = sc.dogs[1], r = sc.pointerDown((d1.x + 24) * S, cy); const pr = sc.pointerUp();
if (r !== 1 || !pr || pr.pet !== 1) throw new Error('click did not pet');
console.log('drag/drop/pet: ok');
// Night: both go to one edge and sleep side by side until morning, even through pets.
sc.setMode('normal'); sc.dogs.forEach(d => d.stay = 0); sc.setNight(true);
for (let k = 0; k < 2500; k++) { sc.step(); if (k === 900) sc.pet(0); }
const [n0, n1] = sc.dogs, edgeL = n1.x < 50, nearEdge = edgeL ? n1.x < 2 : n1.x > 852 / 3 - 46;
if (!sc.dogs.every(d => d.act === 'sleep') || !nearEdge || Math.abs(n0.x - n1.x) > 36) throw new Error('night: ' + sc.dogs.map(d => d.act + '@' + Math.round(d.x)).join(' '));
for (let k = 0; k < 6000; k++) { sc.step(); if (!sc.dogs.every(d => ['sleep', 'bedtime'].includes(d.act))) throw new Error('woke at night: ' + sc.dogs.map(d => d.act).join()); }
sc.setNight(false); for (let k = 0; k < 400; k++) sc.step();
if (sc.dogs.every(d => d.act === 'sleep')) throw new Error('did not wake up in the morning');
console.log('night: ok');
console.log('acts:', Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + (v / 1200).toFixed(1) + '%').join(', '));
console.log('poses drawn:', Object.keys(poses).sort().join(' '));
