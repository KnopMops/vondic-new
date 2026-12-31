// Client-side Call Recorder (mixes local + remote audio + optional video into WebM)

export class VondicCallRecorder {
  private recorder: MediaRecorder | null = null;
  private audioCtx: AudioContext | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;

  public get isRecording(): boolean {
    return this.recorder?.state === 'recording';
  }

  public get durationSec(): number {
    if (!this.startedAt) return 0;
    return Math.max(0, Math.round((Date.now() - this.startedAt) / 1000));
  }

  start(localStream: MediaStream | null, remoteStreams: MediaStream[], videoTrack?: MediaStreamTrack | null): boolean {
    try {
      this.chunks = [];
      this.audioCtx = new AudioContext();
      const dest = this.audioCtx.createMediaStreamDestination();

      const attachAudio = (s: MediaStream | null) => {
        if (!s || !this.audioCtx) return;
        const audioTracks = s.getAudioTracks().filter((t) => t.readyState === 'live');
        if (audioTracks.length === 0) return;
        const src = this.audioCtx.createMediaStreamSource(new MediaStream(audioTracks));
        src.connect(dest);
      };

      attachAudio(localStream);
      for (const rs of remoteStreams) {
        attachAudio(rs);
      }

      const mixedStream = new MediaStream();
      dest.stream.getAudioTracks().forEach((t) => mixedStream.addTrack(t));
      if (videoTrack && videoTrack.readyState === 'live') {
        mixedStream.addTrack(videoTrack);
      }

      const mimeCandidates = [
        videoTrack ? 'video/webm;codecs=vp9,opus' : 'audio/webm;codecs=opus',
        videoTrack ? 'video/webm;codecs=vp8,opus' : 'audio/webm',
        'video/webm',
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      this.recorder = new MediaRecorder(mixedStream, mimeType ? { mimeType } : undefined);
      this.recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };
      this.startedAt = Date.now();
      this.recorder.start(1000);
      return true;
    } catch {
      this.cleanup();
      return false;
    }
  }

  async stop(): Promise<{ blob: Blob; durationSec: number; isVideo: boolean } | null> {
    if (!this.recorder || this.recorder.state === 'inactive') return null;
    const dur = this.durationSec;
    const rec = this.recorder;
    const isVideo = rec.mimeType.startsWith('video/');
    return new Promise((resolve) => {
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' });
        this.cleanup();
        resolve({ blob, durationSec: dur, isVideo });
      };
      rec.stop();
    });
  }

  private cleanup() {
    this.recorder = null;
    this.chunks = [];
    this.startedAt = 0;
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
