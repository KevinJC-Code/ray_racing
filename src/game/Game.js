import * as THREE from 'three';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class Game {
  constructor(container) {
    this.container = container;
    this.speed = 0;
    this.steering = 0;
    this.cameraMode = 0;
    this.audioEnabled = false;
    this.lastGear = 'N';
    this.timer = new THREE.Timer();
    this.timer.connect(document);
    this.keys = new Set();
    this.scenery = [];
    this.lamps = [];
    this.laneDashes = [];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080d13);
    this.scene.fog = new THREE.FogExp2(0x080d13, 0.012);

    this.camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.1, 500);
    this.camera.position.set(0, 6, 12);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.container.prepend(this.renderer.domElement);

    this.createLighting();
    this.createRoad();
    this.createCar();
    this.createScenery();
    this.createRain();
    this.bindEvents();
    this.animate();
  }

  createLighting() {
    this.scene.add(new THREE.HemisphereLight(0x8293a5, 0x14191e, 1.1));
    const moon = new THREE.DirectionalLight(0xa6c0dc, 2.2);
    moon.position.set(-7, 14, 8);
    this.scene.add(moon);
    const fill = new THREE.PointLight(0x4c879a, 18, 35, 2);
    fill.position.set(0, 5, -12);
    this.scene.add(fill);
  }

  createRoad() {
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 420),
      new THREE.MeshStandardMaterial({ color: 0x242a2e, roughness: 0.25, metalness: 0.25 }),
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(0, -0.08, -150);
    this.scene.add(asphalt);

    const shoulderMaterial = new THREE.MeshStandardMaterial({ color: 0x151b20, roughness: 0.7 });
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(16, 420), shoulderMaterial);
      shoulder.rotation.x = -Math.PI / 2;
      shoulder.position.set(side * 14.5, -0.1, -150);
      this.scene.add(shoulder);

      const edgeLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.025, 420),
        new THREE.MeshBasicMaterial({ color: 0xa2a9a0 }),
      );
      edgeLine.position.set(side * 5.85, -0.04, -150);
      this.scene.add(edgeLine);
    }

    const laneMaterial = new THREE.MeshBasicMaterial({ color: 0x88908d, transparent: true, opacity: 0.6 });
    for (let z = 12; z > -355; z -= 12) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 5), laneMaterial);
      dash.position.set(0, -0.035, z);
      this.scene.add(dash);
      this.laneDashes.push(dash);
    }

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.MeshStandardMaterial({ color: 0x10161a, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.14, -140);
    this.scene.add(ground);
  }

  createCar() {
    this.car = new THREE.Group();
    this.car.position.set(0, 0.05, 0);
    this.scene.add(this.car);

    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x18272c, metalness: 0.76, roughness: 0.25 });
    const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x0b1115, metalness: 0.5, roughness: 0.34 });
    const glassMaterial = new THREE.MeshStandardMaterial({
      color: 0x172b32, metalness: 0.65, roughness: 0.16, transparent: true, opacity: 0.82,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.62, 4), bodyMaterial);
    body.position.y = 0.73;
    this.car.add(body);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 1.18), bodyMaterial);
    hood.position.set(0, 1.08, -1.25);
    this.car.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.64, 1.72), glassMaterial);
    cabin.position.set(0, 1.26, 0.34);
    this.car.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.12, 1.1), trimMaterial);
    roof.position.set(0, 1.61, 0.38);
    this.car.add(roof);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.22, 0.22), trimMaterial);
    bumper.position.set(0, 0.54, -2.04);
    this.car.add(bumper);

    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x07090b, roughness: 0.86 });
    this.wheels = [];
    for (const x of [-1.04, 1.04]) {
      for (const z of [-1.28, 1.28]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.22, 16), wheelMaterial);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.48, z);
        this.car.add(wheel);
        this.wheels.push(wheel);
      }
    }

    const headlightMaterial = new THREE.MeshBasicMaterial({ color: 0xd8f3ff });
    const tailLightMaterial = new THREE.MeshBasicMaterial({ color: 0xe63c31 });
    for (const x of [-0.72, 0.72]) {
      const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.15, 0.08), headlightMaterial);
      headlight.position.set(x, 0.91, -2.02);
      this.car.add(headlight);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.15, 0.08), tailLightMaterial);
      tail.position.set(x, 0.91, 2.02);
      this.car.add(tail);
    }

    const beams = new THREE.SpotLight(0xb7d9e8, 70, 52, Math.PI / 7, 0.55, 1.4);
    beams.position.set(0, 1.15, -1.7);
    beams.target.position.set(0, 0, -25);
    this.car.add(beams, beams.target);
  }

  createScenery() {
    const buildingMaterial = new THREE.MeshStandardMaterial({ color: 0x20272a, roughness: 0.86 });
    const structureMaterial = new THREE.MeshStandardMaterial({ color: 0x30383a, roughness: 0.72, metalness: 0.35 });
    const windowMaterial = new THREE.MeshBasicMaterial({ color: 0xb7764b });

    for (let i = 0; i < 17; i += 1) {
      const z = 16 - i * 18;
      const segment = new THREE.Group();
      this.scene.add(segment);
      this.scenery.push(segment);

      for (const side of [-1, 1]) {
        const x = side * (12 + Math.random() * 5);
        const height = 5 + Math.random() * 10;
        const building = new THREE.Mesh(
          new THREE.BoxGeometry(5 + Math.random() * 5, height, 12 + Math.random() * 8),
          buildingMaterial,
        );
        building.position.set(x, height / 2 - 0.1, -2);
        segment.add(building);

        const column = new THREE.Mesh(new THREE.BoxGeometry(0.3, height * 0.88, 0.3), structureMaterial);
        column.position.set(x - side * 2.2, height * 0.44, -2);
        segment.add(column);

        if (i % 2 === 0) {
          const window = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.45, 1.8), windowMaterial);
          window.position.set(x - side * 2.53, height * 0.55, -1);
          segment.add(window);
        }

        if (i % 3 === 0) {
          const lampGroup = new THREE.Group();
          lampGroup.position.set(side * 7.4, 0, 0);
          segment.add(lampGroup);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5.4, 0.12), structureMaterial);
          post.position.y = 2.7;
          lampGroup.add(post);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.1), structureMaterial);
          arm.position.set(-side * 0.5, 5.25, 0);
          lampGroup.add(arm);
          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xffc080 }),
          );
          bulb.position.set(-side * 0.92, 5.18, 0);
          lampGroup.add(bulb);
          const light = new THREE.PointLight(0xff9a5c, 28, 19, 2);
          light.position.copy(bulb.position);
          lampGroup.add(light);
          this.lamps.push(light);
        }
      }
      segment.position.z = z;
    }
  }

  createRain() {
    const count = 1100;
    this.rainPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 40;
      this.rainPositions[i * 3 + 1] = Math.random() * 18;
      this.rainPositions[i * 3 + 2] = -Math.random() * 90 + 15;
    }
    this.rainGeometry = new THREE.BufferGeometry();
    this.rainGeometry.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rain = new THREE.Points(
      this.rainGeometry,
      new THREE.PointsMaterial({ color: 0xaec9d5, size: 0.075, transparent: true, opacity: 0.62 }),
    );
    this.scene.add(rain);
  }

  bindEvents() {
    this.onKeyDown = (event) => {
      const key = event.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'c'].includes(key)) {
        event.preventDefault();
        this.keys.add(key);
        if (key === 'c' && !event.repeat) this.toggleCamera();
      }
    };
    this.onKeyUp = (event) => this.keys.delete(event.key.toLowerCase());
    this.onResize = () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
  }

  toggleCamera() {
    this.cameraMode = (this.cameraMode + 1) % 2;
  }

  async toggleAudio() {
    if (!this.audioEnabled) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.audioContext = this.audioContext || new AudioContext();
      await this.audioContext.resume();
      if (!this.engineOscillator) this.createAudio();
      this.audioEnabled = true;
    } else {
      this.audioEnabled = false;
      this.engineGain.gain.setTargetAtTime(0, this.audioContext.currentTime, 0.08);
      this.brakeGain.gain.setTargetAtTime(0, this.audioContext.currentTime, 0.08);
    }
    document.querySelector('#audio-status').textContent = this.audioEnabled ? 'ATIVADO' : 'DESATIVADO';
    document.querySelector('#audio-toggle').textContent = this.audioEnabled ? 'DESLIGAR' : 'LIGAR SOM';
  }

  createAudio() {
    const context = this.audioContext;
    this.engineOscillator = context.createOscillator();
    this.engineOscillator.type = 'sawtooth';
    this.engineFilter = context.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = context.createGain();
    this.engineGain.gain.value = 0;
    this.engineOscillator.connect(this.engineFilter).connect(this.engineGain).connect(context.destination);
    this.engineOscillator.start();

    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const noise = buffer.getChannelData(0);
    for (let i = 0; i < noise.length; i += 1) noise[i] = Math.random() * 2 - 1;
    this.brakeNoise = context.createBufferSource();
    this.brakeNoise.buffer = buffer;
    this.brakeNoise.loop = true;
    const brakeFilter = context.createBiquadFilter();
    brakeFilter.type = 'lowpass';
    brakeFilter.frequency.value = 700;
    this.brakeGain = context.createGain();
    this.brakeGain.gain.value = 0;
    this.brakeNoise.connect(brakeFilter).connect(this.brakeGain).connect(context.destination);
    this.brakeNoise.start();
  }

  updateAudio(throttle, braking) {
    if (!this.audioEnabled || !this.audioContext) return;
    const now = this.audioContext.currentTime;
    const gear = this.getGear();
    this.engineOscillator.frequency.setTargetAtTime(48 + Math.abs(this.speed) * 8, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(260 + Math.abs(this.speed) * 22, now, 0.1);
    this.engineGain.gain.setTargetAtTime(0.035 + throttle * 0.035, now, 0.08);
    this.brakeGain.gain.setTargetAtTime(braking ? 0.075 : 0, now, 0.06);
    if (gear !== this.lastGear && this.lastGear !== 'N') {
      const shift = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      shift.type = 'sine';
      shift.frequency.setValueAtTime(520, now);
      shift.frequency.exponentialRampToValueAtTime(240, now + 0.12);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      shift.connect(gain).connect(this.audioContext.destination);
      shift.start(now);
      shift.stop(now + 0.15);
    }
    this.lastGear = gear;
  }

  getGear() {
    if (this.speed < -0.5) return 'R';
    if (this.speed < 1) return 'N';
    return String(Math.min(6, Math.floor(this.speed / 7) + 1));
  }

  update(delta) {
    const throttle = this.keys.has('w') || this.keys.has('arrowup');
    const braking = this.keys.has('s') || this.keys.has('arrowdown');
    const left = this.keys.has('a') || this.keys.has('arrowleft');
    const right = this.keys.has('d') || this.keys.has('arrowright');

    if (throttle) this.speed = Math.min(44, this.speed + 11 * delta);
    else if (braking) this.speed = this.speed > 0.4
      ? Math.max(0, this.speed - 23 * delta)
      : Math.max(-8, this.speed - 6 * delta);
    else this.speed *= Math.exp(-0.45 * delta);

    const steerInput = Number(right) - Number(left);
    this.steering += (steerInput - this.steering) * Math.min(1, delta * 5);
    this.car.position.x = clamp(
      this.car.position.x + this.steering * (0.9 + Math.abs(this.speed) * 0.11) * delta,
      -4.5,
      4.5,
    );
    this.car.rotation.y = -this.steering * 0.08;
    for (const wheel of this.wheels) wheel.rotation.x -= this.speed * delta * 0.8;

    const forwardSpeed = this.speed * delta;
    for (const dash of this.laneDashes) {
      dash.position.z += forwardSpeed;
      if (dash.position.z > 18) dash.position.z -= this.laneDashes.length * 12;
      if (dash.position.z < -354) dash.position.z += this.laneDashes.length * 12;
    }
    for (const segment of this.scenery) {
      segment.position.z += forwardSpeed;
      if (segment.position.z > 28) segment.position.z -= this.scenery.length * 18;
    }
    for (const lamp of this.lamps) {
      lamp.intensity = 25 + Math.sin(performance.now() * 0.003 + lamp.position.x) * 3;
    }

    for (let i = 0; i < this.rainPositions.length; i += 3) {
      this.rainPositions[i + 1] -= delta * 19;
      this.rainPositions[i + 2] += forwardSpeed * 1.4;
      if (this.rainPositions[i + 1] < -1) this.rainPositions[i + 1] = 17 + Math.random() * 3;
      if (this.rainPositions[i + 2] > 16) this.rainPositions[i + 2] = -85 - Math.random() * 12;
    }
    this.rainGeometry.attributes.position.needsUpdate = true;

    const followDistance = this.cameraMode === 0 ? 11 : 17;
    const followHeight = this.cameraMode === 0 ? 5.4 : 8;
    const targetPosition = new THREE.Vector3(
      this.car.position.x * 0.58,
      followHeight,
      this.car.position.z + followDistance,
    );
    this.camera.position.lerp(targetPosition, 1 - Math.exp(-3.2 * delta));
    this.camera.lookAt(this.car.position.x * 0.6, 1.1, -5);

    this.updateAudio(Number(throttle), braking);
    this.updateHud();
  }

  updateHud() {
    const kmh = Math.round(Math.abs(this.speed) * 3.6);
    document.querySelector('#speed').textContent = String(kmh).padStart(3, '0');
    document.querySelector('#gear').textContent = this.getGear();
    document.querySelector('#speed-meter-fill').style.width = `${clamp(kmh / 1.6, 0, 100)}%`;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    this.timer.update();
    this.update(Math.min(this.timer.getDelta(), 0.05));
    this.renderer.render(this.scene, this.camera);
  }
}
