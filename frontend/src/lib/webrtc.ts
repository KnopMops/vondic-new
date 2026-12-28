export const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export class VondicRtcSession {
  public pc: RTCPeerConnection;
  private ws: WebSocket | null;
  private roomId: string;
  private username: string;

  constructor(
    roomId: string,
    username: string,
    ws: WebSocket | null,
    onStateChange: (state: string) => void,
    onRemoteStream: (stream: MediaStream) => void
  ) {
    this.roomId = roomId;
    this.username = username;
    this.ws = ws;

    const customStun = localStorage.getItem('vondic_stun_url');
    const iceServers: RTCIceServer[] = customStun
      ? [{ urls: customStun }, ...DEFAULT_STUN_SERVERS]
      : DEFAULT_STUN_SERVERS;

    this.pc = new RTCPeerConnection({ iceServers });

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

    this.pc.oniceconnectionstatechange = () => {
      onStateChange(this.pc.iceConnectionState);
    };

    this.pc.ontrack = (ev) => {
      if (ev.streams[0]) {
        onRemoteStream(ev.streams[0]);
      }
    };
  }

  addStream(stream: MediaStream) {
    const existingTracks = this.pc.getSenders().map((s) => s.track);
    stream.getTracks().forEach((track) => {
      if (!existingTracks.includes(track)) {
        this.pc.addTrack(track, stream);
      }
    });
  }

  async replaceOrAddTrack(track: MediaStreamTrack, stream: MediaStream) {
    const sender = this.pc.getSenders().find((s) => s.track && s.track.kind === track.kind);
    if (sender) {
      await sender.replaceTrack(track);
    } else {
      this.pc.addTrack(track, stream);
      await this.createOffer();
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

  async handleSignal(msg: { event: string; room_id?: string; from?: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) {
    if (msg.from === this.username) return;
    if (msg.room_id && msg.room_id !== this.roomId) return;
    if (msg.event === 'webrtc.join') {
      await this.createOffer();
    } else if (msg.event === 'webrtc.offer' && msg.sdp) {
      await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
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
      await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
    } else if (msg.event === 'webrtc.ice' && msg.candidate) {
      await this.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
    }
  }

  close() {
    this.pc.close();
  }
}
