import * as THREE from 'three';
import { makeHull } from './hull.js';
export class Ship {
  constructor(game) { this.game = game; const g = (this.group = new THREE.Group()); g.rotation.order = 'YXZ'; this.hull = makeHull(game); g.add(this.hull); }
  pose(s, o) { const g = this.group; g.position.set(s.x - o.x, s.heave, s.z - o.z); g.rotation.set(s.pitch, -s.psi, -s.roll); g.updateMatrixWorld(true); }
}
