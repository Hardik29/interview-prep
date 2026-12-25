'use strict';

/* ============================================================
   The answer as a bridge, drawn with three.js beside the motion walkthrough.
   Each part of the answer is a plank. A vague part sags, a missing part is a gap, and filler
   is a crate in the way. Every step repairs one of them, and the ball (the interviewer's
   attention) can then roll further.

   three.js is loaded only when a walkthrough opens. Without WebGL or the library the card
   works as before, without the picture. Frames are drawn only while something moves.
   ============================================================ */
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';

/* Where everything goes: planks for the parts to say, crates for the parts to cut. */
function bridgeLayout(steps) {
  const W = 1.7;
  const cut = (s) => s.kind === 'filler' || s.kind === 'offtopic';
  const planks = steps.filter((s) => !cut(s)).length;
  const left = -planks * W / 2;
  let slot = 0;
  const items = steps.map((s) => (cut(s) ? { kind: s.kind, crate: true, x: left + slot * W } : { kind: s.kind, crate: false, x: left + (slot++ + 0.5) * W }));
  return { W, items, left, right: -left };
}

const Bridge = {
  T: null, gl: null, box: null, key: '', failed: false, tween: null,

  async mount(m) {
    const box = $('#bridge');
    if (!box || this.failed) return;
    try {
      if (!this.T) this.T = await import(THREE_URL);
      if (!this.gl) {
        this.gl = new this.T.WebGLRenderer({ antialias: true, alpha: true });
        this.gl.setPixelRatio(Math.min(2, devicePixelRatio || 1));
        this.gl.shadowMap.enabled = true;
        new ResizeObserver(() => this.draw()).observe(this.gl.domElement);
      }
    } catch (e) { this.failed = true; console.info('3D view is off:', e.message); return; }
    if (!box.isConnected) return;                    // the card was redrawn while the library loaded
    if (box !== this.box) { this.box = box; box.replaceChildren(this.gl.domElement); box.parentElement.hidden = false; }
    const key = JSON.stringify(m.steps);
    if (key !== this.key) { this.key = key; this.build(m); }
    this.show(Motion.i, false);
  },

  build(m) {
    const T = this.T;
    if (this.scene) this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    const L = this.layout = bridgeLayout(m.steps);
    const scene = this.scene = new T.Scene();
    const mat = (color) => new T.MeshStandardMaterial({ color, roughness: 0.75, transparent: true });
    const add = (geo, color, x, y, z = 0) => { const o = new T.Mesh(geo, mat(color)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
    scene.add(new T.HemisphereLight(0xffffff, 0xf3d9c9, 2.2));
    const sun = new T.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-3, 8, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 5, bottom: -5 });
    scene.add(sun);
    const bank = new T.BoxGeometry(1.8, 0.9, 2);
    add(bank, 0x0f0f10, L.left - 0.95, -0.45);
    add(bank, 0x0f0f10, L.right + 0.95, -0.45);
    add(new T.CylinderGeometry(0.03, 0.03, 1.3), 0x0f0f10, L.right + 1.35, 0.65, -0.5);
    add(new T.BoxGeometry(0.62, 0.38, 0.03), 0xf26a1b, L.right + 1.05, 1.1, -0.5);
    this.ball = add(new T.SphereGeometry(0.27, 32, 20), 0xf26a1b, L.left - 0.8, 0.27);
    this.things = L.items.map((it, i) => {
      const o = add(it.crate ? new T.BoxGeometry(0.42, 0.62, 1.1) : new T.BoxGeometry(L.W - 0.1, 0.16, 1.6), it.kind === 'keep' ? 0x9fd3b4 : it.crate ? 0x8d9098 : 0xf7bd98, it.x, 0);
      if (!it.crate) o.add(this.label(i + 1));
      return o;
    });
    this.camera = new T.PerspectiveCamera(22, 2, 0.1, 100);
  },

  /* The step number, printed on the plank */
  label(n) {
    const T = this.T, c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.font = '800 92px "Red Hat Display", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#0f0f10';
    g.fillText(String(n), 64, 70);
    const p = new T.Mesh(new T.PlaneGeometry(0.6, 0.6), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true }));
    p.rotation.x = -Math.PI / 2; p.position.set(0, 0.085, 0.42);
    return p;
  },

  /* The pose of every object once the steps up to n are repaired */
  pose(n) {
    const L = this.layout;
    const things = L.items.map((it, i) => {
      const fixed = i <= n;
      if (it.crate) return fixed ? { y: 2.4, z: 3, rz: 2.2, o: 0 } : { y: 0.31, z: 0, rz: 0, o: 1 };
      if (it.kind === 'keep' || fixed) return { y: -0.08, z: 0, rz: 0, o: 1 };
      if (it.kind === 'missing') return { y: 2.6, z: 0, rz: 0.35, o: 0 };
      return { y: -0.42, z: 0, rz: -0.3, o: 1 };
    });
    const it = L.items[n];
    return { things, ball: it ? (it.crate ? it.x + 0.3 : it.x) : L.right + 0.6 };
  },

  apply(p) {
    this.things.forEach((o, i) => {
      const t = p.things[i];
      o.position.y = t.y; o.position.z = t.z; o.rotation.z = t.rz;
      o.visible = t.o > 0.01; o.material.opacity = t.o;
      o.children.forEach((c) => { c.material.opacity = t.o; });
    });
    this.ball.position.x = p.ball;
    this.ball.rotation.z = -p.ball / 0.27;
    this.now = p;
    this.draw();
  },

  show(n, animate) {
    if (!this.gl || !this.scene || !this.box || !this.box.isConnected) return;
    if (this.tween) { this.tween.pause(); this.tween = null; }
    const to = this.pose(n);
    if (!animate) { this.apply(to); return; }
    const from = this.pose(n - 1);
    if (n === 0) from.ball = this.layout.left - 0.8;
    const mix = (a, b, k) => a + (b - a) * k;
    const clock = { fix: 0, roll: 0 };
    this.tween = window.anime.timeline({
      update: () => this.apply({
        things: to.things.map((t, i) => Object.fromEntries(Object.keys(t).map((k) => [k, mix(from.things[i][k], t[k], k === 'o' ? Math.min(1, Math.max(0, clock.fix)) : clock.fix)]))),
        ball: mix(from.ball, to.ball, clock.roll),
      }),
    }).add({ targets: clock, fix: 1, duration: 900, easing: 'easeOutBack' }, 500)
      .add({ targets: clock, roll: 1, duration: 900, easing: 'easeInOutQuad' }, 1300);
  },

  draw() {
    if (!this.camera || !this.box || !this.box.isConnected) return;
    const w = this.box.clientWidth, h = this.box.clientHeight;
    if (!w || !h) return;
    this.gl.setSize(w, h, false);
    const cam = this.camera, span = this.layout.right - this.layout.left + 4.4;
    cam.aspect = w / h;
    // far enough away for the whole bridge, whatever the shape of the screen
    const dist = Math.max(9, span / 2 / (Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + 1.5);
    cam.position.set(dist * 0.16, dist * 0.42, dist * 0.9);
    cam.lookAt(0, 0.1, 0);
    cam.updateProjectionMatrix();
    this.gl.render(this.scene, cam);
  },
};
