import * as CANNON from 'cannon-es';

const FIXED_TIME_STEP = 1 / 60;
const MAX_SUBSTEPS = 3;
const MAX_FORWARD_SPEED = 38;
const MAX_REVERSE_SPEED = 8;
const MAX_BRAKE_FORCE = 180;
const BRAKE_SWITCH_SPEED = 0.25;
export const VEHICLE_BODY_OFFSET = 0.72;
const WHEEL_COUNT = 4;

function damp(current, target, smoothing, delta) {
  return current + (target - current) * (1 - Math.exp(-smoothing * delta));
}

export class VehiclePhysics {
  constructor({ curve, barriers = [] }) {
    if (!curve || typeof curve.getPointAt !== 'function') {
      throw new TypeError('VehiclePhysics requer a spline fechada da pista.');
    }

    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -9.82, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.defaultContactMaterial.friction = 0.28;
    this.world.defaultContactMaterial.restitution = 0;
    this.world.solver.iterations = 12;

    const roadMaterial = new CANNON.Material('wet-road');
    const chassisMaterial = new CANNON.Material('vehicle-chassis');
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(roadMaterial, chassisMaterial, {
        friction: 0.24,
        restitution: 0,
      }),
    );

    const ground = new CANNON.Body({
      mass: 0,
      material: roadMaterial,
    });
    ground.addShape(new CANNON.Plane());
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);

    for (const barrier of barriers) this._addBarrier(barrier);

    const start = curve.getPointAt(0);
    const tangent = curve.getTangentAt(0);
    const heading = Math.atan2(-tangent.x, -tangent.z);
    this.chassisBody = new CANNON.Body({
      mass: 1250,
      material: chassisMaterial,
      position: new CANNON.Vec3(start.x, VEHICLE_BODY_OFFSET, start.z),
      linearDamping: 0.025,
      angularDamping: 0.42,
      allowSleep: false,
    });
    this.chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(1.43, 0.38, 2.45)),
      new CANNON.Vec3(0, -0.12, 0.08),
    );
    this.chassisBody.quaternion.setFromAxisAngle(
      new CANNON.Vec3(0, 1, 0),
      heading,
    );

    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexForwardAxis: 2,
      indexUpAxis: 1,
    });
    this.steeringInput = 0;
    this.accumulator = 0;
    this._configureWheels();
    this.vehicle.addToWorld(this.world);
  }

  _addBarrier(barrier) {
    const body = new CANNON.Body({ mass: 0 });
    body.addShape(
      new CANNON.Box(
        new CANNON.Vec3(
          barrier.width / 2,
          barrier.height / 2,
          barrier.length / 2,
        ),
      ),
    );
    body.position.set(barrier.x, barrier.height / 2, barrier.z);
    body.quaternion.setFromAxisAngle(
      new CANNON.Vec3(0, 1, 0),
      barrier.yaw,
    );
    this.world.addBody(body);
  }

  _configureWheels() {
    const wheelOptions = {
      directionLocal: new CANNON.Vec3(0, -1, 0),
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      suspensionRestLength: 0.34,
      suspensionStiffness: 31,
      dampingRelaxation: 4.6,
      dampingCompression: 6.8,
      maxSuspensionForce: 52000,
      maxSuspensionTravel: 0.28,
      radius: 0.42,
      frictionSlip: 2.7,
      rollInfluence: 0.045,
      useCustomSlidingRotationalSpeed: true,
      customSlidingRotationalSpeed: -28,
      chassisConnectionPointLocal: new CANNON.Vec3(),
    };

    for (const z of [-1.62, 1.82]) {
      for (const x of [-1.12, 1.12]) {
        this.vehicle.addWheel({
          ...wheelOptions,
          chassisConnectionPointLocal: new CANNON.Vec3(x, -0.13, z),
          frictionSlip: z < 0 ? 2.95 : 2.55,
        });
      }
    }
  }

  update({ delta, accelerating, braking, steering }) {
    this.accumulator += Math.min(Math.max(delta, 0), FIXED_TIME_STEP * MAX_SUBSTEPS);
    let steps = 0;
    while (
      this.accumulator >= FIXED_TIME_STEP &&
      steps < MAX_SUBSTEPS
    ) {
      this._applyControls(FIXED_TIME_STEP, accelerating, braking, steering);
      this.world.step(FIXED_TIME_STEP);
      this.accumulator -= FIXED_TIME_STEP;
      steps += 1;
    }

    return {
      speed: this._getForwardSpeed(),
      steering: this.steeringInput,
      position: this.chassisBody.position,
      quaternion: this.chassisBody.quaternion,
    };
  }

  _applyControls(delta, accelerating, braking, steering) {
    this.steeringInput = damp(this.steeringInput, steering, 4.8, delta);
    const speed = this._getForwardSpeed();
    const speedRatio = Math.min(Math.abs(speed) / MAX_FORWARD_SPEED, 1);
    const steeringAngle = this.steeringInput * (0.46 - speedRatio * 0.2);
    const brakeForce =
      braking && speed > BRAKE_SWITCH_SPEED
        ? MAX_BRAKE_FORCE
        : !accelerating && !braking
          ? 55
          : 0;
    const speedLimiterBrake =
      speed >= MAX_FORWARD_SPEED ? 180 : speed <= -MAX_REVERSE_SPEED ? 520 : 0;
    let engineForce = 0;

    if (accelerating && !braking) {
      engineForce =
        speed < -1
          ? 9000
          : speed < MAX_FORWARD_SPEED
            ? 12500 * (1 - speedRatio * 0.24)
            : 0;
    } else if (braking && speed <= BRAKE_SWITCH_SPEED) {
      engineForce = speed > -MAX_REVERSE_SPEED ? -5300 : 0;
    }

    for (let index = 0; index < WHEEL_COUNT; index += 1) {
      this.vehicle.setSteeringValue(index < 2 ? -steeringAngle : 0, index);
      this.vehicle.setBrake(
        braking && speed > BRAKE_SWITCH_SPEED
          ? MAX_BRAKE_FORCE
          : Math.max(brakeForce, speedLimiterBrake),
        index,
      );
      this.vehicle.applyEngineForce(index >= 2 ? engineForce * 0.5 : 0, index);
    }
  }

  _getForwardSpeed() {
    const forward = this.chassisBody.quaternion.vmult(
      new CANNON.Vec3(0, 0, -1),
    );
    return this.chassisBody.velocity.dot(forward);
  }
}
