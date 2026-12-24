// Own ship: assembles the hull, stowage and outfit, and poses them in render space.
import * as THREE from 'three';
import { U } from '../core/shared.js';
import { makeHull } from './hull.js';
import { hb } from './hullform.js';
import { Builder, uberMaterial, meshOf } from '../core/builder.js';
import { containerMaterial, containerMesh, shadowProxy, stow } from './containers.js';
import { outfit } from './outfit.js';
import { INTERIOR } from './bridge.js';
export class Ship {
  constructor(game) {
    this.game = game; const q = game.q; const g = (this.group = new THREE.Group()); g.rotation.order = 'YXZ'; this.boxes = []; this.ramps = [];
    g.add((this.hull = makeHull(q)));
    const list = (this.cargo = stow(hb)); this.contMat = containerMaterial(); const cm = containerMesh(list, this.contMat, q); cm.layers.disable(2); g.add(cm); g.add(shadowProxy(list));
    const b = new Builder(1 << 17), bi = new Builder(1 << 14); this.glazed = outfit(b, bi); this.uber = uberMaterial(); const m = meshOf(b, this.uber, { reflect: !!q.reflect }); g.add(m); this.boxes.push(...b.boxes); this.ramps.push(...(b.ramps || [])); this.shellTris = b.ni / 3; this.ladders = b.ladders; this.wingGlass = b.wingGlass;
    this.innerGeo = bi; this.inner = meshOf(bi, uberMaterial({ interior: true, key: 'cab', pars: INTERIOR }), { cast: false, reflect: false }); g.add(this.inner);
  }
  pose(s, o) { const g = this.group; g.position.set(s.x - o.x, s.heave, s.z - o.z); g.rotation.set(s.pitch, -s.psi, -s.roll); g.updateMatrixWorld(true); U.uShipInv.value.copy(g.matrixWorld).invert(); }
}
