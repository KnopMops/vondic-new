export const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export interface RtcConnectionStats {
  iceState: string;
  connState: string;
  rttMs: number | null;
  candidateType: string;
  audioKbps: number;
  videoKbps: number;
  packetsLost: number;
}

// Enhance SDP Opus parameters for Discord-grade 48kHz audio (or low-bitrate Data Saver)
function tuneOpusSdp(sdp: string, dataSaver: boolean): string {
  const targetBitrate = dataSaver ? 28000 : 128000;
  const stereo = dataSaver ? 0 : 1;
  return sdp.replace(/a=fmtp:(\d+) (.*minptime=10.*)/g, (_m, pt, rest) => {
    const cleaned = rest
      .replace(/;?maxaveragebitrate=\d+/g, '')
      .replace(/;?stereo=\d+/g, '')
      .replace(/;?sprop-stereo=\d+/g, '')
      .replace(/;?usedtx=\d+/g, '');
    return `a=fmtp:${pt} ${cleaned};stereo=${stereo};sprop-stereo=${stereo};maxaveragebitrate=${targetBitrate};usedtx=1;useinbandfec=1`;
  });
}

// Real-time Web Audio API DSP Noise Suppression (High-Pass 85Hz + Compressor)
export class AudioDspProcessor {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;

  process(rawStream: MediaStream, enabled: boolean): MediaStreamTrack | null {
    const rawTrack = rawStream.getAudioTracks()[0] || null;
    if (!rawTrack || !enabled) return rawTrack;
    try {
      const ctx = new AudioContext({ sampleRate: 48000 });
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const src = ctx.createMediaStreamSource(new MediaStream([rawTrack]));

      // Cut low-frequency rumble, desk thumps, and fan hum (< 85 Hz)
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 85;
      hp.Q.value = 0.7;

      // Gentle voice clarity compressor
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -28;
      comp.knee.value = 24;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.15;

      const dest = ctx.createMediaStreamDestination();
      src.connect(hp);
      hp.connect(comp);
      comp.connect(dest);

      this.ctx = ctx;
      this.dest = dest;
      return dest.stream.getAudioTracks()[0] || rawTrack;
    } catch {
      return rawTrack;
    }
  }

  close() {
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.dest = null;
  }
}

function findTransceiver(pc: RTCPeerConnection, kind: 'audio' | 'video'): RTCRtpTransceiver | undefined {
  return pc.getTransceivers().find(
    (t) =>
      t.currentDirection !== 'stopped' &&
      (t.receiver?.track?.kind === kind || t.sender?.track?.kind === kind)
  );
}

export class VondicRtcSession {
  public pc: RTCPeerConnection;
  private getWs: () => WebSocket | null;
  private roomId: string;
  private username: string;
  private localAudioTrack: MediaStreamTrack | null = null;
  private localVideoTrack: MediaStreamTrack | null = null;
  private isScreenShare = false;
  private remoteVideoEnabled = true;
  private onRemoteStreamCb: (stream: MediaStream, hasVideo: boolean) => void;
  private onPeerNameCb?: (name: string) => void;
  private remoteStream: MediaStream;
  private pendingIce: RTCIceCandidateInit[] = [];
  private statsTimer: number | null = null;
  private prevAudioBytes = 0;
  private prevVideoBytes = 0;
  private prevStatsTs = 0;
  public dataSaver = false;

  constructor(
    roomId: string,
    username: string,
    getWs: () => WebSocket | null,
    onStats: (stats: RtcConnectionStats) => void,
    onRemoteStream: (stream: MediaStream, hasVideo: boolean) => void,
    onPeerName?: (name: string) => void
  ) {
    this.roomId = roomId;
    this.username = username;
    this.getWs = getWs;
    this.onRemoteStreamCb = onRemoteStream;
    this.onPeerNameCb = onPeerName;
    this.remoteStream = new MediaStream();

    const customStun = localStorage.getItem('vondic_stun_url');
    const iceServers: RTCIceServer[] = customStun
      ? [{ urls: customStun }, ...DEFAULT_STUN_SERVERS]
      : DEFAULT_STUN_SERVERS;

    // IMPORTANT: Do NOT call addTransceiver() in the constructor!
    // In Unified Plan WebRTC, pre-added addTransceiver() entries do NOT match
    // incoming offer m-lines on the answerer side, causing one-way audio!
    this.pc = new RTCPeerConnection({ iceServers });

    this.pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal({
          event: 'webrtc.ice',
          room_id: this.roomId,
          from: this.username,
          candidate: ev.candidate,
        });
      }
    };

    const emitBasicState = () => {
      onStats({
        iceState: this.pc.iceConnectionState,
        connState: this.pc.connectionState,
        rttMs: null,
        candidateType: '—',
        audioKbps: 0,
        videoKbps: 0,
        packetsLost: 0,
      });
    };

    this.pc.oniceconnectionstatechange = emitBasicState;
    this.pc.onconnectionstatechange = emitBasicState;

    this.pc.ontrack = (ev) => {
      const track = ev.track;
      if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
        this.remoteStream.addTrack(track);
      }
      const checkMedia = () => {
        const hasLiveVideo =
          this.remoteVideoEnabled &&
          this.remoteStream
            .getVideoTracks()
            .some((t) => t.readyState === 'live' && !t.muted);
        this.onRemoteStreamCb(this.remoteStream, hasLiveVideo);
      };
      track.onunmute = checkMedia;
      track.onmute = checkMedia;
      track.onended = () => {
        this.remoteStream.removeTrack(track);
        checkMedia();
      };
      checkMedia();
    };

    this.statsTimer = window.setInterval(async () => {
      if (this.pc.connectionState === 'closed') return;
      try {
        const report = await this.pc.getStats();
        let rttMs: number | null = null;
        let candidateType = '—';
        let audioBytes = 0;
        let videoBytes = 0;
        let packetsLost = 0;
        const localCandidates = new Map<string, string>();

        report.forEach((stat) => {
          if (stat.type === 'local-candidate' && stat.candidateType) {
            localCandidates.set(stat.id, stat.candidateType);
          }
        });

        report.forEach((stat) => {
          if (stat.type === 'candidate-pair' && stat.state === 'succeeded' && stat.nominated) {
            if (typeof stat.currentRoundTripTime === 'number') {
              rttMs = Math.round(stat.currentRoundTripTime * 1000);
            }
            const ct = localCandidates.get(stat.localCandidateId);
            if (ct === 'host') candidateType = 'P2P (LAN)';
            else if (ct === 'srflx') candidateType = 'P2P (STUN)';
            else if (ct === 'relay') candidateType = 'Relay (TURN)';
            else if (ct) candidateType = ct;
          }
          if (stat.type === 'inbound-rtp') {
            if (stat.kind === 'audio') {
              audioBytes += stat.bytesReceived || 0;
              packetsLost += stat.packetsLost || 0;
            }
            if (stat.kind === 'video') {
              videoBytes += stat.bytesReceived || 0;
              packetsLost += stat.packetsLost || 0;
            }
          }
        });

        const now = performance.now();
        let audioKbps = 0;
        let videoKbps = 0;
        if (this.prevStatsTs > 0) {
          const dt = (now - this.prevStatsTs) / 1000;
          if (dt > 0) {
            audioKbps = Math.max(0, Math.round(((audioBytes - this.prevAudioBytes) * 8) / dt / 1000));
            videoKbps = Math.max(0, Math.round(((videoBytes - this.prevVideoBytes) * 8) / dt / 1000));
          }
        }
        this.prevAudioBytes = audioBytes;
        this.prevVideoBytes = videoBytes;
        this.prevStatsTs = now;

        onStats({
          iceState: this.pc.iceConnectionState,
          connState: this.pc.connectionState,
          rttMs,
          candidateType,
          audioKbps,
          videoKbps,
          packetsLost,
        });
      } catch {
        // ignore
      }
    }, 1000);
  }

  private async syncTransceivers(createMissing: boolean) {
    let audioTx = findTransceiver(this.pc, 'audio');
    if (!audioTx && createMissing) {
      audioTx = this.pc.addTransceiver('audio', { direction: 'sendrecv' });
    }
    if (audioTx) {
      audioTx.direction = 'sendrecv';
      if (audioTx.sender.track !== this.localAudioTrack) {
        await audioTx.sender.replaceTrack(this.localAudioTrack).catch(() => {});
      }
    }

    let videoTx = findTransceiver(this.pc, 'video');
    if (!videoTx && createMissing) {
      videoTx = this.pc.addTransceiver('video', { direction: 'sendrecv' });
    }
    if (videoTx) {
      videoTx.direction = 'sendrecv';
      if (videoTx.sender.track !== this.localVideoTrack) {
        await videoTx.sender.replaceTrack(this.localVideoTrack).catch(() => {});
      }
    }
  }

  async applyBitrateProfile(isScreenShare = false) {
    try {
      const audioTx = findTransceiver(this.pc, 'audio');
      if (audioTx) {
        const aParams = audioTx.sender.getParameters();
        if (!aParams.encodings || aParams.encodings.length === 0) aParams.encodings = [{}];
        aParams.encodings[0].maxBitrate = this.dataSaver ? 28_000 : 128_000;
        await audioTx.sender.setParameters(aParams);
      }

      const videoTx = findTransceiver(this.pc, 'video');
      if (videoTx) {
        const vParams = videoTx.sender.getParameters();
        if (!vParams.encodings || vParams.encodings.length === 0) vParams.encodings = [{}];
        vParams.encodings[0].maxBitrate = this.dataSaver
          ? 450_000
          : isScreenShare
            ? 2_800_000
            : 1_800_000;
        vParams.encodings[0].maxFramerate = this.dataSaver ? 15 : isScreenShare ? 60 : 30;
        await videoTx.sender.setParameters(vParams);
      }
    } catch {
      // browser may restrict dynamic setParameters before negotiation
    }
  }

  async setDataSaver(enabled: boolean, isScreenShare = false) {
    this.dataSaver = enabled;
    this.isScreenShare = isScreenShare;
    await this.applyBitrateProfile(isScreenShare);
  }

  async setAudioTrack(track: MediaStreamTrack | null) {
    this.localAudioTrack = track;
    const audioTx = findTransceiver(this.pc, 'audio');
    if (audioTx) {
      audioTx.direction = 'sendrecv';
      await audioTx.sender.replaceTrack(track).catch(() => {});
      await this.applyBitrateProfile(this.isScreenShare);
    }
  }

  async setVideoTrack(track: MediaStreamTrack | null, isScreenShare = false) {
    this.localVideoTrack = track;
    this.isScreenShare = isScreenShare;
    if (track && 'contentHint' in track) {
      track.contentHint = isScreenShare ? 'detail' : 'motion';
    }
    const videoTx = findTransceiver(this.pc, 'video');
    if (videoTx) {
      videoTx.direction = 'sendrecv';
      await videoTx.sender.replaceTrack(track).catch(() => {});
      await this.applyBitrateProfile(isScreenShare);
      if (this.pc.signalingState === 'stable' && this.pc.remoteDescription && track) {
        await this.createOffer();
      }
    }
    // Notify remote peer immediately so turning off webcam/screen never leaves a frozen last frame!
    this.sendSignal({
      event: 'webrtc.video_state',
      room_id: this.roomId,
      from: this.username,
      enabled: Boolean(track),
    });
  }

  private sendSignal(payload: Record<string, unknown>, retries = 4) {
    const ws = this.getWs();
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return;
    }
    if (retries > 0 && this.pc.connectionState !== 'closed') {
      window.setTimeout(() => this.sendSignal(payload, retries - 1), 300);
    }
  }

  sendJoin() {
    this.sendSignal({
      event: 'webrtc.join',
      room_id: this.roomId,
      from: this.username,
    });
  }

  async createOffer() {
    await this.syncTransceivers(true);
    const offer = await this.pc.createOffer();
    if (offer.sdp) offer.sdp = tuneOpusSdp(offer.sdp, this.dataSaver);
    await this.pc.setLocalDescription(offer);
    await this.applyBitrateProfile(this.isScreenShare);
    this.sendSignal({
      event: 'webrtc.offer',
      room_id: this.roomId,
      from: this.username,
      sdp: offer,
    });
  }

  async handleSignal(msg: {
    event: string;
    room_id?: string;
    from?: string;
    enabled?: boolean;
    sdp?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  }) {
    if (msg.from === this.username) return;
    if (msg.room_id && msg.room_id !== this.roomId) return;
    if (msg.from) this.onPeerNameCb?.(msg.from);

    if (msg.event === 'webrtc.video_state') {
      this.remoteVideoEnabled = Boolean(msg.enabled);
      const hasLiveVideo =
        this.remoteVideoEnabled &&
        this.remoteStream.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted);
      this.onRemoteStreamCb(this.remoteStream, hasLiveVideo);
      return;
    }

    if (msg.event === 'webrtc.join') {
      await this.createOffer();
      this.sendSignal({
        event: 'webrtc.video_state',
        room_id: this.roomId,
        from: this.username,
        enabled: Boolean(this.localVideoTrack),
      });
    } else if (msg.event === 'webrtc.offer' && msg.sdp) {
      if (this.pc.signalingState !== 'stable') {
        await this.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      }
      await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      // Attach our local mic & camera directly onto the matched remote-offer transceivers!
      await this.syncTransceivers(false);
      for (const c of this.pendingIce) {
        await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      this.pendingIce = [];
      const answer = await this.pc.createAnswer();
      if (answer.sdp) answer.sdp = tuneOpusSdp(answer.sdp, this.dataSaver);
      await this.pc.setLocalDescription(answer);
      await this.applyBitrateProfile(this.isScreenShare);
      this.sendSignal({
        event: 'webrtc.answer',
        room_id: this.roomId,
        from: this.username,
        sdp: answer,
      });
      this.sendSignal({
        event: 'webrtc.video_state',
        room_id: this.roomId,
        from: this.username,
        enabled: Boolean(this.localVideoTrack),
      });
    } else if (msg.event === 'webrtc.answer' && msg.sdp) {
      if (this.pc.signalingState === 'have-local-offer') {
        await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of this.pendingIce) {
          await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        this.pendingIce = [];
      }
    } else if (msg.event === 'webrtc.ice' && msg.candidate) {
      if (this.pc.remoteDescription) {
        await this.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      } else {
        this.pendingIce.push(msg.candidate);
      }
    }
  }

  close() {
    if (this.statsTimer) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.pc.close();
  }
}

export interface GroupRemotePeer {
  username: string;
  stream: MediaStream;
  hasVideo: boolean;
  iceState: string;
}

interface MeshPeerEntry {
  pc: RTCPeerConnection;
  stream: MediaStream;
  pendingIce: RTCIceCandidateInit[];
  hasVideo: boolean;
  videoEnabled: boolean;
}

// Basic WebRTC Mesh Group Call Manager (Unified Plan two-way audio/video/screen + rejoin)
export class VondicGroupRtcManager {
  private roomId: string;
  private username: string;
  private getWs: () => WebSocket | null;
  private onStats: (stats: RtcConnectionStats) => void;
  private onPeersChanged: (peers: GroupRemotePeer[]) => void;
  private peers = new Map<string, MeshPeerEntry>();
  private localAudioTrack: MediaStreamTrack | null = null;
  private localVideoTrack: MediaStreamTrack | null = null;
  private localScreenShare = false;
  public dataSaver = false;
  private closed = false;

  constructor(
    roomId: string,
    username: string,
    getWs: () => WebSocket | null,
    onStats: (stats: RtcConnectionStats) => void,
    onPeersChanged: (peers: GroupRemotePeer[]) => void
  ) {
    this.roomId = roomId;
    this.username = username;
    this.getWs = getWs;
    this.onStats = onStats;
    this.onPeersChanged = onPeersChanged;
  }

  private getIceServers(): RTCIceServer[] {
    const customStun = localStorage.getItem('vondic_stun_url');
    return customStun ? [{ urls: customStun }, ...DEFAULT_STUN_SERVERS] : DEFAULT_STUN_SERVERS;
  }

  private emitPeers() {
    const list: GroupRemotePeer[] = [];
    let anyConnected = false;
    this.peers.forEach((entry, uname) => {
      if (entry.pc.iceConnectionState === 'connected' || entry.pc.iceConnectionState === 'completed') {
        anyConnected = true;
      }
      list.push({
        username: uname,
        stream: entry.stream,
        hasVideo: entry.hasVideo,
        iceState: entry.pc.iceConnectionState,
      });
    });
    this.onPeersChanged(list);
    this.onStats({
      iceState: anyConnected ? 'connected' : list.length > 0 ? 'checking' : 'new',
      connState: anyConnected ? 'connected' : list.length > 0 ? 'connecting' : 'new',
      rttMs: null,
      candidateType: `Mesh (${list.length + 1} уч.)`,
      audioKbps: 0,
      videoKbps: 0,
      packetsLost: 0,
    });
  }

  private sendSignal(payload: Record<string, unknown>, retries = 4) {
    const ws = this.getWs();
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return;
    }
    if (retries > 0 && !this.closed) {
      window.setTimeout(() => this.sendSignal(payload, retries - 1), 300);
    }
  }

  private async syncPeerTransceivers(pc: RTCPeerConnection, createMissing: boolean) {
    let audioTx = findTransceiver(pc, 'audio');
    if (!audioTx && createMissing) {
      audioTx = pc.addTransceiver('audio', { direction: 'sendrecv' });
    }
    if (audioTx) {
      audioTx.direction = 'sendrecv';
      if (audioTx.sender.track !== this.localAudioTrack) {
        await audioTx.sender.replaceTrack(this.localAudioTrack).catch(() => {});
      }
    }

    let videoTx = findTransceiver(pc, 'video');
    if (!videoTx && createMissing) {
      videoTx = pc.addTransceiver('video', { direction: 'sendrecv' });
    }
    if (videoTx) {
      videoTx.direction = 'sendrecv';
      if (videoTx.sender.track !== this.localVideoTrack) {
        await videoTx.sender.replaceTrack(this.localVideoTrack).catch(() => {});
      }
    }
  }

  private ensurePeer(remoteUser: string): MeshPeerEntry {
    const existing = this.peers.get(remoteUser);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: this.getIceServers() });
    const stream = new MediaStream();
    const entry: MeshPeerEntry = {
      pc,
      stream,
      pendingIce: [],
      hasVideo: false,
      videoEnabled: true,
    };
    this.peers.set(remoteUser, entry);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal({
          event: 'webrtc.group_ice',
          room_id: this.roomId,
          from: this.username,
          to: remoteUser,
          candidate: ev.candidate,
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
        this.removePeer(remoteUser);
      } else {
        this.emitPeers();
      }
    };

    pc.ontrack = (ev) => {
      const track = ev.track;
      if (!entry.stream.getTracks().some((t) => t.id === track.id)) {
        entry.stream.addTrack(track);
      }
      const updateVid = () => {
        entry.hasVideo =
          entry.videoEnabled &&
          entry.stream
            .getVideoTracks()
            .some((t) => t.readyState === 'live' && !t.muted);
        this.emitPeers();
      };
      track.onunmute = updateVid;
      track.onmute = updateVid;
      track.onended = () => {
        entry.stream.removeTrack(track);
        updateVid();
      };
      updateVid();
    };

    this.emitPeers();
    return entry;
  }

  private removePeer(remoteUser: string) {
    const entry = this.peers.get(remoteUser);
    if (!entry) return;
    entry.pc.close();
    this.peers.delete(remoteUser);
    this.emitPeers();
  }

  private async offerTo(remoteUser: string) {
    const entry = this.ensurePeer(remoteUser);
    await this.syncPeerTransceivers(entry.pc, true);
    const offer = await entry.pc.createOffer();
    if (offer.sdp) offer.sdp = tuneOpusSdp(offer.sdp, this.dataSaver);
    await entry.pc.setLocalDescription(offer);
    this.sendSignal({
      event: 'webrtc.group_offer',
      room_id: this.roomId,
      from: this.username,
      to: remoteUser,
      sdp: offer,
    });
  }

  sendJoin() {
    this.sendSignal({
      event: 'webrtc.group_join',
      room_id: this.roomId,
      from: this.username,
    });
  }

  async setAudioTrack(track: MediaStreamTrack | null) {
    this.localAudioTrack = track;
    for (const entry of this.peers.values()) {
      const audioTx = findTransceiver(entry.pc, 'audio');
      if (audioTx) {
        audioTx.direction = 'sendrecv';
        await audioTx.sender.replaceTrack(track).catch(() => {});
      }
    }
  }

  async setVideoTrack(track: MediaStreamTrack | null, isScreenShare = false) {
    this.localVideoTrack = track;
    this.localScreenShare = isScreenShare;
    if (track && 'contentHint' in track) {
      track.contentHint = isScreenShare ? 'detail' : 'motion';
    }
    for (const [uname, entry] of this.peers.entries()) {
      const videoTx = findTransceiver(entry.pc, 'video');
      if (videoTx) {
        videoTx.direction = 'sendrecv';
        await videoTx.sender.replaceTrack(track).catch(() => {});
        if (entry.pc.signalingState === 'stable' && entry.pc.remoteDescription && track) {
          await this.offerTo(uname).catch(() => {});
        }
      }
    }
    this.sendSignal({
      event: 'webrtc.group_video_state',
      room_id: this.roomId,
      from: this.username,
      enabled: Boolean(track),
    });
  }

  async setDataSaver(enabled: boolean, isScreenShare = false) {
    this.dataSaver = enabled;
    this.localScreenShare = isScreenShare;
    for (const entry of this.peers.values()) {
      try {
        const audioTx = findTransceiver(entry.pc, 'audio');
        if (audioTx) {
          const aParams = audioTx.sender.getParameters();
          if (!aParams.encodings || aParams.encodings.length === 0) aParams.encodings = [{}];
          aParams.encodings[0].maxBitrate = enabled ? 28_000 : 96_000;
          await audioTx.sender.setParameters(aParams);
        }

        const videoTx = findTransceiver(entry.pc, 'video');
        if (videoTx) {
          const vParams = videoTx.sender.getParameters();
          if (!vParams.encodings || vParams.encodings.length === 0) vParams.encodings = [{}];
          vParams.encodings[0].maxBitrate = enabled ? 350_000 : this.localScreenShare ? 2_000_000 : 1_200_000;
          await videoTx.sender.setParameters(vParams);
        }
      } catch {
        // ignore
      }
    }
  }

  async handleSignal(msg: {
    event: string;
    room_id?: string;
    from?: string;
    to?: string;
    enabled?: boolean;
    sdp?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  }) {
    if (this.closed || !msg.from || msg.from === this.username) return;
    if (msg.room_id && msg.room_id !== this.roomId) return;
    if (msg.to && msg.to !== this.username) return;

    if (msg.event === 'webrtc.group_video_state') {
      const entry = this.peers.get(msg.from);
      if (entry) {
        entry.videoEnabled = Boolean(msg.enabled);
        entry.hasVideo =
          entry.videoEnabled &&
          entry.stream.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted);
        this.emitPeers();
      }
      return;
    }

    if (msg.event === 'webrtc.group_join') {
      await this.offerTo(msg.from).catch(() => {});
      this.sendSignal({
        event: 'webrtc.group_video_state',
        room_id: this.roomId,
        from: this.username,
        to: msg.from,
        enabled: Boolean(this.localVideoTrack),
      });
    } else if (msg.event === 'webrtc.group_leave') {
      this.removePeer(msg.from);
    } else if (msg.event === 'webrtc.group_offer' && msg.sdp) {
      const entry = this.ensurePeer(msg.from);
      if (entry.pc.signalingState !== 'stable') {
        await entry.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      }
      await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      // Attach local audio & video onto the matched transceivers BEFORE answering!
      await this.syncPeerTransceivers(entry.pc, false);
      for (const c of entry.pendingIce) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      entry.pendingIce = [];
      const answer = await entry.pc.createAnswer();
      if (answer.sdp) answer.sdp = tuneOpusSdp(answer.sdp, this.dataSaver);
      await entry.pc.setLocalDescription(answer);
      this.sendSignal({
        event: 'webrtc.group_answer',
        room_id: this.roomId,
        from: this.username,
        to: msg.from,
        sdp: answer,
      });
      this.sendSignal({
        event: 'webrtc.group_video_state',
        room_id: this.roomId,
        from: this.username,
        to: msg.from,
        enabled: Boolean(this.localVideoTrack),
      });
    } else if (msg.event === 'webrtc.group_answer' && msg.sdp) {
      const entry = this.peers.get(msg.from);
      if (entry && entry.pc.signalingState === 'have-local-offer') {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of entry.pendingIce) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        entry.pendingIce = [];
      }
    } else if (msg.event === 'webrtc.group_ice' && msg.candidate) {
      const entry = this.ensurePeer(msg.from);
      if (entry.pc.remoteDescription) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      } else {
        entry.pendingIce.push(msg.candidate);
      }
    }
  }

  close() {
    this.closed = true;
    this.sendSignal({
      event: 'webrtc.group_leave',
      room_id: this.roomId,
      from: this.username,
    }, 0);
    this.peers.forEach((entry) => entry.pc.close());
    this.peers.clear();
    this.onPeersChanged([]);
  }
}
