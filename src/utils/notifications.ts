export type NotificationStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationStatus(): NotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as NotificationStatus;
}

export async function requestNotificationPermission(): Promise<NotificationStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result as NotificationStatus;
  } catch {
    return 'denied';
  }
}

export async function sendBrowserNotification(
  title: string,
  body: string,
  tag?: string,
): Promise<boolean> {
  if (getNotificationStatus() !== 'granted') return false;

  try {
    // Prefer ServiceWorker registration notification for PWA / mobile compatibility
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        const safeTag = tag ?? `husopizza-${Date.now()}`;
        const isStepReminder = /^husopizza-session-.+-\d+$/.test(safeTag);
        const options: NotificationOptions & {
          actions?: { action: string; title: string }[];
          data?: { tag: string };
        } = {
          body,
          icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
          badge: `${import.meta.env.BASE_URL}icons/icon-192.png`,
          tag: safeTag,
          requireInteraction: true,
          data: { tag: safeTag },
          ...(isStepReminder
            ? {
                actions: [
                  { action: 'done', title: '✓ Erledigt' },
                  { action: 'snooze', title: '+10 Min.' },
                ],
              }
            : {}),
        };
        await reg.showNotification(title, options);
        return true;
      }
    }

    new Notification(title, {
      body,
      icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
      tag: tag ?? `husopizza-${Date.now()}`,
    });
    return true;
  } catch {
    return false;
  }
}

export function isNotificationContextSecure(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (sharedAudioCtx) return sharedAudioCtx;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  sharedAudioCtx = new AudioCtx();
  return sharedAudioCtx;
}

/**
 * Browsers (esp. iOS Safari & Chrome on Android) only allow audio after a user gesture.
 * We create one shared AudioContext and resume it on the first tap/click/key press so that
 * later reminders fired from a timer can actually make a sound.
 */
export function installAudioUnlock(): void {
  const unlock = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    ctx
      .resume()
      .then(() => {
        // Play a silent 1-sample buffer: required by older iOS versions to fully unlock
        const buffer = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
        if (ctx.state === 'running') {
          window.removeEventListener('pointerdown', unlock);
          window.removeEventListener('keydown', unlock);
        }
      })
      .catch(() => {});
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function isAudioUnlocked(): boolean {
  return sharedAudioCtx?.state === 'running';
}

/**
 * Plays a warm kitchen-bell chord using the Web Audio API (fully offline, no audio files needed).
 * The chord is repeated `times` times so it is noticeable in a busy kitchen.
 */
export function playReminderChime(times = 2): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    for (let r = 0; r < times; r++) playChord(ctx, ctx.currentTime + r * 1.1);
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}

function playChord(ctx: AudioContext, start: number): void {
  try {
    const now = start;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6 warm chime

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.7);
    });
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}

export function triggerVibration(): void {
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate([180, 90, 180, 90, 260]);
    }
  } catch {
    // Ignore unsupported
  }
}
