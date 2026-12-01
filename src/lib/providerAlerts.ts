// Yango-style looping mission audio alert, device vibration, and PWA background notifications

let sharedAudioEl: HTMLAudioElement | null = null;
let sharedAudioUrl: string | null = null;
let vibrationIntervalId: number | null = null;

function createChimeWavDataUri(): string {
  const sampleRate = 22050;
  const durationSeconds = 1.45;
  const numSamples = Math.floor(sampleRate * durationSeconds);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Two-tone energetic Yango-style chime: G5 (784 Hz) -> B5 (988 Hz) -> D6 (1175 Hz)
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    if (t >= 0.02 && t < 0.24) {
      const localT = t - 0.02;
      const env = Math.min(1, localT / 0.015) * Math.exp(-localT * 8);
      sample = (Math.sin(2 * Math.PI * 783.99 * t) + 0.35 * Math.sin(2 * Math.PI * 1567.98 * t)) * env * 0.45;
    } else if (t >= 0.25 && t < 0.48) {
      const localT = t - 0.25;
      const env = Math.min(1, localT / 0.015) * Math.exp(-localT * 8);
      sample = (Math.sin(2 * Math.PI * 987.77 * t) + 0.35 * Math.sin(2 * Math.PI * 1975.53 * t)) * env * 0.48;
    } else if (t >= 0.5 && t < 0.88) {
      const localT = t - 0.5;
      const env = Math.min(1, localT / 0.015) * Math.exp(-localT * 6);
      sample = (Math.sin(2 * Math.PI * 1174.66 * t) + 0.3 * Math.sin(2 * Math.PI * 2349.32 * t)) * env * 0.52;
    }

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function getOrCreateAlertAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudioEl) {
    sharedAudioUrl = createChimeWavDataUri();
    const audio = new Audio(sharedAudioUrl);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0.95;
    sharedAudioEl = audio;
  }
  return sharedAudioEl;
}

export async function unlockAlertAudio(): Promise<boolean> {
  const audio = getOrCreateAlertAudio();
  if (!audio) return false;
  try {
    const prevMuted = audio.muted;
    audio.muted = true;
    await audio.play();
    audio.pause();
    audio.currentTime = 0;
    audio.muted = prevMuted;
    return true;
  } catch {
    return false;
  }
}

export async function startLoopingMissionAlert(): Promise<{ audioBlocked: boolean }> {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([500, 200, 500]);
      if (vibrationIntervalId === null && typeof window !== 'undefined') {
        vibrationIntervalId = window.setInterval(() => {
          try {
            navigator.vibrate([500, 200, 500]);
          } catch {
            // Ignore vibration restrictions
          }
        }, 2000);
      }
    } catch {
      // Ignore vibration errors on unsupported browsers
    }
  }

  const audio = getOrCreateAlertAudio();
  if (!audio) return { audioBlocked: true };

  try {
    audio.muted = false;
    audio.loop = true;
    if (audio.paused) {
      audio.currentTime = 0;
      await audio.play();
    }
    return { audioBlocked: false };
  } catch {
    return { audioBlocked: true };
  }
}

export function stopLoopingMissionAlert(): void {
  if (vibrationIntervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(vibrationIntervalId);
    vibrationIntervalId = null;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore
    }
  }
  if (sharedAudioEl) {
    try {
      sharedAudioEl.pause();
      sharedAudioEl.currentTime = 0;
    } catch {
      // Ignore
    }
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission !== 'default') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendBackgroundMissionNotification(params: {
  orderId: string;
  title: string;
  body: string;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, {
          body: params.body,
          tag: `dokya-mission-${params.orderId}`,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          requireInteraction: true
        });
        return;
      }
    }
  } catch {
    // Fallback to Window Notification API below
  }

  try {
    new Notification(params.title, {
      body: params.body,
      tag: `dokya-mission-${params.orderId}`,
      icon: '/pwa-192x192.png'
    });
  } catch {
    // Ignore restricted Notification constructor errors
  }
}
