(function () {
"use strict";
// Pause-aware clock: every performance.now() call (and every animation-frame time) skips the time spent paused,
// so timers, throws, candles and animations all continue exactly where they stopped.
var paused = false, pauseOff = 0, pauseRaw = 0, pausedAudio = [], bootEl = document.getElementById("boot");
var _pn = performance.now.bind(performance); performance.now = function () { return _pn() - pauseOff; };

/* ===== EDIT ME: photo and texts ===== */
function $(id) { return document.getElementById(id); }
function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

/* ===== Scene ===== */
var GROUND = -0.04, WALL = [0.66, 0.67, 0.7], WOOD = [0.5, 0.35, 0.25], TRIM = [0.93, 0.85, 0.7];
var BULBS = [[1, .25, .25], [1, .8, .3], [.3, .9, .5], [.35, .6, 1], [1, .5, .85]];
var GBULBS = [0, .07, .14, .3, .4, .5, .58, .66, .75, .87].map(function (h) { return hsv(h, .9, 1); });   // bright RGB colours for the garden lights

var ROOM = { hx: 4.2, hz: 4.2, h: 3.4 };
var DOOR = { x: -4.2, z0: -1.18, z1: -.22 };   // front door on the left wall (hinge at z0, swings outward)
var GARDEN = { x0: -22, x1: -4.5, z0: -11, z1: 11, fence: 1.6 };   // fenced garden outside the front door (trees, snowmen and lights around the edges, middle kept open and empty) (x0 = far fence, z0/z1 = side fences, fence = fence height)
var PIC_SPOTS = [{ x: 3.3, y: 1.8, w: .41, h: .73 }, { x: 2.55, y: 2.15, w: .64, h: .36 }, { x: 2.55, y: 1.48, w: .5, h: .41, my: .95 }];   // extra pictures on the back wall, next to the fireplace sign: x = position along the wall, y = height; w/h = size of the picture itself (the frame is added around it)

var SNOW = { x: -12.5, z: 0 }, snowman = { n: 0, t: [0, 0, 0], pend: 0, scarf: -1, hat: -1, hop: 9 }, snowmanDone = false, SNOW_I = null;   // the snowman she builds in the middle of the garden
var SN_COLS = ["#e53946", "#4d8cff", "#34b36a", "#ff8fc0", "#ffd23f", "#a66bff"], SN_NAMES = ["Red", "Blue", "Green", "Pink", "Yellow", "Purple"];
function hexRgb(h) { return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255]; }
var BTN = { x: -7.2, z: -9.0 };   // the big button that calls the snowmen
var GARDEN_COLS = [], PLANT_COLS = [], CINE_TREES = [], CHIMNEYS = [];   // collision boxes for garden trees, snowmen and props
var COZY = { amb: [.36, .31, .35], gain: 1.7 };   // cozy room: amb = the soft general light inside (lower = darker room), gain = strength of the small corner lights
// Small warm lights in the corners and nooks (x, y, z, colour). There is deliberately nothing in the middle of the room.
var HOME_LIGHTS = [
  { p: [-3.7, 2.7, 3.7], c: [1, .74, .44] }, { p: [3.65, 2.7, 3.6], c: [1, .62, .5] }, { p: [-3.75, 2.3, .9], c: [.55, .62, 1] },
  { p: [-3.3, 2.3, -2.9], c: [1, .7, .5] }, { p: [3.3, 2.3, -2.9], c: [1, .7, .5] }, { p: [3.75, 2.5, -.8], c: [1, .72, .42] },
  { p: [-1.5, 2.4, -3.3], c: [1, .72, .42] }, { p: [0, 2.0, 3.75], c: [1, .74, .46] }, { p: [-3.8, 2.6, -1.0], c: [1, .78, .5] },
  { p: [2.2, 2.6, -3.75], c: [1, .76, .5] }, { p: [3.0, .4, 3.2], c: [1, .45, .55] }
];
var GLOWS = [], SPARKS = [], LAMP_LIGHTS = [], TREE_LIGHTS = [];   // soft glow sprites, drifting sparkles and the coloured lights that tint the snow
var FWBTN = { x: -7.2, z: 9.0 };   // the button that starts the garden fireworks
var BENCHES = [{ x: -7.0, z: 5.0, dir: 3 }, { x: -17.6, z: -4.6, dir: 0 }, { x: -11.0, z: -6.6, dir: 1 }, { x: -19.5, z: 5.2, dir: 0 }];   // benches: dir = the way it faces (0 = +x, 1 = +z, 2 = -x, 3 = -z)
var BENCH_FX = [1, 0, -1, 0], BENCH_FZ = [0, 1, 0, -1], BENCH_YAW = [Math.PI / 2, Math.PI, -Math.PI / 2, 0], BENCH_EYE = 1.12, BENCH_PITCH = .32;
function benchP(B, u, v) { return [B.x - BENCH_FZ[B.dir] * u + BENCH_FX[B.dir] * v, B.z + BENCH_FX[B.dir] * u + BENCH_FZ[B.dir] * v]; }   // u = across the bench, v = forward
// The big two-seat garden swing. x/z = centre, top = height of the top beam, len = chain length, sw = seat width, fz = distance of each A-frame from the centre (along z), lx = how far the legs spread (along x). The swing moves along x.
var SWING = { x: -19.2, z: -8.0, rot: -Math.PI / 4, top: 2.62, len: 2.15, sw: 1.7, fz: 1.2, lx: 1.25 };
var swingAng = .1, swingVel = 0, swingRide = null, swingYawF = Math.PI / 2 - SWING.rot, swingYawT = Math.PI / 2 - SWING.rot, swingLook = .05, swingMouse = false, swingK = { pump: false, brake: false }, SWING_I = null;
function swR(lx, lz) { var c = Math.cos(SWING.rot), n = Math.sin(SWING.rot); return [SWING.x + c * lx + n * lz, SWING.z - n * lx + c * lz]; }   // swing-local offset (lx = the way it faces, lz = sideways) to world x, z
var SWING_PROMPT = "Hold W or the mouse button to swing higher \uD83D\uDE80  \u00B7  S: slow down  \u00B7  E: get off";
function hsv(h, s, v) {
  h = ((h % 1) + 1) % 1; var i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  switch (i % 6) { case 0: return [v, t, p]; case 1: return [q, v, p]; case 2: return [p, v, t]; case 3: return [p, q, v]; case 4: return [t, p, v]; default: return [v, p, q]; }
}
function buildScene() {
  var cubes = [], pyrs = [], octas = [], spheres = [], petals = [], bulbs = [], hips = [], XT = [];   // XT = the big tree's garland: lights that slowly change colour
  function mk(x, y, z, w, h, d, c, e) { return { x: x, y: y, z: z, sx: w, sy: h, sz: d, c: c, e: e || 0, ry: 0 }; }
  function b(x, y, z, w, h, d, c, e) { cubes.push(mk(x, y, z, w, h, d, c, e)); }
  function p(x, y, z, w, h, d, c, e) { pyrs.push(mk(x, y, z, w, h, d, c, e)); }
  function o(x, y, z, w, h, d, c, e) { octas.push(mk(x, y, z, w, h, d, c, e)); }
  function sph(x, y, z, w, h, d, c, e) { spheres.push(mk(x, y, z, w, h, d, c, e)); }
  function pet(x, y, z, w, h, d, c, e, ry, tl) { var m = mk(x, y, z, w, h, d, c, e); m.ry = ry || 0; m.tl = tl || 0; petals.push(m); }   // low-poly smooth ellipsoid that can be turned (ry = yaw, tl = lean of the top outwards): rose petals and leaves   // smooth round ball (w/h/d = full diameters)
  var HX = ROOM.hx, HZ = ROOM.hz, CEIL = ROOM.h;

  // Floor, snow ground, ceiling
  b(0, -.02, 0, HX * 2 + .2, .04, HZ * 2 + .2, [.5, .36, .26]);
  b(0, -.06, 0, 200, .04, 200, [.96, .98, 1]);
  b(0, CEIL, 0, HX * 2 + .2, .05, HZ * 2 + .2, [.95, .9, .84]);
  // Wooden floor planks with seams and staggered joints, plus cream baseboards along the walls
  (function () {
    var ps = 4242, N = 32, pitch = (HX * 2 - .1) / N, i, k, x, jz;
    function pr() { ps = (ps * 16807) % 2147483647; return ps / 2147483647; }
    for (i = 0; i < N; i++) {
      x = -HX + .05 + pitch * (i + .5); k = .97 + pr() * .16;
      b(x, .0015, 0, pitch - .008, .003, HZ * 2 - .1, [.5 * k, .36 * k, .26 * k]);
      jz = (pr() - .5) * 6.4; b(x, .0033, jz, pitch - .008, .0012, .008, [.3, .2, .14]);
      if (pr() > .5) b(x, .0033, jz + (pr() > .5 ? 2.4 : -2.4), pitch - .008, .0012, .008, [.3, .2, .14]);
    }
    b(0, .06, -4.145, 8.3, .12, .03, TRIM); b(0, .06, 4.145, 8.3, .12, .03, TRIM); b(4.145, .06, 0, .03, .12, 8.3, TRIM);
    b(-4.145, .06, (-4.1 + DOOR.z0) / 2, .03, .12, DOOR.z0 + 4.1, TRIM); b(-4.145, .06, (DOOR.z1 + 4.1) / 2, .03, .12, 4.1 - DOOR.z1, TRIM);
  })();

  // Walls with window openings (axis "x" = wall runs along x at z=fixed, "z" = runs along z at x=fixed)
  function fp(axis, fixed, tc, yc, L, Hh, dep, col) {
    if (axis === "x") b(tc, yc, fixed, L, Hh, dep, col); else b(fixed, yc, tc, dep, Hh, L, col);
  }
  function frame(axis, fixed, w) {
    var inward = fixed > 0 ? -1 : 1, wh = w.yt - w.yb, yc = (w.yb + w.yt) / 2;
    fp(axis, fixed, w.c, w.yb, w.w + .16, .08, .2, TRIM);
    fp(axis, fixed, w.c, w.yt, w.w + .16, .08, .14, TRIM);
    fp(axis, fixed, w.c - w.w / 2, yc, .08, wh, .14, TRIM);
    fp(axis, fixed, w.c + w.w / 2, yc, .08, wh, .14, TRIM);
    if (w.w < 2) {   // the big window stays fully open (no middle bars)
      fp(axis, fixed, w.c, yc, .06, wh, .1, TRIM);
      fp(axis, fixed, w.c, yc, w.w, .05, .1, TRIM);
    }
    fp(axis, fixed, w.c, w.yb + .06, w.w + .2, .05, .24, [.97, .98, 1]);
    var cw = Math.min(.34, w.w * .24), cx = fixed + inward * .08, cy0 = w.yb - .12, cy1 = w.yt + .14;
    [-1, 1].forEach(function (s) { fp(axis, cx, w.c + s * (w.w / 2 - cw / 2 + .04), (cy0 + cy1) / 2, cw, cy1 - cy0, .05, [.62, .2, .22]); });
    fp(axis, fixed + inward * .1, w.c, w.yt + .17, w.w + .35, .04, .04, WOOD);
    // Window upgrade: pleated curtains with tie-backs and tassels, a scalloped valance, gold rod finials and a little frost in the glass corners
    (function () {
      var C1 = [.5, .14, .17], C2 = [.72, .27, .28], C3 = [.62, .2, .22], GD = [1, .84, .3], vw = w.w + .3, vn = Math.max(4, Math.round(vw / .14)), yc2 = (cy0 + cy1) / 2, q, k;
      function ap(t, y, n) { return axis === "x" ? [t, y, n] : [n, y, t]; }   // t = along the wall, n = across it
      [-1, 1].forEach(function (sd) {
        var ccx = w.c + sd * (w.w / 2 - cw / 2 + .04);
        for (k = 0; k < 4; k++) fp(axis, cx + inward * .012, ccx - cw / 2 + cw * (k + .5) / 4, yc2, cw / 4 - .012, cy1 - cy0 - .03, .05, k % 2 ? C2 : C1);
        fp(axis, cx + inward * .03, ccx, w.yb + .35, cw + .02, .035, .06, GD);
        q = ap(ccx - sd * cw * .3, w.yb + .27, cx + inward * .04); sph(q[0], q[1], q[2], .04, .08, .04, GD, .3);
        q = ap(w.c + sd * (w.w + .35) / 2, w.yt + .17, fixed + inward * .1); sph(q[0], q[1], q[2], .07, .07, .07, GD, .3);
        for (k = 0; k < 5; k++) { q = ap(w.c + sd * (w.w / 2 - .07 - k * .03), w.yb + .1 + k * .035, fixed); o(q[0], q[1], q[2], .03, .03, .03, [.95, .98, 1], .6); }
      });
      fp(axis, fixed + inward * .1, w.c, w.yt + .1, vw, .07, .05, C1); fp(axis, fixed + inward * .1, w.c, w.yt + .135, vw, .012, .052, GD);
      for (k = 0; k < vn; k++) { q = ap(w.c - vw / 2 + (k + .5) * vw / vn, w.yt + .06, fixed + inward * .1); sph(q[0], q[1], q[2], vw / vn * 1.05, .09, .05, C3); }
    })();
  }
  function wall(axis, fixed, wins) {
    var half = axis === "x" ? HX : HZ, cur = -half - .04, bot = -.025, top = CEIL + .025;
    wins.sort(function (a, c) { return a.c - c.c; });
    function seg(t0, t1, y0, y1) {
      if (t1 - t0 < .001 || y1 - y0 < .001) return;
      var tc = (t0 + t1) / 2, yc = (y0 + y1) / 2, L = t1 - t0, Hh = y1 - y0;
      if (axis === "x") b(tc, yc, fixed, L, Hh, .08, WALL); else b(fixed, yc, tc, .08, Hh, L, WALL);
    }
    wins.forEach(function (w) {
      seg(cur, w.c - w.w / 2, bot, top);
      seg(w.c - w.w / 2, w.c + w.w / 2, bot, w.yb);
      seg(w.c - w.w / 2, w.c + w.w / 2, w.yt, top);
      cur = w.c + w.w / 2;
    });
    seg(cur, half + .04, bot, top);
    wins.forEach(function (w) { if (!w.door) frame(axis, fixed, w); });
  }
  wall("x", -HZ, []);
  wall("x", HZ, [{ c: 0, w: 3, yb: .95, yt: 2.75 }, { c: -2.9, w: 1, yb: 1.05, yt: 2.65 }, { c: 2.9, w: 1, yb: 1.05, yt: 2.65 }]);
  wall("z", -HX, [{ c: -2.3, w: 1, yb: 1, yt: 2.6 }, { c: 3.2, w: 1.2, yb: 1, yt: 2.6 }, { c: (DOOR.z0 + DOOR.z1) / 2, w: DOOR.z1 - DOOR.z0, yb: -.025, yt: 2.15, door: true }]);
  wall("z", HX, [{ c: -2.1, w: 1.3, yb: 1, yt: 2.6 }, { c: .95, w: 1.3, yb: 1, yt: 2.6 }]);

  // Front door frame, porch and lantern (the door leaf itself is drawn in the render loop so it can swing)
  (function () {
    var z0 = DOOR.z0, z1 = DOOR.z1, zc = (z0 + z1) / 2, W2 = z1 - z0 + .16, DK = [.42, .28, .2];
    b(-4.2, 1.115, z0 - .04, .17, 2.23, .08, TRIM); b(-4.2, 1.115, z1 + .04, .17, 2.23, .08, TRIM);
    b(-4.2, 2.19, zc, .17, .08, W2, TRIM); b(-4.2, 2.27, zc, .21, .05, W2 + .1, WOOD);
    b(-4.22, .006, zc, .34, .02, z1 - z0, DK);                                   // threshold
    b(-4.85, -.02, zc, 1.4, .04, 1.7, [.5, .35, .25]);                           // porch deck
    b(-5.25, .012, zc - .5, .5, .025, .45, [.97, .99, 1]); b(-5.35, .012, zc + .55, .4, .025, .35, [.97, .99, 1]);   // snow on the deck
  })();

  // ===== Cottage exterior: cream siding on a stone base, a snowy red roof with a brick chimney (it smokes), a porch with a canopy and
  // hanging lanterns, trimmed windows with red shutters and flower boxes, and warm lights along the eaves. The inside is not touched. =====
  (function () {
    var CR = [.98, .9, .66], CRD = [.88, .77, .52], TW = [1, .97, .84], RD = [.76, .12, .14], RDD = [.5, .07, .1], BRK = [.62, .19, .16], BRKD = [.42, .12, .11],
      ST = [.46, .46, .53], STC = [.66, .66, .72], SN = [.97, .98, 1], GR = [.14, .38, .24], WL = [1, .9, .6], RL = [1, .3, .3], IR = [.17, .17, .22];
    function glow(c) { return c === SN ? .15 : (c === ST || c === STC) ? .2 : (c === BRK || c === BRKD) ? .28 : c === GR ? .2 : c === IR ? 0 : .32; }   // a little self-light, so the cream and the red stay warm under the cold moonlight
    var b = function (x, y, z, w, h, d, c, e) { cubes.push(mk(x, y, z, w, h, d, c, e === undefined ? glow(c) : e)); };
    var sph = function (x, y, z, w, h, d, c, e) { spheres.push(mk(x, y, z, w, h, d, c, e === undefined ? glow(c) : e)); };
    var PZ = (DOOR.z0 + DOOR.z1) / 2, EV = HX + .04 + .5, RY0 = 3.43, RH = 2.3, RR = 2.7;   // door centre, roof overhang edge, roof base height, rise and ridge half-length
    var SIDES = [
      { axis: "z", fixed: -HX, out: -1, wins: [{ c: -2.3, w: 1, yb: 1, yt: 2.6 }, { c: 3.2, w: 1.2, yb: 1, yt: 2.6 }, { c: PZ, w: DOOR.z1 - DOOR.z0, yb: -.025, yt: 2.15, door: true }] },
      { axis: "z", fixed: HX, out: 1, wins: [{ c: -2.1, w: 1.3, yb: 1, yt: 2.6 }, { c: .95, w: 1.3, yb: 1, yt: 2.6 }] },
      { axis: "x", fixed: -HZ, out: -1, wins: [] },
      { axis: "x", fixed: HZ, out: 1, wins: [{ c: 0, w: 3, yb: .95, yt: 2.75 }, { c: -2.9, w: 1, yb: 1.05, yt: 2.65 }, { c: 2.9, w: 1, yb: 1.05, yt: 2.65 }] }
    ];
    function spans(lo, hi, cuts) {   // the stretch [lo, hi] without the cut-out intervals
      var out = [], cur = lo;
      cuts.slice().sort(function (a, c) { return a[0] - c[0]; }).forEach(function (c) { if (c[0] > cur) out.push([cur, Math.min(c[0], hi)]); cur = Math.max(cur, c[1]); });
      if (cur < hi) out.push([cur, hi]);
      return out;
    }
    function hip(w, d, h, rl, x, y, z, col, ry) { var m = mk(x, y, z, 1, 1, 1, col, glow(col)); m.ry = ry || 0; hips.push({ g: hipGeo(w, d, h, rl), m: m }); }

    SIDES.forEach(function (sd) {
      var half = sd.axis === "x" ? HX : HZ, L0 = -half - .09, L1 = half + .09, wins = sd.wins.slice().sort(function (a, c) { return a.c - c.c; }), k, t, yy;
      function put(t, y, L, Hh, off, dep, col, e) { var f = sd.fixed + sd.out * off; if (sd.axis === "x") b(t, y, f, L, Hh, dep, col, e); else b(f, y, t, dep, Hh, L, col, e); }   // a board on this wall: t = along it, off = distance out from the wall's middle
      function ball(t, y, off, w, h, d, col, e) { var f = sd.fixed + sd.out * off; if (sd.axis === "x") sph(t, y, f, w, h, d, col, e); else sph(f, y, t, d, h, w, col, e); }
      var cuts = wins.map(function (w) { return [w.c - w.w / 2, w.c + w.w / 2]; });
      // cream siding (cut around every opening), with a thin board line every 30 cm
      spans(L0, L1, cuts).forEach(function (s) { put((s[0] + s[1]) / 2, CEIL / 2, s[1] - s[0], CEIL, .065, .05, CR); });
      wins.forEach(function (w) { if (w.yb > .001) put(w.c, w.yb / 2, w.w, w.yb, .065, .05, CR); put(w.c, (w.yt + CEIL) / 2, w.w, CEIL - w.yt, .065, .05, CR); });
      for (yy = .72; yy < CEIL - .12; yy += .3) {
        var rc = [];
        wins.forEach(function (w) { if (yy > Math.max(w.yb, 0) - .16 && yy < w.yt + .16) rc.push([w.c - w.w / 2 - .16, w.c + w.w / 2 + .16]); });
        spans(L0 + .1, L1 - .1, rc).forEach(function (s) { if (s[1] - s[0] > .06) put((s[0] + s[1]) / 2, yy, s[1] - s[0], .035, .095, .03, CRD); });
      }
      // stone base (open at the doorway) with a pale cap
      spans(L0, L1, wins.filter(function (w) { return w.door; }).map(function (w) { return [w.c - w.w / 2 - .12, w.c + w.w / 2 + .12]; })).forEach(function (s) {
        var mid = (s[0] + s[1]) / 2, len = s[1] - s[0];
        put(mid, .235, len, .55, .11, .14, ST); put(mid, .535, len + .02, .05, .12, .2, STC);
        for (t = s[0] + .35; t < s[1] - .2; t += .7) put(t, .26, .015, .5, .115, .15, [.36, .36, .43]);   // a few stone joints
      });
      // top board under the roof
      put(0, 3.3, 2 * half + .4, .16, .13, .08, TW);
      // windows and the door: white casings, snowy sills, red shutters, flower boxes
      wins.forEach(function (w) {
        var hw = w.w / 2, hh = w.yt - w.yb, yc = (w.yb + w.yt) / 2;
        if (w.door) {
          [-1, 1].forEach(function (s) { put(w.c + s * (hw + .09), 1.25, .14, 2.5, .1, .06, TW); });
          put(w.c, 2.42, w.w + .5, .15, .11, .09, TW); put(w.c, 2.54, w.w + .4, .08, .115, .12, RD);
          return;
        }
        [-1, 1].forEach(function (s) { put(w.c + s * (hw + .06), yc, .12, hh + .2, .1, .06, TW); });
        put(w.c, w.yt + .1, w.w + .4, .14, .1, .07, TW); put(w.c, w.yt + .19, w.w + .5, .05, .1, .1, TW); put(w.c, w.yt + .225, w.w + .46, .03, .1, .09, SN);
        put(w.c, w.yb - .06, w.w + .3, .07, .13, .2, TW); put(w.c, w.yb - .015, w.w + .26, .035, .13, .18, SN);
        if (w.w < 2) [-1, 1].forEach(function (s) {
          var sw = w.w < 1.1 ? .32 : .4, tc = w.c + s * (hw + .14 + sw / 2 + .02);
          put(tc, yc, sw, hh + .14, .105, .05, RD); put(tc, yc + hh * .22, sw * .62, hh * .32, .13, .03, RDD); put(tc, yc - hh * .22, sw * .62, hh * .32, .13, .03, RDD);
        });
        var bw = w.w + .16, by = w.yb - .27, n = Math.max(3, Math.round(bw / .22));
        put(w.c, by, bw, .22, .17, .2, TW); put(w.c, by - .03, bw + .02, .08, .275, .02, RD);
        for (k = 0; k < n; k++) {
          var tt = w.c - bw / 2 + (k + .5) * bw / n;
          ball(tt, by + .14, .17, bw / n * 1.15, .2, .17, GR); ball(tt + (k % 2 ? .04 : -.04), by + .25, .19, .1, .1, .1, k % 3 === 1 ? WL : [.92, .15, .2], .35);
        }
        put(w.c, by + .115, bw - .06, .035, .17, .17, SN);
      });
      // snow piled along the foot of the wall (not in front of the door)
      var dw = wins.filter(function (w) { return w.door; })[0];
      for (t = -half + .7, k = 0; t < half - .3; t += 1.25, k++) { if (dw && Math.abs(t - dw.c) < 1.6) continue; ball(t, GROUND + .1, .34, .9 + (k % 3) * .22, .3 + (k % 2) * .08, .55, SN); }
    });
    // corner boards
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { b(sx * (HX + .075), 1.75, sz * (HZ + .075), .17, 3.5, .17, TW); }); });

    // roof: a red hip roof with a blanket of snow on top (the red shows along the eaves), fascia boards and a pale underside
    hip(2 * EV, 2 * EV, RH, RR, 0, RY0, 0, RD, Math.PI / 2);
    hip(2 * EV * .82, 2 * EV * .82, RH * .82, RR * .82, 0, RY0 + RH * .18 + .05, 0, SN, Math.PI / 2);
    b(-EV, 3.4, 0, .08, .17, 2 * EV + .08, TW); b(EV, 3.4, 0, .08, .17, 2 * EV + .08, TW); b(0, 3.4, -EV, 2 * EV + .08, .17, .08, TW); b(0, 3.4, EV, 2 * EV + .08, .17, .08, TW);
    (function () { var ow = EV - (HX + .04), mid = (EV + HX + .04) / 2, ln = 2 * EV; b(-mid, 3.41, 0, ow, .04, ln, TW); b(mid, 3.41, 0, ow, .04, ln, TW); b(0, 3.41, -mid, 2 * (HX + .04), .04, ow, TW); b(0, 3.41, mid, 2 * (HX + .04), .04, ow, TW); })();

    // brick chimney through the roof, with a stone cap, snow and smoke
    var CHX = 0, CHZ = -2.9, i2;
    b(CHX, 5.9, CHZ, .85, 2.0, .85, BRK);
    for (i2 = 0; i2 < 9; i2++) b(CHX, 4.95 + i2 * .22, CHZ, .88, .025, .88, BRKD);
    b(CHX, 6.93, CHZ, 1.05, .1, 1.05, STC); b(CHX, 6.99, CHZ, .95, .05, .95, SN); b(CHX, 7.03, CHZ, .46, .04, .46, [.1, .08, .1], 0);
    CHIMNEYS.push({ x: CHX, z: CHZ, ph: CHIMNEYS.length * 1.7, y: 7.1 });

    // porch: two posts, beams, a small red roof with snow, hanging lanterns
    [-1, 1].forEach(function (s) {
      var pz = PZ + s * .8;
      b(-5.5, 1.3, pz, .13, 2.6, .13, TW); b(-5.5, .06, pz, .22, .12, .22, STC); b(-5.5, 2.5, pz, .2, .08, .2, TW);
      b(-4.9, 2.45, pz, 1.2, .12, .12, TW);
      GARDEN_COLS.push({ a: -5.58, b: -5.42, c: pz - .08, d: pz + .08 });
    });
    b(-5.5, 2.45, PZ, .12, .12, 1.72, TW);
    b(-4.975, 2.5, PZ, 1.75, .04, 2.3, TW);   // porch ceiling
    hip(2.3, 1.75, .6, .275, -4.975, 2.52, PZ, RD, Math.PI / 2);
    hip(2.3 * .78, 1.75 * .78, .6 * .78, .275 * .78, -4.975, 2.52 + .6 * .22 + .04, PZ, SN, Math.PI / 2);
    [-1, 1].forEach(function (s) {
      var lz = PZ + s * .4;
      b(-5.3, 2.33, lz, .015, .36, .015, IR); b(-5.3, 2.12, lz, .2, .04, .2, IR); b(-5.3, 1.98, lz, .15, .24, .15, WL, 1.2); b(-5.3, 1.84, lz, .2, .04, .2, IR);
      bulbs.push({ x: -5.3, y: 1.98, z: lz, c: [1, .85, .5], i: bulbs.length, size: .08 });
      GLOWS.push({ x: -5.3, y: 1.98, z: lz, size: 1.5, c: [1, .78, .45], ph: s * .6 + .3 });
    });
    // warm lights along the front eave (cream, with a red one now and then)
    for (i2 = 0; i2 < 17; i2++) {
      var lz2 = -4.4 + i2 * .55, lc = i2 % 3 === 2 ? RL : WL;
      bulbs.push({ x: -EV - .03, y: 3.27, z: lz2, c: lc, i: bulbs.length, size: .05 });
      if (i2 % 2 === 0) GLOWS.push({ x: -EV - .05, y: 3.27, z: lz2, size: .55, c: lc, ph: i2 * .37 });
    }
  })();

  // Rug
  b(0, .01, .6, 3.6, .02, 2.6, [.62, .18, .22]); b(0, .015, .6, 3.2, .02, 2.2, [.74, .3, .32]); b(0, .02, .6, 2.4, .02, 1.6, [.86, .62, .4]);
  // Main rug (upgraded): gold stripes, a layered diamond medallion, corner diamonds and fringe on both ends
  [-1, 1].forEach(function (s) {
    b(0, .0255, .6 + s * 1.05, 3.0, .002, .03, [1, .84, .3], .2); b(s * 1.45, .0255, .6, .03, .002, 2.1, [1, .84, .3], .2);
    for (var q = 0; q < 36; q++) b(s * 1.85, .012, -.62 + q * .07, .1, .008, .02, [.97, .92, .82]);
    [-1, 1].forEach(function (t) { o(s * .95, .034, .6 + t * .5, .28, .012, .18, [.95, .75, .5], .1); });
  });
  o(0, .034, .6, 1.1, .012, .7, [.95, .75, .5], .1); o(0, .037, .6, .55, .012, .35, [.74, .3, .32]); o(0, .04, .6, .2, .012, .12, [1, .84, .3], .4);

  // Fireplace (back wall): a cosy fieldstone chimney breast with a deep firebox, a stone hearth, an iron grate with crossed logs,
  // a wooden mantel with a pine garland, warm lights and three stockings. The flames themselves are drawn every frame (see fireUpdate).
  var FST = [[.66, .54, .45], [.58, .47, .4], [.72, .6, .5], [.52, .42, .37], [.63, .5, .4]], fsS = 7, MORTAR = [.27, .23, .21], IRON = [.09, .09, .1];
  function fsr() { fsS = (fsS * 16807) % 2147483647; return fsS / 2147483647; }
  function fstone(x, y, z, w, h, d) { var c = FST[Math.floor(fsr() * FST.length)], k = .9 + fsr() * .18; b(x, y, z, w, h, d, [c[0] * k, c[1] * k, c[2] * k]); }
  b(-.455, .6, -3.8, .17, 1.2, .48, MORTAR); b(.455, .6, -3.8, .17, 1.2, .48, MORTAR);   // mortar cores of the two pillars
  b(0, .95, -3.8, .7, .5, .48, MORTAR);                                                    // mortar core above the opening
  (function () {
    var yy = 0, row = 0, hh, sd;
    while (yy < 1.19) {   // the two pillars: courses of stones, every other course split in two for a staggered look
      hh = Math.min(1.2 - yy, .094 + fsr() * .03);
      [-1, 1].forEach(function (sd) {
        if (row % 2) { fstone(sd * .455 - .047, yy + hh / 2, -3.8, .088, hh - .01, .505 + fsr() * .012); fstone(sd * .455 + .047, yy + hh / 2, -3.8, .088, hh - .01, .505 + fsr() * .012); }
        else fstone(sd * .455, yy + hh / 2, -3.8, .186, hh - .01, .505 + fsr() * .012);
      });
      yy += hh; row++;
    }
    yy = .7; row = 0;
    while (yy < 1.19) {   // the stones above the opening
      hh = Math.min(1.2 - yy, .1);
      if (row % 2) [[-.3, .116], [-.12, .236], [.12, .236], [.3, .116]].forEach(function (q) { fstone(q[0], yy + hh / 2, -3.8, q[1], hh - .01, .505 + fsr() * .012); });
      else [-.24, 0, .24].forEach(function (x) { fstone(x, yy + hh / 2, -3.8, .236, hh - .01, .505 + fsr() * .012); });
      yy += hh; row++;
    }
  })();
  // inside the firebox: floor, sooty back wall, sooty sides and roof
  b(0, .04, -3.8, .72, .08, .5, [.2, .17, .16]);
  b(0, .39, -3.965, .72, .62, .14, [.1, .07, .06]); b(0, .39, -3.9, .72, .62, .02, [.16, .1, .08]);
  b(-.35, .39, -3.72, .02, .62, .34, [.13, .09, .08]); b(.35, .39, -3.72, .02, .62, .34, [.13, .09, .08]);
  b(0, .69, -3.72, .72, .02, .34, [.1, .07, .06]);
  // hearth: a low stone slab in front with a lighter lip and flagstones
  b(0, .025, -3.365, 1.4, .05, .39, [.43, .39, .36]); b(0, .03, -3.17, 1.42, .06, .03, [.56, .51, .47]);
  [-.46, 0, .46].forEach(function (x, q) { b(x, .054, -3.365, .44, .006, .33, q % 2 ? [.5, .45, .41] : [.4, .36, .34]); });
  // iron grate: two front andirons with ball tops, rails and a back bar, then the crossed logs
  [-.27, .27].forEach(function (x) {
    b(x, .2, -3.64, .035, .24, .035, IRON); sph(x, .335, -3.64, .06, .06, .06, IRON); b(x, .105, -3.74, .03, .03, .2, IRON); b(x, .105, -3.84, .035, .06, .035, IRON);
  });
  b(0, .125, -3.84, .54, .025, .025, IRON);
  b(0, .13, -3.8, .5, .09, .09, [.28, .17, .1]); b(0, .13, -3.68, .46, .085, .085, [.3, .19, .11]);
  b(.02, .205, -3.74, .46, .085, .085, [.26, .16, .09]); cubes[cubes.length - 1].ry = .35;
  b(-.06, .275, -3.74, .38, .07, .07, [.32, .2, .12]); cubes[cubes.length - 1].ry = -.4;
  // mantel: wooden beam with a front lip and two corbels
  b(0, 1.25, -3.8, 1.4, .1, .6, WOOD); b(0, 1.195, -3.535, 1.34, .03, .05, [.4, .27, .19]);
  [-.58, .58].forEach(function (x) { b(x, 1.13, -3.56, .09, .13, .09, [.45, .31, .22]); b(x, 1.055, -3.56, .06, .05, .06, [.4, .27, .19]); });
  // pine garland draped along the front of the mantel, with berries and tiny warm lights
  for (var gi = 0; gi < 17; gi++) {
    var gt = gi / 16, gx = -.64 + gt * 1.28, gy = 1.205 - .09 * Math.sin(Math.PI * gt), gg = [[.16, .4, .2], [.2, .48, .24], [.12, .34, .18]][gi % 3];
    sph(gx, gy, -3.49, .13, .075, .07, gg); sph(gx + .04, gy + .03, -3.475, .08, .05, .05, [.22, .52, .27]);
    if (gi % 3 === 1) sph(gx, gy - .02, -3.45, .03, .03, .03, [.85, .12, .15], .15);
    if (gi % 3 === 0) bulbs.push({ x: gx, y: gy - .035, z: -3.445, c: [[1, .78, .45], [1, .68, .36], [1, .86, .62]][gi / 3 % 3], i: bulbs.length, size: .018 });
  }
  // three stockings hanging from the mantel
  [[-.34, [.78, .15, .18]], [0, [.2, .5, .3]], [.34, [.88, .5, .6]]].forEach(function (S) {
    var x = S[0], c = S[1], t = [1, .96, .9];
    b(x, 1.055, -3.465, .1, .2, .03, c); b(x + .035, .955, -3.465, .16, .08, .03, c); b(x + .095, .955, -3.465, .05, .06, .03, t);
    b(x, 1.17, -3.465, .125, .045, .04, t); b(x, .99, -3.45, .075, .05, .014, [.95, .8, .35], .2);
  });
  GLOWS.push({ x: 0, y: .4, z: -3.5, size: 1.9, c: [1, .45, .12], ph: .3 });    // warm halo around the fire
  GLOWS.push({ x: 0, y: .08, z: -3.2, size: 1.5, c: [1, .4, .1], ph: .8 });     // firelight spilling onto the hearth

  // Bed corner (front-right): rug, bigger bed against the right wall, nightstand with the phone on top
  var DK = [.42, .29, .2], LT = [.62, .45, .33], ZC = 3.1, BW = 2.04;
  b(2.75, .003, 2.8, 2.7, .006, 2.6, [.97, .9, .85]);                                   // rug border
  b(2.75, .007, 2.8, 2.5, .006, 2.4, [.86, .38, .52]);                                  // rug
  [-1, 1].forEach(function (s) { b(2.75 + s * 1.05 * 0, .0105, 2.8 + s * 1.05, 2.2, .002, .04, [1, .85, .9], .15); b(2.75 + s * .95, .0105, 2.8, .04, .002, 2.2, [1, .85, .9], .15); });
  for (var fq = 0; fq < 35; fq++) b(1.37, .004, 1.6 + fq * .07, .06, .004, .02, [.97, .9, .85]);   // fringe at the foot of the bed rug
  // frame, mattress, footboard, headboard
  b(2.85, .2, ZC, 2.5, .28, BW, DK);
  b(2.85, .42, ZC, 2.4, .16, BW - .1, [.97, .95, .92]);
  b(1.63, .4, ZC, .06, .4, BW + .04, DK); b(1.63, .62, ZC, .08, .04, BW + .1, LT);
  b(4.04, .72, ZC, .1, 1.15, BW + .1, DK);
  b(3.99, .8, ZC, .03, .75, BW - .3, [.9, .45, .58]);                                  // padded headboard panel
  [1.0, .65].forEach(function (yy) { [-.5, 0, .5].forEach(function (dz) { o(3.965, yy, ZC + dz, .05, .05, .05, [1, .93, .85], .2); }); });
  b(4.04, .82, ZC - BW / 2, .12, 1.25, .12, LT); b(4.04, .82, ZC + BW / 2, .12, 1.25, .12, LT);
  o(4.04, 1.5, ZC - BW / 2, .09, .09, .09, [1, .86, .3], .5); o(4.04, 1.5, ZC + BW / 2, .09, .09, .09, [1, .86, .3], .5);
  // pillows, blanket with a pixel heart, folded edge
  b(3.72, .57, ZC - .46, .3, .13, .66, [1, .93, .95]); b(3.72, .57, ZC + .46, .3, .13, .66, [1, .78, .86]);
  o(3.72, .64, ZC - .46, .12, .02, .2, [1, 1, 1], .1); o(3.72, .64, ZC + .46, .12, .02, .2, [1, 1, 1], .1);
  b(2.7, .52, ZC, 1.85, .06, BW - .04, [.82, .2, .38]);
  b(3.6, .55, ZC, .16, .075, BW - .02, [1, .88, .92]);
  [".11.11.", "1111111", "1111111", ".11111.", "..111..", "...1..."].forEach(function (r, j) {
    for (var i = 0; i < 7; i++) if (r[i] === "1") b(2.7 + (2.5 - j) * .15, .557, ZC + (i - 3) * .15, .15, .012, .15, [1, .85, .9], .2);
  });
  // nightstand (small cabinet look): body, top slab, feet, two drawers with gold handles
  b(3.85, .34, 1.78, .5, .52, .46, WOOD);
  b(3.85, .62, 1.78, .56, .04, .5, LT);
  [[-.2, -.17], [-.2, .17], [.2, -.17], [.2, .17]].forEach(function (q) { b(3.85 + q[0], .04, 1.78 + q[1], .06, .08, .06, DK); });
  b(3.595, .5, 1.78, .014, .2, .38, LT); b(3.595, .27, 1.78, .014, .2, .38, LT);
  b(3.58, .5, 1.78, .025, .03, .12, [1, .85, .4], .3); b(3.58, .27, 1.78, .025, .03, .12, [1, .85, .4], .3);
  // on top: phone, candle (flame is drawn at runtime)
  b(3.85, .6525, 1.84, .17, .025, .28, [.1, .12, .16]); b(3.85, .667, 1.84, .14, .005, .24, [.5, .8, 1], .3);
  b(3.72, .695, 1.6, .08, .11, .08, [.95, .9, .78]);
  // Bed + nightstand (upgraded): feet, pink bed skirt, quilt drape and stripes, bolster, cushions, folded throw, drawer panels
  [[1.7, 2.14], [1.7, 4.06], [3.95, 2.14], [3.95, 4.06]].forEach(function (q) { b(q[0], .03, q[1], .08, .06, .08, DK); });
  b(2.85, .13, 2.07, 2.46, .14, .012, [.95, .78, .84]); b(1.585, .13, ZC, .012, .14, BW, [.95, .78, .84]);
  b(2.7, .43, 2.095, 1.85, .2, .015, [.78, .17, .34]); b(2.7, .43, 4.105, 1.85, .2, .015, [.78, .17, .34]);
  [3.3, 3.38].forEach(function (x) { b(x, .554, ZC, .04, .004, BW - .04, [1, .84, .3], .25); });
  sph(3.45, .63, ZC, .18, .18, 1.6, [.9, .5, .62]); b(3.3, .66, ZC - .55, .22, .22, .08, [1, .93, .82]); cubes[cubes.length - 1].ry = .4; b(3.25, .66, ZC + .6, .2, .2, .08, [1, .84, .3], .15); cubes[cubes.length - 1].ry = -.5;
  b(1.95, .58, ZC, .3, .04, 1.0, [.97, .9, .82]); b(1.95, .602, ZC, .3, .004, .12, [.8, .25, .35]);
  b(3.594, .5, 1.78, .004, .13, .3, DK); b(3.594, .27, 1.78, .004, .13, .3, DK); b(3.85, .645, 1.78, .58, .012, .52, LT);


  // Gift pile beside the left tree: three boxes together (one gift), with a letter on top
  function giftBox(cx, cz, w, h, d, base, rib, y0) {
    var cy = y0 + h / 2;
    b(cx, cy, cz, w, h, d, base);
    b(cx, cy, cz, w + .02, h + .012, .08, rib, .25);   // ribbon along x
    b(cx, cy, cz, .08, h + .012, d + .02, rib, .25);   // ribbon along z
  }
  function giftBow(x, y, z, col) {
    o(x - .07, y + .05, z, .09, .07, .06, col, .35); o(x + .07, y + .05, z, .09, .07, .06, col, .35); o(x, y + .03, z, .05, .05, .05, col, .5);
  }
  b(-3.36, .004, 3.8, 1.5, .01, .72, [.72, .12, .18]);                       // small red mat under the pile
  giftBox(-3.7, 3.82, .62, .46, .62, [.96, .3, .5], [1, .86, .3], .01);       // big box (pink + gold)
  giftBox(-3.02, 3.9, .44, .34, .44, [.4, .62, .98], [.97, .97, 1], .01);   // medium box (blue + silver)
  giftBox(-3.7, 3.82, .36, .28, .36, [.68, .52, .95], [1, .86, .3], .47);     // small box on top (purple + gold)
  giftBow(-3.02, .35, 3.9, [.97, .97, 1]);                                  // bow on the medium box
  giftBow(-3.7, .22, 3.49, [1, .86, .3]);                                    // bow on the front of the big box
  // The letter on top: cream envelope, pink edge, red wax seal
  // (bigger now: a big glowing envelope leaning up on the top box, tilted towards the player, with a gold border and a big red seal)
  (function () {
    var LX = -3.7, LY = .9, LZ = 3.86, TL = .9, RY = Math.PI, ct = Math.cos(TL), st = Math.sin(TL), cw = Math.cos(RY), sw = Math.sin(RY), GOLDL = [1, .84, .3], PINKL = [1, .5, .65];
    function lp(u, n, v, w, h, d, c, e) {   // piece placed on the tilted envelope plate: u across, n out of the paper, v up/down the paper
      var py = n * ct - v * st, pz = n * st + v * ct, px = u * cw + pz * sw, pz2 = -u * sw + pz * cw, m = mk(LX + px, LY + py, LZ + pz2, w, h, d, c, e);
      m.ry = RY; m.tl = TL; cubes.push(m);
    }
    lp(0, -.004, 0, .62, .008, .44, GOLDL, .45);                 // gold border
    lp(0, .002, 0, .56, .012, .38, [1, .97, .86], .4);           // cream paper
    lp(0, .009, -.18, .56, .004, .03, PINKL, .4); lp(0, .009, .18, .56, .004, .03, PINKL, .4);
    lp(-.27, .009, 0, .03, .004, .38, PINKL, .4); lp(.27, .009, 0, .03, .004, .38, PINKL, .4);
    lp(0, .009, -.07, .5, .004, .02, PINKL, .35);                // flap edge
    lp(0, .016, -.04, .12, .012, .12, [.9, .06, .18], .7);       // red wax seal
    lp(0, .024, -.04, .06, .008, .06, GOLDL, .8);                // gold heart centre
    b(-3.7, .9, 4.005, .14, .3, .03, [.9, .72, .35], .2);       // little support behind the letter
  })();
  GLOWS.push({ x: -3.7, y: .92, z: 3.86, size: .95, c: [1, .82, .5], ph: .2 });   // soft golden glow around the letter

  // Photo frame (back wall)
  b(1.55, 1.8, -4.135, .84, .6, .03, [.45, .3, .2]); b(1.55, 1.8, -4.115, .7, .46, .02, [.93, .86, .75]);
  // Extra pictures: framed on the back wall, same wall as the first photo
  (CFG.pics || []).forEach(function (pc, i) { var sp = PIC_SPOTS[i]; if (!sp) return; b(sp.x, sp.y, -4.135, sp.w + .16, sp.h + .16, .03, [.45, .3, .2]); b(sp.x, sp.y, -4.115, sp.w + .04, sp.h + .04, .02, [.93, .86, .75]); });

  // "Happy Birthday" sign above the fireplace (text is a texture), with two balloon bouquets tied to its top corners
  b(0, 2.35, -4.135, 2.02, 1.07, .03, WOOD); b(0, 2.35, -4.115, 1.94, .99, .02, [.93, .86, .75]);
  function cord(x0, y0, z0, x1, y1, z1) {
    var n = Math.ceil(Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0) + (z1 - z0) * (z1 - z0)) / .022);
    for (var i = 0; i <= n; i++) { var t = i / n; b(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, .012, .012, .012, [.92, .92, .96]); }
  }
  function balloon(x, y, z, s, col, K) {
    o(x, y, z, s, s, s, col, .25);                                        // body
    o(x - s * .22, y + s * .3, z + s * .24, s * .22, s * .26, s * .12, [1, 1, 1], .5); // shine
    o(x, y - s * .98, z, s * .16, s * .13, s * .16, col, .1);             // knot
    cord(x, y - s * 1.08, z, K[0], K[1], K[2]);
  }
  var KL = [-.95, 2.87, -4.09], KR = [.95, 2.87, -4.09];
  [[-1.12, 3, -3.95, .32, [1, .42, .62]], [-1.4, 2.82, -3.88, .3, [1, .82, .28]], [-.84, 3.05, -3.9, .28, [.4, .68, 1]], [-1.66, 3.02, -3.93, .26, [.45, .88, .55]]].forEach(function (q) { balloon(q[0], q[1], q[2], q[3], q[4], KL); });
  [[1.12, 3, -3.95, .32, [.72, .5, 1]], [1.4, 2.82, -3.88, .3, [.95, .22, .32]], [.84, 3.05, -3.9, .28, [1, .7, .85]], [1.66, 3.02, -3.93, .26, [.35, .85, .85]]].forEach(function (q) { balloon(q[0], q[1], q[2], q[3], q[4], KR); });
  b(-.95, 2.87, -4.085, .09, .05, .03, [.9, .15, .3]); b(.95, 2.87, -4.085, .09, .05, .03, [.9, .15, .3]);
  [[-1.22, 2.7], [-1.9, 2.55], [1.22, 2.7], [1.9, 2.55]].forEach(function (q) { o(q[0], q[1], -4.08, .06, .07, .03, [1, .85, .35], 1); });
  heart(-1.55, 2.45, -4.11, .03, [1, .4, .6], .8, false); heart(1.55, 2.62, -4.11, .03, [1, .4, .6], .8, false);

  // Armchair next to the fireplace
  // Armchair (upgraded): wooden feet, piped seat cushion, tufted back with gold buttons, rolled top and arms, throw pillow and blanket
  var AG = [.2, .38, .31], AG2 = [.25, .47, .38], AG3 = [.15, .29, .24], GOLD = [1, .84, .3];
  [-1.9, -1.1].forEach(function (x) { [-3.76, -3.06].forEach(function (z) { b(x, .05, z, .07, .1, .07, [.42, .28, .2]); }); });
  b(-1.5, .19, -3.4, .98, .18, .85, AG3); b(-1.5, .36, -3.33, .8, .15, .7, AG2); sph(-1.5, .44, -3.33, .78, .07, .68, AG2);
  b(-1.5, .31, -2.97, .82, .025, .03, [.32, .58, .47]);
  b(-1.5, .66, -3.78, .9, .74, .16, AG); b(-1.5, .7, -3.67, .76, .56, .1, AG2); sph(-1.5, 1.03, -3.78, .94, .16, .2, AG);
  [0, 1, 2].forEach(function (j) { [0, 1, 2].forEach(function (i) { if (j % 2 && i === 2) return; sph(-1.5 + (i - 1) * .22 + (j % 2) * .11, .52 + j * .15, -3.615, .04, .04, .04, GOLD, .3); }); });
  [-1.99, -1.01].forEach(function (x) { b(x, .36, -3.4, .12, .36, .85, AG3); sph(x, .58, -3.4, .2, .1, .9, AG); sph(x, .52, -2.98, .18, .18, .18, AG); });
  b(-1.72, .55, -3.56, .3, .3, .09, [.96, .78, .84]); cubes[cubes.length - 1].ry = .5; b(-1.72, .55, -3.55, .12, .12, .1, [1, .9, .93], .2); cubes[cubes.length - 1].ry = .5;
  b(-1.01, .64, -3.3, .16, .035, .5, [.96, .86, .8]); b(-.94, .5, -3.3, .03, .26, .5, [.96, .86, .8]); b(-1.01, .66, -3.45, .17, .006, .04, [.8, .25, .35]); b(-1.01, .66, -3.15, .17, .006, .04, [.8, .25, .35]);

  // Dining table + chair (cake spot, by the right windows)
  b(3.2, .8, -.8, 1.5, .06, 1.6, [.62, .42, .28]); b(3.2, .834, -.8, 1.5, .008, .6, [.7, .15, .2]);
  [2.56, 3.84].forEach(function (x) { [-1.54, -.06].forEach(function (z) { b(x, .53, z, .075, .52, .075, [.5, .34, .24]); b(x, .135, z, .05, .27, .05, [.5, .34, .24]); b(x, .015, z, .09, .03, .09, [1, .84, .3], .2); }); });
  b(3.2, .755, -.8, 1.56, .03, 1.66, [.46, .31, .21]); b(3.2, .72, -1.54, 1.28, .09, .04, [.42, .28, .2]); b(3.2, .72, -.06, 1.28, .09, .04, [.42, .28, .2]); b(2.56, .72, -.8, .04, .09, 1.48, [.42, .28, .2]); b(3.84, .72, -.8, .04, .09, 1.48, [.42, .28, .2]);
  [-1, 1].forEach(function (s) { b(3.2, .8385, -.8 + s * .288, 1.5, .002, .024, [1, .84, .3], .3); b(3.2 + s * .756, .78, -.8, .012, .1, .6, [.7, .15, .2]); for (var q = 0; q < 10; q++) sph(3.2 + s * .762, .722, -1.07 + q * .06, .025, .025, .025, [1, .84, .3], .3); });
  sph(2.66, .842, -.8, .27, .03, .27, [.97, .96, .93]); sph(2.66, .846, -.8, .18, .02, .18, [.9, .92, .98]); b(2.66, .852, -.8, .1, .004, .1, [1, .7, .78]); cubes[cubes.length - 1].ry = .78;
  b(2.6, .838, -1.03, .16, .006, .012, [.85, .85, .9]); b(2.6, .838, -.57, .16, .006, .012, [.85, .85, .9]);
  b(2.15, .45, -.8, .5, .06, .5, [.45, .3, .2]); b(1.92, .78, -.8, .06, .6, .5, [.45, .3, .2]);
  [1.95, 2.35].forEach(function (x) { [-1.02, -.58].forEach(function (z) { b(x, .21, z, .05, .42, .05, [.4, .27, .18]); }); });
  b(2.15, .495, -.8, .46, .05, .46, [.75, .15, .3]); b(1.965, .82, -.8, .035, .36, .4, [.75, .15, .3]); b(1.92, 1.1, -.8, .08, .05, .58, [.5, .34, .24]);
  [-1.05, -.55].forEach(function (z) { b(1.92, .78, z, .05, .64, .05, [.5, .34, .24]); sph(1.92, 1.14, z, .055, .055, .055, [1, .84, .3], .3); b(2.15, .12, z - (z < -.8 ? -.03 : .03) * 0, .4, .025, .025, [.4, .27, .18]); });

  // Little reading table with the storybook (mission: the book)
  b(-1.5, .72, -2.45, .7, .05, .7, WOOD); [[-.28, -.28], [.28, -.28], [-.28, .28], [.28, .28]].forEach(function (q) { b(-1.5 + q[0], .35, -2.45 + q[1], .06, .7, .06, [.42, .28, .2]); });
  b(-1.5, .815, -2.45, .56, .045, .4, [.75, .1, .27]); b(-1.5, .85, -2.45, .5, .03, .36, [.98, .95, .88]); b(-1.5, .875, -2.45, .5, .012, .36, [.9, .12, .3], .15); b(-1.5, .884, -2.45, .12, .006, .12, [1, .85, .35], .7);
  b(-1.5, .012, -2.55, 1.1, .01, 1.5, [.62, .14, .26]);   // little rug under the armchair and the table
  [-1, 1].forEach(function (s) { b(-1.5 + s * .5, .0175, -2.55, .02, .002, 1.3, [1, .84, .3], .2); b(-1.5, .0175, -2.55 + s * .65, .9, .002, .02, [1, .84, .3], .2); for (var fr = 0; fr < 15; fr++) b(-2.0 + fr * .0714, .01, -2.55 + s * .77, .02, .006, .05, [.97, .92, .82]); });
  b(-3.72, .008, -.7, .55, .016, .95, [.45, .3, .2]); b(-3.72, .017, -.7, .45, .002, .85, [.8, .6, .35], .1); b(-3.72, .017, -.7, .3, .002, .02, [.8, .6, .35], .1);   // welcome mat inside the front door
  // Reading table (upgraded): apron, lower shelf, inlaid top, gold feet and a little cup of tea
  b(-1.5, .665, -2.45, .58, .08, .58, [.36, .24, .17]); b(-1.5, .747, -2.45, .64, .006, .64, [.62, .45, .33]); b(-1.5, .2, -2.45, .58, .025, .58, WOOD);
  [[-.28, -.28], [.28, -.28], [-.28, .28], [.28, .28]].forEach(function (q) { b(-1.5 + q[0], .015, -2.45 + q[1], .08, .03, .08, [1, .84, .3], .2); });
  sph(-1.76, .752, -2.7, .13, .02, .13, [.97, .95, .9]); sph(-1.76, .79, -2.7, .085, .075, .085, [.97, .95, .9]); sph(-1.76, .822, -2.7, .06, .01, .06, [.35, .2, .12]); b(-1.7, .79, -2.7, .03, .03, .012, [.97, .95, .9]);

  // Pixel heart helper (side = thin on x, for left/right walls)
  function heart(x, y, z, c, col, e, side) {
    ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"].forEach(function (r, j) {
      for (var i = 0; i < 7; i++) if (r[i] === "1") {
        if (side) b(x, y + (2.5 - j) * c, z + (i - 3) * c, .02, c, c, col, e); else b(x + (i - 3) * c, y + (2.5 - j) * c, z, c, c, .02, col, e);
      }
    });
  }

  // Big TV on the left wall + cabinet + soundbar, with a heart on screen
  b(-3.9, .3, 1.2, .55, .6, 2.6, WOOD); b(-4.05, .66, 1.2, .1, .08, 1.3, [.1, .1, .12]);
  b(-4.1, 1.55, 1.2, .07, 1.3, 2.3, [.05, .05, .07]); b(-4.06, 1.55, 1.2, .02, 1.18, 2.1, [.1, .15, .3], .5);
  heart(-4.05, 1.55, 1.2, .15, [1, .3, .45], 1.1, true);
  // TV cabinet (upgraded): plinth, lighter top, three panelled doors with gold handles, a stack of books, and a soft glow behind the TV
  b(-3.9, .03, 1.2, .58, .06, 2.64, [.36, .24, .17]); b(-3.9, .61, 1.2, .6, .02, 2.64, [.62, .45, .33]);
  [.45, 1.2, 1.95].forEach(function (zc) { b(-3.618, .3, zc, .012, .46, .68, [.58, .4, .28]); b(-3.608, .3, zc, .01, .38, .6, [.5, .34, .24]); b(-3.598, .4, zc + .27 * (zc < 1.2 ? 1 : -1), .02, .1, .02, [1, .84, .3], .3); });
  [.825, 1.575].forEach(function (zc) { b(-3.618, .3, zc, .014, .5, .02, [.2, .14, .1]); });
  b(-3.78, .64, 1.35, .22, .05, .3, [.75, .15, .25]); b(-3.77, .69, 1.35, .2, .05, .27, [.3, .25, .5]); cubes[cubes.length - 1].ry = .2; b(-3.79, .74, 1.35, .18, .045, .24, [.95, .78, .3]); heart(-3.78, .84, 1.35, .02, [1, .4, .6], .6, true);
  GLOWS.push({ x: -4.0, y: 1.55, z: 1.2, size: 1.8, c: [.35, .45, .9], ph: .7 });

  // Plants
  function plant(x, z, s) {
    b(x, .18 * s, z, .3 * s, .36 * s, .3 * s, [.72, .4, .28]); b(x, .37 * s, z, .26 * s, .03 * s, .26 * s, [.25, .16, .1]);
    o(x, .7 * s, z, .4 * s, .28 * s, .4 * s, [.2, .55, .3]); o(x + .08 * s, .95 * s, z - .04 * s, .3 * s, .24 * s, .3 * s, [.25, .62, .34]); o(x - .1 * s, .85 * s, z + .06 * s, .26 * s, .22 * s, .26 * s, [.18, .5, .28]);
  }

  // Flowers: small vases and big floor vases
  var ROSE_C = { red: [.62, .02, .07], pink: [.95, .42, .6], yellow: [.97, .78, .16], white: [.95, .93, .9], purple: [.58, .27, .78] };
  var rrS = 12345;
  function rr() { rrS = (rrS * 16807) % 2147483647; return rrS / 2147483647; }
  function shade(c, k) { return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]; }
  var LEAF = [.14, .38, .17];
  // One realistic rose bloom: green sepals, a tight dark centre, then rings of cupped petals that open wider and lighter towards the outside.
  // r = flower radius, detail 1 = full (4 rings), 0 = lighter version for small vases.
  function bloom(x, y, z, col, r, detail) {
    var c = ROSE_C[col] || ROSE_C.red, rings = detail ? [[3, .24, .12, .52, .62, .2, -.12, .62], [5, .4, .02, .62, .66, .17, .12, .78], [7, .56, -.07, .72, .62, .15, .5, .92], [8, .72, -.16, .8, .54, .12, .95, 1.06]]
                                                       : [[3, .26, .08, .6, .66, .2, .05, .7], [5, .5, -.03, .74, .64, .16, .45, .88], [6, .72, -.12, .84, .52, .12, .92, 1.04]];
    var i, k, a, R, f;
    for (i = 0; i < 5; i++) { a = i / 5 * 6.2832 + .3; pet(x + Math.cos(a) * r * .28, y - r * .3, z + Math.sin(a) * r * .28, r * .26, r * .5, r * .08, [.16, .42, .2], 0, 1.5708 - a, -.9); }   // sepals under the flower
    pet(x, y - r * .22, z, r * .38, r * .34, r * .38, [.17, .42, .2]);
    pet(x, y + r * .08, z, r * .5, r * .62, r * .5, shade(c, .5), .02);   // the tight centre
    rings.forEach(function (g, gi) {
      for (k = 0; k < g[0]; k++) {
        a = k / g[0] * 6.2832 + gi * .7 + rr() * .25; R = r * g[1] * (.94 + rr() * .12); f = g[7] * (.94 + rr() * .12);
        pet(x + Math.cos(a) * R, y + r * g[2], z + Math.sin(a) * R, r * g[3], r * g[4] * (.92 + rr() * .16), r * g[5], shade(c, f), .03, 1.5708 - a, g[6] + (rr() - .5) * .18);
      }
    });
  }
  function leaf(x, y, z, len, yaw) { pet(x, y, z, len * .42, len * .1, len, LEAF, 0, yaw, 0); }   // flat leaf pointing along its length
  function stem(x, y0, y1, z, w) { b(x, (y0 + y1) / 2, z, w || .009, y1 - y0, w || .009, [.17, .4, .19]); }
  function roses(x, y, z, col) {   // a small glass vase with three roses
    sph(x, y + .06, z, .105, .12, .105, [.78, .9, 1], .12); b(x, y + .13, z, .05, .04, .05, [.78, .9, 1], .12);   // round glass vase with a neck
    [[0, .3, 0, .05], [-.03, .255, .018, .045], [.032, .24, -.015, .042]].forEach(function (r, i) {
      stem(x + r[0] * .5, y + .13, y + r[1], z + r[2] * .5, .008); bloom(x + r[0] * .5, y + r[1] + r[3] * .35, z + r[2] * .5, col, r[3], 0);
      leaf(x + r[0] * .5 + (i ? -1 : 1) * .018, y + .17 + i * .02, z + r[2] * .5, .06, i * 1.9 + .6);
    });
  }
  function bigvase(x, z, col) {   // a tall floor vase: round porcelain body with a gold band, topped by a full dome of roses, leaves and tiny white filler flowers
    var CER = [.96, .93, .88], i, a, R, spots = [[0, 1.2, 0]];
    b(x, .035, z, .2, .07, .2, [.85, .8, .72]);                                  // foot
    sph(x, .29, z, .34, .5, .34, CER);                                          // round body
    b(x, .6, z, .13, .12, .13, CER); b(x, .67, z, .19, .035, .19, CER);           // neck and flared rim
    b(x, .3, z, .325, .035, .325, [1, .84, .3], .35);                            // gold band around the belly
    [[5, .1, 1.12, .3], [9, .17, 1.02, .1]].forEach(function (g) { for (i = 0; i < g[0]; i++) { a = i / g[0] * 6.2832 + g[3]; spots.push([Math.cos(a) * g[1], g[2], Math.sin(a) * g[1]]); } });
    spots.forEach(function (q) { stem(x + q[0] * .3, .66, q[1], z + q[2] * .3, .014); bloom(x + q[0], q[1] + .03, z + q[2], col, .09, 1); });
    for (i = 0; i < 9; i++) { a = i / 9 * 6.2832 + .2; leaf(x + Math.cos(a) * .13, .78 + (i % 3) * .07, z + Math.sin(a) * .13, .17, 1.5708 - a); }
    for (i = 0; i < 12; i++) { a = i * .52 + .3; R = .2 + .035 * (i % 2); sph(x + Math.cos(a) * R, .92 + .09 * ((i * 5) % 4), z + Math.sin(a) * R, .035, .035, .035, [.98, .98, .96], .12); }
  }
  roses(3.82, .83, -1.45, "red"); roses(2.7, .83, -.2, "pink"); roses(3.82, .83, -.15, "white");      // dining table
  roses(.45, 1.3, -3.8, "red"); roses(-.45, 1.3, -3.8, "pink");                                      // mantel
  roses(4.0, .64, 1.6, "pink");                                                                // phone table
  roses(-3.9, .6, .45, "pink"); roses(-3.9, .6, 2, "yellow");                                        // TV cabinet
  roses(4.1, 1.09, -2.1, "pink"); roses(4.1, 1.09, .95, "yellow");                                   // right sills
  roses(-4.1, 1.09, -2.3, "white"); roses(-4.1, 1.09, 3.2, "pink");                                  // left sills
  roses(-2.9, 1.14, 4.1, "red"); roses(2.9, 1.14, 4.1, "purple");                                    // small front sills
  roses(-.9, 1.04, 4.1, "white"); roses(.9, 1.04, 4.1, "pink");                                      // big front sill
  bigvase(-.8, -3.85, "pink"); bigvase(.8, -3.85, "red");

  // ===== More greenery (leafy floor plants, snake plant, hanging plants) and a low bookcase under the big window =====
  var PG = [[.18, .5, .26], [.25, .62, .33], [.13, .42, .22], [.32, .68, .38]];   // greens
  var plS = 4242;
  function pr() { plS = (plS * 16807) % 2147483647; return plS / 2147483647; }   // own random numbers, so the roses above never change
  function potBox(x, y0, z, w, h, pc) {   // pot body, wide rim, dark soil
    b(x, y0 + h / 2, z, w, h, w, pc); b(x, y0 + h + .02, z, w + .05, .04, w + .05, shade(pc, .86)); b(x, y0 + h + .045, z, w - .02, .015, w - .02, [.25, .16, .1]);
  }
  function leafyPlant(x, z, s, pc) {   // big bushy plant: upright leaves leaning outwards
    potBox(x, 0, z, .36 * s, .34 * s, pc);
    var base = .4 * s, n = 30, k, f, a, R, y;
    stem(x, base, 1.2 * s, z, .035 * s);
    for (k = 0; k < n; k++) {
      f = k / (n - 1); a = k * 2.4 + pr() * .5; R = (.05 + (1 - f) * .13) * s; y = base + (.12 + f * .72) * s;
      pet(x + Math.cos(a) * R, y + .1 * s, z + Math.sin(a) * R, (.34 - .14 * f) * s, (.5 - .12 * f) * s, .05 * s, PG[k % 4], 0, 1.5708 - a, .3 + (1 - f) * .75 + pr() * .15);
    }
    PLANT_COLS.push({ a: x - .2 * s, b: x + .2 * s, c: z - .2 * s, d: z + .2 * s });
  }
  function snakePlant(x, z, s, pc) {   // tall narrow pointed leaves
    potBox(x, 0, z, .3 * s, .3 * s, pc);
    var base = .34 * s, k, a, R, hh;
    for (k = 0; k < 11; k++) {
      a = k * 2.4; R = (.02 + pr() * .08) * s; hh = (.5 + pr() * .55) * s;
      pet(x + Math.cos(a) * R, base + hh / 2, z + Math.sin(a) * R, .09 * s, hh, .035 * s, k % 2 ? PG[2] : PG[0], 0, 1.5708 - a, .05 + pr() * .22);
    }
    PLANT_COLS.push({ a: x - .17 * s, b: x + .17 * s, c: z - .17 * s, d: z + .17 * s });
  }
  function tinyPlant(x, y, z, s, pc) {   // small pot for shelves
    b(x, y + .05 * s, z, .12 * s, .1 * s, .12 * s, pc); b(x, y + .105 * s, z, .1 * s, .012, .1 * s, [.25, .16, .1]);
    for (var k = 0; k < 7; k++) { var a = k * 2.4; pet(x + Math.cos(a) * .02 * s, y + .18 * s, z + Math.sin(a) * .02 * s, .06 * s, .14 * s, .02 * s, PG[(k + 1) % 4], 0, 1.5708 - a, .35 + (k % 3) * .2); }
  }
  function hangPlant(x, z, pc) {   // pot on a rope from the ceiling, with trailing vines
    b(x, CEIL - .01, z, .12, .03, .12, TRIM); b(x, (CEIL + 2.66) / 2, z, .012, CEIL - 2.66, .012, [.6, .45, .3]);
    b(x, 2.55, z, .3, .22, .3, pc); b(x, 2.68, z, .34, .04, .34, shade(pc, .86)); b(x, 2.7, z, .3, .015, .3, [.25, .16, .1]);
    var k, m, a, vx, vz, len, n;
    for (k = 0; k < 10; k++) { a = k * .63; pet(x + Math.cos(a) * .08, 2.8, z + Math.sin(a) * .08, .13, .22, .03, PG[k % 4], 0, 1.5708 - a, .45 + (k % 3) * .2); }
    for (k = 0; k < 7; k++) {
      a = k / 7 * 6.2832 + .3; vx = x + Math.cos(a) * .16; vz = z + Math.sin(a) * .16; len = .3 + pr() * .35; n = Math.floor(len / .09);
      stem(vx, 2.5 - len, 2.6, vz, .012);
      for (m = 0; m <= n; m++) pet(vx + Math.cos(a + 1.57) * (m % 2 ? .035 : -.035), 2.5 - m * .09, vz + Math.sin(a + 1.57) * (m % 2 ? .035 : -.035), .09, .03, .12, PG[(k + m) % 4], 0, pr() * 6.28, 0);
    }
  }
  leafyPlant(-3.82, -1.55, .95, [.72, .4, .28]);
  leafyPlant(-1.32, 3.85, .9, [.86, .86, .88]); leafyPlant(1.32, 3.85, .9, [.86, .86, .88]);
  snakePlant(3.8, .6, .85, [.35, .36, .4]);
  hangPlant(-1.95, 3.75, [.72, .4, .28]); hangPlant(1.95, 3.75, [.86, .86, .88]);

  // Low bookcase under the big front window: three bays, two levels, full of books, with plants on top
  (function () {
    var BX = 0, BZ = 4.0, BWD = 1.9, BDP = .32, BH = .9, DKW = [.42, .29, .2], LTW = [.62, .45, .33], i, j, c, x, xe, y0, hmax, w, h, d;
    var bs = 777; function br() { bs = (bs * 16807) % 2147483647; return bs / 2147483647; }
    var BKC = [[.75, .15, .25], [.9, .45, .55], [.2, .45, .6], [.95, .78, .3], [.3, .25, .5], [.18, .5, .42], [.92, .9, .84], [.55, .3, .2], [.82, .4, .2], [.35, .6, .8]];
    var back = BZ + BDP / 2 - .01;
    b(BX, BH / 2, back, BWD, BH, .02, DKW);                                                       // back panel
    [-1, 1].forEach(function (sd) { b(BX + sd * (BWD / 2 - .02), BH / 2, BZ, .04, BH, BDP, WOOD); });   // sides
    b(BX, BH - .02, BZ, BWD + .06, .04, BDP + .04, LTW);                                          // top slab
    b(BX, .05, BZ, BWD - .08, .1, BDP - .04, DKW);                                                // plinth
    b(BX, .115, BZ, BWD - .08, .035, BDP - .02, WOOD); b(BX, .47, BZ, BWD - .08, .035, BDP - .02, WOOD);   // shelf boards
    [-.305, .305].forEach(function (dx) { b(BX + dx, (.1325 + .88) / 2, BZ, .03, .88 - .1325, BDP - .04, WOOD); });   // dividers
    var bays = [[-.9, -.32], [-.29, .29], [.32, .9]], levels = [[.1325, .3], [.4875, .36]];
    levels.forEach(function (lv, li) {
      bays.forEach(function (bay, bi) {
        x = bay[0] + .01; xe = bay[1] - .02; y0 = lv[0]; hmax = lv[1];
        var stopAt = (li + bi) % 3 === 1 ? xe - .2 : xe - .04;   // some bays leave room for a flat stack
        while (x < stopAt) {
          w = .035 + br() * .04; h = hmax * (.62 + br() * .34); d = .2 + br() * .05; c = BKC[Math.floor(br() * BKC.length)];
          if (x + w > stopAt) break;
          b(x + w / 2, y0 + h / 2, back - .01 - d / 2, w, h, d, c); x += w + .004;
        }
        if (stopAt < xe - .1) for (j = 0; j < 2; j++) b((x + xe) / 2 + .02, y0 + .02 + j * .042, BZ - .01, .17, .04, .2, BKC[Math.floor(br() * BKC.length)]);
      });
    });
    for (j = 0; j < 3; j++) b(-.66 + (j % 2 ? .015 : -.01), BH + .02 + j * .04, BZ, .26 - j * .02, .04, .19, BKC[(j * 3 + 1) % BKC.length]);   // flat stack on top
    tinyPlant(.12, BH, 4.0, 1.1, [.86, .86, .88]); tinyPlant(.68, BH, 3.98, 1.35, [.72, .4, .28]);
    PLANT_COLS.push({ a: BX - BWD / 2 - .03, b: BX + BWD / 2 + .03, c: 3.82, d: 4.2 });
  })();

  // Huge shiny red rose bouquet beside the gift pile (packed dome of roses)
  ROSE_C.ruby = [.95, .03, .1];
  (function () {
    var X = -2.15, Z = 3.4, n0 = petals.length, i, k, a, GOLDB = [1, .84, .3];
    b(X, .27, Z, .42, .54, .42, [.75, .88, 1], .15);                // glass vase
    b(X, .55, Z, .62, .07, .62, [.75, .88, 1], .2);                 // wide rim
    b(X, .36, Z, .44, .05, .44, GOLDB, .45);                        // gold ribbon around the vase
    giftBow(X, .39, Z - .23, GOLDB);
    var spots = [[0, 1.38, 0, 1]];
    for (var ph = .17, rg = 0; ph < 1.36; ph += .17, rg++) {   // rings laid on a dome (about every .13 apart), so the roses pack together with no gaps
      var rr0 = .78 * Math.sin(ph), hh0 = .66 + .72 * Math.cos(ph), cnt = Math.max(1, Math.round(6.2832 * rr0 / .12));
      for (k = 0; k < cnt; k++) { a = k / cnt * 6.2832 + rg * .55; spots.push([Math.cos(a) * rr0, hh0, Math.sin(a) * rr0, ph < .85 ? 1 : 0]); }
    }
    spots.forEach(function (s) { stem(X + s[0] * .4, .5, s[1], Z + s[2] * .4, .016); bloom(X + s[0], s[1] + .04, Z + s[2], "ruby", .13, s[3]); });
    for (i = 0; i < 22; i++) { a = i / 22 * 6.2832 + .1; leaf(X + Math.cos(a) * .42, .66 + (i % 3) * .06, Z + Math.sin(a) * .42, .24, 1.5708 - a); }
    for (i = n0; i < petals.length; i++) { if (petals[i].c[0] > .3 && petals[i].c[1] < .2) petals[i].e = .28; }   // shiny red petals
    GLOWS.push({ x: X, y: 1.0, z: Z, size: 3.0, c: [1, .12, .22], ph: .6 });   // red glow around the bouquet
  })();

  // Wall art: pixel-heart frame (back wall), neon heart (right wall)
  b(-1.5, 1.86, -4.14, .7, .62, .03, WOOD); b(-1.5, 1.86, -4.125, .6, .52, .02, [.96, .9, .8]); heart(-1.5, 1.86, -4.11, .07, [.9, .15, .3], .3, false);
  heart(4.13, 2.0, -.8, .08, [1, .3, .6], 1.2, true);

  // Balloons near the table
  [[3.9, 1.95, -2.0, [1, .3, .4]], [3.75, 2.15, -1.88, [.4, .7, 1]], [3.95, 2.05, -2.1, [1, .85, .3]], [3.8, 1.8, -1.8, [.5, .9, .5]]].forEach(function (q) {
    o(q[0], q[1], q[2], .22, .2, .22, q[3], .25); b(q[0], (q[1] - .2) / 2, q[2], .006, q[1] - .2, .006, [.9, .9, .9]);
  });

  // Big decorated Christmas trees (back corners, flanking the fireplace)
  var ORN = [[.9, .1, .2], [1, .8, .2], [.3, .5, 1], [.95, .95, 1]];
  function xtree(x, z, k) {
    var S = .8;   // horizontal scale: keeps the whole tree (boughs included) inside the walls, so nothing pokes out into the garden
    b(x, .08, z, .4, .16, .4, [.35, .22, .14]);
    b(x, .03, z, 1.9 * S, .05, 1.9 * S, [.72, .12, .18]);
    var XTT = [[1.8 * S, .9, .3], [1.5 * S, .85, .8], [1.2 * S, .8, 1.3], [.9 * S, .75, 1.8], [.55 * S, .7, 2.3]], XGR = [[.13, .44, .25], [.18, .54, .3], [.1, .38, .2]];   // tiers: width, height, base y
    XTT.forEach(function (t, i) {
      p(x, t[2], z, t[0], t[1] / .95, t[0], i % 2 ? [.18, .54, .3] : [.13, .44, .25]);
      var cnt = 12 - i;
      for (var n = 0; n < cnt; n++) {
        var f = .12 + .68 * ((n * .618 + k * .3 + i * .2) % 1), a = n * 2.4 + i * 1.1 + k;
        var hw = t[0] / 2 * (1 - f), ca = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), r = hw / ca + .03;
        var px = x + Math.cos(a) * r, py = t[2] + f * t[1], pz = z + Math.sin(a) * r;
        if (n % 3 === 2) sph(px, py, pz, .1, .1, .1, ORN[(n + i + k) % 4], .4);   // shiny round baubles
        else bulbs.push({ x: px, y: py, z: pz, c: BULBS[(n + i + k) % 5], i: bulbs.length, size: .05 });
      }
      // fluffy drooping pine boughs around the edge of the tier (two rows), so the tree looks full instead of a smooth cone
      [[0, .04, 1, 18 + (4 - i) * 2], [.4, 0, .8, 16 + (4 - i) * 2]].forEach(function (rw, ri) {
        for (var q = 0; q < rw[3]; q++) {
          var qa = q / rw[3] * 6.2832 + ri * .3 + i * .4, qc = Math.max(Math.abs(Math.cos(qa)), Math.abs(Math.sin(qa))), len = (.18 + .045 * (4 - i)) * S * rw[2] * (.9 + .2 * ((q * 7 + i) % 5) / 4);
          var qr = t[0] / 2 * (1 - rw[0]) / qc - .04 + len * .2, qy = t[2] + rw[0] * t[1] + rw[1];
          pet(x + Math.cos(qa) * qr, qy, z + Math.sin(qa) * qr, len * .45, len * .12, len, XGR[(q + i) % 3], 0, 1.5708 - qa, XT_DROOP);
        }
      });
    });
    // a spiral of gold beads winding up the tree
    for (var gq = 0; gq < 80; gq++) {
      var gy = .55 + gq / 79 * 1.8, ga = gq * .58, gr = 0, gc = Math.max(Math.abs(Math.cos(ga)), Math.abs(Math.sin(ga)));
      XTT.forEach(function (t) { var gf = (gy - t[2]) / t[1]; if (gf >= 0 && gf <= 1) gr = Math.max(gr, t[0] / 2 * (1 - gf) / gc + .045); });
      if (gr > 0) sph(x + Math.cos(ga) * gr, gy, z + Math.sin(ga) * gr, .045, .045, .045, [1, .84, .3], .5);
    }
    // a golden star on top (two crossing diamonds) with a soft glow, and a few presents underneath
    o(x, 3.12, z, .36, .36, .07, [1, .85, .3], 1.2); o(x, 3.12, z, .36, .36, .07, [1, .85, .3], 1.2); octas[octas.length - 1].ry = 1.5708;
    o(x, 3.12, z, .22, .22, .22, [1, .92, .55], 1.4);
    GLOWS.push({ x: x, y: 3.12, z: z, size: .7, c: [1, .9, .5], ph: .1, core: true });
    giftBox(x + .8 * S, z + .8, .28, .2, .28, [.96, .3, .5], [1, .86, .3], .01); giftBow(x + .8 * S, .21, z + .8, [1, .86, .3]);
    giftBox(x + .3 * S, z + .85, .22, .17, .22, [.4, .62, .98], [.97, .97, 1], .01); giftBow(x + .3 * S, .18, z + .85, [.97, .97, 1]);
    giftBox(x - .4 * S, z + .82, .3, .22, .3, [.68, .52, .95], [1, .86, .3], .01); giftBow(x - .4 * S, .23, z + .82, [1, .86, .3]);
  }
  var XT_DROOP = -.55;   // how far the pine boughs hang down (negative = down)
  xtree(-3.1, -3.1, 0);   // the right-hand tree was removed

  // Village outside, repeated on all four sides so every window has a view
  var SIDES = [
    function (x, z) { return [x, z + 1.2]; },
    function (x, z) { return [-x, -(z + 1.2)]; },
    function (x, z) { return [z + 1.2, -x]; },
    function (x, z) { return [-(z + 1.2), x]; }
  ];
  var FACE = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  function tree(x, z, s) {
    b(x, GROUND + .25 * s, z, .2 * s, .5 * s, .2 * s, [.4, .27, .18]);
    p(x, GROUND + .35 * s, z, 1.3 * s, 1.3 * s, 1.3 * s, [.16, .42, .28]);
    p(x, GROUND + s, z, .95 * s, 1.05 * s, .95 * s, [.2, .5, .32]);
    p(x, GROUND + 1.6 * s, z, .6 * s, .8 * s, .6 * s, [.95, .97, 1]);
  }
  function house(x, z, w, c, fx, fz) {
    b(x, GROUND + .7, z, w, 1.4, w, c);
    p(x, GROUND + 1.4, z, w * 1.35, 1, w * 1.35, [.92, .94, 1]);
    var dx = x + fx * (w / 2 + .01), dz = z + fz * (w / 2 + .01);
    function face(off, y, wd, hh, col, e) {
      if (fx) b(dx, GROUND + y, z + off, .04, hh, wd, col, e); else b(x + off, GROUND + y, dz, wd, hh, .04, col, e);
    }
    face(0, .45, .35, .9, [.4, .25, .18]); face(w * .27, .95, .3, .3, [1, .85, .45], .9); face(-w * .27, .95, .3, .3, [1, .85, .45], .9);
    // Village house upgrade: window frames with cross bars, shutters and snowy sills, door frame with a wreath, a lantern, and a chimney with smoke puffs
    function face2(off, y, wd, hh, col, e, pr) { if (fx) b(dx + fx * pr, GROUND + y, z + off, .04, hh, wd, col, e); else b(x + off, GROUND + y, dz + fz * pr, wd, hh, .04, col, e); }
    var TR2 = [.95, .9, .8], SH = [.2, .4, .45];
    [-1, 1].forEach(function (sd) {
      var wx = sd * w * .27;
      face2(wx, .78, .4, .04, TR2, 0, .012); face2(wx, 1.12, .4, .04, TR2, 0, .012); face2(wx - .18, .95, .04, .3, TR2, 0, .012); face2(wx + .18, .95, .04, .3, TR2, 0, .012);
      face2(wx, .95, .03, .3, TR2, 0, .012); face2(wx, .95, .3, .03, TR2, 0, .012);
      face2(wx - .27, .95, .1, .34, SH, 0, .012); face2(wx + .27, .95, .1, .34, SH, 0, .012); face2(wx, .75, .44, .05, [.97, .98, 1], 0, .04);
    });
    face2(-.2, .45, .04, .92, TR2, 0, .012); face2(.2, .45, .04, .92, TR2, 0, .012); face2(0, .92, .44, .04, TR2, 0, .012);
    face2(.12, .45, .04, .04, [1, .84, .3], .4, .03); face2(0, .7, .15, .15, [.15, .5, .25], 0, .02); face2(0, .62, .06, .04, [.9, .15, .2], .2, .03);
    bulbs.push({ x: fx ? dx + fx * .06 : x + .3, y: GROUND + 1.0, z: fx ? z + .3 : dz + fz * .06, c: [1, .8, .45], i: bulbs.length, size: .05 });
    var cx0 = fz ? x + w * .28 : x, cz0 = fz ? z : z + w * .28;
    b(cx0, GROUND + 2.1, cz0, .28, .8, .28, [.55, .35, .3]); b(cx0, GROUND + 2.52, cz0, .36, .06, .36, [.97, .98, 1]);
    CHIMNEYS.push({ x: cx0, z: cz0, ph: CHIMNEYS.length * 1.7 });   // the smoke is animated in drawSmoke()
  }
  var HOUSES = [[-3, 9, 2.2, [.85, .55, .4]], [3.5, 11, 2.4, [.55, .65, .8]], [-1, 14, 2, [.8, .7, .45]], [7, 7, 2.2, [.7, .5, .5]], [-7, 6, 2.2, [.5, .7, .6]]];
  var TREES = [[-1.2, 6, 1.2], [1.8, 5.5, 1], [5, 9, 1.5], [-5.5, 11, 1.4], [.5, 9.5, 1.1], [-8, 9, 1.6], [8.5, 12, 1.5], [-3.5, 4.5, .9], [4, 4.5, 1], [-4, 15, 1.5], [3, 16, 1.6]];
  var LAMPS = [[-2.4, 5.4], [2.9, 5.5], [-.8, 8.6], [1.5, 10.2]];
  var MOUNDS = [[-.7, 3.3, .55], [.8, 3.35, .62], [.1, 3.45, .76], [-2.2, 3.5, .6], [2.3, 3.6, .7], [-3.4, 3.4, .6], [3.4, 3.5, .6]];
  function inGarden(q, pad) { var G = GARDEN; return q[0] > G.x0 - pad && q[0] < G.x1 + pad && q[1] > G.z0 - pad && q[1] < G.z1 + pad; }   // true if something would stand inside the garden
  SIDES.forEach(function (T, si) {
    HOUSES.forEach(function (h) { var q = T(h[0], h[1]); if (inGarden(q, h[2] * .68 + .3)) return; house(q[0], q[1], h[2], h[3], FACE[si][0], FACE[si][1]); });
    TREES.forEach(function (t) { var q = T(t[0], t[1]); if (inGarden(q, t[2] * .65 + .3)) return; tree(q[0], q[1], t[2]); vtreeExtra(q[0], q[1], t[2]); });
    LAMPS.forEach(function (l) {
      var q = T(l[0], l[1]); if (inGarden(q, .4)) return;
      b(q[0], GROUND + 1, q[1], .08, 2, .08, [.2, .2, .25]); b(q[0], GROUND + 2.12, q[1], .24, .26, .24, [1, .82, .45], 1);
      b(q[0], GROUND + 2.35, q[1], .3, .05, .3, [.97, .98, 1]);
    });
    MOUNDS.forEach(function (m) { if (si === 3 && Math.abs(m[0] + .4) < .7) return; var q = T(m[0], m[1]); if (inGarden(q, m[2] * .5 + .1)) return; o(q[0], GROUND, q[1], m[2], m[2] * .4, m[2], [.95, .97, 1]); });
  });

  // Round snowman built from smooth spheres. a = facing angle in 90-degree steps (0 = +x, PI/2 = +z); hat 0 = top hat, 1 = beanie
  function snowman(x, z, s, scarf, hat, hc, a) {
    var fx = Math.round(Math.cos(a)), fz = Math.round(Math.sin(a)), qx = -fz, qz = fx, y = GROUND, SW = [.97, .98, 1], COAL = [.1, .08, .12];
    function at(fn, f, q, h, w, hh, d, c, e) {
      if (!fx) { var t = w; w = d; d = t; }   // swap width and depth when facing along z
      fn(x + fx * f * s + qx * q * s, y + h * s, z + fz * f * s + qz * q * s, w * s, hh * s, d * s, c, e);
    }
    function surf(R, hc2, q, h) { return Math.sqrt(Math.max(0, R * R - q * q - (h - hc2) * (h - hc2))); }
    at(sph, 0, 0, .4, .86, .8, .86, SW); at(sph, 0, 0, 1.08, .62, .58, .62, SW); at(sph, 0, 0, 1.6, .44, .42, .44, SW);
    at(sph, 0, 0, 1.38, .4, .12, .4, scarf); at(sph, .16, .1, 1.18, .08, .3, .1, scarf);
    at(sph, surf(.22, 1.6, 0, 1.58) + .08, 0, 1.58, .22, .06, .06, [1, .5, .1]);   // carrot nose
    [-.07, .07].forEach(function (q) { at(sph, surf(.22, 1.6, q, 1.66) - .005, q, 1.66, .045, .045, .045, COAL); });
    [-.1, -.05, 0, .05, .1].forEach(function (q) { var h = 1.51 + Math.abs(q) * .4; at(sph, surf(.22, 1.6, q, h) - .005, q, h, .03, .03, .03, COAL); });
    [.92, 1.08, 1.24].forEach(function (h) { at(sph, surf(.31, 1.08, 0, h) - .005, 0, h, .06, .06, .06, COAL); });
    [-1, 1].forEach(function (d) { at(b, 0, d * .52, 1.12, .04, .04, .5, [.4, .27, .18]); });   // stick arms (length runs along the side axis)
    if (hat === 0) {
      at(b, 0, 0, 1.83, .34, .03, .34, [.12, .1, .14]); at(b, 0, 0, 1.99, .22, .28, .22, [.12, .1, .14]); at(b, 0, 0, 1.9, .225, .05, .225, hc);
    } else {
      at(sph, 0, 0, 1.78, .5, .32, .5, hc); at(sph, 0, 0, 1.96, .12, .12, .12, [1, 1, 1], .2);
    }
  }

  snowman(.3, 6, 1.15, [.85, .15, .2], 0, [.85, .15, .2], -Math.PI / 2);   // outside the front windows

  // Garden in front of the door: tall wooden fence with snow caps and lights. The decorations are added in the block below.
  (function () {
    var G = GARDEN, FH = G.fence, SNOW = [.96, .98, 1], RAIL = [.58, .42, .3];
    function post(x, z, lit) {
      b(x, GROUND + FH / 2, z, .12, FH, .12, WOOD); b(x, GROUND + FH + .03, z, .16, .06, .16, SNOW);
      if (lit) bulbs.push({ x: x, y: GROUND + FH + .13, z: z, c: GBULBS[bulbs.length % GBULBS.length], i: bulbs.length, size: .055 });
    }
    function run(x0, z0, x1, z1) {
      var alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0), n = Math.max(1, Math.round(L / 1.1));
      for (var i = 0; i <= n; i++) { var t = i / n; post(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, i % 2 === 0); }
      [.25, .62, .99, FH - .22].forEach(function (y) {
        if (alongX) b((x0 + x1) / 2, GROUND + y, z0, L, .08, .05, RAIL); else b(x0, GROUND + y, (z0 + z1) / 2, .05, .08, L, RAIL);
      });
    }
    run(G.x0, G.z0, G.x0, G.z1);   // far side
    run(G.x0, G.z0, -4.35, G.z0);   // side toward the back
    run(G.x0, G.z1, -4.35, G.z1);   // side toward the front
    run(-4.35, G.z0, -4.35, -4.3);   // closes the gap between the cottage wall and the back fence
    run(-4.35, 4.3, -4.35, G.z1);   // closes the gap between the cottage wall and the front fence
  })();


  // ===== Garden decorations (trees, snowmen, lights, props). The middle of the garden is kept open on purpose (future mini game). =====
  (function () {
    var G = GARDEN, FH = G.fence, W = [.96, .98, 1], DK = [.42, .28, .2], WARM = [1, .8, .45];
    function col(x, z, hw, hd) { GARDEN_COLS.push({ a: x - hw, b: x + hw, c: z - (hd || hw), d: z + (hd || hw) }); }
    function lamp(x, y, z, c, size) { bulbs.push({ x: x, y: y, z: z, c: c, i: bulbs.length, size: size || .05 }); }

    // Snowy pine, always wrapped in glowing lights: every tree has its own colour that drifts around the rainbow along its spiral of bulbs
    function gtree(x, z, s, k) {
      tree(x, z, s);
      col(x, z, .42 * s); CINE_TREES.push({ x: x, z: z, r: .65 * s + 1.0, h: 2.6 * s + .8 });   // the cinematic camera keeps out of this tree
      var h0 = (k * .382 + .04) % 1;
      [[.35 * s, 1.3 * s, 1.3 * s, 34], [s, 1.05 * s, .95 * s, 22]].forEach(function (t, i) {
        for (var n = 0; n < t[3]; n++) {
          var f = .12 + .66 * ((n * .618 + k * .31 + i * .27) % 1), a = n * 2.4 + i * 1.3 + k;
          var hw = t[2] / 2 * (1 - f), ca = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), r = hw / ca + .04;
          var px = x + Math.cos(a) * r, py = GROUND + t[0] + f * t[1] * .95, pz = z + Math.sin(a) * r;
          var c = hsv(h0 + .34 * ((n * .618 + i * .3) % 1), .9, 1);
          if (n % 6 === 5) o(px, py, pz, .09 + .02 * s, .08 + .02 * s, .09 + .02 * s, c, .8);
          else lamp(px, py, pz, c, .06);
        }
      });
      o(x, GROUND + 2.45 * s, z, .12 + .03 * s, .12 + .03 * s, .12 + .03 * s, [1, .88, .35], 1.4);
      lamp(x, GROUND + 2.45 * s, z, [1, .88, .35], .09);
      var ca2 = hsv(h0 + .17, .85, 1);
      GLOWS.push({ x: x, y: GROUND + 1.25 * s, z: z, size: 3.4 * s, c: ca2, ph: k * .37 });   // soft aura around the whole tree
      GLOWS.push({ x: x, y: GROUND + 2.45 * s, z: z, size: .9, c: [1, .9, .5], ph: k * .21, core: true });   // star glow
      TREE_LIGHTS.push({ x: x, y: GROUND + 1.3 * s, z: z, c: ca2, k: 1.4 });
    }

    function man(x, z, sc, scarf, hat, hc) { snowman(x, z, sc, scarf, hat, hc, 0); col(x, z, .4 * sc); }   // faces +x, toward the cottage door

    // Trees along the fences (rows at z = +-10.9 and the far side), leaving the middle clear
    [[-15.5, -10.9, 1.8, 1, 0], [-12, -10.9, 1.8, 2, 1], [-8.5, -10.9, 1.8, 3, 0], [-5.8, -10.9, 1.4, 4, 1],
     [-19, 10.9, 1.8, 5, 0], [-15.5, 10.9, 1.8, 6, 1], [-12, 10.9, 1.8, 7, 0], [-8.5, 10.9, 1.8, 8, 1], [-5.8, 10.9, 1.4, 9, 0],
     [-21.1, -4, 2.0, 11, 1], [-21.1, 4, 2.0, 13, 1], [-21.1, 8, 1.7, 14, 0]].forEach(function (t) { gtree(t[0], t[1], t[2], t[3], !!t[4]); });

    // Snowmen: a family near the front fence, a pair near the back fence
    man(-16.3, 7.6, 1.4, [.85, .15, .2], 0, [.85, .15, .2]);
    man(-15.1, 8.2, 1.0, [.3, .55, 1], 1, [.3, .55, 1]);
    man(-15.9, 6.5, .62, [1, .5, .75], 1, [1, .5, .75]);
    man(-14.3, -7.6, 1.3, [.2, .7, .4], 1, [.9, .2, .25]);
    man(-13.2, -8.1, .9, [1, .8, .25], 0, [.3, .55, 1]);

    // ===== The big Christmas tree, straight across from the front door: tall, layered, full of lights, ornaments and a glowing star =====
    (function () {
      var X = -19.0, Z = -.5, TIERS = [[5.6, 2.6, 1.0], [4.7, 2.5, 2.4], [3.8, 2.4, 3.8], [2.9, 2.2, 5.1], [2.0, 2.0, 6.3], [1.1, 1.7, 7.4]], TOP = 9.1;
      var RED = [.82, .1, .18], GOLD = [1, .8, .25], BLUE = [.3, .5, 1], TEAL = [.2, .85, .8], SILVER = [.95, .95, 1];
      b(X, GROUND + .5, Z, .8, 1.0, .8, [.35, .22, .14]);   // trunk
      b(X, GROUND + .03, Z, 3.4, .06, 3.4, RED); b(X, GROUND + .065, Z, 3.0, .03, 3.0, [.95, .95, 1]);   // red tree skirt with a white trim
      TIERS.forEach(function (t, i) { p(X, GROUND + t[2], Z, t[0], t[1], t[0], i % 2 ? [.15, .5, .28] : [.1, .4, .22]); });
      function surf(y, a) {   // distance from the trunk to the tree's surface at height y (above ground), in direction a
        var best = 0;
        TIERS.forEach(function (t) { if (y >= t[2] && y <= t[2] + t[1]) best = Math.max(best, t[0] / 2 * (1 - (y - t[2]) / t[1])); });
        var ca = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
        return best / ca + .05;
      }
      var i, y, a, r, c, N = 130;
      for (i = 0; i < N; i++) {   // one long spiral garland of coloured lights from the bottom to the top
        var t = i / (N - 1); y = 1.15 + t * 7.6; a = t * 6.28 * 7.5; r = surf(y, a);
        if (r < .1) continue;
        XT.push({ x: X + Math.cos(a) * r, y: GROUND + y, z: Z + Math.sin(a) * r, h: (t * 3) % 1, size: .07, i: 600 + XT.length });
      }
      var ORNS = [RED, GOLD, BLUE, TEAL, SILVER];
      for (i = 0; i < 46; i++) {   // round ornaments, spread over the tiers
        var f = (i * .618) % 1; y = 1.3 + f * 6.6; a = i * 2.4; r = surf(y, a); if (r < .1) continue;
        sph(X + Math.cos(a) * (r + .06), GROUND + y, Z + Math.sin(a) * (r + .06), .34, .34, .34, ORNS[i % ORNS.length], .4);
      }
      for (i = 0; i < 6; i++) { a = i * 1.047 + .3; r = surf(1.6, a); giftBow(X + Math.cos(a) * r, GROUND + 1.5, Z + Math.sin(a) * r, RED); }   // red bows on the lowest tier
      o(X, GROUND + TOP + .35, Z, .8, .8, .8, [1, .88, .35], 1.8);   // the star
      o(X, GROUND + TOP + .35, Z, .5, 1.3, .5, [1, .95, .6], 1.8);
      for (i = 0; i < 8; i++) lamp(X + Math.cos(i * .785) * .55, GROUND + TOP + .35, Z + Math.sin(i * .785) * .55, [1, .9, .45], .08);
      GLOWS.push({ x: X, y: GROUND + 4.5, z: Z, size: 15, c: [1, .75, .45], ph: .4 });    // warm aura around the whole tree
      GLOWS.push({ x: X, y: GROUND + TOP + .35, z: Z, size: 2.4, c: [1, .9, .5], ph: .1, core: true });   // star glow
      TREE_LIGHTS.unshift({ x: X, y: GROUND + 3.5, z: Z, c: [1, .8, .5], k: 2.2 });
      col(X, Z, 2.3); CINE_TREES.push({ x: X, z: Z, r: 4.1, h: TOP + 1.3 });
      // gifts under and in front of the tree
      giftBox(X + 2.0, Z - .9, .5, .4, .5, [.96, .3, .5], GOLD, GROUND + .06);
      giftBox(X + 1.9, Z + .1, .4, .3, .4, [.4, .62, .98], SILVER, GROUND + .06);
      giftBox(X + 2.1, Z + 1.0, .45, .35, .45, [.68, .52, .95], GOLD, GROUND + .06);
      giftBox(X + 3.3, Z - 1.1, .6, .5, .6, RED, GOLD, GROUND + .04); col(X + 3.3, Z - 1.1, .35);
      giftBox(X + 3.5, Z + .2, .5, .4, .5, [.2, .7, .45], SILVER, GROUND + .04); col(X + 3.5, Z + .2, .3);
      giftBox(X + 3.2, Z + 1.3, .4, .32, .4, [.95, .8, .25], RED, GROUND + .04); col(X + 3.2, Z + 1.3, .27);
    })();
    // A sled by the fence
    // (the benches are built further down)
    b(-6.0, GROUND + .1, -5.3, .9, .03, .4, [.85, .15, .2]); [-.15, .15].forEach(function (d) { b(-6.0, GROUND + .03, -5.3 + d, 1.0, .04, .04, [.3, .25, .25]); b(-6.0 + d * 2, GROUND + .06, -5.3, .04, .05, .38, [.5, .35, .25]); });
    col(-6.0, -5.3, .5, .25);

    // Snowman-challenge button: wooden post, snowy plate and a ring of lights (the red dome is drawn in the render loop)
    b(BTN.x, GROUND + .45, BTN.z, .16, .9, .16, DK); b(BTN.x, GROUND + .92, BTN.z, .5, .08, .5, WOOD); b(BTN.x, GROUND + .97, BTN.z, .52, .03, .52, W);
    [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]].forEach(function (d, i) { lamp(BTN.x + d[0], GROUND + 1.0, BTN.z + d[1], GBULBS[(i * 2) % GBULBS.length], .05); });
    col(BTN.x, BTN.z, .3);

    // Snow piles along the fences
    [[-21.4, -10.4, 1.3], [-21.4, -6, .9], [-21.4, 6, 1.0], [-21.4, 10.4, 1.4], [-17.2, -10.6, 1.0], [-13.8, -10.5, 1.2], [-10.2, -10.6, 1.0], [-7, -10.5, .9],
     [-17.4, 10.5, 1.1], [-13.8, 10.6, 1.0], [-10.2, 10.5, 1.0], [-5.4, 10.4, 1.0], [-21.3, -2, .7], [-21.3, 2, .8], [-5.2, -7.5, .8], [-5.2, 8, .9],
     [-17.5, -6.5, .6], [-18, 5.8, .55], [-9, -9, .7], [-8, 9, .7]].forEach(function (m) {
      o(m[0], GROUND + .02, m[1], m[2], m[2] * .2, m[2] * .85, W);
    });

    // String lights: across the garden on poles, and along the tops of the fences
    [-10.25, -13.75, -17.25].forEach(function (x) {
      [-10.5, 10.5].forEach(function (z) { b(x, GROUND + 1.65, z, .12, 3.3, .12, WOOD); o(x, GROUND + 3.36, z, .08, .08, .08, [1, .85, .3], 1.2); });
      swag(56, function (t) { return [x, 3.3, -10.5 + t * 21]; }, GBULBS);
    });
    swag(48, function (t) { return [G.x0, FH + .4, G.z0 + t * (G.z1 - G.z0)]; }, GBULBS);
    swag(40, function (t) { return [G.x0 + t * (-4.35 - G.x0), FH + .4, G.z0]; }, GBULBS);
    swag(40, function (t) { return [G.x0 + t * (-4.35 - G.x0), FH + .4, G.z1]; }, GBULBS);

    // ===== Benches (sit and watch the snowfall), fireworks button, rainbow lamps and sparkles =====
    var WD1 = [.62, .42, .27], WD2 = [.54, .36, .23], IRON = [.17, .17, .24];
    function bench(B) {
      var fx = BENCH_FX[B.dir], fz = BENCH_FZ[B.dir];
      function lb(u, v, y, w, h, d, c, e) { var q = benchP(B, u, v); b(q[0], GROUND + y, q[1], Math.abs(fz) * w + Math.abs(fx) * d, h, Math.abs(fx) * w + Math.abs(fz) * d, c, e); }   // box in bench coordinates
      [-.2, -.07, .06, .19].forEach(function (v, i) { lb(0, v, .46, 1.7, .05, .11, i % 2 ? WD2 : WD1); });   // seat slats
      [.68, .82, .96].forEach(function (y, i) { lb(0, -.27, y, 1.7, .1, .04, i % 2 ? WD1 : WD2); });   // backrest slats
      [-1, 1].forEach(function (sd) {
        lb(sd * .78, -.27, .55, .07, 1.1, .06, IRON); lb(sd * .78, .22, .22, .07, .44, .06, IRON); lb(sd * .78, -.02, .41, .06, .05, .58, IRON);   // iron frame
        lb(sd * .82, -.02, .72, .1, .05, .6, WD1); lb(sd * .82, .22, .58, .05, .28, .05, IRON); lb(sd * .82, -.02, .76, .11, .025, .6, W);   // armrest with snow
      });
      lb(0, -.27, 1.025, 1.76, .045, .09, W);   // snow on the backrest
      lb(.5, .02, .5, .52, .035, .36, [.78, .14, .28]); lb(.5, .2, .46, .52, .06, .04, [.78, .14, .28]);   // a cosy blanket
      [-2, -1, 0, 1, 2].forEach(function (i) { var q = benchP(B, i * .4, -.27); lamp(q[0], GROUND + 1.12, q[1], GBULBS[(i + 2 + B.dir * 3) % GBULBS.length], .05); });   // fairy lights along the top
      col(B.x, B.z, Math.abs(fz) * .9 + Math.abs(fx) * .33, Math.abs(fx) * .9 + Math.abs(fz) * .33);
    }
    BENCHES.forEach(bench);

    // Fireworks button (the dome is drawn in the render loop) and a crate of rockets next to it
    b(FWBTN.x, GROUND + .45, FWBTN.z, .16, .9, .16, DK); b(FWBTN.x, GROUND + .92, FWBTN.z, .5, .08, .5, WOOD); b(FWBTN.x, GROUND + .97, FWBTN.z, .52, .03, .52, W);
    [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]].forEach(function (d, i) { lamp(FWBTN.x + d[0], GROUND + 1.0, FWBTN.z + d[1], GBULBS[(i * 2 + 1) % GBULBS.length], .05); });
    col(FWBTN.x, FWBTN.z, .3);
    var CX = FWBTN.x - 1.5, CZ = FWBTN.z - .7;
    b(CX, GROUND + .22, CZ, .74, .44, .5, [.55, .38, .26]); b(CX, GROUND + .45, CZ, .78, .04, .54, W);
    [[-.2, [1, .2, .3]], [0, [.3, .7, 1]], [.2, [.4, 1, .5]]].forEach(function (rk, i) {
      b(CX + rk[0], GROUND + .72 + i * .06, CZ, .07, .55, .07, rk[1], .3); p(CX + rk[0], GROUND + 1.0 + i * .06, CZ, .09, .14, .09, [1, .9, .4], .5);
      lamp(CX + rk[0], GROUND + 1.16 + i * .06, CZ, rk[1], .05);
    });
    col(CX, CZ, .4, .3);

    // Rainbow lamps in random spots all over the garden: every lamp has its own colour
    var seed = 7741;
    function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    var placed = [], tries = 0, NL = 16;
    function freeSpot(x, z) {
      if (x < -21 || x > -6 || z < -10 || z > 10) return false;
      for (var j = 0; j < GARDEN_COLS.length; j++) { var c = GARDEN_COLS[j]; if (x > c.a - 1.0 && x < c.b + 1.0 && z > c.c - 1.0 && z < c.d + 1.0) return false; }
      if (x > -10.5 && Math.abs(z + .7) < 1.8) return false;   // keep the way to the door open
      if ((x - SWING.x) * (x - SWING.x) + (z - SWING.z) * (z - SWING.z) < 13) return false;   // keep the swing's area free of lamps
      for (j = 0; j < placed.length; j++) { var dx = x - placed[j][0], dz = z - placed[j][1]; if (dx * dx + dz * dz < 10) return false; }
      return true;
    }
    while (placed.length < NL && tries++ < 6000) { var lx = -21 + rnd() * 15, lz = -10 + rnd() * 20; if (freeSpot(lx, lz)) placed.push([lx, lz]); }
    function glamp(x, z, c, tall, k) {
      var H = tall ? 2.3 : 1.0;
      b(x, GROUND + .06, z, .32, .12, .32, IRON); o(x, GROUND + .15, z, .56, .1, .56, W);   // base with a little snow
      b(x, GROUND + H / 2, z, .07, H, .07, IRON); b(x, GROUND + H + .03, z, .24, .05, .24, IRON);
      sph(x, GROUND + H + .19, z, .27, .27, .27, c, .9); p(x, GROUND + H + .31, z, .26, .15, .26, IRON);
      if (tall) [-1, 1].forEach(function (sd) { b(x + sd * .14, GROUND + H * .62, z, .2, .035, .035, IRON); sph(x + sd * .25, GROUND + H * .62 - .06, z, .11, .11, .11, c, .9); lamp(x + sd * .25, GROUND + H * .62 - .06, z, c, .06); });
      lamp(x, GROUND + H + .19, z, c, .12);
      col(x, z, .22);
      GLOWS.push({ x: x, y: GROUND + H + .19, z: z, size: tall ? 1.7 : 1.3, c: c, ph: k * .29 });   // soft haze
      GLOWS.push({ x: x, y: GROUND + H + .19, z: z, size: .55, c: c, ph: k * .29 + .1, core: true });   // bright shiny core
      GLOWS.push({ x: x, y: GROUND + .25, z: z, size: tall ? 3.6 : 2.6, c: c, ph: k * .29 + .5 });   // light spilling onto the snow
      LAMP_LIGHTS.push({ x: x, y: GROUND + H, z: z, c: c, k: 2.2 });
    }
    var hues = [], hi;
    for (hi = 0; hi < placed.length; hi++) hues.push((hi + .3) / placed.length);
    for (hi = hues.length - 1; hi > 0; hi--) { var sj = (rnd() * (hi + 1)) | 0, tmp = hues[hi]; hues[hi] = hues[sj]; hues[sj] = tmp; }
    placed.forEach(function (q, i) { glamp(q[0], q[1], hsv(hues[i], .95, 1), i % 3 !== 2, i); });

    // ===== The big swing for two: only the still parts are baked here (snow, solid feet, string lights). The frame, chains and seat are drawn in the render loop because they tilt and swing. =====
    (function () {
      var S = SWING;
      [-1, 1].forEach(function (sz) {
        [-1, 1].forEach(function (sx) {
          var q1 = swR(sx * S.lx, sz * S.fz), q2 = swR(sx * S.lx * .58, sz * S.fz);
          o(q1[0], GROUND + .02, q1[1], .7, .1, .7, W);   // a little snow drift at every foot
          col(q1[0], q1[1], .22); col(q2[0], q2[1], .17);   // solid feet, so you can't walk through the frame
        });
      });
      for (var li = -3; li <= 3; li++) lamp(swR(0, li * (S.fz + .1) / 3)[0], S.top - .1, swR(0, li * (S.fz + .1) / 3)[1], GBULBS[(li + 3 + 5) % GBULBS.length], .05);   // fairy lights along the top beam
      GLOWS.push({ x: S.x, y: S.top - .15, z: S.z, size: 2.3, c: [1, .72, .85], ph: .6 });
    })();

    // Drifting sparkles
    for (var si = 0; si < 90; si++) SPARKS.push({ x: -21 + rnd() * 16, y: .4 + rnd() * 3.4, z: -10.5 + rnd() * 21, size: .1 + rnd() * .12, c: hsv(rnd(), .8, 1), ph: rnd() });
  })();

  // String lights
  function swag(n, f, pal) {
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1), u = (t * 3) % 1, q = f(t);
      bulbs.push({ x: q[0], y: q[1] - .2 * Math.sin(Math.PI * u), z: q[2], c: (pal || BULBS)[bulbs.length % (pal || BULBS).length], i: bulbs.length, size: .05 });
    }
  }
  // Cosy warm fairy lights: two rows along the walls near the ceiling, hanging strands in the front corners, and garlands over the windows
  var WARMB = [[1, .78, .45], [1, .68, .36], [1, .86, .62], [1, .72, .5]];
  swag(32, function (t) { return [-4 + t * 8, 3.2, -4.1]; }, WARMB);
  swag(32, function (t) { return [-4.1, 3.2, -4 + t * 8]; }, WARMB);
  swag(32, function (t) { return [4.1, 3.2, -4 + t * 8]; }, WARMB);
  swag(32, function (t) { return [-4 + t * 8, 3.2, 4.1]; }, WARMB);
  swag(28, function (t) { return [-3.9 + t * 7.8, 3.0, -4.0]; }, WARMB);
  swag(28, function (t) { return [-4.0, 3.0, -3.9 + t * 7.8]; }, WARMB);
  swag(28, function (t) { return [4.0, 3.0, -3.9 + t * 7.8]; }, WARMB);
  function wb(x, y, z, sz) { bulbs.push({ x: x, y: y, z: z, c: WARMB[bulbs.length % WARMB.length], i: bulbs.length, size: sz || .045 }); }
  function strand(x, z, y1, y0) { var n = Math.max(3, Math.round((y1 - y0) / .11)); for (var q = 0; q < n; q++) wb(x, y1 - (y1 - y0) * q / (n - 1), z); }
  [-4.05, -3.89, -3.73, -3.57].forEach(function (x, q) { strand(x, 4.04, 3.25, 2.0 + (q % 2) * .3); });   // front-left corner
  [4.05, 3.89].forEach(function (z, q) { strand(-4.04, z, 3.25, 2.0 + (q % 2) * .3); });
  [3.57, 3.73, 3.89, 4.05].forEach(function (x, q) { strand(x, 4.04, 3.25, 2.05 + (q % 2) * .3); });   // front-right corner
  [4.05, 3.89].forEach(function (z, q) { strand(4.04, z, 3.25, 2.05 + (q % 2) * .3); });
  [["x", 4.2, [{ c: 0, w: 3, yt: 2.75, side: 1 }, { c: -2.9, w: 1, yt: 2.65 }, { c: 2.9, w: 1, yt: 2.65 }]],
   ["z", 4.2, [{ c: -2.1, w: 1.3, yt: 2.6 }, { c: .95, w: 1.3, yt: 2.6 }]],
   ["z", -4.2, [{ c: -2.3, w: 1, yt: 2.6 }, { c: 3.2, w: 1.2, yt: 2.6 }]]].forEach(function (W) {
    var ax = W[0], fixed = W[1], off = fixed > 0 ? fixed - .14 : fixed + .14;
    function put(t, y) { if (ax === "x") wb(t, y, off); else wb(off, y, t); }
    W[2].forEach(function (w) {
      var n = Math.max(4, Math.round((w.w + .2) / .13)), q, u;
      for (q = 0; q < n; q++) { u = q / (n - 1); put(w.c - w.w / 2 - .1 + u * (w.w + .2), w.yt + .2 - .05 * Math.sin(Math.PI * u)); }
      if (w.side) [-1, 1].forEach(function (sd) { for (q = 1; q < 13; q++) put(w.c + sd * (w.w / 2 + .1), w.yt + .1 - q * .13); });   // down both sides of the big window
    });
  });
  // ===== Wall decoration upgrade: gallery + sconce above the armchair, neon heart + curtain lights over the bed, paper-diamond bunting =====
  function wframe(x, y, w, h, ic) { b(x, y, -4.135, w + .1, h + .1, .03, [.45, .3, .2]); b(x, y, -4.115, w, h, .02, [.95, .9, .82]); b(x, y, -4.1, w - .1, h - .1, .012, ic, .15); }
  wframe(-2.15, 1.9, .3, .4, [1, .72, .8]); wframe(-2.15, 2.5, .46, .3, [.6, .8, 1]); wframe(-2.15, 1.35, .3, .3, [1, .88, .55]);   // a tidy column left of the big heart frame (no overlaps)
  heart(-2.15, 1.9, -4.09, .028, [1, .35, .5], .8, false);
  b(-2.5, 1.75, -4.12, .07, .22, .05, [.8, .6, .25], .2); b(-2.5, 1.62, -4.08, .1, .03, .1, [.8, .6, .25], .2); sph(-2.5, 1.92, -4.05, .11, .14, .11, [1, .85, .55], 1.2);
  GLOWS.push({ x: -2.5, y: 1.92, z: -4.0, size: .9, c: [1, .78, .45], ph: .5 });
  heart(4.145, 2.0, 3.1, .1, [1, .3, .55], 1.4, true); GLOWS.push({ x: 4.0, y: 2.0, z: 3.1, size: 2.0, c: [1, .3, .5], ph: .4 });
  for (var cz = 2.3; cz < 3.95; cz += .15) { var cl = .5 + .2 * ((cz * 13) % 1); for (var cq = 0; cq < 5; cq++) bulbs.push({ x: 4.1, y: 3.25 - cl * cq / 4, z: cz, c: WARMB[(cq + Math.round(cz * 10)) % WARMB.length], i: bulbs.length, size: .04 }); }
  var BG = [[1, .42, .62], [1, .82, .28], [.4, .68, 1], [.45, .88, .55], [.72, .5, 1]], bn = 9, bpx, bpy;
  for (var bi = 0; bi <= 40; bi++) { var bt = bi / 40; b(1.9 + 2.1 * bt, 2.92 - .28 * Math.sin(Math.PI * bt), -4.1, .012, .012, .012, [.92, .92, .96]); }
  for (var bj = 0; bj < bn; bj++) { var bu = (bj + .5) / bn; o(1.9 + 2.1 * bu, 2.92 - .28 * Math.sin(Math.PI * bu) - .11, -4.1, .16, .22, .012, BG[bj % 5], .3); }

  // Village trees get a fuller skirt and snow clumps; a ring of distant snow-capped mountains closes the horizon
  function vtreeExtra(x, z, sc) {
    p(x, GROUND + .15 * sc, z, 1.55 * sc, .8 * sc, 1.55 * sc, [.11, .33, .23]);
    for (var ti = 0; ti < 7; ti++) { var ta = ti * .9 + x; sph(x + Math.cos(ta) * .5 * sc, GROUND + (.5 + (ti % 3) * .12) * sc, z + Math.sin(ta) * .5 * sc, .28 * sc, .16 * sc, .28 * sc, [.97, .98, 1]); }
  }
  (function () {
    var ms = 909, mi, ma, mrad, mw, mh, mx, mz, mc, yw;
    function mr() { ms = (ms * 16807) % 2147483647; return ms / 2147483647; }
    for (mi = 0; mi < 18; mi++) {
      ma = mi / 18 * 6.2832 + mr() * .2; mrad = 70 + mr() * 10; mw = 24 + mr() * 16; mh = 13 + mr() * 13; mx = Math.cos(ma) * mrad; mz = Math.sin(ma) * mrad; yw = mr() * 1.5; mc = [.4 + mr() * .06, .46 + mr() * .06, .66 + mr() * .06];
      p(mx, GROUND, mz, mw, mh, mw, mc); pyrs[pyrs.length - 1].ry = yw;
      p(mx, GROUND + mh * .55, mz, mw * .45, mh * .45, mw * .45, [.96, .98, 1]); pyrs[pyrs.length - 1].ry = yw;
    }
  })();
  return { cubes: cubes, pyrs: pyrs, octas: octas, spheres: spheres, petals: petals, bulbs: bulbs, hips: hips, xt: XT };
}

var SCENE = buildScene();

var COLLIDERS = [
  { a: -.6, b: .6, c: -4.1, d: -3.45 },            // fireplace (must stay first: used for line-of-sight)
  { a: 1.58, b: 4.1, c: 2.05, d: 4.18 },            // bed
  { a: 3.5, b: 4.1, c: 1.48, d: 2.08 },            // nightstand
  { a: -3.9, b: -2.3, c: -3.9, d: -2.3 },          // tree back-left
  { a: -4.15, b: -2.75, c: 3.4, d: 4.15 },              // gift pile
  { a: -2.4, b: -1.9, c: 3.15, d: 3.65 },           // bouquet vase
  { a: -2, b: -1, c: -3.9, d: -2.95 },             // armchair
  { a: -1.9, b: -1.1, c: -2.85, d: -2.05 },        // book table
  { a: 2.45, b: 3.95, c: -1.65, d: .05 },           // dining table
  { a: 1.85, b: 2.45, c: -1.1, d: -.5 },           // dining chair
  { a: -4.2, b: -3.5, c: -.15, d: 2.55 },          // TV cabinet
  { a: -.95, b: -.65, c: -4.05, d: -3.65 }, { a: .65, b: .95, c: -4.05, d: -3.65 },   // vases by the fireplace
];
COLLIDERS = COLLIDERS.concat(PLANT_COLS, GARDEN_COLS);
var doorOpen = false, doorAng = 0, DOOR_OPEN_ANG = 1.75;
function toggleDoor() {
  if (doorOpen && player.x < -3.85 && player.x > -4.6) { showToast("Step out of the doorway first 🚪"); return; }   // never close the door on her
  doorOpen = !doorOpen; var f = focus; focus = null; setFocus(f);
}
// Where the player may stand: inside the cottage, in the doorway (only while the door is open), or in the garden
function walkable(x, z) {
  var m = .25;
  if (Math.abs(x) <= 3.95 && Math.abs(z) <= 3.95) return true;
  if (x < -3.95 && x > GARDEN.x1) return doorOpen && doorAng > 1.2 && z > DOOR.z0 + .18 && z < DOOR.z1 - .18;
  return x <= GARDEN.x1 && x >= GARDEN.x0 + m && z >= GARDEN.z0 + m && z <= GARDEN.z1 - m;
}
function drawDoor() {   // swinging leaf: every part is placed relative to the hinge
  var th = doorAng, dx = -Math.sin(th), dz = Math.cos(th), nx = Math.cos(th), nz = Math.sin(th), ry = -th;
  function part(u, y, t, w, h, d, c, e) { drawInst(inst(DOOR.x + dx * u + nx * t, y, DOOR.z0 + dz * u + nz * t, d, h, w, c, e, ry)); }
  var LW = DOOR.z1 - DOOR.z0 - .02, MID = LW / 2 + .01;
  part(MID, 1.075, 0, LW, 2.15, .05, [.66, .1, .14], .3);
  [1, -1].forEach(function (s) {
    part(MID, 1.58, s * .027, LW * .7, .72, .012, [.82, .18, .21], .3); part(MID, .62, s * .027, LW * .7, .8, .012, [.82, .18, .21], .3);
    part(LW - .1, 1.0, s * .05, .07, .07, .07, [1, .82, .35], .4);
  });
  for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4; part(MID + .17 * Math.cos(a), 1.62 + .17 * Math.sin(a), .045, .09, .09, .04, [.15, .45, .25]); }
  part(MID, 1.45, .055, .1, .06, .03, [.9, .12, .2], .3);   // red bow on the wreath
}
var INTERACT = [
  { id: "phone", pos: [3.85, .7, 1.84], mk: [3.85, .98, 1.84], col: [1, .83, .4] },
  { id: "photo", pos: [1.55, 1.8, -4.1], mk: [1.55, 2.35, -4.05], col: [.65, .78, 1] },
  { id: "book", pos: [-1.5, .9, -2.45], mk: [-1.5, 1.5, -2.45], col: [1, .6, .75] },
  { id: "gift", pos: [-3.5, .5, 3.82], mk: [-3.5, 1.25, 3.82], col: [1, .57, .71] },
  { id: "cake", pos: [3.2, 1.05, -.8], mk: [3.2, 1.95, -.8], col: [1, .85, .5] },
  { id: "sky", win: true, pos: [0, 1.9, 4.1], mk: [0, 2.95, 3.85], col: [1, .6, .85] },
  { id: "tv", pos: [-4, 1.55, 1.2], mk: [-4, 2.55, 1.2], col: [.55, .85, 1], rect: { x: -4.05, y0: .9, y1: 2.8, z0: .05, z1: 2.35 } },
  { id: "door", pos: [-4.1, 1.1, (DOOR.z0 + DOOR.z1) / 2], mk: [-4.0, 2.55, (DOOR.z0 + DOOR.z1) / 2], col: [.6, 1, .75] }
];
INTERACT.push({ id: "snowbtn", pos: [BTN.x, 1.05, BTN.z], mk: [BTN.x, 1.95, BTN.z], col: [1, .45, .5] });
INTERACT.push({ id: "fwbtn", pos: [FWBTN.x, 1.05, FWBTN.z], mk: [FWBTN.x, 1.95, FWBTN.z], col: [.9, .55, 1] });
BENCHES.forEach(function (B, i) { INTERACT.push({ id: "bench" + i, pos: [B.x, .75, B.z], mk: [B.x, 1.6, B.z], col: [1, .85, .5] }); });
INTERACT.push({ id: "swing", pos: [SWING.x, .9, SWING.z], mk: [SWING.x, SWING.top + .85, SWING.z], col: [1, .7, .85] }); SWING_I = INTERACT[INTERACT.length - 1];
INTERACT.push({ id: "snowman", pos: [SNOW.x, 1.1, SNOW.z], mk: [SNOW.x, 1.2, SNOW.z], col: [.7, .88, 1] }); SNOW_I = INTERACT[INTERACT.length - 1];
function isG(id) { return id === "snowbtn" || id === "fwbtn" || id === "swing" || id === "snowman" || /^bench\d+$/.test(id); }   // things that live in the garden
(CFG.pics || []).forEach(function (pc, i) { var sp = PIC_SPOTS[i]; if (sp) INTERACT.push({ id: "pic" + i, pos: [sp.x, sp.y, -4.1], mk: [sp.x, sp.my !== undefined ? sp.my : sp.y + sp.h / 2 + .4, -4.05], col: [.65, .78, 1] }); });

/* ===== Shaders ===== */
var PREC = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
var MAIN_VS = "attribute vec3 aPosition;attribute vec3 aNormal;attribute vec4 aCol;uniform mat4 uMVP;uniform mat4 uModel;varying vec3 vWorld;varying vec3 vNormal;varying vec4 vCol;" +
  "void main(){vec4 w=uModel*vec4(aPosition,1.0);vWorld=w.xyz;vNormal=normalize((uModel*vec4(aNormal,0.0)).xyz);vCol=aCol;gl_Position=uMVP*vec4(aPosition,1.0);}";
var MAIN_FS = PREC + "varying vec3 vWorld;varying vec3 vNormal;varying vec4 vCol;uniform float uAlpha;uniform float uTime;uniform float uBulb;uniform vec3 uCam;uniform vec3 uFirePos;uniform float uFireI;uniform vec3 uCandlePos;uniform float uCandleI;uniform vec3 uCakePos;uniform float uCakeI;uniform vec3 uLP[@LA@];uniform vec3 uLC[@LA@];uniform vec3 uFlash;uniform vec3 uIP[@NI@];uniform vec3 uIC[@NI@];" +
  "void main(){vec3 N=normalize(vNormal);" +
  "float inside=step(abs(vWorld.x),4.2)*step(abs(vWorld.z),4.2)*step(vWorld.y,3.38);" +
  "vec3 amb=mix(vec3(.30,.36,.56),vec3(" + COZY.amb.map(function (v) { return v.toFixed(3); }).join(",") + "),inside)*(.82+.18*N.y);" +
  "vec3 moon=vec3(.35,.42,.62)*max(dot(N,normalize(vec3(.25,.45,.85))),0.0)*(1.0-inside*.85);" +
  "vec3 tf=uFirePos-vWorld;float d=max(length(tf),.05);float lam=max(dot(N,tf/d)*.7+.3,0.0);" +
  "vec3 fire=vec3(1.0,.52,.18)*uFireI*lam*3.2/(1.0+.9*d*d);" +
  "vec3 tc=uCandlePos-vWorld;float dc=max(length(tc),.05);float lc=max(dot(N,tc/dc)*.7+.3,0.0);" +
  "vec3 candle=vec3(1.0,.72,.36)*uCandleI*lc*1.2/(1.0+3.0*dc*dc);vec3 tk=uCakePos-vWorld;float dk=max(length(tk),.05);float lk=max(dot(N,tk/dk)*.7+.3,0.0);vec3 cakeL=vec3(1.0,.7,.34)*uCakeI*lk*1.7/(1.0+4.0*dk*dk);" +
  "vec3 homeL=vec3(0.0);if(inside>.5){for(int j=0;j<@NI@;j++){vec3 e3=uIP[j]-vWorld;float de=dot(e3,e3);float ne=max(dot(N,e3*inversesqrt(de+.0001))*.6+.4,0.0);homeL+=uIC[j]*ne/(1.0+2.4*de);}}" +
  "vec3 lampL=vec3(0.0);if(vWorld.x<-4.4){for(int i=0;i<@LN@;i++){vec3 d3=uLP[i]-vWorld;float dd=dot(d3,d3);if(dd<120.0){float nl=max(dot(N,d3*inversesqrt(dd+.0001))*.6+.4,0.0);lampL+=uLC[i]*nl/(1.0+.5*dd);}}lampL+=uFlash*(.3+.7*max(N.y,0.0));}" +
  "float tw=.45+.55*(.5+.5*sin(uTime*2.2+vCol.a*1.7));float em=vCol.a;float al=uAlpha;" +
  "if(uBulb>.5&&uBulb<1.5){em=.35+tw*.65;}if(uBulb>1.5){em=1.0;al=.11*tw;}" +
  "vec3 lit=vCol.rgb*(amb+moon+fire+candle+cakeL+lampL+homeL)+vCol.rgb*em*1.6;" +
  "float fogF=smoothstep(14.0,60.0,length(vWorld-uCam));lit=mix(lit,vec3(.12,.16,.31),fogF);gl_FragColor=vec4(lit,al);}";
var SKY_VS = "attribute vec2 aPos;varying vec2 vNdc;void main(){vNdc=aPos;gl_Position=vec4(aPos,.999,1.0);}";
var SKY_FS = PREC + "varying vec2 vNdc;uniform vec3 uF;uniform vec3 uR;uniform vec3 uU;uniform float uTan;uniform float uAspect;uniform float uTime;uniform float uMoon;" +
  "float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}" +
  "vec3 stars(vec3 d,float sc,float th,float sz){vec3 p=d*sc;vec3 cell=floor(p);vec3 f=fract(p)-.5;" +
  "float h=hash(cell);float h2=hash(cell+17.0);float h3=hash(cell+31.0);vec3 off=(vec3(h,h2,h3)-.5)*.5;" +
  "float s=step(th,h)*smoothstep(sz,0.0,length(f-off));float tw=.65+.35*sin(uTime*(1.5+h2*2.5)+h*60.0);" +
  "return vec3(1.0,.95,.85+.15*h2)*s*tw*(.7+.6*h2);}" +
  "void main(){vec3 d=normalize(uF+uR*(vNdc.x*uAspect*uTan)+uU*(vNdc.y*uTan));float y=d.y;" +
  "vec3 col=mix(vec3(.12,.16,.31),vec3(.01,.02,.08),pow(clamp(y,0.0,1.0),.55));" +
  "col+=(stars(d,70.0,.965,.16)+stars(d,34.0,.975,.12)*1.3)*smoothstep(-.02,.14,y);" +
  "float m=dot(d,normalize(vec3(.25,.45,.85)));col=mix(col,vec3(1.0,.96,.86),smoothstep(.9990,.9994,m)*uMoon);" +
  "col+=(vec3(.45,.5,.7)*pow(max(m,0.0),90.0)*.55+vec3(.2,.25,.4)*pow(max(m,0.0),12.0)*.25)*uMoon;" +
 "float az=atan(d.x,d.z);float ab=smoothstep(.1,.32,y)*smoothstep(.9,.5,y)*smoothstep(-.5,.3,d.z);" +
  "float aw=.5+.5*sin(az*4.0+uTime*.22+sin(az*2.0+uTime*.09)*2.2);float ar=.5+.5*sin(az*13.0-uTime*.3+y*4.0);" +
  "vec3 ac=mix(vec3(.12,.95,.55),vec3(.55,.32,.95),smoothstep(.22,.75,y));col+=ac*pow(aw,2.2)*(.45+.55*ar)*ab*.3;" +
  "float ti=uTime*.11;float sid=floor(ti);float sph=fract(ti)*10.0;" +
  "if(sph<1.0&&fract(sin(sid*91.7)*437.5)>.35){vec3 s0=normalize(vec3(sin(sid*12.9)*.9,.55+.35*fract(sid*7.3),.7+.3*sin(sid*3.1)));vec3 sv=vec3(.5+.4*sin(sid*5.7),-.3,sin(sid*2.3)*.3)*.9;float shs=0.0;" +
  "for(int i=0;i<7;i++){float sf=float(i)/7.0;vec3 pp=normalize(s0+sv*(sph-sf*.18));shs+=smoothstep(.99996,1.0,dot(d,pp))*(1.0-sf);}col+=vec3(.95,.97,1.0)*shs*(1.0-sph)*smoothstep(.0,.12,y);}" +
  "gl_FragColor=vec4(col,1.0);}";
var PHOTO_VS = "attribute vec3 aPos;attribute vec2 aUV;uniform mat4 uMVP;varying vec2 vUV;void main(){vUV=aUV;gl_Position=uMVP*vec4(aPos,1.0);}";
var PHOTO_FS = PREC + "varying vec2 vUV;uniform sampler2D uTex;uniform vec3 uTint;void main(){gl_FragColor=vec4(texture2D(uTex,vUV).rgb*uTint,1.0);}";
var SNOW_VS = "attribute vec4 aSeed;uniform mat4 uVP;uniform float uTime;uniform float uScale;varying float vA;" +
  "void main(){float H=16.0;float speed=.5+aSeed.w*.7;float y=mod(aSeed.y*H-uTime*speed,H);" +
  "float sd=floor(aSeed.z*4.0);float u=fract(aSeed.z*4.0);float lat=(aSeed.x-.5)*44.0+sin(uTime*.6+aSeed.y*40.0)*.5;float dp=4.4+pow(u,1.5)*26.0+cos(uTime*.5+aSeed.x*30.0)*.3;float x=lat;float z=dp;if(sd>1.5){if(sd<2.5){x=-dp;z=lat;}else{x=dp;z=lat;}}else if(sd>.5){z=-dp;}" +
  "gl_Position=uVP*vec4(x,y,z,1.0);gl_PointSize=clamp(uScale*(.05+aSeed.w*.05)/max(gl_Position.w,.1),1.5,16.0);" +
  "vA=(.55+.4*aSeed.w)*(1.0-smoothstep(25.0,45.0,gl_Position.w));}";
var SNOW_FS = PREC + "varying float vA;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.95,.97,1.0,smoothstep(.5,.12,r)*vA);}";

var FW_VS = "attribute vec4 aP;attribute vec4 aC;uniform mat4 uVP;uniform float uScale;varying vec4 vC;void main(){gl_Position=uVP*vec4(aP.xyz,1.0);gl_PointSize=clamp(uScale*aP.w/max(gl_Position.w,.1),1.5,56.0);vC=aC;}";
var FW_FS = PREC + "varying vec4 vC;void main(){float r=length(gl_PointCoord-.5);float g=smoothstep(.5,.0,r);float core=smoothstep(.22,.0,r);gl_FragColor=vec4(vC.rgb*(.6+1.4*core),g*g*vC.a*1.2);}";

/* ===== Geometry (flat-shaded triangles, interleaved pos+normal) ===== */
function flat(tris, center) {
  var out = [];
  tris.forEach(function (t) {
    var a = t[0], b = t[1], c = t[2];
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var cx = (a[0] + b[0] + c[0]) / 3 - center[0], cy = (a[1] + b[1] + c[1]) / 3 - center[1], cz = (a[2] + b[2] + c[2]) / 3 - center[2];
    if (nx * cx + ny * cy + nz * cz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    var m = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    t.forEach(function (p) { out.push(p[0], p[1], p[2], nx / m, ny / m, nz / m); });
  });
  return { data: new Float32Array(out), count: out.length / 6 };
}
function cubeGeo() {
  var c = []; for (var i = 0; i < 8; i++) c.push([i & 1 ? .5 : -.5, i & 2 ? .5 : -.5, i & 4 ? .5 : -.5]);
  var F = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]], t = [];
  F.forEach(function (f) { t.push([c[f[0]], c[f[1]], c[f[2]]], [c[f[0]], c[f[2]], c[f[3]]]); });
  return flat(t, [0, 0, 0]);
}
function pyrGeo() {
  var A = [-.5, 0, -.5], B = [.5, 0, -.5], C = [.5, 0, .5], D = [-.5, 0, .5], T = [0, .95, 0];
  return flat([[A, B, C], [A, C, D], [A, B, T], [B, C, T], [C, D, T], [D, A, T]], [0, .3, 0]);
}
function hipGeo(w, d, h, rl) {   // a hip roof: footprint w (x) by d (z), height h, a ridge along x with half-length rl; the base is at y = 0 and there is no underside
  var hw = w / 2, hd = d / 2, A = [-hw, 0, -hd], B = [hw, 0, -hd], C = [hw, 0, hd], D = [-hw, 0, hd], R1 = [-rl, h, 0], R2 = [rl, h, 0];
  return flat([[D, C, R2], [D, R2, R1], [B, A, R1], [B, R1, R2], [A, D, R1], [C, B, R2]], [0, h * .3, 0]);
}
function sphereGeo() {   // smooth unit-diameter sphere (smooth normals)
  var N = 12, M = 18, out = [];
  function P(i, j) { var th = Math.PI * i / N, ph = 2 * Math.PI * j / M, x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph); return [x * .5, y * .5, z * .5, x, y, z]; }
  for (var i = 0; i < N; i++) for (var j = 0; j < M; j++) {
    var a = P(i, j), b2 = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    [a, b2, c, a, c, d].forEach(function (v) { out.push(v[0], v[1], v[2], v[3], v[4], v[5]); });
  }
  return { data: new Float32Array(out), count: out.length / 6 };
}
function petalGeo() {   // small smooth sphere (low resolution) used for rose petals and leaves
  var N = 5, M = 8, out = [];
  function P(i, j) { var th = Math.PI * i / N, ph = 2 * Math.PI * j / M, x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph); return [x * .5, y * .5, z * .5, x, y, z]; }
  for (var i = 0; i < N; i++) for (var j = 0; j < M; j++) {
    var a = P(i, j), b2 = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    [a, b2, c, a, c, d].forEach(function (v) { out.push(v[0], v[1], v[2], v[3], v[4], v[5]); });
  }
  return { data: new Float32Array(out), count: out.length / 6 };
}
function octaGeo() {
  var v = [[0, .9, 0], [-.6, 0, 0], [0, 0, -.6], [.6, 0, 0], [0, 0, .6], [0, -.9, 0]];
  var f = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]];
  return flat(f.map(function (q) { return [v[q[0]], v[q[1]], v[q[2]]]; }), [0, 0, 0]);
}

/* ===== Matrices (column-major) ===== */
function mat4() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
function mul(o, a, b) {
  for (var i = 0; i < 4; i++) {
    var a0 = a[i], a1 = a[i + 4], a2 = a[i + 8], a3 = a[i + 12];
    for (var j = 0; j < 16; j += 4) o[i + j] = a0 * b[j] + a1 * b[j + 1] + a2 * b[j + 2] + a3 * b[j + 3];
  }
  return o;
}
function persp(o, fovy, asp, n, f) {
  var t = 1 / Math.tan(fovy / 2); o.fill(0);
  o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
}
function viewM(o, pl) {
  var cp = Math.cos(pl.pitch), sp = Math.sin(pl.pitch), cy = Math.cos(pl.yaw), sy = Math.sin(pl.yaw);
  var fx = sy * cp, fy = sp, fz = -cy * cp, rx = cy, rz = sy, ux = -sy * sp, uy = cp, uz = cy * sp;
  o[0] = rx; o[1] = ux; o[2] = -fx; o[3] = 0; o[4] = 0; o[5] = uy; o[6] = -fy; o[7] = 0;
  o[8] = rz; o[9] = uz; o[10] = -fz; o[11] = 0;
  o[12] = -(rx * pl.x + rz * pl.z); o[13] = -(ux * pl.x + uy * pl.y + uz * pl.z); o[14] = fx * pl.x + fy * pl.y + fz * pl.z; o[15] = 1;
}
function trs(o, x, y, z, sx, sy, sz, ry) {
  var c = Math.cos(ry), s = Math.sin(ry);
  o[0] = c * sx; o[1] = 0; o[2] = -s * sx; o[3] = 0; o[4] = 0; o[5] = sy; o[6] = 0; o[7] = 0;
  o[8] = s * sz; o[9] = 0; o[10] = c * sz; o[11] = 0; o[12] = x; o[13] = y; o[14] = z; o[15] = 1;
}

/* ===== State ===== */
var canvas = $("view"), stage = "intro", panelOpen = false, seenPhone = false, seenPhoto = false;
var locked = false, focus = null, keys = {}, player = { x: 0, y: 1.58, z: 3.2, yaw: 0, pitch: 0 };
var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var readAnim = null, readOutAnim = null, readYaw = Math.PI, READ = { x: -1.5, y: 1.22, z: -3.3, pitch: -.38 };
var seenPics = {}, seenBook = false, bookOpen = false, bookPage = 0, bookTimer = 0, bookBusy = false;
function photosDone() { return seenPhoto && (CFG.pics || []).every(function (p, i) { return seenPics[i]; }); }
function isPic(id) { return /^pic\d+$/.test(id); }
var DEV_OPEN = false;   // false = missions must be done in order (TV, phone, pictures, book, gift, cake, window, garden). Set to true to open everything for testing.
function gardenReady() { return DEV_OPEN || seenSky; }
function phoneReady() { return DEV_OPEN || seenTv; }
function photoReady() { return DEV_OPEN || seenPhone; }
function bookReady() { return DEV_OPEN || (seenPhone && photosDone()); }
function canOpenGift() { return DEV_OPEN || (seenPhone && photosDone() && seenBook); }
var seenTv = false, seenLetter = false, seenGifts = false, candlesLit = true, bites = 0, cakeEaten = false, cakeStep = 0, sitAnim = null, sitYaw = Math.PI / 2;
var jumpH = 0, jumpV = 0;
var moonLevel = 1, seenSky = false, sky = null, skyAnim = null, skyDone = false, fwN = 0, SKY_POS = { x: 0, y: 1.6, z: 3.25, pitch: .38 };
var SEAT = { x: 2.0, y: 1.3, z: -.8, pitch: -.12 };
function cakeReady() { return DEV_OPEN || (seenLetter && seenGifts); }
var PICK_SVG_CARD = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M5 16H59V27A5 5 0 0 0 59 37V48H5V37A5 5 0 0 0 5 27Z" fill="#ffd9e2" stroke="#fff" stroke-width="2"/><line x1="43" y1="19" x2="43" y2="45" stroke="#c9667f" stroke-width="2" stroke-dasharray="3 3"/><polygon points="24,22 26.6,28.4 33.5,29 28.2,33.6 29.9,40.4 24,36.8 18.1,40.4 19.8,33.6 14.5,29 21.4,28.4" fill="#fff"/></svg>', PICK_SVG_JAR = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="20" y="6" width="24" height="8" rx="2.5" fill="#e9c98a"/><path d="M22 14H42V18Q50 21 50 31V50Q50 58 42 58H22Q14 58 14 50V31Q14 21 22 18Z" fill="rgba(255,255,255,.22)" stroke="#fff" stroke-width="2"/><rect x="29" y="25" width="14" height="8" rx="1.5" fill="#fff0b3" transform="rotate(7 36 29)"/><rect x="21" y="35" width="14" height="8" rx="1.5" fill="#ffd9e2" transform="rotate(-8 28 39)"/><rect x="29" y="46" width="14" height="8" rx="1.5" fill="#c9ecd6" transform="rotate(5 36 50)"/></svg>';
function giftHtml(view) {
  if (view === "letter") {
    seenLetter = true;
    return '<div class="wrap"><div class="letter"><h3>' + CFG.letterTitle + '</h3>' + CFG.letter.map(function (t) { return '<p>' + t + '</p>'; }).join("") + '<p>' + CFG.letterEnd + '</p><div style="text-align:center;margin-top:14px"><button class="btn" data-view="menu">Back to the menu</button></div></div></div>';
  }
  var h = '<div class="wrap"><div class="card center">';
  if (view === "pick") {
    h += '<h2>\uD83D\uDC9D Memories & Gifts</h2><p>Choose what you want to open</p><div class="pick"><button class="pickopt" type="button" data-view="cards">' + PICK_SVG_CARD + '<span>Gift cards</span></button><button class="pickopt" type="button" data-view="gifts">' + PICK_SVG_JAR + '<span>Memory jar</span></button></div><div class="menu"><button class="btn" data-view="menu" style="margin-top:0">Back to the menu</button></div>';
  } else if (view === "cards") {
    seenGifts = true;
    h += '<h2>🎟️ Your gift cards</h2><p>Scratch the card with your finger or mouse ✨</p><div class="spager">' +
      CFG.giftCards.map(function (c, i) { return '<div class="scard' + (i === 0 ? ' cur' : '') + '" data-i="' + i + '"><div class="scard-in"><b>' + c.icon + ' ' + c.title + '</b><span>' + c.text + '</span></div><canvas class="scratch"></canvas></div>'; }).join("") +
      '</div><div class="snav"><button class="btn" type="button" data-card="-1" aria-label="Previous card">◀</button><span id="snavTxt"></span><button class="btn" type="button" data-card="1" aria-label="Next card">▶</button></div>' +
      '<div class="menu"><button class="btn" data-view="pick" style="margin-top:0">Back</button></div>';
  } else if (view === "gifts") {
    seenGifts = true;
    h += '<h2>🫙 Our memory jar</h2><p>Tap a note to open a memory 💌</p><div class="jarrow"><div class="jarcol"><div class="jar-lid"></div><div class="jar">' + CFG.memories.map(function (m, i) { return '<button class="note" type="button" data-note="' + i + '">' + m.icon + ' ' + m.title + '</button>'; }).join("") + '</div></div><div class="mem-reader" id="memReader"><p class="mem-hint">Pick a note from the jar 💝</p></div></div><div class="menu"><button class="btn" data-view="pick" style="margin-top:0">Back</button></div>';
  } else {
    h += '<h2>' + CFG.giftTitle + '</h2><p>Choose what you want to open 💝</p><div class="menu"><button class="btn big" data-view="letter">💌 The Letter' + (seenLetter ? ' ✅' : '') + '</button><button class="btn big" data-view="pick">💌 Memories & Gifts' + (seenGifts ? ' ✅' : '') + '</button></div>' + CLOSE;
  }
  return h + '</div></div>';
}
function activate(id) { if (id === "snowman") { snowmanAct(); return; } if (id === "swing") { startSwing(); return; } if (id === "book") { startBookSit(); return; } if (id === "fwbtn") { toggleFireworks(); return; } if (/^bench\d+$/.test(id)) { startBench(+id.slice(5)); return; } if (id === "snowbtn") { startBattle(); return; } if (id === "door") { if (!doorOpen && !gardenReady()) return; toggleDoor(); return; } if (id === "sky") { startSky(); return; } if (id === "cake") { if (cakeReady() && !cakeEaten) startSit(); } else openPanel(id); }
function setSitPrompt() {
  var t = cakeStep === -1 ? "🎶 A little song for you... 🎶" : cakeStep === .5 ? "Make a wish... 🌠" : cakeStep === 0 ? "Press E or click: blow out the candles 🕯️ and make a wish" : cakeStep === 1 ? "Press E or click: take a bite 🍰 (" + bites + "/3)" : cakeStep === 2 ? "Press E: stand up" : "";
  var big = cakeStep === 0;
  if (big) promptEl.innerHTML = '<span class="ekey">E</span><span>Blow out the candles 🕯️<small>make a wish first 🌠 (or click)</small></span>'; else promptEl.textContent = t;
  promptEl.classList.toggle("big", big); promptEl.classList.toggle("hidden", !t);
  hintEl.textContent = "🎂 Happy Birthday My Love 🎂";
}
function startSit() {
  var a = Math.PI / 2 - player.yaw, d = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  sitYaw = player.yaw + d;
  sitAnim = { t: 0, x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
  stage = "sitting"; jumpH = 0; jumpV = 0; cakeStep = -1; setFocus(null); crossEl.classList.add("hidden"); setSitPrompt();
}
function skipSitIntro() {   // Space: skip the glide to the chair + the birthday song, or the candle-blowing
  if (stage !== "sitting" || panelOpen) return;
  if (cakeStep === -1) {
    if (sitAnim) { sitAnim = null; player.x = SEAT.x; player.y = SEAT.y; player.z = SEAT.z; player.yaw = sitYaw; player.pitch = SEAT.pitch; }
    birthdayActive = false; try { mixTick(); } catch (er) {}
    cakeStep = 0; setSitPrompt();
  } else if (cakeStep === .5 && blow && !blow.finished) finishBlow();
}
var skipEl = $("wakeSkip");
function skipHint() {   // shows "Press Space to skip" during every skippable animation
  if (stage === "waking") return;
  var on = false;
  if (!panelOpen) {
    if (stage === "reading") on = !!(readAnim || readOutAnim);
    else if (stage === "sitting") on = cakeStep === -1 || (cakeStep === .5 && !!blow && !blow.finished);
    else if (stage === "sky") on = !!sky && !skyDone;
    else if (stage === "cine") on = !!cine;
    else if (stage === "bench") on = !!benchAnim;
  }
  skipEl.classList.toggle("hidden", !on);
}
function sitAction() {
  if (sitAnim || panelOpen) return;
  if (cakeStep === 0) { startBlow(); return; }
  else if (cakeStep === 1) {
    bites++;
    if (bites >= 3) { cakeEaten = true; cakeStep = 3; updateHud(); setSitPrompt(); setTimeout(function () { if (stage === "sitting") openPanel("finale"); }, 900); }
  } else if (cakeStep === 2) {
    stage = "playing"; player.x = 1.6; player.z = -.8; player.y = 1.58; player.pitch = 0;
    crossEl.classList.remove("hidden"); promptEl.classList.add("hidden"); updateHud(); return;
  }
  setSitPrompt();
}

/* ===== Photo ===== */
var PW = 700, PH = 460, photoCanvas = document.createElement("canvas");
photoCanvas.width = PW; photoCanvas.height = PH;
var pc = photoCanvas.getContext("2d"), pg = pc.createLinearGradient(0, 0, PW, PH);
pg.addColorStop(0, "#ffd9e2"); pg.addColorStop(1, "#cfe3ff");
pc.fillStyle = pg; pc.fillRect(0, 0, PW, PH);
pc.fillStyle = "#e0627f"; pc.beginPath(); pc.moveTo(350, 300);
pc.bezierCurveTo(250, 220, 290, 140, 350, 185); pc.bezierCurveTo(410, 140, 450, 220, 350, 300); pc.fill();
pc.fillStyle = "#5b3a4a"; pc.font = "600 34px sans-serif"; pc.textAlign = "center"; pc.fillText("Your photo goes here", 350, 370);
var placeholderURL = photoCanvas.toDataURL("image/png"), photoLoaded = false, photoDirty = true;
(function () {
  if (!CFG.photo) return;
  var img = new Image();
  img.onload = function () {
    var iw = img.naturalWidth, ih = img.naturalHeight, tr = PW / PH, sx = 0, sy = 0, sw = iw, sh = ih;
    if (iw / ih > tr) { sw = ih * tr; sx = (iw - sw) / 2; } else { sh = iw / tr; sy = (ih - sh) / 2; }
    pc.drawImage(img, sx, sy, sw, sh, 0, 0, PW, PH);
    photoLoaded = true; photoDirty = true;
  };
  img.src = CFG.photo;
})();

/* ===== UI ===== */
$("introTitle").textContent = CFG.title; $("introSub").textContent = CFG.subtitle; $("startBtn").textContent = CFG.startLabel;
var hintEl = $("hint"), promptEl = $("prompt"), crossEl = $("cross"), hudEl = $("hud"), panelEl = $("panel"), confettiEl = $("confetti");

var STEP_IDS = ["tv", "phone", "photo", "book", "gift", "cake", "sky", "garden", "snowman", "swing"], stepPrev = {};
var DONE_MSG = { tv: "📺 Music on! 🎶", phone: "📱 Message read! 💕", photo: "🖼️ Our memory 🥹💖", book: "📖 Our story 💖", gift: "🎁 Gift opened! 🎉", cake: "🎂 Yummy! 🥳", sky: "🎆 Magic in the sky! 💖", garden: "⛄ Snowmen defeated! ❄️", snowman: CFG.snowmanDoneText || "⛄ Your snowman is ready! 💖", swing: "🎠 What a ride! 💖" };
var UNLOCK_MSG = { snowman: "⛄ Build a snowman of your own!", swing: "🎠 Last mission: go and play on the swing!", phone: "📱 The phone is unlocked!", photo: "🖼️ The pictures are unlocked!", book: "📖 A little book is waiting for you!", gift: "🎁 Your gift is unlocked!", cake: "🎂 The cake is waiting for you!", sky: "🎆 Look out of the big window!", garden: "❄️ The garden door is open!" };
function stepState(id) {
  if (id === "tv") return { done: seenTv, locked: false };
  if (id === "phone") return { done: seenPhone, locked: !phoneReady() };
  if (id === "photo") return { done: photosDone(), locked: !photoReady() };
  if (id === "book") return { done: seenBook, locked: !bookReady() };
  if (id === "gift") return { done: seenLetter && seenGifts, locked: !canOpenGift() };
  if (id === "sky") return { done: seenSky, locked: !DEV_OPEN && !cakeEaten };
  if (id === "garden") return { done: battleWon, locked: !gardenReady() };
  if (id === "snowman") return { done: snowmanDone, locked: !snowmanReady() };
  if (id === "swing") return { done: finaleOn || finaleDone, locked: !(DEV_OPEN || snowmanDone) };   // the very last mission: appears after the snowmen are beaten
  return { done: cakeEaten, locked: !cakeReady() };
}
var toastTimer = 0;
function showToast(t) {
  var el = $("toast"); el.textContent = t; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3500);
}
function burstOn(el) {
  var em = ["✨", "💖", "⭐", "🎉", "💛", "💕"];
  for (var i = 0; i < 18; i++) {
    var sp = document.createElement("span"); sp.className = "spark"; sp.textContent = em[i % em.length];
    sp.style.setProperty("--dx", ((Math.random() - .5) * 220).toFixed(0) + "px"); sp.style.setProperty("--dy", ((Math.random() - .35) * 150).toFixed(0) + "px");
    sp.style.animationDelay = (Math.random() * .15).toFixed(2) + "s"; el.appendChild(sp);
    (function (n) { setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 1300); })(sp);
  }
}
function miniConfetti() {
  var cols = ["#ffd166", "#ff8fab", "#8fd3ff", "#b5f5c0", "#ffffff", "#ffb3f0"];
  for (var i = 0; i < 55; i++) {
    var s = document.createElement("i");
    s.style.left = Math.random() * 100 + "%"; s.style.width = 6 + Math.random() * 7 + "px"; s.style.height = 8 + Math.random() * 9 + "px";
    s.style.background = cols[i % 6]; s.style.animationDuration = 2.2 + Math.random() * 2 + "s"; s.style.animationDelay = Math.random() * .6 + "s";
    confettiEl.appendChild(s);
    (function (n) { setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 5200); })(s);
  }
}
var MISSION_TXT = { tv: "Go to the TV and play the music \uD83D\uDCFA\uD83C\uDFB6", phone: "Go to the phone and read the message \uD83D\uDCF1", photo: "Look at the pictures \uD83D\uDDBC\uFE0F", book: "Read our little book \uD83D\uDCD6", gift: "Open your gift \uD83C\uDF81", cake: "Eat the birthday cake \uD83C\uDF82", sky: "Look out of the big window \uD83C\uDF86", garden: "Go to the garden and beat the snowmen \u26C4", snowman: "Build your own snowman \u26C4\uD83E\uDDE3", swing: "Go and play on the swing \uD83C\uDFA0" }, questCur = "#";
function renderQuest(doneN, cur) {   // one progress bar and only the mission that is current right now
  var pct = Math.round(doneN / STEP_IDS.length * 100), mis = $("qmis");
  $("qfill").style.width = pct + "%"; $("qpct").textContent = pct + "%"; $("quest").classList.toggle("full", !cur);
  if (cur === questCur) return;
  var first = questCur === "#"; questCur = cur;
  function put() { mis.innerHTML = cur ? "<small>Mission " + (STEP_IDS.indexOf(cur) + 1) + " of " + STEP_IDS.length + "</small>" + MISSION_TXT[cur] : "\uD83D\uDC96 All missions complete! \uD83D\uDC96"; mis.classList.remove("out"); mis.style.animation = "none"; void mis.offsetWidth; mis.style.animation = ""; }
  if (first) put(); else { mis.classList.add("out"); setTimeout(put, 380); }
}
function updateHud() {
  if (panelOpen) return;
  var msgs = [];
  var doneN = 0, cur = null;
  STEP_IDS.forEach(function (id) {
    var st = stepState(id), pv = stepPrev[id];
    if (st.done) doneN++; else if (!cur) cur = id;
    if (pv && st.done && !pv.done) msgs.push(DONE_MSG[id]);
    if (pv && pv.locked && !st.locked && UNLOCK_MSG[id]) msgs.push(UNLOCK_MSG[id]);
    stepPrev[id] = st;
  });
  renderQuest(doneN, cur);
  if (msgs.length) { miniConfetti(); showToast(msgs.join("  ·  ")); }
  hintEl.textContent = stage === "sitting" ? "🎂 Happy Birthday My Love 🎂" : locked ? "Walk to the glowing hearts and look at them." : "Click the screen to look around with the mouse.";
}
function setFocus(v) {
  if (focus === v) return;
  focus = v;
  if (!v || panelOpen) { promptEl.classList.add("hidden"); crossEl.classList.remove("on"); return; }
  crossEl.classList.add("on"); promptEl.classList.remove("hidden");
  if (v === "sky") { promptEl.innerHTML = '<span class="ekey">E</span><span>Look at the sky 🎆<small>press E (or click)</small></span>'; promptEl.classList.add("big", "sky"); return; }
  promptEl.classList.remove("big", "sky");
  if (v === "snowbtn") { promptEl.textContent = snowBattleOn ? "The snowmen are already here! \u26C4" : "Press E or click: call the snowmen \u26C4\u2744\uFE0F"; return; }
  if (v === "fwbtn") { promptEl.textContent = gwOn ? "Press E or click: stop the fireworks \uD83C\uDF86" : "Press E or click: launch the fireworks \uD83C\uDF86\u2728"; return; }
  if (v === "snowman") { promptEl.textContent = snowmanPrompt(); return; }
  if (v === "swing") { promptEl.textContent = "Press E or click: ride the swing \uD83C\uDFA0  \u00B7  G: give it a push \uD83D\uDCA8"; return; }
  if (/^bench\d+$/.test(v)) { promptEl.textContent = "Press E or click: sit and watch the snowfall \u2744\uFE0F\uD83E\uDE91"; return; }
  if (v === "door") { promptEl.textContent = (!doorOpen && !gardenReady()) ? "Locked: look out of the big window first 🎆" : doorOpen ? "Press E or click: close the door 🚪" : "Press E or click: open the door 🚪"; return; }
  if (v === "book") { promptEl.textContent = bookReady() ? "Press E or click: read the little book 📖" : "Locked: look at all the pictures first 🖼️"; return; }
  if (isPic(v)) { promptEl.textContent = photoReady() ? "Press E or click: look at the photo" : "Locked: read the phone message first 📱"; return; }
  promptEl.textContent = v === "tv" ? "Press E or click: turn on the TV 📺🎵" : v === "phone" ? (phoneReady() ? "Press E or click: read the message" : "Locked: play music on the TV first 📺") : v === "photo" ? (photoReady() ? "Press E or click: look at the photo" : "Locked: read the phone message first 📱") :
    v === "gift" ? (canOpenGift() ? "Press E or click: open the gift" : "Locked: read the little book first 📖") : (cakeReady() ? "Press E or click: sit and enjoy the cake 🎂" : "Locked: open the letter and the gifts first");
}
function lockPointer() { try { var r = canvas.requestPointerLock(); if (r && r.catch) r.catch(function () {}); } catch (e) {} }

function launchConfetti() {
  confettiEl.innerHTML = "";
  var cols = ["#ffd166", "#ff8fab", "#8fd3ff", "#b5f5c0", "#ffffff", "#ffb3f0"];
  for (var i = 0; i < 90; i++) {
    var s = document.createElement("i");
    s.style.left = Math.random() * 100 + "%"; s.style.width = 6 + Math.random() * 8 + "px"; s.style.height = 8 + Math.random() * 10 + "px";
    s.style.background = cols[i % 6]; s.style.animationDuration = 3 + Math.random() * 3 + "s"; s.style.animationDelay = Math.random() * 1.2 + "s";
    confettiEl.appendChild(s);
  }
}
/* ===== TV music player ===== */
// The TV uses two players so songs can crossfade into each other (manual switch or automatic next song)
var tvEls = [new Audio(), new Audio()], tvIdx = 0, audio = tvEls[0], curSong = -1, tvOpen = false, tvErr = "", volume = .7, tvWant = false;
var muted = false, mixMaster = 1, volFlashT = 0;
var mainPicked = false, mainWant = true;   // mainPicked: she confirmed the default theme (Harvey) on the TV; mainWant: false while she has paused it there
function syncVol() {
  var pct = Math.round(volume * 100);
  $("volRange").value = pct; $("volPct").textContent = muted ? "Muted" : pct + "%";
  $("muteBtn").textContent = muted || pct === 0 ? "🔇" : pct < 50 ? "🔉" : "🔊";
  var tv = panelEl.querySelector("[data-vol]"); if (tv) tv.value = pct;
}
function flashVol() { var b = $("volbox"); b.classList.add("flash"); clearTimeout(volFlashT); volFlashT = setTimeout(function () { b.classList.remove("flash"); }, 1600); }
function setVolume(v) { volume = clamp(v, 0, 1); if (volume > 0) muted = false; syncVol(); }
tvEls.forEach(function (e) { e.volume = 0; e.preload = "none"; e.xf = 1; e.xfT = 1; e.advanced = false; });
function refreshTv() { if (panelOpen && tvOpen) panelEl.innerHTML = tvHtml(); }
var playedBag = [];   // songs already played in the current random round (every song plays once before any repeats)
function markPlayed(i) { if (i >= 0 && playedBag.indexOf(i) < 0) playedBag.push(i); }
function mainSongIndex() { var r = -1; CFG.songs.some(function (x, k) { if (x.src && x.src === CFG.wakeMusic) { r = k; return true; } return false; }); return r; }
// Random next song: never the same song twice in a row, and no repeats until all the songs have been played
function nextSong(from) {
  var ok = []; CFG.songs.forEach(function (s, j) { if (s.src) ok.push(j); });
  if (!ok.length) return -1;
  if (ok.length === 1) return ok[0];
  markPlayed(from);
  var fresh = ok.filter(function (j) { return playedBag.indexOf(j) < 0 && j !== from; });
  if (!fresh.length) { playedBag = [from]; fresh = ok.filter(function (j) { return j !== from; }); }
  var n = fresh[Math.floor(Math.random() * fresh.length)];
  markPlayed(n); return n;
}
// The default theme (Harvey) is about to end: move on to a random song instead of looping it again
function mainToRandom() {
  var m = mainSongIndex(), n = nextSong(m);
  if (n < 0 || n === m) return false;
  musicMode = "custom"; tvErr = ""; tvLoad(n); tvWant = true; refreshTv();
  return true;
}
function playSong(i) {
  var s = CFG.songs[i]; if (!s || !s.src) return;
  tvErr = ""; seenTv = true;
  // The song is the same file as the default theme that is already playing: keep that one going (no restart).
  // The first click just confirms it (it keeps playing); after that the button pauses / resumes it.
  if (musicMode !== "custom" && mainOn && s.src === CFG.wakeMusic) { if (mainPicked) mainWant = !mainWant; else mainPicked = true; refreshTv(); return; }
  musicMode = "custom";
  if (curSong === i) tvWant = !tvWant; else { tvLoad(i); tvWant = true; }
  refreshTv();
}
// Load song i on the idle player. The previous song fades out while the new one fades in (crossfade).
function tvLoad(i) {
  var old = tvEls[tvIdx]; tvIdx = 1 - tvIdx; var e = tvEls[tvIdx];
  old.xfT = 0; old.advanced = true;
  e.pause(); e.src = CFG.songs[i].src; e.xf = 1; e.xfT = 1; e.advanced = false; e.pend = false;
  audio = e; TR.tv.idx = tvIdx; curSong = i; markPlayed(i);
}
// Start the next playlist song (called a few seconds before the current one ends, so the songs overlap)
function tvAdvance(from) {
  if (from !== audio || from.advanced) return;
  from.advanced = true;
  var n = nextSong(curSong);
  if (n >= 0 && tvWant) { tvLoad(n); refreshTv(); }
}
tvEls.forEach(function (e) {
  e.addEventListener("pause", refreshTv);
  e.addEventListener("ended", function () { tvAdvance(e); });
  e.addEventListener("error", function () { if (e !== audio) return; tvErr = "Couldn't load this song 😢"; curSong = -1; tvWant = false; refreshTv(); });
});
function tvHtml() {
  var custom = musicMode === "custom", cur = curSong >= 0 ? CFG.songs[curSong] : null;
  var mainSong = -1; if (!custom && mainOn && mainWant) CFG.songs.some(function (x, k) { if (x.src && x.src === CFG.wakeMusic) { mainSong = k; return true; } return false; });
  if (mainSong >= 0) cur = CFG.songs[mainSong];
  var sub = tvErr ? tvErr : (custom && tvWant && cur) || mainSong >= 0 ? "Now playing: " + cur.title + " 🎶" : "Pick a song to play 💕";
  return '<div class="wrap"><div class="card center"><div style="font-size:34px">📺</div><h2>' + CFG.tvTitle + '</h2><p>' + sub + '</p>' +
    '<div class="songs">' +
    CFG.songs.map(function (s, i) {
      var on = custom ? tvWant && i === curSong : i === mainSong;
      return '<button class="song' + (on ? ' on' : '') + '" data-song="' + i + '"' + (s.src ? '' : ' disabled') + '><span class="sn">' + (on ? '⏸' : s.src ? '▶' : '🔒') + '</span><span><b>' + s.title + '</b><small>' + (s.src ? (s.artist || '') : 'Coming soon...') + '</small></span></button>';
    }).join("") + '</div><div class="vol">🔈<input type="range" min="0" max="100" value="' + Math.round(volume * 100) + '" data-vol aria-label="Volume">🔊</div>' + CLOSE + '</div></div>';
}
panelEl.addEventListener("click", function (e) {
  var t = e.target; if (!t.closest) return;
  var sb = t.closest("[data-song]"); if (sb) { playSong(+sb.getAttribute("data-song")); return; }
});
panelEl.addEventListener("input", function (e) { var t = e.target; if (t.hasAttribute && t.hasAttribute("data-vol")) setVolume(t.value / 100); });
/* ===== Birthday song + candles ===== */
var CAKE_X = 3.2, CAKE_Z = -.8, FLAME_Y = 1.352, BLOW_INHALE = .9;
// 15 candles: 1 in the middle, a ring of 5, and an outer ring of 9
var CANDLES = (function () {
  var a = [{ dx: 0, dz: 0 }], k, an;
  for (k = 0; k < 5; k++) { an = k * 2 * Math.PI / 5 + Math.PI / 10; a.push({ dx: Math.cos(an) * .1, dz: Math.sin(an) * .1 }); }
  for (k = 0; k < 9; k++) { an = k * 2 * Math.PI / 9 + Math.PI / 9; a.push({ dx: Math.cos(an) * .2, dz: Math.sin(an) * .2 }); }
  return a;
})();
var CANDLE_COLS = [[1, .35, .6], [.3, .75, 1], [1, .82, .2], [.4, .9, .5], [.8, .5, 1]];
var blow = null, lastNow = 0, bdayAudio = null, audioCtx = null;
function onSeated() {
  if (!CFG.birthdaySong) { cakeStep = 0; setSitPrompt(); return; }
  var done = false;
  function next() { if (done) return; done = true; bdayHoldUntil = performance.now() + 900; birthdayActive = false; if (stage === "sitting" && cakeStep === -1) { cakeStep = 0; setSitPrompt(); } }
  bdayAudio = new Audio(CFG.birthdaySong); bdayAudio.volume = 0; bdayAudio.loop = false;
  TR.bday.els = [bdayAudio]; TR.bday.idx = 0; TR.bday.gain = 0; birthdayActive = true;
  bdayAudio.addEventListener("ended", next); bdayAudio.addEventListener("error", next);
  TR.bday.onFail = next; mixTick();
  setSitPrompt();
}
function flameLevel(i, now) {
  if (!candlesLit) return 0;
  if (!blow || now < blow.ex) return 1;
  var o = blow.outT[i], o1 = blow.trick[i];
  if (o1) {                                   // stubborn candle: nearly out, flickers back, then goes
    if (now >= o1 && now < o1 + .25) return .45 - .33 * (now - o1) / .25;
    if (now >= o1 + .25 && now < o1 + .7) return .12 + .88 * (now - o1 - .25) / .45;
    if (now >= o1 + .7) return now >= o ? 0 : Math.min(1 - .5 * (now - o1 - .7) / .25, (o - now) / .07);
  }
  if (now >= o) return 0;
  var r = clamp((now - blow.ex) / ((o1 || o) - blow.ex), 0, 1);
  return Math.min(1 - .55 * r * r, (o - now) / .07);
}
function cakeLightLevel(now) {
  if (cakeEaten || bites > 0 || !candlesLit) return 0;
  var t = 0; for (var i = 0; i < CANDLES.length; i++) t += flameLevel(i, now);
  return t / CANDLES.length;
}
// <0 = flames pulled toward her (inhale), >0 = pushed away from her (the blow)
function windLevel(now) {
  if (!blow) return 0;
  if (now < blow.ex) return -.35 * Math.sin(Math.PI * clamp((now - blow.t0) / BLOW_INHALE, 0, 1));
  var a = clamp((now - blow.ex) / .25, 0, 1), b = clamp((blow.end - now) / .5, 0, 1);
  return a * a * (3 - 2 * a) * b;
}
// small lean back while she breathes in, then forward while she blows
function leanAt(now) {
  var lt = now - blow.t0;
  if (lt < BLOW_INHALE) { var a = clamp(lt / BLOW_INHALE, 0, 1); return -.05 * a * a * (3 - 2 * a); }
  var b = clamp((now - blow.ex) / .35, 0, 1), c = clamp((blow.end - now) / .6, 0, 1);
  return (-.05 + .12 * b * b * (3 - 2 * b)) * c;
}
function blowSound(b) {
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    audioCtx = audioCtx || new AC(); if (audioCtx.state === "suspended") audioCtx.resume();
    var ctx = audioCtx, sr = ctx.sampleRate, t = ctx.currentTime + .02, out = ctx.createGain();
    out.gain.value = muted ? 0 : Math.min(1.4, volume / .7); out.connect(ctx.destination);
    function noise(sec) {
      var len = Math.floor(sr * sec), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), lp = 0;
      for (var i = 0; i < len; i++) { lp += (Math.random() * 2 - 1 - lp) * .35; d[i] = lp * 2.2; }
      var src = ctx.createBufferSource(); src.buffer = buf; return src;
    }
    // 1) soft breath in
    var s1 = noise(BLOW_INHALE + .1), f1 = ctx.createBiquadFilter(), g1 = ctx.createGain();
    f1.type = "bandpass"; f1.Q.value = .8; f1.frequency.setValueAtTime(350, t); f1.frequency.linearRampToValueAtTime(700, t + BLOW_INHALE);
    g1.gain.setValueAtTime(0, t); g1.gain.linearRampToValueAtTime(.1, t + BLOW_INHALE * .8); g1.gain.linearRampToValueAtTime(0, t + BLOW_INHALE);
    s1.connect(f1); f1.connect(g1); g1.connect(out); s1.start(t);
    // 2) the blow: airy whoosh with a little turbulence
    var te = t + BLOW_INHALE, dur = b.end - b.ex, s2 = noise(dur + .2), f2 = ctx.createBiquadFilter(), gT = ctx.createGain(), g2 = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    f2.type = "bandpass"; f2.Q.value = .7;
    f2.frequency.setValueAtTime(650, te); f2.frequency.linearRampToValueAtTime(1500, te + dur * .6); f2.frequency.linearRampToValueAtTime(1000, te + dur);
    g2.gain.setValueAtTime(0, te); g2.gain.linearRampToValueAtTime(.4, te + .2); g2.gain.setValueAtTime(.4, te + dur * .55); g2.gain.exponentialRampToValueAtTime(.001, te + dur);
    gT.gain.value = .8; lfo.frequency.value = 7; lg.gain.value = .2; lfo.connect(lg); lg.connect(gT.gain);
    s2.connect(f2); f2.connect(gT); gT.connect(g2); g2.connect(out); s2.start(te); lfo.start(te); lfo.stop(te + dur + .2);
    // 3) a tiny "psst" as each flame goes out
    for (var i = 0; i < b.outT.length; i++) {
      var tt = t + (b.outT[i] - b.t0), sp = noise(.12), hp = ctx.createBiquadFilter(), gp = ctx.createGain();
      hp.type = "highpass"; hp.frequency.value = 2500; gp.gain.setValueAtTime(.04, tt); gp.gain.exponentialRampToValueAtTime(.001, tt + .1);
      sp.connect(hp); hp.connect(gp); gp.connect(out); sp.start(tt);
    }
  } catch (e) {}
}
function startBlow() {
  var t0 = lastNow, ex = t0 + BLOW_INHALE, R = .2, outT = [], trick = [], end = 0;
  for (var i = 0; i < CANDLES.length; i++) {
    var j = Math.sin(i * 12.9898) * 43758.5453; j -= Math.floor(j);
    // nearest to her first, farthest last, with a little randomness
    var d = clamp(((CANDLES[i].dx + R) / (2 * R)) * .75 + (Math.abs(CANDLES[i].dz) / R) * .25, 0, 1);
    var o = ex + .2 + d * .8 + j * .25;
    trick[i] = 0;
    if (i % 6 === 4) { trick[i] = o; o += .95; }   // two stubborn candles
    outT.push(o); end = Math.max(end, o);
  }
  blow = { t0: t0, ex: ex, outT: outT, trick: trick, end: end + .6, finished: false };
  cakeStep = .5; setSitPrompt(); blowSound(blow);
}
function finishBlow() {
  blow.finished = true; candlesLit = false; cakeStep = 1; player.x = SEAT.x;
  launchConfetti(); setSitPrompt();
}
function updateBlow(now) { lastNow = now; if (blow && !blow.finished && now >= blow.end) finishBlow(); }
var CLOSE = '<button class="btn" data-close>Back to the cottage</button>';
function openPanel(id) {
  if (id === "gift" && !canOpenGift()) return;
  if (id === "phone" && !phoneReady()) return;
  if (id === "photo" && !photoReady()) return;
  if (id === "book" && !bookReady()) return;
  if (isPic(id) && !photoReady()) return;
  if (document.pointerLockElement) document.exitPointerLock();
  panelOpen = true; keys = {}; setFocus(null);
  var html = "";
  if (id === "phone") {
    seenPhone = true; phoneOpen = true;
    html = '<div class="phoneRow"><div class="phone"><div class="ptop"><div class="avatar">♥</div><div><b>' + CFG.phoneName + '</b><small>online</small></div></div><div class="chat">' +
      CFG.phoneMessages.map(function (m, i) { return '<div class="bubble" style="animation-delay:' + (0.3 + i).toFixed(1) + 's">' + m + "</div>"; }).join("") + "</div></div>" + CLOSE + "</div>";
  } else if (id === "photo") {
    seenPhoto = true;
    html = '<div class="picRow"><div class="polaroid"' + (CFG.photoCaption ? '' : ' style="padding-bottom:14px"') + '><div class="pimg"><img alt="Aya" src="' + (photoLoaded ? CFG.photo : placeholderURL) + '"><div class="ptxt">' + CFG.photoText.replace(/\n/g, "<br>") + '</div></div>' + (CFG.photoCaption ? '<span>' + CFG.photoCaption + '</span>' : '') + '</div>' + CLOSE + '</div>';
  } else if (isPic(id)) {
    var pp = CFG.pics[+id.slice(3)]; seenPics[+id.slice(3)] = true;
    html = '<div class="picRow"><div class="polaroid ' + (PIC_SPOTS[+id.slice(3)].h > PIC_SPOTS[+id.slice(3)].w ? 'tall' : 'wide') + '" style="padding-bottom:14px"><div class="pimg"><img alt="" style="--ar:' + (PIC_SPOTS[+id.slice(3)].w / PIC_SPOTS[+id.slice(3)].h).toFixed(3) + '" src="' + pp.img + '"><div class="ptxt">' + pp.text.replace(/\n/g, "<br>") + '</div></div></div>' + CLOSE + '</div>';
  } else if (id === "book") {
    html = bookHtml(); setTimeout(bookInit, 0);
  } else if (id === "gift") {
    html = giftHtml("menu"); launchConfetti(); giftStarted = true;
  } else if (id === "tv") {
    tvOpen = true; html = tvHtml();
  } else if (id === "snowman") {
    html = snowPanelHtml();
  } else if (id === "morning") {
    html = '<div class="wrap"><div class="card center"><div style="font-size:44px">🌅</div><h1 style="font-size:clamp(26px,5.4vw,42px);margin-top:6px">' + CFG.morningTitle + '</h1><p style="font-size:19px;line-height:1.6;margin-top:16px">' + CFG.morningText.replace(/\n/g, "<br>") + '</p><button class="btn" data-close>' + CFG.morningBtn + '</button></div></div>'; launchConfetti();
  } else {
    html = '<div class="wrap"><div class="card center"><h2>' + CFG.finaleTitle + '</h2><p>' + CFG.finaleText + '</p>' + CLOSE + '</div></div>'; launchConfetti();
  }
  panelEl.innerHTML = html; panelEl.classList.remove("hidden"); hudEl.classList.add("hidden"); crossEl.classList.add("hidden");
  panelEl.dataset.fit = (id === "phone" || id === "snowman" || id === "gift" || id === "tv") ? "1" : ""; fitPanel(); setTimeout(fitPanel, 60); setTimeout(fitPanel, 400);
}
/* the phone message, snowman and gift panels always fits the screen (shrinks when needed, never grows) and starts at the top */
function fitPanel() {
  var root = panelEl.firstElementChild; if (!root) return;
  var on = panelEl.dataset.fit === "1" && !panelEl.querySelector(".letter") && !panelEl.classList.contains("hidden");
  panelEl.classList.toggle("phoneP", on);
  var ph = root.querySelector(".phone");
  root.style.transform = ""; root.style.marginTop = ""; root.style.marginBottom = ""; if (ph) ph.style.minHeight = "";
  if (!on) return;
  panelEl.scrollTop = 0;
  var cs = getComputedStyle(panelEl), mob = !!window.__PHONE;
  var availH = panelEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), availW = panelEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  if (ph && mob) ph.style.minHeight = availH + "px";   // on a phone the message is a real phone: exactly as tall as the screen
  var h = root.offsetHeight, w = root.offsetWidth; if (!(h > 0 && w > 0)) return;
  var s = Math.max(.55, Math.min(availH / h, availW / w, (mob && !ph) ? 1.35 : 1));   // shrinks to fit; on a phone small panels also grow a little to use the screen
  if (s > 1) s = 1 + (s - 1) * .9;
  var vis = h * s, mt = (vis - h) / 2 + Math.max(0, (availH - vis) / 2), mb = (vis - h) / 2;   // centred on the screen
  if (s !== 1) { root.style.transformOrigin = "center center"; root.style.transform = "scale(" + s.toFixed(3) + ")"; }
  if (s !== 1 || mt > 0) { root.style.marginTop = mt + "px"; root.style.marginBottom = mb + "px"; }
}
var fitQueued = false;
function fitSoon() { if (fitQueued) return; fitQueued = true; requestAnimationFrame(function () { fitQueued = false; fitPanel(); }); }
window.addEventListener("resize", fitSoon);
if (window.MutationObserver) new MutationObserver(function () { if (panelEl.dataset.fit === "1") fitSoon(); }).observe(panelEl, { childList: true, subtree: true, characterData: true });

/* ===== The storybook (mission between the pictures and the gift): a real open book, page by page ===== */
var BOOK = [
  { t: "There was a time when my world was very dark. 🌑 I was tired, I was lost, and I truly believed nothing would ever go right for me. 🥀" },
  { t: "And then, from a screen far away, there was you. 💻✨ I didn’t know it yet, but that was the day my life began to change. 🌙💫" },
  { t: "You listened when no one else did. 🎧 When I couldn’t hold on to myself, you held my hand. 🤝 You never let go. 🫂💞" },
  { t: "You showed me a light I didn’t know existed. 🌅 You taught me what love is, and how to care. 💡💗" },
  { t: "Because of you, I became a better person. 🌷 You built something good inside me, and now I want a future, and I want it with you. 🏡💍" },
  { t: "I want to give you the world. 🌍 I want to make you smile the way you made me smile. 😊 You are the best thing that ever happened to me, Aya. Happy birthday, my love. 💖🎂" }
];
var BKGLOW = ["rgba(70,90,170,.30)", "rgba(90,100,190,.30)", "rgba(150,105,175,.32)", "rgba(235,125,145,.34)", "rgba(255,165,140,.36)", "rgba(255,214,140,.46)"];
function bkNarrow() { return !!(window.matchMedia && window.matchMedia("(max-width:700px)").matches); }
function bkWords(t, anim) { return t.split(" ").map(function (w, i) { return anim ? '<span class="bk-w" style="animation-delay:' + (.55 + i * .09).toFixed(2) + 's">' + w + '</span>' : '<span>' + w + '</span>'; }).join(" "); }
function bkPage(i, anim, left) {
  if (i < 0) return '<div class="bk-pgin bk-ded"><div class="bk-orn">💞</div><div class="bk-dt">Our Story</div><div class="bk-ds">for Aya, with all my love</div><div class="bk-orn" style="font-size:18px;letter-spacing:.4em;margin-top:10px">· · ·</div></div>';
  return '<div class="bk-pgin"><div class="bk-head">Our Story</div><p class="bk-text' + (left ? ' read' : '') + '">' + bkWords(BOOK[i].t, anim) + '</p>' + (i === BOOK.length - 1 && !left ? '<div style="text-align:center;margin-bottom:6px"><span class="bk-beat">💖</span></div>' : '') + '<div class="bk-folio">' + (i + 1) + '</div></div>';
}
function bookHtml() {
  return '<div class="bk-wrap"><div id="bkGlow"></div><div id="bkHearts"></div><div id="bkFront"></div><button class="bk-x" data-close aria-label="Close">✕</button>' +
    '<div class="book" id="bk"><div class="bk-cover"><div class="bk-spread"><div class="bk-pg bk-L" id="bkL"></div><div class="bk-pg bk-R" id="bkR"></div><div class="bk-gut"></div>' +
    '<div class="bk-leaf" id="bkLeaf"><div class="bk-face bk-front" id="bkF"></div><div class="bk-face bk-back" id="bkB"></div></div></div><div class="bk-curl" id="bkCurl"></div></div><div class="bk-ribbon"></div></div>' +
    '<div class="bk-nav"><button class="btn" data-bk="prev" aria-label="Previous page">‹</button><div class="bk-dots" id="bkDots"></div><button class="btn" data-bk="next" aria-label="Next page">›</button></div><div id="bkEnd"></div><div class="bk-hint">Click the page to turn it 💕</div></div>';
}
function heartAt(x, y, n) {
  var box = $("bkFront"); if (!box) return; var em = ["💖", "💕", "💗", "💞", "❤️", "✨"];
  for (var i = 0; i < n; i++) {
    var sp = document.createElement("span"); sp.className = "bkp"; sp.textContent = em[i % em.length]; sp.style.left = x + "px"; sp.style.top = y + "px"; sp.style.fontSize = (16 + Math.random() * 18) + "px";
    sp.style.setProperty("--dx", ((Math.random() - .5) * 220).toFixed(0) + "px"); sp.style.setProperty("--dy", (-40 - Math.random() * 160).toFixed(0) + "px"); box.appendChild(sp);
    (function (nd) { setTimeout(function () { if (nd.parentNode) nd.parentNode.removeChild(nd); }, 1300); })(sp);
  }
}
function heartFloat() {
  var box = $("bkHearts"); if (!box) return;
  var em = bookPage === 0 ? ["🤍"] : bookPage < 3 ? ["💗", "🤍", "💕"] : ["💖", "💕", "💗", "💞", "❤️", "🌷", "✨"];
  var n = bookPage < 3 ? 1 : 2;
  for (var i = 0; i < n; i++) {
    var sp = document.createElement("span"); sp.className = "bkh"; sp.textContent = em[Math.floor(Math.random() * em.length)];
    sp.style.left = (Math.random() * 100) + "%"; sp.style.top = "100%"; sp.style.fontSize = (16 + Math.random() * 26) + "px";
    sp.style.setProperty("--sx", ((Math.random() - .5) * 120).toFixed(0) + "px"); sp.style.animationDuration = (5 + Math.random() * 4) + "s"; if (bookPage === 0) sp.style.opacity = .5; box.appendChild(sp);
    (function (nd, ms) { setTimeout(function () { if (nd.parentNode) nd.parentNode.removeChild(nd); }, ms); })(sp, 9500);
  }
}
function bkAfter() {   // dots, buttons, the mood of the light, and the ending
  var last = bookPage === BOOK.length - 1;
  $("bkDots").innerHTML = BOOK.map(function (q, i) { return '<i' + (i === bookPage ? ' class="on"' : '') + '></i>'; }).join("");
  panelEl.querySelector('[data-bk="prev"]').disabled = bookPage === 0; panelEl.querySelector('[data-bk="next"]').disabled = last;
  $("bkGlow").style.background = "radial-gradient(ellipse at 50% 55%," + BKGLOW[bookPage] + ",rgba(0,0,0,0) 72%)";
  $("bkCurl").style.display = last ? "none" : "block";
  if (last) {
    seenBook = true; $("bkEnd").innerHTML = '<button class="btn" style="margin-top:0" data-close>Back to the cottage 💖</button>';
    setTimeout(function () { if (!bookOpen || bookPage !== BOOK.length - 1) return; launchConfetti(); var r = $("bkR").getBoundingClientRect(); heartAt(r.left + r.width / 2, r.top + r.height / 3, 30); }, 1400);
  } else $("bkEnd").innerHTML = "";
}
function bkSet() { $("bkL").innerHTML = bkPage(bookPage - 1, false, true); $("bkR").innerHTML = bkPage(bookPage, true, false); bkAfter(); }
function bookGo(d) {
  if (bookBusy || !bookOpen) return; var n = clamp(bookPage + d, 0, BOOK.length - 1); if (n === bookPage) return;
  if (reduced || bkNarrow()) {
    bookPage = n; bkSet(); var R = $("bkR"); R.classList.remove("fade"); void R.offsetWidth; R.classList.add("fade"); return;
  }
  bookBusy = true; var leaf = $("bkLeaf"), F = $("bkF"), B = $("bkB"), L = $("bkL"), R2 = $("bkR");
  function spin(from, to, done) {
    leaf.style.transition = "none"; leaf.style.transform = "rotateY(" + from + "deg)"; leaf.style.display = "block"; void leaf.offsetWidth;
    leaf.style.transition = "transform 1s cubic-bezier(.45,.05,.25,1)"; leaf.style.transform = "rotateY(" + to + "deg)";
    setTimeout(function () { leaf.style.display = "none"; done(); bookBusy = false; bkAfter(); }, 1020);
  }
  if (d > 0) {   // the right page lifts, turns over the spine and lands on the left
    F.innerHTML = bkPage(bookPage, false, false); B.innerHTML = bkPage(bookPage, false, true); bookPage = n; R2.innerHTML = bkPage(n, true, false);
    spin(0, -180, function () { L.innerHTML = bkPage(n - 1, false, true); });
  } else {   // the left page turns back onto the right
    B.innerHTML = bkPage(n, false, true); F.innerHTML = bkPage(n, false, false); L.innerHTML = bkPage(n - 1, false, true); bookPage = n;
    spin(-180, 0, function () { R2.innerHTML = bkPage(n, false, false); });
  }
}
function bookInit() { bookOpen = true; bookPage = 0; bookBusy = false; bkSet(); clearInterval(bookTimer); bookTimer = setInterval(heartFloat, 650); }
panelEl.addEventListener("click", function (e) {
  if (!bookOpen) return; var t = e.target, a = t.closest ? t.closest("[data-bk]") : null;
  if (a) { bookGo(a.getAttribute("data-bk") === "prev" ? -1 : 1); return; }
  if (t.closest && t.closest("#bk")) {
    var Lr = $("bkL").getBoundingClientRect();
    if (!bkNarrow() && e.clientX < Lr.right) bookGo(-1); else if (bookPage < BOOK.length - 1) bookGo(1); else heartAt(e.clientX, e.clientY, 10);
  }
});
window.addEventListener("keydown", function (e) {
  if (!bookOpen) return; var k = e.key;
  if (k === "ArrowRight" || k === "ArrowDown" || k === " " || k === "PageDown") { e.preventDefault(); if (!e.repeat) bookGo(1); }
  else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") { e.preventDefault(); if (!e.repeat) bookGo(-1); }
}, true);
/* ===== Sitting in the armchair to read the book ===== */
function startBookSit() {
  if (stage !== "playing" || !bookReady()) return;
  var d = ((Math.PI - player.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  readYaw = player.yaw + d; readOutAnim = null;
  readAnim = { t: 0, x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
  stage = "reading"; keys = {}; jumpH = 0; jumpV = 0; cancelCharge(); setFocus(null);
  crossEl.classList.add("hidden"); promptEl.classList.add("hidden"); promptEl.classList.remove("big");
}
function startReadOut() {
  var tx = -1.5, tz = -1.7; if (hits(tx, tz)) { tx = -1.0; tz = -1.75; if (hits(tx, tz)) { tx = -2.1; tz = -1.75; } }
  readOutAnim = { t: 0, x: player.x, y: player.y, z: player.z, tx: tx, tz: tz, p: player.pitch }; crossEl.classList.add("hidden");
}
function readUpdate(dt, tm) {
  var A = readAnim, B = readOutAnim;
  if (A) {   // walk to the chair, turn, lower herself down and look at the book
    A.t = Math.min(1, A.t + dt / 1.9); var e = A.t * A.t * (3 - 2 * A.t), u = clamp((A.t - .4) / .6, 0, 1), ee = u * u * (3 - 2 * u);
    player.x = A.x + (READ.x - A.x) * e; player.z = A.z + (READ.z - A.z) * e;
    player.y = A.y + (READ.y - A.y) * ee + .05 * Math.sin(Math.PI * ee) - Math.sin(tm * 9) * .012 * (1 - ee) * (1 - A.t);
    player.yaw = A.yaw + (readYaw - A.yaw) * e; player.pitch = A.pitch + (READ.pitch - A.pitch) * ee;
    if (A.t >= 1) { readAnim = null; player.x = READ.x; player.z = READ.z; openPanel("book"); }
  } else if (B) {   // stand up and step away from the chair
    B.t = Math.min(1, B.t + dt / 1.2); var e2 = B.t * B.t * (3 - 2 * B.t), rise = clamp(B.t / .6, 0, 1), er = rise * rise * (3 - 2 * rise), wk = clamp((B.t - .3) / .7, 0, 1), ew = wk * wk * (3 - 2 * wk);
    player.x = B.x + (B.tx - B.x) * ew; player.z = B.z + (B.tz - B.z) * ew; player.y = B.y + (1.58 - B.y) * er; player.pitch = B.p * (1 - e2); player.yaw = readYaw;
    if (B.t >= 1) { readOutAnim = null; stage = "playing"; player.y = 1.58; player.pitch = 0; crossEl.classList.remove("hidden"); updateHud(); lockPointer(); }
  } else player.y = READ.y + Math.sin(tm * 1.1) * .006;   // gentle breathing while she reads
}
function closePanel() {
  if (!panelOpen) return;
  var bookWasOpen = bookOpen; phoneOpen = false; bookOpen = false; clearInterval(bookTimer);
  var wasReading = stage === "reading" && bookWasOpen;
  tvOpen = false; panelOpen = false; panelEl.dataset.fit = ""; panelEl.classList.add("hidden"); panelEl.innerHTML = ""; confettiEl.innerHTML = "";
  hudEl.classList.remove("hidden"); crossEl.classList.remove("hidden"); updateHud();
  if (wasReading) startReadOut();
  if (stage === "sitting") { if (cakeStep === 3) cakeStep = 2; crossEl.classList.add("hidden"); setSitPrompt(); }
  lockPointer();
  if (cineNext) { var cn = cineNext; cineNext = null; startCine(cn); }   // a cinematic scene follows this panel
}
panelEl.addEventListener("click", function (e) {
  var t = e.target; if (!t.hasAttribute) return;
  if (t.hasAttribute("data-close")) closePanel();
  else if (t.hasAttribute("data-view")) { panelEl.innerHTML = giftHtml(t.getAttribute("data-view")); initScratch(); fitPanel(); setTimeout(fitPanel, 60); }
});
var scratchDone = {};   // cards she has already scratched (remembered while the game stays open)
function prepCard(card) {
  var cv = card.querySelector("canvas.scratch"); if (!cv || cv.getAttribute("data-ready")) return;
  cv.setAttribute("data-ready", "1");
  var idx = +card.getAttribute("data-i"); if (scratchDone[idx]) { cv.classList.add("gone"); return; }
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  var W = Math.max(60, card.clientWidth), H = Math.max(60, card.clientHeight);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  var ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
  var g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#c9ccd6"); g.addColorStop(.35, "#f4f5f9"); g.addColorStop(.6, "#b9bdc9"); g.addColorStop(1, "#e3e5ee");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = .18; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  for (var k = -H; k < W; k += 14) { ctx.beginPath(); ctx.moveTo(k, H); ctx.lineTo(k + H, 0); ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.fillStyle = "#6b6f80"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = '600 22px "Fredoka", sans-serif'; ctx.fillText("✨ Scratch here ✨", W / 2, H / 2);
  ctx.globalCompositeOperation = "destination-out";
  var down = false, last = null, moves = 0, done = false;
  function pos(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; }
  function dot(a, b) { ctx.lineWidth = 38; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  function check() {
    if (done) return;
    var d = ctx.getImageData(0, 0, cv.width, cv.height).data, clear = 0, total = 0;
    for (var i = 3; i < d.length; i += 64) { total++; if (d[i] < 40) clear++; }
    if (clear / total > .5) { done = true; scratchDone[idx] = true; cv.classList.add("gone"); try { launchConfetti(); } catch (x) {} }
  }
  cv.addEventListener("pointerdown", function (e) { if (done) return; down = true; last = pos(e); dot(last, last); try { cv.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); });
  cv.addEventListener("pointermove", function (e) { if (!down || done) return; var p = pos(e); dot(last, p); last = p; if (++moves % 10 === 0) check(); e.preventDefault(); });
  function up() { if (!down) return; down = false; check(); }
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
}
function cardIndex(cards) { for (var i = 0; i < cards.length; i++) if (cards[i].classList.contains("cur")) return i; return 0; }
function updateCardNav() {
  var cards = panelEl.querySelectorAll(".scard"), t = document.getElementById("snavTxt"); if (!cards.length || !t) return;
  var i = cardIndex(cards), nb = panelEl.querySelectorAll("[data-card]");
  t.textContent = (i + 1) + " / " + cards.length;
  nb[0].disabled = i === 0; nb[1].disabled = i === cards.length - 1;
}
function initScratch() { var cur = panelEl.querySelector(".scard.cur"); if (cur) { prepCard(cur); updateCardNav(); } }
panelEl.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-card]"); if (!b || b.disabled) return;
  var cards = panelEl.querySelectorAll(".scard"), i = cardIndex(cards), n = Math.max(0, Math.min(cards.length - 1, i + (+b.getAttribute("data-card"))));
  if (n === i) return;
  cards[i].classList.remove("cur"); cards[n].classList.add("cur"); prepCard(cards[n]); updateCardNav();
});
panelEl.addEventListener("click", function (e) {
  var n = e.target.closest && e.target.closest("[data-note]"); if (!n) return;
  var m = CFG.memories[+n.getAttribute("data-note")], r = document.getElementById("memReader"); if (!m || !r) return;
  panelEl.querySelectorAll(".note").forEach(function (x) { x.classList.remove("sel"); });
  n.classList.add("sel", "seen");
  r.innerHTML = "<h3>" + m.icon + " " + m.title + "</h3><p>" + m.text + "</p>";
  r.style.animation = "none"; void r.offsetWidth; r.style.animation = "";
});
$("startBtn").addEventListener("click", function () { $("intro").classList.add("hidden"); $("tutorial").classList.remove("hidden"); });
/* ===== Wake-up intro: Aya wakes up in bed, opens her eyes, sits up, gets out of bed ===== */
var wake = null, WAKE_T = 11.4, WAKE_END = { x: 1.15, z: 3.05, yaw: -1.15 }, WAKE_ZC = 3.1;
function wkSm(u) { return u * u * (3 - 2 * u); }
function wkKey(t, k) {
  if (t <= k[0][0]) return k[0][1];
  for (var i = 1; i < k.length; i++) if (t <= k[i][0]) { var a = k[i - 1], c = k[i], u = (t - a[0]) / (c[0] - a[0]); return a[1] + (c[1] - a[1]) * wkSm(u); }
  return k[k.length - 1][1];
}
function setLids(op) {   // an almond-shaped eye opening: widest in the middle, pointed corners at the sides
  op = clamp(op, 0, 1); var L = 8 - 105 * op * op, R = 100 - L, h = 120 * op, w = R - L, c1 = L + w * .2, c2 = L + w * .8;
  $("lidP").setAttribute("d", "M-20 -20H120V120H-20Z M" + L.toFixed(2) + " 50C" + c1.toFixed(2) + " " + (50 - h).toFixed(2) + " " + c2.toFixed(2) + " " + (50 - h).toFixed(2) + " " + R.toFixed(2) + " 50C" + c2.toFixed(2) + " " + (50 + h).toFixed(2) + " " + c1.toFixed(2) + " " + (50 + h).toFixed(2) + " " + L.toFixed(2) + " 50Z");
}
function startWake() {
  if (reduced) { endWake(); return; }
  stage = "waking"; wake = { t: 0 }; keys = {};
  hudEl.classList.add("hidden"); crossEl.classList.add("hidden");
  $("lids").classList.remove("hidden"); $("wakeSkip").classList.remove("hidden");
  setLids(0); canvas.style.filter = "blur(14px)";
  player.x = 3.62; player.y = .8; player.z = WAKE_ZC; player.yaw = -Math.PI / 2; player.pitch = 1.2;
}
function endWake() {
  wake = null; stage = "playing"; keys = {};
  player.x = WAKE_END.x; player.z = WAKE_END.z; player.y = 1.58; player.yaw = WAKE_END.yaw; player.pitch = 0;
  $("lids").classList.add("hidden"); $("wakeSkip").classList.add("hidden"); canvas.style.filter = "";
  hudEl.classList.remove("hidden"); crossEl.classList.remove("hidden"); updateHud(); cineNext = "fire"; openPanel("morning");
}
function wakeUpdate(dt) {
  wake.t += dt; var t = wake.t;
  if (t >= WAKE_T) { endWake(); return; }
  // eyes: slow open, blink, half open, blink again, fully open
  var op = wkKey(t, [[0, 0], [1.2, 0], [2.3, .4], [2.7, .04], [3.1, .04], [4.0, .75], [4.35, .12], [4.7, .12], [5.6, 1]]);
  setLids(op);
  var bl = 14 * (1 - wkSm(clamp((t - 1.2) / 5.2, 0, 1)));
  canvas.style.filter = bl > .3 ? "blur(" + bl.toFixed(1) + "px)" : "";
  // camera: lying looking at the ceiling -> looks around -> sits up -> stands -> walks away from the bed
  var walk = wkSm(clamp((t - 9.4) / .6, 0, 1)), settle = 1 - wkSm(clamp((t - 10.6) / .8, 0, 1));
  player.x = wkKey(t, [[0, 3.62], [6.6, 3.58], [8.4, 3.3], [9.4, 2.2], [WAKE_T, WAKE_END.x]]);
  player.z = wkKey(t, [[0, WAKE_ZC], [8.4, WAKE_ZC], [9.4, 3.05], [WAKE_T, WAKE_END.z]]);
  player.y = wkKey(t, [[0, .8], [6.6, .82], [8.4, 1.28], [9.4, 1.52], [WAKE_T, 1.58]]) + Math.sin(t * 1.7) * .006 * (1 - walk) + Math.sin(t * 7) * .022 * walk * settle;
  player.yaw = wkKey(t, [[0, -1.5708], [2.8, -1.5708], [3.8, -1.25], [4.8, -1.85], [5.8, -1.5708], [8.4, -1.5708], [9.4, -1.3], [WAKE_T, WAKE_END.yaw]]);
  player.pitch = wkKey(t, [[0, 1.2], [5.0, 1.05], [6.4, .1], [8.4, -.12], [9.4, -.04], [WAKE_T, 0]]);
}
/* ===== Music mixer: every song fades in at its start and out at its end, and the scenes crossfade into each other ===== */
var musicMode = null;          // null = not chosen yet (the main theme plays), "custom" = the song she picked on the TV
var mainOn = false, phoneOpen = false, giftStarted = false, birthdayActive = false, bdayHoldUntil = 0, mixLast = performance.now();
function mkTr(key, loop, vol, inS, outS, upS, downS) { return { key: key, loop: loop, vol: vol, inS: inS, outS: outS, upS: upS, downS: downS, els: null, idx: 0, gain: 0, want: 0, restart: false, onFail: null }; }
var TR = {
  main: mkTr("wakeMusic", true, .6, 3, 3, 3, 3),         // default main theme: plays through the whole game
  bday: mkTr(null, false, 1, 1.2, .05, 1.5, 1),          // birthday song at the cake
  tv: mkTr(null, false, .7, 2, 3, 1.5, 1.5)              // the song she picks from the TV playlist
};
TR.tv.els = tvEls;
TR.tv.onFail = function (e, err) { if (e !== audio || (err && err.name === "AbortError")) return; tvErr = "Couldn't play this song 😢"; tvWant = false; refreshTv(); };
function mixTargets() {
  var bd = birthdayActive || performance.now() < bdayHoldUntil;   // stay quiet until the song (and the final kiss) is completely over
  var custom = musicMode === "custom";
  var DUCK = .03;   // how loud the background music stays behind the birthday song
  TR.main.want = mainOn && !custom && mainWant ? (bd ? DUCK : 1) : 0;
  TR.tv.want = custom && tvWant && curSong >= 0 ? (bd ? DUCK : 1) : 0;
  TR.bday.want = birthdayActive ? 1 : 0;
}
function trCreate(t) {
  t.els = []; t.idx = 0;
  for (var i = 0; i < (t.loop ? 2 : 1); i++) { var e = new Audio(CFG[t.key]); e.volume = 0; e.loop = false; e.preload = "auto"; t.els.push(e); }
}
function trPlay(t, e) {
  if (e.pend) return; e.pend = true;
  var pr = e.play();
  if (pr && pr.then) pr.then(function () { e.pend = false; }, function (err) { e.pend = false; if (t.onFail) t.onFail(e, err); }); else e.pend = false;
}
function mixTick() {
  if (paused) return;
  var now = performance.now(), dt = Math.min(.25, (now - mixLast) / 1000), master; mixLast = now;
  mixMaster += clamp((muted ? 0 : volume / .7) - mixMaster, -dt * 2.5, dt * 2.5); master = mixMaster;   // smooth mute / volume changes
  mixTargets();
  Object.keys(TR).forEach(function (n) {
    var t = TR[n];
    if (!t.els && t.want > 0 && t.key && CFG[t.key]) trCreate(t);
    if (!t.els || !t.els.length) return;
    if (t.want > t.gain) t.gain = Math.min(t.want, t.gain + dt / t.upS); else if (t.want < t.gain) t.gain = Math.max(t.want, t.gain - dt / (t.want > 0 && n !== "bday" ? 1 : t.downS));
    t.els.forEach(function (e) {
      var d = e.duration, env = clamp(e.currentTime / t.inS, 0, 1);                                  // fade in at the start (also while the length is still unknown)
      if (d && isFinite(d) && d > 0) env = Math.min(env, clamp((d - e.currentTime) / t.outS, 0, 1));   // fade out at the end
      if (e.xfT !== undefined) e.xf += clamp(e.xfT - e.xf, -dt / 2, dt / 2);                             // crossfade between TV songs
      var xf = e.xf === undefined ? 1 : e.xf;
      e.volume = clamp(t.gain * t.vol * master * env * xf, 0, 1);
      if (n === "tv" && e !== audio && xf <= .003 && !e.paused) e.pause();
    });
    if (n === "tv" && t.want > 0 && !audio.paused && !audio.advanced && audio.duration && isFinite(audio.duration) && audio.duration - audio.currentTime < t.outS) tvAdvance(audio);
    var cur = t.els[t.idx];
    if (t.want > 0) {
      var finished = cur.ended && !t.loop && (n === "tv" || t.gain > .02);
      if (cur.paused && !finished) { if (t.restart && t.gain < .02 && !cur.pend) cur.currentTime = 0; trPlay(t, cur); }
      if (n === "main" && !cur.paused && cur.duration && isFinite(cur.duration) && cur.duration - cur.currentTime < t.outS && mainToRandom()) return;   // Harvey ends -> random song (crossfade)
      if (t.loop && !cur.paused) {       // looping song (only used if there is no other song to switch to): crossfade into a second copy
        var oth = t.els[1 - t.idx], d2 = cur.duration;
        if (oth.paused && !oth.pend && d2 && isFinite(d2) && d2 - cur.currentTime < t.outS) { oth.currentTime = 0; trPlay(t, oth); t.idx = 1 - t.idx; }
      }
    } else if (t.gain <= .003) t.els.forEach(function (e) { if (!e.paused) e.pause(); });
  });
}
setInterval(mixTick, 50);
function startWakeMusic() { mainOn = true; mixTick(); }
function isPlaying() {
  return (musicMode !== null || mainPicked) && ["main", "tv"].some(function (n) { var t = TR[n]; return t.els && t.want > 0 && t.gain > .05; });
}
$("enterBtn").addEventListener("click", function () {
  $("tutorial").classList.add("hidden"); $("volbox").classList.remove("hidden"); lockPointer(); startWakeMusic(); startWake();
});
document.addEventListener("pointerlockchange", function () { locked = document.pointerLockElement === canvas; if (stage === "playing") updateHud(); });
document.addEventListener("mousemove", function (e) {
  if (stage === "swing" && locked && !panelOpen && !swingRide) { player.yaw = clamp(player.yaw + e.movementX * .0022, swingYawT - 1.3, swingYawT + 1.3); swingLook = clamp(swingLook - e.movementY * .0017, -.5, .8); return; }
  if (stage === "bench" && locked && !panelOpen && !benchAnim) { player.yaw = clamp(player.yaw + e.movementX * .0022, benchYaw - 1.3, benchYaw + 1.3); player.pitch = clamp(player.pitch - e.movementY * .0017, -.4, .95); return; }
  if (!locked || panelOpen || sitAnim || skyAnim || (stage !== "playing" && stage !== "sitting" && stage !== "sky")) return;
  player.yaw += e.movementX * .0022; player.pitch = clamp(player.pitch - e.movementY * .0017, -1.5, .65);   // can look almost straight down
  if (stage === "sitting") player.yaw = clamp(player.yaw, sitYaw - 1.1, sitYaw + 1.1);
  if (stage === "sky") { player.yaw = clamp(player.yaw, sky.yaw - 1.1, sky.yaw + 1.1); player.pitch = clamp(player.pitch, -.2, .65); }
});
canvas.addEventListener("click", function () {
  if (panelOpen) return;
  if (stage === "swing") { if (!locked) lockPointer(); return; }
  if (stage === "bench") { if (!locked) lockPointer(); return; }
  if (stage === "sitting") { if (!locked) lockPointer(); sitAction(); return; }
  if (stage === "sky") { if (!locked) lockPointer(); if (skyDone) skyExit(); return; }
  if (stage === "cine") { if (cine && cine.t > .8) endCine(); return; }
  if (stage !== "playing") return;
  if (focus) { activate(focus); return; }
  if (!locked) { lockPointer(); return; }
});
window.addEventListener("keydown", function (e) {
  var k = e.key.toLowerCase();
  if (panelOpen) { if (k === "e" || (k === "enter" && !(e.target && /^(BUTTON|INPUT)$/.test(e.target.tagName)))) closePanel(); return; }
  if (finaleOn) { e.preventDefault(); if (k === "e" && finaleReady && !e.repeat) endFinale(); return; }
  if (stage === "swing") {
    if ((k === "e" || k === " ") && !e.repeat) { e.preventDefault(); dismountSwing(); }
    else if (k === "w" || k === "arrowup") { swingK.pump = true; e.preventDefault(); }
    else if (k === "s" || k === "arrowdown") { swingK.brake = true; e.preventDefault(); }
    return;
  }
  if (stage === "bench") { if ((k === "e" || k === " ") && !e.repeat) { e.preventDefault(); if (victoryBench) return; if (benchAnim) benchAnim.t = 1; else standUp(); } return; }
  if (stage === "sitting") { if (k === " ") { e.preventDefault(); if (!e.repeat) skipSitIntro(); } else if (k === "e") sitAction(); return; }
  if (stage === "sky") { if (k === " ") { e.preventDefault(); if (!e.repeat) skyExit(); } else if (k === "e" && skyDone) skyExit(); return; }
  if (stage === "reading") { if (k === " ") { e.preventDefault(); if (readAnim) readAnim.t = 1; else if (readOutAnim) readOutAnim.t = 1; } return; }
  if (stage === "cine") { if (k === " " || k === "enter" || k === "e") { e.preventDefault(); if (!e.repeat && cine && cine.t > .6) endCine(); } return; }
  if (stage === "waking") { if (k === " " || k === "enter" || k === "e") { e.preventDefault(); endWake(); } return; }
  if (stage !== "playing") return;
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift", " "].indexOf(k) >= 0) { keys[k] = true; e.preventDefault(); }
  if (k === "e" && focus) activate(focus);
  if (k === "g" && !e.repeat && focus === "swing") pushSwing();
  if (k === "f" && !e.repeat) startCharge();
  if (k === " " && jumpH === 0 && jumpV === 0) jumpV = JUMP_SPEED;
});
window.addEventListener("keyup", function (e) { keys[e.key.toLowerCase()] = false; });
window.addEventListener("keyup", function (e) { var k = e.key.toLowerCase(); if (k === "w" || k === "arrowup") swingK.pump = false; if (k === "s" || k === "arrowdown") swingK.brake = false; });
// Volume keys work everywhere: M = mute, - / + = volume
window.addEventListener("keydown", function (e) {
  if (e.ctrlKey || e.metaKey || e.altKey || $("volbox").classList.contains("hidden")) return;
  var k = e.key;
  if (k === "m" || k === "M") { if (e.repeat) return; muted = !muted; syncVol(); }
  else if (k === "-" || k === "_") setVolume(volume - .1);
  else if (k === "=" || k === "+") setVolume(volume + .1);
  else return;
  flashVol();
});
$("volRange").addEventListener("input", function () { setVolume(this.value / 100); });
$("volRange").addEventListener("pointerup", function () { this.blur(); });
$("muteBtn").addEventListener("click", function () { muted = !muted; syncVol(); this.blur(); });
window.addEventListener("blur", function () { keys = {}; cancelCharge(); swingK.pump = swingK.brake = swingMouse = false; });
window.addEventListener("keyup", function (e) { if (e.key.toLowerCase() === "f") releaseCharge(); });
canvas.addEventListener("mousedown", function (e) { if (e.button === 0 && locked && !focus) startCharge(); });
window.addEventListener("mouseup", function (e) { if (e.button === 0) releaseCharge(); });
canvas.addEventListener("mousedown", function (e) { if (e.button === 0 && stage === "swing" && locked && !swingRide) swingMouse = true; });
window.addEventListener("mouseup", function (e) { if (e.button === 0) swingMouse = false; });

/* ===== Movement + picking ===== */
function hits(x, z) {
  var r = .18;
  for (var i = 0; i < COLLIDERS.length; i++) { var c = COLLIDERS[i]; if (x + r > c.a && x - r < c.b && z + r > c.c && z - r < c.d) return true; }
  return false;
}
var WALK_SPEED = 1.65, RUN_SPEED = 4.6, JUMP_SPEED = 4.7;   // run / jump tuning
/* ===== Footsteps: soft wooden steps in the house, crunchy steps in the snow ===== */
var stepBufs = null, stepDist = 0, stepFoot = 0;
/* Real recorded footsteps for inside the house (10 clips cut from the supplied recording) */
var HOUSE_STEPS = window.HOUSE_STEPS_DATA || [];   // footstep sounds, loaded from assets/steps.js
var houseBufs = null, houseLoading = false, houseLast = -1;
function loadHouseSteps(c) {
  if (houseLoading) return; houseLoading = true; houseBufs = [];
  HOUSE_STEPS.forEach(function (u) {
    try {
      var bin = atob(u.split(',')[1]), arr = new Uint8Array(bin.length), i;
      for (i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var p = c.decodeAudioData(arr.buffer, function (b) { houseBufs.push(b); }, function () {});
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  });
}
function makeStepBufs(c) {
  var sr = c.sampleRate, out = { wood: [], snow: [] }, k, i, len, buf, d, lp, t, n;
  for (k = 0; k < 3; k++) {   // a few variations so the steps never sound identical
    len = Math.floor(sr * .11); buf = c.createBuffer(1, len, sr); d = buf.getChannelData(0); lp = 0;
    for (i = 0; i < len; i++) {
      t = i / sr; lp += (Math.random() * 2 - 1 - lp) * .12;
      d[i] = (Math.sin(2 * Math.PI * (95 + k * 12) * t) * Math.exp(-t * 38) * .9 + lp * Math.exp(-t * 70) * .6) * Math.min(1, i / 40);
    }
    out.wood.push(buf);
    len = Math.floor(sr * .22); buf = c.createBuffer(1, len, sr); d = buf.getChannelData(0); lp = 0;
    for (i = 0; i < len; i++) {
      t = i / sr; n = Math.random() * 2 - 1; lp += (n - lp) * .5;
      var crunch = (Math.random() < .035 + .02 * k ? 1 : .25) * (n - lp);   // crackly grains, like compressing snow
      d[i] = (crunch * 1.4 * Math.exp(-t * 16) + Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 30) * .35) * Math.min(1, i / 30);
    }
    out.snow.push(buf);
  }
  return out;
}
function playStep(snow, run) {
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC || muted || volume <= 0) return;
    audioCtx = audioCtx || new AC(); if (audioCtx.state === "suspended") audioCtx.resume();
    var c = audioCtx; stepBufs = stepBufs || makeStepBufs(c);
    if (!snow) {   // inside the house: play one of the real recorded steps (never the same one twice in a row)
      if (!houseLoading) loadHouseSteps(c);
      if (houseBufs && houseBufs.length >= 4) {
        var hi; do { hi = Math.floor(Math.random() * houseBufs.length); } while (hi === houseLast);
        houseLast = hi;
        var hs = c.createBufferSource(), hg = c.createGain();
        hs.buffer = houseBufs[hi]; hs.playbackRate.value = (run ? 1.08 : 1) * (.97 + Math.random() * .06);
        hg.gain.value = Math.min(1, volume / .7) * (run ? .9 : .7);
        hs.connect(hg); hg.connect(c.destination); hs.start(c.currentTime + .005);
        stepFoot ^= 1; return;
      }
    }
    var list = snow ? stepBufs.snow : stepBufs.wood, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = (.92 + Math.random() * .16) * (stepFoot ? 1.04 : .96);
    f.type = snow ? "bandpass" : "lowpass"; f.frequency.value = snow ? 2400 : 900; f.Q.value = snow ? .6 : .7;
    g.gain.value = Math.min(1, volume / .7) * (snow ? .55 : .5) * (run ? 1.35 : 1) * (stepFoot ? .9 : 1);
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(c.currentTime + .005);
    stepFoot ^= 1;
  } catch (e) {}
}
function footsteps(moved, run) {
  if (jumpH > 0 || moved <= 0) { if (moved <= 0) stepDist = Math.min(stepDist, .2); return; }
  stepDist += moved;
  var stride = run ? 1.25 : .85;
  if (stepDist >= stride) { stepDist -= stride; playStep(inGardenArea(), run); }
}
function updatePlayer(dt) {
  if (keys[" "] && jumpH === 0 && jumpV === 0) jumpV = JUMP_SPEED;   // holding Space = keep hopping
  if (jumpH > 0 || jumpV > 0) { jumpV -= 11 * dt; jumpH += jumpV * dt; if (jumpH <= 0) { jumpH = 0; jumpV = 0; } }
  player.y = 1.58 + jumpH;
  var fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), str = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
  player.yaw += ((keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0)) * 1.8 * dt;
  var sp = (keys.shift ? RUN_SPEED : WALK_SPEED) * (jumpH > 0 ? 1.12 : 1), sn = Math.sin(player.yaw), cs = Math.cos(player.yaw);
  var nx = player.x + (sn * fwd + cs * str) * sp * dt, nz = player.z + (-cs * fwd + sn * str) * sp * dt;
  var ox = player.x, oz = player.z;
  var inRoom = Math.abs(player.x) <= 3.95 && Math.abs(player.z) <= 3.95;
  if (inRoom && !walkable(nx, player.z)) nx = clamp(nx, -3.95, 3.95);
  if (walkable(nx, player.z) && !hits(nx, player.z)) player.x = nx;
  if (inRoom && !walkable(player.x, nz)) nz = clamp(nz, -3.95, 3.95);
  if (walkable(player.x, nz) && !hits(player.x, nz)) player.z = nz;
  footsteps(Math.hypot(player.x - ox, player.z - oz), !!keys.shift);
}
function occluded(t) {
  var c = COLLIDERS[0];
  for (var i = 1; i < 18; i++) {
    var f = i / 18, x = player.x + (t[0] - player.x) * f, z = player.z + (t[2] - player.z) * f;
    if (x > c.a && x < c.b && z > c.c && z < c.d) return true;
  }
  return false;
}
function pick() {
  var cp = Math.cos(player.pitch), fx = Math.sin(player.yaw) * cp, fy = Math.sin(player.pitch), fz = -Math.cos(player.yaw) * cp, best = null, bd = .93;
  INTERACT.forEach(function (o) {
    if (o.id === "snowman" && (!snowmanReady() || snowmanDone)) return;
    if (o.win || (player.x < -4.2 && o.id !== "door" && !isG(o.id)) || (player.x > -4.2 && isG(o.id))) return;
    if (o.rect) { var r = o.rect; if (fx < -1e-4) { var tt = (r.x - player.x) / fx, qy = player.y + fy * tt, qz = player.z + fz * tt; if (tt > 0 && tt < 3.4 && qy > r.y0 && qy < r.y1 && qz > r.z0 && qz < r.z1 && !best) best = o.id; } return; }
    var dx = o.pos[0] - player.x, dy = o.pos[1] - player.y, dz = o.pos[2] - player.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > 2.6 || (o.id === "cake" && cakeEaten) || (o.id === "sky" && ((!cakeEaten && !DEV_OPEN) || stage === "sky"))) return;
    var dot = (dx * fx + dy * fy + dz * fz) / Math.max(1e-4, d);
    if (dot < bd || occluded(o.pos)) return;
    bd = dot; best = o.id;
  });
  if (!best && (cakeEaten || DEV_OPEN) && fz > 1e-4) {   // the big front window
    var tw = (4.1 - player.z) / fz, qx = player.x + fx * tw, qy = player.y + fy * tw;
    if (tw > 0 && tw < 1.7 && Math.abs(qx) < 1.5 && qy > .95 && qy < 2.75) best = "sky";   // only when you are right next to the window
  }
  return best;
}

/* ===== WebGL ===== */
function showError(m) { if (bootEl) bootEl.style.display = "none";  $("error").classList.remove("hidden"); $("errorDetail").textContent = m || ""; }
var gl = canvas.getContext("webgl", { antialias: true, alpha: false }) || canvas.getContext("experimental-webgl");
if (!gl) { showError("WebGL is not available."); return; }
function compile(t, s) { var sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; }
function link(vs, fs, attrs) {
  var pr = gl.createProgram(); gl.attachShader(pr, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs));
  attrs.forEach(function (n, i) { gl.bindAttribLocation(pr, i, n); }); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); return pr;
}
function uni(pr, names) { var o = {}; names.forEach(function (n) { o[n] = gl.getUniformLocation(pr, n); }); return o; }
function useAttribs(n) { for (var i = 0; i < 2; i++) { if (i < n) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); } }
function makeGeo(g) { var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, g.data, gl.STATIC_DRAW); return { vb: vb, count: g.count }; }

var LN = Math.max(0, Math.min(32, Math.floor((gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) - 24 - 2 * HOME_LIGHTS.length) / 2)));   // how many coloured garden lights the snow can pick up
var MAXPT = Math.min(512, ((gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1]) || 64);
var GLOW_VS = "attribute vec4 aP;attribute vec4 aC;uniform mat4 uVP;uniform float uScale;uniform float uTime;uniform vec3 uCam;uniform float uDrift;varying vec4 vC;" +
  "void main(){vec3 q=aP.xyz+vec3(sin(uTime*.5+aC.a*40.0),sin(uTime*.7+aC.a*23.0)*.5,cos(uTime*.45+aC.a*31.0))*uDrift;vec3 tc=uCam-q;float dl=length(tc)+.001;q+=tc/dl*min(.14,aP.w*.25);" +
  "float pl=.8+.2*sin(uTime*1.9+aC.a*37.0);gl_Position=uVP*vec4(q,1.0);gl_PointSize=min(" + MAXPT.toFixed(1) + ",uScale*aP.w*pl/max(gl_Position.w,.1));vC=vec4(aC.rgb,pl);}";
var GLOW_FS = PREC + "varying vec4 vC;uniform float uA;void main(){float r=length(gl_PointCoord-.5)*2.0;if(r>1.0)discard;float g=pow(1.0-r,2.2);float core=pow(1.0-r,6.0);gl_FragColor=vec4(vC.rgb*(.75+.8*core)+vec3(core*.3),clamp(g*uA*vC.a,0.0,1.0));}";
var mainP, skyP, photoP, snowP, fwP, glowP;
try {
  mainP = link(MAIN_VS, MAIN_FS.replace(/@LN@/g, LN).replace(/@LA@/g, Math.max(1, LN)).replace(/@NI@/g, HOME_LIGHTS.length), ["aPosition", "aNormal", "aCol"]); skyP = link(SKY_VS, SKY_FS, ["aPos"]);
  photoP = link(PHOTO_VS, PHOTO_FS, ["aPos", "aUV"]); snowP = link(SNOW_VS, SNOW_FS, ["aSeed"]); fwP = link(FW_VS, FW_FS, ["aP", "aC"]); glowP = link(GLOW_VS, GLOW_FS, ["aP", "aC"]);
} catch (err) { showError(String(err.message || err)); return; }

var MU = uni(mainP, ["uMVP", "uModel", "uTime", "uBulb", "uAlpha", "uCam", "uFirePos", "uFireI", "uCandlePos", "uCandleI", "uCakePos", "uCakeI", "uFlash"]);
MU.uLP = gl.getUniformLocation(mainP, "uLP[0]"); MU.uLC = gl.getUniformLocation(mainP, "uLC[0]"); MU.uIP = gl.getUniformLocation(mainP, "uIP[0]"); MU.uIC = gl.getUniformLocation(mainP, "uIC[0]");
var GU = uni(glowP, ["uVP", "uScale", "uTime", "uCam", "uA", "uDrift"]);
var SU = uni(skyP, ["uF", "uR", "uU", "uTan", "uAspect", "uTime", "uMoon"]), PU = uni(photoP, ["uMVP", "uTex", "uTint"]), NU = uni(snowP, ["uVP", "uTime", "uScale"]), FU = uni(fwP, ["uVP", "uScale"]);
var cubeG = cubeGeo(), pyrG = pyrGeo(), octaG = octaGeo(), sphereG = sphereGeo(), petalG = petalGeo();
var cube = makeGeo(cubeG), pyr = makeGeo(pyrG), octa = makeGeo(octaG), sphere = makeGeo(sphereG);
var IDENT = mat4();
function heartGeo(layers, dz) {
  var rows = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"], c = 1 / 7, d = cubeGeo().data, out = [];
  rows.forEach(function (r, j) {
    for (var i = 0; i < 7; i++) if (r[i] === "1") for (var l = 0; l < layers; l++) {
      var cx = (i - 3) * c, cy = (2.5 - j) * c, cz = (l - (layers - 1) / 2) * dz;
      for (var v = 0; v < 36; v++) { var b = v * 6; out.push(d[b] * c + cx, d[b + 1] * c + cy, d[b + 2] * dz + cz, d[b + 3], d[b + 4], d[b + 5]); }
    }
  });
  return { data: new Float32Array(out), count: out.length / 6 };
}
var heartM = makeGeo(heartGeo(2, 1 / 7)), heartH = makeGeo(heartGeo(1, 1 / 7 * .3));
function markerPose(o, tm, f) {
  var ph = o.mk[0] * 1.7, beat = reduced ? 0 : Math.pow(Math.max(0, Math.sin(tm * 4.2)), 3);
  return { y: o.mk[1] + (reduced ? 0 : Math.sin(tm * 2 + ph) * .03 + (f ? Math.sin(tm * 5.2) * .02 : 0)), s: .3 * (1 + .12 * beat), ry: reduced ? 0 : Math.sin(tm * 1.4 + ph) * .6 };
}
// Static scene baked once into world space: pos(3) normal(3) colour+emissive(4) per vertex
function bake(parts) {
  var total = 0; parts.forEach(function (p) { total += p.items.length * p.g.count; });
  var out = new Float32Array(total * 10), o = 0;
  parts.forEach(function (p) {
    var d = p.g.data, n = p.g.count;
    p.items.forEach(function (m) {
      var sx = p.bulb ? m.size * p.k : m.sx, sy = p.bulb ? m.size * p.k : m.sy, sz = p.bulb ? m.size * p.k : m.sz, a = p.bulb ? m.i : (m.e || 0);
      var rot = !p.bulb && (m.ry || m.tl), cy = Math.cos(m.ry || 0), sy2 = Math.sin(m.ry || 0), ct = Math.cos(m.tl || 0), st = Math.sin(m.tl || 0);
      for (var i = 0; i < n; i++) {
        var b = i * 6, nx = d[b + 3] * sx, ny = d[b + 4] * sy, nz = d[b + 5] * sz, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        var px = d[b] * sx, py = d[b + 1] * sy, pz = d[b + 2] * sz, t;
        if (rot) {   // lean about the local x axis first, then turn about the vertical axis
          t = py * ct - pz * st; pz = py * st + pz * ct; py = t; t = ny * ct - nz * st; nz = ny * st + nz * ct; ny = t;
          t = px * cy + pz * sy2; pz = -px * sy2 + pz * cy; px = t; t = nx * cy + nz * sy2; nz = -nx * sy2 + nz * cy; nx = t;
        }
        out[o++] = px + m.x; out[o++] = py + m.y; out[o++] = pz + m.z;
        out[o++] = nx / l; out[o++] = ny / l; out[o++] = nz / l;
        out[o++] = m.c[0]; out[o++] = m.c[1]; out[o++] = m.c[2]; out[o++] = a;
      }
    });
  });
  var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
  return { vb: vb, count: total };
}
var BATCH_SOLID = bake([{ items: SCENE.cubes, g: cubeG }, { items: SCENE.pyrs, g: pyrG }, { items: SCENE.octas, g: octaG }, { items: SCENE.spheres, g: sphereG }, { items: SCENE.petals, g: petalG }].concat(SCENE.hips.map(function (h) { return { items: [h.m], g: h.g }; })));
var BATCH_BULB = bake([{ items: SCENE.bulbs, g: octaG, bulb: true, k: 1 }]);
var BATCH_HALO = bake([{ items: SCENE.bulbs.filter(function (m) { return m.x > -4.2; }), g: octaG, bulb: true, k: 3.2 }]);   // halos for the cottage bulbs (the garden uses soft glow sprites instead)
function glowBuf(list) {
  var arr = new Float32Array(Math.max(1, list.length) * 8), i, g;
  for (i = 0; i < list.length; i++) { g = list[i]; arr.set([g.x, g.y, g.z, g.size, g.c[0], g.c[1], g.c[2], g.ph], i * 8); }
  var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  return { vb: vb, n: list.length };
}
var GL_BULB = glowBuf(SCENE.bulbs.filter(function (m) { return m.x < -4.2; }).map(function (m) { return { x: m.x, y: m.y, z: m.z, size: m.size * 7, c: m.c, ph: m.i * .137 }; }));
// The big tree's garland is dynamic: every frame each light gets a new colour, so the colours slowly flow up the tree like real fairy lights
var XT = SCENE.xt, XTN = XT.length, XT_N = octaG.count, XT_ARR = new Float32Array(XTN * XT_N * 10), XT_GARR = new Float32Array(Math.max(1, XTN) * 8), XT_VB = gl.createBuffer(), XT_GVB = gl.createBuffer();
(function () {
  var d = octaG.data, o = 0;
  XT.forEach(function (m, k) {
    for (var i = 0; i < XT_N; i++) {
      var b = i * 6, nx = d[b + 3] * m.size, ny = d[b + 4] * m.size, nz = d[b + 5] * m.size, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      XT_ARR[o++] = d[b] * m.size + m.x; XT_ARR[o++] = d[b + 1] * m.size + m.y; XT_ARR[o++] = d[b + 2] * m.size + m.z;
      XT_ARR[o++] = nx / l; XT_ARR[o++] = ny / l; XT_ARR[o++] = nz / l; o += 3; XT_ARR[o++] = m.i;
    }
    XT_GARR.set([m.x, m.y, m.z, m.size * 7, 1, 1, 1, m.i * .137], k * 8);
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, XT_VB); gl.bufferData(gl.ARRAY_BUFFER, XT_ARR, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, XT_GVB); gl.bufferData(gl.ARRAY_BUFFER, XT_GARR, gl.DYNAMIC_DRAW);
})();
var XT_BATCH = { vb: XT_VB, count: XTN * XT_N }, XT_GLOW = { vb: XT_GVB, n: XTN };
function updateXT(tm) {
  var k, i, c, o;
  for (k = 0; k < XTN; k++) {
    c = hsv((XT[k].h + tm * .04) % 1, .9, 1);
    for (i = 0; i < XT_N; i++) { o = (k * XT_N + i) * 10 + 6; XT_ARR[o] = c[0]; XT_ARR[o + 1] = c[1]; XT_ARR[o + 2] = c[2]; }
    XT_GARR[k * 8 + 4] = c[0]; XT_GARR[k * 8 + 5] = c[1]; XT_GARR[k * 8 + 6] = c[2];
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, XT_VB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, XT_ARR);
  gl.bindBuffer(gl.ARRAY_BUFFER, XT_GVB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, XT_GARR);
}
// ===== The fire: ~60 soft flame blobs that rise, shrink and cool from white-yellow to orange to deep red, plus drifting embers.
// Everything is computed from the time alone (no stored state) and drawn with the same soft additive sprites as the garden lights.
var FIRE_NF = 60, FIRE_NS = 24, FIRE_NB = 3, FIRE_NK = 8, FIRE_NP = 6, FIRE_N = FIRE_NF + FIRE_NS + FIRE_NB + FIRE_NK + FIRE_NP, FIRE_ARR = new Float32Array(FIRE_N * 8), FIRE_VB = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, FIRE_VB); gl.bufferData(gl.ARRAY_BUFFER, FIRE_ARR, gl.DYNAMIC_DRAW);
var GL_FIRE = { vb: FIRE_VB, n: FIRE_N };
function fhash(n) { var x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }
function fireUpdate(tm, fireI) {
  var i, o = 0, a, ph, u, cyc, r1, r2, r3, r4, sz, f, sway, c0, c1, k, A = FIRE_ARR, gain = .9 + .1 * fireI;
  sway = Math.sin(tm * 1.7) * .02 + Math.sin(tm * 2.9 + 1) * .015;
  for (i = 0; i < FIRE_NF; i++) {
    a = fhash(i + 1); ph = fhash(i + 101); u = tm * (.5 + .35 * a) + ph; cyc = Math.floor(u); u -= cyc;
    r1 = fhash(i * 7.31 + cyc * 3.7); r2 = fhash(i * 3.17 + cyc * 5.3); r3 = fhash(i * 1.93 + cyc * 9.1); r4 = fhash(i * 5.71 + cyc * 2.3);
    A[o++] = (r1 - .5) * .3 * (1 - .6 * u) + sway * u * u * 2 + Math.sin(tm * 5.1 + i) * .012 * u;
    A[o++] = .17 + u * (.3 + .14 * r3) + Math.sin(tm * 9 + i * 1.3) * .01;
    A[o++] = -3.76 + (r2 - .5) * .14;
    sz = ((.22 + .1 * r4) * (1 - u) + .05) * gain * (1 + .12 * Math.sin(tm * 9 + i));
    A[o++] = sz;
    f = Math.min(1, u * 9) * Math.pow(1 - u, .45) * (.8 + .2 * r4);
    k = Math.min(1, u * 1.1);
    if (k < .4) { c0 = [1, .9, .55]; c1 = [1, .55, .12]; f *= 1; k = k / .4; }
    else if (k < .8) { c0 = [1, .55, .12]; c1 = [.9, .2, .05]; k = (k - .4) / .4; }
    else { c0 = [.9, .2, .05]; c1 = [.4, .06, .02]; k = (k - .8) / .2; }
    A[o++] = (c0[0] + (c1[0] - c0[0]) * k) * f; A[o++] = (c0[1] + (c1[1] - c0[1]) * k) * f; A[o++] = (c0[2] + (c1[2] - c0[2]) * k) * f; A[o++] = i * .137;
  }
  for (i = 0; i < FIRE_NS; i++) {   // little embers drifting up and fading
    a = fhash(i + 301); u = tm * (.22 + .2 * a) + fhash(i + 401); cyc = Math.floor(u); u -= cyc;
    r1 = fhash(i * 2.9 + cyc * 4.1); r2 = fhash(i * 6.1 + cyc * 1.7); r3 = fhash(i * 8.3 + cyc * 2.9);
    A[o++] = (r1 - .5) * .26 + Math.sin(tm * 2.1 + i * 2.3 + cyc) * .05 * u + sway * u;
    A[o++] = .24 + u * (.28 + .16 * r3);
    A[o++] = -3.76 + (r2 - .5) * .12;
    A[o++] = .022 + .016 * r3 * (1 - u);
    f = Math.min(1, u * 10) * (1 - u) * (.6 + .4 * Math.sin(tm * 14 + i * 3));
    A[o++] = 1.4 * f; A[o++] = .7 * f; A[o++] = .2 * f; A[o++] = i * .31;
  }
  for (i = 0; i < FIRE_NK; i++) {   // faint warm smoke wisps curling up the flue: slow, growing, fading
    a = fhash(i + 501); u = tm * (.1 + .07 * a) + fhash(i + 601); cyc = Math.floor(u); u -= cyc;
    r1 = fhash(i * 3.3 + cyc * 2.2); r2 = fhash(i * 4.7 + cyc * 6.1);
    A[o++] = (r1 - .5) * .22 + Math.sin(tm * .9 + i * 1.7 + cyc) * .06 * u + sway * u * 2;
    A[o++] = .38 + u * .28;
    A[o++] = -3.78 + (r2 - .5) * .1;
    A[o++] = .13 + .2 * u;
    f = Math.sin(Math.PI * u) * .06 * gain;
    A[o++] = .95 * f; A[o++] = .8 * f; A[o++] = .66 * f; A[o++] = i * .53;
  }
  for (i = 0; i < FIRE_NP; i++) {   // bright crackle pops: tiny fast sparks that fly up in an arc and vanish
    u = tm * (.7 + .25 * fhash(i + 701)) + fhash(i + 801) * 7; cyc = Math.floor(u); u -= cyc;
    r1 = fhash(i * 5.1 + cyc * 7.7); r2 = fhash(i * 2.3 + cyc * 3.1); r3 = fhash(i * 9.7 + cyc * 1.3);
    f = r3 > .45 ? Math.min(1, u * 14) * (1 - u) * (1 - u) : 0;   // only some cycles actually pop
    A[o++] = (r1 - .5) * .3 + (r1 - .5) * .35 * u;
    A[o++] = .2 + (.62 * u - .45 * u * u) * (.7 + .5 * r2);
    A[o++] = -3.74 + (r2 - .5) * .1;
    A[o++] = .02 + .012 * (1 - u);
    A[o++] = 1.7 * f; A[o++] = .95 * f; A[o++] = .3 * f; A[o++] = i * .77;
  }
  for (i = 0; i < FIRE_NB; i++) {   // the coal bed glow
    A[o++] = (i - 1) * .14; A[o++] = .13; A[o++] = -3.76; A[o++] = .34 * gain;
    A[o++] = .55; A[o++] = .17; A[o++] = .04; A[o++] = i * .9;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, FIRE_VB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, A);
}
var GL_BIG = glowBuf(GLOWS.filter(function (g) { return !g.core; })), GL_CORE = glowBuf(GLOWS.filter(function (g) { return g.core; })), GL_SPARK = glowBuf(SPARKS);
(function () {   // the coloured lamp and tree lights that tint the snow around them
  var L = LAMP_LIGHTS.concat(TREE_LIGHTS).slice(0, LN), P = new Float32Array(Math.max(1, LN) * 3), C = new Float32Array(Math.max(1, LN) * 3);
  L.forEach(function (l, i) { P[i * 3] = l.x; P[i * 3 + 1] = l.y; P[i * 3 + 2] = l.z; C[i * 3] = l.c[0] * l.k; C[i * 3 + 1] = l.c[1] * l.k; C[i * 3 + 2] = l.c[2] * l.k; });
  gl.useProgram(mainP); if (LN) { gl.uniform3fv(MU.uLP, P); gl.uniform3fv(MU.uLC, C); }
})();
(function () {   // the small cosy lights inside the cottage
  var P = new Float32Array(HOME_LIGHTS.length * 3), C = new Float32Array(HOME_LIGHTS.length * 3);
  HOME_LIGHTS.forEach(function (l, i) { for (var j = 0; j < 3; j++) { P[i * 3 + j] = l.p[j]; C[i * 3 + j] = l.c[j] * COZY.gain; } });
  gl.useProgram(mainP); gl.uniform3fv(MU.uIP, P); gl.uniform3fv(MU.uIC, C);
})();
function drawGlow(gb, a, drift) {
  if (!gb.n) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, gb.vb); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
  gl.uniform1f(GU.uA, a); gl.uniform1f(GU.uDrift, drift); gl.drawArrays(gl.POINTS, 0, gb.n);
}
function drawBatch(bt) {
  gl.bindBuffer(gl.ARRAY_BUFFER, bt.vb);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
  gl.enableVertexAttribArray(2);
  gl.uniformMatrix4fv(MU.uMVP, false, vp); gl.uniformMatrix4fv(MU.uModel, false, IDENT); gl.uniform1f(MU.uAlpha, 1);
  gl.drawArrays(gl.TRIANGLES, 0, bt.count);
  gl.disableVertexAttribArray(2);
}

var skyBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
var photoBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, photoBuf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, 0, 0, 1, .5, -.5, 0, 1, 1, -.5, .5, 0, 0, 0, .5, .5, 0, 1, 0]), gl.STATIC_DRAW);
var photoTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, photoTex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
function uploadPhoto() { gl.bindTexture(gl.TEXTURE_2D, photoTex); try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photoCanvas); } catch (e) {} }
uploadPhoto();
var cakeCanvas = document.createElement("canvas"); cakeCanvas.width = 512; cakeCanvas.height = 128;
function drawCake() {
  var c = cakeCanvas.getContext("2d"), txt = "Happy Birthday My Love ♥", fs = 52;
  c.fillStyle = "#fbe6cc"; c.fillRect(0, 0, 512, 128); c.fillStyle = "#c2305a"; c.textAlign = "center"; c.textBaseline = "middle";
  do { c.font = "700 " + fs + "px Fredoka, 'Trebuchet MS', sans-serif"; fs -= 2; } while (c.measureText(txt).width > 470 && fs > 10);
  c.fillText(txt, 256, 66);
}
drawCake();
var cakeTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, cakeTex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cakeCanvas);
function redrawCakeTex() { try { drawCake(); gl.bindTexture(gl.TEXTURE_2D, cakeTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cakeCanvas); } catch (e) {} }
if (document.fonts) { if (document.fonts.ready) document.fonts.ready.then(redrawCakeTex); if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", redrawCakeTex); }

/* ===== Birthday sign texture (handwritten text on a pink board) ===== */
var signCanvas = document.createElement("canvas"); signCanvas.width = 1024; signCanvas.height = 512;
function drawSign() {
  var c = signCanvas.getContext("2d"), W = 1024, H = 512, F = "Caveat, 'Segoe Script', 'Brush Script MT', cursive";
  function hrt(x, y, s, col) { var k = s / 115; c.fillStyle = col; c.beginPath(); c.moveTo(x, y + 115 * k); c.bezierCurveTo(x - 100 * k, y + 35 * k, x - 60 * k, y - 45 * k, x, y); c.bezierCurveTo(x + 60 * k, y - 45 * k, x + 100 * k, y + 35 * k, x, y + 115 * k); c.closePath(); c.fill(); }
  function star(x, y, r, col) { c.fillStyle = col; c.beginPath(); for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * .28 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); }
  var g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#fff4f7"); g.addColorStop(1, "#ffd5e2"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = "#ee7f9f"; c.lineWidth = 8; c.strokeRect(10, 10, W - 20, H - 20);
  c.setLineDash([1, 17]); c.lineCap = "round"; c.lineWidth = 7; c.strokeStyle = "#ff9db9"; c.strokeRect(34, 34, W - 68, H - 68); c.setLineDash([]); c.lineCap = "butt";
  hrt(70, 52, 46, "#ff7a9c"); hrt(W - 70, 52, 46, "#ff7a9c"); hrt(70, H - 98, 46, "#ff7a9c"); hrt(W - 70, H - 98, 46, "#ff7a9c");
  star(170, 72, 26, "#ffc94d"); star(W - 170, 72, 26, "#ffc94d"); star(130, 420, 20, "#ffc94d"); star(W - 130, 420, 20, "#ffc94d"); star(280, 455, 13, "#ffd98a"); star(W - 280, 455, 13, "#ffd98a");
  c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
  var t1 = CFG.wallTitle || "", fs = 190;
  do { c.font = "700 " + fs + "px " + F; fs -= 4; } while (c.measureText(t1).width > 840 && fs > 30);
  c.strokeStyle = "#fff"; c.lineWidth = 16; c.shadowColor = "rgba(190,40,90,.28)"; c.shadowBlur = 14; c.shadowOffsetY = 7; c.strokeText(t1, W / 2, 190);
  c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
  var tg = c.createLinearGradient(0, 110, 0, 270); tg.addColorStop(0, "#ff5f8f"); tg.addColorStop(1, "#c2255c"); c.fillStyle = tg; c.fillText(t1, W / 2, 190);
  var t2 = CFG.wallSub || "";
  if (t2) {
    var f2 = 120; do { c.font = "700 " + f2 + "px " + F; f2 -= 4; } while (c.measureText(t2).width > 520 && f2 > 30);
    var w2 = c.measureText(t2).width;
    c.strokeStyle = "#fff"; c.lineWidth = 12; c.strokeText(t2, W / 2, 365); c.fillStyle = "#e0476f"; c.fillText(t2, W / 2, 365);
    hrt(W / 2 - w2 / 2 - 62, 330, 52, "#ff7a9c"); hrt(W / 2 + w2 / 2 + 62, 330, 52, "#ff7a9c");
  }
}
var signTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, signTex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
function uploadSign() { try { drawSign(); gl.bindTexture(gl.TEXTURE_2D, signTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, signCanvas); gl.generateMipmap(gl.TEXTURE_2D); } catch (e) {} }
uploadSign();
if (document.fonts) { if (document.fonts.load) document.fonts.load("700 100px Caveat").then(uploadSign, function () {}); if (document.fonts.ready) document.fonts.ready.then(uploadSign); }

var picTex = [];
(CFG.pics || []).forEach(function (pc, i) {
  var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 217, 226, 255]));
  picTex.push(t);
  var im = new Image(); im.onload = function () { try { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); } catch (e) {} }; im.src = pc.img;
});

var SNOW_N = 9000, seeds = new Float32Array(SNOW_N * 4), sd = 12345;
for (var si = 0; si < seeds.length; si++) { sd = (sd * 16807) % 2147483647; seeds[si] = sd / 2147483647; }
var snowBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, snowBuf); gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);

var proj = mat4(), view = mat4(), vp = mat4(), model = mat4(), mvp = mat4(), pm = mat4(), FOV = Math.PI / 180 * 65, curGeo = null;
function bindGeo(g) { curGeo = g; gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); }
function drawInst(m, alpha) {
  trs(model, m.x, m.y, m.z, m.sx, m.sy, m.sz, m.ry || 0); mul(mvp, vp, model);
  gl.uniformMatrix4fv(MU.uMVP, false, mvp); gl.uniformMatrix4fv(MU.uModel, false, model);
  gl.vertexAttrib4f(2, m.c[0], m.c[1], m.c[2], m.e || 0); gl.uniform1f(MU.uAlpha, alpha === undefined ? 1 : alpha);
  gl.drawArrays(gl.TRIANGLES, 0, curGeo.count);
}
function inst(x, y, z, sx, sy, sz, c, e, ry) { return { x: x, y: y, z: z, sx: sx, sy: sy, sz: sz, c: c, e: e, ry: ry || 0 }; }
gl.enable(gl.DEPTH_TEST);
var last = performance.now();
function drawFlame(fx, fy, fz, fw, fh, bend, tm, cf) {
  if (Math.abs(bend) < .03) {
    drawInst(inst(fx, fy, fz, fw, fh / .95, fw, [1, .55, .12], 1, tm * 2 + cf));
    drawInst(inst(fx, fy, fz, fw * .55, fh * .68 / .95, fw * .55, [1, .93, .6], 1, tm * 3 + cf));
    return;
  }
  // bent flame: three stacked pieces, each pushed further along the wind direction (+x = away from her)
  var sg = [[0, .5, 1], [.38, .42, .8], [.72, .36, .55]];
  for (var k = 0; k < 3; k++) {
    var q = sg[k], off = bend * fh * (k === 0 ? .06 : k === 1 ? .45 : .95);
    var y0 = fy + fh * q[0] * (1 - .25 * Math.abs(bend)), hh = fh * q[1] * 1.15;
    drawInst(inst(fx + off, y0, fz, fw * q[2], hh / .95, fw * q[2], [1, .55, .12], 1, tm * 2 + cf));
    if (k < 2) drawInst(inst(fx + off * .9, y0, fz, fw * q[2] * .55, hh * .7 / .95, fw * q[2] * .55, [1, .93, .6], 1, tm * 3 + cf));
  }
}

/* ===== Last mission: fireworks from the big window ===== */
var FW = [], FWMAX = 9000, fwBuf = gl.createBuffer(), fwArr = new Float32Array(FWMAX * 8), SKYPTS = null;
var PAL = [[1, .2, .45], [1, .85, .2], [.3, .75, 1], [1, .4, .9], [.4, 1, .6], [.75, .45, 1], [1, .95, .85], [1, .5, .15], [.2, 1, .9], [1, .25, .2]];
function fwAdd(p) { if (FW.length >= FWMAX) return; p.age = 0; p.ph = Math.random() * 6.28; FW.push(p); }
function popSound(big, m) {
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC || muted) return;
    audioCtx = audioCtx || new AC(); if (audioCtx.state === "suspended") audioCtx.resume();
    var c = audioCtx, len = Math.floor(c.sampleRate * .5), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0), i;
    for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = "lowpass"; f.frequency.value = big ? 700 : 1200; g.gain.value = Math.min(1, volume / .7) * (big ? .5 : .3) * (m || 1);
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(c.currentTime + .01);
  } catch (e) {}
}
// The message, as a cloud of points sampled from text drawn on a hidden canvas
function skyPoints() {
  if (SKYPTS) return SKYPTS;
  var cv = document.createElement("canvas"); cv.width = 1024; cv.height = 360;
  var x = cv.getContext("2d"), F = "Fredoka, 'Trebuchet MS', sans-serif", L = [CFG.skyLine1, CFG.skyLine2], fs = 130;
  x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fff";
  do { x.font = "700 " + fs + "px " + F; fs -= 4; } while (Math.max(x.measureText(L[0]).width, x.measureText(L[1]).width) > 960 && fs > 20);
  x.fillText(L[0], 512, 120); x.fillText(L[1], 512, 240);
  function hr(cx, cy, k) { x.beginPath(); x.moveTo(cx, cy + k * .9); x.bezierCurveTo(cx - k * 1.5, cy - k * .1, cx - k * .7, cy - k * 1.1, cx, cy - k * .4); x.bezierCurveTo(cx + k * .7, cy - k * 1.1, cx + k * 1.5, cy - k * .1, cx, cy + k * .9); x.fill(); }
  var w2 = x.measureText(L[1]).width; hr(512 - w2 / 2 - 45, 240, 26); hr(512 + w2 / 2 + 45, 240, 26);
  var d = x.getImageData(0, 0, 1024, 360).data, pts = [], px, py;
  for (py = 0; py < 360; py += 3) for (px = 0; px < 1024; px += 3) if (d[(py * 1024 + px) * 4 + 3] > 128) pts.push([px, py]);
  while (pts.length > 3800) pts.splice((Math.random() * pts.length) | 0, 1);
  SKYPTS = pts; return pts;
}
function formText(cx, cy, cz) {
  var pts = skyPoints(), S = .02, i;
  for (i = 0; i < pts.length; i++) {
    var a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1), sp = 5 + Math.random() * 9, u = pts[i][0] / 1024;
    fwAdd({ x: cx, y: cy, z: cz, vx: Math.sin(b) * Math.cos(a) * sp, vy: Math.cos(b) * sp, vz: Math.sin(b) * Math.sin(a) * sp, c: [1, .5 + .38 * u, .68 - .2 * u], life: 1e9, size: .1 + Math.random() * .04, g: 0, k: 1.1,
      tx: cx - (pts[i][0] - 512) * S, ty: cy - (pts[i][1] - 180) * S, tz: cz + (Math.random() - .5) * .2, txt: 1 });
  }
}
function burst(type, x, y, z, ci, big) {
  var c = PAL[ci % PAL.length], c2 = PAL[(ci * 3 + 4) % PAL.length], c3 = PAL[(ci * 5 + 2) % PAL.length], i, j, a, th, ph, sp, n = big ? 320 : (type === "d" ? 290 : 190);
  if (type === "h") {   // a glowing heart (two rings), facing the window
    for (j = 0; j < 2; j++) for (i = 0; i < 70; i++) {
      a = i / 70 * 6.2832; var r = j ? .55 : 1, hx = 16 * Math.pow(Math.sin(a), 3) / 17 * r, hy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 * r;
      fwAdd({ x: x, y: y, z: z, vx: -hx * 10, vy: hy * 10, vz: (Math.random() - .5) * .6, c: j ? c2 : c, life: 3, size: .55, g: .7, k: 1.3 });
    }
    return;
  }
  if (type === "w") {   // willow: golden strands that hang in the air and fall slowly
    for (i = 0; i < 230; i++) {
      th = Math.random() * 6.283; ph = Math.acos(2 * Math.random() - 1); sp = 4 + Math.random() * 7;
      fwAdd({ x: x, y: y, z: z, vx: Math.sin(ph) * Math.cos(th) * sp, vy: Math.cos(ph) * sp, vz: Math.sin(ph) * Math.sin(th) * sp, c: i % 5 ? [1, .78, .3] : [1, .95, .78], life: 3 + Math.random() * 1.4, size: .4, g: 1.5, k: .85 });
    }
    return;
  }
  if (type === "r") {   // a ring facing the window, with a small core
    for (i = 0; i < 96; i++) { a = i / 96 * 6.2832; fwAdd({ x: x, y: y, z: z, vx: Math.cos(a) * 11, vy: Math.sin(a) * 11, vz: (Math.random() - .5) * .8, c: c, life: 2.4, size: .5, g: 1, k: 1.4 }); }
    for (i = 0; i < 70; i++) {
      th = Math.random() * 6.283; ph = Math.acos(2 * Math.random() - 1); sp = 2 + Math.random() * 4;
      fwAdd({ x: x, y: y, z: z, vx: Math.sin(ph) * Math.cos(th) * sp, vy: Math.cos(ph) * sp, vz: Math.sin(ph) * Math.sin(th) * sp, c: c2, life: 1.8, size: .42, g: 1.6, k: 1.5 });
    }
    return;
  }
  for (i = 0; i < n; i++) {
    th = Math.random() * 6.283; ph = Math.acos(2 * Math.random() - 1); sp = (big ? 12.5 : 10) * (.5 + .5 * Math.random());
    fwAdd({ x: x, y: y, z: z, vx: Math.sin(ph) * Math.cos(th) * sp, vy: Math.cos(ph) * sp, vz: Math.sin(ph) * Math.sin(th) * sp, c: i % 7 === 0 ? [1, 1, 1] : i % 3 ? c : c2, life: 2 + Math.random() * 1.2, size: .45, g: 2.2, k: 1.5 });
  }
  if (type === "d") {   // a second, smaller sphere of another colour inside the first
    for (i = 0; i < 120; i++) {
      th = Math.random() * 6.283; ph = Math.acos(2 * Math.random() - 1); sp = 3 + Math.random() * 3.5;
      fwAdd({ x: x, y: y, z: z, vx: Math.sin(ph) * Math.cos(th) * sp, vy: Math.cos(ph) * sp, vz: Math.sin(ph) * Math.sin(th) * sp, c: c3, life: 2.2, size: .4, g: 1.8, k: 1.4 });
    }
  }
}
// The show, as a director would plan it: two close-up rockets the camera follows, a wide barrage, then the message
function skyPlan() {
  var p = [], types = ["s", "d", "w", "r", "s", "h", "d", "w"], t = 6.3, i, side;
  p.push({ t: .6, D: 1.9, type: "d", x: -4, z: 21, H: 11, c: 1, cam: 1 }, { t: 3.7, D: 1.8, type: "h", x: 5.5, z: 21, H: 11.5, c: 0, cam: 1 });
  for (i = 0; i < 18; i++) {
    side = i % 2 ? 1 : -1;
    p.push({ t: t, D: 1.05 + Math.random() * .5, type: types[i % types.length], x: side * (2 + Math.random() * 10) + (Math.random() - .5) * 2, z: 20 + Math.random() * 6, H: 9.5 + Math.random() * 5, c: i + 2 });
    t += .22 + Math.random() * .14;
  }
  p.push({ t: 11.8, D: 1.7, type: "t", x: 0, z: 21, H: 11.5, c: 1 });
  p.sort(function (a, b) { return a.t - b.t; });
  return p;
}
function startSky() {
  gwOn = false; GW.length = 0; GR.length = 0; gwN = 0;
  var a = Math.PI - player.yaw, d = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  sky = { t: -1.3, yaw: player.yaw + d, plan: skyPlan(), rk: [], next: 0, cam: null, last: null, retAt: null, key: "", keyT: 0 }; FW.length = 0; fwN = 0; skyDone = false;
  skyAnim = { t: 0, x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
  stage = "sky"; keys = {}; jumpH = 0; jumpV = 0; setFocus(null);
  crossEl.classList.add("hidden"); promptEl.classList.add("hidden"); promptEl.classList.remove("big", "sky"); hudEl.classList.add("hidden");
  skyPoints();
  if (!reduced) { cineBuild(); cineEl.style.display = "block"; cineEl.style.overflow = "hidden"; $("cnCap").style.opacity = 0; $("cnVig").style.opacity = 0; $("cnFade").style.opacity = 0; $("cnSnap").style.opacity = 0; $("cnTop").style.height = "0"; $("cnBot").style.height = "0"; }
}
function endSky() {
  if (!sky) return;
  seenSky = true; sky = null; skyAnim = null; skyDone = false; FW.length = 0; fwN = 0; stage = "playing"; keys = {}; player.pitch = 0; FOV = Math.PI / 180 * 65;
  if (cineEl && !cine) { cineEl.style.display = "none"; $("cnTop").style.height = "0"; $("cnBot").style.height = "0"; }
  promptEl.classList.add("hidden"); promptEl.classList.remove("big", "sky"); hudEl.classList.remove("hidden"); crossEl.classList.remove("hidden");
  updateHud(); launchConfetti();
}
function skyExit() {   // leave the window: the camera glides back to her normal view (a second press skips straight out)
  if (!sky) return;
  if (sky.t < .5 || sky.retAt != null) { endSky(); return; }
  sky.retAt = sky.t; promptEl.classList.add("hidden"); promptEl.classList.remove("big", "sky");
}
function skyDirect(dt, t) {   // the camera: close on the first two rockets, back for the barrage, up to the message, then home
  var S = sky, C = S.cam, i, r, u, aim = null, fovT = 65, zT = SKY_POS.z, rate = 1.6, fovR = 1.6, k, dx, dy, dz, ret = S.retAt != null ? t - S.retAt : -1, key = "pre", yf;
  if (!C) { C = S.cam = { x: SKY_POS.x, y: SKY_POS.y, z: SKY_POS.z, fov: 65, a: [SKY_POS.x + Math.sin(S.yaw) * Math.cos(SKY_POS.pitch) * 20, SKY_POS.y + Math.sin(SKY_POS.pitch) * 20, SKY_POS.z - Math.cos(S.yaw) * Math.cos(SKY_POS.pitch) * 20] }; }
  if (ret >= 0) { aim = [0, SKY_POS.y, 50]; rate = 2; fovR = 2; key = "ret"; }
  else if (t < 6.0) {
    for (i = 0; i < S.rk.length; i++) {
      r = S.rk[i];
      if (r.cam) { u = Math.min(1, (t - r.t0) / r.D); yf = S.last ? 7.5 : 4.5; aim = [r.x, Math.max(yf, r.H * (1 - (1 - u) * (1 - u))), r.z]; S.last = [r.x, r.H, r.z]; fovT = 56 - 24 * u; key = "rk" + r.t; break; }
    }
    if (!aim) { if (S.last) { aim = S.last.slice(); fovT = 34; key = "last" + S.last[0]; } else { aim = [-4, 4.5, 21]; fovT = 56; } }
    rate = 1.9; fovR = 1.8;
  } else if (t < 11.2) { aim = [0, 8, 21]; fovT = 68; zT = 3.0; rate = 1.4; fovR = 1.2; key = "wide"; }   // pulls back only a little
  else { aim = [0, 11.2, 21]; fovT = 70; zT = 3.1; rate = 1.3; fovR = 1.2; key = "msg"; }
  if (key !== S.key) { S.key = key; S.keyT = t; }   // every change of target starts gently and then speeds up, so the camera never whips
  rate *= .15 + .85 * wkSm(clamp((t - S.keyT) / .8, 0, 1)); fovR *= .15 + .85 * wkSm(clamp((t - S.keyT) / .8, 0, 1));
  k = 1 - Math.exp(-dt * rate); C.a[0] += (aim[0] - C.a[0]) * k; C.a[1] += (aim[1] - C.a[1]) * k; C.a[2] += (aim[2] - C.a[2]) * k;
  C.fov += (fovT - C.fov) * (1 - Math.exp(-dt * fovR)); C.z += (zT - C.z) * (1 - Math.exp(-dt * 1.8));
  dx = C.a[0] - C.x; dy = C.a[1] - C.y; dz = C.a[2] - C.z;
  player.x = C.x; player.y = C.y + Math.sin(t * .9) * .004; player.z = C.z;
  player.yaw = S.yaw - Math.atan2(dx, dz); player.pitch = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));
  FOV = C.fov * Math.PI / 180;
}
function skyUpdate(dt) {
  var A = skyAnim, i, t, S = sky, sc = 1, sdt, bar;
  if (A) {   // glide to the window
    A.t = Math.min(1, A.t + dt / 1.3); var e = A.t * A.t * (3 - 2 * A.t);
    player.x = A.x + (SKY_POS.x - A.x) * e; player.y = A.y + (SKY_POS.y - A.y) * e; player.z = A.z + (SKY_POS.z - A.z) * e;
    player.yaw = A.yaw + (sky.yaw - A.yaw) * e; player.pitch = A.pitch + (SKY_POS.pitch - A.pitch) * e;
    if (A.t >= 1) skyAnim = null;
  }
  S.t += dt; t = S.t;
  if (!skyAnim) skyDirect(dt, t);
  if (cineEl && !cine && !reduced) {   // thin cinema bars while the show plays
    bar = 6.5 * Math.min(wkSm(clamp((t + 1.3) / 1.0, 0, 1)), S.retAt != null ? wkSm(clamp(1 - (t - S.retAt) / 1.6, 0, 1)) : 1);
    $("cnTop").style.height = bar + "vh"; $("cnBot").style.height = bar + "vh";
  }
  if (t > 2.4 && t < 4.4) sc = t < 2.7 ? 1 - .6 * ((t - 2.4) / .3) : t < 3.4 ? .4 : .4 + .6 * ((t - 3.4) / 1);   // the first big burst opens in slow motion
  sdt = dt * sc;
  while (S.plan.length && S.plan[0].t <= t) { var q = S.plan.shift(); q.t0 = t; q.D = q.D || 1.25; S.rk.push(q); }
  if (t > 14 && S.retAt == null && t > S.next) {   // after the message: soft fireworks on both sides
    S.rk.push({ t0: t, D: 1.25, type: Math.random() < .3 ? "h" : "s", x: (Math.random() < .5 ? -1 : 1) * (14 + Math.random() * 4), z: 24 + Math.random() * 4, H: 9 + Math.random() * 6, c: (Math.random() * 8) | 0 });
    S.next = t + .6 + Math.random() * .8;
  }
  if (t > 15 && !skyDone) {
    skyDone = true; promptEl.innerHTML = '<span class="ekey">E</span><span>Back to the cottage 💕<small>(or click)</small></span>'; promptEl.classList.add("big", "sky"); promptEl.classList.remove("hidden");
  }
  if (S.retAt == null && t > 21.5) { S.retAt = t; promptEl.classList.add("hidden"); promptEl.classList.remove("big", "sky"); }
  for (i = S.rk.length - 1; i >= 0; i--) {   // rockets: rise with a glowing trail, then burst
    var r = S.rk[i], u = Math.min(1, (t - r.t0) / r.D), y = r.H * (1 - (1 - u) * (1 - u));
    fwAdd({ x: r.x, y: y, z: r.z, vx: 0, vy: 0, vz: 0, c: [1, .95, .8], life: .07, size: .85, g: 0, k: 0 });
    fwAdd({ x: r.x + (Math.random() - .5) * .08, y: y, z: r.z, vx: 0, vy: -.8, vz: 0, c: [1, .65, .3], life: .7, size: .45, g: 1, k: 1 });
    if (u >= 1) {
      S.rk.splice(i, 1);
      if (r.type === "t") { burst("s", r.x, r.H, r.z, 1, 1); formText(r.x, r.H, r.z); } else burst(r.type, r.x, r.H, r.z, r.c, 0);
      popSound(r.type === "t" || !!r.cam);
    }
  }
  var w = 0, o, p, a, sz, kk, sp, dm;
  for (i = 0; i < FW.length; i++) {
    p = FW[i]; p.age += sdt; if (p.age >= p.life) continue;
    kk = p.k;
    if (p.txt && p.age > .8) { sp = 16 * sdt; p.vx += (p.tx - p.x) * sp; p.vy += (p.ty - p.y) * sp; p.vz += (p.tz - p.z) * sp; kk = 5; }
    p.vy -= p.g * sdt; dm = Math.exp(-kk * sdt); p.vx *= dm; p.vy *= dm; p.vz *= dm;
    p.x += p.vx * sdt; p.y += p.vy * sdt; p.z += p.vz * sdt;
    if (p.txt) { a = Math.min(1, p.age * 3) * (.5 + .2 * Math.sin(t * 5 + p.ph)); sz = p.size * (1 + .25 * Math.sin(t * 4 + p.ph * 2)); if (S.retAt != null) a *= clamp(1 - (t - S.retAt) / 1.3, 0, 1); }
    else { a = Math.pow(1 - p.age / p.life, 1.4) * (.75 + .25 * Math.sin(t * 28 + p.ph)); sz = p.size * (1 - .35 * p.age / p.life); }
    FW[w++] = p; o = (w - 1) * 8;
    fwArr[o] = p.x; fwArr[o + 1] = p.y; fwArr[o + 2] = p.z; fwArr[o + 3] = sz; fwArr[o + 4] = p.c[0]; fwArr[o + 5] = p.c[1]; fwArr[o + 6] = p.c[2]; fwArr[o + 7] = a;
  }
  FW.length = w; fwN = w;
  if (S.retAt != null && t - S.retAt > 1.8) endSky();
}

/* ===== Garden benches: sit and watch the snowfall ===== */
var benchAnim = null, benchNo = -1, benchYaw = 0, victoryBench = false;   // victoryBench = the bench she sits on after beating the snowmen: no E / Space to skip or stand up
function startBench(i) {
  var B = BENCHES[i]; if (!B || stage !== "playing") return;
  var q = benchP(B, 0, -.06), a = BENCH_YAW[B.dir], d = ((a - player.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  benchNo = i; benchYaw = player.yaw + d;
  benchAnim = { t: 0, x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch, tx: q[0], tz: q[1] };
  stage = "bench"; keys = {}; jumpH = 0; jumpV = 0; cancelCharge(); setFocus(null); crossEl.classList.add("hidden");
  promptEl.classList.add("hidden"); hintEl.textContent = "\u2744\uFE0F Sit back and watch the snowfall \u2744\uFE0F";
}
function benchUpdate(dt, tm) {
  var A = benchAnim;
  if (A) {
    A.t = Math.min(1, A.t + dt / 1.1); var e = A.t * A.t * (3 - 2 * A.t);
    player.x = A.x + (A.tx - A.x) * e; player.z = A.z + (A.tz - A.z) * e; player.y = A.y + (BENCH_EYE - A.y) * e;
    player.yaw = A.yaw + (benchYaw - A.yaw) * e; player.pitch = A.pitch + (BENCH_PITCH - A.pitch) * e;
    if (A.t >= 1) {
      benchAnim = null; promptEl.classList.remove("big");
      if (victoryBench) { promptEl.classList.add("hidden"); if (!finaleDone && !finaleOn) { clearTimeout(finaleTimer); finaleTimer = setTimeout(startFinale, 6500); } }   // the finale message starts 6.5 seconds after she sits
      else { promptEl.textContent = "Press E to stand up \uD83E\uDE91"; promptEl.classList.remove("hidden"); }
    }
  } else player.y = BENCH_EYE + Math.sin(tm * .9) * .008;
}
function standUp() {
  if (stage !== "bench" || benchAnim) return;
  var B = BENCHES[benchNo], q, k, ds = [.95, 1.25, 1.6];
  for (k = 0; k < ds.length; k++) { q = benchP(B, 0, ds[k]); if (!hits(q[0], q[1])) break; }
  player.x = q[0]; player.z = q[1]; player.y = 1.58; player.pitch = 0;
  victoryBench = false;
  stage = "playing"; jumpH = 0; jumpV = 0; crossEl.classList.remove("hidden"); promptEl.classList.add("hidden"); promptEl.classList.remove("big"); updateHud();
}

/* ===== The big garden swing for two: push it, ride it, pump it higher, get off any time ===== */
function swingEye() {   // where her eyes are while she sits on the left half of the seat
  var S = SWING, c = Math.cos(swingAng), n = Math.sin(swingAng), lx = .02, ly = -S.len + .64, lz = -.45;
  var q = swR(c * lx - n * ly, lz);
  return [q[0], S.top + n * lx + c * ly, q[1]];
}
function swingPhysics(dt) {
  var S = SWING, i, n = 3, h = dt / n;
  if (stage === "swing" && !swingRide) {
    if (swingK.pump || swingMouse) swingVel += (swingVel >= 0 ? 1 : -1) * 1.2 * dt;   // pumping adds energy in step with the motion
    if (swingK.brake) swingVel *= Math.exp(-1.7 * dt);
  }
  for (i = 0; i < n; i++) {
    var c = .12 + Math.max(0, Math.abs(swingAng) - .45) * 10;   // air drag grows at big angles, so the swing tops out around 50 degrees
    swingVel += (-(9.8 / S.len) * Math.sin(swingAng) - c * swingVel) * h;
    swingAng += swingVel * h;
    if (swingAng > 1.25) { swingAng = 1.25; if (swingVel > 0) swingVel *= -.2; }
    else if (swingAng < -1.25) { swingAng = -1.25; if (swingVel < 0) swingVel *= -.2; }
  }
  if (SWING_I) { var qi = swR(S.len * Math.sin(swingAng), 0); SWING_I.pos[0] = qi[0]; SWING_I.pos[1] = S.top - S.len * Math.cos(swingAng) + .75; SWING_I.pos[2] = qi[1]; }   // the target follows the moving seat
}
function pushSwing() {
  if (stage !== "playing") return;
  var fw = [Math.cos(SWING.rot), -Math.sin(SWING.rot)], dir = ((player.x - SWING.x) * fw[0] + (player.z - SWING.z) * fw[1]) <= SWING.len * Math.sin(swingAng) ? 1 : -1;   // pushes it away from you
  swingVel = clamp(swingVel + dir * 1.3, -3.4, 3.4);
}
function startSwing() {
  if (stage !== "playing") return;
  var d = ((swingYawF - player.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  swingYawT = player.yaw + d; swingLook = .05; swingK.pump = swingK.brake = swingMouse = false;
  swingRide = { t: 0, x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
  stage = "swing"; keys = {}; jumpH = 0; jumpV = 0; cancelCharge(); setFocus(null); crossEl.classList.add("hidden");
  promptEl.classList.add("hidden"); hintEl.textContent = "\uD83C\uDFA0 Sit back and enjoy the swing \uD83D\uDC96";
}
var swingFinT = 0;   // seconds she has been swinging since the snowmen were beaten; the ending starts after a few seconds
function swingRideUpdate(dt, tm) {
  if (snowmanDone && !swingRide && !finaleDone && !finaleOn && !paused) { swingFinT += dt; if (swingFinT > 7) startFinale(); }
  var A = swingRide, e3 = swingEye(), pt = clamp(swingLook + swingAng * .45, -.65, 1.0);   // the view tilts with the seat
  if (A) {
    A.t = Math.min(1, A.t + dt / 1.1); var e = A.t * A.t * (3 - 2 * A.t);
    swingVel *= Math.exp(-2.2 * dt);   // the seat calms down while she climbs on
    player.x = A.x + (e3[0] - A.x) * e; player.y = A.y + (e3[1] - A.y) * e; player.z = A.z + (e3[2] - A.z) * e;
    player.yaw = A.yaw + (swingYawT - A.yaw) * e; player.pitch = A.pitch + (pt - A.pitch) * e;
    if (A.t >= 1) { swingRide = null; promptEl.textContent = SWING_PROMPT; promptEl.classList.remove("hidden", "big"); }
  } else { player.x = e3[0]; player.y = e3[1]; player.z = e3[2]; player.pitch = pt; }
}
function dismountSwing() {   // works at any moment, even while she is still climbing on or swinging high
  if (stage !== "swing") return;
  var S = SWING, e3 = swingEye(), gq = swR(S.len * Math.sin(swingAng), -.45), fw = [Math.cos(S.rot), -Math.sin(S.rot)], gx = gq[0], gz = gq[1], dir = swingVel >= 0 ? 1 : -1, ds = [1.1, 1.6, 2.1], k, d, px = null;
  for (k = 0; k < 6 && px === null; k++) { d = ds[k % 3] * (k < 3 ? dir : -dir); if (!hits(gx + fw[0] * d, gz + fw[1] * d)) px = d; }
  if (px === null) px = 2.6;
  player.x = gx + fw[0] * px; player.z = gz + fw[1] * px; swingRide = null; swingK.pump = swingK.brake = swingMouse = false;
  stage = "playing"; keys = {}; player.pitch = 0;
  jumpH = Math.max(0, e3[1] - 1.58); jumpV = Math.min(3.6, 1.0 + Math.abs(swingVel) * 1.3);   // a little hop off, bigger when she was swinging fast
  crossEl.classList.remove("hidden"); promptEl.classList.add("hidden"); promptEl.classList.remove("big"); updateHud();
}
var SW_WD1 = [.62, .42, .27], SW_WD2 = [.54, .36, .23], SW_DK = [.42, .28, .2], SW_IRON = [.17, .17, .24], SW_SNOW = [.96, .98, 1], SW_CH1 = [.56, .57, .64], SW_CH2 = [.38, .39, .46];
function dPZ(px, py, pz, a, lx, ly, lz, sx, sy, sz, c, e) {   // draws a box that is turned by angle a around the z axis, about the pivot (px, py, pz); (lx, ly, lz) is its centre relative to that pivot
  var cs = Math.cos(a), sn = Math.sin(a), m = model;
  m[0] = cs * sx; m[1] = sn * sx; m[2] = 0; m[3] = 0; m[4] = -sn * sy; m[5] = cs * sy; m[6] = 0; m[7] = 0; m[8] = 0; m[9] = 0; m[10] = sz; m[11] = 0;
  m[12] = px + cs * lx - sn * ly; m[13] = py + sn * lx + cs * ly; m[14] = pz + lz; m[15] = 1;
  var yc = Math.cos(SWING.rot), ys = Math.sin(SWING.rot), t0, t2, cx0 = SWING.x, cz0 = SWING.z;   // turn the whole swing about its centre so it can stand diagonally in the corner
  for (var yi = 0; yi < 12; yi += 4) { t0 = m[yi]; t2 = m[yi + 2]; m[yi] = yc * t0 + ys * t2; m[yi + 2] = -ys * t0 + yc * t2; }
  t0 = m[12] - cx0; t2 = m[14] - cz0; m[12] = cx0 + yc * t0 + ys * t2; m[14] = cz0 - ys * t0 + yc * t2;
  mul(mvp, vp, m); gl.uniformMatrix4fv(MU.uMVP, false, mvp); gl.uniformMatrix4fv(MU.uModel, false, m);
  gl.vertexAttrib4f(2, c[0], c[1], c[2], e || 0); gl.uniform1f(MU.uAlpha, 1); gl.drawArrays(gl.TRIANGLES, 0, curGeo.count);
}
function drawSwing(tm) {
  var S = SWING, a = swingAng, H = S.top - GROUND, legL = Math.sqrt(S.lx * S.lx + H * H), tilt = Math.atan2(S.lx, H), y0 = -S.len, i, sx, sz, z, zc;
  bindGeo(cube);
  for (sz = -1; sz <= 1; sz += 2) {   // the two A-frames
    zc = S.z + sz * S.fz;
    for (sx = -1; sx <= 1; sx += 2) dPZ(S.x + sx * S.lx / 2, GROUND + H / 2, zc, sx * tilt, 0, 0, 0, .13, legL * 1.03, .13, sx > 0 ? SW_DK : SW_WD2);
    dPZ(S.x, GROUND + 1.0, zc, 0, 0, 0, 0, 2 * S.lx * (1 - 1.0 / H), .08, .08, SW_WD1);   // cross brace
    dPZ(S.x, S.top - .02, zc, 0, 0, 0, 0, .22, .24, .2, SW_IRON);   // joint at the top
  }
  dPZ(S.x, S.top, S.z, 0, 0, 0, 0, .17, .17, 2 * S.fz + .34, SW_WD1);   // top beam
  dPZ(S.x, S.top + .11, S.z, 0, 0, 0, 0, .21, .05, 2 * S.fz + .3, SW_SNOW);   // snow on the beam
  var chL = S.len - .26, N = 9, seg = chL / N, pz, k;
  for (sz = -1; sz <= 1; sz += 2) {   // a chain on each side, made of alternating links
    pz = S.z + sz * (S.sw / 2 - .04);
    for (k = 0; k < N; k++) dPZ(S.x, S.top - .06, pz, a, 0, -(k + .5) * seg, 0, k % 2 ? .085 : .03, seg * .85, k % 2 ? .03 : .085, k % 2 ? SW_CH1 : SW_CH2);
  }
  var PY = S.top, PX = S.x, PZ = S.z;
  [-.16, 0, .16].forEach(function (lx, j) { dPZ(PX, PY, PZ, a, lx, y0, 0, .14, .05, S.sw, j % 2 ? SW_WD2 : SW_WD1); });   // seat slats
  [-1, 1].forEach(function (s2) {
    var lz = s2 * (S.sw / 2 - .05);
    dPZ(PX, PY, PZ, a, 0, y0 - .06, lz, .56, .06, .07, SW_DK);   // runner under the seat
    dPZ(PX, PY, PZ, a, -.27, y0 + .33, lz, .06, .66, .06, SW_DK);   // backrest post
    dPZ(PX, PY, PZ, a, -.02, y0 + .26, s2 * (S.sw / 2 - .03), .56, .045, .08, SW_WD1);   // armrest
    dPZ(PX, PY, PZ, a, .24, y0 + .13, lz, .05, .26, .05, SW_DK);   // front post
  });
  dPZ(PX, PY, PZ, a, 0, y0 - .06, 0, .07, .06, S.sw, SW_DK);
  [.2, .36, .52].forEach(function (ly, j) { dPZ(PX, PY, PZ, a, -.27, y0 + ly, 0, .04, .11, S.sw - .12, j % 2 ? SW_WD2 : SW_WD1); });   // backrest slats
  dPZ(PX, PY, PZ, a, -.27, y0 + .66, 0, .07, .06, S.sw, SW_WD1);
  dPZ(PX, PY, PZ, a, .03, y0 + .045, -.45, .44, .035, .56, [.78, .14, .28]);   // a red blanket where she sits
  dPZ(PX, PY, PZ, a, .03, y0 + .07, .45, .4, .07, .52, [.97, .55, .7]);   // a pink cushion for whoever sits next to her
  dPZ(PX, PY, PZ, a, -.2, y0 + .3, .45, .1, .3, .46, [.97, .55, .7]);
  for (i = 0; i < 7; i++) { z = -.78 + i * .26; dPZ(PX, PY, PZ, a, -.3, y0 + .73, z, .05, .05, .05, GBULBS[(i + 2) % GBULBS.length], .55 + .4 * Math.sin(tm * 2.6 + i * 1.3)); }   // fairy lights on the backrest
  bindGeo(octa);
}

/* ===== The grand finale: the closing love letter, shown on top of the garden while she watches the fireworks from the bench ===== */
var finaleOn = false, finaleReady = false, finaleDone = false, finaleEl = null, finaleTimer = 0, finaleHeartT = 0, finalePageT = 0;
var FINALE_PAGES = [
  { t: ["And with this, the game is finished 🎮✨"] },
  { t: ["I hope I managed to make you smile 😊", "and to give you the best birthday gift 🎁💝"] },
  { t: ["You're the best thing that ever happened to me 🌍💖", "and I truly, deeply love you so much...", "even more than myself 🥺💞"] },
  { t: ["I wish I could have been with you on your birthday 🎂", "and spent it together 🤍", "but we will, very soon 😌✨ haha"] },
  { t: ["And hey there... 🥹💕"] },
  { t: ["Just know that I love you more than anything 💖", "I will be the partner you always needed 🤝💞", "the father you wished for 🧸", "the brother you'd run to, so he'd protect you 🛡️", "and the friend you always needed 🫶"] },
  { t: ["and lastly, and most importantly...", "the husband you'll never have to worry about anything with 💍💖🤍"], big: 1 },
  { t: ["HAAAPPPPYYYY BIRTHDAY BABYYYYYYYYYYY!!!", "\uD83C\uDF82\uD83C\uDF89\uD83D\uDC96\uD83C\uDF89\uD83C\uDF82"], last: 1 }
];
function finaleInit() {
  if (finaleEl) return;
  var st = document.createElement("style");
  st.textContent = "#finale{position:fixed;inset:0;z-index:7;pointer-events:none;opacity:0;transition:opacity 1.6s ease;overflow:hidden;background:radial-gradient(ellipse at center,rgba(60,14,48,.5),rgba(14,6,30,.72));backdrop-filter:blur(3px)}" +
    "#finale.on{opacity:1}" +
    "#finale .fn-card{z-index:2;position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);width:min(92vw,860px);text-align:center;color:#fff;font-family:Fredoka,'Trebuchet MS',sans-serif;transition:opacity .9s ease}" +
    "#finale .fn-card.out{opacity:0}" +
    "#finale .fn-l{display:block;margin:12px 0;font-size:clamp(20px,3.6vw,38px);font-weight:500;line-height:1.3;text-shadow:0 0 18px rgba(255,150,200,.85),0 2px 10px rgba(0,0,0,.6);opacity:0;animation:fnIn 1.1s ease forwards}" +
    "#finale .fn-card.big .fn-l{font-size:clamp(22px,4.2vw,44px);font-weight:600}" +
    "#finale .fn-card.last .fn-l:first-child{font-size:clamp(26px,5.6vw,62px);font-weight:600;line-height:1.1;background:linear-gradient(90deg,#ffe29a,#ff9fb8,#ffd1ff,#ffe29a);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;text-shadow:none;filter:drop-shadow(0 0 16px rgba(255,150,200,.9));animation:fnIn 1.1s ease forwards,fnShine 4s linear infinite;word-break:break-word}" +
    "#finale .fn-card.last .fn-l:nth-child(2){font-size:clamp(30px,5vw,56px);animation:fnIn 1.1s ease forwards,fnBeat 1s ease-in-out infinite}" +
    "#finale .fn-hint{z-index:3;position:absolute;left:50%;bottom:7%;transform:translateX(-50%);padding:12px 28px;border-radius:999px;font:600 clamp(16px,2.6vw,24px) Fredoka,sans-serif;color:#3a2230;background:linear-gradient(135deg,#ffe29a,#ffb0c4);box-shadow:0 0 30px rgba(255,170,200,.8);opacity:0;transition:opacity 1s ease}" +
    "#finale .fn-hint.on{opacity:1;animation:fnPulse 1.5s ease-in-out infinite}" +
    ".fn-heart{position:absolute;bottom:-60px;pointer-events:none;will-change:transform;animation:fnRise linear forwards;filter:drop-shadow(0 0 8px rgba(255,120,180,.8))}" +
    "@keyframes fnIn{from{opacity:0;transform:translateY(14px) scale(.96)}to{opacity:1;transform:none}}" +
    "@keyframes fnRise{0%{transform:translate(0,0) rotate(-8deg);opacity:0}10%{opacity:1}50%{transform:translate(var(--sx),-55vh) rotate(8deg)}100%{transform:translate(calc(var(--sx) * -.6),-118vh) rotate(-8deg);opacity:0}}" +
    "@keyframes fnShine{to{background-position:300% 0}}@keyframes fnBeat{0%,100%{transform:scale(1)}20%{transform:scale(1.18)}40%{transform:scale(1)}60%{transform:scale(1.12)}}" +
    "@keyframes fnPulse{0%,100%{transform:translateX(-50%) scale(1)}50%{transform:translateX(-50%) scale(1.07)}}";
  document.head.appendChild(st);
  finaleEl = document.createElement("div"); finaleEl.id = "finale";
  finaleEl.innerHTML = '<div class="fn-card" id="fnCard"></div><div class="fn-hint" id="fnHint">Press E to continue ✨💖</div>';
  document.body.appendChild(finaleEl);
}
function finaleHearts(n, fast) {
  var HE = ["💖", "💗", "💕", "💞", "❤️", "🩷", "💓", "✨", "💝"];
  for (var i = 0; i < n; i++) {
    var h = document.createElement("span"), dur = (fast ? 4 : 7) + Math.random() * (fast ? 4 : 7);
    h.className = "fn-heart"; h.textContent = HE[Math.floor(Math.random() * HE.length)];
    h.style.left = Math.random() * 100 + "%"; h.style.fontSize = (16 + Math.random() * 34) + "px"; h.style.setProperty("--sx", (Math.random() * 120 - 60) + "px");
    h.style.animationDuration = dur + "s"; h.style.animationDelay = (fast ? Math.random() * 1.2 : 0) + "s";
    h.addEventListener("animationend", function () { if (this.parentNode) this.parentNode.removeChild(this); });
    finaleEl.appendChild(h);
  }
}
function finalePage(i) {
  if (!finaleOn) return;
  if (paused) { finalePageT = setTimeout(function () { finalePage(i); }, 500); return; }
  var card = $("fnCard"), P = FINALE_PAGES[i], len = 0, html = "";
  card.classList.add("out");
  setTimeout(function () {
    if (!finaleOn) return;
    P.t.forEach(function (line, k) { len += line.length; html += '<span class="fn-l" style="animation-delay:' + (k * 1.2 + .1) + 's">' + line + '</span>'; });
    card.className = "fn-card" + (P.big ? " big" : "") + (P.last ? " last" : ""); card.innerHTML = html;
    if (P.big) finaleHearts(14, true);
    if (P.last) { finaleHearts(70, true); launchConfetti(); miniConfetti(); finalePageT = setTimeout(function () { finaleReady = true; $("fnHint").classList.add("on"); finaleHearts(30, true); }, 4200); return; }
    finalePageT = setTimeout(function () { finalePage(i + 1); }, 800 + (P.t.length - 1) * 1200 + 2000 + len * 34);
  }, i === 0 ? 0 : 900);
}
function startFinale() {
  if (finaleDone || finaleOn) return;
  if (paused) { finaleTimer = setTimeout(startFinale, 1000); return; }
  if ((stage !== "bench" && stage !== "swing") || benchAnim || panelOpen) { finaleTimer = setTimeout(startFinale, 2500); return; }
  finaleInit(); if (!gwOn) toggleFireworks();
  finaleOn = true; updateHud(); finaleReady = false; $("fnHint").classList.remove("on");
  promptEl.classList.add("hidden"); hudEl.style.visibility = "hidden"; hintEl.style.visibility = "hidden";
  finaleEl.classList.add("on"); finaleHeartT = setInterval(function () { if (!paused) finaleHearts(1, false); }, 380); finaleHearts(10, true);
  finalePage(0);
}
function endFinale() {
  if (!finaleOn || !finaleReady) return;
  finaleOn = false; finaleDone = true; gwLite = true; clearInterval(finaleHeartT); clearTimeout(finalePageT);
  finaleEl.classList.remove("on"); hudEl.style.visibility = ""; hintEl.style.visibility = "";
  $("fnHint").classList.remove("on");
  setTimeout(function () {   // after the fade: remove everything the finale layer was still animating (blur, shining text, hearts)
    if (!finaleEl) return; $("fnCard").innerHTML = ""; finaleEl.querySelectorAll(".fn-heart").forEach(function (h) { h.remove(); });
    finaleEl.style.display = "none"; if (confettiEl) confettiEl.innerHTML = "";
  }, 1800);
  if (stage === "bench") standUp(); updateHud(); showToast("Happy birthday, my love! 💖 The garden is all yours 🎄❄️");
}

/* ===== Garden fireworks: the button in the garden starts a never-ending show ===== */
var gwLite = false;   // after the finale the show keeps going, but lighter, so the game stays smooth
var GW = [], GR = [], gwN = 0, GWMAX = 7000, gwBuf = gl.createBuffer(), gwArr = new Float32Array(GWMAX * 8), gwOn = false, gwNext = 0, gwFlash = [0, 0, 0];
function gwAdd(p) { if (GW.length >= GWMAX) return; p.age = 0; p.ph = Math.random() * 6.28; GW.push(p); }
function toggleFireworks() {
  gwOn = !gwOn; gwNext = 0;
  showToast(gwOn ? "Fireworks! \uD83C\uDF86\uD83D\uDC96 Look up at the sky" : "The fireworks are resting \uD83C\uDF19");
  var f = focus; focus = null; setFocus(f);
}
function gwLaunch() {
  var x, z, ang, dist, h = Math.random();
  if (player.x < -4.6 && Math.random() < .8) { ang = player.yaw + (Math.random() - .5) * 1.7; dist = 9 + Math.random() * 11; x = player.x + Math.sin(ang) * dist; z = player.z - Math.cos(ang) * dist; }   // mostly in front of her
  else { x = -9 - Math.random() * 12; z = (Math.random() - .5) * 20; }
  GR.push({ x: clamp(x, -30, -7), z: clamp(z, -16, 16), H: 9 + Math.random() * 5, t: 0, D: 1.1 + Math.random() * .4, c1: hsv(h, .85, 1), c2: hsv(h + .4 + Math.random() * .2, .8, 1) });
}
function gwBurst(r) {
  var y = GROUND + .1 + r.H, c = r.c1, c2 = r.c2, i, j, a, sp, th, ph, T = Math.random(), type = T < .22 ? "heart" : T < .4 ? "ring" : T < .55 ? "willow" : T < .8 ? "peony" : "double";
  if (type === "heart") {   // a glowing heart facing her
    var vx = player.x - r.x, vz = player.z - r.z, vl = Math.sqrt(vx * vx + vz * vz) || 1, rx = -vz / vl, rz = vx / vl;
    var HN = gwLite ? 44 : 72;
    for (j = 0; j < 2; j++) for (i = 0; i < HN; i++) {
      a = i / HN * 6.2832; var sc = j ? .55 : 1, hx = 16 * Math.pow(Math.sin(a), 3) / 17 * sc, hy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 * sc;
      gwAdd({ x: r.x, y: y, z: r.z, vx: rx * hx * 10, vy: hy * 10, vz: rz * hx * 10, c: j ? c2 : c, life: 3, size: .55, g: .7, k: 1.3 });
    }
  } else if (type === "ring") {
    var ta = Math.random() * 3.14, tb = (Math.random() - .5) * 1.2, e1 = [Math.cos(ta), 0, Math.sin(ta)], e2 = [-Math.sin(ta) * Math.sin(tb), Math.cos(tb), Math.cos(ta) * Math.sin(tb)];
    var RN = gwLite ? 70 : 120;
    for (i = 0; i < RN; i++) {
      a = i / RN * 6.2832; var ca = Math.cos(a) * 10.5, sa = Math.sin(a) * 10.5;
      gwAdd({ x: r.x, y: y, z: r.z, vx: ca * e1[0] + sa * e2[0], vy: ca * e1[1] + sa * e2[1], vz: ca * e1[2] + sa * e2[2], c: i % 2 ? c : c2, life: 2.4, size: .5, g: 1.2, k: 1.4 });
    }
  } else {
    var wil = type === "willow", n = (wil ? 150 : 210) * (gwLite ? .55 : 1) | 0;
    for (i = 0; i < n; i++) {
      th = Math.random() * 6.283; ph = Math.acos(2 * Math.random() - 1); sp = (wil ? 7.5 : 11) * (.45 + .55 * Math.random());
      var inner = type === "double" && i % 3 === 0; if (inner) sp *= .55;
      gwAdd({ x: r.x, y: y, z: r.z, vx: Math.sin(ph) * Math.cos(th) * sp, vy: Math.cos(ph) * sp, vz: Math.sin(ph) * Math.sin(th) * sp, c: wil ? [1, .78, .35] : inner ? c2 : i % 7 === 0 ? [1, 1, 1] : c,
        life: wil ? 3.6 + Math.random() : 2 + Math.random() * 1.2, size: wil ? .38 : .45, g: wil ? 1.6 : 2.2, k: wil ? 1.9 : 1.5 });
    }
  }
  popSound(false, .55);
  for (j = 0; j < 3; j++) gwFlash[j] = Math.min(.5, gwFlash[j] + c[j] * .28);   // the whole garden flashes in the colour of the burst
}
function gwUpdate(dt, tm) {
  var i, p, w = 0, o, a, sz, dm, fd = Math.exp(-3.5 * dt);
  gwFlash[0] *= fd; gwFlash[1] *= fd; gwFlash[2] *= fd;
  if (gwOn && stage !== "sky" && stage !== "intro" && stage !== "waking") {
    gwNext -= dt;
    if (gwNext <= 0) { gwLaunch(); if (!gwLite && Math.random() < .25) gwLaunch(); gwNext = gwLite ? 1.5 + Math.random() * 1.5 : .55 + Math.random() * .9; }
  }
  for (i = GR.length - 1; i >= 0; i--) {   // rockets: rise with a glowing trail, then burst
    var r = GR[i], u; r.t += dt; u = Math.min(1, r.t / r.D);
    var ry = GROUND + .1 + r.H * (1 - (1 - u) * (1 - u));
    gwAdd({ x: r.x, y: ry, z: r.z, vx: 0, vy: 0, vz: 0, c: [1, .95, .8], life: .07, size: .85, g: 0, k: 0 });
    gwAdd({ x: r.x + (Math.random() - .5) * .08, y: ry, z: r.z, vx: 0, vy: -.8, vz: 0, c: [1, .65, .3], life: .7, size: .45, g: 1, k: 1 });
    if (u >= 1) { GR.splice(i, 1); gwBurst(r); }
  }
  for (i = 0; i < GW.length; i++) {
    p = GW[i]; p.age += dt; if (p.age >= p.life) continue;
    p.vy -= p.g * dt; dm = Math.exp(-p.k * dt); p.vx *= dm; p.vy *= dm; p.vz *= dm;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    a = Math.pow(1 - p.age / p.life, 1.4) * (.75 + .25 * Math.sin(tm * 28 + p.ph)); sz = p.size * (1 - .35 * p.age / p.life);
    GW[w++] = p; o = (w - 1) * 8;
    gwArr[o] = p.x; gwArr[o + 1] = p.y; gwArr[o + 2] = p.z; gwArr[o + 3] = sz; gwArr[o + 4] = p.c[0]; gwArr[o + 5] = p.c[1]; gwArr[o + 6] = p.c[2]; gwArr[o + 7] = a;
  }
  GW.length = w; gwN = w;
}

/* ===== Snowball fight: hold click or F to charge a heavy throw; a button in the garden calls three snowman enemies ===== */
var balls = [], eballs = [], puffs = [], lastThrow = 0, regrowAt = 0, snowHinted = false;
var charging = false, chargeStart = 0, chargeBar = null, chargeFill = null, CHARGE_FULL = .8;   // seconds of holding for a heavy throw
var enemies = [], snowBattleOn = false, battleHud = null, pvx = 0, pvz = 0, lastPX = 0, lastPZ = 0;
var ENEMY_LOOKS = [{ scarf: [.85, .15, .2], hat: 0, hc: [.85, .15, .2] }, { scarf: [.3, .55, 1], hat: 1, hc: [.3, .55, 1] }, { scarf: [.2, .7, .4], hat: 1, hc: [.9, .2, .25] }];
var ARENA = { x0: -20.2, x1: -5.8, z0: -10, z1: 10 };   // where the enemy snowmen may roam
function inGardenArea() { return player.x < GARDEN.x1 - .1; }
function canThrow() { return stage === "playing" && !panelOpen && inGardenArea(); }
function worldHit(s) {   // ground, fence, cottage wall and garden props stop a ball
  var G = GARDEN, j;
  if (s.y <= GROUND + .08 || s.t > 6) return true;
  if (s.y < G.fence + .1 && (s.x < G.x0 + .1 || s.z < G.z0 + .1 || s.z > G.z1 - .1)) return true;
  if (s.x > -4.3 && s.y < ROOM.h) return true;
  for (j = 0; j < GARDEN_COLS.length; j++) { var c = GARDEN_COLS[j]; if (s.x > c.a && s.x < c.b && s.z > c.c && s.z < c.d && s.y < 2.2) return true; }
  return false;
}
function showChargeBar(level) {   // level 0 hides the bar; 1 = full (heavy throw ready)
  if (!chargeBar) {
    chargeBar = document.createElement("div");
    chargeBar.style.cssText = "position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:3;pointer-events:none;width:190px;height:14px;border-radius:999px;background:rgba(12,14,30,.62);border:1px solid rgba(255,255,255,.25);overflow:hidden;display:none";
    chargeFill = document.createElement("div"); chargeFill.style.cssText = "height:100%;width:0;border-radius:999px";
    chargeBar.appendChild(chargeFill); document.body.appendChild(chargeBar);
  }
  chargeBar.style.display = level > 0 ? "block" : "none";
  chargeFill.style.width = Math.round(level * 100) + "%";
  chargeFill.style.background = level >= 1 ? "linear-gradient(90deg,#ffe29a,#ff9fb8)" : "linear-gradient(90deg,#bfe3ff,#ffffff)";
  chargeBar.style.boxShadow = level >= 1 ? "0 0 14px rgba(255,200,140,.9)" : "none";
}
function startCharge() {
  var now = performance.now() / 1000;
  if (charging || !canThrow() || now < regrowAt + .2) return;
  charging = true; chargeStart = now;
}
function releaseCharge() {
  if (!charging) return;
  charging = false; showChargeBar(0);
  throwBall(performance.now() / 1000 - chargeStart >= CHARGE_FULL);
}
function cancelCharge() { charging = false; showChargeBar(0); }
function throwBall(heavy) {
  var now = performance.now() / 1000;
  if (!canThrow()) return;
  lastThrow = now; regrowAt = now + (heavy ? .85 : .5);
  var cp = Math.cos(player.pitch), sp = Math.sin(player.pitch), cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
  var fx = sy * cp, fy = sp, fz = -cy * cp, v = heavy ? 24 : 11;
  balls.push({ x: player.x + fx * .45, y: player.y - .15 + fy * .45, z: player.z + fz * .45, vx: fx * v, vy: fy * v + (heavy ? 1.6 : 1.2), vz: fz * v, t: 0, heavy: !!heavy, dmg: heavy ? 99 : 1 }); sfxThrow(!!heavy);
}
function splat(x, y, z, n) {
  for (var i = 0; i < (n || 9); i++) {
    var a = Math.random() * 6.283, sp = .8 + Math.random() * 1.6;
    puffs.push({ x: x, y: y, z: z, vx: Math.cos(a) * sp, vy: .8 + Math.random() * 1.8, vz: Math.sin(a) * sp, t: 0, life: .5 + Math.random() * .3, r: .04 + Math.random() * .04 });
  }
}
function enemyThrow(e) {   // arcs a snowball toward where the player is heading (it never hurts her; it just bursts near her)
  var sx = e.x + Math.cos(e.ang) * .4, sy = GROUND + 1.8 * e.s, sz = e.z + Math.sin(e.ang) * .4, T = 1, tx, tz, i;
  for (i = 0; i < 2; i++) { tx = player.x + pvx * T * .8; tz = player.z + pvz * T * .8; T = clamp(Math.sqrt((tx - sx) * (tx - sx) + (tz - sz) * (tz - sz)) / 8, .5, 1.7); }
  tx += (Math.random() - .5) * 1.0; tz += (Math.random() - .5) * 1.0;
  var ty = player.y - .3 + (Math.random() - .5) * .5, dx = tx - sx, dy = ty - sy, dz = tz - sz;
  eballs.push({ x: sx, y: sy, z: sz, vx: dx / T, vy: (dy + 4.5 * T * T) / T, vz: dz / T, t: 0 }); sfxThrow(false, sx, sz);
}
/* ===== Battle sound effects: built from noise and tones, so no audio files are needed. Quieter when far away. ===== */
var noiseBuf1 = null;
function sfxCtx() {
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC || muted || volume <= 0 || paused) return null;
    audioCtx = audioCtx || new AC(); if (audioCtx.state === "suspended") audioCtx.resume();
    if (!noiseBuf1) { var len = Math.floor(audioCtx.sampleRate * 1.5), d, i; noiseBuf1 = audioCtx.createBuffer(1, len, audioCtx.sampleRate); d = noiseBuf1.getChannelData(0); for (i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    return audioCtx;
  } catch (e) { return null; }
}
function sfxVol(x, z) { var g = Math.min(1, volume / .7); if (x !== undefined) g /= 1 + .11 * Math.sqrt((x - player.x) * (x - player.x) + (z - player.z) * (z - player.z)); return g; }
function sfxNoise(c, t, dur, type, f0, f1, q, gain) {   // a burst of filtered noise whose filter sweeps from f0 to f1
  var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noiseBuf1; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(.012, dur * .3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(c.destination); src.start(t, Math.random() * .8, dur + .05);
}
function sfxTone(c, t, dur, f0, f1, gain, type) {   // a short pitch glide
  var o = c.createOscillator(), g = c.createGain();
  o.type = type || "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + .05);
}
function sfxThrow(heavy, x, z) {   // "fwoosh" of a snowball leaving a hand
  var c = sfxCtx(); if (!c) return; var t = c.currentTime + .005, v = sfxVol(x, z);
  if (heavy) { sfxNoise(c, t, .34, "bandpass", 300, 1500, .9, .6 * v); sfxTone(c, t, .22, 190, 80, .12 * v); }
  else sfxNoise(c, t, .2, "bandpass", 700, 2400, 1, .4 * v);
}
function sfxHit(heavy, x, z) {   // a snowball smacking into a snowman: soft thud plus a crunch
  var c = sfxCtx(); if (!c) return; var t = c.currentTime + .005, v = sfxVol(x, z);
  sfxTone(c, t, .14, heavy ? 150 : 120, 50, (heavy ? .65 : .5) * v);
  sfxNoise(c, t, .16, "lowpass", 1800, 300, .7, (heavy ? .75 : .55) * v);
  sfxNoise(c, t, .09, "bandpass", 3200, 1800, 1.2, (heavy ? .4 : .25) * v);
}
function sfxPuff(x, z, heavy, m) {   // a snowball bursting on the ground or a wall
  var c = sfxCtx(); if (!c) return; var t = c.currentTime + .005, v = sfxVol(x, z) * (m || 1);
  sfxNoise(c, t, heavy ? .18 : .12, "lowpass", 1600, 400, .7, (heavy ? .35 : .24) * v);
  sfxNoise(c, t, .06, "bandpass", 2600, 1600, 1.2, .1 * v);
}
function sfxThud(x, z) {   // a big piece of snowman landing
  var c = sfxCtx(); if (!c) return; var t = c.currentTime + .005, v = sfxVol(x, z);
  sfxTone(c, t, .12, 100, 42, .4 * v); sfxNoise(c, t, .14, "lowpass", 1200, 250, .7, .45 * v);
}
function sfxDeath(x, z) {   // the snowman falls apart: a big poof, a cartoon "womp" and crumbling snow
  var c = sfxCtx(); if (!c) return; var t = c.currentTime + .005, v = sfxVol(x, z), i;
  sfxNoise(c, t, .65, "lowpass", 1500, 150, .7, .9 * v);
  sfxTone(c, t, .6, 340, 65, .34 * v, "triangle");
  for (i = 0; i < 6; i++) sfxNoise(c, t + .05 + i * .075 + Math.random() * .04, .1, "bandpass", 2800 + Math.random() * 1500, 1500, 1.3, .3 * v);
}

/* ===== A defeated snowman falls apart: head pops off, hat and scarf fly, the middle rolls away, the base squashes ===== */
function explodeSnowman(e, b) {
  var s = e.s, L = e.look, a0 = e.ang, fx = Math.cos(a0), fz = Math.sin(a0), sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz) || 1, dx = b.vx / sp, dz = b.vz / sp, pw = b.heavy ? 1.5 : 1;
  var SWc = [.97, .98, 1], COAL = [.1, .08, .12], BROWN = [.4, .27, .18], DARK = [.12, .1, .14], parts = [];
  function rnd(k) { return (Math.random() - .5) * k; }
  function surf(R, hc, q, h) { return Math.sqrt(Math.max(0, R * R - q * q - (h - hc) * (h - hc))); }
  function mk(sh, f, q, h, w, hh, d, col, em, vel, wa, extra) {
    var o = { sh: sh, f: f, q: q, h: h, x: e.x + (fx * f - fz * q) * s, y: GROUND + h * s, z: e.z + (fz * f + fx * q) * s, sx: w * s, sy: hh * s, sz: d * s, c: col, em: em || 0,
      vx: vel[0], vy: vel[1], vz: vel[2], a: a0, wa: wa || 0, kids: [], r: Math.max(.05, hh * s / 2), snd: 0 };
    if (extra) for (var k in extra) o[k] = extra[k];
    parts.push(o); return o;
  }
  function kid(p, sh, f, q, h, w, hh, d, col, em) { p.kids.push({ sh: sh, rf: (f - p.f) * s, rq: (q - p.q) * s, rh: (h - p.h) * s, sx: w * s, sy: hh * s, sz: d * s, c: col, em: em || 0 }); }
  mk("s", 0, 0, .4, .86, .8, .86, SWc, 0, [0, 0, 0], 0, { sq: 1, qx: 1, qy: 1 });   // base: squashes flat
  var mid = mk("s", 0, 0, 1.08, .62, .58, .62, SWc, 0, [dx * 1.6 * pw + rnd(.6), 1.3, dz * 1.6 * pw + rnd(.6)], rnd(2), { big: 1 });   // middle: drops and rolls away
  [.92, 1.08, 1.24].forEach(function (h) { kid(mid, "s", surf(.31, 1.08, 0, h) - .005, 0, h, .06, .06, .06, COAL); });
  var head = mk("s", 0, 0, 1.6, .44, .42, .44, SWc, 0, [dx * 3.2 * pw + rnd(1), 3.6 + pw, dz * 3.2 * pw + rnd(1)], rnd(8), { big: 1 });   // head: pops off and bounces
  kid(head, "s", surf(.22, 1.6, 0, 1.58) + .08, 0, 1.58, .22, .06, .06, [1, .5, .1]);
  [-.07, .07].forEach(function (q) { kid(head, "s", surf(.22, 1.6, q, 1.66) - .005, q, 1.66, .045, .045, .045, COAL); });
  [-.1, -.05, 0, .05, .1].forEach(function (q) { var h = 1.51 + Math.abs(q) * .4; kid(head, "s", surf(.22, 1.6, q, h) - .005, q, h, .03, .03, .03, COAL); });
  var sc = mk("s", 0, 0, 1.38, .4, .12, .4, L.scarf, 0, [rnd(1.5), 2.4, rnd(1.5)], rnd(5));   // scarf
  kid(sc, "s", .16, .1, 1.18, .08, .3, .1, L.scarf);
  if (L.hat === 1) { var bn = mk("s", 0, 0, 1.78, .5, .32, .5, L.hc, 0, [dx * 2 + rnd(1.2), 5.2, dz * 2 + rnd(1.2)], 11);   // woolly hat
    kid(bn, "s", 0, 0, 1.96, .12, .12, .12, [1, 1, 1], .2);
  } else { var th = mk("n", 0, 0, 1.9, .3, .3, .3, DARK, 0, [dx * 2 + rnd(1.2), 5.4, dz * 2 + rnd(1.2)], 12, { r: .14 * s });   // top hat
    kid(th, "c", 0, 0, 1.83, .34, .03, .34, DARK); kid(th, "c", 0, 0, 1.99, .22, .28, .22, DARK); kid(th, "c", 0, 0, 1.9, .225, .05, .225, L.hc);
  }
  [-.52, .52].forEach(function (q) { mk("c", 0, q, 1.12, .04, .04, .5, BROWN, 0, [rnd(2.5) + dx, 2.2, rnd(2.5) + dz], rnd(9), { r: .05 * s }); });   // stick arms
  e.parts = parts; e.puffed = false;
}
function updateParts(e, dt) {
  var done = e.t > 1.7 && !e.puffed;
  e.parts.forEach(function (o) {
    if (o.sq) { var u = clamp(e.t / .4, 0, 1); o.qy = 1 - .6 * u * (2 - u); o.qx = 1 + (1 - o.qy) * .45; o.y = GROUND + o.sy * o.qy / 2; if (done) splat(o.x, GROUND + .2, o.z, 12); return; }
    o.vy -= 9.5 * dt; o.x = clamp(o.x + o.vx * dt, -21.6, -4.8); o.y += o.vy * dt; o.z = clamp(o.z + o.vz * dt, -10.5, 10.5); o.a += o.wa * dt; o.snd -= dt;
    if (o.y < GROUND + o.r) {
      o.y = GROUND + o.r;
      if (o.vy < -1.6 && o.big && o.snd <= 0) { sfxThud(o.x, o.z); splat(o.x, GROUND + .05, o.z, 6); o.snd = .3; }
      o.vy = o.vy < -.9 ? -o.vy * .32 : 0; var fr = Math.exp(-3 * dt); o.vx *= fr; o.vz *= fr; o.wa *= fr;
    }
    if (done && o.big) splat(o.x, GROUND + .2, o.z, 10);
  });
  if (done) { e.puffed = true; sfxPuff(e.x, e.z, true, 1.2); }
}
function drawParts(shape) {   // draws the falling-apart pieces: "s" = rounded pieces, "c" = boxes
  enemies.forEach(function (e) {
    if (e.state !== "dying" || !e.parts) return;
    var fd = clamp((2.2 - e.t) / .5, 0, 1); if (fd <= 0) return;
    e.parts.forEach(function (o) {
      var qx = o.sq ? o.qx : 1, qy = o.sq ? o.qy : 1, ca = Math.cos(o.a), sa = Math.sin(o.a);
      if (o.sh === shape) drawInst(inst(o.x, o.y, o.z, o.sx * qx * fd, o.sy * qy * fd, o.sz * qx * fd, o.c, o.em, -o.a));
      o.kids.forEach(function (k) {
        if (k.sh === shape) drawInst(inst(o.x + (ca * k.rf - sa * k.rq) * fd, o.y + k.rh * fd, o.z + (sa * k.rf + ca * k.rq) * fd, k.sx * fd, k.sy * fd, k.sz * fd, k.c, k.em, -o.a));
      });
    });
  });
}

function hitEnemy(e, b, now) {
  var sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz) || 1;
  e.hp -= b.dmg; e.hitT = now; e.hopT = 0; e.wind = 0;
  e.stun = b.heavy ? .6 : .3; e.kx += b.vx / sp * (b.heavy ? 5.5 : 2.6); e.kz += b.vz / sp * (b.heavy ? 5.5 : 2.6);
  if (e.hp <= 0) { e.hp = 0; e.state = "dying"; e.dt = 0; e.t = 0; e.k = 0; explodeSnowman(e, b); sfxDeath(e.x, e.z); splat(e.x, GROUND + 1.0 * e.s, e.z, 26); }
  else { sfxHit(b.heavy, e.x, e.z); splat(b.x, b.y, b.z, b.heavy ? 20 : 12); }
}
function updateBalls(dt) {
  var i, k, st, now = performance.now() / 1000;
  for (i = balls.length - 1; i >= 0; i--) {
    var s = balls[i], n = Math.max(1, Math.ceil(Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz) * dt / .2)), h = dt / n, hit = false, hitEn = false;
    for (st = 0; st < n && !hit; st++) {   // small sub-steps so a fast ball can't skip over a snowman
      s.t += h; s.vy -= 9 * h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
      hit = worldHit(s);
      for (k = 0; !hit && k < enemies.length; k++) {
        var e = enemies[k]; if (e.state !== "alive") continue;
        var ddx = s.x - e.x, ddz = s.z - e.z, rr = .5 * e.s;
        if (ddx * ddx + ddz * ddz < rr * rr && s.y > GROUND + e.jy && s.y < GROUND + e.jy + 1.9 * e.s) { hit = true; hitEn = true; hitEnemy(e, s, now); }
      }
    }
    if (hit) { if (!hitEn) sfxPuff(s.x, s.z, s.heavy); if (!s.heavy || worldHit(s)) splat(s.x, Math.max(s.y, GROUND + .1), s.z, s.heavy ? 14 : 9); balls.splice(i, 1); }
  }
  for (i = eballs.length - 1; i >= 0; i--) {
    var q = eballs[i]; q.t += dt; q.vy -= 9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    var pdx = q.x - player.x, pdz = q.z - player.z, hitP = pdx * pdx + pdz * pdz < .2 && Math.abs(q.y - (player.y - .4)) < .9, hitE = worldHit(q) || hitP;
    if (hitE) {
      splat(q.x, Math.max(q.y, GROUND + .1), q.z); sfxPuff(q.x, q.z, hitP, hitP ? 1.2 : .7); eballs.splice(i, 1);
      if (hitP) faceHit();
    }
  }
  for (i = puffs.length - 1; i >= 0; i--) {
    var u = puffs[i]; u.t += dt; u.vy -= 7 * dt; u.x += u.vx * dt; u.y = Math.max(GROUND + .03, u.y + u.vy * dt); u.z += u.vz * dt;
    if (u.t > u.life) puffs.splice(i, 1);
  }
}
/* ===== Snowball in the face: a snow splat sticks to the screen, slides down and melts; the view shakes a little ===== */
var faceHitEl = null, faceHitCount = 0;
function faceHit() {
  try {
    if (!faceHitEl) {
      var st = document.createElement("style");
      st.textContent =
        "@keyframes fhSplat{0%{transform:translate(-50%,-50%) scale(.45);opacity:0}8%{transform:translate(-50%,-50%) scale(1.08);opacity:1}16%{transform:translate(-50%,-50%) scale(1)}62%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(-50%,6vh) scale(1.04,1.18);opacity:0}}" +
        "@keyframes fhFlash{0%{opacity:.55}100%{opacity:0}}" +
        "@keyframes fhBit{0%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.3);opacity:0}}" +
        "@keyframes fhShake{0%{transform:translate(0,0)}20%{transform:translate(-7px,4px)}40%{transform:translate(6px,-3px)}60%{transform:translate(-4px,2px)}80%{transform:translate(2px,-1px)}100%{transform:translate(0,0)}}" +
        "#view.fhShake{animation:fhShake .32s ease-out}";
      document.head.appendChild(st);
      faceHitEl = document.createElement("div");
      faceHitEl.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;z-index:5;pointer-events:none;overflow:hidden";
      document.body.appendChild(faceHitEl);
    }
    if (faceHitCount >= 4) return;
    faceHitCount++;
    var cx = 30 + Math.random() * 40, cy = 28 + Math.random() * 30, sz = 42 + Math.random() * 12, i, h = "";
    var fl = document.createElement("div");   // cold white flash
    fl.style.cssText = "position:absolute;inset:0;background:radial-gradient(circle at " + cx + "% " + cy + "%,rgba(255,255,255,.95),rgba(220,235,255,.35) 55%,rgba(255,255,255,0) 80%);animation:fhFlash .28s ease-out forwards";
    faceHitEl.appendChild(fl);
    var sp = document.createElement("div");   // the splat: one big blob plus a few clumps, with a soft blue shade so it reads as snow
    var blobs = [], k;
    for (k = 0; k < 14; k++) {   // many overlapping snow clumps, bigger near the centre, so the outline is ragged
      var ang = Math.random() * Math.PI * 2, rad = Math.random() * 30, bx = 50 + Math.cos(ang) * rad, by = 50 + Math.sin(ang) * rad * .9, br = 9 + Math.random() * 13 - rad * .15;
      blobs.push("radial-gradient(circle at " + bx.toFixed(1) + "% " + by.toFixed(1) + "%,rgba(255,255,255,.97) 0,rgba(246,250,255,.96) " + br.toFixed(1) + "%,rgba(226,238,252,.9) " + (br + 2.5).toFixed(1) + "%,rgba(226,238,252,0) " + (br + 4.5).toFixed(1) + "%)");
    }
    for (k = 0; k < 5; k++) {   // a few small flecks around the edge
      var a2 = Math.random() * Math.PI * 2, r2 = 34 + Math.random() * 12;
      blobs.push("radial-gradient(circle at " + (50 + Math.cos(a2) * r2).toFixed(1) + "% " + (50 + Math.sin(a2) * r2).toFixed(1) + "%,#fff 0,#f2f8ff 2.5%,rgba(242,248,255,0) 4%)");
    }
    sp.style.cssText = "position:absolute;left:" + cx + "%;top:" + cy + "%;width:" + sz + "vmin;height:" + sz + "vmin;background:" + blobs.join(",") +
      ";filter:drop-shadow(0 2px 6px rgba(120,160,215,.7));animation:fhSplat 2.6s ease-in forwards";
    faceHitEl.appendChild(sp);
    for (i = 0; i < 14; i++) {   // flying bits of snow
      var b = document.createElement("div"), a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 26, bs = 5 + Math.random() * 9;
      b.style.cssText = "position:absolute;left:" + cx + "%;top:" + cy + "%;width:" + bs + "px;height:" + bs + "px;border-radius:50%;background:#fff;box-shadow:0 0 6px rgba(190,215,255,.9);--dx:" +
        (Math.cos(a) * r).toFixed(1) + "vmin;--dy:" + (Math.sin(a) * r * .8 + 6).toFixed(1) + "vmin;animation:fhBit " + (.45 + Math.random() * .4).toFixed(2) + "s ease-out forwards";
      faceHitEl.appendChild(b); (function (n) { setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 1000); })(b);
    }
    var cv = $("view"); if (cv) { cv.classList.remove("fhShake"); void cv.offsetWidth; cv.classList.add("fhShake"); }
    setTimeout(function () { faceHitCount = Math.max(0, faceHitCount - 1); if (sp.parentNode) sp.parentNode.removeChild(sp); if (fl.parentNode) fl.parentNode.removeChild(fl); }, 2700);
  } catch (e) {}
}
function updateBattleHud() {
  if (!battleHud) {
    battleHud = document.createElement("div");
    battleHud.style.cssText = "position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:3;pointer-events:none;padding:6px 18px;border-radius:999px;background:rgba(12,14,30,.62);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(6px);font:600 18px Fredoka,sans-serif;color:#fff";
    document.body.appendChild(battleHud);
  }
  var left = enemies.filter(function (e) { return e.state !== "dying"; }).length;
  battleHud.style.display = snowBattleOn ? "block" : "none";
  battleHud.textContent = "⛄ Snowmen left: " + left;
}
function startBattle() {
  if (snowBattleOn) { showToast("The snowmen are already here! ⛄"); return; }
  snowBattleOn = true; enemies = []; eballs = [];
  [[-14.5, -4], [-14.5, 4], [-13.5, 0]].forEach(function (p, i) {
    enemies.push({ x: p[0], z: p[1], s: 1.15, hp: 3, maxhp: 3, shown: 1, k: 0, sp: -i * .25, state: "spawning", dt: 0, look: ENEMY_LOOKS[i], cd: 2 + i * .9, tx: p[0], tz: p[1], pick: 1, stuck: 0,
      kx: 0, kz: 0, stun: 0, wind: 0, dodgeCd: 0, jT: 9, jy: 0, hopT: 9, spd: 0, hitT: -9, ang: Math.PI, ph: Math.random() * 6 });
    splat(p[0], GROUND + .3, p[1], 22);
  });
  updateBattleHud();
  showToast("Three snowmen want a snowball fight! Throw snowballs at them ❄️");
}
var victoryEl = null, battleWon = false;
function showVictory() {   // big, centred "victory" banner: dark glass, gold lettering, slow shine
  if (!document.getElementById("vcStyle")) {
    var st = document.createElement("style"); st.id = "vcStyle";
    st.textContent = "@keyframes vcIn{0%{opacity:0;transform:scale(1.7);filter:blur(12px);letter-spacing:.7em}60%{opacity:1;filter:blur(0)}100%{opacity:1;transform:scale(1);filter:blur(0);letter-spacing:.16em}}" +
      "@keyframes vcLine{from{width:0;opacity:0}to{width:min(70vw,620px);opacity:1}}" +
      "@keyframes vcSub{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}" +
      "@keyframes vcShine{to{background-position:300% 0}}" +
      "@keyframes vcOut{to{opacity:0;transform:scale(1.06)}}";
    document.head.appendChild(st);
  }
  if (!victoryEl) {
    victoryEl = document.createElement("div");
    victoryEl.style.cssText = "position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:6;pointer-events:none;text-align:center;width:100vw;padding:6vh 0;background:radial-gradient(ellipse at center,rgba(6,8,22,.72) 0%,rgba(6,8,22,.45) 45%,rgba(6,8,22,0) 72%);font-family:'Segoe UI','Helvetica Neue',Arial,sans-serif;color:#fff";
    document.body.appendChild(victoryEl);
  }
  victoryEl.innerHTML =
    "<div style=\"font-weight:800;font-size:clamp(46px,11vw,132px);line-height:1;letter-spacing:.16em;margin-right:-.16em;background:linear-gradient(100deg,#8a6a2a 0%,#ffe9a8 25%,#d9a94a 45%,#fff3c8 60%,#c8963c 80%,#8a6a2a 100%);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;filter:drop-shadow(0 4px 24px rgba(255,200,90,.55));animation:vcIn 1s cubic-bezier(.2,.8,.2,1) both,vcShine 3.5s linear infinite\">VICTORY</div>" +
    "<div style=\"height:2px;margin:2.2vh auto 2vh;background:linear-gradient(90deg,rgba(255,214,120,0),rgba(255,214,120,.95),rgba(255,214,120,0));animation:vcLine .9s ease .5s both\"></div>" +
    "<div style=\"font-weight:500;font-size:clamp(14px,2.4vw,28px);letter-spacing:.38em;margin-right:-.38em;text-transform:uppercase;color:#f3e3bd;text-shadow:0 2px 14px rgba(0,0,0,.8);animation:vcSub .8s ease .9s both\">All snowmen defeated</div>";
  victoryEl.style.display = "block"; victoryEl.style.animation = "none"; void victoryEl.offsetWidth;
  victoryEl.style.animation = "vcOut .8s ease 3.9s forwards";
  setTimeout(function () { if (victoryEl) victoryEl.style.display = "none"; }, 4800);
}
function victoryShow() {   // fireworks start, and the last mission appears: go and play on the swing
  if (paused) { setTimeout(victoryShow, 1000); return; }
  if (!gwOn) toggleFireworks();
  hintEl.textContent = "\u26C4 Next: build a snowman of your own \uD83C\uDF86";
}
function endBattle() {
  snowBattleOn = false; updateBattleHud(); setFocus(null); battleWon = true;
  setTimeout(function () { showVictory(); miniConfetti(); updateHud(); }, 1100);   // let the last snowman finish falling apart first
  setTimeout(victoryShow, 3900);
}
function eBlocked(x, z, self) {   // is this spot unusable for an enemy snowman?
  var j, k;
  if (x < ARENA.x0 || x > ARENA.x1 || z < ARENA.z0 || z > ARENA.z1) return true;
  for (j = 0; j < GARDEN_COLS.length; j++) { var c = GARDEN_COLS[j]; if (x > c.a - .6 && x < c.b + .6 && z > c.c - .6 && z < c.d + .6) return true; }
  for (k = 0; k < enemies.length; k++) { var o = enemies[k]; if (o !== self && o.state !== "dying" && (o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) < 1.7) return true; }
  var nd = (x - player.x) * (x - player.x) + (z - player.z) * (z - player.z);
  if (nd < 6 && (!self || nd < (self.x - player.x) * (self.x - player.x) + (self.z - player.z) * (self.z - player.z))) return true;   // never walk into the player
  return false;
}
function eMove(e, dx, dz) {
  var moved = false;
  if (!eBlocked(e.x + dx, e.z, e)) { e.x += dx; moved = true; }
  if (!eBlocked(e.x, e.z + dz, e)) { e.z += dz; moved = true; }
  return moved;
}
function eChooseTarget(e) {   // anywhere in the garden: across, in between, closer to the player or further back
  var t, tx, tz, a, r, near = Math.random() < .3, pd;
  for (t = 0; t < 16; t++) {
    if (near) { a = Math.random() * Math.PI * 2; r = 3.5 + Math.random() * 3; tx = clamp(player.x + Math.cos(a) * r, ARENA.x0, ARENA.x1); tz = clamp(player.z + Math.sin(a) * r, ARENA.z0, ARENA.z1); }
    else { tx = ARENA.x0 + Math.random() * (ARENA.x1 - ARENA.x0); tz = ARENA.z0 + Math.random() * (ARENA.z1 - ARENA.z0); }
    pd = (tx - e.x) * (tx - e.x) + (tz - e.z) * (tz - e.z);
    if (pd > 9 && !eBlocked(tx, tz, e)) { e.tx = tx; e.tz = tz; break; }
  }
  e.pick = 2 + Math.random() * 3; e.stuck = 0;
}
function updateEnemies(dt) {
  if (dt > 0) {   // how fast the player is moving, so the snowmen can lead their throws
    pvx = clamp(pvx + ((player.x - lastPX) / dt - pvx) * .25, -6, 6); pvz = clamp(pvz + ((player.z - lastPZ) / dt - pvz) * .25, -6, 6);
  }
  lastPX = player.x; lastPZ = player.z;
  for (var i = enemies.length - 1; i >= 0; i--) {
    var e = enemies[i];
    if (e.state === "spawning") {
      e.sp += dt / .6; var u = clamp(e.sp, 0, 1), c1 = 1.70158, c3 = c1 + 1;
      e.k = e.sp <= 0 ? 0 : 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
      if (e.sp >= 1) { e.state = "alive"; e.k = 1; }
      continue;
    }
    if (e.state === "dying") { e.t += dt; e.k = 0; updateParts(e, dt); if (e.t >= 2.2) enemies.splice(i, 1); continue; }
    e.ang = Math.atan2(player.z - e.z, player.x - e.x);
    e.cd -= dt; e.dodgeCd -= dt; e.stun -= dt; e.pick -= dt; e.hopT += dt; e.shown += (e.hp / e.maxhp - e.shown) * Math.min(1, dt * 8);
    var ox = e.x, oz = e.z;
    if (Math.abs(e.kx) + Math.abs(e.kz) > .05) { eMove(e, e.kx * dt, e.kz * dt); var dec = Math.exp(-5 * dt); e.kx *= dec; e.kz *= dec; }   // knock-back and dodge slides
    if (e.stun <= 0) {
      if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) enemyThrow(e); }
      var dx = e.tx - e.x, dz = e.tz - e.z, d = Math.sqrt(dx * dx + dz * dz), spd = e.wind > 0 ? .6 : 2.3;
      if (d < .3 || e.pick <= 0 || e.stuck > .4 || (e.wind <= 0 && (player.x - e.x) * (player.x - e.x) + (player.z - e.z) * (player.z - e.z) < 9 && e.pick > .8)) eChooseTarget(e);
      else if (!eMove(e, dx / d * spd * dt, dz / d * spd * dt)) e.stuck += dt; else e.stuck = 0;
      if (e.cd <= 0 && e.wind <= 0 && inGardenArea()) { e.wind = .55; e.cd = 2 + Math.random() * 1.6; }   // wind up, then throw
    }
    e.jT += dt; if (e.jT > 1.4 && e.wind <= 0 && e.stun <= 0 && Math.random() < dt * .4) e.jT = 0;   // an occasional jump
    e.jy = e.jT < .7 ? Math.sin(Math.PI * e.jT / .7) * .6 * e.s : 0;
    e.spd += (Math.sqrt((e.x - ox) * (e.x - ox) + (e.z - oz) * (e.z - oz)) / Math.max(dt, .001) - e.spd) * .2;
  }
  if (snowBattleOn) { if (!enemies.some(function (e) { return e.state !== "dying"; })) endBattle(); else updateBattleHud(); }
}
/* ===== Cinematic scenes: the camera flies along a path while Aya just watches (Space, Enter or a tap skips) ===== */
var cine = null, cineNext = null, cineEl = null;
function lookAng(cx, cy, cz, tx, ty, tz) { var dx = tx - cx, dz = tz - cz; return [Math.atan2(dx, -dz), Math.atan2(ty - cy, Math.sqrt(dx * dx + dz * dz))]; }
function cineAt(ks, t) {   // smooth Catmull-Rom path through the key points [time, camX, camY, camZ, lookX, lookY, lookZ]
  var i = 0; while (i < ks.length - 2 && t >= ks[i + 1][0]) i++;
  var a = ks[i], b = ks[i + 1], p0 = ks[Math.max(0, i - 1)], p3 = ks[Math.min(ks.length - 1, i + 2)], u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), u2 = u * u, u3 = u2 * u, out = [];
  for (var d = 1; d <= 6; d++) out.push(.5 * (2 * a[d] + (-p0[d] + b[d]) * u + (2 * p0[d] - 5 * a[d] + 4 * b[d] - p3[d]) * u2 + (-p0[d] + 3 * a[d] - 3 * b[d] + p3[d]) * u3));
  return out;
}
function cineBuild() {
  if (cineEl) return;
  cineEl = document.createElement("div");
  cineEl.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:2;pointer-events:none;display:none";
  cineEl.innerHTML = '<canvas id="cnSnap" style="position:absolute;left:0;top:0;width:100%;height:100%;opacity:0"></canvas><div id="cnVig" style="position:absolute;left:0;top:0;right:0;bottom:0;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 26%,rgba(4,3,8,.9) 100%)"></div>' +
    '<div id="cnFade" style="position:absolute;left:0;top:0;right:0;bottom:0;opacity:0;background:#000"></div>' +
    '<div id="cnTop" style="position:absolute;left:0;right:0;top:0;height:0;background:#000"></div><div id="cnBot" style="position:absolute;left:0;right:0;bottom:0;height:0;background:#000"></div>' +
    '<div id="cnCap" style="position:absolute;left:0;right:0;bottom:13vh;text-align:center;opacity:0;padding:0 6vw;font:600 clamp(18px,3.4vw,34px) Fredoka,sans-serif;letter-spacing:.04em;color:#fff;text-shadow:0 2px 16px rgba(0,0,0,.85)"></div>';
  document.body.appendChild(cineEl);
}
var snowBox = null;
function cineClear(p) {   // pushes the camera out of trees, props, the cottage wall and the fence
  for (var pass = 0; pass < 2; pass++) {
    CINE_TREES.forEach(function (t) { if (p[1] < t.h) { var dx = p[0] - t.x, dz = p[2] - t.z, d = Math.sqrt(dx * dx + dz * dz); if (d < t.r) { if (d < 1e-4) { dx = 1; dz = 0; d = 1; } p[0] = t.x + dx / d * t.r; p[2] = t.z + dz / d * t.r; } } });
    if (p[1] < 3.6) GARDEN_COLS.forEach(function (c) {
      if (c === snowBox) return;
      var m = .9, l = p[0] - (c.a - m), r = (c.b + m) - p[0], f = p[2] - (c.c - m), k = (c.d + m) - p[2];
      if (l > 0 && r > 0 && f > 0 && k > 0) { var mn = Math.min(l, r, f, k); if (mn === l) p[0] = c.a - m; else if (mn === r) p[0] = c.b + m; else if (mn === f) p[2] = c.c - m; else p[2] = c.d + m; }
    });
    if (p[0] > GARDEN.x1 - 1.0) p[0] = GARDEN.x1 - 1.0;
    if (p[1] < 2.8) { p[0] = Math.max(p[0], GARDEN.x0 + 1.2); p[2] = clamp(p[2], GARDEN.z0 + 1.6, GARDEN.z1 - 1.6); }
  }
  return p;
}
function cineFree(x, y, z) { var q = cineClear([x, y, z]); return Math.abs(q[0] - x) < 1e-6 && Math.abs(q[2] - z) < 1e-6; }
function startCine(id) {
  if (reduced || cine || stage !== "playing") return;
  cineBuild();
  var cp = Math.cos(player.pitch), p0 = [player.x, player.y, player.z], L0 = [player.x + Math.sin(player.yaw) * cp * 3, player.y + Math.sin(player.pitch) * 3, player.z - Math.cos(player.yaw) * cp * 3];
  var ks, T, cap, capA, capB, shots = null, vig = null, swell = false, end = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
  if (id === "fire") {   // down to the fire, up to the sign above the fireplace, then back to her eyes
    T = 13.4; cap = CFG.cineFireText || "Your little world is ready 💖"; capA = 9.2; capB = 12.6; vig = [1.2, 2.8, 7.2, 9.8]; swell = true;
    ks = [[0].concat(p0, L0), [2.6, .4, 1.15, 1.4, 0, .5, -3.7], [5.0, .05, .85, -1.3, 0, .45, -3.74], [7.2, 0, .95, -1.3, 0, .95, -3.9], [9.6, 0, 1.85, -.6, 0, 2.35, -4.1], [11.0, 0, 1.8, .4, 0, 2.2, -4.1], [T].concat(p0, L0)];
  } else {   // "garden": a tour made of short scenes with a quick fade between them: snowman, big tree, bench, fireworks, the cottage, the pictures, the cake, the gifts, and last the swing. Every shot is at eye level or tilts up, never down at the ground.
    var C = [SNOW.x, SNOW.z], sx = SWING.x, sz = SWING.z, F = null, dists = [2.6, 2.2, 3.0, 3.4], tries = [0, .4, -.4, .8, -.8, 1.2, -1.2, 1.6, -1.6, 2.0, -2.0, 2.6, -2.6, 3.14], ba = Math.atan2(C[1] - sz, C[0] - sx), di, ti, fx, fz, b0 = Math.atan2(p0[2] - C[1], p0[0] - C[0]), j, SB = null, bd = [4.4, 3.6, 2.8, 0], bx, bz, fdx, fdz, fl, SH, acc = 0;
    for (di = 0; di < dists.length && !F; di++) for (ti = 0; ti < tries.length && !F; ti++) {   // a spot in front of the swing that nothing blocks
      fx = sx + Math.cos(ba + tries[ti]) * dists[di]; fz = sz + Math.sin(ba + tries[ti]) * dists[di];
      if (!hits(fx, fz) && cineFree(fx, 1.58, fz)) F = [fx, fz];
    }
    if (!F) F = [sx + 2.4, sz + 2.4];
    fdx = F[0] - sx; fdz = F[1] - sz; fl = Math.sqrt(fdx * fdx + fdz * fdz) || 1;
    for (j = 0; j < bd.length && !SB; j++) { bx = F[0] + fdx / fl * bd[j]; bz = F[1] + fdz / fl * bd[j]; if (j === bd.length - 1 || (!hits(bx, bz) && cineFree(bx, 1.9, bz))) SB = [bx, bz]; }   // where the last shot starts: back from the swing, in line with where she will stand
    // Shot 1 path: starts exactly where she stands, then glides in one smooth arc around the snowman while pulling back, always looking at it.
    // Before the shot plays, several arcs (both directions, a few sizes) are tested against the real trees and props and the clearest one is used,
    // so the camera never has to be pushed out of anything (that push-out was what made the view jump).
    function snowArc(dir, sweep, R1) {
      var kk = [], n = 6, r0 = Math.sqrt((p0[0] - C[0]) * (p0[0] - C[0]) + (p0[2] - C[1]) * (p0[2] - C[1])), i, v, w, lw, a, r, y;
      for (i = 0; i <= n; i++) {
        v = i / n; w = v * v * (3 - 2 * v); a = b0 + dir * sweep * v; r = r0 + (R1 - r0) * w; y = p0[1] + (1.6 - p0[1]) * w;
        lw = clamp(v / .55, 0, 1); lw = lw * lw * (3 - 2 * lw);   // the view turns toward the snowman during the first half of the move
        kk.push([v, C[0] + Math.cos(a) * r, y, C[1] + Math.sin(a) * r, L0[0] + (C[0] - L0[0]) * lw, L0[1] + (1.5 - L0[1]) * lw, L0[2] + (C[1] - L0[2]) * lw]);
      }
      kk[0] = [0].concat(p0, L0);
      return kk;
    }
    function snowBestArc() {
      var best = null, bestScore = 1e9;
      [1, -1].forEach(function (dir) { [1.0, .8, 1.25].forEach(function (sweep) { [3.3, 2.9, 2.5].forEach(function (R1) {
        var kk = snowArc(dir, sweep, R1), bad = 0, v, s, ea, score;
        for (v = .2; v <= 1.0001; v += .025) { s = cineAt(kk, v); if (!cineFree(s[0], s[1], s[2])) bad++; }
        ea = Math.abs(Math.atan2(Math.sin(b0 + dir * sweep), Math.cos(b0 + dir * sweep)));   // prefer ending on the cottage side, so the lit tree glows behind the snowman
        score = bad * 100 + ea + (3.3 - R1) * .4;
        if (score < bestScore) { bestScore = score; best = kk; }
      }); }); });
      return best;
    }
    // Shot 3 path (the cottage): the original move, or the nearest one that keeps clear of every prop (a lamp post sits right on the old path), so the camera is never pushed and the view never snaps.
    function houseShotKeys() {
      var best = null, bestScore = 1e9;
      [-13.0, -12.5, -12.0, -11.5].forEach(function (x0) { [0, .5, 1, 1.5, -.5].forEach(function (dz) {
        var kk = [[0, x0, 1.7, -3.0 + dz, -4.2, 2.0, -.7], [1, x0 + 2.2, 1.7, -2.4 + dz, -4.2, 2.0, -.7]], bad = 0, v, s, score;
        for (v = 0; v <= 1.0001; v += .025) { s = cineAt(kk, v); if (!cineFree(s[0], s[1], s[2]) || Math.sqrt((s[0] - C[0]) * (s[0] - C[0]) + (s[2] - C[1]) * (s[2] - C[1])) < 1.5) bad++; }
        score = bad * 100 + Math.abs(x0 + 13) + Math.abs(dz) * 1.2;   // stay as close to the original framing as possible
        if (score < bestScore) { bestScore = score; best = kk; }
      }); });
      return best;
    }
    // [seconds, key points [0..1, camX, camY, camZ, lookX, lookY, lookZ], 1 = inside the cottage, seconds to hold still at the start]
    SH = [
      [7.0, snowBestArc(), 0, 1.2],   // 1. the snowman she built: a calm moment first, then the camera drifts around it
      [5.0, [[0, -13.6, 1.0, 2.8, -19, 1.8, -.5], [1, -13.0, 2.3, 2.2, -19, 7.6, -.5]]],   // 2. the big tree: the view lifts up its lights to the star
      [4.8, houseShotKeys()],   // 3. the cottage and its door, glowing
      [4.2, [[0, .4, 1.5, -.4, 1.55, 1.8, -4.1], [1, 1.25, 1.5, -.9, 3.2, 1.8, -4.1]], 1],   // 4. the pictures on the wall
      [4.0, [[0, .9, 1.3, .9, 3.2, 1.0, -.8], [1, 1.55, 1.3, .8, 3.2, 1.0, -.8]], 1],   // 5. the cake
      [4.2, [[0, -.3, 1.3, 1.3, -3.45, 1.0, 3.8], [1, -1.2, 1.25, 2.1, -3.4, 1.0, 3.9]], 1],   // 6. the gifts
      [5.4, [[0, SB[0], 1.9, SB[1], sx, 2.0, sz], [1, F[0], 1.58, F[1], sx, 1.0, sz]]]   // 7. the swing: she ends standing in front of it
    ];
    shots = SH.map(function (h, n) { var o = { t0: acc, d: h[0], ks: h[1], inner: !!h[2], hold: h[3] || 0 }; acc += h[0]; return o; });
    T = acc; ks = shots[0].ks; cap = CFG.cineSwingText || "One last thing… 🎠"; capA = T - 4.0; capB = T - .8;
    var la = lookAng(F[0], 1.58, F[1], sx, 1.0, sz); end = { x: F[0], y: 1.58, z: F[1], yaw: la[0], pitch: la[1] };
  }
  cine = { id: id, t: 0, T: T, ks: ks, cap: cap, capA: capA, capB: capB, vig: vig, swell: swell, end: end, vol0: TR.main.vol, nudged: false, lk: L0.slice(), shots: shots };
  stage = "cine"; keys = {}; jumpH = 0; jumpV = 0; cancelCharge(); setFocus(null);
  hudEl.classList.add("hidden"); crossEl.classList.add("hidden"); promptEl.classList.add("hidden");
  cineEl.style.display = "block"; cineEl.style.overflow = "hidden"; $("cnCap").textContent = cap; $("cnCap").style.opacity = 0; $("cnVig").style.opacity = 0; $("cnFade").style.opacity = 0; $("cnSnap").style.opacity = 0;
}
function cineUpdate(dt) {
  var c = cine; if (!c) { stage = "playing"; return; }
  c.t += dt; if (c.t >= c.T) { endCine(); return; }
  if (c.shots) { cineShots(c, dt); return; }
  var t = c.t, w = t / c.T, ws = w * w * (3 - 2 * w), wm = c.id === "garden" ? .2 * w + .8 * (w * w * w * (w * (6 * w - 15) + 10)) : .55 * w + .45 * ws, s = cineAt(c.ks, c.T * wm), d = lookAng(s[0], s[1], s[2], s[3], s[4], s[5]);
  var q = [s[0], s[1], s[2]];
  if (c.id === "garden") { var q2 = cineClear([s[0], s[1], s[2]]), rb = clamp(t / 1.2, 0, 1); q = [s[0] + (q2[0] - s[0]) * rb, s[1], s[2] + (q2[2] - s[2]) * rb]; }
  if (c.id === "garden") { var kl = 1 - Math.exp(-dt * (2.6 + 18 * clamp((t - (c.T - 1.6)) / 1.6, 0, 1))); c.lk[0] += (s[3] - c.lk[0]) * kl; c.lk[1] += (s[4] - c.lk[1]) * kl; c.lk[2] += (s[5] - c.lk[2]) * kl; d = lookAng(q[0], q[1], q[2], c.lk[0], c.lk[1], c.lk[2]); }   // the view follows its target softly, so turns never snap
  else d = lookAng(q[0], q[1], q[2], s[3], s[4], s[5]);
  player.x = q[0]; player.y = q[1] + Math.sin(t * 1.3) * .012; player.z = q[2]; player.yaw = d[0]; player.pitch = d[1];
  var bar = 9 * Math.min(wkSm(clamp(t / 1.0, 0, 1)), wkSm(clamp((c.T - t) / .8, 0, 1)));
  $("cnTop").style.height = bar + "vh"; $("cnBot").style.height = bar + "vh";
  $("cnCap").style.opacity = Math.min(clamp((t - c.capA) / .8, 0, 1), clamp((c.capB - t) / .8, 0, 1));
  if (c.vig) $("cnVig").style.opacity = .8 * clamp((t - c.vig[0]) / (c.vig[1] - c.vig[0]), 0, 1) * (1 - clamp((t - c.vig[2]) / (c.vig[3] - c.vig[2]), 0, 1));
  if (c.swell) TR.main.vol = c.vol0 + .15 * Math.sin(Math.PI * w);   // the music swells a little in the middle of the scene
  if (c.id === "garden" && !c.nudged && t > c.T - 2.6) { c.nudged = true; swingVel = clamp(swingVel + 1.1, -3.4, 3.4); }   // the swing sways, as if calling her
}
function cineIn(p) {   // keeps a camera inside the cottage away from furniture and walls
  for (var pass = 0; pass < 2; pass++) {
    COLLIDERS.forEach(function (c) {
      if (Math.abs((c.a + c.b) / 2) > 4.3 || Math.abs((c.c + c.d) / 2) > 4.3 || p[1] > 2.3) return;
      var m = .3, l = p[0] - (c.a - m), r = (c.b + m) - p[0], f = p[2] - (c.c - m), k = (c.d + m) - p[2];
      if (l > 0 && r > 0 && f > 0 && k > 0) { var mn = Math.min(l, r, f, k); if (mn === l) p[0] = c.a - m; else if (mn === r) p[0] = c.b + m; else if (mn === f) p[2] = c.c - m; else p[2] = c.d + m; }
    });
    p[0] = clamp(p[0], -3.7, 3.7); p[2] = clamp(p[2], -3.7, 3.7);
  }
  return p;
}
function cineShots(c, dt) {   // plays the scenes one after another with a quick dip to black between them
  var t = c.t, sh = c.shots, k = 0, S, lt, u, us, s, q, d, f = 0;
  while (k < sh.length - 1 && t >= sh[k + 1].t0) k++;
  S = sh[k]; lt = t - S.t0; u = clamp((lt - S.hold) / (S.d - S.hold), 0, 1); us = u * u * u * (u * (6 * u - 15) + 10);   // eases in and out, so every shot starts and ends at rest
  s = cineAt(S.ks, us);
  q = S.inner ? cineIn([s[0], s[1], s[2]]) : cineClear([s[0], s[1], s[2]]);
  if (k === 0) {   // first scene: the safety push-out is eased in and then smoothed over time, so even if it is ever needed it glides and never jumps
    var rb = clamp((lt - S.hold) / 2.2, 0, 1), kf = 1 - Math.exp(-dt * 4); rb = rb * rb * (3 - 2 * rb);
    if (!c.pu) c.pu = [0, 0];
    c.pu[0] += ((q[0] - s[0]) * rb - c.pu[0]) * kf; c.pu[1] += ((q[2] - s[2]) * rb - c.pu[1]) * kf;
    q = [s[0] + c.pu[0], s[1], s[2] + c.pu[1]];
  }   // the first scene starts exactly where she stands; the safety push-out fades in only once the camera is moving
  else if (k === 2) {   // the cottage scene: if the push-out is ever needed it is smoothed too, so it can never snap the view
    var kf2 = 1 - Math.exp(-dt * 4);
    if (c.puK !== 2) { c.puK = 2; c.pu = [q[0] - s[0], q[2] - s[2]]; }
    c.pu[0] += ((q[0] - s[0]) - c.pu[0]) * kf2; c.pu[1] += ((q[2] - s[2]) - c.pu[1]) * kf2;
    q = [s[0] + c.pu[0], s[1], s[2] + c.pu[1]];
  }
  d = lookAng(q[0], q[1], q[2], s[3], s[4], s[5]);
  player.x = q[0]; player.y = q[1] + Math.sin(t * 1.3) * .005; player.z = q[2]; player.yaw = d[0]; player.pitch = d[1];
  c.snap = k < sh.length - 1 && lt > S.d - .3;   // keep the last picture of this scene
  $("cnSnap").style.opacity = k > 0 && lt < .7 ? 1 - wkSm(lt / .7) : 0;   // and let it dissolve away while the next scene is already there
  var bar = 9 * Math.min(wkSm(clamp(t / 1.0, 0, 1)), wkSm(clamp((c.T - t) / .8, 0, 1)));
  $("cnTop").style.height = bar + "vh"; $("cnBot").style.height = bar + "vh";
  $("cnCap").style.opacity = Math.min(clamp((t - c.capA) / .8, 0, 1), clamp((c.capB - t) / .8, 0, 1));
  if (!c.nudged && t > c.T - 2.6) { c.nudged = true; swingVel = clamp(swingVel + 1.1, -3.4, 3.4); }   // the swing sways, as if calling her
}
function endCine() {
  var c = cine; if (!c) return; cine = null;
  stage = "playing"; keys = {}; TR.main.vol = c.vol0;
  player.x = c.end.x; player.y = c.end.y; player.z = c.end.z; player.yaw = c.end.yaw; player.pitch = c.end.pitch;
  cineEl.style.display = "none"; hudEl.classList.remove("hidden"); crossEl.classList.remove("hidden"); updateHud();
}
/* ===== Mission: build a snowman (after the snowball fight, before the swing) ===== */
function snowmanReady() { return DEV_OPEN || battleWon; }
function snowmanPrompt() { var n = snowman.n; return n < 3 ? "Press E or click: pile up the snow ❄️ (" + (n + 1) + "/3)" : "Press E or click: dress your snowman 🧣🎩"; }
function snowmanAct() {
  if (stage !== "playing" || !snowmanReady() || snowmanDone || panelOpen) return;
  if (snowman.n < 3) {
    if ((player.x - SNOW.x) * (player.x - SNOW.x) + (player.z - SNOW.z) * (player.z - SNOW.z) < .95 * .95) { showToast("Step back a little ❄️"); return; }
    var i = snowman.n; snowman.n++; snowman.t[i] = 0;
    if (i === 0) { var box = { a: SNOW.x - .55, b: SNOW.x + .55, c: SNOW.z - .55, d: SNOW.z + .55 }; GARDEN_COLS.push(box); COLLIDERS.push(box); snowBox = box; }
    splat(SNOW.x, GROUND + [.4, 1.1, 1.65][i], SNOW.z, 14);
    if (snowman.n === 3) snowman.pend = 1.1;   // let the head land, then show the colour picker
    focus = null; setFocus("snowman");
    return;
  }
  openPanel("snowman");
}
function updateSnowman(dt) {
  for (var i = 0; i < 3; i++) if (i < snowman.n) snowman.t[i] += dt;
  if (snowman.hop < 9) snowman.hop += dt;
  if (SNOW_I) SNOW_I.mk[1] = [1.2, 2.0, 2.55, 2.9][Math.min(3, snowman.n)];
  if (snowman.pend > 0) { snowman.pend -= dt; if (snowman.pend <= 0 && stage === "playing" && !panelOpen) openPanel("snowman"); }
}
function snowPanelHtml() {
  var sc = snowman.scarf >= 0 ? SN_COLS[snowman.scarf] : "#d7dde6", ht = snowman.hat >= 0 ? SN_COLS[snowman.hat] : "#d7dde6", st = 'stroke="#cfe3f5" stroke-width="2"';
  function row(kind, label) {
    return '<div style="margin:10px 0 2px"><b>' + label + '</b></div><div style="display:flex;flex-wrap:wrap;justify-content:center">' + SN_COLS.map(function (c, i) {
      var on = snowman[kind] === i;
      return '<button type="button" data-sn="' + kind + '" data-i="' + i + '" aria-label="' + SN_NAMES[i] + '" style="width:44px;height:44px;margin:5px;padding:0;border-radius:50%;cursor:pointer;background:' + c + ';border:3px solid #fff;box-shadow:' + (on ? "0 0 0 4px #ff8fb1,0 0 14px rgba(255,143,177,.9)" : "0 2px 6px rgba(0,0,0,.3)") + '"></button>';
    }).join("") + '</div>';
  }
  var svg = '<svg viewBox="0 0 120 172" width="132" height="190" style="display:block;margin:6px auto">' +
    '<circle cx="60" cy="128" r="38" fill="#fff" ' + st + '/><circle cx="60" cy="82" r="28" fill="#fff" ' + st + '/><circle cx="60" cy="42" r="20" fill="#fff" ' + st + '/>' +
    '<circle cx="53" cy="43" r="2.3" fill="#1b1620"/><circle cx="67" cy="43" r="2.3" fill="#1b1620"/><polygon points="60,46 76,50 60,52" fill="#ff8a1f"/>' +
    '<circle cx="50" cy="53" r="1.5" fill="#1b1620"/><circle cx="55" cy="56" r="1.5" fill="#1b1620"/><circle cx="60" cy="57" r="1.5" fill="#1b1620"/><circle cx="65" cy="56" r="1.5" fill="#1b1620"/><circle cx="70" cy="53" r="1.5" fill="#1b1620"/>' +
    '<circle cx="60" cy="80" r="2.6" fill="#1b1620"/><circle cx="60" cy="92" r="2.6" fill="#1b1620"/><circle cx="60" cy="104" r="2.6" fill="#1b1620"/>' +
    '<rect id="snScarf" x="36" y="58" width="48" height="11" rx="5.5" fill="' + sc + '"/><rect id="snTail" x="66" y="64" width="11" height="28" rx="4" fill="' + sc + '"/>' +
    '<path id="snHat" d="M41 30 Q41 7 60 7 Q79 7 79 30 Z" fill="' + ht + '"/><rect id="snBrim" x="37" y="26" width="46" height="9" rx="4.5" fill="' + ht + '"/><circle cx="60" cy="6" r="6" fill="#fff"/></svg>';
  var ready = snowman.scarf >= 0 && snowman.hat >= 0;
  return '<div class="wrap"><div class="card center"><h2>⛄ Dress your snowman</h2><p>Pick the colour of the scarf and the hat 🧣🎩</p>' + svg + row("scarf", "🧣 Scarf") + row("hat", "🎩 Hat") +
    '<div class="menu"><button class="btn big" type="button" id="snDone" data-sndone' + (ready ? "" : ' disabled style="opacity:.5"') + '>Done ✅</button></div></div></div>';
}
function snowPick(kind, i) {
  snowman[kind] = i;
  if (kind === "scarf") { $("snScarf").setAttribute("fill", SN_COLS[i]); $("snTail").setAttribute("fill", SN_COLS[i]); }
  else { $("snHat").setAttribute("fill", SN_COLS[i]); $("snBrim").setAttribute("fill", SN_COLS[i]); }
  var bs = panelEl.querySelectorAll('[data-sn="' + kind + '"]');
  for (var k = 0; k < bs.length; k++) bs[k].style.boxShadow = +bs[k].getAttribute("data-i") === i ? "0 0 0 4px #ff8fb1,0 0 14px rgba(255,143,177,.9)" : "0 2px 6px rgba(0,0,0,.3)";
  if (snowman.scarf >= 0 && snowman.hat >= 0) { var d = $("snDone"); if (d) { d.disabled = false; d.style.opacity = 1; } }
}
function snowFinish() {
  if (snowman.scarf < 0 || snowman.hat < 0 || snowmanDone) return;
  snowmanDone = true; snowman.hop = 0;
  splat(SNOW.x, GROUND + 1.0, SNOW.z, 26); splat(SNOW.x, GROUND + 1.9, SNOW.z, 18);
  cineNext = "garden"; closePanel();
}
panelEl.addEventListener("click", function (e) {
  var t = e.target, b = t.closest ? t.closest("[data-sn]") : null;
  if (b) { snowPick(b.getAttribute("data-sn"), +b.getAttribute("data-i")); return; }
  if (t.closest && t.closest("[data-sndone]")) snowFinish();
});
function drawSnowman(tm) {   // the snow pile, then the three balls that drop into place, then face, scarf, hat and arms
  if (!snowman.n && (!snowmanReady() || snowmanDone)) return;
  var X = SNOW.x, Z = SNOW.z, S = 1.1, W = [.97, .98, 1], COAL = [.1, .08, .12], n = snowman.n, T = snowman.t;
  var hop = snowman.hop < 1 ? Math.abs(Math.sin(snowman.hop * 9)) * .22 * (1 - snowman.hop) : 0;
  function u(i) { return clamp(T[i] / .45, 0, 1); }
  function ease(i) { var v = u(i), c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(v - 1, 3) + c1 * Math.pow(v - 1, 2); }
  function B(f, q, h, w, hh, d, col, em) { drawInst(inst(X + f * S, GROUND + hop + h * S, Z + q * S, w * S, hh * S, d * S, col, em || 0, 0)); }
  function surf(R, hc, q, h) { return Math.sqrt(Math.max(0, R * R - q * q - (h - hc) * (h - hc))); }
  bindGeo(sphere);
  if (!n) { drawInst(inst(X, GROUND + .12, Z, .9, .28, .9, W, .12 + .1 * Math.sin(tm * 3), 0)); }   // a little glowing pile of snow
  else {
    var k0 = ease(0); B(0, 0, .4 * k0, .86 * k0, .8 * k0, .86 * k0, W);
    if (n >= 2) { var k1 = ease(1); B(0, 0, 1.08 + (1 - u(1)) * .6, .62 * k1, .58 * k1, .62 * k1, W); }
    if (n >= 3) {
      var k2 = ease(2); B(0, 0, 1.6 + (1 - u(2)) * .6, .44 * k2, .42 * k2, .44 * k2, W);
      if (T[2] > .35) {
        B(surf(.22, 1.6, 0, 1.58) + .08, 0, 1.58, .22, .06, .06, [1, .5, .1]);
        [-.07, .07].forEach(function (q) { B(surf(.22, 1.6, q, 1.66) - .005, q, 1.66, .045, .045, .045, COAL); });
        [-.1, -.05, 0, .05, .1].forEach(function (q) { var h = 1.51 + Math.abs(q) * .4; B(surf(.22, 1.6, q, h) - .005, q, h, .03, .03, .03, COAL); });
        [.92, 1.08, 1.24].forEach(function (h) { B(surf(.31, 1.08, 0, h) - .005, 0, h, .06, .06, .06, COAL); });
        if (snowman.scarf >= 0) { var sc = hexRgb(SN_COLS[snowman.scarf]); B(0, 0, 1.38, .4, .12, .4, sc); B(.16, .1, 1.18, .08, .3, .1, sc); }
        if (snowman.hat >= 0) { var hc = hexRgb(SN_COLS[snowman.hat]); B(0, 0, 1.78, .5, .32, .5, hc); B(0, 0, 1.96, .12, .12, .12, [1, 1, 1], .2); }
      }
    }
  }
  if (n >= 3 && T[2] > .35) {   // twig arms
    bindGeo(cube);
    B(0, -.52, 1.12, .04, .04, .5, [.4, .27, .18]); B(0, .52, 1.12, .04, .04, .5, [.4, .27, .18]);
  }
  bindGeo(octa);
}
/* ===== Window view: smoke curls up from every village chimney (the northern lights and shooting stars live in the sky shader) ===== */
function drawSmoke(tm) {   // each puff rises, drifts with the breeze, swells and then thins away
  bindGeo(sphere);
  CHIMNEYS.forEach(function (c) {
    for (var k = 0; k < 5; k++) {
      var u = (tm * .09 + c.ph * .37 + k / 5) % 1, sz = (.12 + .5 * u) * (1 - .7 * u * u * u), y = GROUND + (c.y || 2.7) + u * 2.6;
      var x = c.x + Math.sin(c.ph + u * 2.6 + tm * .25) * .22 * u + u * u * 1.1, z = c.z + Math.cos(c.ph * 1.3 + u * 2.2) * .16 * u;
      var g = .88 - .3 * u;
      drawInst(inst(x, y, z, sz, sz * .85, sz, [g, g + .01, g + .08], .08));
    }
  });
  bindGeo(octa);
}
function drawEnemies(tm, now) {   // the call button's red dome and the snowman enemies with their health bars
  bindGeo(sphere);
  drawInst(inst(BTN.x, GROUND + 1.0, BTN.z, .3, .2, .3, snowBattleOn ? [.45, .42, .48] : [1, .22, .28], snowBattleOn ? .1 : .6 + .4 * Math.sin(tm * 3.2)));
  var vis = enemies.filter(function (e) { return e.k > .02; }), SW = [.97, .98, 1], COAL = [.1, .08, .12];
  function ctx(e) {
    var s = e.s * e.k, fx = Math.cos(e.ang), fz = Math.sin(e.ang), bob = Math.abs(Math.sin(tm * 7 + e.ph)) * .05 * s * clamp(e.spd / 1.6, 0, 1.2) + e.jy + (e.hopT < .3 ? Math.sin(Math.PI * e.hopT / .3) * .12 * s : 0);
    return { e: e, s: s, bob: bob, ry: -e.ang, W: now - e.hitT < .18 ? [1, .6, .62] : SW,
      P: function (f, q, h) { return [e.x + (fx * f - fz * q) * s, GROUND + bob + h * s, e.z + (fz * f + fx * q) * s]; } };
  }
  function ball(c, f, q, h, w, hh, d, col, em, ry) { var p = c.P(f, q, h); drawInst(inst(p[0], p[1], p[2], w * c.s, hh * c.s, d * c.s, col, em || 0, ry || 0)); }
  function surf(R, hc, q, h) { return Math.sqrt(Math.max(0, R * R - q * q - (h - hc) * (h - hc))); }
  var cs = vis.map(ctx);
  cs.forEach(function (c) {
    var L = c.e.look;
    ball(c, 0, 0, .4, .86, .8, .86, c.W); ball(c, 0, 0, 1.08, .62, .58, .62, c.W); ball(c, 0, 0, 1.6, .44, .42, .44, c.W);
    ball(c, 0, 0, 1.38, .4, .12, .4, L.scarf); ball(c, .16, .1, 1.18, .08, .3, .1, L.scarf);
    ball(c, surf(.22, 1.6, 0, 1.58) + .08, 0, 1.58, .22, .06, .06, [1, .5, .1], 0, c.ry);
    [-.07, .07].forEach(function (q) { ball(c, surf(.22, 1.6, q, 1.66) - .005, q, 1.66, .045, .045, .045, COAL); });
    [-.1, -.05, 0, .05, .1].forEach(function (q) { var h = 1.51 + Math.abs(q) * .4; ball(c, surf(.22, 1.6, q, h) - .005, q, h, .03, .03, .03, COAL); });
    [.92, 1.08, 1.24].forEach(function (h) { ball(c, surf(.31, 1.08, 0, h) - .005, 0, h, .06, .06, .06, COAL); });
    if (L.hat === 1) { ball(c, 0, 0, 1.78, .5, .32, .5, L.hc); ball(c, 0, 0, 1.96, .12, .12, .12, [1, 1, 1], .2); }
    if (c.e.wind > 0) { var wd = .1 + .12 * clamp(1 - c.e.wind / .55, 0, 1); ball(c, .1, .5, 1.95, wd, wd, wd, SW, .3); }   // snowball raised in the throwing hand
  });
  drawParts("s");
  bindGeo(cube);
  drawParts("c");
  cs.forEach(function (c) {
    var L = c.e.look;
    ball(c, 0, -.52, 1.12, .04, .04, .5, [.4, .27, .18], 0, c.ry);
    if (c.e.wind > 0) ball(c, .1, .5, 1.5, .04, .9, .04, [.4, .27, .18], 0, c.ry); else ball(c, 0, .52, 1.12, .04, .04, .5, [.4, .27, .18], 0, c.ry);
    if (L.hat === 0) { ball(c, 0, 0, 1.83, .34, .03, .34, [.12, .1, .14], 0, c.ry); ball(c, 0, 0, 1.99, .22, .28, .22, [.12, .1, .14], 0, c.ry); ball(c, 0, 0, 1.9, .225, .05, .225, L.hc, 0, c.ry); }
    // health bar above the head, always facing the player
    if (c.e.state === "dying" || c.e.k < .9) return;
    var e = c.e, rx = Math.cos(player.yaw), rz = Math.sin(player.yaw), by = GROUND + 2.55 * e.s, bw = .9, fr = clamp(e.shown, 0, 1), tx = -Math.sin(player.yaw) * .035, tz = Math.cos(player.yaw) * .035;
    drawInst(inst(e.x, by, e.z, bw + .06, .16, .03, [.08, .08, .12], 0, -player.yaw));
    if (fr > .01) {
      var col = fr > .66 ? [.3, .9, .4] : fr > .33 ? [1, .8, .2] : [.95, .25, .25], off = -bw / 2 + bw * fr / 2;
      drawInst(inst(e.x + rx * off + tx, by, e.z + rz * off + tz, bw * fr, .11, .03, col, .7, -player.yaw));
    }
  });
  bindGeo(octa);
}
function frame(ms) {
  requestAnimationFrame(frame);
  if (bootEl) { var be = bootEl; bootEl = null; be.classList.add("done"); setTimeout(function () { if (be.parentNode) be.parentNode.removeChild(be); }, 900); }   // the loading screen fades out on the first frame
  ms -= pauseOff; if (paused) return;
  var tm = reduced ? 0 : ms / 1000, dt = Math.min(.05, (ms - last) / 1000); last = ms;
  var now = ms / 1000; updateBlow(now);
  var dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.max(1, Math.floor(canvas.clientWidth * dpr)), H = Math.max(1, Math.floor(canvas.clientHeight * dpr));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  gl.viewport(0, 0, W, H);

  swingPhysics(dt);
  if (stage === "intro") { player.x = 0; player.z = 3.2; player.pitch = -.03; player.yaw = Math.sin(tm * .25) * .35; }
  else if (stage === "sitting") {
    if (sitAnim) {
      var A = sitAnim; A.t = Math.min(1, A.t + dt / 1.4); var ez = A.t * A.t * (3 - 2 * A.t);
      player.x = A.x + (SEAT.x - A.x) * ez; player.y = A.y + (SEAT.y - A.y) * ez; player.z = A.z + (SEAT.z - A.z) * ez;
      player.yaw = A.yaw + (sitYaw - A.yaw) * ez; player.pitch = A.pitch + (SEAT.pitch - A.pitch) * ez;
      if (A.t >= 1) { sitAnim = null; onSeated(); }
    }
  }
  else if (stage === "bench") { benchUpdate(dt, tm); }
  else if (stage === "swing") { swingRideUpdate(dt, tm); }
  else if (stage === "reading") { readUpdate(dt, tm); }
  else if (stage === "waking") { wakeUpdate(dt); }
  else if (stage === "sky") { skyUpdate(dt); }
  else if (stage === "cine") { cineUpdate(dt); }
  else if (!panelOpen) { updatePlayer(dt); setFocus(pick()); }
  updateBalls(dt); updateEnemies(dt); updateSnowman(dt); gwUpdate(dt, tm); skipHint();
  if (charging) { if (!canThrow()) cancelCharge(); else { var chHeld = performance.now() / 1000 - chargeStart; showChargeBar(chHeld > .12 ? Math.min(1, chHeld / CHARGE_FULL) : 0); } }
  if (stage === "playing" && !panelOpen && inGardenArea() && !snowHinted) { snowHinted = true; startBattle(); setTimeout(function () { showToast("Click or press F to throw a snowball. Hold to charge a heavy throw (longer range, one-shot kill)! \u2744\uFE0F"); }, 3600); }
  if (stage === "sitting" && !sitAnim && blow && !blow.finished) player.x = SEAT.x + leanAt(now);
  persp(proj, FOV, W / H, .05, 150); viewM(view, player); mul(vp, proj, view);

  var fireI = 1 + .06 * Math.sin(tm * 1.3) + .1 * Math.sin(tm * 8.7) + .07 * Math.sin(tm * 14.9 + 1.3) + .05 * Math.sin(tm * 27 + .4) + .3 * Math.pow(Math.max(0, Math.sin(tm * 2.3) * Math.sin(tm * 3.7 + 1)), 5);   // slow breathing + quick flicker + now and then a little crackle flare
  var candleI = 1 + .15 * Math.sin(tm * 9 + 2) + .1 * Math.sin(tm * 23);
  var cakeLight = cakeLightLevel(now) * (1 + .12 * Math.sin(tm * 10) + .08 * Math.sin(tm * 21 + 1));
  gl.clearColor(.12, .16, .31, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // Sky
  var cp = Math.cos(player.pitch), sp = Math.sin(player.pitch), cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
  gl.useProgram(skyP); useAttribs(1); gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.uniform3f(SU.uF, sy * cp, sp, -cy * cp); gl.uniform3f(SU.uR, cy, 0, sy); gl.uniform3f(SU.uU, -sy * sp, cp, cy * sp);
  gl.uniform1f(SU.uTan, Math.tan(FOV / 2)); gl.uniform1f(SU.uAspect, W / H); moonLevel += ((stage === "sky" ? 0 : 1) - moonLevel) * Math.min(1, dt * 2); gl.uniform1f(SU.uMoon, moonLevel); gl.uniform1f(SU.uTime, tm);
  gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);

  // Opaque scene
  gl.useProgram(mainP); useAttribs(2);
  gl.uniform3f(MU.uCam, player.x, player.y, player.z); gl.uniform3f(MU.uFirePos, 0, .42, -3.55); gl.uniform1f(MU.uFireI, fireI);
  gl.uniform3f(MU.uCandlePos, 3.72, .86, 1.6); gl.uniform1f(MU.uCandleI, candleI); gl.uniform3f(MU.uCakePos, 3.2, 1.5, -.8); gl.uniform1f(MU.uCakeI, cakeLight);
  gl.uniform3f(MU.uFlash, gwFlash[0], gwFlash[1], gwFlash[2]);
  gl.uniform1f(MU.uTime, tm); gl.uniform1f(MU.uBulb, 0); drawBatch(BATCH_SOLID); bindGeo(octa);
  drawInst(inst(-3.7, 1.2 + Math.sin(tm * 2) * .03, 3.86, .08, .08, .08, [.98, .86, .3], .6, tm / 1.5)); // letter sparkle
  drawInst(inst(-2.15, 1.75 + Math.sin(tm * 2 + 1) * .03, 3.4, .07, .07, .07, [1, .45, .55], .6, tm / 1.3)); // bouquet sparkle
  doorAng += ((doorOpen ? DOOR_OPEN_ANG : 0) - doorAng) * Math.min(1, dt * 5); bindGeo(cube); drawDoor(); bindGeo(octa);
  bindGeo(sphere);
  balls.forEach(function (s) { var d = s.heavy ? .3 : .17; drawInst(inst(s.x, s.y, s.z, d, d, d, s.heavy ? [.85, .93, 1] : [.97, .98, 1], s.heavy ? .7 : .3)); });
  eballs.forEach(function (s) { drawInst(inst(s.x, s.y, s.z, .17, .17, .17, [.85, .93, 1], .3)); });
  puffs.forEach(function (q) { var k = Math.max(.15, 1 - q.t / q.life) * q.r * 1.6; drawInst(inst(q.x, q.y, q.z, k, k, k, [.97, .98, 1], .3)); });
  bindGeo(octa);
  drawEnemies(tm, now); drawSnowman(tm); drawSmoke(tm);
  bindGeo(sphere);   // the fireworks button's dome slowly cycles through the rainbow
  drawInst(inst(FWBTN.x, GROUND + 1.0, FWBTN.z, .3, .2, .3, hsv(gwOn ? (tm * .5) % 1 : (tm * .12) % 1, .9, 1), .7 + .4 * Math.sin(tm * (gwOn ? 7 : 3.2))));
  bindGeo(octa);
  drawSwing(tm);
  var cakeFaceX = 0;
  if (!cakeEaten) {
    var kk = 1 - .3 * bites, W1 = .72, W2 = .54, w1 = W1 * kk, c1 = CAKE_X + W1 / 2 - w1 / 2, w2 = W2 * kk, c2 = CAKE_X + W2 / 2 - w2 / 2; cakeFaceX = c1 - w1 / 2;
    bindGeo(cube);
    drawInst(inst(CAKE_X, .848, CAKE_Z, 1.1, .02, 1.1, [.97, .97, 1]));
    drawInst(inst(c1, .938, CAKE_Z, w1, .16, .72, [.98, .9, .78]));
    drawInst(inst(c2, 1.083, CAKE_Z, w2, .13, .54, [1, .62, .72]));
    drawInst(inst(c2, 1.15, CAKE_Z, w2 + .02, .025, .56, [1, .97, .95]));
    for (var q = 0; q < 4; q++) drawInst(inst(c2 + (q % 2 ? 1 : -1) * w2 * .4, 1.17, CAKE_Z + (q < 2 ? -.22 : .22), .045, .045, .045, [.85, .1, .2], .2));
    if (bites === 0) {
      // frosting dollops around the lower tier
      var dxs = [c1 - w1 / 2 + .04, c1, c1 + w1 / 2 - .04];
      for (var gx = 0; gx < 3; gx++) for (var gz = 0; gz < 3; gz++) { if (gx === 1 && gz === 1) continue; drawInst(inst(dxs[gx], 1.035, CAKE_Z + (gz - 1) * .31, .06, .05, .06, [1, .85, .9], .15)); }
      // 15 big striped candles + wicks (+ a glowing ember once blown out)
      for (var cn = 0; cn < CANDLES.length; cn++) {
        var cx = CAKE_X + CANDLES[cn].dx, cz = CAKE_Z + CANDLES[cn].dz, cc = CANDLE_COLS[cn % 5];
        drawInst(inst(cx, 1.178, cz, .052, .06, .052, cc, .3)); drawInst(inst(cx, 1.238, cz, .054, .06, .054, [1, .98, .95], .3)); drawInst(inst(cx, 1.298, cz, .052, .06, .052, cc, .3));
        drawInst(inst(cx, 1.34, cz, .008, .03, .008, [.1, .08, .06]));
        if (blow && now >= blow.outT[cn]) { var ea = now - blow.outT[cn]; if (ea < 1.6) { var es = .02 * (1 - ea / 1.6); drawInst(inst(cx, FLAME_Y, cz, es, es, es, [1, .35, .08], 1.6)); } }
      }
      // big, bright flames; they bend with the breath
      bindGeo(pyr);
      var wnd = windLevel(now);
      for (var cf = 0; cf < CANDLES.length; cf++) {
        var fl = flameLevel(cf, now); if (fl <= 0) continue;
        var shake = blow ? 1 + .35 * Math.sin(now * 55 + cf * 2.3) * Math.min(1, .3 + Math.abs(wnd)) : 1,
            fh = .15 * (.82 + .22 * Math.sin(tm * 12 + cf * 2) + .08 * Math.sin(tm * 27 + cf)) * fl * shake, fw = .046 * (.6 + .4 * fl);
        var fx = CAKE_X + CANDLES[cf].dx + (1 - fl) * .02, fz = CAKE_Z + CANDLES[cf].dz;
        drawFlame(fx, FLAME_Y, fz, fw, fh, wnd * (.8 + .4 * Math.sin(cf * 1.7 + 1)), tm, cf);
      }
    }
    bindGeo(octa);
  }

  gl.uniform1f(MU.uBulb, 1); drawBatch(BATCH_BULB); updateXT(tm); drawBatch(XT_BATCH); gl.uniform1f(MU.uBulb, 0); bindGeo(octa);

  bindGeo(heartM);
  INTERACT.forEach(function (o) {
    if (stage === "sitting" || stage === "bench" || stage === "swing" || stage === "reading" || stage === "waking" || stage === "cine" || (o.id === "snowman" && (!snowmanReady() || snowmanDone)) || (o.id === "cake" && cakeEaten) || (o.id === "sky" && ((!cakeEaten && !DEV_OPEN) || stage === "sky"))) return;
    var f = focus === o.id, lk = (o.id === "phone" && !phoneReady()) || (o.id === "photo" && !photoReady()) || (isPic(o.id) && !photoReady()) || (o.id === "book" && !bookReady()) || (o.id === "gift" && !canOpenGift()) || (o.id === "cake" && !cakeReady()) || (o.id === "door" && !doorOpen && !gardenReady()) || (o.id === "snowbtn" && snowBattleOn), mp = markerPose(o, tm, f);
    drawInst(inst(o.mk[0], mp.y, o.mk[2], mp.s, mp.s, mp.s, lk ? [.78, .62, .67] : o.col, f ? .85 : .45, mp.ry));
  });
  bindGeo(octa);

  // Embers, flames, candle, sparks
  bindGeo(cube);   // the bed of glowing coals under the logs (each one pulses at its own pace)
  [[-.2, -3.74], [-.1, -3.74], [0, -3.74], [.1, -3.74], [.2, -3.74], [-.14, -3.87], [.0, -3.87], [.15, -3.87]].forEach(function (q, ci) {
    var pu = .55 + .45 * Math.sin(tm * (1.3 + ci * .27) + ci * 2.1);
    drawInst(inst(q[0], .1, q[1], .07, .04, .06, [1, .16 + .12 * pu, .03], .25 + .55 * pu, ci));
  });
  drawInst(inst(3.72, .755, 1.6, .045, .075 * (.8 + .25 * Math.sin(tm * 12) + .1 * Math.sin(tm * 27)) / .95, .045, [1, .8, .3], 1, tm));

  // TV equalizer bars (only while music plays)
  if (isPlaying()) {
    bindGeo(cube);
    for (var eq = 0; eq < 6; eq++) {
      var ek = eq % 3, eqz = 1.2 + (eq < 3 ? -1 : 1) * (.72 + ek * .12), eh = .15 + .6 * (.5 + .5 * Math.sin(tm * (4 + ek * 1.7) + eq * 1.9));
      drawInst(inst(-4.03, .98 + eh / 2, eqz, .02, eh, .09, eq % 2 ? [.6, .85, 1] : [1, .55, .78], 1));
    }
  }
  // Photo on the wall
  if (photoDirty) { uploadPhoto(); photoDirty = false; }
  gl.useProgram(photoP); useAttribs(2); gl.bindBuffer(gl.ARRAY_BUFFER, photoBuf);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
  trs(pm, 1.55, 1.8, -4.103, .68, .44, 1, 0); mul(mvp, vp, pm); gl.uniformMatrix4fv(PU.uMVP, false, mvp);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, photoTex); gl.uniform1i(PU.uTex, 0);
  var warm = .78 + .1 * fireI; gl.uniform3f(PU.uTint, warm, warm * .96, warm * .92); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  trs(pm, 0, 2.35, -4.103, 1.9, .95, 1, 0); mul(mvp, vp, pm); gl.uniformMatrix4fv(PU.uMVP, false, mvp);
  gl.bindTexture(gl.TEXTURE_2D, signTex); var sw = .9 + .05 * fireI; gl.uniform3f(PU.uTint, sw, sw * .97, sw * .94); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  (CFG.pics || []).forEach(function (pc, i) {   // extra pictures on the back wall
    var sp = PIC_SPOTS[i]; if (!sp) return;
    trs(pm, sp.x, sp.y, -4.103, sp.w, sp.h, 1, 0); mul(mvp, vp, pm); gl.uniformMatrix4fv(PU.uMVP, false, mvp);
    gl.bindTexture(gl.TEXTURE_2D, picTex[i]); var pw = .74 + .04 * fireI; gl.uniform3f(PU.uTint, pw, pw * .97, pw * .94); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  });
  if (!cakeEaten) {
    trs(pm, cakeFaceX - .002, .938, -.8, .64, .13, 1, -Math.PI / 2); mul(mvp, vp, pm); gl.uniformMatrix4fv(PU.uMVP, false, mvp);
    gl.bindTexture(gl.TEXTURE_2D, cakeTex); gl.uniform3f(PU.uTint, .95, .93, .9); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Glow halos
  gl.useProgram(mainP); useAttribs(2); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); bindGeo(octa);
  gl.uniform1f(MU.uBulb, 2); drawBatch(BATCH_HALO); gl.uniform1f(MU.uBulb, 0); bindGeo(octa);
  bindGeo(heartH); INTERACT.forEach(function (o) { if (stage === "sitting" || stage === "bench" || stage === "swing" || stage === "reading" || stage === "waking" || stage === "cine" || (o.id === "snowman" && (!snowmanReady() || snowmanDone)) || (o.id === "cake" && cakeEaten) || (o.id === "sky" && ((!cakeEaten && !DEV_OPEN) || stage === "sky"))) return; var mp = markerPose(o, tm, focus === o.id), hs = mp.s * 1.9; drawInst(inst(o.mk[0], mp.y, o.mk[2], hs, hs, hs, o.col, 1, mp.ry), focus === o.id ? .22 : .12); }); bindGeo(octa);
  if (!cakeEaten && bites === 0) {
    bindGeo(octa);
    for (var hc = 0; hc < CANDLES.length; hc++) { var hl = flameLevel(hc, now); if (hl > 0) drawInst(inst(CAKE_X + CANDLES[hc].dx, FLAME_Y + .04, CAKE_Z + CANDLES[hc].dz, .13, .13, .13, [1, .72, .3], 1), .17 * hl * (.85 + .15 * Math.sin(tm * 13 + hc))); }
    if (blow) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); bindGeo(cube);
      for (var sc = 0; sc < CANDLES.length; sc++) {
        var sa = now - blow.outT[sc]; if (sa < 0 || sa > 3) continue;
        for (var sk = 0; sk < 5; sk++) {
          var ag = sa - sk * .16; if (ag <= 0 || ag > 2.2) continue;
          var psz = .014 + ag * .016, pal = .42 * (1 - ag / 2.2) * Math.min(1, ag * 6);
          drawInst(inst(CAKE_X + CANDLES[sc].dx + Math.sin(ag * 4 + sc + sk) * .012 + .07 * (1 - Math.exp(-ag * 2.5)), FLAME_Y + ag * .17, CAKE_Z + CANDLES[sc].dz + Math.cos(ag * 3 + sk) * .008, psz * 1.3, psz * 1.8, psz * 1.3, [.82, .82, .86], .1), pal);
        }
      }
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); bindGeo(octa);
    }
  }

  // Garden glow sprites: bulbs, lamps, tree auras, sparkles (soft additive light)
  gl.useProgram(glowP); useAttribs(2); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.uniformMatrix4fv(GU.uVP, false, vp); gl.uniform1f(GU.uScale, H / (2 * Math.tan(FOV / 2))); gl.uniform1f(GU.uTime, tm); gl.uniform3f(GU.uCam, player.x, player.y, player.z);
  drawGlow(GL_BIG, .3, 0); drawGlow(GL_BULB, .75, 0); drawGlow(XT_GLOW, .75, 0); drawGlow(GL_CORE, .9, 0); drawGlow(GL_SPARK, .85, .6);
  fireUpdate(tm, fireI); drawGlow(GL_FIRE, .6, 0);   // the fireplace flames and embers
  // Fireworks (additive glow points)
  if (fwN) {
    gl.useProgram(fwP); useAttribs(2); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.bindBuffer(gl.ARRAY_BUFFER, fwBuf);
    gl.bufferData(gl.ARRAY_BUFFER, fwArr.subarray(0, fwN * 8), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    gl.uniformMatrix4fv(FU.uVP, false, vp); gl.uniform1f(FU.uScale, H / (2 * Math.tan(FOV / 2))); gl.drawArrays(gl.POINTS, 0, fwN);
  }
  if (gwN) {   // garden fireworks
    gl.useProgram(fwP); useAttribs(2); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.bindBuffer(gl.ARRAY_BUFFER, gwBuf);
    gl.bufferData(gl.ARRAY_BUFFER, gwArr.subarray(0, gwN * 8), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    gl.uniformMatrix4fv(FU.uVP, false, vp); gl.uniform1f(FU.uScale, H / (2 * Math.tan(FOV / 2))); gl.drawArrays(gl.POINTS, 0, gwN);
  }
  // Snow
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(snowP); useAttribs(1);
  gl.bindBuffer(gl.ARRAY_BUFFER, snowBuf); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.uniformMatrix4fv(NU.uVP, false, vp); gl.uniform1f(NU.uTime, tm); gl.uniform1f(NU.uScale, H / (2 * Math.tan(FOV / 2)));
  gl.drawArrays(gl.POINTS, 0, SNOW_N);
  gl.depthMask(true); gl.disable(gl.BLEND);
  // Held snowball and mitten, drawn last so they always show on top of the scene
  if (stage === "playing" && !panelOpen && inGardenArea()) {
    var nowS = performance.now() / 1000, hn = nowS - lastThrow, hsw = hn < .3 ? Math.sin(Math.PI * hn / .3) : 0, grow = clamp((nowS - regrowAt) / .3, 0, 1);
    var chg = charging ? clamp((nowS - chargeStart) / CHARGE_FULL, 0, 1) : 0, shake = chg >= 1 ? Math.sin(nowS * 60) * .004 : 0;
    var hfx = sy * cp, hfy = sp, hfz = -cy * cp, hrx = cy, hrz = sy, hux = -sy * sp, huy = cp, huz = cy * sp, hb = Math.sin(tm * 2.2) * .006;
    var fo = .6 + .4 * hsw - .1 * chg, ro = .24 - .08 * hsw + .03 * chg + shake, uo = -.23 + .1 * hsw + hb + .04 * chg + shake;
    var hx = player.x + hfx * fo + hrx * ro + hux * uo, hy = player.y + hfy * fo + huy * uo, hz = player.z + hfz * fo + hrz * ro + huz * uo;
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(mainP); useAttribs(2); gl.uniform1f(MU.uBulb, 0); bindGeo(sphere);
    drawInst(inst(hx - hux * .08 - hfx * .02, hy - huy * .08 - hfy * .02, hz - huz * .08 - hfz * .02, .15, .1, .17, [.82, .14, .2], .25));   // red mitten under the ball
    drawInst(inst(hx - hux * .08 - hfx * .13 + hrx * .02, hy - huy * .08 - hfy * .13, hz - huz * .08 - hfz * .13 + hrz * .02, .16, .11, .09, [.97, .97, 1], .25));   // white cuff
    if (grow > 0) { var bs = .145 * grow * (1 + .4 * chg); drawInst(inst(hx + hux * .02, hy + huy * .02 + .005, hz + huz * .02, bs, bs, bs, chg >= 1 ? [.85, .93, 1] : [.97, .98, 1], .3 + .5 * chg)); }
    bindGeo(octa);
  }
  if (cine && cine.snap) {   // the scene is about to change: keep its last picture so it can dissolve away over the next scene
    var sn = $("cnSnap"), sw = Math.min(canvas.width, 960), sh2 = Math.round(sw * canvas.height / canvas.width);
    if (sn) { if (sn.width !== sw || sn.height !== sh2) { sn.width = sw; sn.height = sh2; } sn.getContext("2d").drawImage(canvas, 0, 0, sw, sh2); }
  }
}
/* ===== Pause: Esc / P / the button, and automatically when she leaves the tab or the window ===== */
function gameActive() { return !bootEl && ["intro", "tutorial", "error"].every(function (id) { return $(id).classList.contains("hidden"); }); }
function allAudio() {
  var list = tvEls.slice(); if (bdayAudio) list.push(bdayAudio);
  Object.keys(TR).forEach(function (n) { if (TR[n].els) list = list.concat(TR[n].els); });
  return list;
}
function pauseGame(reason) {
  if (paused || !gameActive()) return;
  paused = true; pauseRaw = _pn(); keys = {}; try { cancelCharge(); } catch (e) {}
  pausedAudio = allAudio().filter(function (a) { return a && !a.paused && !a.ended; });
  pausedAudio.forEach(function (a) { try { a.pause(); } catch (e) {} });
  try { if (audioCtx && audioCtx.state === "running") audioCtx.suspend(); } catch (e) {}
  document.body.classList.add("paused");
  $("pauseWhy").textContent = reason || "Take your time 💖 everything is frozen";
  $("pauseScreen").classList.remove("hidden");
  if (document.pointerLockElement) document.exitPointerLock();
}
function resumeGame() {
  if (!paused) return;
  paused = false; pauseOff += _pn() - pauseRaw;
  document.body.classList.remove("paused"); $("pauseScreen").classList.add("hidden"); restartAsk(false);
  pausedAudio.forEach(function (a) { try { var pr = a.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }); pausedAudio = [];
  try { if (audioCtx && audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {}
  if (stage !== "intro" && !panelOpen) lockPointer();
}
// While paused, nothing reaches the game (capture phase on window), except the pause screen's own buttons
["keydown", "keyup", "mousedown", "mouseup", "mousemove", "click", "wheel", "contextmenu"].forEach(function (t) {
  window.addEventListener(t, function (e) {
    if (!paused) return;
    if (t === "keydown" && (e.key === "Escape" || e.key === "p" || e.key === "P")) { resumeGame(); e.stopImmediatePropagation(); return; }
    if (e.target && e.target.closest && e.target.closest("#pauseScreen")) return;
    e.stopImmediatePropagation(); if (t === "keydown" && e.key === " ") e.preventDefault();
  }, true);
});
window.addEventListener("keydown", function (e) {
  if (paused || panelOpen || e.repeat || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return;
  if (e.key === "Escape" || e.key === "p" || e.key === "P") pauseGame("");
}, true);
document.addEventListener("visibilitychange", function () { if (document.hidden) pauseGame("The game paused itself because you left this tab 💤"); });
window.addEventListener("blur", function () { pauseGame("The game paused itself because this window lost focus 💤"); });
document.addEventListener("pointerlockchange", function () { if (!document.pointerLockElement && !paused && !panelOpen && stage !== "intro") pauseGame(""); });   // Esc frees the mouse = pause
$("resumeBtn").addEventListener("click", resumeGame);
function restartAsk(on) { $("restartAsk").classList.toggle("hidden", !on); $("restartBtn").classList.toggle("hidden", on); }
$("restartBtn").addEventListener("click", function () { restartAsk(true); });
$("restartNo").addEventListener("click", function () { restartAsk(false); });
$("restartYes").addEventListener("click", function () { try { allAudio().forEach(function (a) { try { a.pause(); } catch (e) {} }); } catch (e) {} location.reload(); });   // a clean restart: reload the page, everything goes back to the start screen
$("pauseBtn").addEventListener("click", function () { pauseGame(""); });
$("enterBtn").addEventListener("click", function () { $("pauseBtn").classList.remove("hidden"); });
/* ===== Fullscreen: the Start button enters it, the ⛶ button toggles it (F is used by the snowball battle) ===== */
function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
function toggleFs() {
  try {
    if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
    else { var de = document.documentElement, r = (de.requestFullscreen || de.webkitRequestFullscreen).call(de); if (r && r.catch) r.catch(function () {}); }
  } catch (e) {}
}
$("startBtn").addEventListener("click", function () { if (!fsEl()) toggleFs(); });
$("fsBtn").addEventListener("click", function (e) { e.stopPropagation(); toggleFs(); this.blur(); });
$("enterBtn").addEventListener("click", function () { $("fsBtn").classList.remove("hidden"); });

/* ===== Touch controls (tablet / phone): virtual stick to walk, drag anywhere to look, tap to interact, round action buttons.
   It sends the same key events the keyboard sends, so every part of the game works exactly as before. Only active on touch screens. ===== */
(function () {
  var sens = 1.8, ready = false, started = false, stickKeys = {}, runOn = false, tc, stick, knob, bG, bRun, stickHome_ = null, sid = null, lookId = null, lx = 0, ly = 0, lt = 0, lm = 0;
  function fire(type, key) { try { window.dispatchEvent(new KeyboardEvent(type, { key: key, bubbles: true, cancelable: true })); } catch (e) {} }
  function look(dx, dy) { var ev = new MouseEvent("mousemove", { bubbles: true }); Object.defineProperty(ev, "movementX", { value: dx }); Object.defineProperty(ev, "movementY", { value: dy }); document.dispatchEvent(ev); }
  function setKeys(w) { ["w", "a", "s", "d"].forEach(function (k) { if (!!stickKeys[k] !== !!w[k]) { stickKeys[k] = !!w[k]; fire(w[k] ? "keydown" : "keyup", k); } }); }
  function mkBtn(parent, label, key, cls, toggle, aim) {
    var d = document.createElement("div"), id = null, ax = 0, ay = 0; d.className = "tcb " + (cls || ""); d.textContent = label; parent.appendChild(d);
    d.addEventListener("touchstart", function (e) {
      e.preventDefault(); e.stopPropagation(); if (id !== null) return; id = e.changedTouches[0].identifier; ax = e.changedTouches[0].clientX; ay = e.changedTouches[0].clientY; d.classList.add("on");
      if (toggle) { runOn = !runOn; fire(runOn ? "keydown" : "keyup", key); d.classList.toggle("lit", runOn); } else fire("keydown", key);
    }, { passive: false });
    if (aim) d.addEventListener("touchmove", function (e) {   // keep holding and slide the same finger to aim; let go to throw
      e.preventDefault(); e.stopPropagation();
      for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; if (t.identifier !== id) continue; var dx = t.clientX - ax, dy = t.clientY - ay; ax = t.clientX; ay = t.clientY; look(dx * 1.4 * sens, dy * 1.4 * sens); }
    }, { passive: false });
    function end(e) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === id) { id = null; d.classList.remove("on"); if (!toggle) fire("keyup", key); } }
    d.addEventListener("touchend", end); d.addEventListener("touchcancel", end);
    return d;
  }
  function setRun(on) { if (runOn !== on) { runOn = on; fire(on ? "keydown" : "keyup", "shift"); } if (knob) knob.classList.toggle("run", on); }
  function reset() { setKeys({}); knob.style.transform = ""; sid = null; lookId = null; if (stickHome_) stickHome_(); setRun(false); }
  function setup() {
    if (ready) return; ready = true;
    var sl = $("sensRange"), sp = $("sensPct");
    try { var sv = parseFloat(localStorage.getItem("touchSens")); if (sv >= .3 && sv <= 3) sens = sv; } catch (e) {}
    sl.value = Math.round(sens * 100); sp.textContent = sl.value + "%";
    sl.addEventListener("input", function () { sens = sl.value / 100; sp.textContent = sl.value + "%"; try { localStorage.setItem("touchSens", String(sens)); } catch (e) {} });
    lockPointer = function () { locked = true; }; locked = true;   // no pointer lock on touch screens: the game always treats the finger as the mouse
    var st = document.createElement("style");
    st.textContent = "#tc{position:fixed;inset:0;z-index:6;pointer-events:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;--b:clamp(62px,13vmin,92px)}#tc *{touch-action:none}#tc.off{display:none}" +
      "#tcStick{position:absolute;left:max(30px,calc(env(safe-area-inset-left,0px) + 24px));bottom:max(26px,9vh);width:min(34vmin,180px);height:min(34vmin,180px);border-radius:50%;background:rgba(12,14,30,.12);border:2px solid rgba(255,255,255,.32);pointer-events:none;opacity:.42;transition:opacity .15s}#tcStick.act{opacity:.9}" +
      "#tcKnob.run{box-shadow:0 0 0 4px rgba(255,214,102,.75),0 3px 10px rgba(0,0,0,.3)}#tcKnob{position:absolute;left:29%;top:29%;width:42%;height:42%;border-radius:50%;background:linear-gradient(135deg,rgba(255,226,154,.85),rgba(255,176,196,.85));box-shadow:0 3px 10px rgba(0,0,0,.3)}" +
      "#tcBtns{position:absolute;right:max(30px,calc(env(safe-area-inset-right,0px) + 24px));bottom:max(26px,9vh);display:flex;flex-direction:column;align-items:flex-end;gap:14px}#tcBtns .row{display:flex;gap:14px;align-items:flex-end}" +
      ".tcb{width:var(--b);height:var(--b);border-radius:50%;display:grid;place-items:center;font:600 calc(var(--b)*.34) Fredoka,sans-serif;color:#fff;background:rgba(12,14,30,.2);border:2px solid rgba(255,255,255,.42);text-shadow:0 1px 5px rgba(0,0,0,.65);opacity:.55;transition:opacity .12s,transform .12s;pointer-events:auto}" +
      ".tcb.big{width:calc(var(--b)*1.35);height:calc(var(--b)*1.35);font-size:calc(var(--b)*.55);color:#3a2230;text-shadow:none;background:linear-gradient(135deg,rgba(255,226,154,.62),rgba(255,176,196,.62));border-color:rgba(255,255,255,.85);opacity:.75}.tcb.on{transform:scale(.92);opacity:1;background:rgba(255,214,102,.6)}.tcb.lit{border-color:#ffd666;background:rgba(255,214,102,.4);opacity:.95}.tcb.hide{display:none}";
    document.head.appendChild(st);
    tc = document.createElement("div"); tc.id = "tc"; tc.className = "off"; document.body.appendChild(tc);
    stick = document.createElement("div"); stick.id = "tcStick"; knob = document.createElement("div"); knob.id = "tcKnob"; stick.appendChild(knob); tc.appendChild(stick);
    function upd(t) {
      var r = stick.getBoundingClientRect(), R = r.width / 2 * .9, dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2), d = Math.sqrt(dx * dx + dy * dy), rawDy = dy;
      if (d > R) { dx *= R / d; dy *= R / d; } knob.style.transform = "translate(" + dx + "px," + dy + "px)"; setKeys({ w: dy / R < -.3, s: dy / R > .3, a: dx / R < -.3, d: dx / R > .3 });
      /* walk with the stick; to run, keep holding forward and drag the finger far past the stick circle. Keep holding = keep running; pull back toward the middle or let go to stop */
      if (rawDy < -R * 1.7) setRun(true); else if (rawDy > -R * .5) setRun(false);
    }
    var bx = document.createElement("div"), r1 = document.createElement("div"), r2 = document.createElement("div"); bx.id = "tcBtns"; r1.className = r2.className = "row"; bx.appendChild(r1); bx.appendChild(r2); tc.appendChild(bx);
    bG = mkBtn(r1, "\uD83D\uDCA8", "g", "hide"); mkBtn(r1, "\u2744\uFE0F", "f", "", false, true); mkBtn(r2, "\u2B06", " "); mkBtn(r2, "\u270B", "e", "big");
    /* Floating stick: put a finger ANYWHERE on the left half of the screen and the stick appears under it; drag to walk.
       The right half looks around. Both can be used at the same time. */
    var sx0 = 0, sy0 = 0, st0 = 0, sm = 0;
    function stickHome() { stick.style.left = stick.style.top = stick.style.bottom = ""; stick.classList.remove("act"); }
    function stickAt(x, y) { var w = stick.offsetWidth; stick.style.left = (x - w / 2) + "px"; stick.style.top = (y - w / 2) + "px"; stick.style.bottom = "auto"; stick.classList.add("act"); }
    stickHome_ = stickHome;
    function tap() { canvas.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
    canvas.addEventListener("touchstart", function (e) {
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.clientX < window.innerWidth * .5 && sid === null) { sid = t.identifier; sx0 = t.clientX; sy0 = t.clientY; st0 = Date.now(); sm = 0; stickAt(t.clientX, t.clientY); upd(t); }
        else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; lt = Date.now(); lm = 0; }
      }
    }, { passive: false });
    canvas.addEventListener("touchmove", function (e) {
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier === sid) { sm = Math.max(sm, Math.abs(t.clientX - sx0) + Math.abs(t.clientY - sy0)); upd(t); }
        else if (t.identifier === lookId) { var dx = t.clientX - lx, dy = t.clientY - ly; lx = t.clientX; ly = t.clientY; lm += Math.abs(dx) + Math.abs(dy); look(dx * 1.4 * sens, dy * 1.4 * sens); }
      }
    }, { passive: false });
    function cEnd(e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier === sid) { sid = null; knob.style.transform = ""; setKeys({}); setRun(false); stickHome(); if (e.type === "touchend" && sm < 12 && Date.now() - st0 < 350) tap(); }
        else if (t.identifier === lookId) { lookId = null; if (e.type === "touchend" && lm < 12 && Date.now() - lt < 350) tap(); }
      }
    }
    canvas.addEventListener("touchend", cEnd); canvas.addEventListener("touchcancel", cEnd);
    var ul = document.querySelector("#tutorial .keys");
    if (ul) ul.innerHTML = "<li>\uD83D\uDD79\uFE0F <b>Left half</b> Touch anywhere on the left side and drag to walk</li><li>\uD83D\uDC46 <b>Right half</b> Drag on the right side to look around</li><li>\u270B Point the little circle at a glowing heart, then tap <b>\u270B</b> (or tap the screen) to open it</li><li>\uD83C\uDFC3 Walk forward, then keep holding and drag your finger far past the stick circle to run \u00B7 \u2B06 jump, or skip any animation or song \u23ED\uFE0F</li><li>\uD83C\uDFA0 In the garden: \u270B sits on the big swing, \uD83D\uDCA8 pushes it, drag up to swing higher, \u270B gets off</li><li>\u2744\uFE0F Snowball fight: hold <b>\u2744\uFE0F</b> to charge, slide the same finger to aim, let go to throw</li><li>\u23F8\uFE0F The pause button is at the top right</li>";
    function tx(t) {   // every keyboard / mouse hint becomes a touch hint (specific rewrites first, generic fallbacks last)
      return tx0(t).replace(/\bPress E\b/g, "Tap \u270B").replace(/\bpress E\b/g, "tap \u270B").replace(/\bPress Space\b/g, "Tap \u2B06").replace(/\bClick\b/g, "Tap").replace(/\bclick\b/g, "tap");
    }
    function tx0(t) {
      return t.replace(/Press E or click: /g, "Tap \u270B to ").replace(/Press E to stand up/g, "Tap \u270B to stand up").replace(/Press E: stand up/g, "Tap \u270B to stand up").replace(/Press E to continue/g, "Tap anywhere to continue")
        .replace(/press E \(or click\)/g, "tap \u270B").replace(/\s*\(or click\)/g, "").replace(/Press Space to skip/g, "Tap \u2B06 to skip")
        .replace(/Hold W or the mouse button to swing higher (\S+)\s+\u00B7\s+S: slow down\s+\u00B7\s+E: get off/, "Drag up on the left side to swing higher $1 \u00B7 drag down to slow down \u00B7 \u270B: get off")
        .replace(/ \u00B7 G: give it a push/, " \u00B7 tap \uD83D\uDCA8 to give it a push").replace(/Click or press F to throw a snowball\. Hold to charge/, "Tap \u2744\uFE0F to throw a snowball. Hold to charge")
        .replace(/with your finger or mouse/, "with your finger").replace(/Look around \(tap the screen to capture the mouse\)/, "Drag to look around").replace(/Click the page to turn it/, "Tap the page to turn it").replace(/or press Esc \/ P/, "").replace(/Click the screen to look around with the mouse\./, "Drag on the screen to look around.");
    }
    function fixNode(n) {
      if (n.nodeType === 3) { var v = n.nodeValue, w = tx(v); if (w !== v) n.nodeValue = w; return; }
      if (n.nodeType !== 1 || n.tagName === "SCRIPT" || n.tagName === "STYLE") return;
      if (n.classList.contains("ekey") && n.textContent === "E") n.textContent = "\u270B";
      for (var c = n.firstChild; c; c = c.nextSibling) fixNode(c);
    }
    new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.type === "characterData") fixNode(m.target); else for (var i = 0; i < m.addedNodes.length; i++) fixNode(m.addedNodes[i]); }); }).observe(document.body, { childList: true, subtree: true, characterData: true });
    fixNode(document.body);
    $("enterBtn").addEventListener("click", function () { started = true; });
    setInterval(function () {
      var on = started && !paused && !panelOpen && !finaleOn;   // the buttons hide during the ending
      if (on === tc.classList.contains("off")) { tc.classList.toggle("off", !on); if (!on) reset(); }
      bG.classList.toggle("hide", !(stage === "swing" || focus === "swing"));
    }, 150);
  }
  if (window.__PHONE) document.addEventListener("pointerup", function () { if (finaleOn && finaleReady) endFinale(); }, true);   // the ending: a tap anywhere continues
  if (window.__PHONE) setup();   // touch-first devices only: a PC never sees any of this
})();
requestAnimationFrame(frame);
})();
