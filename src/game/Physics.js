import * as CANNON from 'cannon-es';

const FIXED_TIME_STEP = 1 / 60;
const MAX_SUBSTEPS = 3;
const MAX_FORWARD_SPEED = 38;
const MAX_REVERSE_SPEED = 8;
const MAX_BRAKE_FORCE = 180;
const BRAKE_SWITCH_SPEED = 0.25;
const DRIFT_TRIGGER_MIN_SPEED = 8;
const DRIFT_TRIGGER_STEERING = 0.15;
const DRIFT_TRIGGER_DURATION = 0.35;
const DRIFT_TRIGGER_YAW_IMPULSE = 0.2;
const FRONT_FRICTION_SLIP = 2.95;
const REAR_BASE_FRICTION_SLIP = 2.55;
const MAX_STEERING_ANGLE = 0.34;
const COUNTER_STEER_DRIFT_ANGLE = 0.12;
export const VEHICLE_BODY_OFFSET = 0.72;
const WHEEL_COUNT = 4;

function damp(current, target, smoothing, delta) {
  return current + (target - current) * (1 - Math.exp(-smoothing * delta));
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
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
      angularDamping: 0.85,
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
    this.engineForce = 0;
    this.rearFrictionSlip = REAR_BASE_FRICTION_SLIP;
    this.accumulator = 0;
    this.wasAccelerating = false;
    this.driftTriggerTimer = 0;
    this.driftTriggerDirection = 0;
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
      this._stabilizeLateralSlip(accelerating, braking);
      this._limitYawRate();
      this.accumulator -= FIXED_TIME_STEP;
      steps += 1;
    }

    const drift = this._getDriftState();
    return {
      speed: this._getForwardSpeed(),
      steering: this.steeringInput,
      position: this.chassisBody.position,
      quaternion: this.chassisBody.quaternion,
      ...drift,
    };
  }

  _applyControls(delta, accelerating, braking, steering) {
    this.driftTriggerTimer = Math.max(0, this.driftTriggerTimer - delta);
    const speed = this._getForwardSpeed();
    const speedRatio = clamp(Math.abs(speed) / MAX_FORWARD_SPEED, 0, 1);
    const steeringTarget = clamp(steering, -1, 1);
    const slipAngle = this._getSlipAngle(speed);
    const counterSteering =
      Math.abs(speed) > 6 &&
      ((Math.abs(slipAngle) > COUNTER_STEER_DRIFT_ANGLE &&
        steeringTarget * slipAngle < 0) ||
        (this.driftTriggerTimer > 0 &&
          steeringTarget * this.driftTriggerDirection < 0));
    const driftTriggered =
      this.wasAccelerating &&
      !accelerating &&
      braking &&
      speed > DRIFT_TRIGGER_MIN_SPEED &&
      Math.abs(steeringTarget) > DRIFT_TRIGGER_STEERING &&
      !counterSteering;
    this.wasAccelerating = accelerating;
    const driftInitiationActive =
      !counterSteering && (driftTriggered || this.driftTriggerTimer > 0);
    const reversingSteering =
      steeringTarget !== 0 && steeringTarget * this.steeringInput < 0;

    if (driftTriggered) {
      this.driftTriggerTimer = DRIFT_TRIGGER_DURATION;
      this.driftTriggerDirection = Math.sign(steeringTarget);
      this.steeringInput = steeringTarget;
      this.engineForce = 0;
      this.chassisBody.angularVelocity.y -=
        steeringTarget * DRIFT_TRIGGER_YAW_IMPULSE;
    } else if (counterSteering || reversingSteering) {
      this.steeringInput = steeringTarget;
    } else {
      const steeringResponse = steeringTarget === 0 ? 5.5 : 7.5;
      const smoothedSteering = damp(
        this.steeringInput,
        steeringTarget,
        steeringResponse,
        delta,
      );
      const maximumSteeringRate = 4.2 - speedRatio * 2.2;
      this.steeringInput += clamp(
        smoothedSteering - this.steeringInput,
        -maximumSteeringRate * delta,
        maximumSteeringRate * delta,
      );
    }
    const steeringAngle =
      this.steeringInput * (MAX_STEERING_ANGLE - speedRatio * 0.14);
    const brakeForce =
      braking && speed > 0
        ? MAX_BRAKE_FORCE
        : !accelerating && !braking
          ? 55
          : 0;
    const speedLimiterBrake =
      speed >= MAX_FORWARD_SPEED ? 180 : speed <= -MAX_REVERSE_SPEED ? 520 : 0;
    let engineForce = 0;

    const corneringLoad = clamp(
      Math.abs(this.steeringInput) * speedRatio +
        (braking && Math.abs(this.steeringInput) > 0.2 ? 0.15 : 0),
      0,
      1,
    );
    const excessSlip = clamp((Math.abs(slipAngle) - 0.2) / 0.4, 0, 1);
    const rearGripAdjustment = counterSteering
      ? 0.45
      : driftInitiationActive
        ? -0.35
        : 0;
    const targetRearGrip =
      REAR_BASE_FRICTION_SLIP -
      corneringLoad * 0.9 +
      excessSlip * 0.8 +
      rearGripAdjustment;
    const rearGripResponse = counterSteering
      ? 12
      : driftInitiationActive
        ? 9
        : 5;
    this.rearFrictionSlip = damp(
      this.rearFrictionSlip,
      targetRearGrip,
      rearGripResponse,
      delta,
    );

    if (accelerating && !braking) {
      engineForce =
        speed < -1
          ? 9000
          : speed < MAX_FORWARD_SPEED
            ? 12500 * (1 - speedRatio * 0.24)
            : 0;
    } else if (braking && speed <= 0) {
      engineForce = speed > -MAX_REVERSE_SPEED ? -5300 : 0;
    } else if (!accelerating && !braking && speed > BRAKE_SWITCH_SPEED) {
      engineForce = -900 * speedRatio;
    } else if (!accelerating && !braking && speed < -BRAKE_SWITCH_SPEED) {
      engineForce = 500 * clamp(Math.abs(speed) / MAX_REVERSE_SPEED, 0, 1);
    }

    const engineResponse = braking ? 12 : accelerating ? 7 : 3.5;
    this.engineForce = damp(this.engineForce, engineForce, engineResponse, delta);

    for (let index = 0; index < WHEEL_COUNT; index += 1) {
      this.vehicle.wheelInfos[index].frictionSlip =
        index < 2 ? FRONT_FRICTION_SLIP : this.rearFrictionSlip;
      this.vehicle.setSteeringValue(index < 2 ? -steeringAngle : 0, index);
      this.vehicle.setBrake(
        braking && speed > 0
          ? MAX_BRAKE_FORCE
          : Math.max(brakeForce, speedLimiterBrake),
        index,
      );
      this.vehicle.applyEngineForce(
        index >= 2 ? this.engineForce * 0.5 : 0,
        index,
      );
    }
  }

  _getSlipAngle(speed = this._getForwardSpeed()) {
    const right = this.chassisBody.quaternion.vmult(
      new CANNON.Vec3(1, 0, 0),
    );
    const lateralSpeed = this.chassisBody.velocity.dot(right);
    return Math.atan2(lateralSpeed, Math.max(Math.abs(speed), 2));
  }

  _getDriftState() {
    const speed = this._getForwardSpeed();
    const slipAngle = this._getSlipAngle(speed);
    const speedBlend = clamp(Math.abs(speed) / 7, 0, 1);
    const physicalDriftIntensity =
      clamp((Math.abs(slipAngle) - 0.08) / 0.42, 0, 1) * speedBlend;
    const triggeredDrift =
      Math.abs(speed) > 6 && this.driftTriggerTimer > 0;
    const triggerIntensity = triggeredDrift
      ? 0.35 * (this.driftTriggerTimer / DRIFT_TRIGGER_DURATION)
      : 0;
    return {
      isDrifting:
        (Math.abs(speed) > 6 && Math.abs(slipAngle) > 0.14) ||
        triggeredDrift,
      driftIntensity: Math.max(physicalDriftIntensity, triggerIntensity),
      slipAngle,
    };
  }

  _limitYawRate() {
    const speedRatio = clamp(
      Math.abs(this._getForwardSpeed()) / MAX_FORWARD_SPEED,
      0,
      1,
    );
    const maximumYawRate =
      0.45 + speedRatio * 0.45 + Math.abs(this.steeringInput) * 0.18;
    this.chassisBody.angularVelocity.y = clamp(
      this.chassisBody.angularVelocity.y,
      -maximumYawRate,
      maximumYawRate,
    );
  }

  _stabilizeLateralSlip(accelerating, braking) {
    const body = this.chassisBody;
    const right = body.quaternion.vmult(new CANNON.Vec3(1, 0, 0));
    const lateralSpeed = body.velocity.dot(right);
    const slipAngle = Math.atan2(
      lateralSpeed,
      Math.max(Math.abs(this._getForwardSpeed()), 2),
    );
    const excessSlip = clamp((Math.abs(slipAngle) - 0.18) / 0.42, 0, 1);
    const steeringIntoCorner = Math.abs(this.steeringInput) > 0.15;
    const holdingDrift = accelerating && !braking && steeringIntoCorner;
    const counterSteering =
      Math.abs(this._getForwardSpeed()) > 6 &&
      ((Math.abs(slipAngle) > COUNTER_STEER_DRIFT_ANGLE &&
        this.steeringInput * slipAngle < 0) ||
        (this.driftTriggerTimer > 0 &&
          this.steeringInput * this.driftTriggerDirection < 0));
    const baseRecovery = counterSteering
      ? 0.9
      : holdingDrift
        ? 0.15
        : braking
          ? 0.3
          : 0.55;
    const recoveryRate =
      baseRecovery +
      excessSlip * (counterSteering ? 1.1 : holdingDrift ? 0.45 : 0.9);
    const correction = 1 - Math.exp(-recoveryRate * FIXED_TIME_STEP);
    body.velocity.x -= right.x * lateralSpeed * correction;
    body.velocity.z -= right.z * lateralSpeed * correction;

    if (counterSteering) {
      const speedRatio = clamp(
        Math.abs(this._getForwardSpeed()) / MAX_FORWARD_SPEED,
        0,
        1,
      );
      const yawRecovery = (3 + speedRatio * 2) * FIXED_TIME_STEP;
      const yawCorrection =
        Math.sign(body.angularVelocity.y) *
        Math.min(Math.abs(body.angularVelocity.y), yawRecovery);
      body.angularVelocity.y -= yawCorrection;
    }
  }

  _getForwardSpeed() {
    const forward = this.chassisBody.quaternion.vmult(
      new CANNON.Vec3(0, 0, -1),
    );
    return this.chassisBody.velocity.dot(forward);
  }
}
