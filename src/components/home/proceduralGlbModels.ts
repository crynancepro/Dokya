import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export type BookingVisualStatus =
  | 'welcome'
  | 'pending'
  | 'accepted'
  | 'in_progress'
  | 'completed';

export const MODEL_FILE_NAMES: Record<BookingVisualStatus, string> = {
  welcome: 'DokyaWelcome.glb',
  pending: 'CarWashLoader.glb',
  accepted: 'CleanerWalking.glb',
  in_progress: 'CleanerWorking.glb',
  completed: 'FinishedScene.glb',
};

const glbUrlCache = new Map<BookingVisualStatus, Promise<string>>();
const resolvedBlobUrls = new Set<string>();

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function createCarGroup(options: {
  bodyColor: number;
  clearcoat?: boolean;
  roughness?: number;
  metalness?: number;
}): THREE.Group {
  const carRoot = new THREE.Group();
  carRoot.name = 'CarRoot';

  const bodyMat = options.clearcoat
    ? new THREE.MeshPhysicalMaterial({
        name: 'CarBodyMat',
        color: options.bodyColor,
        roughness: options.roughness ?? 0.14,
        metalness: options.metalness ?? 0.28,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
    : new THREE.MeshStandardMaterial({
        name: 'CarBodyMat',
        color: options.bodyColor,
        roughness: options.roughness ?? 0.24,
        metalness: options.metalness ?? 0.32,
      });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.15,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.86,
    metalness: 0.05,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.85,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.1,
    metalness: 0.6,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });

  // Lower sculpted chassis (extruded side profile centered on X)
  const chassisShape = new THREE.Shape();
  chassisShape.moveTo(-1.12, 0.22);
  chassisShape.lineTo(1.12, 0.22);
  chassisShape.quadraticCurveTo(1.22, 0.26, 1.2, 0.46);
  chassisShape.lineTo(1.06, 0.62);
  chassisShape.lineTo(0.55, 0.66);
  chassisShape.lineTo(0.28, 1.02);
  chassisShape.lineTo(-0.56, 1.02);
  chassisShape.lineTo(-0.88, 0.66);
  chassisShape.lineTo(-1.14, 0.58);
  chassisShape.quadraticCurveTo(-1.22, 0.42, -1.12, 0.22);

  const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
    depth: 1.02,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.06,
  });
  chassisGeo.translate(0, 0, -0.51);

  const carBody = new THREE.Mesh(chassisGeo, bodyMat);
  carBody.name = 'CarBody';
  carBody.castShadow = true;
  carBody.receiveShadow = true;
  carRoot.add(carBody);

  // Tinted cabin windows
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(0.46, 0.68);
  cabinShape.lineTo(0.24, 0.96);
  cabinShape.lineTo(-0.5, 0.96);
  cabinShape.lineTo(-0.76, 0.68);
  cabinShape.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 0.92,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  });
  cabinGeo.translate(0, 0, -0.46);
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.name = 'CarCabinGlass';
  carRoot.add(cabinMesh);

  // Bumpers
  const bumperGeo = new THREE.BoxGeometry(0.14, 0.14, 1.06);
  const frontBumper = new THREE.Mesh(bumperGeo, darkTrimMat);
  frontBumper.position.set(1.18, 0.28, 0);
  carRoot.add(frontBumper);

  const rearBumper = new THREE.Mesh(bumperGeo, darkTrimMat);
  rearBumper.position.set(-1.16, 0.28, 0);
  carRoot.add(rearBumper);

  // Headlights & Taillights
  const lightGeo = new THREE.BoxGeometry(0.06, 0.1, 0.22);
  [-0.34, 0.34].forEach((zOff) => {
    const hl = new THREE.Mesh(lightGeo, headlightMat);
    hl.position.set(1.19, 0.46, zOff);
    carRoot.add(hl);

    const tl = new THREE.Mesh(lightGeo, taillightMat);
    tl.position.set(-1.17, 0.48, zOff);
    carRoot.add(tl);
  });

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.1, 0.08, 0.14);
  [-0.6, 0.6].forEach((zOff) => {
    const mirror = new THREE.Mesh(mirrorGeo, bodyMat);
    mirror.name = zOff > 0 ? 'CarMirrorR' : 'CarMirrorL';
    mirror.position.set(0.36, 0.72, zOff);
    carRoot.add(mirror);
  });

  // 4 Wheels with rims
  const wheelPositions: Array<[number, number, number]> = [
    [0.72, 0.24, 0.54],
    [0.72, 0.24, -0.54],
    [-0.72, 0.24, 0.54],
    [-0.72, 0.24, -0.54],
  ];
  const tireGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 24);
  tireGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.195, 16);
  rimGeo.rotateX(Math.PI / 2);

  wheelPositions.forEach(([x, y, z], idx) => {
    const wheelGroup = new THREE.Group();
    wheelGroup.name = `Wheel_${idx}`;
    wheelGroup.position.set(x, y, z);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wheelGroup.add(tire, rim);
    carRoot.add(wheelGroup);
  });

  return carRoot;
}

function createHouseGroup(scale = 1): THREE.Group {
  const houseRoot = new THREE.Group();
  houseRoot.name = 'HouseRoot';

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.75,
    metalness: 0.04,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.52,
    metalness: 0.15,
  });

  const doorMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.42,
    metalness: 0.1,
  });

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.25,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.6,
    metalness: 0.1,
  });

  // Base plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 1.46), trimMat);
  plinth.position.set(0, 0.05, 0);
  plinth.receiveShadow = true;
  houseRoot.add(plinth);

  // Main walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(1.54, 1.05, 1.28), wallMat);
  walls.position.set(0, 0.62, 0);
  walls.castShadow = true;
  walls.receiveShadow = true;
  houseRoot.add(walls);

  // Pitched roof (triangular prism via ExtrudeGeometry)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.92, 0);
  roofShape.lineTo(0.92, 0);
  roofShape.lineTo(0, 0.62);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1.46,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  roofGeo.translate(0, 0, -0.73);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(0, 1.14, 0);
  roof.castShadow = true;
  houseRoot.add(roof);

  // Door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.06), doorMat);
  door.position.set(-0.28, 0.41, 0.64);
  houseRoot.add(door);

  // Warm windows
  const winGeo = new THREE.BoxGeometry(0.34, 0.34, 0.06);
  const winFront = new THREE.Mesh(winGeo, windowMat);
  winFront.position.set(0.34, 0.68, 0.64);
  houseRoot.add(winFront);

  const winSide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.42), windowMat);
  winSide.position.set(-0.77, 0.68, 0);
  houseRoot.add(winSide);

  houseRoot.scale.setScalar(scale);
  return houseRoot;
}

function createProviderGroup(options: { withBucket?: boolean; withWand?: boolean }): THREE.Group {
  const providerRoot = new THREE.Group();
  providerRoot.name = 'ProviderRoot';

  const uniformMat = new THREE.MeshStandardMaterial({
    color: 0x0052d4,
    roughness: 0.48,
    metalness: 0.1,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.42,
    metalness: 0.12,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.08,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x8d5524,
    roughness: 0.58,
    metalness: 0.04,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.8,
  });

  // Left & Right Legs (pivoted at hip y = 0.54)
  const legGeo = new THREE.CapsuleGeometry(0.085, 0.34, 6, 12);
  legGeo.translate(0, -0.22, 0);

  const legL = new THREE.Group();
  legL.name = 'LegL';
  legL.position.set(0, 0.52, 0.12);
  const legLMesh = new THREE.Mesh(legGeo, pantsMat);
  legLMesh.castShadow = true;
  legL.add(legLMesh);
  providerRoot.add(legL);

  const legR = new THREE.Group();
  legR.name = 'LegR';
  legR.position.set(0, 0.52, -0.12);
  const legRMesh = new THREE.Mesh(legGeo, pantsMat);
  legRMesh.castShadow = true;
  legR.add(legRMesh);
  providerRoot.add(legR);

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 8, 16), uniformMat);
  torso.name = 'ProviderTorso';
  torso.position.set(0, 0.82, 0);
  torso.castShadow = true;
  providerRoot.add(torso);

  // Safety vest / stripe
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 16), accentMat);
  stripe.position.set(0, 0.86, 0);
  providerRoot.add(stripe);

  // Head + Dokya cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 18), skinMat);
  head.name = 'ProviderHead';
  head.position.set(0, 1.24, 0);
  head.castShadow = true;
  providerRoot.add(head);

  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    uniformMat
  );
  capCrown.position.set(0, 1.27, 0);
  providerRoot.add(capCrown);

  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.22), accentMat);
  capVisor.position.set(0.14, 1.29, 0);
  providerRoot.add(capVisor);

  // Left & Right Arms (pivoted at shoulder y = 0.98)
  const armGeo = new THREE.CapsuleGeometry(0.065, 0.28, 6, 12);
  armGeo.translate(0, -0.18, 0);

  const armL = new THREE.Group();
  armL.name = 'ArmL';
  armL.position.set(0, 0.98, 0.25);
  const armLMesh = new THREE.Mesh(armGeo, uniformMat);
  armLMesh.castShadow = true;
  armL.add(armLMesh);
  providerRoot.add(armL);

  const armR = new THREE.Group();
  armR.name = 'ArmR';
  armR.position.set(0, 0.98, -0.25);
  const armRMesh = new THREE.Mesh(armGeo, uniformMat);
  armRMesh.castShadow = true;
  armR.add(armRMesh);

  if (options.withBucket) {
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 16), accentMat);
    bucket.position.set(0.04, -0.44, 0);
    bucket.castShadow = true;
    armR.add(bucket);
  }

  if (options.withWand) {
    const wandGroup = new THREE.Group();
    wandGroup.name = 'ArmWork';
    wandGroup.position.set(0.06, -0.34, 0.08);
    const wandShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 10), metalMat);
    wandShaft.rotation.z = -Math.PI / 2.4;
    wandShaft.position.set(0.26, -0.06, 0);
    const spongeTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.22), accentMat);
    spongeTip.position.set(0.54, -0.14, 0);
    wandGroup.add(wandShaft, spongeTip);
    armR.add(wandGroup);
  }

  providerRoot.add(armR);
  return providerRoot;
}

function buildWelcomeModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'DokyaWelcomeRoot';

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.26,
    metalness: 0.15,
  });
  const cobaltMat = new THREE.MeshPhysicalMaterial({
    color: 0x0052d4,
    roughness: 0.16,
    metalness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const royalMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.28,
    metalness: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.22,
    metalness: 0.78,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.3,
    roughness: 0.2,
    metalness: 0.3,
  });

  // Pedestal
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.38, 0.16, 40), baseMat);
  pedestal.position.set(0, 0.08, 0);
  pedestal.receiveShadow = true;
  root.add(pedestal);

  const trimRing = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.035, 16, 48), goldMat);
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.set(0, 0.16, 0);
  root.add(trimRing);

  // Floating emblem group
  const emblem = new THREE.Group();
  emblem.name = 'WelcomeEmblem';
  emblem.position.set(0, 1.08, 0);

  const shieldShape = createRoundedRectShape(1.22, 1.22, 0.28);
  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.06,
  });
  shieldGeo.translate(0, 0, -0.12);
  const shield = new THREE.Mesh(shieldGeo, cobaltMat);
  shield.castShadow = true;
  emblem.add(shield);

  // Extruded "D" monogram with inner hole
  const dOuter = new THREE.Shape();
  dOuter.moveTo(-0.28, -0.34);
  dOuter.lineTo(0.04, -0.34);
  dOuter.absarc(0.04, 0, 0.34, -Math.PI / 2, Math.PI / 2, false);
  dOuter.lineTo(-0.28, 0.34);
  dOuter.closePath();

  const dHole = new THREE.Path();
  dHole.moveTo(-0.12, -0.18);
  dHole.lineTo(0.02, -0.18);
  dHole.absarc(0.02, 0, 0.18, -Math.PI / 2, Math.PI / 2, false);
  dHole.lineTo(-0.12, 0.18);
  dHole.closePath();
  dOuter.holes.push(dHole);

  const dGeo = new THREE.ExtrudeGeometry(dOuter, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.02,
    bevelThickness: 0.02,
  });
  dGeo.translate(0, 0, 0.11);
  const dMesh = new THREE.Mesh(dGeo, baseMat);
  dMesh.name = 'MonogramD';
  emblem.add(dMesh);

  // Rear backing plate
  const backFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.06, 6), royalMat);
  backFrame.rotation.x = Math.PI / 2;
  backFrame.position.set(0, 0, -0.16);
  emblem.add(backFrame);

  root.add(emblem);

  // Orbiting clean halo + droplets
  const haloGroup = new THREE.Group();
  haloGroup.name = 'OrbitHalo';
  haloGroup.position.set(0, 1.08, 0);
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.028, 16, 64), cyanMat);
  haloRing.rotation.x = Math.PI / 2.4;
  haloRing.rotation.y = Math.PI / 8;
  haloGroup.add(haloRing);

  const orbGeo = new THREE.SphereGeometry(0.08, 16, 16);
  [
    [1.06, 0, 0],
    [-1.06, 0, 0],
    [0, 0.42, 0.96],
    [0, -0.42, -0.96],
  ].forEach(([x, y, z], idx) => {
    const orb = new THREE.Mesh(orbGeo, idx % 2 === 0 ? goldMat : cyanMat);
    orb.name = `WelcomeOrb_${idx}`;
    orb.position.set(x, y, z);
    haloGroup.add(orb);
  });

  root.add(haloGroup);
  return root;
}

function buildPendingModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'CarWashLoaderRoot';

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xeff6ff,
    roughness: 0.3,
    metalness: 0.15,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x0052d4,
    roughness: 0.25,
    metalness: 0.35,
  });
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.18,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
  });

  const turntable = new THREE.Group();
  turntable.name = 'TurntablePlate';

  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.62, 0.14, 48), plateMat);
  plate.position.set(0, 0.07, 0);
  plate.receiveShadow = true;
  turntable.add(plate);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.54, 0.04, 16, 56), ringMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0.14, 0);
  turntable.add(rim);

  const car = createCarGroup({ bodyColor: 0x0052d4, clearcoat: true });
  car.position.set(0, 0.14, 0);
  turntable.add(car);
  root.add(turntable);

  // Floating soap bubbles
  const bubbleGeo = new THREE.SphereGeometry(1, 16, 16);
  const bubbleCoords: Array<[number, number, number, number]> = [
    [-1.2, 0.7, 0.65, 0.12],
    [1.15, 0.9, 0.55, 0.15],
    [0.2, 1.48, 0.45, 0.13],
    [-0.55, 1.38, -0.5, 0.11],
    [0.85, 1.25, -0.65, 0.14],
    [-1.05, 1.05, -0.55, 0.09],
    [0.5, 0.65, 0.9, 0.1],
    [-0.3, 1.62, 0.15, 0.16],
    [1.35, 0.55, -0.25, 0.1],
    [-0.75, 0.6, -0.82, 0.11],
    [0.0, 1.25, -0.85, 0.12],
    [0.95, 1.52, 0.2, 0.09],
  ];

  bubbleCoords.forEach(([x, y, z, r], idx) => {
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble.name = `Bubble_${idx}`;
    bubble.position.set(x, y, z);
    bubble.scale.setScalar(r);
    root.add(bubble);
  });

  return root;
}

function buildAcceptedModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'CleanerWalkingRoot';

  const lawnMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.75,
    metalness: 0.05,
  });
  const pathMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.65,
    metalness: 0.05,
  });

  const ground = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 0.1, 48), lawnMat);
  ground.position.set(0, 0.05, 0);
  ground.receiveShadow = true;
  root.add(ground);

  const walkway = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.03, 0.7), pathMat);
  walkway.position.set(0, 0.11, 0.52);
  walkway.receiveShadow = true;
  root.add(walkway);

  // House in back-right
  const house = createHouseGroup(0.92);
  house.position.set(0.88, 0.1, -0.45);
  root.add(house);

  // Base car parked on driveway (initially neutral slate silver so color dynamically transitions!)
  const car = createCarGroup({ bodyColor: 0x94a3b8, clearcoat: true });
  car.scale.setScalar(0.76);
  car.position.set(-0.68, 0.1, -0.32);
  car.rotation.y = Math.PI / 10;
  root.add(car);

  // Walking provider
  const provider = createProviderGroup({ withBucket: true });
  provider.scale.setScalar(0.85);
  provider.position.set(-1.35, 0.1, 0.68);
  root.add(provider);

  return root;
}

function buildWorkingModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'CleanerWorkingRoot';

  const padMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.65,
    metalness: 0.08,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.2,
    roughness: 0.35,
  });

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 0.1, 48), padMat);
  pad.position.set(0, 0.05, 0);
  pad.receiveShadow = true;
  root.add(pad);

  // Target car being washed
  const car = createCarGroup({ bodyColor: 0x0052d4, clearcoat: true });
  car.scale.setScalar(0.84);
  car.position.set(-0.48, 0.1, -0.08);
  car.rotation.y = -Math.PI / 14;
  root.add(car);

  // Provider actively cleaning beside the car
  const provider = createProviderGroup({ withWand: true });
  provider.scale.setScalar(0.88);
  provider.position.set(-0.15, 0.1, 0.88);
  provider.rotation.y = Math.PI / 2.2;
  root.add(provider);

  // Foam puffs on the car
  const foamGeo = new THREE.SphereGeometry(1, 14, 14);
  [
    [-0.1, 0.72, 0.42, 0.13],
    [-0.35, 0.96, 0.25, 0.15],
    [-0.62, 0.88, 0.38, 0.11],
    [0.18, 0.65, 0.32, 0.12],
    [-0.45, 0.68, -0.25, 0.14],
  ].forEach(([x, y, z, r], idx) => {
    const puff = new THREE.Mesh(foamGeo, foamMat);
    puff.name = `FoamPuff_${idx}`;
    puff.position.set(x, y, z);
    puff.scale.setScalar(r);
    root.add(puff);
  });

  return root;
}

function buildFinishedModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'FinishedSceneRoot';

  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xecfdf5,
    roughness: 0.28,
    metalness: 0.15,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x059669,
    roughness: 0.2,
    metalness: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
    roughness: 0.18,
    metalness: 0.8,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.18, 0.14, 48), plinthMat);
  plinth.position.set(0, 0.07, 0);
  plinth.receiveShadow = true;
  root.add(plinth);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.06, 0.045, 16, 64), emeraldMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.14, 0);
  root.add(ring);

  // Gleaming house
  const house = createHouseGroup(0.88);
  house.position.set(0.86, 0.14, -0.22);
  root.add(house);

  // Gleaming clearcoat car
  const car = createCarGroup({ bodyColor: 0x059669, clearcoat: true, roughness: 0.08 });
  car.scale.setScalar(0.82);
  car.position.set(-0.74, 0.14, 0.14);
  car.rotation.y = Math.PI / 7;
  root.add(car);

  // Floating checkmark medallion
  const badge = new THREE.Group();
  badge.name = 'CheckBadge';
  badge.position.set(0, 1.88, 0.18);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 32), emeraldMat);
  disc.rotation.x = Math.PI / 2;
  badge.add(disc);

  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 14, 32), goldMat);
  badge.add(bezel);

  // Sculpted checkmark bar segments
  const checkShort = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.11), plinthMat);
  checkShort.position.set(-0.07, -0.02, 0.02);
  checkShort.rotation.z = -Math.PI / 4;
  const checkLong = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.11), plinthMat);
  checkLong.position.set(0.06, 0.03, 0.02);
  checkLong.rotation.z = Math.PI / 4;
  badge.add(checkShort, checkLong);

  root.add(badge);
  return root;
}

function disposeTempGroup(group: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry) geometries.add(child.geometry);
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => materials.add(m));
      } else if (child.material) {
        materials.add(child.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

async function generateGlbBlobUrl(status: BookingVisualStatus): Promise<string> {
  let group: THREE.Group;
  switch (status) {
    case 'pending':
      group = buildPendingModel();
      break;
    case 'accepted':
      group = buildAcceptedModel();
      break;
    case 'in_progress':
      group = buildWorkingModel();
      break;
    case 'completed':
      group = buildFinishedModel();
      break;
    case 'welcome':
    default:
      group = buildWelcomeModel();
      break;
  }

  const exporter = new GLTFExporter();
  try {
    const buffer = (await exporter.parseAsync(group, { binary: true })) as ArrayBuffer;
    const blob = new Blob([buffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    resolvedBlobUrls.add(url);
    return url;
  } finally {
    disposeTempGroup(group);
  }
}

export function getProceduralGlbUrl(status: BookingVisualStatus): Promise<string> {
  const existing = glbUrlCache.get(status);
  if (existing) return existing;

  const promise = generateGlbBlobUrl(status);
  glbUrlCache.set(status, promise);
  return promise;
}

export function prefetchAllProceduralGlbs(): void {
  (['welcome', 'pending', 'accepted', 'in_progress', 'completed'] as BookingVisualStatus[]).forEach(
    (status) => {
      void getProceduralGlbUrl(status);
    }
  );
}
