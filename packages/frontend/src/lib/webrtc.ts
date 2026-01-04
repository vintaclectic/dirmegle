// WebRTC configuration and utilities

export const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
]

export const RTC_CONFIG: RTCConfiguration = {
  iceServers: ICE_SERVERS,
  iceCandidatePoolSize: 10,
}

export const MEDIA_CONSTRAINTS = {
  video: {
    width: { min: 640, ideal: 1280, max: 1920 },
    height: { min: 480, ideal: 720, max: 1080 },
    facingMode: 'user',
    frameRate: { min: 15, ideal: 30, max: 60 },
  },
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    sampleRate: 48000,
  },
}

export interface MediaDeviceInfo {
  deviceId: string
  label: string
  kind: 'audioinput' | 'videoinput' | 'audiooutput'
}

// Get available media devices
export async function getMediaDevices(): Promise<{
  audioInputs: MediaDeviceInfo[]
  videoInputs: MediaDeviceInfo[]
  audioOutputs: MediaDeviceInfo[]
}> {
  try {
    // Request permission first to get device labels
    await navigator.mediaDevices.getUserMedia({ audio: true, video: true })
      .then(stream => stream.getTracks().forEach(track => track.stop()))

    const devices = await navigator.mediaDevices.enumerateDevices()

    return {
      audioInputs: devices
        .filter(d => d.kind === 'audioinput')
        .map(d => ({ deviceId: d.deviceId, label: d.label || 'Microphone', kind: d.kind })),
      videoInputs: devices
        .filter(d => d.kind === 'videoinput')
        .map(d => ({ deviceId: d.deviceId, label: d.label || 'Camera', kind: d.kind })),
      audioOutputs: devices
        .filter(d => d.kind === 'audiooutput')
        .map(d => ({ deviceId: d.deviceId, label: d.label || 'Speaker', kind: d.kind })),
    }
  } catch (error) {
    console.error('[WebRTC] Failed to enumerate devices:', error)
    return { audioInputs: [], videoInputs: [], audioOutputs: [] }
  }
}

// Check if browser supports WebRTC
export function isWebRTCSupported(): boolean {
  return !!(
    typeof navigator !== 'undefined' &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function' &&
    typeof window !== 'undefined' &&
    typeof window.RTCPeerConnection !== 'undefined'
  )
}

// Get user media with fallback constraints
export async function getUserMedia(
  constraints: MediaStreamConstraints = MEDIA_CONSTRAINTS
): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia(constraints)
  } catch (error) {
    console.warn('[WebRTC] Failed with ideal constraints, trying fallback')

    // Try with basic constraints
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      })
    } catch (fallbackError) {
      console.error('[WebRTC] Failed to get user media:', fallbackError)
      throw fallbackError
    }
  }
}

// Create a peer connection with proper configuration
export function createPeerConnection(
  onIceCandidate: (candidate: RTCIceCandidate) => void,
  onTrack: (event: RTCTrackEvent) => void,
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void
): RTCPeerConnection {
  const pc = new RTCPeerConnection(RTC_CONFIG)

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      onIceCandidate(event.candidate)
    }
  }

  pc.ontrack = onTrack

  if (onConnectionStateChange) {
    pc.onconnectionstatechange = () => {
      onConnectionStateChange(pc.connectionState)
    }
  }

  return pc
}

// Get audio level from media stream (for speaking detection)
export function createAudioAnalyzer(stream: MediaStream): {
  getLevel: () => number
  destroy: () => void
} {
  const audioContext = new AudioContext()
  const analyser = audioContext.createAnalyser()
  const source = audioContext.createMediaStreamSource(stream)

  source.connect(analyser)
  analyser.fftSize = 256

  const dataArray = new Uint8Array(analyser.frequencyBinCount)

  return {
    getLevel: () => {
      analyser.getByteFrequencyData(dataArray)
      const sum = dataArray.reduce((a, b) => a + b, 0)
      return sum / dataArray.length / 255
    },
    destroy: () => {
      source.disconnect()
      audioContext.close()
    },
  }
}

// Apply video constraints dynamically
export async function applyVideoConstraints(
  track: MediaStreamTrack,
  constraints: MediaTrackConstraints
): Promise<void> {
  try {
    await track.applyConstraints(constraints)
  } catch (error) {
    console.error('[WebRTC] Failed to apply constraints:', error)
  }
}

// Get connection quality metrics
export async function getConnectionStats(
  pc: RTCPeerConnection
): Promise<{
  bitrate: number
  packetLoss: number
  roundTripTime: number
  resolution: { width: number; height: number }
}> {
  const stats = await pc.getStats()
  let bitrate = 0
  let packetLoss = 0
  let roundTripTime = 0
  let resolution = { width: 0, height: 0 }

  stats.forEach((report) => {
    if (report.type === 'inbound-rtp' && report.kind === 'video') {
      if (report.bytesReceived && report.timestamp) {
        bitrate = (report.bytesReceived * 8) / 1000 // kbps
      }
      if (report.packetsLost && report.packetsReceived) {
        packetLoss = report.packetsLost / (report.packetsLost + report.packetsReceived)
      }
      if (report.frameWidth && report.frameHeight) {
        resolution = { width: report.frameWidth, height: report.frameHeight }
      }
    }

    if (report.type === 'candidate-pair' && report.state === 'succeeded') {
      if (report.currentRoundTripTime) {
        roundTripTime = report.currentRoundTripTime * 1000 // ms
      }
    }
  })

  return { bitrate, packetLoss, roundTripTime, resolution }
}

export default {
  ICE_SERVERS,
  RTC_CONFIG,
  MEDIA_CONSTRAINTS,
  getMediaDevices,
  isWebRTCSupported,
  getUserMedia,
  createPeerConnection,
  createAudioAnalyzer,
  applyVideoConstraints,
  getConnectionStats,
}
