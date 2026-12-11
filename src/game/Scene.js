import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createEffectComposer } from './EffectComposer.js';

const ROAD_HALF_WIDTH = 7;
const LEFT_BARRIER_OFFSET = 8.05;
const RIGHT_BARRIER_OFFSET = 8.1;
const MAP_WIDTH = 180;
const MAP_HEIGHT = 140;
const MAP_PADDING = 10;

const TRACK_CONTROL_POINTS = [
  [-66, 0, 12],
  [-60, 0, -38],
  [-34, 0, -75],
  [12, 0, -91],
  [58, 0, -76],
  [83, 0, -38],
  [82, 0, 8],
  [62, 0, 48],
  [24, 0, 76],
  [-24, 0, 78],
  [-66, 0, 56],
  [-91, 0, 26],
];

export function createTrackCurve() {
  const points = TRACK_CONTROL_POINTS.map(
    ([x, y, z]) => new THREE.Vector3(x, y, z),
  );
  return new THREE.CatmullRomCurve3(points, true, 'centripetal', 0.5);
}

function createRoughnessTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 127;
  for (let index = 0; index < size * size; index += 1) {
    seed = (seed * 16807) % 2147483647;
    const noise = seed / 2147483647;
    const value = 48 + Math.floor(noise * 174);
    const offset = index * 4;
    data[offset] = value;
    data[offset + 1] = value;
    data[offset + 2] = value;
    data[offset + 3] = 255;
  }

  const texture = new THREE.DataTexture(
    data,
    size,
    size,
    THREE.RGBAFormat,
  );
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export class GameScene {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x69787e);
    this.scene.fog = new THREE.FogExp2(0x64737a, 0.0039);
    this.trackCurve = createTrackCurve();
    this.trackLength = this.trackCurve.getLength();
    this.roadHalfWidth = ROAD_HALF_WIDTH;
    this.dummy = new THREE.Object3D();

    this.camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.1,
      500,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this._createEnvironmentMap();
    this.composer = createEffectComposer(this.renderer, this.scene, this.camera);
    container.appendChild(this.renderer.domElement);

    this._addLighting();
    this._addGround();
    this._addRoad();
    this._addBarriers();
    this._addIndustrialScenery();
    this._addAtmosphere();
    this.minimapPath = this._buildMinimapPath();

    const start = this.getTrackFrame(0);
    this.camera.position.copy(start.position).add(new THREE.Vector3(0, 4, 10));
    this.camera.lookAt(start.position);
  }

  _createEnvironmentMap() {
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const environment = new RoomEnvironment();
    const target = pmremGenerator.fromScene(environment, 0.035);
    this.scene.environment = target.texture;
    this.scene.environmentIntensity = 0.36;
    environment.traverse((object) => {
      if (!object.isMesh) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      materials.forEach((material) => material.dispose());
    });
    pmremGenerator.dispose();
  }

  _addLighting() {
    this.scene.add(new THREE.HemisphereLight(0xc3d0d2, 0x242a2c, 1.25));

    const moonlight = new THREE.DirectionalLight(0xc6d4d7, 1.8);
    moonlight.position.set(-45, 80, 35);
    this.scene.add(moonlight);

    const industrialGlow = new THREE.PointLight(0xe4b982, 110, 125, 2);
    const glowPosition = this.getTrackFrame(this.trackLength * 0.18);
    industrialGlow.position.copy(glowPosition.position);
    industrialGlow.position.y = 14;
    this.scene.add(industrialGlow);
  }

  _addGround() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({
        color: 0x262d30,
        roughness: 0.97,
        metalness: 0.03,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.22;
    this.scene.add(ground);
  }

  _addRoad() {
    const segmentCount = Math.max(360, Math.ceil(this.trackLength / 2.5));
    const positions = new Float32Array(segmentCount * 2 * 3);
    const uvs = new Float32Array(segmentCount * 2 * 2);
    const indices = [];

    for (let index = 0; index < segmentCount; index += 1) {
      const distance = (index / segmentCount) * this.trackLength;
      const frame = this.getTrackFrame(distance);
      const left = frame.position
        .clone()
        .addScaledVector(frame.right, -ROAD_HALF_WIDTH);
      const right = frame.position
        .clone()
        .addScaledVector(frame.right, ROAD_HALF_WIDTH);
      left.y = 0.025;
      right.y = 0.025;

      const offset = index * 6;
      positions.set([left.x, left.y, left.z, right.x, right.y, right.z], offset);
      const uvOffset = index * 4;
      const along = distance / 16;
      uvs.set([0, along, 1, along], uvOffset);

      const next = ((index + 1) % segmentCount) * 2;
      const current = index * 2;
      indices.push(current, current + 1, next, current + 1, next + 1, next);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const asphalt = new THREE.MeshPhysicalMaterial({
      color: 0x3b474b,
      roughness: 0.28,
      roughnessMap: createRoughnessTexture(),
      metalness: 0.2,
      envMapIntensity: 0.8,
      clearcoat: 0.28,
      clearcoatRoughness: 0.32,
    });
    this.road = new THREE.Mesh(geometry, asphalt);
    this.road.receiveShadow = true;
    this.scene.add(this.road);

    this._addRoadMarkings(segmentCount);
    this._addPuddles();
  }

  _addRoadMarkings(segmentCount) {
    for (const side of [-1, 1]) {
      const points = [];
      for (let index = 0; index <= segmentCount; index += 1) {
        const distance = (index / segmentCount) * this.trackLength;
        const frame = this.getTrackFrame(distance);
        const point = frame.position
          .clone()
          .addScaledVector(frame.right, side * (ROAD_HALF_WIDTH - 0.22));
        point.y = 0.055;
        points.push(point);
      }

      const edgeLine = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(points, true),
          segmentCount,
          0.055,
          5,
          true,
        ),
        new THREE.MeshBasicMaterial({ color: 0xd4d8d5 }),
      );
      edgeLine.renderOrder = 2;
      this.scene.add(edgeLine);
    }

    const dashCount = Math.floor(this.trackLength / 17);
    const dashes = this._createInstances(
      new THREE.BoxGeometry(0.13, 0.025, 6.2),
      new THREE.MeshBasicMaterial({ color: 0xc3c9c7 }),
      dashCount,
    );
    for (let index = 0; index < dashCount; index += 1) {
      const frame = this.getTrackFrame(index * 17 + 5);
      this._placeInstance(
        dashes,
        index,
        new THREE.Vector3(frame.position.x, 0.052, frame.position.z),
        frame.yaw,
      );
    }
    this.scene.add(dashes);
  }

  _addPuddles() {
    const count = 52;
    const puddles = this._createInstances(
      new THREE.CircleGeometry(1, 10),
      new THREE.MeshPhysicalMaterial({
        color: 0x78898d,
        roughness: 0.055,
        metalness: 0.38,
        envMapIntensity: 1.4,
        transparent: true,
        opacity: 0.57,
        depthWrite: false,
      }),
      count,
    );
    let seed = 31;
    const random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    for (let index = 0; index < count; index += 1) {
      const distance = (index / count) * this.trackLength;
      const frame = this.getTrackFrame(distance);
      const lateral = (random() * 2 - 1) * (ROAD_HALF_WIDTH - 1.2);
      const position = frame.position
        .clone()
        .addScaledVector(frame.right, lateral);
      position.y = 0.044;
      this.dummy.position.copy(position);
      this.dummy.rotation.set(-Math.PI / 2, frame.yaw, 0);
      this.dummy.scale.set(0.8 + random() * 1.8, 1.1 + random() * 3, 1);
      this.dummy.updateMatrix();
      puddles.setMatrixAt(index, this.dummy.matrix);
    }

    puddles.instanceMatrix.needsUpdate = true;
    this.scene.add(puddles);
  }

  _addBarriers() {
    const segmentCount = Math.ceil(this.trackLength / 5.2);
    const segmentLength = this.trackLength / segmentCount;
    this.collisionBarriers = [];
    const leftRails = this._createInstances(
      new THREE.BoxGeometry(0.22, 0.2, segmentLength + 0.16),
      new THREE.MeshStandardMaterial({
        color: 0x687579,
        roughness: 0.34,
        metalness: 0.78,
      }),
      segmentCount * 2,
    );
    const leftPosts = this._createInstances(
      new THREE.BoxGeometry(0.18, 0.92, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0x515e62,
        roughness: 0.5,
        metalness: 0.65,
      }),
      Math.ceil(segmentCount / 2),
    );
    const rightBlocks = this._createInstances(
      new THREE.BoxGeometry(0.96, 0.94, segmentLength + 0.12),
      new THREE.MeshStandardMaterial({
        color: 0x666d6e,
        roughness: 0.83,
        metalness: 0.04,
      }),
      segmentCount,
    );

    for (let index = 0; index < segmentCount; index += 1) {
      const distance = (index + 0.5) * segmentLength;
      const frame = this.getTrackFrame(distance);
      const leftPosition = frame.position
        .clone()
        .addScaledVector(frame.right, -LEFT_BARRIER_OFFSET);
      const rightPosition = frame.position
        .clone()
        .addScaledVector(frame.right, RIGHT_BARRIER_OFFSET);

      this._placeInstance(
        leftRails,
        index * 2,
        new THREE.Vector3(leftPosition.x, 0.55, leftPosition.z),
        frame.yaw,
      );
      this._placeInstance(
        leftRails,
        index * 2 + 1,
        new THREE.Vector3(leftPosition.x, 0.9, leftPosition.z),
        frame.yaw,
      );

      if (index % 2 === 0) {
        const postIndex = Math.floor(index / 2);
        const postPosition = frame.position
          .clone()
          .addScaledVector(frame.right, -LEFT_BARRIER_OFFSET);
        this._placeInstance(
          leftPosts,
          postIndex,
          new THREE.Vector3(postPosition.x, 0.45, postPosition.z),
          frame.yaw,
        );
      }

      this._placeInstance(
        rightBlocks,
        index,
        new THREE.Vector3(rightPosition.x, 0.47, rightPosition.z),
        frame.yaw,
      );

      this.collisionBarriers.push(
        {
          x: leftPosition.x,
          z: leftPosition.z,
          yaw: frame.yaw,
          length: segmentLength + 0.16,
          width: 0.42,
          height: 1.12,
        },
        {
          x: rightPosition.x,
          z: rightPosition.z,
          yaw: frame.yaw,
          length: segmentLength + 0.12,
          width: 0.96,
          height: 0.94,
        },
      );
    }

    this.scene.add(leftRails, leftPosts, rightBlocks);
    this._addBarrierReflectors(segmentCount);
  }

  _addBarrierReflectors(segmentCount) {
    const count = Math.ceil(segmentCount / 4);
    const reflectors = this._createInstances(
      new THREE.BoxGeometry(0.12, 0.24, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xe6b276 }),
      count,
    );
    for (let index = 0; index < count; index += 1) {
      const frame = this.getTrackFrame(index * 4 * (this.trackLength / segmentCount));
      const position = frame.position
        .clone()
        .addScaledVector(frame.right, RIGHT_BARRIER_OFFSET - 0.5);
      this._placeInstance(
        reflectors,
        index,
        new THREE.Vector3(position.x, 0.55, position.z),
        frame.yaw,
      );
    }
    this.scene.add(reflectors);
  }

  _addIndustrialScenery() {
    this._addFenceAndPowerLines();
    this._addFactories();
    this._addPipeCrossings();
    this._addRockyHills();
    this._addDeadTrees();
    this._addWatchTowers();
  }

  _addFenceAndPowerLines() {
    const count = Math.ceil(this.trackLength / 3.8);
    const fencePosts = this._createInstances(
      new THREE.BoxGeometry(0.14, 2.45, 0.14),
      new THREE.MeshStandardMaterial({
        color: 0x4d5a5d,
        roughness: 0.58,
        metalness: 0.55,
      }),
      count,
    );
    const fenceRails = this._createInstances(
      new THREE.BoxGeometry(0.07, 0.07, 3.9),
      new THREE.MeshStandardMaterial({
        color: 0x697579,
        roughness: 0.46,
        metalness: 0.48,
      }),
      count * 2,
    );
    const fenceTops = this._createInstances(
      new THREE.BoxGeometry(0.08, 0.68, 3.7),
      new THREE.MeshStandardMaterial({
        color: 0x596568,
        roughness: 0.54,
        metalness: 0.56,
      }),
      count,
    );

    for (let index = 0; index < count; index += 1) {
      const frame = this.getTrackFrame(index * (this.trackLength / count));
      const post = frame.position
        .clone()
        .addScaledVector(frame.right, -10.1);
      this._placeInstance(
        fencePosts,
        index,
        new THREE.Vector3(post.x, 1.22, post.z),
        frame.yaw,
      );

      for (let rail = 0; rail < 2; rail += 1) {
        const offset = frame.position
          .clone()
          .addScaledVector(frame.right, -10.1);
        this._placeInstance(
          fenceRails,
          index * 2 + rail,
          new THREE.Vector3(offset.x, 0.75 + rail * 0.9, offset.z),
          frame.yaw,
        );
      }

      const top = frame.position
        .clone()
        .addScaledVector(frame.right, -9.93);
      this._placeInstance(
        fenceTops,
        index,
        new THREE.Vector3(top.x, 2.28, top.z),
        frame.yaw,
        [1, 1, 1],
        -0.55,
      );
    }
    this.scene.add(fencePosts, fenceRails, fenceTops);

    const poleCount = Math.ceil(this.trackLength / 38);
    const poles = this._createInstances(
      new THREE.CylinderGeometry(0.1, 0.16, 9.5, 7),
      new THREE.MeshStandardMaterial({
        color: 0x414b4e,
        roughness: 0.53,
        metalness: 0.72,
      }),
      poleCount,
    );
    const crossArms = this._createInstances(
      new THREE.BoxGeometry(3.1, 0.14, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0x525e61,
        roughness: 0.45,
        metalness: 0.75,
      }),
      poleCount,
    );
    for (let index = 0; index < poleCount; index += 1) {
      const frame = this.getTrackFrame(index * (this.trackLength / poleCount));
      const position = frame.position
        .clone()
        .addScaledVector(frame.right, -14.2);
      this._placeInstance(
        poles,
        index,
        new THREE.Vector3(position.x, 4.7, position.z),
        frame.yaw,
      );
      this._placeInstance(
        crossArms,
        index,
        new THREE.Vector3(position.x, 8.8, position.z),
        frame.yaw,
      );
    }
    this.scene.add(poles, crossArms);
    this._addPowerLines();
  }

  _addPowerLines() {
    const segmentCount = Math.ceil(this.trackLength / 4);
    const positions = [];
    for (let wire = 0; wire < 3; wire += 1) {
      let previous = null;
      for (let index = 0; index <= segmentCount; index += 1) {
        const distance = (index / segmentCount) * this.trackLength;
        const frame = this.getTrackFrame(distance);
        const point = frame.position
          .clone()
          .addScaledVector(frame.right, -14.2 + (wire - 1) * 0.65);
        point.y = 8.5 - 0.42 * (0.5 + 0.5 * Math.cos((index / segmentCount) * Math.PI * 24));
        if (previous) {
          positions.push(previous.x, previous.y, previous.z, point.x, point.y, point.z);
        }
        previous = point;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3),
    );
    this.scene.add(
      new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({
          color: 0x303a3e,
          transparent: true,
          opacity: 0.82,
        }),
      ),
    );
  }

  _addFactories() {
    const count = Math.ceil(this.trackLength / 34);
    const buildings = this._createInstances(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: 0x343e41,
        roughness: 0.91,
        metalness: 0.13,
      }),
      count * 2,
    );
    const roofs = this._createInstances(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        color: 0x4d585a,
        roughness: 0.69,
        metalness: 0.46,
      }),
      count * 2,
    );
    const chimneys = this._createInstances(
      new THREE.CylinderGeometry(0.6, 0.85, 1, 9),
      new THREE.MeshStandardMaterial({
        color: 0x4b5354,
        roughness: 0.76,
        metalness: 0.34,
      }),
      count,
    );
    const windows = this._createInstances(
      new THREE.BoxGeometry(0.85, 0.75, 0.06),
      new THREE.MeshBasicMaterial({
        color: 0xffcf88,
        toneMapped: false,
      }),
      count * 4,
    );

    for (let index = 0; index < count; index += 1) {
      const frame = this.getTrackFrame(index * (this.trackLength / count));
      const width = 10 + (index % 4) * 2.1;
      const height = 8 + (index % 5) * 2.2;
      const depth = 12 + (index % 3) * 3;
      const lateral = -22 - (index % 3) * 5;
      const position = frame.position
        .clone()
        .addScaledVector(frame.right, lateral);
      const mainIndex = index * 2;
      this._placeInstance(
        buildings,
        mainIndex,
        new THREE.Vector3(position.x, height / 2, position.z),
        frame.yaw,
        [width, height, depth],
      );
      this._placeInstance(
        roofs,
        mainIndex,
        new THREE.Vector3(position.x, height + 0.24, position.z),
        frame.yaw,
        [width + 0.5, 0.35, depth + 0.4],
      );
      const annex = position.clone().addScaledVector(frame.right, -11);
      this._placeInstance(
        buildings,
        mainIndex + 1,
        new THREE.Vector3(annex.x, 3.5, annex.z),
        frame.yaw,
        [8, 7, 11],
      );
      this._placeInstance(
        roofs,
        mainIndex + 1,
        new THREE.Vector3(annex.x, 7.15, annex.z),
        frame.yaw,
        [8.4, 0.3, 11.4],
      );

      const chimneyPosition = position
        .clone()
        .addScaledVector(frame.right, 2.4);
      this._placeInstance(
        chimneys,
        index,
        new THREE.Vector3(chimneyPosition.x, height + 3.2, chimneyPosition.z),
        frame.yaw,
        [1, height * 0.34, 1],
      );

      for (let window = 0; window < 4; window += 1) {
        const windowPosition = position
          .clone()
          .addScaledVector(frame.right, lateral < 0 ? 0.52 * width : -0.52 * width);
        windowPosition.y = 2.2 + (window % 2) * 1.8;
        windowPosition.addScaledVector(frame.tangent, (window - 1.5) * 1.9);
        this._placeInstance(
          windows,
          index * 4 + window,
          windowPosition,
          frame.yaw,
          [1, 1, 1],
        );
      }
    }
    this.scene.add(buildings, roofs, chimneys, windows);
  }

  _addPipeCrossings() {
    const count = Math.ceil(this.trackLength / 62);
    const legs = this._createInstances(
      new THREE.BoxGeometry(0.38, 6.8, 0.42),
      new THREE.MeshStandardMaterial({
        color: 0x515d61,
        roughness: 0.42,
        metalness: 0.78,
      }),
      count * 2,
    );
    const crossbeams = this._createInstances(
      new THREE.BoxGeometry(19, 0.42, 0.5),
      new THREE.MeshStandardMaterial({
        color: 0x59666a,
        roughness: 0.36,
        metalness: 0.82,
      }),
      count,
    );
    const pipes = this._createInstances(
      new THREE.CylinderGeometry(0.22, 0.22, 19, 10),
      new THREE.MeshStandardMaterial({
        color: 0x687477,
        roughness: 0.3,
        metalness: 0.86,
      }),
      count,
    );

    for (let index = 0; index < count; index += 1) {
      const frame = this.getTrackFrame(index * (this.trackLength / count));
      for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
        const side = sideIndex === 0 ? -1 : 1;
        const position = frame.position
          .clone()
          .addScaledVector(frame.right, side * 8.65);
        this._placeInstance(
          legs,
          index * 2 + sideIndex,
          new THREE.Vector3(position.x, 3.35, position.z),
          frame.yaw,
        );
      }
      this._placeInstance(
        crossbeams,
        index,
        new THREE.Vector3(frame.position.x, 6.8, frame.position.z),
        frame.yaw,
      );
      this.dummy.position.set(frame.position.x, 7.35, frame.position.z);
      this.dummy.rotation.set(0, frame.yaw, Math.PI / 2);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      pipes.setMatrixAt(index, this.dummy.matrix);
    }
    pipes.instanceMatrix.needsUpdate = true;
    this.scene.add(legs, crossbeams, pipes);
  }

  _addRockyHills() {
    const count = Math.ceil(this.trackLength / 7.5);
    const rocks = this._createInstances(
      new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({
        color: 0x30383a,
        roughness: 0.99,
        metalness: 0.02,
      }),
      count * 2,
    );
    for (let index = 0; index < count * 2; index += 1) {
      const distance = (index / (count * 2)) * this.trackLength;
      const frame = this.getTrackFrame(distance);
      const lateral = 11 + (index % 4) * 3.8;
      const position = frame.position
        .clone()
        .addScaledVector(frame.right, lateral);
      const scale = 2.4 + (index % 5) * 0.9;
      this._placeInstance(
        rocks,
        index,
        new THREE.Vector3(position.x, scale * 0.45 - 0.2, position.z),
        frame.yaw + (index % 3) * 0.4,
        [scale * 1.2, scale, scale * 1.5],
      );
    }
    this.scene.add(rocks);
  }

  _addDeadTrees() {
    const count = Math.ceil(this.trackLength / 22);
    const trunks = this._createInstances(
      new THREE.CylinderGeometry(0.14, 0.23, 5, 6),
      new THREE.MeshStandardMaterial({
        color: 0x343332,
        roughness: 1,
      }),
      count,
    );
    const branches = this._createInstances(
      new THREE.BoxGeometry(0.11, 2.1, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0x3b3937,
        roughness: 1,
      }),
      count * 3,
    );
    for (let index = 0; index < count; index += 1) {
      const frame = this.getTrackFrame(index * (this.trackLength / count));
      const position = frame.position
        .clone()
        .addScaledVector(frame.right, 13 + (index % 3) * 1.8);
      this._placeInstance(
        trunks,
        index,
        new THREE.Vector3(position.x, 2.3, position.z),
        frame.yaw,
      );
      for (let branch = 0; branch < 3; branch += 1) {
        const branchPosition = position
          .clone()
          .addScaledVector(frame.tangent, (branch - 1) * 0.4);
        branchPosition.y = 3.1 + branch * 0.55;
        this.dummy.position.copy(branchPosition);
        this.dummy.rotation.set(
          0,
          frame.yaw + branch * 1.9,
          branch % 2 === 0 ? -0.8 : 0.8,
        );
        this.dummy.scale.set(1, 1 - branch * 0.08, 1);
        this.dummy.updateMatrix();
        branches.setMatrixAt(index * 3 + branch, this.dummy.matrix);
      }
    }
    branches.instanceMatrix.needsUpdate = true;
    this.scene.add(trunks, branches);
  }

  _addWatchTowers() {
    const count = Math.ceil(this.trackLength / 138);
    const legs = this._createInstances(
      new THREE.BoxGeometry(0.2, 7.4, 0.2),
      new THREE.MeshStandardMaterial({
        color: 0x535f61,
        roughness: 0.4,
        metalness: 0.82,
      }),
      count * 4,
    );
    const platforms = this._createInstances(
      new THREE.BoxGeometry(3.2, 0.22, 3),
      new THREE.MeshStandardMaterial({
        color: 0x424d50,
        roughness: 0.52,
        metalness: 0.72,
      }),
      count,
    );
    const cabins = this._createInstances(
      new THREE.BoxGeometry(2.4, 1.8, 2.4),
      new THREE.MeshStandardMaterial({
        color: 0x313a3d,
        roughness: 0.52,
        metalness: 0.44,
      }),
      count,
    );

    for (let index = 0; index < count; index += 1) {
      const frame = this.getTrackFrame(index * (this.trackLength / count));
      const center = frame.position
        .clone()
        .addScaledVector(frame.right, 16.8);
      for (let leg = 0; leg < 4; leg += 1) {
        const x = leg % 2 === 0 ? -1.2 : 1.2;
        const z = leg < 2 ? -1.1 : 1.1;
        const position = center
          .clone()
          .addScaledVector(frame.right, x)
          .addScaledVector(frame.tangent, z);
        this._placeInstance(
          legs,
          index * 4 + leg,
          new THREE.Vector3(position.x, 3.65, position.z),
          frame.yaw,
        );
      }
      this._placeInstance(
        platforms,
        index,
        new THREE.Vector3(center.x, 7.3, center.z),
        frame.yaw,
      );
      this._placeInstance(
        cabins,
        index,
        new THREE.Vector3(center.x, 8.25, center.z),
        frame.yaw,
      );

      if (index % 2 === 0) this._addSearchlight(frame, center);
    }
    this.scene.add(legs, platforms, cabins);
  }

  _addSearchlight(frame, towerPosition) {
    const lightPosition = towerPosition
      .clone()
      .addScaledVector(frame.right, -0.35);
    lightPosition.y = 9.35;
    const targetPosition = frame.position
      .clone()
      .addScaledVector(frame.tangent, 22);
    targetPosition.y = 0.2;

    const spotlight = new THREE.SpotLight(
      0xe5d6b2,
      180,
      95,
      Math.PI / 5,
      0.68,
      1.5,
    );
    spotlight.position.copy(lightPosition);
    spotlight.target.position.copy(targetPosition);
    this.scene.add(spotlight, spotlight.target);

    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 18, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xd8d7c8,
        transparent: true,
        opacity: 0.045,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const direction = targetPosition.clone().sub(lightPosition).normalize();
    beam.position.copy(lightPosition).add(targetPosition).multiplyScalar(0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    this.scene.add(beam);
  }

  _addAtmosphere() {
    const moteCount = 180;
    const positions = new Float32Array(moteCount * 3);
    for (let index = 0; index < moteCount; index += 1) {
      const frame = this.getTrackFrame((index / moteCount) * this.trackLength);
      const point = frame.position
        .clone()
        .addScaledVector(frame.right, (Math.random() - 0.5) * 32);
      positions[index * 3] = point.x;
      positions[index * 3 + 1] = 0.5 + Math.random() * 10;
      positions[index * 3 + 2] = point.z;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.scene.add(
      new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          color: 0x9ca9aa,
          size: 0.045,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        }),
      ),
    );
  }

  _createInstances(geometry, material, count) {
    const instances = new THREE.InstancedMesh(geometry, material, count);
    instances.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    instances.castShadow = true;
    instances.receiveShadow = true;
    return instances;
  }

  _placeInstance(mesh, index, position, yaw, scale = [1, 1, 1], tilt = 0) {
    this.dummy.position.copy(position);
    this.dummy.rotation.set(0, yaw, tilt);
    this.dummy.scale.set(scale[0], scale[1], scale[2]);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  getTrackFrame(distance) {
    const normalizedDistance =
      ((distance % this.trackLength) + this.trackLength) % this.trackLength;
    const t = normalizedDistance / this.trackLength;
    const position = this.trackCurve.getPointAt(t);
    const tangent = this.trackCurve.getTangentAt(t).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    return {
      position,
      tangent,
      right,
      yaw: Math.atan2(-tangent.x, -tangent.z),
    };
  }

  _mapPoint(point) {
    const bounds = this.trackBounds;
    const scale = Math.min(
      (MAP_WIDTH - MAP_PADDING * 2) / (bounds.maxX - bounds.minX),
      (MAP_HEIGHT - MAP_PADDING * 2) / (bounds.maxZ - bounds.minZ),
    );
    return {
      x: MAP_WIDTH / 2 + (point.x - (bounds.minX + bounds.maxX) / 2) * scale,
      y: MAP_HEIGHT / 2 + (point.z - (bounds.minZ + bounds.maxZ) / 2) * scale,
    };
  }

  getMapPointAtDistance(distance) {
    return this._mapPoint(this.getTrackFrame(distance).position);
  }

  getMapPointAtPosition(position) {
    let closest = this.minimapSamples[0];
    let closestDistance = Infinity;
    for (const sample of this.minimapSamples) {
      const dx = sample.world.x - position.x;
      const dz = sample.world.z - position.z;
      const distance = dx * dx + dz * dz;
      if (distance < closestDistance) {
        closest = sample;
        closestDistance = distance;
      }
    }
    return closest.map;
  }

  _buildMinimapPath() {
    const count = 160;
    const points = [];
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (let index = 0; index < count; index += 1) {
      const point = this.trackCurve.getPointAt(index / count);
      points.push(point);
      minX = Math.min(minX, point.x);
      minZ = Math.min(minZ, point.z);
      maxX = Math.max(maxX, point.x);
      maxZ = Math.max(maxZ, point.z);
    }
    this.trackBounds = { minX, minZ, maxX, maxZ };
    this.minimapSamples = points.map((point) => ({
      world: point,
      map: this._mapPoint(point),
    }));
    return this.minimapSamples
      .map(({ map }, index) => {
        return `${index === 0 ? 'M' : 'L'}${map.x.toFixed(1)} ${map.y.toFixed(1)}`;
      })
      .join(' ') + ' Z';
  }

  render() {
    this.composer.render();
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }
}

