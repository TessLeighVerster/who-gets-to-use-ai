/* The drop's small figure: a "you are here" map pin. It has no face, costume, skin tone or gender, so it stands for anyone. It floats
   down on a parachute, lands beside the country's tower and settles with a small squash. Drawn 1 unit tall, facing +z. */
function drawPin(k){
  const pts = [[0,0],[0.05,0.09],[0.14,0.27],[0.24,0.45],[0.295,0.6],[0.3,0.7],[0.265,0.82],[0.185,0.92],[0.09,0.965],[0,0.975]].map(q => new THREE.Vector2(q[0], q[1]));
    k.mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(40).map(q => (q.x = Math.max(0, q.x), q)), 32), k.coral, 0, 0); const d = k.cyl(0.135, 0.135, 0.06, k.cream, 0, 0.68, 0.275); d.rotation.x = Math.PI/2 - 0.06;
}
export function createFigure(world, R){
  const mat = c => new THREE.MeshStandardMaterial({ color:c, roughness:0.55, emissive:c, emissiveIntensity:0.22 }), cream = mat(0xf4f0e6), coral = mat(0xd4694a);
  const g = new THREE.Group(), man = new THREE.Group(), chute = new THREE.Group(); g.add(man, chute); g.visible = false; world.add(g);
  const place = (p, geo, m, x, y, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.frustumCulled = false; p.add(o); return o; };
  const kit = { cream, coral,
    mesh:(geo, m, x, y, z, p = man) => place(p, geo, m, x, y, z),
    cyl:(a, b, h, m, x, y, z, p = man) => place(p, new THREE.CylinderGeometry(a, b, h, 28), m, x, y, z) };
  const canopy = [coral.clone(), cream.clone()]; canopy.forEach(m => m.side = THREE.DoubleSide);
  for (let i=0;i<8;i++) place(chute, new THREE.SphereGeometry(0.6, 6, 10, i*Math.PI/4, Math.PI/4, 0, Math.PI*0.42), canopy[i%2], 0, 1.75).scale.y = 0.75;   // striped, so it reads as a parachute
  const pts = []; for (let i=0;i<6;i++){ const a = i*Math.PI/3; pts.push(0, 0.85, -0.42, Math.cos(a)*0.58, 1.86, Math.sin(a)*0.58); }
  const lines = new THREE.BufferGeometry(); lines.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); const ln = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color:0xf4f0e6 })); ln.frustumCulled = false; chute.add(ln);
  const n = new THREE.Vector3(), q = new THREE.Quaternion(), basis = new THREE.Matrix4(), tilt = new THREE.Quaternion(), ax = new THREE.Vector3(0,0,1), spot = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let t0 = 0, size = 0.05, live = false;
  const FALL = 1900;
  drawPin(kit);
  return {
    LAND_MS: FALL,
    /* t: the country's tower; others: positions to keep clear of; behind: stand north of the tower (phones, where the card covers the near side); h: height in world units */
    drop(t, others, h, now, still, behind){
      n.copy(t.pos).normalize(); a.set(n.z, 0, -n.x).normalize(); b.crossVectors(n, a); let best = -1;       // a points east; try eight spots around the tower and take the clearest, preferring the near side
      for (let i=0;i<8;i++){ const w = i*Math.PI/4, r = t.dims.w*0.75 + h*0.42; c.copy(t.pos).addScaledVector(a, Math.cos(w)*r).addScaledVector(b, Math.sin(w)*r).normalize().multiplyScalar(R);
        const clear = Math.min(h*2, ...others.map(p => p.distanceTo(c))) + ((behind ? Math.sin(w) < -0.3 : Math.sin(w) > 0.3) ? 0 : behind ? h : h*0.3) + Math.cos(w)*h*0.1; if (clear > best){ best = clear; spot.copy(c); } }
      n.copy(spot).normalize(); a.set(n.z, 0, -n.x).normalize(); c.crossVectors(a, n); q.setFromRotationMatrix(basis.makeBasis(a, n, c)); size = h; t0 = still ? now - FALL*3 : now; live = true; g.visible = true;
    },
    clear(){ live = false; g.visible = false; },
    step(now){
      if (!live) return;
      const k = Math.min(1, (now - t0)/FALL), after = Math.max(0, now - t0 - FALL)/1000, air = Math.pow(1 - k, 1.5)*size*7;
      g.position.copy(spot).addScaledVector(n, air); tilt.setFromAxisAngle(ax, Math.sin(k*9)*0.16*(1-k)); g.quaternion.copy(q).multiply(tilt); g.scale.setScalar(size);
      const sq = after > 0 ? Math.exp(-after*7)*Math.cos(after*22)*0.28 : 0; man.scale.set(1 + sq*0.6, 1 - sq, 1 + sq*0.6); man.rotation.x = -0.32;   // leans back a little: the camera looks down, so this lifts the face towards it
      const fold = Math.max(0, 1 - after*2.2); chute.visible = fold > 0.01; chute.scale.set(0.3 + 0.7*fold, fold, 0.3 + 0.7*fold); chute.rotation.z = (1 - fold)*0.9;
    }
  };
}
