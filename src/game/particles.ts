import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

interface SmokeParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  active: boolean;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  active: boolean;
}

const SMOKE_POOL_SIZE = 44;
const SPARK_POOL_SIZE = 36;

export class ParticleSystem {
  public readonly group = new THREE.Group();
  private smokePool: SmokeParticle[] = [];
  private sparkPool: SparkParticle[] = [];
  private smokeCursor = 0;
  private sparkCursor = 0;
  private smokeGeo: THREE.PlaneGeometry;
  private sparkGeo: THREE.BoxGeometry;

  constructor(textures: ProceduralTextureSet) {
    this.smokeGeo = new THREE.PlaneGeometry(1.1, 1.1);
    this.sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.95);

    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: textures.smokePuff,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.smokePool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.6,
        active: false,
      });
    }

    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0xff9f1c,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.sparkPool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.3,
        active: false,
      });
    }
  }

  public spawnSmoke(x: number, y: number, z: number, vx: number, vz: number): void {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % SMOKE_POOL_SIZE;

    p.active = true;
    p.age = 0;
    p.life = 0.52 + Math.random() * 0.25;
    p.vx = vx * 0.18 + (Math.random() - 0.5) * 2.2;
    p.vy = 1.6 + Math.random() * 1.4;
    p.vz = vz * 0.18 + (Math.random() - 0.5) * 2.2;

    p.mesh.position.set(x, y + 0.25, z);
    p.mesh.scale.setScalar(0.85);
    p.mesh.visible = true;
    p.mat.opacity = 0.48;
  }

  public spawnNitroSpark(
    x: number,
    y: number,
    z: number,
    backX: number,
    backZ: number,
    heading: number,
  ): void {
    const p = this.sparkPool[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;

    p.active = true;
    p.age = 0;
    p.life = 0.22 + Math.random() * 0.14;

    const speed = 22 + Math.random() * 16;
    p.vx = backX * speed + (Math.random() - 0.5) * 4.5;
    p.vy = 0.6 + (Math.random() - 0.5) * 2.4;
    p.vz = backZ * speed + (Math.random() - 0.5) * 4.5;

    p.mesh.position.set(x, y, z);
    p.mesh.rotation.set((Math.random() - 0.5) * 0.25, heading, 0);
    p.mesh.scale.set(1, 1, 0.8 + Math.random() * 0.9);
    p.mesh.visible = true;
    p.mat.opacity = 0.95;
  }

  public update(dt: number, camera: THREE.Camera): void {
    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const progress = p.age / p.life;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.quaternion.copy(camera.quaternion);
      p.mesh.scale.setScalar(0.85 + progress * 2.4);
      p.mat.opacity = (1 - progress) * 0.45;
    }

    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const s = this.sparkPool[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const progress = s.age / s.life;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mat.opacity = 1 - progress;
    }
  }

  public reset(): void {
    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      this.smokePool[i].active = false;
      this.smokePool[i].mesh.visible = false;
    }
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      this.sparkPool[i].active = false;
      this.sparkPool[i].mesh.visible = false;
    }
  }

  public dispose(): void {
    this.smokeGeo.dispose();
    this.sparkGeo.dispose();
    this.smokePool.forEach((p) => p.mat.dispose());
    this.sparkPool.forEach((s) => s.mat.dispose());
  }
}
