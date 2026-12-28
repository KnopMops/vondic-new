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

export class VondicRtcSession {
  public pc: RTCPeerConnection;
  private ws: WebSocket | null;
  private roomId: string;
  private username: string;
  private audioTransceiver: RTCRtpTransceiver;
  private videoTransceiver: RTCRtpTransceiver;
  private remoteStream: MediaStream;
  private pendingIce: RTCIceCandidateInit[] = [];
  private statsTimer: number | null = null;
  private prevAudioBytes = 0;
  private prevVideoBytes = 0;
  private prevStatsTs = 0;

  constructor(
    roomId: string,
    username: string,
    ws: WebSocket | null,
    onStats: (stats: RtcConnectionStats) => void,
    onRemoteStream: (stream: MediaStream, hasVideo: boolean) => void
  ) {
    this.roomId = roomId;
    this.username = username;
    this.ws = ws;
    this.remoteStream = new MediaStream();

    const customStun = localStorage.getItem('vondic_stun_url');
    const iceServers: RTCIceServer[] = customStun
      ? [{ urls: customStun }, ...DEFAULT_STUN_SERVERS]
      : DEFAULT_STUN_SERVERS;

    this.pc = new RTCPeerConnection({ iceServers });

    // Pre-allocate both audio and video transceivers so mid-call camera & screen share work cleanly
    this.audioTransceiver = this.pc.addTransceiver('audio', { direction: 'sendrecv' });
    this.videoTransceiver = this.pc.addTransceiver('video', { direction: 'sendrecv' });

    this.pc.onicecandidate = (ev) => {
      if (ev.candidate && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            event: 'webrtc.ice',
            room_id: this.roomId,
            from: this.username,
            candidate: ev.candidate,
          })
        );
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
      // Avoid duplicates
      if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
        this.remoteStream.addTrack(track);
      }
      const checkVideo = () => {
        const hasLiveVideo = this.remoteStream
          .getVideoTracks()
          .some((t) => t.readyState === 'live' && !t.muted);
        onRemoteStream(this.remoteStream, hasLiveVideo);
      };
      track.onunmute = checkVideo;
      track.onmute = checkVideo;
      track.onended = () => {
        this.remoteStream.removeTrack(track);
        checkVideo();
      };
      checkVideo();
    };

    // Poll real WebRTC stats every 1 second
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
        // ignore stats error
      }
    }, 1000);
  }

  async setAudioTrack(track: MediaStreamTrack | null) {
    await this.audioTransceiver.sender.replaceTrack(track);
  }

  async setVideoTrack(track: MediaStreamTrack | null) {
    await this.videoTransceiver.sender.replaceTrack(track);
    if (this.pc.signalingState === 'stable') {
      await this.createOffer();
    }
  }

  sendJoin() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          event: 'webrtc.join',
          room_id: this.roomId,
          from: this.username,
        })
      );
    }
  }

  async createOffer() {
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          event: 'webrtc.offer',
          room_id: this.roomId,
          from: this.username,
          sdp: offer,
        })
      );
    }
  }

  async handleSignal(msg: {
    event: string;
    room_id?: string;
    from?: string;
    sdp?: RTCSessionDescriptionInit;
    candidate?: RTCIceCandidateInit;
  }) {
    if (msg.from === this.username) return;
    if (msg.room_id && msg.room_id !== this.roomId) return;

    if (msg.event === 'webrtc.join') {
      await this.createOffer();
    } else if (msg.event === 'webrtc.offer' && msg.sdp) {
      if (this.pc.signalingState !== 'stable') {
        await this.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      }
      await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      for (const c of this.pendingIce) {
        await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      this.pendingIce = [];
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            event: 'webrtc.answer',
            room_id: this.roomId,
            from: this.username,
            sdp: answer,
          })
        );
      }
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
