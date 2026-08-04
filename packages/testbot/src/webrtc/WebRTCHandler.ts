/**
 * WebRTCHandler - Manages RTCPeerConnection for bot
 *
 * The bot is always the answerer (passive side).
 * Frontend sends offer → bot creates answer → connection established.
 */

import { VideoSource } from './VideoSource.js'
import { AudioSource } from './AudioSource.js'

// We import wrtc dynamically to get proper types
type WrtcModule = typeof import('@roamhq/wrtc')

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

export interface WebRTCCallbacks {
  onIceCandidate: (candidate: any) => void
  onDataChannelMessage: (data: any) => void
  onDataChannelOpen: () => void
  onDataChannelClose: () => void
  onConnectionStateChange: (state: string) => void
}

export class WebRTCHandler {
  private pc: RTCPeerConnection | null = null
  private dataChannel: any = null // RTCDataChannel
  private videoSource: VideoSource
  private audioSource: AudioSource
  private callbacks: WebRTCCallbacks
  private wrtc: WrtcModule
  private label: string

  constructor(
    wrtc: WrtcModule,
    videoSource: VideoSource,
    audioSource: AudioSource,
    callbacks: WebRTCCallbacks,
    label: string,
  ) {
    this.wrtc = wrtc
    this.videoSource = videoSource
    this.audioSource = audioSource
    this.callbacks = callbacks
    this.label = label
  }

  /** Handle an incoming offer from the frontend and return an answer SDP */
  async handleOffer(sdp: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit> {
    const { RTCPeerConnection, RTCSessionDescription } = this.wrtc

    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS } as any) as any

    // ICE candidate events
    ;(this.pc as any).onicecandidate = (event: any) => {
      if (event.candidate) {
        this.callbacks.onIceCandidate(event.candidate.toJSON ? event.candidate.toJSON() : event.candidate)
      }
    }

    // Connection state
    ;(this.pc as any).onconnectionstatechange = () => {
      if (!this.pc) return
      const state = (this.pc as any).connectionState
      console.log(`[WebRTC:${this.label}] Connection state: ${state}`)
      this.callbacks.onConnectionStateChange(state)
    }

    // Handle incoming data channel from frontend
    ;(this.pc as any).ondatachannel = (event: any) => {
      console.log(`[WebRTC:${this.label}] Incoming data channel: ${event.channel.label}`)
      this.dataChannel = event.channel

      this.dataChannel.onopen = () => {
        console.log(`[WebRTC:${this.label}] Data channel open`)
        this.callbacks.onDataChannelOpen()
      }

      this.dataChannel.onclose = () => {
        console.log(`[WebRTC:${this.label}] Data channel closed`)
        this.callbacks.onDataChannelClose()
      }

      this.dataChannel.onmessage = (e: any) => {
        try {
          const data = JSON.parse(e.data)
          this.callbacks.onDataChannelMessage(data)
        } catch {
          // Non-JSON message, ignore
        }
      }
    }

    // Add our video and audio tracks with a MediaStream
    // The stream is required so the remote peer's ontrack event.streams is populated
    const videoTrack = this.videoSource.getTrack()
    const audioTrack = this.audioSource.getTrack()
    const { MediaStream } = this.wrtc
    const localStream = new MediaStream([videoTrack, audioTrack])
    ;(this.pc as any).addTrack(videoTrack, localStream)
    ;(this.pc as any).addTrack(audioTrack, localStream)

    // Set remote description (the offer from frontend)
    await (this.pc as any).setRemoteDescription(new RTCSessionDescription(sdp as any) as any)

    // Create and set local description (our answer)
    const answer = await (this.pc as any).createAnswer()
    await (this.pc as any).setLocalDescription(answer)

    console.log(`[WebRTC:${this.label}] Created answer`)
    return (this.pc as any).localDescription as any
  }

  /** Add an ICE candidate from the remote peer */
  async addIceCandidate(candidate: any): Promise<void> {
    if (!this.pc) return

    try {
      const { RTCIceCandidate } = this.wrtc
      await (this.pc as any).addIceCandidate(new RTCIceCandidate(candidate) as any)
    } catch (error) {
      // ICE candidate errors are often non-fatal
      console.warn(`[WebRTC:${this.label}] ICE candidate error:`, error)
    }
  }

  /** Send a JSON message on the data channel */
  sendDataChannelMessage(data: unknown): void {
    if (this.dataChannel?.readyState === 'open') {
      this.dataChannel.send(JSON.stringify(data))
    }
  }

  /** Check if the data channel is open */
  isDataChannelOpen(): boolean {
    return this.dataChannel?.readyState === 'open'
  }

  /** Close the peer connection and clean up */
  close(): void {
    if (this.dataChannel) {
      try { this.dataChannel.close() } catch {}
      this.dataChannel = null
    }
    if (this.pc) {
      try { (this.pc as any).close() } catch {}
      this.pc = null
    }
  }
}
