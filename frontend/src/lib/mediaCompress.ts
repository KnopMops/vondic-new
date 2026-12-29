// Client-side automatic compression: all images -> WebP, all videos -> compressed WebM

export async function compressImageToWebp(
  file: Blob,
  maxDimension = 1920,
  quality = 0.82
): Promise<{ blob: Blob; ext: 'webp' }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { naturalWidth: w, naturalHeight: h } = img;
      if (w > maxDimension || h > maxDimension) {
        const ratio = Math.min(maxDimension / w, maxDimension / h);
        w = Math.max(1, Math.round(w * ratio));
        h = Math.max(1, Math.round(h * ratio));
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve({ blob, ext: 'webp' });
          else reject(new Error('WebP conversion failed'));
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Invalid image file'));
    };
    img.src = url;
  });
}

export async function compressVideoToWebm(
  file: File,
  maxWidth = 1280,
  videoBitsPerSecond = 850_000
): Promise<{ blob: Blob; ext: 'webm' }> {
  const isAlreadySmallWebm = file.name.toLowerCase().endsWith('.webm') && file.size <= 2 * 1024 * 1024;
  if (isAlreadySmallWebm) {
    return { blob: file, ext: 'webm' };
  }

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.src = url;
    video.muted = true;
    video.playsInline = true;

    const fallback = () => {
      URL.revokeObjectURL(url);
      resolve({ blob: file, ext: 'webm' });
    };

    video.onerror = fallback;
    video.onloadedmetadata = () => {
      const capFn =
        (video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream })
          .captureStream ||
        (video as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;
      if (!capFn || video.duration > 45 || !Number.isFinite(video.duration)) {
        // For very long clips or unsupported captureStream, avoid blocking 45+ seconds
        fallback();
        return;
      }

      const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
      const w = Math.max(2, Math.round(video.videoWidth * scale));
      const h = Math.max(2, Math.round(video.videoHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        fallback();
        return;
      }

      const canvasStream = canvas.captureStream(24);
      try {
        const mediaStream = capFn.call(video);
        mediaStream.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
      } catch {
        // video-only track if audio capture restricted
      }

      const chunks: Blob[] = [];
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(canvasStream, {
          mimeType: mime,
          videoBitsPerSecond,
          audioBitsPerSecond: 64_000,
        });
      } catch {
        fallback();
        return;
      }

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        URL.revokeObjectURL(url);
        const out = new Blob(chunks, { type: 'video/webm' });
        resolve({ blob: out.size > 0 ? out : file, ext: 'webm' });
      };

      const drawFrame = () => {
        if (video.paused || video.ended) return;
        ctx.drawImage(video, 0, 0, w, h);
        requestAnimationFrame(drawFrame);
      };

      video.onended = () => {
        if (rec.state !== 'inactive') rec.stop();
      };

      rec.start(250);
      video
        .play()
        .then(() => drawFrame())
        .catch(() => {
          if (rec.state !== 'inactive') rec.stop();
          fallback();
        });
    };
  });
}

export function isImageFileName(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'].includes(ext);
}

export function isVideoFileName(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['mp4', 'webm', 'mov', 'm4v', 'mkv'].includes(ext);
}
