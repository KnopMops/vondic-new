// Real-time Camera Background Blur & Virtual Studio Backdrop Processor
// Produces a clean 30fps MediaStreamTrack without requiring heavy external ML bundles.

export type VideoBgMode = 'none' | 'blur' | 'studio' | 'midnight';

export interface ProcessedVideoTrack {
  track: MediaStreamTrack;
  setMode: (mode: VideoBgMode) => void;
  stop: () => void;
}

export function createVideoBackgroundProcessor(
  sourceTrack: MediaStreamTrack,
  initialMode: VideoBgMode = 'blur'
): ProcessedVideoTrack {
  let mode: VideoBgMode = initialMode;
  let running = true;
  let rafId = 0;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([sourceTrack]);
  void video.play().catch(() => {});

  const canvas = document.createElement('canvas');
  const settings = sourceTrack.getSettings();
  const width = Math.min(1280, settings.width || 640);
  const height = Math.min(720, settings.height || 360);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = width;
  fgCanvas.height = height;
  const fgCtx = fgCanvas.getContext('2d');

  const drawFrame = () => {
    if (!running) return;
    if (ctx && fgCtx && video.readyState >= 2) {
      if (mode === 'none') {
        ctx.filter = 'none';
        ctx.drawImage(video, 0, 0, width, height);
      } else {
        // 1. Background layer (heavy blur or studio gradient backdrop)
        ctx.save();
        if (mode === 'blur') {
          ctx.filter = 'blur(14px) brightness(0.82)';
          ctx.drawImage(video, -16, -16, width + 32, height + 32);
        } else if (mode === 'studio') {
          const grad = ctx.createLinearGradient(0, 0, width, height);
          grad.addColorStop(0, '#0f172a');
          grad.addColorStop(0.5, '#1e3a5f');
          grad.addColorStop(1, '#111827');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
          ctx.globalAlpha = 0.25;
          ctx.filter = 'blur(20px)';
          ctx.drawImage(video, 0, 0, width, height);
        } else {
          const grad = ctx.createRadialGradient(width * 0.5, height * 0.35, 30, width * 0.5, height * 0.5, width * 0.75);
          grad.addColorStop(0, '#1d4ed8');
          grad.addColorStop(0.55, '#0b1220');
          grad.addColorStop(1, '#05070c');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();

        // 2. Soft feathered portrait foreground focus (keeps speaker crisp while blurring edges)
        fgCtx.clearRect(0, 0, width, height);
        fgCtx.save();
        fgCtx.drawImage(video, 0, 0, width, height);
        fgCtx.globalCompositeOperation = 'destination-in';
        const cx = width * 0.5;
        const cy = height * 0.54;
        const rx = width * 0.34;
        const maskGrad = fgCtx.createRadialGradient(cx, cy, rx * 0.45, cx, cy, rx * 1.28);
        maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
        maskGrad.addColorStop(0.72, 'rgba(0,0,0,0.92)');
        maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
        fgCtx.fillStyle = maskGrad;
        fgCtx.fillRect(0, 0, width, height);
        fgCtx.restore();

        ctx.drawImage(fgCanvas, 0, 0, width, height);
      }
    }
    rafId = window.requestAnimationFrame(drawFrame);
  };

  rafId = window.requestAnimationFrame(drawFrame);
  const outStream = canvas.captureStream(30);
  const outTrack = outStream.getVideoTracks()[0];

  return {
    track: outTrack,
    setMode(next: VideoBgMode) {
      mode = next;
    },
    stop() {
      running = false;
      window.cancelAnimationFrame(rafId);
      outTrack.stop();
      video.pause();
      video.srcObject = null;
    },
  };
}
