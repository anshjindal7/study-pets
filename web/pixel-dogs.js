// StudyPup pixel dogs: chunky side-view pixel art, drawn from shapes at 48x36.
// Breeds: corgi, golden. Facing right. Pure JS (no DOM) so it runs anywhere.
(function (root) {
  'use strict';
  const W = 48, H = 36;

  const BREEDS = {
    corgi: {
      name: 'Corgi', base: '#F08A45', hi: '#FFB066', shade: '#C9642F', cream: '#FFF4E4', creamSh: '#EBD3BC',
      paw: '#FFF4E4', legC: '#FFF4E4', legFar: '#E3CDB6', earIn: '#F6B3A0', ear: 'big', tail: 'nub',
      out: '#5B2418', eye: '#2A120E', drop: 3, long: 2, blaze: 1, cheek: 1, collar: '#3E7BD6',
    },
    golden: {
      name: 'Golden retriever', base: '#E6AD5A', hi: '#F7CF85', shade: '#BC873C', cream: '#F8E3B8', creamSh: '#E8C890',
      paw: '#EDB866', legC: '#E6AD5A', legFar: '#BC873C', earC: '#C98C3C', ear: 'floppy', tail: 'plume',
      out: '#4A2A14', eye: '#2A170E', drop: 0, long: 0, snout: 1, feather: 1, collar: '#D9443B',
    },
  };

  let B, OX = 0, OY = 0, T = 0;
  function P(x, y, c) { x = Math.round(x + OX); y = Math.round(y + OY); if (x < 0 || y < 0 || x >= W || y >= H) return; B[y * W + x] = c; }
  function G(x, y) { x = Math.round(x + OX); y = Math.round(y + OY); if (x < 0 || y < 0 || x >= W || y >= H) return null; return B[y * W + x]; }
  function ell(cx, cy, rx, ry, c, clip) {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) { if (clip && G(x, y) !== clip) continue; P(x, y, c); }
    }
  }
  function rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(x + i, y + j, c); }
  function tri(ax, ay, bx, by, cx, cy, c) {
    const s = (px, py, x1, y1, x2, y2) => (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.ceil(Math.max(ay, by, cy)); y++)
      for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.ceil(Math.max(ax, bx, cx)); x++) {
        const px = x + .5, py = y + .5, d1 = s(px, py, ax, ay, bx, by), d2 = s(px, py, bx, by, cx, cy), d3 = s(px, py, cx, cy, ax, ay);
        if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) P(x, y, c);
      }
  }
  function sprite(rows, x, y, map) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (map[ch]) P(x + i, y + j, map[ch]); })); }
  function leg(x, top, bot, c, paw) { rect(x, top, 3, bot - top + 1, c); rect(x, bot, 3, 1, paw); }

  // ---------- parts ----------
  function tail(b, x, y, wag, mode) {
    if (b.tail === 'nub') {                     // corgi: fluffy bum
      if (mode === 'ground') { ell(x, y, 3.2, 2.4, b.base); P(x - 1, y - 1, b.hi); return; }
      ell(x + wag * 0.5, y, 3.4, 3.1, b.base); P(x - 1 + wag * 0.5, y - 1, b.cream); P(x + wag * 0.5, y - 2, b.cream); return;
    }
    if (mode === 'ground') {                    // golden plume resting on the floor
      for (let i = 0; i <= 8; i++) ell(x - i, y - (i > 5 ? 1 : 0), 1.4, 1.4, b.base);
      for (let i = 2; i <= 8; i += 2) P(x - i, y + 1, b.cream);
      return;
    }
    const a = (55 + wag * 9) * Math.PI / 180;
    for (let i = 0; i <= 8; i++) ell(x - Math.sin(a) * i, y - Math.cos(a) * i, 1.5, 1.5, b.base);
    for (let i = 3; i <= 8; i += 2) P(x - Math.sin(a) * i + 1, y - Math.cos(a) * i + 2, b.cream);
  }

  function head(b, hx, hy, o) {
    const cx = 31 + hx, cy = 14 + hy, sn = b.snout || 0, dk = '#1a110d';
    const droop = o.droop, back = o.earBack;
    if (b.ear === 'big') {
      if (droop) tri(cx - 1, cy - 6, cx + 3, cy - 10, cx + 4, cy - 5, b.shade);
      else if (back) tri(cx - 2, cy - 5, cx - 1, cy - 13, cx + 3, cy - 5, b.shade);
      else tri(cx - 0.5, cy - 5, cx + 2, cy - 12.5, cx + 4.5, cy - 5, b.shade);
    }
    ell(cx, cy, 7.5, 6.8, b.base);
    if (b.cheek) ell(cx + 0.5, cy + 4, 4.5, 2.4, b.cream);
    if (b.blaze) rect(cx + 2, cy - 7, 2, 5, b.cream);
    ell(cx + 5 + sn * 0.8, cy + 3, 4.6 + sn * 0.8, 3.2 - sn * 0.3, b.cream);
    rect(cx + 8 + sn, cy + 1, 2, 2, '#241612'); P(cx + 8 + sn, cy + 1, '#6b4a40');
    const ex = cx + 2, ey = cy - 1;
    if (o.eyes === 'closed') rect(ex - 1, ey + 2, 3, 1, dk);
    else if (o.eyes === 'happy') { P(ex - 1, ey + 2, dk); P(ex, ey + 1, dk); P(ex + 1, ey + 1, dk); P(ex + 2, ey + 2, dk); }
    else {
      const sy = o.eyes === 'sad' ? 1 : 0;
      rect(ex, ey + sy, 2, 3 - sy, b.eye); P(ex, ey + sy, '#ffffff');
      if (o.eyes === 'sad') { P(ex - 1, ey - 1, dk); P(ex, ey - 1, dk); P(ex + 1, ey - 2, dk); }
    }
    P(ex - 1, ey + 3, '#f39aa0'); P(ex, ey + 3, '#f39aa0');
    const mx = cx + 5 + sn;
    if (o.mouth === 'open') { rect(mx, cy + 5, 3, 1, dk); P(mx + 1, cy + 6, '#ef6f86'); P(mx + 1, cy + 7, '#ef6f86'); }
    else if (o.mouth === 'bark') { rect(mx, cy + 5, 4, 2, dk); }
    else if (o.mouth === 'lick') { P(mx + 1, cy + 5, dk); P(mx + 3, cy + 5, '#ef6f86'); P(mx + 3, cy + 6, '#ef6f86'); }
    else if (o.mouth === 'chew') { P(mx + 1, cy + 5 + (T % 2), dk); P(mx + 2, cy + 5, dk); }
    else P(mx + 1, cy + 5, dk);
    if (o.glasses) {
      const g = '#2a2a3a';
      rect(ex - 1, ey - 1, 4, 1, g); rect(ex - 1, ey + 3, 4, 1, g); rect(ex - 1, ey - 1, 1, 5, g); rect(ex + 2, ey - 1, 1, 5, g);
      P(ex + 3, ey + 1, g); P(ex + 4, ey + 1, g);
    }
    if (b.ear === 'big') {
      if (droop) tri(cx - 7, cy - 3, cx - 12, cy - 9, cx - 1, cy - 6, b.base);
      else if (back) { tri(cx - 7.5, cy - 3, cx - 9, cy - 13, cx - 1, cy - 6, b.base); tri(cx - 6.5, cy - 4.5, cx - 8, cy - 11, cx - 2.5, cy - 6, b.earIn); }
      else { tri(cx - 7, cy - 3, cx - 4.5, cy - 13, cx + 0.5, cy - 6, b.base); tri(cx - 5.5, cy - 4.5, cx - 4.5, cy - 10.5, cx - 1.5, cy - 6, b.earIn); }
    } else {
      const dr = droop ? 1 : 0, sw = back ? -1 : 0;
      ell(cx - 3 + sw, cy + 1 + dr, 2.8, 5.4, b.earC);
      P(cx - 4 + sw, cy + 7 + dr, b.earC); P(cx - 2 + sw, cy + 7 + dr, b.earC);
    }
    if (o.mouthItem === 'ball') { ell(mx + 2, cy + 6, 2.2, 2.2, '#C6E04A'); P(mx + 1, cy + 5, '#E7F59A'); }
    if (o.mouthItem === 'rope') { rect(mx, cy + 5, 6, 1, '#D9443B'); P(mx + 1, cy + 5, '#F4EEDF'); P(mx + 3, cy + 5, '#F4EEDF'); P(mx + 5, cy + 5, '#F4EEDF'); }
  }

  function collar(b, x, y) { rect(x, y, 4, 2, b.collar); P(x + 2, y + 2, '#F4C542'); }

  // ---------- poses ----------
  function stand(b, o) {
    const D = b.drop, L = b.long, run = o.run;
    const p = o.walk || run ? T % 4 : 0;
    const bob = run ? [0, 1, 0, -1][p] : o.walk ? (p % 2) : 0;
    const amp = run ? 2 : 1, dA = (o.walk || run) ? [amp, 0, -amp, 0][p] : 0, dB = -dA;
    const lA = (o.walk || run) && p === 0 ? 1 : 0, lB = (o.walk || run) && p === 2 ? 1 : 0;
    const by = 23 + D * 0.34 + bob, ry = 6.5 - D * 0.5;
    tail(b, 11 - L, 19 + D + bob, o.wag, 'up');
    leg(14 + dA - L, 26, 32 - lA, b.legFar, b.legFar); leg(27 + dB, 26, 32 - lB, b.legFar, b.legFar);
    ell(20 - L / 2, by, 10 + L / 2, ry, b.base);
    ell(24, by + 3 - D * 0.3, 6, 3 - D * 0.2, b.cream);
    if (b.feather) for (let x = 19; x <= 27; x += 2) P(x, by + ry, b.cream);
    leg(11 + dB - L, 26, 32 - lB, b.legC, b.paw); leg(24 + dA, 26, 32 - lA, b.legC, b.paw);
    if (b.feather) { P(10 + dB, 28, b.base); P(23 + dA, 28, b.base); }
    if (!(o.hy > 2)) collar(b, 24, 19 + D + bob);
    head(b, o.hx || 0, (o.hy || 0) + bob + D, o);
  }

  function sit(b, o) {
    const D = b.drop, L = b.long, Ds = D;
    tail(b, 9 - L / 2, 30, o.wag, 'ground');
    leg(27, 21 + Ds, 32, b.legFar, b.legFar);
    ell(22, 24 + Ds * 0.5, 7, 7.5 - Ds * 0.4, b.base);
    ell(17 - L / 2, 27 + Ds * 0.3, 7 + L / 2, 5.5, b.base);
    ell(26, 25 + Ds * 0.6, 3, 5 - Ds * 0.4, b.cream);
    if (b.feather) { P(18, 32, b.base); P(20, 32, b.base); }
    ell(21, 32, 3.5, 1.2, b.paw);
    leg(24, 21 + Ds, 32, b.legC, b.paw);
    collar(b, 23, 18 + Ds);
    head(b, -1, -1 + Ds, o);
    if (o.book) {
      rect(29, 26, 10, 6, '#4f78c2'); rect(30, 27, 8, 4, '#fbf6ea');
      rect(31, 28, 2, 1, '#b9b2a2'); rect(35, 28, 2, 1, '#b9b2a2'); rect(31, 30, 2, 1, '#b9b2a2'); rect(35, 30, 2, 1, '#b9b2a2');
      rect(34, 27, 1, 4, '#4f78c2');
    }
  }

  function lie(b, o) {
    const br = (Math.floor(T / 5) % 2) * 0.5, L = b.long;
    tail(b, 7 - L / 2, 31, o.wag || 0, 'ground');
    ell(20, 28.5, 11.5 + L / 2, 4.5 + br, b.base);
    ell(22, 31, 7, 1.6, b.cream, b.base);
    ell(33, 31.5, 4.5, 1.4, b.legC); rect(36, 31, 2, 2, b.paw);
    head(b, 3, 10, o);
  }

  function bow(b, o) {                       // play bow / stretch / dig
    const D = b.drop, L = b.long, dig = o.dig ? T % 2 : 0;
    tail(b, 10 - L, 17 + D, o.wag, 'up');
    leg(13 - L, 25, 32, b.legFar, b.legFar);
    ell(16 - L / 2, 22 + D * 0.5, 7 + L / 2, 5.5 - D * 0.3, b.base);
    ell(25, 27, 7, 4.2, b.base);
    ell(27, 29, 4, 2, b.cream);
    leg(10 - L, 25, 32, b.legC, b.paw);
    rect(27 + dig, 30, 9, 3, b.legFar); rect(29 - dig, 31, 9, 2, b.legC); rect(36 - dig, 31, 2, 2, b.paw);
    head(b, 4, 9, o);
  }

  // ---------- facing the viewer ----------
  function headFront(b, cx, cy, o) {
    const dk = '#1a110d', sn = b.snout || 0;
    if (b.ear === 'big') {
      tri(cx - 7.5, cy - 2, cx - 6, cy - 13, cx - 1.5, cy - 5.5, b.base); tri(cx - 6.5, cy - 4, cx - 5.8, cy - 10.5, cx - 3, cy - 5.5, b.earIn);
      tri(cx + 6.5, cy - 2, cx + 5, cy - 13, cx + 0.5, cy - 5.5, b.base); tri(cx + 5.5, cy - 4, cx + 4.8, cy - 10.5, cx + 2, cy - 5.5, b.earIn);
    }
    ell(cx - 0.5, cy, 7.5, 6.5, b.base);
    if (b.cheek) { ell(cx - 5, cy + 3, 3.2, 2.3, b.cream); ell(cx + 4, cy + 3, 3.2, 2.3, b.cream); }
    if (b.blaze) rect(cx - 1, cy - 7, 2, 6, b.cream);
    ell(cx - 0.5, cy + 3.5, 3.6 + sn * 0.4, 2.6, b.cream);
    rect(cx - 1, cy + 1, 2, 2, '#241612'); P(cx - 1, cy + 1, '#6b4a40');
    for (const ex of [cx - 5, cx + 3]) {
      if (o.eyes === 'closed') rect(ex, cy, 2, 1, dk);
      else if (o.eyes === 'happy') { P(ex - 1, cy, dk); P(ex, cy - 1, dk); P(ex + 1, cy - 1, dk); P(ex + 2, cy, dk); }
      else { rect(ex, cy - 2, 2, 3, b.eye); P(ex + (ex < cx ? 1 : 0), cy - 2, '#ffffff'); }
      P(ex + (ex < cx ? -1 : 1), cy + 2, '#f39aa0'); P(ex + (ex < cx ? 0 : 2), cy + 2, '#f39aa0');
      if (o.glasses) { const g = '#2a2a3a'; rect(ex - 1, cy - 3, 4, 1, g); rect(ex - 1, cy + 1, 4, 1, g); rect(ex - 1, cy - 3, 1, 5, g); rect(ex + 2, cy - 3, 1, 5, g); }
    }
    if (o.glasses) rect(cx - 2, cy - 2, 3, 1, '#2a2a3a');
    if (o.mouth === 'open') { rect(cx - 2, cy + 4, 4, 1, dk); P(cx - 1, cy + 5, '#ef6f86'); P(cx, cy + 5, '#ef6f86'); P(cx - 1, cy + 6, '#ef6f86'); }
    else { P(cx - 3, cy + 4, dk); P(cx - 1, cy + 4, dk); P(cx, cy + 4, dk); P(cx + 2, cy + 4, dk); P(cx - 2, cy + 5, dk); P(cx + 1, cy + 5, dk); }
    if (b.ear === 'floppy') {
      const sw = o.tilt || 0;
      ell(cx - 8, cy + 1 + sw, 2.6, 5.2, b.earC); ell(cx + 7, cy + 1 - sw, 2.6, 5.2, b.earC);
      P(cx - 9, cy + 7 + sw, b.earC); P(cx + 8, cy + 7 - sw, b.earC);
    }
  }

  function front(b, o) {                     // sitting, looking at you
    const cx = 24, D = b.drop, cy = 13 + D * 0.6, w = o.wag || 0;
    if (b.tail === 'plume') { for (let i = 0; i < 9; i++) ell(31 + i, 31 - (i > 5 ? 1 + (w > 0 ? 1 : 0) : 0), 1.4, 1.4, b.base); for (let i = 3; i < 9; i += 2) P(31 + i, 32, b.cream); }
    else ell(31 + w * 0.5, 29.5, 3, 2.6, b.base);
    ell(17, 29.5, 5.5, 3.5, b.base); ell(31, 29.5, 5.5, 3.5, b.base);
    ell(14.5, 32, 2.6, 1.1, b.paw); ell(33.5, 32, 2.6, 1.1, b.paw);
    ell(24, 25 + D * 0.3, 7.5, 7 - D * 0.3, b.base);
    ell(24, 26 + D * 0.3, 5, 5.5 - D * 0.3, b.cream);
    leg(19, 24 + D * 0.5, 32, b.legC, b.paw); leg(26, 24 + D * 0.5, 32, b.legC, b.paw);
    rect(22, 27 + D * 0.5, 1, 5, b.creamSh); rect(25, 27 + D * 0.5, 1, 5, b.creamSh);
    const hy = cy + (o.bob || 0);
    headFront(b, cx + (o.tilt || 0) * 0, hy, o);
    rect(cx - 4, hy + 6, 8, 2, b.collar); P(cx - 1, hy + 8, '#F4C542');
  }

  // ---------- shading + outline ----------
  function finish(b) {
    const o = B.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {          // rim light + core shadow on base fur
      const c = B[y * W + x]; if (c !== b.base) continue;
      const up = y > 0 ? B[(y - 1) * W + x] : null, dn = y < H - 1 ? B[(y + 1) * W + x] : null;
      if (!up) o[y * W + x] = b.hi; else if (!dn) o[y * W + x] = b.shade;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = B[y * W + x]; if (c !== b.cream) continue;
      const dn = y < H - 1 ? B[(y + 1) * W + x] : null;
      if (!dn) o[y * W + x] = b.creamSh;
    }
    B = o;
    const out = B.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (B[y * W + x]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => { const X = x + a, Y = y + c; return X >= 0 && Y >= 0 && X < W && Y < H && B[Y * W + X]; }))
        out[y * W + x] = b.out;
    }
    B = out;
  }

  const HEART = ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'], ZED = ['xxxx', '..x.', '.x..', 'xxxx'];

  // pose: idle walk run sit study eat drink happy bark sleep sad bow dig ball
  // Returns an array of W*H colours (or null), facing right.
  function render(breed, pose, t) {
    const b = BREEDS[breed];
    T = t; B = new Array(W * H).fill(null); OX = 0; OY = 0;
    const wag = [0, 1, 0, -1][t % 4], slow = Math.floor(t / 3) % 2 ? 1 : -1;
    const blink = t % 24 === 0 || t % 24 === 1 ? 'closed' : 'open';
    switch (pose) {
      case 'idle': stand(b, { wag: slow, eyes: blink }); break;
      case 'walk': stand(b, { walk: 1, wag, eyes: blink }); break;
      case 'run': stand(b, { run: 1, wag: wag * 2, eyes: 'happy', mouth: 'open', earBack: 1 }); break;
      case 'sit': sit(b, { wag: slow, eyes: blink }); break;
      case 'study': sit(b, { wag: 0, eyes: blink, glasses: 1, book: 1 }); break;
      case 'eat': stand(b, { wag, eyes: 'closed', mouth: 'chew', hx: 4, hy: 7 + (t % 2) }); break;
      case 'drink': stand(b, { wag, eyes: 'closed', mouth: 'lick', hx: 4, hy: 7 + (t % 2) }); break;
      case 'happy': OY = -[0, 3, 5, 3][t % 4]; stand(b, { wag, eyes: 'happy', mouth: 'open' }); break;
      case 'bark': stand(b, { wag, eyes: 'open', mouth: t % 4 < 2 ? 'bark' : 'smile', hy: t % 4 < 2 ? -1 : 0 }); break;
      case 'sleep': lie(b, { eyes: 'closed' }); break;
      case 'front': front(b, { wag: slow, eyes: blink, mouth: t % 40 < 22 ? 'open' : 'smile', tilt: Math.floor(t / 30) % 3 === 1 ? 1 : 0 }); break;
      case 'frontHappy': OY = -[0, 1, 2, 1][t % 4]; front(b, { wag, eyes: 'happy', mouth: 'open' }); break;
      case 'frontStudy': front(b, { wag: 0, eyes: blink, glasses: 1 }); break;
      case 'rest': lie(b, { eyes: blink, wag: slow }); break;
      case 'held': stand(b, { wag: wag * 2, eyes: 'open', mouth: 'open', earBack: 1 }); break;
      case 'sniff': stand(b, { wag: slow, eyes: 'open', hx: 3 + (t % 2), hy: 6 }); break;
      case 'carry': stand(b, { walk: 1, wag, eyes: 'happy', mouthItem: 'ball' }); break;
      case 'tug': OX = t % 6 < 3 ? 0 : -1; stand(b, { wag: wag * 2, eyes: 'closed', mouthItem: 'rope' }); break;
      case 'sad': lie(b, { eyes: 'sad', droop: 1 }); break;
      case 'bow': bow(b, { wag: wag * 2, eyes: 'happy', mouth: 'open' }); break;
      case 'dig': bow(b, { wag, eyes: 'closed', dig: 1 }); break;
      case 'ball': stand(b, { wag: wag * 2, eyes: 'happy', mouthItem: 'ball' }); break;
      default: stand(b, { wag: slow, eyes: blink });
    }
    if (pose === 'eat') { rect(36, 29, 11, 4, '#d6453d'); rect(36, 29, 11, 1, '#ef7a6c'); P(38, 28, '#8a5a32'); P(40, 28, '#7a4c2a'); P(43, 28, '#8a5a32'); }
    if (pose === 'drink') { rect(36, 29, 11, 4, '#4F86D6'); rect(36, 29, 11, 1, '#8FD3F5'); P(39, 28, '#D8F2FF'); }
    finish(b);
    OY = 0;
    if (pose === 'frontHappy') { const k = t % 8; sprite(HEART, 10, 9 - k, { x: '#ef5b6b' }); sprite(HEART, 33, 12 - ((k + 4) % 8), { x: '#ef5b6b' }); }
    if (pose === 'happy') { const k = t % 8; sprite(HEART, 24, 8 - k, { x: '#ef5b6b' }); sprite(HEART, 36, 12 - ((k + 4) % 8), { x: '#ef5b6b' }); }
    if (pose === 'sleep') { const k = t % 10; sprite(ZED, 38, 12 - k, { x: '#8ea3c9' }); if (k > 4) sprite(ZED, 42, 8 - (k - 5), { x: '#8ea3c9' }); }
    if (pose === 'sad') { P(36, 25 + (t % 6), '#5fb0ff'); P(36, 26 + (t % 6), '#5fb0ff'); if (t % 16 < 8) sprite(['xx.xx', 'xxxxx', '.xxx.'], 40, 6, { x: '#c98b5a' }); }
    if (pose === 'bark' && t % 4 < 2) { const mx = 44; P(mx, 14 + b.drop, '#D9443B'); P(mx + 1, 12 + b.drop, '#D9443B'); P(mx + 1, 16 + b.drop, '#D9443B'); }
    if (pose === 'dig') { const k = t % 3; P(40 + k, 27 - k, '#9A6A44'); P(43 + k, 29 - k * 2, '#9A6A44'); P(41, 31, '#7A5232'); }
    return B;
  }

  root.StudyPupPixel = { W, H, BREEDS, render, POSES: ['idle', 'walk', 'run', 'sit', 'study', 'eat', 'drink', 'happy', 'bark', 'bow', 'dig', 'ball', 'carry', 'sniff', 'tug', 'rest', 'sleep', 'sad', 'front', 'frontHappy', 'frontStudy', 'held'] };
})(typeof window !== 'undefined' ? window : globalThis);
