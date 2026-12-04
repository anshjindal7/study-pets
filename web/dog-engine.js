// StudyPup dog engine: shaded pixel-art renderer, breeds, poses and behaviours.
// Pure JS with no DOM in the core, so it runs in the browser, in a WKWebView,
// and in Node (for rendering contact sheets).
(function (root) {
  'use strict';

  const W = 96, H = 90;               // sprite buffer size in art pixels
  const OY = 6;                       // headroom so ears never clip
  const LIGHT = norm([-0.55, -0.7, 0.55]);
  const TAU = Math.PI * 2;

  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / l); }
  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------------------
  // Palettes. Corgi colours were sampled from the reference image.
  // Ramps run light -> dark (6 steps).
  // ---------------------------------------------------------------------------
  const PALETTES = {
    corgi: {
      fur:   ['#FDB45E', '#F89D5C', '#F59255', '#D86843', '#B75539', '#A4433F'],
      cream: ['#FFF8EC', '#FEF2DE', '#FAE1C0', '#F9CAA0', '#E2A47F', '#BA8077'],
      ear:   ['#E18F67', '#D86843', '#CE6651', '#B75539', '#A4433F', '#903532'],
      line:  { fur: '#B75539', cream: '#F9CAA0', ear: '#903532' },
      outline: { fur: '#772732', cream: '#A96363', ear: '#772732' },
      eye: '#411431', eyeHi: '#E7D4D7', eyeLo: '#7A4E5B',
      nose: '#592339', noseHi: '#A96363', mouth: '#772732', tongue: '#CE465D', tongueHi: '#E8788A',
      blush: '#F6A07E',
    },
    golden: {
      fur:   ['#FBE2A4', '#F3C97C', '#E7B062', '#CF9148', '#B07534', '#8E5A27'],
      cream: ['#FFF6E2', '#FDEDCC', '#F7DDAE', '#EDC68D', '#D9A96E', '#BB8A54'],
      ear:   ['#E9B567', '#DB9F50', '#C98942', '#B27236', '#955D2B', '#774622'],
      line:  { fur: '#B07534', cream: '#E2B27A', ear: '#7A4A22' },
      outline: { fur: '#5C3319', cream: '#8E5F3A', ear: '#4E2A14' },
      eye: '#2B170F', eyeHi: '#F1E3D0', eyeLo: '#6B4630',
      nose: '#33201A', noseHi: '#8E6A58', mouth: '#5C2A1C', tongue: '#D9576B', tongueHi: '#EE8595',
      blush: '#F3B07E',
    },
  };

  // ---------------------------------------------------------------------------
  // Breed geometry. Every dog is authored facing LEFT, 3/4 view, ground at y=GROUND.
  // A part is a shaded ellipsoid. g = group (moved together by poses).
  // fl = fluff amount, fn = tufts per turn, fa = angle range for tufts
  // (screen angles, y down: 0 = right, PI/2 = down, PI = left).
  // ---------------------------------------------------------------------------
  const BOTTOM = [0.15, Math.PI - 0.15], ALL = [-Math.PI, Math.PI];
  const LOWLEFT = [Math.PI / 2 - 0.3, Math.PI], LOWRIGHT = [0, Math.PI / 2 + 0.3];

  const BREEDS = {
    corgi: {
      ground: 77,
      pivot: [28, 36],
      parts: [
        { g: 'tail', n: 'tail', cx: 66, cy: 28, rx: 10.5, ry: 10, z: 1, mat: 'fur', fl: 0.16, fn: 11, fa: ALL, tex: 1 },
        { g: 'tail', n: 'tailTip', cx: 62, cy: 23, rx: 5.5, ry: 4.5, z: 1.1, mat: 'cream', fl: 0.3, fn: 7, fa: ALL, contour: false },
        { g: 'hind', n: 'legFH', cx: 51, cy: 69, rx: 4, ry: 6.5, z: 0.5, mat: 'fur', leg: 'fh' },
        { g: 'hind', n: 'pawFH', cx: 51, cy: 74.5, rx: 4.2, ry: 2.4, z: 0.6, mat: 'cream', leg: 'fh' },
        { g: 'body', n: 'body', cx: 60, cy: 48, rx: 19, ry: 16, z: 2, mat: 'fur', tex: 1 },
        { g: 'hind', n: 'thigh', cx: 66, cy: 57, rx: 10.5, ry: 10, z: 2.5, mat: 'fur' },
        { g: 'hind', n: 'legNH', cx: 70, cy: 68, rx: 4.6, ry: 7, z: 2.6, mat: 'fur', leg: 'nh' },
        { g: 'hind', n: 'pawNH', cx: 70, cy: 74.5, rx: 4.8, ry: 2.6, z: 2.7, mat: 'cream', leg: 'nh' },
        { g: 'front', n: 'shoulderL', cx: 13, cy: 52, rx: 7, ry: 11, z: 3.8, mat: 'fur', tex: 1 },
        { g: 'front', n: 'shoulderR', cx: 43, cy: 52, rx: 7, ry: 11, z: 3.8, mat: 'fur', tex: 1 },
        { g: 'front', n: 'chest1', cx: 28, cy: 44, rx: 17, ry: 12, z: 4, mat: 'cream', fl: 0.12, fn: 12, fa: BOTTOM },
        { g: 'front', n: 'chest2', cx: 28, cy: 51, rx: 14, ry: 9.5, z: 4.2, mat: 'cream', fl: 0.16, fn: 10, fa: BOTTOM },
        { g: 'front', n: 'chest3', cx: 28.5, cy: 57, rx: 10.5, ry: 7.5, z: 4.4, mat: 'cream', fl: 0.18, fn: 8, fa: BOTTOM },
        { g: 'front', n: 'legFF', cx: 38, cy: 68.5, rx: 4.5, ry: 6.5, z: 4.5, mat: 'cream', leg: 'ff' },
        { g: 'front', n: 'pawFF', cx: 39, cy: 74.5, rx: 5, ry: 2.8, z: 4.55, mat: 'cream', leg: 'ff' },
        { g: 'front', n: 'legNF', cx: 20, cy: 68, rx: 4.6, ry: 7, z: 4.6, mat: 'cream', leg: 'nf' },
        { g: 'front', n: 'pawNF', cx: 19, cy: 74.5, rx: 5.2, ry: 2.8, z: 4.7, mat: 'cream', leg: 'nf' },
        { g: 'head', n: 'earL', cx: 15, cy: 9, rx: 6.2, ry: 10.5, rot: -0.36, z: 5, mat: 'fur', ear: -1 },
        { g: 'head', n: 'earLi', cx: 15.6, cy: 10.6, rx: 3, ry: 7, rot: -0.36, z: 5.1, mat: 'ear', ear: -1, contour: false, tex: 0 },
        { g: 'head', n: 'earR', cx: 41, cy: 10, rx: 6.2, ry: 10.5, rot: 0.36, z: 5, mat: 'fur', ear: 1 },
        { g: 'head', n: 'earRi', cx: 40.4, cy: 11.6, rx: 3, ry: 7, rot: 0.36, z: 5.1, mat: 'ear', ear: 1, contour: false, tex: 0 },
        { g: 'head', n: 'head', cx: 28, cy: 23, rx: 18, ry: 14, z: 6, mat: 'fur', fl: 0.08, fn: 16, fa: ALL, tex: 1 },
        { g: 'head', n: 'blaze', cx: 29, cy: 17, rx: 2.3, ry: 7.5, z: 6.1, mat: 'cream', contour: false, tex: 0 },
        { g: 'head', n: 'cheekL', cx: 16.5, cy: 30, rx: 8.5, ry: 6.5, z: 6.2, mat: 'cream', fl: 0.22, fn: 7, fa: LOWLEFT, contour: false },
        { g: 'head', n: 'cheekR', cx: 39.5, cy: 30, rx: 8.5, ry: 6.5, z: 6.2, mat: 'cream', fl: 0.22, fn: 7, fa: LOWRIGHT, contour: false },
        { g: 'head', n: 'muzzle', cx: 29, cy: 30, rx: 9, ry: 6.5, z: 6.3, mat: 'cream', contour: false, tex: 0 },
      ],
      face: { eyes: [[22, 23], [35, 23]], nose: [29, 28], mouth: [29, 31], blush: [[17, 28], [39, 28]] },
      poses: {
        sit:  { tail: [3, 24], body: [2, 8, 0.9], hind: [-2, 10], front: [0, -1], head: [0, -2], hide: ['nh', 'fh'],
                extra: [{ g: 'x', n: 'rearPaw', cx: 52, cy: 75, rx: 5, ry: 2.6, z: 3, mat: 'cream' }] },
        lie:  { tail: [3, 26], body: [0, 13, 0.75], hind: [-1, 12, 0.8], front: [0, 10, 0.85], head: [0, 10], hide: ['nh', 'fh', 'nf', 'ff'],
                extra: [{ g: 'x', n: 'arm1', cx: 21, cy: 71, rx: 6, ry: 3.4, z: 4.75, mat: 'cream' },
                        { g: 'x', n: 'arm2', cx: 38, cy: 71.5, rx: 6, ry: 3.4, z: 4.65, mat: 'cream' },
                        { g: 'x', n: 'paw1', cx: 17, cy: 73.5, rx: 6, ry: 3, z: 4.8, mat: 'cream' },
                        { g: 'x', n: 'paw2', cx: 36, cy: 74, rx: 6.5, ry: 3, z: 4.7, mat: 'cream' }] },
        bow:  { tail: [0, -3], body: [0, 4, 1, -0.22], hind: [0, 0], front: [0, 8, 0.85], head: [-2, 11], hide: ['nf', 'ff'],
                extra: [{ g: 'x', n: 'arm1', cx: 19, cy: 71, rx: 7, ry: 3.4, z: 4.75, mat: 'cream' },
                        { g: 'x', n: 'arm2', cx: 36, cy: 71.5, rx: 7, ry: 3.4, z: 4.65, mat: 'cream' },
                        { g: 'x', n: 'paw1', cx: 13, cy: 74.5, rx: 6.5, ry: 3, z: 4.8, mat: 'cream' },
                        { g: 'x', n: 'paw2', cx: 31, cy: 75, rx: 6.5, ry: 3, z: 4.7, mat: 'cream' }] },
      },
    },

    golden: {
      ground: 78,
      pivot: [27, 33],
      parts: [
        { g: 'tail', n: 'tail', cx: 76, cy: 37, rx: 5, ry: 14, rot: -0.75, z: 1, mat: 'fur', fl: 0.38, fn: 10, fa: [0, Math.PI], tex: 1 },
        { g: 'tail', n: 'tailF', cx: 78, cy: 41, rx: 3, ry: 10, rot: -0.75, z: 1.1, mat: 'cream', fl: 0.4, fn: 8, fa: [0, Math.PI], contour: false },
        { g: 'hind', n: 'legFH', cx: 53, cy: 66, rx: 4, ry: 10, z: 0.5, mat: 'fur', leg: 'fh' },
        { g: 'hind', n: 'pawFH', cx: 53, cy: 75.5, rx: 4.3, ry: 2.4, z: 0.6, mat: 'fur', leg: 'fh' },
        { g: 'body', n: 'body', cx: 57, cy: 45, rx: 21, ry: 13.5, z: 2, mat: 'fur', fl: 0.1, fn: 14, fa: BOTTOM, tex: 1 },
        { g: 'hind', n: 'thigh', cx: 68, cy: 52, rx: 10, ry: 11.5, z: 2.5, mat: 'fur', fl: 0.18, fn: 8, fa: [0.2, 1.6] },
        { g: 'hind', n: 'legNH', cx: 71, cy: 66, rx: 4.3, ry: 10, z: 2.6, mat: 'fur', leg: 'nh' },
        { g: 'hind', n: 'pawNH', cx: 71, cy: 75.5, rx: 4.6, ry: 2.6, z: 2.7, mat: 'fur', leg: 'nh' },
        { g: 'front', n: 'chest1', cx: 27, cy: 41, rx: 14, ry: 11, z: 4, mat: 'cream', fl: 0.22, fn: 11, fa: BOTTOM },
        { g: 'front', n: 'chest2', cx: 27, cy: 48, rx: 11, ry: 9, z: 4.2, mat: 'cream', fl: 0.3, fn: 9, fa: BOTTOM },
        { g: 'front', n: 'legFF', cx: 35, cy: 65, rx: 4.3, ry: 10.5, z: 4.5, mat: 'fur', leg: 'ff' },
        { g: 'front', n: 'pawFF', cx: 35, cy: 75.5, rx: 4.8, ry: 2.6, z: 4.55, mat: 'fur', leg: 'ff' },
        { g: 'front', n: 'legNF', cx: 20, cy: 64.5, rx: 4.4, ry: 11, z: 4.6, mat: 'fur', leg: 'nf' },
        { g: 'front', n: 'pawNF', cx: 20, cy: 75.5, rx: 5, ry: 2.7, z: 4.7, mat: 'fur', leg: 'nf' },
        { g: 'head', n: 'head', cx: 26, cy: 17, rx: 13.5, ry: 11, z: 6, mat: 'fur', tex: 1 },
        { g: 'head', n: 'jaw', cx: 26, cy: 24, rx: 10, ry: 7, z: 6.1, mat: 'fur', contour: false, tex: 1 },
        { g: 'head', n: 'muzzle', cx: 26, cy: 27, rx: 7.5, ry: 5.8, z: 6.3, mat: 'cream', contour: false, tex: 0 },
        { g: 'head', n: 'earL', cx: 14, cy: 18.5, rx: 4.2, ry: 8.5, rot: 0.5, z: 6.5, mat: 'ear', fl: 0.18, fn: 8, fa: BOTTOM, ear: -1, tex: 1 },
        { g: 'head', n: 'earR', cx: 38, cy: 18.5, rx: 4.2, ry: 8.5, rot: -0.5, z: 6.5, mat: 'ear', fl: 0.18, fn: 8, fa: BOTTOM, ear: 1, tex: 1 },
      ],
      face: { eyes: [[20, 17], [32, 17]], nose: [26, 24.5], mouth: [26, 28.5], blush: [[18, 23], [34, 23]] },
      poses: {
        sit:  { tail: [6, 35, 1, 2.32], body: [2, 9, 0.9], hind: [-3, 12], front: [0, -2], head: [0, -3], hide: ['nh', 'fh'],
                extra: [{ g: 'x', n: 'rearPaw', cx: 53, cy: 76, rx: 5, ry: 2.6, z: 3, mat: 'fur' }] },
        lie:  { tail: [8, 36, 1, 2.32], body: [0, 16, 0.75], hind: [-1, 14, 0.8], front: [0, 14, 0.85], head: [0, 15], hide: ['nh', 'fh', 'nf', 'ff'],
                extra: [{ g: 'x', n: 'arm1', cx: 21, cy: 70, rx: 6.5, ry: 3.4, z: 4.75, mat: 'fur' },
                        { g: 'x', n: 'arm2', cx: 37, cy: 70.5, rx: 6.5, ry: 3.4, z: 4.65, mat: 'fur' },
                        { g: 'x', n: 'paw1', cx: 16, cy: 73, rx: 6.5, ry: 3, z: 4.8, mat: 'fur' },
                        { g: 'x', n: 'paw2', cx: 34, cy: 73.5, rx: 7, ry: 3, z: 4.7, mat: 'fur' }] },
        bow:  { tail: [0, 0], body: [0, 6, 1, -0.25], hind: [0, 0], front: [0, 12, 0.85], head: [-2, 15], hide: ['nf', 'ff'],
                extra: [{ g: 'x', n: 'arm1', cx: 19, cy: 71, rx: 7, ry: 3.4, z: 4.75, mat: 'fur' },
                        { g: 'x', n: 'arm2', cx: 35, cy: 71.5, rx: 7, ry: 3.4, z: 4.65, mat: 'fur' },
                        { g: 'x', n: 'paw1', cx: 12, cy: 75, rx: 6.5, ry: 3, z: 4.8, mat: 'fur' },
                        { g: 'x', n: 'paw2', cx: 30, cy: 76, rx: 7.5, ry: 3, z: 4.7, mat: 'fur' }] },
      },
    },
  };

  // ---------------------------------------------------------------------------
  // Pose -> list of placed parts.
  // st: { pose:'stand'|'sit'|'lie'|'bow', walk:phase|null, stride, lift, bob,
  //       head:[dx,dy], headRot, earRot, tailWag, tailDy, breath, shake }
  // ---------------------------------------------------------------------------
  const LEG_PHASE = { nf: 0, fh: 0, ff: Math.PI, nh: Math.PI };

  function rotPt(x, y, px, py, a) {
    const c = Math.cos(a), s = Math.sin(a), dx = x - px, dy = y - py;
    return [px + dx * c - dy * s, py + dx * s + dy * c];
  }

  function placeParts(breed, st) {
    const B = BREEDS[breed];
    const P = B.poses[st.pose] || {};
    const hide = new Set(P.hide || []);
    const out = [];
    const all = B.parts.concat(P.extra || []);
    const shake = st.shake || 0;
    for (const t of all) {
      if (t.leg && hide.has(t.leg)) continue;
      const p = Object.assign({ rot: 0, fl: 0, fn: 9, fa: ALL, contour: true, tex: 0.6, light: 1, seed: 0 }, t);
      const go = (t.g !== 'head' && P[t.g]) || [0, 0, 1, 0];   // head offset is applied with its pivot below
      let [gx, gy, sy = 1, grot = 0] = go;
      p.cy = p.cy + gy; p.cx = p.cx + gx; p.ry *= sy; p.rot += grot;
      if (t.g === 'body' || t.g === 'front' || t.g === 'hind') {
        p.cy += st.bob || 0;
        if (t.n === 'body' || t.n.startsWith('chest')) p.ry += (st.breath || 0) * (t.n === 'body' ? 0.7 : 0.4);
        p.cx += shake * (t.g === 'hind' ? 1.2 : 0.6);
      }
      if (t.g === 'tail') {
        p.cy += (st.bob || 0) + (st.tailDy || 0);
        p.cx += (st.tailWag || 0) + shake * 1.5;
        p.rot += (st.tailWag || 0) * 0.08;
        p.seed = (st.tailWag || 0) * 0.13;
      }
      if (t.leg && st.walk != null) {
        const ph = st.walk + LEG_PHASE[t.leg];
        p.cx += Math.cos(ph) * (st.stride || 1.5);
        p.cy -= Math.max(0, Math.sin(ph)) * (st.lift || 1.5);
      }
      if (t.leg && st.scratch && t.leg === 'nh') { p.cy -= 6 + Math.abs(Math.sin(st.scratch)) * 3; p.cx -= 6; p.rot = -0.6; }
      if (t.g === 'head') {
        const hd = st.head || [0, 0];
        const piv = [B.pivot[0] + (P.head ? P.head[0] : 0), B.pivot[1] + (P.head ? P.head[1] : 0)];
        let cx = p.cx + (P.head ? P.head[0] : 0) + hd[0], cy = p.cy + (P.head ? P.head[1] : 0) + hd[1] + (st.bob || 0) * 1.2;
        [cx, cy] = rotPt(cx, cy, piv[0] + hd[0], piv[1] + hd[1], st.headRot || 0);
        p.cx = cx + shake * 1.3; p.cy = cy; p.rot += st.headRot || 0;
        if (t.ear) {
          p.rot += t.ear * (st.earRot || 0);
          if (st.earRot) { p.cx += t.ear * st.earRot * 4; p.cy += Math.abs(st.earRot) * 4; }
        }
      }
      p.cy += OY;
      out.push(p);
    }
    out.sort((a, b) => a.z - b.z);
    return out;
  }

  // Maps a face anchor (authored, untransformed) to its posed position.
  function faceXform(breed, st) {
    const B = BREEDS[breed], P = B.poses[st.pose] || {};
    const hd = st.head || [0, 0], ph = P.head || [0, 0];
    const piv = [B.pivot[0] + ph[0] + hd[0], B.pivot[1] + ph[1] + hd[1]];
    return (x, y) => {
      const r = rotPt(x + ph[0] + hd[0], y + ph[1] + hd[1] + (st.bob || 0) * 1.2, piv[0], piv[1], st.headRot || 0);
      return [r[0] + (st.shake || 0) * 1.3, r[1] + OY];
    };
  }

  // ---------------------------------------------------------------------------
  // Rasteriser
  // ---------------------------------------------------------------------------
  function inRange(th, fa) {
    if (fa === ALL) return true;
    let [a, b] = fa;
    return th >= a && th <= b;
  }

  function shadeIndex(I) {
    if (I > 0.93) return 0;
    if (I > 0.76) return 1;
    if (I > 0.44) return 2;
    if (I > 0.22) return 3;
    if (I > 0.02) return 4;
    return 5;
  }

  function rasterize(parts, pal) {
    const N = W * H;
    const col = new Array(N).fill(null);
    const pid = new Int16Array(N).fill(-1);
    parts.forEach((p, i) => {
      const c = Math.cos(p.rot), s = Math.sin(p.rot);
      const R = Math.max(p.rx, p.ry) * (1 + p.fl) + 2;
      const x0 = Math.max(0, Math.floor(p.cx - R)), x1 = Math.min(W - 1, Math.ceil(p.cx + R));
      const y0 = Math.max(0, Math.floor(p.cy - R)), y1 = Math.min(H - 1, Math.ceil(p.cy + R));
      const ramp = pal[p.mat];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - p.cx, dy = y + 0.5 - p.cy;
        const u = (dx * c + dy * s) / p.rx, v = (-dx * s + dy * c) / p.ry;
        const d2 = u * u + v * v;
        let lim = 1;
        if (p.fl) {
          const th = Math.atan2(dy, dx);
          if (inRange(th, p.fa)) {
            const k = (((Math.atan2(v, u) / TAU) * p.fn + p.seed) % 1 + 1) % 1;
            const tri = 1 - Math.abs(2 * k - 1);
            lim = 1 + p.fl * Math.pow(tri, 1.6);
          }
        }
        if (d2 > lim * lim) continue;
        const dd = Math.min(d2, 1), nz = Math.sqrt(1 - dd);
        const nx = u * c - v * s, ny = u * s + v * c;
        let I = 0.35 + 0.65 * (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        if (d2 > 1) I -= 0.12;                                     // tuft tips sit a step darker
        I += (hash(x >> 1, y, i) - 0.5) * 0.12 * p.tex;           // fur clusters
        I = I * p.light;
        const idx = y * W + x;
        col[idx] = ramp[shadeIndex(I)];
        pid[idx] = i;
      }
    });

    // Interior contours: darken the BACK part where a front part overlaps it.
    const out = col.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, q = pid[i];
      if (q < 0) continue;
      const pq = parts[q];
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + ax, Y = y + ay;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const a = pid[Y * W + X];
        if (a < 0 || a === q) continue;
        const pa = parts[a];
        if (pa.z > pq.z && pa.contour && pa.mat !== undefined) { out[i] = pal.line[pq.mat]; break; }
      }
    }
    // Outer outline, coloured by the neighbouring material.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (pid[i] >= 0) continue;
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + ax, Y = y + ay;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const a = pid[Y * W + X];
        if (a >= 0) { out[i] = pal.outline[parts[a].mat]; break; }
      }
    }
    return { col: out, pid };
  }

  // ---------------------------------------------------------------------------
  // Face + props drawn as pixel patterns on top of the body.
  // ---------------------------------------------------------------------------
  function stamp(buf, x, y, rows, map) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
      const ch = rows[j][i];
      if (ch === '.' || ch === ' ') continue;
      const c = map[ch]; if (!c) continue;
      const X = x + i, Y = y + j;
      if (X >= 0 && Y >= 0 && X < W && Y < H) buf[Y * W + X] = c;
    }
  }

  const EYES = {
    open:   ['.kk.', 'khkk', 'kkkk', '.kl.'],
    look:   ['.kk.', 'kkhk', 'kkkk', '.lk.'],
    closed: ['....', '....', 'k..k', '.kk.'],
    happy:  ['....', '.kk.', 'k..k', '....'],
    sad:    ['k...', '.kk.', 'khkk', '.kk.'],
    wide:   ['.kk.', 'khhk', 'kkkk', 'kkkk', '.kk.'],
  };
  const MOUTHS = {
    smile:  ['m..m..m', '.mm.mm.'],
    open:   ['m.....m', '.mmmmm.', '.mtttm.', '..mTm..'],
    bark:   ['m.....m', '.mmmmm.', '.mmmmm.', '..mmm..'],
    chew1:  ['.mm.mm.', '.......'],
    chew2:  ['m..m..m', '.mm.mm.'],
    lick:   ['m..m..m', '.mm.mm.', '...t...', '...T...'],
    yawn:   ['.mmmmm.', 'mmmmmmm', 'mmtttmm', 'mmtTtmm', '.mmmmm.'],
    flat:   ['.......', '.mmmmm.'],
    tongue: ['m..m..m', '.mmtmm.', '...tT..', '...tt..'],
  };

  function drawFace(buf, breed, st, pal) {
    const B = BREEDS[breed], F = B.face, X = faceXform(breed, st);
    const k = { k: pal.eye, h: pal.eyeHi, l: pal.eyeLo };
    const eyes = st.eyes || 'open';
    const look = st.look || 0;
    F.eyes.forEach(([ex, ey]) => {
      const [x, y] = X(ex, ey);
      stamp(buf, x - 2 + look, y - 2, EYES[eyes] || EYES.open, k);
      if (eyes === 'sad') stamp(buf, x - 2, y - 4, ['kk..'], k);
    });
    if (st.blush) F.blush.forEach(([bx, by]) => { const [x, y] = X(bx, by); stamp(buf, x - 1, y, ['bbb'], { b: pal.blush }); });
    const [nx, ny] = X(F.nose[0], F.nose[1] + (st.sniff ? Math.round(Math.sin(st.sniff) * 0.6) : 0));
    stamp(buf, nx - 2, ny - 1, ['.nnn.', 'nhnnn', '.nnn.'], { n: pal.nose, h: pal.noseHi });
    const [mx, my] = X(F.mouth[0], F.mouth[1]);
    stamp(buf, mx - 3, my, MOUTHS[st.mouth || 'smile'] || MOUTHS.smile, { m: pal.mouth, t: pal.tongue, T: pal.tongueHi });
    if (st.glasses) {
      const g = '#2A2238', [ax, ay] = X(F.eyes[0][0], F.eyes[0][1]), [bx, by] = X(F.eyes[1][0], F.eyes[1][1]);
      const ring = ['.gggg.', 'g....g', 'g....g', 'g....g', '.gggg.'];
      stamp(buf, ax - 3, ay - 3, ring, { g }); stamp(buf, bx - 3, by - 3, ring, { g });
      for (let x = Math.round(ax + 3); x < Math.round(bx - 2); x++) stamp(buf, x, ay - 2, ['g'], { g });
    }
    if (st.mouthItem) {
      const [ix, iy] = X(F.mouth[0], F.mouth[1] + 2);
      const s = PROPS[st.mouthItem];
      if (s) stamp(buf, ix - Math.floor(s.rows[0].length / 2), iy - 1, s.rows, s.map);
    }
  }

  const PROPS = {
    ball:  { rows: ['.yyy.', 'yYyyy', 'yyyWy', 'yyWyy', '.yyy.'], map: { y: '#C6E04A', Y: '#E7F59A', W: '#F7F7EE' } },
    bone:  { rows: ['ww.....ww', 'wwwwwwwww', 'ww.....ww'], map: { w: '#F4EEDF' } },
    rope:  { rows: ['rbrbrbr'], map: { r: '#D9443B', b: '#F4EEDF' } },
    bowl:  { rows: ['..kkkkkkkkkkkk..', '.kbkbkkbkbkkbkk.', 'RRRRRRRRRRRRRRRR', 'rRRRRRRRRRRRRRRr', '.rrrrrrrrrrrrrr.', '..rrrrrrrrrrrr..'],
             map: { k: '#9A5E34', b: '#7A4626', R: '#E0574B', r: '#B23A33' } },
    water: { rows: ['..wwwwwwwwwwww..', '.wWwwwwwwwwWwww.', 'BBBBBBBBBBBBBBBB', 'bBBBBBBBBBBBBBBb', '.bbbbbbbbbbbbbb.', '..bbbbbbbbbbbb..'],
             map: { w: '#8FD3F5', W: '#D8F2FF', B: '#4F86D6', b: '#3563A8' } },
    book:  { rows: ['.pppppp.pppppp.', 'pPPPPPPkPPPPPPp', 'pPllllPkPllllPp', 'pPPPPPPkPPPPPPp', 'pPllllPkPllPPPp', 'bbbbbbbbbbbbbbb'],
             map: { p: '#C9C1AE', P: '#FFFDF6', l: '#B8B0A0', k: '#8E8778', b: '#4F78C2' } },
    heart: { rows: ['.r.r.', 'rRrrr', 'rrrrr', '.rrr.', '..r..'], map: { r: '#EF5B6B', R: '#FFB3BD' } },
    note:  { rows: ['..kk', '..k.', '..k.', 'kkk.', 'kk..'], map: { k: '#6B5BA8' } },
    bang:  { rows: ['k', 'k', 'k', '.', 'k'], map: { k: '#D9443B' } },
    z:     { rows: ['zzz', '.z.', 'zzz'], map: { z: '#8EA3C9' } },
    Z:     { rows: ['zzzz', '..z.', '.z..', 'zzzz'], map: { z: '#8EA3C9' } },
    drop:  { rows: ['.b.', 'bBb', '.b.'], map: { b: '#5FB0FF', B: '#BFE3FF' } },
    dirt:  { rows: ['dd', 'd.'], map: { d: '#9A6A44' } },
    tear:  { rows: ['b', 'B'], map: { b: '#5FB0FF', B: '#9FD3FF' } },
  };

  // Renders one dog to a colour buffer (array of '#RRGGBB' or null), facing left.
  function renderDog(breed, st) {
    const pal = PALETTES[breed];
    const parts = placeParts(breed, st);
    const { col } = rasterize(parts, pal);
    drawFace(col, breed, st, pal);
    if (st.tear) { const [x, y] = faceXform(breed, st)(BREEDS[breed].face.eyes[0][0], BREEDS[breed].face.eyes[0][1]); stamp(col, x - 1, y + 3 + (st.tear % 4), PROPS.tear.rows, PROPS.tear.map); }
    return col;
  }

  root.StudyPupEngine = { W, H, OY, PALETTES, BREEDS, PROPS, renderDog, stamp, hash, clamp };
})(typeof window !== 'undefined' ? window : globalThis);
