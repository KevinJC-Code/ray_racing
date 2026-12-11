import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ROAD_LENGTH = 80;
const ROAD_TILE_COUNT = 4;
const WORLD_LENGTH = ROAD_LENGTH * ROAD_TILE_COUNT;
const MAX_SPEED = 38;

export class Game {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x788589);
    this.scene.fog = new THREE.Fog(0x788589, 24, 155);

    this.camera = new THREE.PerspectiveCamera(
      65,
      window.innerWidth / window.innerHeight,
      0.1,
      260,
    );
    this.camera.position.set(0, 3.4, 9.5);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.previousTime = null;
    this.keys = new Set();
    this.speed = 0;
    this.distance = 0;
    this.steeringInput = 0;
    this.lateralVelocity = 0;
    this.cameraMode = 'chase';
    this.audioContext = null;
    this.audioEnabled = false;
    this.lastAudioGear = null;
    this.scenery = [];
    this.roadTiles = [];

    this.addLights();
    this.addGround();
    this.addRoad();
    this.addScenery();
    this.car = this.addCar();
    this.addRain();
    this.createHud();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.renderer.setAnimationLoop((time) => this.update(time));
  }

  addLights() {
    this.scene.add(new THREE.HemisphereLight(0xc4d2d3, 0x292d2b, 1.8));

    const sun = new THREE.DirectionalLight(0xffdfbd, 2.2);
    sun.position.set(-18, 30, 12);
    this.scene.add(sun);

    const farGlow = new THREE.PointLight(0xf3c58d, 70, 38, 2);
    farGlow.position.set(-9, 8, -42);
    this.scene.add(farGlow);
  }

  addGround() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 600),
      new THREE.MeshStandardMaterial({ color: 0x343b37, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.16, -100);
    this.scene.add(ground);
  }

  addRoad() {
    this.track = new THREE.Group();
    this.scene.add(this.track);

    const asphalt = new THREE.MeshStandardMaterial({
      color: 0x30363a,
      roughness: 0.38,
      metalness: 0.08,
    });
    const paint = new THREE.MeshBasicMaterial({ color: 0xc3c2b5 });
    const barrierMaterial = new THREE.MeshStandardMaterial({
      color: 0x666b68,
      roughness: 0.78,
    });
    const railMaterial = new THREE.MeshStandardMaterial({
      color: 0x50585a,
      metalness: 0.58,
      roughness: 0.4,
    });

    for (let index = 0; index < ROAD_TILE_COUNT; index += 1) {
      const tile = new THREE.Group();
      tile.position.z = -index * ROAD_LENGTH;

      const road = new THREE.Mesh(
        new THREE.PlaneGeometry(11, ROAD_LENGTH),
        asphalt,
      );
      road.rotation.x = -Math.PI / 2;
      road.position.y = -0.04;
      tile.add(road);

      for (const x of [-5.25, 5.25]) {
        const edgeLine = new THREE.Mesh(
          new THREE.BoxGeometry(0.13, 0.018, ROAD_LENGTH),
          paint,
        );
        edgeLine.position.set(x, 0.015, 0);
        tile.add(edgeLine);

        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.42, ROAD_LENGTH),
          railMaterial,
        );
        rail.position.set(x * 1.23, 0.48, 0);
        tile.add(rail);

        for (let postIndex = 0; postIndex < 10; postIndex += 1) {
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.2, 0.8, 0.24),
            barrierMaterial,
          );
          post.position.set(x * 1.23, 0.38, -ROAD_LENGTH / 2 + postIndex * 8);
          tile.add(post);
        }
      }

      for (let z = -ROAD_LENGTH / 2 + 5; z < ROAD_LENGTH / 2; z += 10) {
        const marker = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.02, 4.2),
          paint,
        );
        marker.position.set(0, 0.018, z);
        tile.add(marker);
      }

      this.track.add(tile);
      this.roadTiles.push(tile);
    }
  }

  addScenery() {
    this.environment = new THREE.Group();
    this.scene.add(this.environment);

    const buildingMaterial = new THREE.MeshStandardMaterial({
      color: 0x343b3a,
      roughness: 0.95,
    });
    const steelMaterial = new THREE.MeshStandardMaterial({
      color: 0x454d4e,
      metalness: 0.62,
      roughness: 0.48,
    });
    const windowMaterial = new THREE.MeshBasicMaterial({
      color: 0xc6ad83,
      transparent: true,
      opacity: 0.48,
    });
    const fenceMaterial = new THREE.MeshStandardMaterial({
      color: 0x515958,
      metalness: 0.4,
      roughness: 0.68,
    });

    for (let side of [-1, 1]) {
      for (let index = 0; index < 17; index += 1) {
        const z = -16 - index * 13;
        const fence = new THREE.Group();
        const x = side * 8.25;
        for (const height of [0.8, 1.65, 2.1]) {
          const rail = new THREE.Mesh(
            new THREE.BoxGeometry(0.055, 0.055, 12.5),
            fenceMaterial,
          );
          rail.position.set(x, height, z);
          fence.add(rail);
        }

        for (let postIndex = 0; postIndex < 11; postIndex += 1) {
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 2.1, 0.12),
            steelMaterial,
          );
          post.position.set(x, 1.05, z - 6 + postIndex * 1.2);
          fence.add(post);
        }

        for (let meshIndex = 0; meshIndex < 18; meshIndex += 1) {
          const strand = new THREE.Mesh(
            new THREE.BoxGeometry(0.025, 1.58, 0.025),
            fenceMaterial,
          );
          strand.position.set(x, 1.55, z - 5.8 + meshIndex * 0.68);
          fence.add(strand);
        }
        this.addSceneryObject(fence, true, z);

        if (index % 2 === 0) {
          const width = 8 + ((index * 7) % 8);
          const height = 6 + ((index * 5) % 9);
          const buildingX = side * (21 + width / 2);
          const building = new THREE.Group();
          const block = new THREE.Mesh(
            new THREE.BoxGeometry(width, height, 12 + (index % 3) * 5),
            buildingMaterial,
          );
          block.position.set(buildingX, height / 2 - 0.2, z - 4);
          building.add(block);

          const roof = new THREE.Mesh(
            new THREE.BoxGeometry(width + 0.5, 0.35, 13 + (index % 3) * 5),
            steelMaterial,
          );
          roof.position.set(
            buildingX,
            height + 0.05,
            z - 4,
          );
          building.add(roof);

          for (let windowIndex = 0; windowIndex < 4; windowIndex += 1) {
            const windowMesh = new THREE.Mesh(
              new THREE.BoxGeometry(0.75, 0.8, 0.08),
              windowMaterial,
            );
            windowMesh.position.set(
              buildingX - side * (width / 2 - 1.5 - windowIndex * 1.7),
              Math.min(height - 1, 2.5 + (windowIndex % 2) * 1.4),
              z + 2.1,
            );
            building.add(windowMesh);
          }
          this.addSceneryObject(building, true, z);

          if (index % 4 === 0) {
            this.addTower(side * 20, z - 10, 9 + (index % 3) * 3, steelMaterial);
          }
        }

        if (index % 3 === 0) {
          this.addStreetLight(side * 6.9, z - 2, steelMaterial);
        }
      }
    }

    this.addPipeBridge(-58, steelMaterial);
    this.addPipeBridge(-132, steelMaterial);
    this.addPipeBridge(-206, steelMaterial);

    const puddleMaterial = new THREE.MeshBasicMaterial({
      color: 0x839295,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
    });
    for (let index = 0; index < 30; index += 1) {
      const puddle = new THREE.Mesh(
        new THREE.PlaneGeometry(0.6 + (index % 4) * 0.5, 1.5 + (index % 5)),
        puddleMaterial,
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(((index * 7) % 15) - 7, -0.005, -index * 8 - 3);
      this.addSceneryObject(puddle);
    }
  }

  addTower(x, z, height, material) {
    const tower = new THREE.Group();
    const legGeometry = new THREE.BoxGeometry(0.18, height, 0.18);
    for (const offsetX of [-1.25, 1.25]) {
      for (const offsetZ of [-1.1, 1.1]) {
        const leg = new THREE.Mesh(legGeometry, material);
        leg.position.set(x + offsetX, height / 2, z + offsetZ);
        tower.add(leg);
      }
    }

    for (let level = 1; level <= 4; level += 1) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.14, 2.5),
        material,
      );
      beam.position.set(x, (height / 5) * level, z);
      tower.add(beam);
    }

    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.1, 2.8, 10),
      new THREE.MeshStandardMaterial({ color: 0x4d5655, roughness: 0.75 }),
    );
    tank.position.set(x, height + 1.4, z);
    tower.add(tank);
    this.addSceneryObject(tower, true, z);
  }

  addStreetLight(x, z, material) {
    const light = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.1, 7.5, 8),
      material,
    );
    pole.position.set(x, 3.75, z);
    light.add(pole);

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.09, 0.09),
      material,
    );
    arm.position.set(x - Math.sign(x) * 0.58, 7.25, z);
    light.add(arm);

    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.14, 0.3),
      new THREE.MeshBasicMaterial({ color: 0xe9d5a9 }),
    );
    lamp.position.set(x - Math.sign(x) * 1.08, 7.16, z);
    light.add(lamp);
    this.addSceneryObject(light, true, z);
  }

  addPipeBridge(z, material) {
    const bridge = new THREE.Group();
    const crossbar = new THREE.Mesh(
      new THREE.BoxGeometry(17, 0.42, 0.42),
      material,
    );
    crossbar.position.set(0, 6.4, z);
    bridge.add(crossbar);

    for (const x of [-7.8, 7.8]) {
      const support = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 6.4, 0.38),
        material,
      );
      support.position.set(x, 3.2, z);
      bridge.add(support);
    }

    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 17, 10),
      new THREE.MeshStandardMaterial({ color: 0x59605d, metalness: 0.7 }),
    );
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 7.15, z - 0.8);
    bridge.add(pipe);
    this.addSceneryObject(bridge, true, z);
  }

  addSceneryObject(object, wrap = true, anchorZ = 0) {
    if (object instanceof THREE.Group) {
      for (const child of object.children) {
        child.position.z -= anchorZ;
      }
      object.position.z = anchorZ;
    }

    this.environment.add(object);
    if (wrap) this.scenery.push(object);
  }

  addCar() {
    const car = new THREE.Group();
    const placeholder = this.createPlaceholderCar();
    car.add(placeholder);
    car.scale.setScalar(1.35);
    car.position.set(0, 0, 1);
    this.scene.add(car);

    const loader = new GLTFLoader();
    const modelUrl = new URL('../assets/glb/cyberpunk_car.glb', import.meta.url);
    loader.load(
      modelUrl.href,
      (gltf) => {
        const model = gltf.scene;
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        const dimensions = bounds.getSize(new THREE.Vector3());

        if (
          bounds.isEmpty() ||
          dimensions.x <= 0 ||
          dimensions.y <= 0 ||
          dimensions.z <= 0
        ) {
          this.showCarLoadError('O modelo 3D não contém uma forma visível.');
          return;
        }

        const center = bounds.getCenter(new THREE.Vector3());
        const scale = Math.min(2.6 / dimensions.x, 4.8 / dimensions.z);
        model.scale.setScalar(scale);
        model.position.set(
          -center.x * scale,
          -bounds.min.y * scale,
          -center.z * scale,
        );

        for (const child of car.children) {
          child.traverse((part) => {
            if (part.geometry) part.geometry.dispose();
            if (Array.isArray(part.material)) {
              for (const material of part.material) material.dispose();
            } else if (part.material) {
              part.material.dispose();
            }
          });
        }
        car.clear();
        car.add(model);
      },
      undefined,
      (error) => {
        console.error('Não foi possível carregar o modelo 3D do carro.', error);
        this.showCarLoadError('Não foi possível carregar o modelo 3D do carro.');
      },
    );

    return car;
  }

  createPlaceholderCar() {
    const car = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x9f402d,
      roughness: 0.42,
      metalness: 0.16,
    });
    const glassMaterial = new THREE.MeshStandardMaterial({
      color: 0x202c30,
      roughness: 0.24,
      metalness: 0.25,
    });
    const blackMaterial = new THREE.MeshStandardMaterial({
      color: 0x171a1a,
      roughness: 0.75,
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.68, 3.65),
      bodyMaterial,
    );
    body.position.y = 0.68;
    car.add(body);

    const hood = new THREE.Mesh(
      new THREE.BoxGeometry(1.82, 0.22, 1.05),
      bodyMaterial,
    );
    hood.position.set(0, 1.08, -1.02);
    car.add(hood);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.9, 1.8),
      glassMaterial,
    );
    cabin.position.set(0, 1.36, 0.35);
    car.add(cabin);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.15, 1.55),
      bodyMaterial,
    );
    roof.position.set(0, 1.86, 0.28);
    car.add(roof);

    const rearWindow = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.5, 0.055),
      new THREE.MeshStandardMaterial({
        color: 0x172327,
        roughness: 0.3,
        metalness: 0.16,
      }),
    );
    rearWindow.position.set(0, 1.44, 1.28);
    car.add(rearWindow);

    const bumper = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.2, 0.22),
      blackMaterial,
    );
    bumper.position.set(0, 0.42, 1.82);
    car.add(bumper);

    const tailLampMaterial = new THREE.MeshStandardMaterial({
      color: 0x7d1e16,
      emissive: 0xf02b16,
      emissiveIntensity: 1.2,
    });
    for (const x of [-0.72, 0.72]) {
      const tailLamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.3, 0.09),
        tailLampMaterial,
      );
      tailLamp.position.set(x, 0.84, 1.86);
      car.add(tailLamp);
    }

    const wheelGeometry = new THREE.CylinderGeometry(0.39, 0.39, 0.28, 16);
    const wheelMaterial = new THREE.MeshStandardMaterial({
      color: 0x111314,
      roughness: 0.88,
    });
    for (const x of [-1.01, 1.01]) {
      for (const z of [-1.18, 1.18]) {
        const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.4, z);
        car.add(wheel);
      }
    }

    return car;
  }

  showCarLoadError(message) {
    const errorMessage = document.createElement('p');
    errorMessage.className = 'model-load-error';
    errorMessage.textContent = message;
    this.container.appendChild(errorMessage);
  }

  addRain() {
    const positions = new Float32Array(240 * 6);
    for (let index = 0; index < 240; index += 1) {
      const x = (Math.random() - 0.5) * 38;
      const y = Math.random() * 18;
      const z = Math.random() * -65;
      const offset = index * 6;
      positions[offset] = x;
      positions[offset + 1] = y;
      positions[offset + 2] = z;
      positions[offset + 3] = x - 0.08;
      positions[offset + 4] = y - 0.65;
      positions[offset + 5] = z;
    }

    this.rainGeometry = new THREE.BufferGeometry();
    this.rainGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3),
    );
    this.rain = new THREE.LineSegments(
      this.rainGeometry,
      new THREE.LineBasicMaterial({
        color: 0xb9c8c8,
        transparent: true,
        opacity: 0.23,
      }),
    );
    this.scene.add(this.rain);
  }

  createHud() {
    this.container.insertAdjacentHTML(
      'beforeend',
      `<div class="game-hud" aria-label="Informações da corrida">
        <section class="hud-speed">
          <div class="speed-readout"><span data-speed>000</span><small>KM/H</small></div>
          <div class="gear-readout">GEAR <strong data-gear>1</strong></div>
        </section>
        <section class="hud-race">
          <div>LAP <strong data-lap>1</strong><span class="hud-muted">/ 3</span></div>
          <div>POS <strong>4</strong><span class="hud-muted">/ 8</span></div>
        </section>
        <section class="hud-map" aria-label="Mapa da pista">
          <svg viewBox="0 0 170 130" role="img" aria-label="Traçado da pista">
            <path class="map-outline" d="M47 111 C25 104 29 82 43 70 L28 55 C18 45 26 28 45 25 L98 15 C119 11 133 25 126 43 L119 58 C145 63 155 79 143 96 C132 113 109 116 96 101 L79 92 C68 108 59 116 47 111Z" />
            <path class="map-route" d="M47 111 C25 104 29 82 43 70 L28 55 C18 45 26 28 45 25 L98 15 C119 11 133 25 126 43 L119 58 C145 63 155 79 143 96 C132 113 109 116 96 101 L79 92 C68 108 59 116 47 111Z" />
            <circle class="map-player" cx="47" cy="111" r="4" />
          </svg>
          <span>DIST: <strong data-distance>480</strong>m</span>
        </section>
        <button class="hud-action-button audio-toggle" data-audio-toggle type="button" aria-pressed="false">LIGAR SOM</button>
        <button class="hud-action-button camera-toggle" data-camera-toggle type="button">CÂMARA: PERSEGUIÇÃO</button>
        <div class="hud-controls">W / ↑ ACELERAR <i></i> A D / ← → VIRAR <i></i> S / ↓ TRAVAR / RECUAR <i></i> C: CÂMARA</div>
      </div>`,
    );

    this.speedReadout = this.container.querySelector('[data-speed]');
    this.gearReadout = this.container.querySelector('[data-gear]');
    this.lapReadout = this.container.querySelector('[data-lap]');
    this.distanceReadout = this.container.querySelector('[data-distance]');
    this.playerMarker = this.container.querySelector('.map-player');
    this.audioToggle = this.container.querySelector('[data-audio-toggle]');
    this.cameraToggle = this.container.querySelector('[data-camera-toggle]');
    this.audioToggle.addEventListener('click', this.toggleAudio);
    this.cameraToggle.addEventListener('click', this.toggleCamera);
  }

  toggleCamera = () => {
    this.cameraMode = this.cameraMode === 'chase' ? 'high' : 'chase';
    const isChaseCamera = this.cameraMode === 'chase';
    this.camera.fov = isChaseCamera ? 65 : 58;
    this.camera.updateProjectionMatrix();
    this.cameraToggle.textContent = isChaseCamera
      ? 'CÂMARA: PERSEGUIÇÃO'
      : 'CÂMARA: ELEVADA';
  };

  createAudioGraph() {
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) {
      this.showAudioError('Este navegador não suporta o áudio do jogo.');
      this.audioToggle.disabled = true;
      return false;
    }

    this.audioContext = new AudioContextConstructor();
    const context = this.audioContext;
    const masterGain = context.createGain();
    masterGain.gain.value = 0.32;
    masterGain.connect(context.destination);

    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 720;
    engineFilter.Q.value = 0.8;

    this.engineGain = context.createGain();
    this.engineGain.gain.value = 0;
    this.engineGain.connect(engineFilter);
    engineFilter.connect(masterGain);

    this.engineOscillators = [];
    for (const [frequency, volume] of [[42, 0.62], [84, 0.28], [127, 0.1]]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      gain.gain.value = volume;
      oscillator.connect(gain);
      gain.connect(this.engineGain);
      oscillator.start();
      this.engineOscillators.push(oscillator);
    }

    const noiseBuffer = context.createBuffer(
      1,
      context.sampleRate,
      context.sampleRate,
    );
    const noiseData = noiseBuffer.getChannelData(0);
    for (let index = 0; index < noiseData.length; index += 1) {
      noiseData[index] = Math.random() * 2 - 1;
    }

    const friction = context.createBufferSource();
    friction.buffer = noiseBuffer;
    friction.loop = true;
    const frictionFilter = context.createBiquadFilter();
    frictionFilter.type = 'bandpass';
    frictionFilter.frequency.value = 1450;
    frictionFilter.Q.value = 0.55;
    this.frictionGain = context.createGain();
    this.frictionGain.gain.value = 0;
    friction.connect(frictionFilter);
    frictionFilter.connect(this.frictionGain);
    this.frictionGain.connect(masterGain);
    friction.start();

    this.reverseOscillator = context.createOscillator();
    this.reverseOscillator.type = 'sine';
    this.reverseOscillator.frequency.value = 190;
    this.reverseGain = context.createGain();
    this.reverseGain.gain.value = 0;
    this.reverseOscillator.connect(this.reverseGain);
    this.reverseGain.connect(masterGain);
    this.reverseOscillator.start();

    this.audioMasterGain = masterGain;
    return true;
  }

  enableAudio() {
    if (!this.audioContext && !this.createAudioGraph()) return;

    this.audioContext
      .resume()
      .then(() => {
        this.audioEnabled = true;
        this.audioToggle.textContent = 'DESLIGAR SOM';
        this.audioToggle.setAttribute('aria-pressed', 'true');
      })
      .catch((error) => {
        console.error('Não foi possível ativar o áudio do jogo.', error);
        this.showAudioError('Não foi possível ativar o áudio do jogo.');
      });
  }

  toggleAudio = () => {
    if (!this.audioEnabled) {
      this.enableAudio();
      return;
    }

    this.audioContext
      .suspend()
      .then(() => {
        this.audioEnabled = false;
        this.audioToggle.textContent = 'LIGAR SOM';
        this.audioToggle.setAttribute('aria-pressed', 'false');
      })
      .catch((error) => {
        console.error('Não foi possível desligar o áudio do jogo.', error);
        this.showAudioError('Não foi possível desligar o áudio do jogo.');
      });
  };

  showAudioError(message) {
    const errorMessage = document.createElement('p');
    errorMessage.className = 'audio-error';
    errorMessage.textContent = message;
    this.container.appendChild(errorMessage);
  }

  playGearShift() {
    const context = this.audioContext;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(145, now);
    oscillator.frequency.exponentialRampToValueAtTime(72, now + 0.09);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    oscillator.connect(gain);
    gain.connect(this.audioMasterGain);
    oscillator.start(now);
    oscillator.stop(now + 0.11);
  }

  updateAudio(accelerating, braking, steering) {
    if (!this.audioEnabled || !this.audioContext) return;

    const context = this.audioContext;
    const now = context.currentTime;
    const absoluteSpeed = Math.abs(this.speed);
    const speedRatio = THREE.MathUtils.clamp(absoluteSpeed / MAX_SPEED, 0, 1);
    const reversing = this.speed < -0.15;
    const gear = reversing ? 'R' : Math.min(6, Math.floor(this.speed / 6.5) + 1);

    if (this.lastAudioGear === null) {
      this.lastAudioGear = gear;
    } else if (gear !== this.lastAudioGear) {
      this.playGearShift();
      this.lastAudioGear = gear;
    }

    const idleRpm = reversing ? 46 : 54;
    const rpm = idleRpm + speedRatio * (reversing ? 72 : 145);
    this.engineOscillators.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(
        rpm * (index + 1),
        now,
        0.07,
      );
    });

    const throttle = accelerating || (braking && reversing) ? 1 : 0;
    const engineVolume = 0.045 + speedRatio * (0.09 + throttle * 0.11);
    this.engineGain.gain.setTargetAtTime(engineVolume, now, 0.08);

    const skidVolume =
      absoluteSpeed > 12 && steering !== 0
        ? Math.min(0.15, speedRatio * Math.abs(steering) * 0.19)
        : 0;
    const brakeVolume =
      braking && !reversing ? Math.min(0.055, speedRatio * 0.07) : 0;
    this.frictionGain.gain.setTargetAtTime(
      Math.max(skidVolume, brakeVolume),
      now,
      0.06,
    );
    this.reverseGain.gain.setTargetAtTime(
      reversing ? 0.012 + speedRatio * 0.018 : 0,
      now,
      0.08,
    );
  }

  handleKeyDown = (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    this.keys.add(key);
    if (!this.audioContext) this.enableAudio();
    if (key === 'c' && !event.repeat) this.toggleCamera();
  };

  handleKeyUp = (event) => {
    this.keys.delete(event.key.toLowerCase());
  };

  handleBlur = () => {
    this.keys.clear();
  };

  update(time) {
    const delta =
      this.previousTime === null
        ? 0
        : Math.min((time - this.previousTime) / 1000, 0.05);
    this.previousTime = time;
    const accelerating = this.keys.has('w') || this.keys.has('arrowup');
    const braking = this.keys.has('s') || this.keys.has('arrowdown');
    const steeringLeft = this.keys.has('a') || this.keys.has('arrowleft');
    const steeringRight = this.keys.has('d') || this.keys.has('arrowright');

    if (accelerating) {
      if (this.speed < 0) this.speed = Math.min(0, this.speed + 24 * delta);
      else this.speed = Math.min(MAX_SPEED, this.speed + 14 * delta);
    } else if (braking) {
      if (this.speed > 0) this.speed = Math.max(0, this.speed - 24 * delta);
      else this.speed = Math.max(-8, this.speed - 5 * delta);
    } else if (this.speed > 0) {
      this.speed = Math.max(0, this.speed - 2.2 * delta);
    } else {
      this.speed = Math.min(0, this.speed + 2.2 * delta);
    }

    const steering = Number(steeringRight) - Number(steeringLeft);
    const travelDirection = this.speed < 0 ? -1 : 1;
    const speedRatio = Math.abs(this.speed) / MAX_SPEED;
    this.steeringInput = THREE.MathUtils.damp(
      this.steeringInput,
      steering,
      steering === 0 ? 2.1 : 3.2,
      delta,
    );

    const targetHeading =
      -this.steeringInput * (0.035 + speedRatio * 0.28) * travelDirection;
    this.car.rotation.y = THREE.MathUtils.damp(
      this.car.rotation.y,
      targetHeading,
      2.4,
      delta,
    );

    const targetLateralVelocity =
      -Math.sin(this.car.rotation.y) * Math.abs(this.speed) * 0.22;
    this.lateralVelocity = THREE.MathUtils.damp(
      this.lateralVelocity,
      targetLateralVelocity,
      this.steeringInput === 0 ? 2.3 : 3,
      delta,
    );
    this.car.position.x = THREE.MathUtils.clamp(
      this.car.position.x + this.lateralVelocity * delta,
      -3.4,
      3.4,
    );
    if (Math.abs(this.car.position.x) >= 3.4) this.lateralVelocity = 0;

    const movement = this.speed * delta;
    this.distance += Math.max(0, movement);
    this.track.position.z += movement;
    this.environment.position.z += movement;
    this.updateAudio(accelerating, braking, steering);
    this.updateRoad();
    this.updateScenery();
    this.updateRain(delta);
    this.updateCamera(delta);
    this.updateHud();
    this.renderer.render(this.scene, this.camera);
  }

  updateRoad() {
    for (const tile of this.roadTiles) {
      if (tile.position.z + this.track.position.z > ROAD_LENGTH / 2) {
        tile.position.z -= WORLD_LENGTH;
      } else if (
        tile.position.z + this.track.position.z <
        -WORLD_LENGTH + ROAD_LENGTH / 2
      ) {
        tile.position.z += WORLD_LENGTH;
      }
    }
  }

  updateScenery() {
    for (const object of this.scenery) {
      const worldZ = object.position.z + this.environment.position.z;
      if (worldZ > 28) {
        object.position.z -= 260;
      } else if (worldZ < -232) {
        object.position.z += 260;
      }
    }
  }

  updateRain(delta) {
    const positions = this.rainGeometry.attributes.position;
    for (let index = 0; index < positions.count; index += 2) {
      let y = positions.getY(index) - 18 * delta;
      let z = positions.getZ(index) + this.speed * delta * 0.8;
      if (y < 0 || z > 14) {
        y = 12 + Math.random() * 8;
        z = -55 - Math.random() * 18;
      }
      positions.setY(index, y);
      positions.setY(index + 1, y - 0.65);
      positions.setZ(index, z);
      positions.setZ(index + 1, z);
    }
    positions.needsUpdate = true;
  }

  updateCamera(delta) {
    const isChaseCamera = this.cameraMode === 'chase';
    const cameraHeight = isChaseCamera ? 3.3 : 6.1;
    const cameraDistance = isChaseCamera ? 8.5 : 12.5;
    const lookAhead = isChaseCamera ? 15 : 24;
    const targetX = this.car.position.x + Math.sin(this.car.rotation.y) * 1.1;

    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      targetX,
      isChaseCamera ? 3.2 : 2.5,
      delta,
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      cameraHeight,
      2.5,
      delta,
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      this.car.position.z + cameraDistance,
      2.5,
      delta,
    );
    this.camera.lookAt(
      this.car.position.x * 0.45,
      isChaseCamera ? 1.15 : 1.1,
      this.car.position.z - lookAhead,
    );
  }

  updateHud() {
    const kilometresPerHour = Math.round(Math.abs(this.speed) * 3.6);
    const gear =
      this.speed < -0.15
        ? 'R'
        : String(Math.min(6, Math.floor(this.speed / 6.5) + 1));
    const lap = Math.min(3, Math.floor(this.distance / 1200) + 1);
    const remaining = Math.max(0, 480 - Math.floor(this.distance % 480));
    const progress = (this.distance % 900) / 900;

    this.speedReadout.textContent = String(kilometresPerHour).padStart(3, '0');
    this.gearReadout.textContent = String(gear);
    this.lapReadout.textContent = String(lap);
    this.distanceReadout.textContent = String(remaining);
    this.playerMarker.setAttribute('cx', String(47 + Math.sin(progress * Math.PI * 2) * 30));
    this.playerMarker.setAttribute('cy', String(70 + Math.cos(progress * Math.PI * 2) * 35));
  }

  handleResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  };
}
