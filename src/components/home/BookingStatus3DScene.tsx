import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  Sparkles,
  useGLTF,
} from '@react-three/drei';
import * as THREE from 'three';
import { Car, CheckCircle2, Clock, Loader2, Sparkles as SparklesIcon, Timer, Truck } from 'lucide-react';
import { HomeServiceType, formatDurationHMS } from '../../types/homeServices';
import {
  BookingVisualStatus,
  MODEL_FILE_NAMES,
  getProceduralGlbUrl,
  prefetchAllProceduralGlbs,
} from './proceduralGlbModels';

export type { BookingVisualStatus };

export interface BookingStatus3DSceneProps {
  bookingStatus: BookingVisualStatus;
  serviceType?: HomeServiceType;
  startedAt?: string;
  orderId?: string;
  providerName?: string;
  isLiveOrder?: boolean;
  modelUrls?: Partial<Record<BookingVisualStatus, string>>;
  onSelectPreviewStatus?: (status: BookingVisualStatus | null) => void;
  previewOverride?: BookingVisualStatus | null;
  className?: string;
}

const _targetCarColor = new THREE.Color();
const _baseSlateColor = new THREE.Color('#94a3b8');

const STATUS_META: Record<
  BookingVisualStatus,
  {
    title: string;
    subtitle: string;
    accentHex: string;
    bgTint: string;
  }
> = {
  welcome: {
    title: 'Bienvenue sur Dokya',
    subtitle: 'Lavage auto mobile et nettoyage maison à tarif fixe sécurisé',
    accentHex: '#0052D4',
    bgTint: 'from-[#EFF6FF] via-[#F8FAFC] to-[#E0F2FE]',
  },
  pending: {
    title: 'Recherche d’un prestataire',
    subtitle: 'Votre commande est diffusée aux opérateurs certifiés à proximité',
    accentHex: '#D97706',
    bgTint: 'from-[#FFFBEB] via-[#F8FAFC] to-[#EFF6FF]',
  },
  accepted: {
    title: 'Prestataire en route',
    subtitle: 'Votre intervenant se déplace vers votre adresse avec son matériel',
    accentHex: '#0052D4',
    bgTint: 'from-[#EFF6FF] via-[#F8FAFC] to-[#DBEAFE]',
  },
  in_progress: {
    title: 'Intervention en cours',
    subtitle: 'Nettoyage actif suivi par chronomètre en temps réel',
    accentHex: '#EA580C',
    bgTint: 'from-[#FFF7ED] via-[#F8FAFC] to-[#EFF6FF]',
  },
  completed: {
    title: 'Service terminé & validé',
    subtitle: 'Prestation achevée avec succès · Merci pour votre confiance',
    accentHex: '#059669',
    bgTint: 'from-[#ECFDF5] via-[#F8FAFC] to-[#D1FAE5]',
  },
};

function detectWebGlCapabilities(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: false };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return { supported: false, isSoftwareGl: false };

    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: false };
  }
}

function computeElapsedSeconds(startedAt?: string): number {
  if (!startedAt) return 0;
  const parsed = Date.parse(startedAt);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.floor((Date.now() - parsed) / 1000));
}

class CanvasErrorBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface TimerBoard3DProps {
  startedAt?: string;
  reducedMotion: boolean;
}

const TimerBoard3D: React.FC<TimerBoard3DProps> = ({ startedAt, reducedMotion }) => {
  const boardGroupRef = useRef<THREE.Group>(null);
  const lastTextRef = useRef<string>('');

  const { canvas, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 320;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return { canvas: c, texture: tex };
  }, []);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  const drawTimer = (formatted: string) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Card background
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top accent strip
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(0, 0, canvas.width, 28);

    // Label
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHRONO EN DIRECT', canvas.width / 2, 102);

    // Tabular time digits
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 96px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(formatted, canvas.width / 2, 224);

    // Subtle footer line
    ctx.fillStyle = '#38BDF8';
    ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('DOKYA LIVE TRACKING', canvas.width / 2, 284);

    texture.needsUpdate = true;
  };

  useEffect(() => {
    const initial = formatDurationHMS(computeElapsedSeconds(startedAt));
    lastTextRef.current = initial;
    drawTimer(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedAt]);

  useFrame((state) => {
    const elapsedSec = computeElapsedSeconds(startedAt);
    const formatted = formatDurationHMS(elapsedSec);
    if (formatted !== lastTextRef.current) {
      lastTextRef.current = formatted;
      drawTimer(formatted);
    }

    if (boardGroupRef.current && !reducedMotion) {
      const t = state.clock.elapsedTime;
      boardGroupRef.current.position.y = 1.12 + Math.sin(t * 2.1) * 0.04;
      boardGroupRef.current.rotation.y = -0.32 + Math.sin(t * 1.1) * 0.04;
    }
  });

  return (
    <group ref={boardGroupRef} position={[1.55, 1.12, 0.35]} rotation={[0, -0.32, 0]}>
      {/* Stand post */}
      <mesh position={[0, -0.72, -0.04]} castShadow>
        <cylinderGeometry args={[0.045, 0.06, 0.85, 16]} />
        <meshStandardMaterial color="#334155" roughness={0.35} metalness={0.65} />
      </mesh>
      <mesh position={[0, -1.11, -0.04]} receiveShadow>
        <cylinderGeometry args={[0.26, 0.3, 0.07, 24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.5} />
      </mesh>

      {/* Beveled display casing */}
      <mesh castShadow>
        <boxGeometry args={[1.48, 0.78, 0.1]} />
        <meshStandardMaterial color="#1e293b" roughness={0.3} metalness={0.5} />
      </mesh>

      {/* Crisp CanvasTexture front screen */}
      <mesh position={[0, 0, 0.055]}>
        <planeGeometry args={[1.38, 0.69]} />
        <meshStandardMaterial map={texture} roughness={0.22} metalness={0.08} />
      </mesh>
    </group>
  );
};

interface GlbStageActorProps {
  url: string;
  status: BookingVisualStatus;
  serviceType: HomeServiceType;
  startedAt?: string;
  reducedMotion: boolean;
}

const GlbStageActor: React.FC<GlbStageActorProps> = ({
  url,
  status,
  serviceType,
  startedAt,
  reducedMotion,
}) => {
  const gltf = useGLTF(url);
  const containerRef = useRef<THREE.Group>(null);
  const bubbleInitialYRef = useRef<Map<string, number>>(new Map());
  const stateStartTimeRef = useRef<number>(0);
  const initializedStatusRef = useRef<BookingVisualStatus | null>(null);

  // Clone scene safely per mount so cached GLTF asset remains pristine
  const sceneClone = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh && child.name === 'CarBody' && child.material) {
        if (Array.isArray(child.material)) {
          child.material = child.material.map((m) => m.clone());
        } else {
          child.material = child.material.clone();
        }
      }
    });
    return clone;
  }, [gltf.scene]);

  useEffect(() => {
    bubbleInitialYRef.current.clear();
    sceneClone.traverse((child) => {
      if (child.name.startsWith('Bubble_')) {
        bubbleInitialYRef.current.set(child.name, child.position.y);
      }
    });

    if (containerRef.current) {
      containerRef.current.scale.setScalar(0.86);
      containerRef.current.position.y = -0.14;
    }
    initializedStatusRef.current = null;

    return () => {
      sceneClone.traverse((child) => {
        if (child instanceof THREE.Mesh && child.name === 'CarBody' && child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    };
  }, [sceneClone]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (initializedStatusRef.current !== status) {
      initializedStatusRef.current = status;
      stateStartTimeRef.current = t;
    }

    const group = containerRef.current;
    if (!group) return;

    // Smooth entrance tween whenever status or model switches
    const targetScale = status === 'in_progress' ? 0.94 : 1.0;
    const targetX = status === 'in_progress' ? -0.36 : 0;
    const dampLambda = reducedMotion ? 24 : 7.5;

    const nextScale = THREE.MathUtils.damp(group.scale.x, targetScale, dampLambda, delta);
    group.scale.setScalar(nextScale);
    group.position.x = THREE.MathUtils.damp(group.position.x, targetX, dampLambda, delta);
    group.position.y = THREE.MathUtils.damp(group.position.y, 0, dampLambda, delta);

    if (reducedMotion) return;

    if (status === 'welcome') {
      const emblem = sceneClone.getObjectByName('WelcomeEmblem');
      const halo = sceneClone.getObjectByName('OrbitHalo');
      if (emblem) {
        emblem.position.y = 1.08 + Math.sin(t * 1.5) * 0.06;
        emblem.rotation.y = Math.sin(t * 0.75) * 0.22;
      }
      if (halo) {
        halo.rotation.y = t * 0.55;
        halo.rotation.z = Math.sin(t * 0.8) * 0.08;
      }
    } else if (status === 'pending') {
      const turntable = sceneClone.getObjectByName('TurntablePlate');
      if (turntable) {
        turntable.rotation.y += delta * 0.72;
      }
      sceneClone.traverse((child) => {
        if (child.name.startsWith('Bubble_')) {
          const baseY = bubbleInitialYRef.current.get(child.name) ?? 1.0;
          const idx = Number(child.name.split('_')[1] || '0');
          const cycle = ((t * 0.42 + idx * 0.23) % 1) * 0.55;
          child.position.y = baseY + cycle + Math.sin(t * 2 + idx) * 0.04;
        }
      });
    } else if (status === 'accepted') {
      const provider = sceneClone.getObjectByName('ProviderRoot');
      const legL = sceneClone.getObjectByName('LegL');
      const legR = sceneClone.getObjectByName('LegR');
      const armL = sceneClone.getObjectByName('ArmL');
      const armR = sceneClone.getObjectByName('ArmR');
      const carBody = sceneClone.getObjectByName('CarBody');

      // Provider walking calmly toward the house along the walkway
      const walkProgress = ((t - stateStartTimeRef.current) * 0.22) % 1;
      if (provider) {
        provider.position.x = THREE.MathUtils.lerp(-1.42, 0.22, walkProgress);
        provider.position.y = 0.1 + Math.abs(Math.sin(t * 5.6)) * 0.035;
      }
      const stride = Math.sin(t * 5.6) * 0.48;
      if (legL) legL.rotation.z = stride;
      if (legR) legR.rotation.z = -stride;
      if (armL) armL.rotation.z = -stride * 0.75;
      if (armR) armR.rotation.z = stride * 0.5;

      // Dynamically transition base car color smoothly when accepted
      if (carBody instanceof THREE.Mesh && !Array.isArray(carBody.material)) {
        const mat = carBody.material as THREE.MeshStandardMaterial;
        const targetHex = serviceType === 'home_cleaning' ? '#059669' : '#0052D4';
        _targetCarColor.set(targetHex);
        // Subtle gentle blend starting from slate toward active Dokya color
        const colorWeight = Math.min(1, (t - stateStartTimeRef.current) * 0.55);
        mat.color.lerpColors(_baseSlateColor, _targetCarColor, colorWeight);
      }
    } else if (status === 'in_progress') {
      const provider = sceneClone.getObjectByName('ProviderRoot');
      const armR = sceneClone.getObjectByName('ArmR');
      const armL = sceneClone.getObjectByName('ArmL');

      if (provider) {
        provider.rotation.z = -0.08 + Math.sin(t * 3.2) * 0.04;
      }
      if (armR) {
        armR.rotation.z = 0.55 + Math.sin(t * 5.5) * 0.32;
        armR.rotation.x = Math.cos(t * 5.5) * 0.18;
      }
      if (armL) {
        armL.rotation.z = 0.2 + Math.cos(t * 4.2) * 0.12;
      }
      sceneClone.traverse((child) => {
        if (child.name.startsWith('FoamPuff_')) {
          const idx = Number(child.name.split('_')[1] || '0');
          const pulse = 0.11 + Math.sin(t * 3.5 + idx * 1.1) * 0.025;
          child.scale.setScalar(pulse);
        }
      });
    } else if (status === 'completed') {
      const badge = sceneClone.getObjectByName('CheckBadge');
      if (badge) {
        badge.position.y = 1.88 + Math.sin(t * 2.0) * 0.06;
        badge.rotation.y = Math.sin(t * 1.2) * 0.28;
      }
      group.rotation.y = Math.sin(t * 0.45) * 0.1;
    }
  });

  return (
    <group ref={containerRef}>
      <primitive object={sceneClone} />
      {status === 'in_progress' && (
        <TimerBoard3D startedAt={startedAt} reducedMotion={reducedMotion} />
      )}
      {status === 'completed' && !reducedMotion && (
        <>
          <Sparkles
            count={44}
            scale={[4.2, 2.5, 3.2]}
            position={[0, 1.25, 0]}
            size={3.4}
            speed={0.45}
            opacity={0.92}
            color="#FBBF24"
          />
          <Sparkles
            count={28}
            scale={[3.8, 2.2, 2.8]}
            position={[0, 1.15, 0.2]}
            size={2.6}
            speed={0.35}
            opacity={0.85}
            color="#38BDF8"
          />
        </>
      )}
    </group>
  );
};

interface Fallback2DCardProps {
  status: BookingVisualStatus;
  startedAt?: string;
}

const Fallback2DCard: React.FC<Fallback2DCardProps> = ({ status, startedAt }) => {
  const [elapsed, setElapsed] = useState(() => computeElapsedSeconds(startedAt));

  useEffect(() => {
    if (status !== 'in_progress') return;
    setElapsed(computeElapsedSeconds(startedAt));
    const timer = window.setInterval(() => {
      setElapsed(computeElapsedSeconds(startedAt));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, startedAt]);

  const meta = STATUS_META[status];
  const Icon =
    status === 'pending'
      ? Clock
      : status === 'accepted'
        ? Truck
        : status === 'in_progress'
          ? Timer
          : status === 'completed'
            ? CheckCircle2
            : SparklesIcon;

  return (
    <div
      className={`h-full w-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br ${meta.bgTint}`}
    >
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center text-white shadow-md mb-3"
        style={{ backgroundColor: meta.accentHex }}
      >
        <Icon className="w-8 h-8" />
      </div>
      <p className="text-sm font-extrabold text-slate-900">{meta.title}</p>
      <p className="text-xs text-slate-600 mt-1 max-w-xs">{meta.subtitle}</p>
      {status === 'in_progress' && (
        <p className="mt-3 font-mono text-2xl font-extrabold text-orange-600 tabular-nums">
          {formatDurationHMS(elapsed)}
        </p>
      )}
    </div>
  );
};

export const BookingStatus3DScene: React.FC<BookingStatus3DSceneProps> = ({
  bookingStatus,
  serviceType = 'car_wash',
  startedAt,
  orderId,
  providerName,
  isLiveOrder = false,
  modelUrls,
  onSelectPreviewStatus,
  previewOverride = null,
  className = '',
}) => {
  const [resolvedUrls, setResolvedUrls] = useState<Partial<Record<BookingVisualStatus, string>>>(
    () => ({ ...modelUrls })
  );
  const [webglState, setWebglState] = useState<{ supported: boolean; isSoftwareGl: boolean }>({
    supported: true,
    isSoftwareGl: false,
  });
  const [contextLost, setContextLost] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveElapsed, setLiveElapsed] = useState(() => computeElapsedSeconds(startedAt));

  useEffect(() => {
    const caps = detectWebGlCapabilities();
    setWebglState(caps);

    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
  }, []);

  // Generate & prefetch all 5 binary GLB Blob URLs once
  useEffect(() => {
    let active = true;
    prefetchAllProceduralGlbs();

    const loadStatusUrl = async (targetStatus: BookingVisualStatus) => {
      if (modelUrls?.[targetStatus]) {
        if (active) {
          setResolvedUrls((prev) => ({ ...prev, [targetStatus]: modelUrls[targetStatus] }));
        }
        return;
      }
      const blobUrl = await getProceduralGlbUrl(targetStatus);
      if (active) {
        setResolvedUrls((prev) => ({ ...prev, [targetStatus]: blobUrl }));
      }
    };

    void loadStatusUrl(bookingStatus);
    (['welcome', 'pending', 'accepted', 'in_progress', 'completed'] as BookingVisualStatus[]).forEach(
      (s) => {
        if (s !== bookingStatus) {
          void loadStatusUrl(s);
        }
      }
    );

    return () => {
      active = false;
    };
  }, [bookingStatus, modelUrls]);

  // Keep DOM caption timer synced during in_progress
  useEffect(() => {
    if (bookingStatus !== 'in_progress') {
      setLiveElapsed(0);
      return;
    }
    setLiveElapsed(computeElapsedSeconds(startedAt));
    const id = window.setInterval(() => {
      setLiveElapsed(computeElapsedSeconds(startedAt));
    }, 1000);
    return () => window.clearInterval(id);
  }, [bookingStatus, startedAt]);

  const activeUrl = modelUrls?.[bookingStatus] || resolvedUrls[bookingStatus];
  const meta = STATUS_META[bookingStatus];
  const canRenderWebGL = webglState.supported && !contextLost;

  const previewSteps: Array<{ id: BookingVisualStatus; label: string }> = [
    { id: 'welcome', label: 'Bienvenue' },
    { id: 'pending', label: 'Attente' },
    { id: 'accepted', label: 'En route' },
    { id: 'in_progress', label: 'En cours' },
    { id: 'completed', label: 'Terminée' },
  ];

  return (
    <section
      aria-label={`Visualisation 3D : ${meta.title}`}
      className={`rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden ${className}`}
    >
      {/* Top Bar (solid white header, outside WebGL canvas) */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold">
            <span style={{ color: meta.accentHex }}>
              {isLiveOrder && !previewOverride ? 'Suivi 3D en direct' : 'Scène 3D interactive'}
            </span>
            {orderId && (
              <>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-slate-600">{orderId}</span>
              </>
            )}
            <span className="text-slate-300">·</span>
            <span className="font-mono text-[11px] font-medium text-slate-400">
              {MODEL_FILE_NAMES[bookingStatus]}
            </span>
          </div>
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 mt-0.5 truncate">
            {meta.title}
          </h2>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {bookingStatus === 'in_progress' && (
            <div className="flex items-center gap-1.5 text-orange-600 font-mono text-sm sm:text-base font-extrabold tabular-nums">
              <Timer className="w-4 h-4" />
              <span>{formatDurationHMS(liveElapsed)}</span>
            </div>
          )}
          {providerName && bookingStatus !== 'welcome' && bookingStatus !== 'pending' && (
            <span className="text-xs font-semibold text-slate-600 hidden sm:inline">
              Prestataire : <strong className="text-slate-900">{providerName}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Responsive 3D Viewport */}
      <div
        className={`relative w-full h-[250px] sm:h-[310px] lg:h-[340px] bg-gradient-to-b ${meta.bgTint}`}
      >
        {canRenderWebGL && activeUrl ? (
          <CanvasErrorBoundary fallback={<Fallback2DCard status={bookingStatus} startedAt={startedAt} />}>
            <Canvas
              dpr={webglState.isSoftwareGl ? 1 : [1, 2]}
              shadows={!webglState.isSoftwareGl}
              camera={{ position: [0.15, 2.25, 6.1], fov: 36 }}
              gl={{
                antialias: !webglState.isSoftwareGl,
                powerPreference: 'high-performance',
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.06,
              }}
              onCreated={({ gl }) => {
                const handleLost = (e: Event) => {
                  e.preventDefault();
                  setContextLost(true);
                };
                const handleRestored = () => {
                  setContextLost(false);
                };
                gl.domElement.addEventListener('webglcontextlost', handleLost, false);
                gl.domElement.addEventListener('webglcontextrestored', handleRestored, false);
              }}
            >
              {/* Soft Studio Lighting */}
              <hemisphereLight args={['#e0f2fe', '#94a3b8', 0.85]} />
              <directionalLight
                position={[4.5, 6.5, 4.5]}
                intensity={1.75}
                color="#fff7ed"
                castShadow={!webglState.isSoftwareGl}
                shadow-mapSize-width={webglState.isSoftwareGl ? 512 : 1024}
                shadow-mapSize-height={webglState.isSoftwareGl ? 512 : 1024}
                shadow-camera-near={1}
                shadow-camera-far={18}
                shadow-camera-left={-3.5}
                shadow-camera-right={3.5}
                shadow-camera-top={3.5}
                shadow-camera-bottom={-3.5}
              />
              <directionalLight position={[-4, 3.5, -3]} intensity={0.75} color="#bfdbfe" />

              {/* Procedural IBL Environment (zero HDR 404) */}
              <Environment resolution={256} frames={1}>
                <Lightformer
                  form="rect"
                  intensity={2.2}
                  color="#ffffff"
                  position={[0, 5, 2]}
                  rotation={[Math.PI / 2, 0, 0]}
                  scale={[8, 4, 1]}
                />
                <Lightformer
                  form="rect"
                  intensity={1.4}
                  color="#dbeafe"
                  position={[-5, 2, 3]}
                  rotation={[0, Math.PI / 2, 0]}
                  scale={[5, 3, 1]}
                />
                <Lightformer
                  form="rect"
                  intensity={1.2}
                  color="#fef3c7"
                  position={[5, 2.5, -2]}
                  rotation={[0, -Math.PI / 2, 0]}
                  scale={[5, 3, 1]}
                />
              </Environment>

              <Suspense fallback={null}>
                <GlbStageActor
                  url={activeUrl}
                  status={bookingStatus}
                  serviceType={serviceType}
                  startedAt={startedAt}
                  reducedMotion={reducedMotion}
                />
              </Suspense>

              <ContactShadows
                position={[0, 0.004, 0]}
                opacity={0.32}
                scale={7.2}
                blur={2.1}
                far={3.5}
                resolution={webglState.isSoftwareGl ? 128 : 256}
                color="#0f172a"
              />

              {/* Fixed camera with disabled OrbitControls */}
              <OrbitControls
                enabled={false}
                enableRotate={false}
                enableZoom={false}
                enablePan={false}
                target={[0, 0.78, 0]}
              />
            </Canvas>
          </CanvasErrorBoundary>
        ) : !canRenderWebGL ? (
          <Fallback2DCard status={bookingStatus} startedAt={startedAt} />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#0052D4]" />
            <span className="text-xs font-semibold">Chargement de la scène 3D…</span>
          </div>
        )}
      </div>

      {/* Clean Editorial Footer + Optional Interactive State Previewer */}
      <div className="px-4 sm:px-6 py-3 bg-white border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <p className="text-xs text-slate-600 flex items-center gap-2">
          <Car className="w-3.5 h-3.5 shrink-0" style={{ color: meta.accentHex }} />
          <span>{meta.subtitle}</span>
        </p>

        {onSelectPreviewStatus && (
          <div className="flex flex-wrap items-center gap-1 shrink-0">
            {previewSteps.map((step) => {
              const isSelected = bookingStatus === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() =>
                    onSelectPreviewStatus(
                      previewOverride === step.id ? null : step.id
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0052D4] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {step.label}
                </button>
              );
            })}
            {previewOverride && (
              <button
                type="button"
                onClick={() => onSelectPreviewStatus(null)}
                className="px-2 py-1 text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
              >
                Direct
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
