import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VehiclePhysics, VEHICLE_BODY_OFFSET } from './Physics.js';
import { GameScene } from './Scene.js';

const MAX_SPEED = 38;
const SPRAY_PARTICLE_COUNT = 150;

export class Game {
  constructor(container) {
    this.container = container;
    this.view = new GameScene(container);
    this.scene = this.view.scene;
    this.camera = this.view.camera;
    this.physics = new VehiclePhysics({
      curve: this.view.trackCurve,
      barriers: this.view.collisionBarriers,
    });

    this.previousTime = null;
    this.keys = new Set();
    this.speed = 0;
    this.distance = 0;
    this.steering = 0;
    this.cameraMode = 'chase';
    this.audioContext = null;
    this.audioEnabled = false;
    this.lastAudioGear = null;

    this.car = this.addCar();
    this.addRain();
    this.addWaterSpray();
    this.createHud();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.view.renderer.setAnimationLoop((time) => this.update(time));
  }

  addCar() {
    const car = new THREE.Group();
    const placeholder = this.createPlaceholderCar();
    car.add(placeholder);
    car.position.set(
      this.physics.chassisBody.position.x,
      this.physics.chassisBody.position.y - VEHICLE_BODY_OFFSET,
      this.physics.chassisBody.position.z,
    );
    car.quaternion.copy(this.physics.chassisBody.quaternion);
    this.scene.add(car);
    this.addVehicleLights(car);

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

        placeholder.traverse((part) => {
          if (part.geometry) part.geometry.dispose();
          const materials = Array.isArray(part.material)
            ? part.material
            : [part.material];
          materials.filter(Boolean).forEach((material) => material.dispose());
        });
        car.remove(placeholder);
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

  addVehicleLights(car) {
    const headlampMaterial = new THREE.MeshStandardMaterial({
      color: 0xffe6b2,
      emissive: 0xffd88b,
      emissiveIntensity: 5.2,
      roughness: 0.24,
    });
    const tailLampMaterial = new THREE.MeshStandardMaterial({
      color: 0x7d1e16,
      emissive: 0xff271d,
      emissiveIntensity: 3.8,
      roughness: 0.3,
    });

    for (const x of [-0.82, 0.82]) {
      const headlamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.14, 0.08),
        headlampMaterial,
      );
      headlamp.position.set(x, 0.68, -2.24);
      car.add(headlamp);

      const spotlight = new THREE.SpotLight(
        0xffe3b2,
        95,
        72,
        Math.PI / 7,
        0.62,
        1.4,
      );
      spotlight.position.set(x, 0.72, -2.18);
      spotlight.target.position.set(x * 1.3, 0.1, -28);
      car.add(spotlight, spotlight.target);

      const tailLamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.24, 0.08),
        tailLampMaterial,
      );
      tailLamp.position.set(x, 0.6, 2.24);
      car.add(tailLamp);

      const rearGlow = new THREE.PointLight(0xff3028, 2.8, 8, 2);
      rearGlow.position.set(x, 0.62, 2.35);
      car.add(rearGlow);
    }
  }

  createPlaceholderCar() {
    const car = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x914333,
      roughness: 0.36,
      metalness: 0.22,
    });
    const glassMaterial = new THREE.MeshStandardMaterial({
      color: 0x182529,
      roughness: 0.18,
      metalness: 0.3,
    });
    const trimMaterial = new THREE.MeshStandardMaterial({
      color: 0x15191a,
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
      glassMaterial,
    );
    rearWindow.position.set(0, 1.44, 1.28);
    car.add(rearWindow);

    const bumper = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.2, 0.22),
      trimMaterial,
    );
    bumper.position.set(0, 0.42, 1.82);
    car.add(bumper);

    const tailLamps = new THREE.MeshStandardMaterial({
      color: 0x7d1e16,
      emissive: 0xf02b16,
      emissiveIntensity: 1.5,
    });
    for (const x of [-0.72, 0.72]) {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.3, 0.09),
        tailLamps,
      );
      lamp.position.set(x, 0.84, 1.86);
      car.add(lamp);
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
    const count = 280;
    const positions = new Float32Array(count * 6);
    for (let index = 0; index < count; index += 1) {
      const x = (Math.random() - 0.5) * 40;
      const y = Math.random() * 20;
      const z = Math.random() * -72;
      const offset = index * 6;
      positions[offset] = x;
      positions[offset + 1] = y;
      positions[offset + 2] = z;
      positions[offset + 3] = x - 0.09;
      positions[offset + 4] = y - 0.72;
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
        color: 0xc3d0d2,
        transparent: true,
        opacity: 0.25,
      }),
    );
    this.scene.add(this.rain);
  }

  addWaterSpray() {
    const positions = new Float32Array(SPRAY_PARTICLE_COUNT * 3);
    positions.fill(-100);
    this.sprayLifetimes = new Float32Array(SPRAY_PARTICLE_COUNT);
    this.sprayVelocities = Array.from(
      { length: SPRAY_PARTICLE_COUNT },
      () => new THREE.Vector3(),
    );
    this.sprayGeometry = new THREE.BufferGeometry();
    this.sprayGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3),
    );
    this.spray = new THREE.Points(
      this.sprayGeometry,
      new THREE.PointsMaterial({
        color: 0xc6d2d3,
        size: 0.16,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.spray.frustumCulled = false;
    this.scene.add(this.spray);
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
          <svg viewBox="0 0 180 140" role="img" aria-label="Traçado da pista">
            <path class="map-outline" d="${this.view.minimapPath}" />
            <path class="map-route" d="${this.view.minimapPath}" />
            <circle class="map-player" data-map-player cx="90" cy="70" r="4" />
          </svg>
          <span>DIST: <strong data-distance>0</strong>m</span>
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
    this.playerMarker = this.container.querySelector('[data-map-player]');
    this.audioToggle = this.container.querySelector('[data-audio-toggle]');
    this.cameraToggle = this.container.querySelector('[data-camera-toggle]');
    this.audioToggle.addEventListener('click', this.toggleAudio);
    this.cameraToggle.addEventListener('click', this.toggleCamera);
  }

  toggleCamera = () => {
    this.cameraMode = this.cameraMode === 'chase' ? 'high' : 'chase';
    this.cameraToggle.textContent =
      this.cameraMode === 'chase'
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
      oscillator.frequency.setTargetAtTime(rpm * (index + 1), now, 0.07);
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
    const steering =
      Number(this.keys.has('d') || this.keys.has('arrowright')) -
      Number(this.keys.has('a') || this.keys.has('arrowleft'));
    const vehicleState = this.physics.update({
      delta,
      accelerating,
      braking,
      steering,
    });

    this.speed = vehicleState.speed;
    this.steering = vehicleState.steering;
    this.car.position.set(
      vehicleState.position.x,
      vehicleState.position.y - VEHICLE_BODY_OFFSET,
      vehicleState.position.z,
    );
    this.car.quaternion.copy(vehicleState.quaternion);
    this.car.updateMatrixWorld(true);

    this.distance += Math.max(0, this.speed * delta);
    this.updateAudio(accelerating, braking, steering);
    this.updateRain(delta);
    this.updateWaterSpray(delta);
    this.updateCamera(delta);
    this.updateHud();
    this.view.render();
  }

  updateRain(delta) {
    const positions = this.rainGeometry.attributes.position;
    for (let index = 0; index < positions.count; index += 2) {
      let y = positions.getY(index) - 19 * delta;
      let z = positions.getZ(index) + this.speed * delta * 0.85;
      if (y < 0 || z > 18) {
        y = 12 + Math.random() * 11;
        z = -62 - Math.random() * 20;
      }
      positions.setY(index, y);
      positions.setY(index + 1, y - 0.72);
      positions.setZ(index, z);
      positions.setZ(index + 1, z);
    }
    positions.needsUpdate = true;
    this.rain.position.copy(this.car.position);
    this.rain.quaternion.copy(this.car.quaternion);
  }

  updateWaterSpray(delta) {
    const positions = this.sprayGeometry.attributes.position;
    const speedRatio = THREE.MathUtils.clamp(Math.abs(this.speed) / MAX_SPEED, 0, 1);
    const activeCount = Math.floor(speedRatio * SPRAY_PARTICLE_COUNT);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.car.quaternion);
    const rearward = forward.negate();

    for (let index = 0; index < SPRAY_PARTICLE_COUNT; index += 1) {
      if (index >= activeCount || speedRatio < 0.08) {
        this.sprayLifetimes[index] = 0;
        positions.setXYZ(index, this.car.position.x, -100, this.car.position.z);
        continue;
      }

      if (this.sprayLifetimes[index] <= 0) {
        const side = index % 2 === 0 ? -0.75 : 0.75;
        const spawn = this.car.localToWorld(
          new THREE.Vector3(side, 0.12, 1.95),
        );
        positions.setXYZ(index, spawn.x, spawn.y, spawn.z);
        this.sprayVelocities[index]
          .copy(rearward)
          .multiplyScalar(0.8 + speedRatio * 2.2)
          .add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 1 + Math.random() * 2, 0));
        this.sprayLifetimes[index] = 0.3 + Math.random() * 0.55;
      }

      const velocity = this.sprayVelocities[index];
      velocity.y -= 2.8 * delta;
      positions.setXYZ(
        index,
        positions.getX(index) + velocity.x * delta,
        positions.getY(index) + velocity.y * delta,
        positions.getZ(index) + velocity.z * delta,
      );
      this.sprayLifetimes[index] -= delta;
    }
    positions.needsUpdate = true;
  }

  updateCamera(delta) {
    const isChaseCamera = this.cameraMode === 'chase';
    const speedRatio = THREE.MathUtils.clamp(Math.abs(this.speed) / MAX_SPEED, 0, 1);
    const cameraHeight = isChaseCamera ? 3.8 : 9.2;
    const cameraDistance = isChaseCamera ? 9.5 : 17;
    const lookAhead = isChaseCamera ? 14 : 24;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.car.quaternion);
    const targetPosition = this.car.position
      .clone()
      .addScaledVector(forward, -cameraDistance);
    targetPosition.y += cameraHeight;

    const followBlend = 1 - Math.exp(-(isChaseCamera ? 4.2 : 2.8) * delta);
    this.camera.position.lerp(targetPosition, followBlend);

    const target = this.car.position
      .clone()
      .addScaledVector(forward, lookAhead);
    target.y += 1.1;
    this.camera.lookAt(target);
    this.camera.rotateZ(-this.steering * speedRatio * 0.035);

    const targetFov = (isChaseCamera ? 64 : 57) + speedRatio * 12;
    const previousFov = this.camera.fov;
    this.camera.fov += (targetFov - this.camera.fov) * followBlend;
    if (Math.abs(this.camera.fov - previousFov) > 0.01) {
      this.camera.updateProjectionMatrix();
    }
  }

  updateHud() {
    const kilometresPerHour = Math.round(Math.abs(this.speed) * 3.6);
    const gear =
      this.speed < -0.15
        ? 'R'
        : String(Math.min(6, Math.floor(this.speed / 6.5) + 1));
    const lap = Math.min(3, Math.floor(this.distance / this.view.trackLength) + 1);
    const mapPoint = this.view.getMapPointAtPosition(this.car.position);

    this.speedReadout.textContent = String(kilometresPerHour).padStart(3, '0');
    this.gearReadout.textContent = String(gear);
    this.lapReadout.textContent = String(lap);
    this.distanceReadout.textContent = String(Math.floor(this.distance));
    this.playerMarker.setAttribute('cx', String(mapPoint.x));
    this.playerMarker.setAttribute('cy', String(mapPoint.y));
  }

  handleResize = () => {
    this.view.resize();
  };
}
