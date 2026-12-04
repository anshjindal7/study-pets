// StudyPup scene: two dogs living on a strip of screen, choosing what to do
// on their own (solo activities and things they do together).
(function (root) {
  'use strict';
  const E = root.StudyPupPixel;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function wpick(w) {
    let s = 0; for (const k in w) s += w[k];
    let r = Math.random() * s;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return Object.keys(w)[0];
  }

  const LABEL = {
    idle: 'looking around', walk: 'wandering', run: 'doing zoomies', sit: 'sitting', study: 'studying with you',
    eat: 'eating', drink: 'drinking water', happy: 'so happy', bark: 'barking at something', bow: 'play bowing',
    dig: 'digging', ball: 'found the ball', carry: 'carrying the ball', sniff: 'sniffing around', sleep: 'napping',
    rest: 'lying down', sad: 'hungry and sad', tug: 'playing tug of war', fetch: 'running for the ball',
    chase: 'chasing', flee: 'being chased', nap: 'napping together', greet: 'saying hi', approach: 'walking over',
    bedtime: 'heading to bed', held: 'being carried', fall: 'landing', stay: 'staying put',
  };
  const NOSE = 42;                 // mouth x in sprite when facing right
  const mouthX = d => d.dir > 0 ? d.x + NOSE : d.x + (E.W - 1 - NOSE);

  function createScene(cv, opt = {}) {
    const S = opt.scale || 3, ctx = cv.getContext('2d');
    const WA = Math.floor(cv.width / S), HA = Math.floor(cv.height / S), GY = HA - E.H;
    const minX = -4, maxX = WA - 44;
    // Each dog gets its own scratch canvas: WebKit copies canvases lazily, so sharing one
    // would draw every dog with whichever sprite was rendered last.
    function scratch() { const c = document.createElement('canvas'); c.width = E.W; c.height = E.H; const x = c.getContext('2d'); return { c, x, img: x.createImageData(E.W, E.H) }; }
    const rgb = {};
    const toRGB = h => rgb[h] || (rgb[h] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));

    const names = Object.assign({ corgi: 'Cooper', golden: 'Casper' }, opt.names);
    const dogs = [mk('corgi', rnd(minX + 10, WA / 2 - 50), 1), mk('golden', rnd(WA / 2, maxX - 10), -1)];
    dogs[0].other = dogs[1]; dogs[1].other = dogs[0];
    let frame = 0, mode = 'normal', ball = null, pairCool = 60, timer = null, hunger = 100, happy = 80, press = null;
    const STAY = 1250;                                // ticks a moved dog stays near where you put it (150 s at 120 ms a tick)
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const dpr = opt.dpr || 1;                        // device pixels per CSS pixel

    function mk(breed, x, dir) {
      return { sc: scratch(), breed, name: names[breed], x, dir, act: 'idle', pose: 'idle', timer: 20, energy: rnd(55, 100), target: null, speed: 0, after: null, busy: false, seed: Math.floor(rnd(0, 50)), stay: 0, lift: 0, vy: 0, locked: false };
    }
    function set(d, act, dur, x = {}) {
      if (d.locked && !x.force) return;
      d.act = act; d.pose = x.pose || act; d.timer = Math.round(dur);
      d.target = x.target ?? null; d.speed = x.speed || 0; d.after = x.after || null;
      d.follow = x.follow || null; d.bounce = !!x.bounce; d.busy = !!x.busy;
      if (d.target != null) d.dir = d.target > d.x ? 1 : d.target < d.x ? -1 : d.dir;
    }
    const clampX = x => Math.max(minX, Math.min(maxX, x));
    const faceEach = (a, b) => { a.dir = b.x > a.x ? 1 : -1; b.dir = -a.dir; };

    // Walk A over to B: face to face with a polite gap (no nose-to-nose), or side by side.
    const FACE_GAP = 56;
    function approach(a, b, sideBySide, then) {
      const left = a.x < b.x;
      const gap = sideBySide ? 34 : FACE_GAP;
      let tx = b.x + (left ? -gap : gap);
      if (tx < minX || tx > maxX) tx = b.x + (left ? gap : -gap);   // no room on this side: go round to the other
      tx = clampX(tx);
      set(b, b.act === 'sleep' ? 'sleep' : 'sit', 400, { busy: true });
      set(a, 'approach', 400, { pose: 'walk', target: tx, speed: 1, busy: true, after: () => { if (!sideBySide) faceEach(a, b); then(); } });
    }

    // Dogs go to the nearest side of the screen to sleep, facing inward.
    function sleepAtEdge(d, dur) {
      const edge = d.x < (minX + maxX) / 2 ? minX : maxX;
      const lie = () => { d.dir = edge === minX ? 1 : -1; set(d, 'sleep', dur); };
      if (d.stay > 0 || Math.abs(d.x - edge) < 3) return lie();
      set(d, 'bedtime', 600, { pose: 'walk', target: edge, speed: 1, after: lie });
    }

    // ---------- solo ----------
    function solo(d) {
      if (d.stay > 0) {                               // you moved this dog: it stays where you put it
        const a = wpick({ potter: 3, sit: 2, front: 1.5, rest: 1, idle: 1.5, sniff: 1, sleep: d.energy < 40 ? 2 : 0.3 });
        if (a === 'sleep') return set(d, 'sleep', Math.min(d.stay, rnd(60, 120)));
        if (a === 'potter') return set(d, 'walk', 200, { target: clampX(d.home + rnd(-25, 25)), speed: 0.5 });
        return set(d, a === 'front' ? 'sit' : a, rnd(20, 50), { pose: a === 'front' ? 'front' : a === 'rest' ? 'rest' : a });
      }
      const lonely = happy < 35;
      const play = (hunger < 50 ? 0.3 : 1) * (lonely ? 0.4 : happy > 75 ? 1.3 : 1);   // hungry or lonely dogs play less
      const w = hunger < 25 ? { sad: 5, rest: 3, sleep: 1, walk: 1 } : d.energy < 28 ? { sleep: 6, rest: 2, sit: 1 } : {
        walk: 5, idle: 3, sit: 2, sniff: 2, run: d.energy > 50 ? 1.4 * play : 0, dig: 1 * play, bark: 0.7, bow: 0.5 * play,
        rest: lonely ? 2.5 : 1, sleep: 0.6, eat: 0.7, drink: 0.7, fetch: d.energy > 40 ? (ball ? 3 : 1) * play : 0, sad: (hunger < 50 ? 1 : 0) + (lonely ? 1.2 : 0),
      };
      switch (wpick(w)) {
        case 'sad': set(d, 'sad', rnd(50, 110)); break;
        case 'walk': set(d, 'walk', 300, { target: rnd(minX, maxX), speed: 1 }); break;
        case 'run': set(d, 'run', 300, { target: d.x < WA / 2 ? maxX : minX, speed: 2.6, after: () => set(d, 'idle', rnd(10, 18)) }); break;
        case 'idle': set(d, 'idle', rnd(15, 40), { pose: Math.random() < 0.3 ? 'front' : 'idle' }); break;
        case 'sit': set(d, 'sit', rnd(25, 60), { pose: Math.random() < 0.5 ? 'front' : 'sit' }); if (Math.random() < 0.5) d.dir = -d.dir; break;
        case 'sniff': set(d, 'sniff', rnd(15, 30)); break;
        case 'dig': set(d, 'dig', rnd(15, 28)); break;
        case 'bark': set(d, 'bark', rnd(8, 16)); break;
        case 'bow': set(d, 'bow', rnd(8, 14)); break;
        case 'rest': set(d, 'rest', rnd(40, 90)); break;
        case 'sleep': sleepAtEdge(d, rnd(80, 180)); break;
        case 'eat': set(d, 'eat', rnd(25, 40), { after: () => set(d, 'happy', 8) }); break;
        case 'drink': set(d, 'drink', rnd(18, 30)); break;
        case 'fetch': {
          if (!ball) ball = { x: rnd(minX + 30, maxX + 30), held: null };
          const b = ball;
          const goRight = b.x > d.x + E.W / 2;
          const tx = clampX(goRight ? b.x - NOSE : b.x - (E.W - 1 - NOSE));
          set(d, 'fetch', 400, {
            pose: 'run', target: tx, speed: 2.4, after: () => {
              if (ball !== b || b.held) return set(d, 'idle', 10);
              b.held = d;
              set(d, 'carry', 400, { target: rnd(minX, maxX), speed: 1, after: () => { b.held = null; b.x = mouthX(d); set(d, 'happy', 10); } });
            },
          });
          break;
        }
      }
    }

    // ---------- together ----------
    function together(a) {
      const b = a.other;
      const both = Math.min(a.energy, b.energy);
      const w = { tug: 1, greet: 1.2, chase: both > 45 ? 1.2 : 0, bowplay: both > 45 ? 0.8 : 0, nap: both < 60 ? 1.2 : 0.2 };
      switch (wpick(w)) {
        case 'greet':
          approach(a, b, false, () => { set(a, 'greet', 12, { pose: 'bow', busy: true }); set(b, 'greet', 12, { pose: 'bow', busy: true });
            a.after = () => { set(a, 'idle', 14); set(b, 'idle', 14); }; a.target = null; });
          break;
        case 'tug':
          approach(a, b, false, () => { set(a, 'tug', rnd(40, 70), { busy: true }); set(b, 'tug', a.timer, { busy: true }); });
          break;
        case 'nap': {                                  // b picks a spot at the edge, a curls up next to it
          const edge = b.x < (minX + maxX) / 2 ? minX : maxX, inward = edge === minX ? 1 : -1;
          set(a, 'sit', 600, { busy: true });
          set(b, 'bedtime', 600, { pose: 'walk', target: edge, speed: 1, busy: true, after: () => {
            b.dir = inward; const t = rnd(120, 220); set(b, 'nap', t, { pose: 'sleep', busy: true });
            set(a, 'approach', 600, { pose: 'walk', target: clampX(edge + inward * 34), speed: 1, busy: true,
              after: () => { a.dir = inward; set(a, 'nap', Math.max(40, b.timer), { pose: 'sleep', busy: true }); } });
          } });
          break;
        }
        case 'bowplay':
          approach(a, b, false, () => { set(a, 'bow', 12, { busy: true }); set(b, 'bow', 12, { busy: true });
            a.after = () => startChase(b, a); a.target = null; });
          break;
        case 'chase': startChase(a, b); break;
      }
      pairCool = rnd(120, 260);
    }
    function startChase(runner, chaser) {
      const t = rnd(60, 110);
      set(runner, 'flee', t, { pose: 'run', target: runner.x < WA / 2 ? maxX : minX, speed: 2.4, bounce: true, busy: true });
      set(chaser, 'chase', t, { pose: 'run', speed: 2.3, follow: runner, busy: true });
    }

    // ---------- modes driven by the app ----------
    function setMode(m) {
      mode = m;
      dogs.forEach(d => d.timer = 0);
      if (m === 'study') {
        const c = WA / 2;
        if (dogs.some(d => d.stay > 0)) {           // you moved them: study right where they are
          set(dogs[0], 'study', 1e9); set(dogs[1], 'study', 1e9, { pose: 'frontStudy' }); return;
        }
        set(dogs[0], 'approach', 400, { pose: 'walk', target: clampX(c - 46), speed: 1.4, after: () => { dogs[0].dir = 1; set(dogs[0], 'study', 1e9); } });
        set(dogs[1], 'approach', 400, { pose: 'walk', target: clampX(c - 2), speed: 1.4, after: () => { dogs[1].dir = -1; set(dogs[1], 'study', 1e9, { pose: 'frontStudy' }); } });
      } else if (m === 'hungry') {                   // a short mope (about 15 s), then back to normal
        dogs.forEach(d => set(d, 'sad', 120));
        mode = 'normal';
      } else if (m === 'fed') {
        dogs.forEach(d => set(d, 'eat', 35, { after: () => set(d, 'happy', 14) }));
        mode = 'normal';
      } else if (m === 'pet') {
        dogs.forEach(d => set(d, 'happy', 18, { pose: 'frontHappy' }));
        mode = 'normal';
      }
    }

    // ---------- night ----------
    // From bedtime to morning they sleep side by side at one edge of the screen. Pets and drags still work;
    // afterwards the dog goes back to bed (or, if you just moved it, sleeps where you put it).
    let night = false, bedEdge = minX;
    function bedSpot(d) {
      const inward = bedEdge === minX ? 1 : -1;
      return clampX(bedEdge + (d === dogs[1] ? 0 : inward * 34));
    }
    function goToBed(d) {
      const inward = bedEdge === minX ? 1 : -1, sleep = () => { d.dir = inward; set(d, 'sleep', rnd(400, 800)); };
      if (d.stay > 0 || Math.abs(d.x - bedSpot(d)) < 2) return sleep();
      set(d, 'bedtime', 900, { pose: 'walk', target: bedSpot(d), speed: 0.8, after: sleep });
    }
    function setNight(on) {
      if (on === night) return;
      night = on;
      if (on) {
        bedEdge = (dogs[0].x + dogs[1].x) / 2 < (minX + maxX) / 2 ? minX : maxX;
        if (ball && ball.held) ball.held = null;
        ball = null;
        say(pick(['bedtime… 😴', 'goodnight! 🌙', '*yawn*']), null, 4);
        if (mode !== 'study') dogs.forEach(d => { if (!d.locked) { Object.assign(d, { follow: null, bounce: false, busy: false }); goToBed(d); } });
      } else {
        say(pick(['good morning! ☀️', '*stretch*', "morning! let's study 📚"]), null, 4);
        if (mode !== 'study') dogs.forEach(d => { if (!d.locked) { d.busy = false; set(d, 'bow', 10, { after: () => set(d, 'happy', 10) }); } });
      }
    }

    // ---------- simulation ----------
    function think(d) {
      if (mode === 'study') return;
      if (night) return goToBed(d);
      const social = 0.4 * (happy > 60 ? 1.3 : happy < 35 ? 0.5 : 1);
      if (pairCool <= 0 && !d.other.busy && !d.stay && !d.other.stay && !d.other.locked && Math.random() < social) together(d);
      else solo(d);
    }

    function step() {
      frame++; pairCool--;
      if (ball && !ball.held) { ball.life = (ball.life || 0) + 1; if (ball.life > 400) ball = null; }
      for (const d of dogs) {
        const cost = { run: 0.25, fetch: 0.25, flee: 0.25, chase: 0.25, tug: 0.18, walk: 0.04, carry: 0.05, sleep: -0.35, nap: -0.35, rest: -0.12 }[d.act] ?? 0.01;
        d.energy = Math.max(0, Math.min(100, d.energy - cost));
        if (d.held) { if (++d.heldIdle > 250) pointerUp(); continue; }   // you're carrying it (dropped if the mouse-up was missed)
        if (d.act === 'fall') {
          d.vy += 0.6; d.lift = Math.max(0, d.lift - d.vy);
          if (d.lift === 0) { d.vy = 0; d.locked = false; set(d, 'sit', rnd(20, 40), { pose: 'front' }); say(pick(['oof!', 'here?', 'ok, staying here']), dogs.indexOf(d), 2); }
          continue;
        }
        if (d.stay > 0 && --d.stay === 0) say(pick(['ok, exploring again!', 'free to roam 🐾']), dogs.indexOf(d), 2);
        if (d.follow) {                                   // chaser keeps a few steps behind
          const r = d.follow; const tx = clampX(r.x - r.dir * 30);
          if (Math.abs(tx - d.x) > 2) { d.dir = tx > d.x ? 1 : -1; d.x += d.dir * Math.min(d.speed, Math.abs(tx - d.x)); d.pose = 'run'; }
          else { d.dir = r.dir; d.pose = 'bark'; }
        } else if (d.target != null) {
          const dx = d.target - d.x;
          if (Math.abs(dx) <= d.speed) {
            d.x = d.target; d.target = null;
            if (d.bounce) { d.target = d.x <= minX + 1 ? maxX : minX; d.dir = -d.dir; }
            else if (d.after) { const f = d.after; d.after = null; f(); continue; }
            else d.timer = 0;
          } else { d.dir = Math.sign(dx); d.x += d.dir * d.speed; }
        }
        if (--d.timer <= 0) {
          if (d.after) { const f = d.after; d.after = null; f(); }
          else { d.busy = false; d.follow = null; d.bounce = false; d.target = null; think(d); }
        }
      }
      // A dog waiting for the other to arrive is released when the other stops approaching.
      for (const d of dogs) if (d.busy && d.act !== 'approach' && !['approach', 'bedtime'].includes(d.other.act) && d.timer > 300 && d.act !== 'study' && d.act !== 'sad') d.timer = 1;
    }

    function drawDog(d) {
      const { c: off, x: octx, img } = d.sc;
      const buf = E.render(d.breed, d.pose, frame + d.seed), data = img.data;
      for (let i = 0; i < buf.length; i++) {
        const c = buf[i], o = i * 4;
        if (!c) { data[o + 3] = 0; continue; }
        const [r, g, b] = toRGB(c); data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const X = Math.round(d.x) * S, Y = Math.round(GY - d.lift) * S;
      if (d.dir < 0) { ctx.translate(X + E.W * S, Y); ctx.scale(-1, 1); ctx.drawImage(off, 0, 0, E.W * S, E.H * S); }
      else ctx.drawImage(off, X, Y, E.W * S, E.H * S);
      ctx.restore();
    }
    function drawBall() {
      if (!ball || ball.held) return;
      const px = [['.yy.', 'yYyy', 'yyyy', '.yy.'], { y: '#C6E04A', Y: '#E7F59A' }];
      const x0 = Math.round(ball.x) - 2, y0 = HA - 5;
      ctx.fillStyle = '#4b5a12'; ctx.fillRect((x0 - 1) * S, y0 * S, 6 * S, 5 * S);
      px[0].forEach((r, j) => [...r].forEach((ch, i) => { if (px[1][ch]) { ctx.fillStyle = px[1][ch]; ctx.fillRect((x0 + i) * S, (y0 + j) * S, S, S); } }));
    }

    function drawRope() {
      const [a, b] = dogs;
      if (a.act !== 'tug' || b.act !== 'tug') return;
      const my = d => GY + 14 + E.BREEDS[d.breed].drop + 5;
      let x1 = mouthX(a), x2 = mouthX(b), y1 = my(a), y2 = my(b);
      if (x1 > x2) { [x1, x2] = [x2, x1]; [y1, y2] = [y2, y1]; }
      for (let x = Math.round(x1); x <= Math.round(x2); x++) {
        const t = (x - x1) / Math.max(1, x2 - x1), y = Math.round(y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * 1.5);
        ctx.fillStyle = x % 3 === 0 ? '#F4EEDF' : '#D9443B'; ctx.fillRect(x * S, y * S, S, S);
      }
    }

    function drawBubble(d) {
      if (!d.bubble || d.bubble.ticks <= 0) return;
      const fs = 12 * dpr, pad = 6 * dpr;
      ctx.font = `600 ${fs}px -apple-system, BlinkMacSystemFont, sans-serif`;
      const tw = ctx.measureText(d.bubble.text).width, bw = tw + pad * 2, bh = fs + pad * 1.6;
      const head = (d.pose.startsWith('front') ? d.x + 24 : d.dir > 0 ? d.x + 31 : d.x + E.W - 31) * S;
      let bx = Math.max(2, Math.min(cv.width - bw - 2, head - bw / 2));
      const by = Math.max(2, (GY + 2 - d.lift) * S - bh - 4 * dpr);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#3a2a22'; ctx.lineWidth = 1.5 * dpr;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 7 * dpr); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(head - 5 * dpr, by + bh - 1); ctx.lineTo(head, by + bh + 6 * dpr); ctx.lineTo(head + 5 * dpr, by + bh - 1); ctx.fill();
      ctx.beginPath(); ctx.moveTo(head - 5 * dpr, by + bh); ctx.lineTo(head, by + bh + 6 * dpr); ctx.lineTo(head + 5 * dpr, by + bh); ctx.stroke();
      ctx.fillStyle = '#2a1d18'; ctx.textBaseline = 'middle'; ctx.fillText(d.bubble.text, bx + pad, by + bh / 2 + dpr);
      d.bubble.ticks--;
    }

    function draw() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (opt.ground !== false) { ctx.fillStyle = 'rgba(128,128,128,0.18)'; ctx.fillRect(0, (HA - 3) * S, cv.width, S); }
      drawBall();
      [...dogs].sort((a, b) => a.x - b.x).forEach(drawDog);
      drawRope();
      dogs.forEach(drawBubble);
    }

    // ---------- hooks for the app ----------
    function pet(i) {
      const d = dogs[i]; if (!d || mode === 'study') { if (d) say(['❤️', 'hehe', 'more pets pls'][Math.floor(rnd(0, 3))], i, 2); return; }
      d.follow = null; d.bounce = false;
      set(d, 'happy', 18, { pose: 'frontHappy' });
      say(hunger < 40 ? 'pets are nice… but food? 🥺' : ['❤️', 'hehe!', 'more pets pls', '*wag wag*'][Math.floor(rnd(0, 4))], i, 3);
    }
    function say(text, i, secs = 4) {
      const list = i == null ? dogs : [dogs[i]];
      list.forEach(d => d.bubble = { text, ticks: Math.round(secs * 1000 / 120) });
    }
    function setHunger(v, h) { hunger = v; if (h != null) happy = h; }
    function setNightTime(on) { setNight(!!on); }
    // Dog bounding boxes in CSS pixels (for click-through and clicks).
    function hitRects() {
      return dogs.map(d => [(Math.round(d.x) + 4) * S / dpr, (GY + 4 - d.lift) * S / dpr, 40 * S / dpr, 31 * S / dpr]);
    }

    // Pointer: a click pets, a drag picks the dog up and drops it somewhere else.
    function pointerDown(x, y) {
      const i = dogAt(x, y);
      press = i < 0 ? null : { i, x, y, dragging: false, offX: x * dpr / S - dogs[i].x, lift0: dogs[i].lift };
      return i;
    }
    function pointerMove(x, y) {
      if (!press) return;
      const d = dogs[press.i];
      d.heldIdle = 0;
      if (!press.dragging && Math.hypot(x - press.x, y - press.y) > 4) {
        press.dragging = true;
        Object.assign(d, { held: true, locked: true, follow: null, bounce: false, target: null, after: null, busy: false, act: 'held', pose: 'held', timer: 1e9 });
        if (ball && ball.held === d) { ball.held = null; ball.x = mouthX(d); }
        say(pick(['whee!', 'hey!', 'where are we going?', 'up we go']), press.i, 2);
      }
      if (press.dragging) {
        d.x = clampX(x * dpr / S - press.offX);
        d.lift = Math.max(0, Math.min(GY, press.lift0 + (press.y - y) * dpr / S));
        d.dir = x > press.x ? 1 : x < press.x ? -1 : d.dir;
      }
    }
    function pointerUp() {
      if (!press) return null;
      const i = press.i, d = dogs[i], dragged = press.dragging;
      press = null;
      if (!dragged) { pet(i); return { pet: i }; }
      d.held = false; d.stay = STAY; d.busy = false; d.home = d.x; d.heldIdle = 0;
      d.act = 'fall'; d.pose = 'held'; d.vy = 0;
      return { moved: i };
    }
    function dogAt(x, y) {
      const r = hitRects();
      for (let i = r.length - 1; i >= 0; i--) { const [rx, ry, rw, rh] = r[i]; if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return i; }
      return -1;
    }

    function start(ms = 120) { if (!timer) timer = setInterval(() => { step(); draw(); opt.onTick && opt.onTick(status()); }, ms); }
    function stop() { clearInterval(timer); timer = null; }
    const status = () => dogs.map(d => ({ name: d.name, breed: d.breed, act: d.act, text: LABEL[d.act] || d.act, energy: Math.round(d.energy) }));

    draw();
    return { start, stop, step, draw, setMode, status, dogs, pet, say, setHunger, hitRects, dogAt, pointerDown, pointerMove, pointerUp, setNight: setNightTime, get night() { return night; }, get mode() { return mode; } };
  }

  root.StudyPupScene = { createScene, LABEL };
})(typeof window !== 'undefined' ? window : globalThis);
