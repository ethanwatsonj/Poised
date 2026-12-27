// Handstand loader: original line art on a small skeleton.
// Tweak SETTINGS and POSES here, or open editor.html, drag the joints and paste the result back.
//
// Units: the figure is about 180 tall. x goes right, y goes DOWN, and the floor is y = 0.
// Each pose:
//   t      seconds from the start
//   hip    [x, y]
//   torso  lean in degrees: 0 upright, 90 horizontal, 180 upside down
//   neck   degrees: + tucks the chin, - looks up (towards the hands in a handstand)
//   hand   [x, y] of the wrist        wrist  bend in degrees when the hand is in the air
//   kick   [x, y] of the ankle of the leg that swings up first (near leg)
//   push   [x, y] of the ankle of the leg that pushes off (far leg)
//   kickToe / pushToe   0 = foot square to the shin, 70 = pointed
//   down   which of 'hand', 'kick', 'push' are flat on the floor. If two poses in a row
//          list the same one, it stays put between them.
(() => {
  const SETTINGS = {
    speed: 1,        // 2 = twice as fast
    hold: 1.2,       // seconds spent upside down
    line: 2.2,       // outline thickness
    detail: 1.3,     // muscle line thickness, 0 hides them
    fade: 0.25,      // seconds of fade where the loop restarts, 0 = none
    floor: true,
  };

  const POSES = [
    { name: 'Stand',       t: 0.00, hip: [27, -88],   torso: 5,   neck: 6,   hand: [44, -83],  wrist: -15, kick: [0, -8],     push: [50, -8],   kickToe: 0,  pushToe: 0,  down: ['kick', 'push'] },
    { name: 'Reach',       t: 0.40, hip: [25, -87],   torso: 20,  neck: 5,   hand: [83, -92],  wrist: -15, kick: [0, -8],     push: [50, -8],   kickToe: 0,  pushToe: 0,  down: ['kick', 'push'] },
    { name: 'Fold',        t: 0.75, hip: [28, -86],   torso: 68,  neck: -8,  hand: [105, -55], wrist: -25, kick: [0, -8],     push: [50, -8],   kickToe: 0,  pushToe: 0,  down: ['kick', 'push'] },
    { name: 'Hands down',  t: 1.05, hip: [60, -83],   torso: 118, neck: -28, hand: [128, -5],  wrist: 0,   kick: [-13, -46],  push: [50, -8],   kickToe: 45, pushToe: 0,  down: ['hand', 'push'] },
    { name: 'Kick',        t: 1.25, hip: [85, -98],   torso: 135, neck: -38, hand: [128, -5],  wrist: 0,   kick: [24, -157],  push: [56, -19],  kickToe: 60, pushToe: 25, down: ['hand'] },
    { name: 'Follow',      t: 1.48, hip: [114, -113], torso: 165, neck: -40, hand: [128, -5],  wrist: 0,   kick: [122, -198], push: [38, -132], kickToe: 65, pushToe: 55, down: ['hand'] },
    { name: 'Split',       t: 1.72, hip: [120, -114], torso: 171, neck: -40, hand: [128, -5],  wrist: 0,   kick: [146, -195], push: [77, -186], kickToe: 65, pushToe: 62, down: ['hand'] },
    { name: 'Handstand',   t: 2.05, hip: [127, -115], torso: 179, neck: -36, hand: [128, -5],  wrist: 0,   kick: [128, -200], push: [125, -200], kickToe: 70, pushToe: 70, down: ['hand'] },
    { name: 'Handstand end', t: 3.25, hip: [128, -115], torso: 180, neck: -36, hand: [128, -5], wrist: 0,  kick: [131, -200], push: [128, -200], kickToe: 70, pushToe: 70, down: ['hand'] },
    { name: 'Open',        t: 3.58, hip: [118, -113], torso: 169, neck: -38, hand: [128, -5],  wrist: 0,   kick: [127, -198], push: [48, -157], kickToe: 65, pushToe: 55, down: ['hand'] },
    { name: 'Lower',       t: 3.82, hip: [108, -110], torso: 160, neck: -36, hand: [128, -5],  wrist: 0,   kick: [74, -188],  push: [71, -40],  kickToe: 62, pushToe: 25, down: ['hand'] },
    { name: 'Foot lands',  t: 4.05, hip: [73, -91],   torso: 126, neck: -28, hand: [128, -5],  wrist: 0,   kick: [-2, -130],  push: [80, -8],   kickToe: 50, pushToe: 0,  down: ['hand', 'push'] },
    { name: 'Push up',     t: 4.32, hip: [61, -86],   torso: 96,  neck: -15, hand: [123, -25], wrist: -25, kick: [30, -8],    push: [80, -8],   kickToe: 0,  pushToe: 0,  down: ['kick', 'push'] },
    { name: 'Rise',        t: 4.72, hip: [57, -87],   torso: 42,  neck: 0,   hand: [106, -70], wrist: -20, kick: [30, -8],    push: [80, -8],   kickToe: 0,  pushToe: 0,  down: ['kick', 'push'] },
    { name: 'Finish',      t: 5.15, hip: [57, -88],   torso: 5,   neck: 6,   hand: [74, -83],  wrist: -15, kick: [30, -8],    push: [80, -8],   kickToe: 0,  pushToe: 0,  down: ['kick', 'push'] },
    { name: 'Rest',        t: 5.50, hip: [57, -88],   torso: 5,   neck: 6,   hand: [74, -83],  wrist: -15, kick: [30, -8],    push: [80, -8],   kickToe: 0,  pushToe: 0,  down: ['kick', 'push'] },
  ];
  const HOLD_FROM = 'Handstand'; // SETTINGS.hold stretches the gap after this pose

  // Body proportions and outline. Each outline row is [how far along the bone, front width, back width].
  const BODY = {
    torso: 50, neck: 20, upperArm: 31, foreArm: 29, thigh: 43, shin: 43,
    torsoShape: [[0, 5, 6], [0.2, 7.5, 7.5], [0.5, 9, 8], [0.78, 11, 10], [1, 7.5, 9], [1.1, 4, 5]],
    thighShape: [[0.08, 6, 6], [0.35, 9.2, 9], [0.7, 7.6, 6.8], [0.96, 6.4, 5.2]],
    shinShape: [[0.14, 5.6, 5.8], [0.36, 4.8, 7.4], [0.62, 4, 5.6], [0.92, 3.2, 3.2]],
    upperArmShape: [[0, 6.6, 6.6], [0.3, 6.4, 6.4], [0.65, 5, 5], [0.95, 4, 4.2]],
    foreArmShape: [[0.22, 5, 4.6], [0.55, 4, 3.8], [0.93, 2.7, 2.7]],
    farArm: [5, -1], // offset of the far hand
  };

  const RAD = Math.PI / 180;
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const len = (a) => Math.hypot(a[0], a[1]);
  const angle = (a) => Math.atan2(a[1], a[0]) / RAD;
  const dir = (deg) => [Math.cos(deg * RAD), Math.sin(deg * RAD)];
  const mid = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

  // Two-bone limb. bend = +1 for knees, -1 for elbows. Out-of-reach targets are pulled in.
  function limb(root, target, a, b, bend) {
    const v = sub(target, root);
    const want = len(v);
    const d = Math.max(Math.abs(a - b) + 0.1, Math.min(want, a + b - 0.02));
    const u = want ? [v[0] / want, v[1] / want] : [0, 1];
    const along = (a * a - b * b + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(0, a * a - along * along)) * bend;
    return { root, joint: add(add(root, u, along), [u[1], -u[0]], out), end: add(root, u, d), miss: want - d };
  }

  function solve(p) {
    const shoulder = add(p.hip, dir(p.torso - 90), BODY.torso);
    const head = add(shoulder, dir(p.torso - 90 + p.neck), BODY.neck);
    const arm = limb(shoulder, p.hand, BODY.upperArm, BODY.foreArm, -1);
    const farArm = limb(shoulder, add(p.hand, BODY.farArm), BODY.upperArm, BODY.foreArm, -1);
    const kick = limb(p.hip, p.kick, BODY.thigh, BODY.shin, 1);
    const push = limb(p.hip, p.push, BODY.thigh, BODY.shin, 1);
    const end = (l) => angle(sub(l.end, l.joint));
    const flat = (k) => p.down.includes(k);
    kick.tip = p.kickAim ?? (flat('kick') ? 0 : end(kick) - 90 + p.kickToe);
    push.tip = p.pushAim ?? (flat('push') ? 0 : end(push) - 90 + p.pushToe);
    arm.tip = p.handAim ?? (flat('hand') ? 0 : end(arm) + p.wrist);
    farArm.tip = arm.tip;
    return { hip: p.hip, torso: p.torso, neck: p.neck, shoulder, head, arm, farArm, kick, push };
  }

  // Smooth curve through the keys that never overshoots them.
  function curve(ts, vs, t, i) {
    const slope = (k) => (vs[k + 1] - vs[k]) / (ts[k + 1] - ts[k]);
    const tangent = (k) => {
      if (k === 0 || k === ts.length - 1) return 0;
      const a = slope(k - 1), b = slope(k);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    const h = ts[i + 1] - ts[i], s = (t - ts[i]) / h;
    return vs[i] * (1 + 2 * s) * (1 - s) ** 2 + tangent(i) * h * s * (1 - s) ** 2
      + vs[i + 1] * s * s * (3 - 2 * s) + tangent(i + 1) * h * s * s * (s - 1);
  }
  const unwrap = (list) => list.reduce((out, a) => {
    if (out.length) a += 360 * Math.round((out.at(-1) - a) / 360);
    return [...out, a];
  }, []);

  function buildTrack(poses, settings) {
    const h = poses.findIndex((p) => p.name === HOLD_FROM);
    const extra = h < 0 || h + 1 >= poses.length ? 0 : settings.hold - (poses[h + 1].t - poses[h].t);
    const ts = poses.map((p, i) => (h >= 0 && i > h ? p.t + extra : p.t));
    const keys = poses.map(solve);
    const channels = {};
    const point = (name, pts) => { channels[name + 'X'] = pts.map((p) => p[0]); channels[name + 'Y'] = pts.map((p) => p[1]); };
    const polar = (name, from, to) => {
      const v = keys.map((k) => sub(to(k), from(k)));
      channels[name + 'A'] = unwrap(v.map(angle)); channels[name + 'R'] = v.map(len);
    };
    channels.torso = poses.map((p) => p.torso);
    channels.neck = poses.map((p) => p.neck);
    point('hip', keys.map((k) => k.hip));
    polar('stack', (k) => k.arm.end, (k) => k.shoulder);
    for (const [name, limbName, root] of [['hand', 'arm', 'shoulder'], ['kick', 'kick', 'hip'], ['push', 'push', 'hip']]) {
      point(name, keys.map((k) => k[limbName].end));
      polar(name, (k) => k[root], (k) => k[limbName].end);
      channels[name + 'Tip'] = unwrap(keys.map((k) => k[limbName].tip));
    }
    const sample = (time) => {
      const t = Math.max(ts[0], Math.min(time, ts.at(-1) - 1e-6));
      let i = 0;
      while (i < ts.length - 2 && t >= ts[i + 1]) i++;
      const at = (name) => curve(ts, channels[name], t, i);
      const planted = (k) => poses[i].down.includes(k) && poses[i + 1].down.includes(k);
      const torso = at('torso');
      const p = { torso, neck: at('neck'), down: [], hip: [at('hipX'), at('hipY')] };
      if (planted('hand')) { // the body swings over fixed hands
        const shoulder = add([at('handX'), at('handY')], dir(at('stackA')), at('stackR'));
        p.hip = add(shoulder, dir(torso - 90), -BODY.torso);
      }
      const shoulder = add(p.hip, dir(torso - 90), BODY.torso);
      for (const [name, root] of [['hand', shoulder], ['kick', p.hip], ['push', p.hip]]) {
        p[name] = planted(name) ? [at(name + 'X'), at(name + 'Y')] : add(root, dir(at(name + 'A')), at(name + 'R'));
        p[name + 'Aim'] = planted(name) ? 0 : at(name + 'Tip');
      }
      return p;
    };
    return { ts, duration: ts.at(-1), sample };
  }

  // ---- drawing ----
  const n = (v) => v.toFixed(2);
  function spline(pts, closed) {
    const at = (i) => (closed ? pts[(i + pts.length) % pts.length] : pts[Math.max(0, Math.min(pts.length - 1, i))]);
    let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
      const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const c1 = add(b, sub(c, a), 1 / 6), c2 = add(c, sub(e, b), -1 / 6);
      d += `C${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(c[0])} ${n(c[1])}`;
    }
    return d + (closed ? 'Z' : '');
  }
  // Point beside a bone. side > 0 is the front of the body.
  function beside(a, b, k, side) {
    const v = sub(b, a), l = len(v) || 1;
    return add(mid(a, b, k), [v[1] / l, -v[0] / l], side);
  }
  const edges = (a, b, rows) => [rows.map(([k, f]) => beside(a, b, k, f)), rows.map(([k, , r]) => beside(a, b, k, -r))];
  const local = (o, deg, pts) => { const u = dir(deg), s = [-u[1], u[0]]; return pts.map(([x, y]) => add(add(o, u, x), s, y)); };

  function legPath(l) {
    const [tf, tb] = edges(l.root, l.joint, BODY.thighShape), [sf, sb] = edges(l.joint, l.end, BODY.shinShape);
    const foot = local(l.end, l.tip, [[5, 0.5], [10.5, 3.2], [16, 5.2], [17.5, 7], [15, 8], [7, 7], [0, 7.8], [-4.5, 7.6], [-5.6, 4.4]]);
    return spline([...tf, ...sf, ...foot, ...sb.reverse(), ...tb.reverse()], true);
  }
  function armPath(l) {
    const [uf, ub] = edges(l.root, l.joint, BODY.upperArmShape), [ff, fb] = edges(l.joint, l.end, BODY.foreArmShape);
    const hand = local(l.end, l.tip, [[4, -1.5], [9, 1.2], [15, 3.2], [15.5, 4.7], [9, 4.8], [2, 5], [-2.6, 4]]);
    return spline([beside(l.root, l.joint, -0.2, 0), ...uf, ...ff, ...hand, ...fb.reverse(), ...ub.reverse()], true);
  }
  function shortsPath(s, l, waist) {
    const hem = 0.44, H = s.hip;
    const hemF = beside(l.root, l.joint, hem, 10), hemB = beside(l.root, l.joint, hem, -9.6);
    if (!waist) return `M${[beside(l.root, l.joint, 0.12, 7), hemF, hemB, beside(l.root, l.joint, 0.12, -7)].map((p) => p.map(n).join(' ')).join('L')}Z`;
    // The hip side faces halfway between the torso and the thigh, so the seat stays round when folded.
    const f = add(sub(beside(s.shoulder, H, 1, 1), H), sub(beside(l.root, l.joint, 0, 1), H));
    const front = [f[0] / len(f), f[1] / len(f)];
    const waistF = beside(s.shoulder, H, 0.84, 8.2), waistB = beside(s.shoulder, H, 0.84, -8.2);
    return `${spline([waistF, add(H, front, 7.5), hemF])}L${hemB.map(n).join(' ')}${spline([hemB, beside(l.root, l.joint, 0.16, -11), add(H, front, -11.6), waistB]).replace(/^M[^C]*/, '')}Z`;
  }
  function parts(s) {
    const [tf, tb] = edges(s.hip, s.shoulder, BODY.torsoShape.map(([k, f, b]) => [k, -f, -b])); // the torso bone points up
    const headAim = s.torso - 90 + s.neck;
    const neck = [beside(s.shoulder, s.head, -0.1, 5), beside(s.shoulder, s.head, 0.7, 4.2), beside(s.shoulder, s.head, 0.7, -4.2), beside(s.shoulder, s.head, -0.1, -5)];
    const face = local(s.head, headAim, [[12.5, 0], [9, 7.6], [1, 9.4], [-6.5, 8.6], [-10, 5.4], [-9, 0], [-6.4, -6.6], [1, -9.6], [9, -7.8]]);
    const mark = (a, b, pts) => spline(pts.map(([k, side]) => beside(a, b, k, side)));
    const { hip: H, shoulder: S, kick, arm } = s;
    return {
      farArm: armPath(s.farArm), farLeg: legPath(s.push), farShorts: shortsPath(s, s.push, false),
      neck: spline(neck, true), head: spline(face, true),
      torso: spline([...tf, ...tb.reverse()], true),
      leg: legPath(kick), shorts: shortsPath(s, kick, true), arm: armPath(arm),
      marks: [
        mark(S, H, [[0.78, 8], [0.78, 0], [0.78, -7.6]]),                         // waistband
        mark(S, H, [[0.3, -4], [0.45, -6], [0.62, -4.5]]),                        // back
        mark(S, H, [[0.32, 5], [0.42, 7], [0.5, 5.5]]),                           // chest
        mark(S, H, [[0.52, 4], [0.62, 4.6], [0.7, 4]]),                           // stomach
        mark(kick.root, kick.joint, [[0.6, 3], [0.75, 3.6], [0.88, 2.6]]),        // thigh
        mark(kick.joint, kick.end, [[0.14, -1.5], [0.32, -3.6], [0.55, -2.4]]),   // calf
        mark(arm.root, arm.joint, [[0.22, 2.6], [0.4, 1.8], [0.55, -1.4]]),       // shoulder
        mark(arm.joint, arm.end, [[0.12, 1.4], [0.3, 1.8], [0.5, 0.8]]),          // forearm
      ].join(''),
    };
  }

  const ORDER = ['farArm', 'farLeg', 'farShorts', 'neck', 'head', 'torso', 'leg', 'shorts', 'marks', 'arm'];
  const VIEW = '-35 -228 222 240';
  const NS = 'http://www.w3.org/2000/svg';
  // Outline follows CSS `color`; the body fill follows `--handstand-fill`.
  function figure(svg) {
    const make = (tag, parent) => parent.appendChild(document.createElementNS(NS, tag));
    svg.setAttribute('viewBox', VIEW);
    const floor = make('path', svg);
    floor.setAttribute('d', 'M-25 1.2H178'); floor.setAttribute('stroke', 'currentColor'); floor.setAttribute('opacity', '.3'); floor.setAttribute('stroke-linecap', 'round');
    const g = make('g', svg);
    g.setAttribute('stroke', 'currentColor'); g.setAttribute('stroke-linecap', 'round'); g.setAttribute('stroke-linejoin', 'round');
    const els = {};
    const names = [...ORDER, 'armMarks'];
    for (const name of names) { els[name] = make('path', g); els[name].style.fill = /arks/.test(name) ? 'none' : 'var(--handstand-fill, #FFFFF2)'; }
    return (solved, settings = SETTINGS, opacity = 1) => {
      const d = parts(solved);
      // The last two marks sit on the near arm, so they go above it.
      const marks = d.marks.split(/(?=M)/);
      d.armMarks = marks.splice(-2).join(''); d.marks = marks.join('');
      for (const name of names) {
        els[name].setAttribute('d', d[name]);
        els[name].setAttribute('stroke-width', /arks/.test(name) ? settings.detail : settings.line);
        if (/arks/.test(name)) els[name].style.display = settings.detail ? '' : 'none';
      }
      floor.style.display = settings.floor ? '' : 'none';
      floor.setAttribute('stroke-width', settings.line * 0.6);
      g.setAttribute('opacity', opacity);
    };
  }

  // Plays the loop in an <svg>. Returns a function that stops it.
  function play(svg, settings = SETTINGS, poses = POSES) {
    const draw = figure(svg), track = buildTrack(poses, settings);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(solve(poses.find((p) => p.name === HOLD_FROM) ?? poses[0]), settings);
      return () => {};
    }
    let id, start;
    const tick = (now) => {
      start ??= now;
      const t = ((now - start) / 1000 * settings.speed) % track.duration;
      draw(solve(track.sample(t)), settings, fadeAt(t, track.duration, settings.fade));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }
  const fadeAt = (t, end, fade) => (fade ? Math.min(1, t / fade, (end - t) / fade) : 1);

  globalThis.Handstand = { SETTINGS, POSES, BODY, HOLD_FROM, solve, buildTrack, figure, play, fadeAt };
})();
