import {
  ConnectionState,
  ExternalE2EEKeyProvider,
  isE2EESupported,
  LocalAudioTrack,
  LocalTrackPublication,
  LocalVideoTrack,
  RemoteParticipant,
  RemoteTrack,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import type { GroupRemotePeer, RtcConnectionStats } from './webrtc';

export interface LiveKitSessionOptions {
  url: string;
  token: string;
  isGroup: boolean;
  e2eePassphrase?: string;
  onStats: (stats: RtcConnectionStats) => void;
  onRemoteStream?: (stream: MediaStream, hasVideo: boolean) => void;
  onPeerName?: (name: string) => void;
  onGroupPeers?: (peers: GroupRemotePeer[]) => void;
  onSpeakingChange?: (localSpeaking: boolean, remoteSpeaking: boolean) => void;
  onE2eeState?: (enabled: boolean) => void;
}

/**
 * Unified LiveKit SFU manager implementing the exact same runtime interface as
 * VondicRtcSession / VondicGroupRtcManager so 1-on-1 calls, group calls,
 * camera/screen switching, DSP noise suppression, and Data Saver work seamlessly
 * over LiveKit SFU + LiveKit's built-in TURN (lk.vondic.ru:3478 / :5349 / :7881 / :7882).
 */
export class VondicLiveKitSession {
  public dataSaver = false;
  private room: Room;
  private opts: LiveKitSessionOptions;
  private audioPub: LocalTrackPublication | null = null;
  private videoPub: LocalTrackPublication | null = null;
  private currentAudioTrack: MediaStreamTrack | null = null;
  private currentVideoTrack: MediaStreamTrack | null = null;
  private currentVideoIsScreen = false;
  private remoteStreams = new Map<string, MediaStream>();
  private participantVolumes = new Map<string, number>();
  private e2eeKeyProvider: ExternalE2EEKeyProvider | null = null;
  public e2eeActive = false;
  private statsTimer: number | null = null;
  private prevAudioBytes = 0;
  private prevVideoBytes = 0;
  private prevStatsTs = 0;
  private closed = false;

  constructor(opts: LiveKitSessionOptions) {
    this.opts = opts;
    const canE2ee = Boolean(opts.e2eePassphrase) && isE2EESupported();
    let e2eeConfig: { keyProvider: ExternalE2EEKeyProvider; worker: Worker } | undefined;
    if (canE2ee) {
      try {
        this.e2eeKeyProvider = new ExternalE2EEKeyProvider();
        const worker = new Worker(new URL('livekit-client/e2ee-worker', import.meta.url), {
          type: 'module',
        });
        e2eeConfig = { keyProvider: this.e2eeKeyProvider, worker };
      } catch {
        this.e2eeKeyProvider = null;
      }
    }
    this.room = new Room({
      adaptiveStream: true,
      dynacast: true,
      stopLocalTrackOnUnpublish: false,
      ...(e2eeConfig ? { e2ee: e2eeConfig } : {}),
    });
    this.bindRoomEvents();
  }

  private bindRoomEvents() {
    this.room.on(RoomEvent.ParticipantConnected, (p: RemoteParticipant) => {
      this.ensureRemoteStream(p.identity);
      this.syncAllRemotes();
    });

    this.room.on(RoomEvent.ParticipantDisconnected, (p: RemoteParticipant) => {
      this.remoteStreams.delete(p.identity);
      this.syncAllRemotes();
    });

    this.room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub, p: RemoteParticipant) => {
      const stream = this.ensureRemoteStream(p.identity);
      const mst = track.mediaStreamTrack;
      if (mst && !stream.getTracks().some((t) => t.id === mst.id)) {
        stream.addTrack(mst);
      }
      this.syncAllRemotes();
    });

    this.room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, _pub, p: RemoteParticipant) => {
      const stream = this.remoteStreams.get(p.identity);
      const mst = track.mediaStreamTrack;
      if (stream && mst) {
        stream.removeTrack(mst);
      }
      this.syncAllRemotes();
    });

    this.room.on(RoomEvent.TrackMuted, () => this.syncAllRemotes());
    this.room.on(RoomEvent.TrackUnmuted, () => this.syncAllRemotes());

    this.room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
      this.emitBasicStats(state);
      this.syncAllRemotes();
    });

    this.room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      const localId = this.room.localParticipant.identity;
      const localSpk = speakers.some((s) => s.identity === localId);
      const remoteSpk = speakers.some((s) => s.identity !== localId);
      this.opts.onSpeakingChange?.(localSpk, remoteSpk);
    });
  }

  private ensureRemoteStream(identity: string): MediaStream {
    let s = this.remoteStreams.get(identity);
    if (!s) {
      s = new MediaStream();
      this.remoteStreams.set(identity, s);
    }
    return s;
  }

  private participantHasLiveVideo(p: RemoteParticipant): boolean {
    for (const pub of p.videoTrackPublications.values()) {
      if (pub.isSubscribed && !pub.isMuted && pub.track?.mediaStreamTrack?.readyState === 'live') {
        return true;
      }
    }
    return false;
  }

  private syncAllRemotes() {
    if (this.closed) return;
    const remotes = Array.from(this.room.remoteParticipants.values());

    if (this.opts.isGroup) {
      const list: GroupRemotePeer[] = remotes.map((p) => {
        const stream = this.ensureRemoteStream(p.identity);
        // Ensure all currently subscribed tracks are attached
        for (const pub of p.trackPublications.values()) {
          const mst = pub.track?.mediaStreamTrack;
          if (pub.isSubscribed && mst && !stream.getTracks().some((t) => t.id === mst.id)) {
            stream.addTrack(mst);
          }
        }
        return {
          username: p.identity,
          stream,
          hasVideo: this.participantHasLiveVideo(p),
          iceState: this.room.state === ConnectionState.Connected ? 'connected' : 'checking',
        };
      });
      this.opts.onGroupPeers?.(list);
      return;
    }

    // 1-on-1 call mode
    const first = remotes[0];
    if (!first) {
      return;
    }
    this.opts.onPeerName?.(first.identity);
    const stream = this.ensureRemoteStream(first.identity);
    for (const pub of first.trackPublications.values()) {
      const mst = pub.track?.mediaStreamTrack;
      if (pub.isSubscribed && mst && !stream.getTracks().some((t) => t.id === mst.id)) {
        stream.addTrack(mst);
      }
    }
    if (stream.getTracks().length > 0) {
      this.opts.onRemoteStream?.(stream, this.participantHasLiveVideo(first));
    }
  }

  private emitBasicStats(state: ConnectionState) {
    const connState =
      state === ConnectionState.Connected
        ? 'connected'
        : state === ConnectionState.Reconnecting || state === ConnectionState.Connecting
          ? 'connecting'
          : 'disconnected';
    const count = this.room.remoteParticipants.size + 1;
    this.opts.onStats({
      iceState: connState === 'connected' ? 'connected' : 'checking',
      connState,
      rttMs: null,
      candidateType: `LiveKit SFU (${count} уч.)`,
      audioKbps: 0,
      videoKbps: 0,
      packetsLost: 0,
    });
  }

  async connect(): Promise<void> {
    this.emitBasicStats(ConnectionState.Connecting);
    if (this.e2eeKeyProvider && this.opts.e2eePassphrase) {
      try {
        await this.e2eeKeyProvider.setKey(this.opts.e2eePassphrase);
        await this.room.setE2EEEnabled(true);
        this.e2eeActive = true;
        this.opts.onE2eeState?.(true);
      } catch {
        this.e2eeActive = false;
        this.opts.onE2eeState?.(false);
      }
    }
    await this.room.connect(this.opts.url, this.opts.token, {
      autoSubscribe: true,
    });
    // Populate any participants already inside the room
    for (const p of this.room.remoteParticipants.values()) {
      const stream = this.ensureRemoteStream(p.identity);
      for (const pub of p.trackPublications.values()) {
        const mst = pub.track?.mediaStreamTrack;
        if (pub.isSubscribed && mst && !stream.getTracks().some((t) => t.id === mst.id)) {
          stream.addTrack(mst);
        }
      }
    }
    this.syncAllRemotes();
    this.emitBasicStats(this.room.state);
    this.startStatsLoop();
  }

  private startStatsLoop() {
    if (this.statsTimer !== null) window.clearInterval(this.statsTimer);
    this.statsTimer = window.setInterval(async () => {
      if (this.closed) return;
      let rttMs: number | null = null;
      let audioBytes = 0;
      let videoBytes = 0;
      let packetsLost = 0;
      let relayLabel = `LiveKit SFU (${this.room.remoteParticipants.size + 1} уч.)`;

      try {
        const pubs = [this.audioPub, this.videoPub].filter(Boolean) as LocalTrackPublication[];
        for (const pub of pubs) {
          const track = pub.track;
          if (!track || typeof track.getRTCStatsReport !== 'function') continue;
          const report = await track.getRTCStatsReport();
          if (!report) continue;
          report.forEach((entry: Record<string, unknown>) => {
            if (entry.type === 'outbound-rtp') {
              const b = Number(entry.bytesSent || 0);
              if (entry.kind === 'audio') audioBytes += b;
              if (entry.kind === 'video') videoBytes += b;
            }
            if (entry.type === 'remote-inbound-rtp') {
              if (typeof entry.roundTripTime === 'number') {
                rttMs = Math.round(entry.roundTripTime * 1000);
              }
              packetsLost += Number(entry.packetsLost || 0);
            }
            if (entry.type === 'candidate-pair' && entry.state === 'succeeded' && entry.nominated) {
              if (typeof entry.currentRoundTripTime === 'number') {
                rttMs = Math.round(entry.currentRoundTripTime * 1000);
              }
            }
            if (entry.type === 'local-candidate' && entry.candidateType === 'relay') {
              relayLabel = `LiveKit TURN (${this.room.remoteParticipants.size + 1} уч.)`;
            }
          });
        }
      } catch {
        // ignore transient stats error
      }

      const now = Date.now();
      let audioKbps = 0;
      let videoKbps = 0;
      if (this.prevStatsTs > 0 && now > this.prevStatsTs) {
        const dtSec = (now - this.prevStatsTs) / 1000;
        audioKbps = Math.max(0, Math.round(((audioBytes - this.prevAudioBytes) * 8) / 1000 / dtSec));
        videoKbps = Math.max(0, Math.round(((videoBytes - this.prevVideoBytes) * 8) / 1000 / dtSec));
      }
      this.prevAudioBytes = audioBytes;
      this.prevVideoBytes = videoBytes;
      this.prevStatsTs = now;

      const connected = this.room.state === ConnectionState.Connected;
      this.opts.onStats({
        iceState: connected ? 'connected' : 'checking',
        connState: connected ? 'connected' : 'connecting',
        rttMs,
        candidateType: relayLabel,
        audioKbps,
        videoKbps,
        packetsLost,
      });
    }, 2000);
  }

  async setAudioTrack(track: MediaStreamTrack | null): Promise<void> {
    if (this.closed) return;
    if (track && this.currentAudioTrack === track && this.audioPub) return;
    this.currentAudioTrack = track;
    if (this.audioPub?.track) {
      try {
        await this.room.localParticipant.unpublishTrack(this.audioPub.track, false);
      } catch {
        // ignore
      }
      this.audioPub = null;
    }
    if (!track) return;
    const lkAudio = new LocalAudioTrack(track, undefined, false);
    this.audioPub = await this.room.localParticipant.publishTrack(lkAudio, {
      source: Track.Source.Microphone,
      // dtx: false prevents Opus VAD from chopping off words or quiet speech!
      dtx: false,
      red: true,
      audioPreset: {
        maxBitrate: this.dataSaver ? 32_000 : 96_000,
      },
    });
  }

  async setVideoTrack(track: MediaStreamTrack | null, isScreen = false): Promise<void> {
    if (this.closed) return;
    this.currentVideoTrack = track;
    this.currentVideoIsScreen = isScreen;
    if (this.videoPub?.track) {
      try {
        await this.room.localParticipant.unpublishTrack(this.videoPub.track, false);
      } catch {
        // ignore
      }
      this.videoPub = null;
    }
    if (!track) return;
    const lkVideo = new LocalVideoTrack(track, undefined, false);
    const maxBitrate = this.dataSaver
      ? 450_000
      : isScreen
        ? 2_500_000
        : 1_200_000;
    const maxFramerate = this.dataSaver ? 15 : isScreen ? 60 : 30;
    this.videoPub = await this.room.localParticipant.publishTrack(lkVideo, {
      source: isScreen ? Track.Source.ScreenShare : Track.Source.Camera,
      simulcast: !this.dataSaver && !isScreen,
      videoEncoding: {
        maxBitrate,
        maxFramerate,
      },
    });
  }

  async setDataSaver(enabled: boolean, isScreen = false): Promise<void> {
    this.dataSaver = enabled;
    // Re-publish active tracks with updated bitrate profile
    if (this.currentAudioTrack) {
      await this.setAudioTrack(this.currentAudioTrack).catch(() => {});
    }
    if (this.currentVideoTrack) {
      await this.setVideoTrack(this.currentVideoTrack, isScreen || this.currentVideoIsScreen).catch(() => {});
    }
  }

  setParticipantVolume(identity: string, volume: number) {
    const clamped = Math.max(0, Math.min(2, volume));
    this.participantVolumes.set(identity, clamped);
    const p = this.room.remoteParticipants.get(identity);
    if (p) {
      for (const pub of p.audioTrackPublications.values()) {
        const track = pub.track as RemoteTrack & { setVolume?: (v: number) => void } | undefined;
        if (track && typeof track.setVolume === 'function') {
          track.setVolume(Math.min(1, clamped));
        }
      }
    }
  }

  getParticipantVolume(identity: string): number {
    return this.participantVolumes.get(identity) ?? 1;
  }

  getRemoteStreams(): MediaStream[] {
    return Array.from(this.remoteStreams.values());
  }

  sendJoin() {
    // LiveKit handles room membership automatically upon connect()
  }

  handleSignal(_msg: unknown) {
    // LiveKit handles WebRTC signaling over wss://lk.vondic.ru
  }

  close() {
    this.closed = true;
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.remoteStreams.clear();
    this.audioPub = null;
    this.videoPub = null;
    this.room.disconnect().catch(() => {});
  }
}
