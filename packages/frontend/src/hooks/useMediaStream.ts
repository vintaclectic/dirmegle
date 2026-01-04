import { useState, useCallback, useEffect, useRef } from 'react'

export interface MediaStreamOptions {
  video?: boolean | MediaTrackConstraints
  audio?: boolean | MediaTrackConstraints
}

export interface UseMediaStreamReturn {
  stream: MediaStream | null
  error: Error | null
  isLoading: boolean
  hasVideo: boolean
  hasAudio: boolean
  videoEnabled: boolean
  audioEnabled: boolean
  startStream: (options?: MediaStreamOptions) => Promise<MediaStream | null>
  stopStream: () => void
  toggleVideo: () => void
  toggleAudio: () => void
  switchCamera: () => Promise<void>
  getDevices: () => Promise<{ video: MediaDeviceInfo[]; audio: MediaDeviceInfo[] }>
}

const defaultOptions: MediaStreamOptions = {
  video: {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    facingMode: 'user',
  },
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
}

export function useMediaStream(): UseMediaStreamReturn {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [videoEnabled, setVideoEnabled] = useState(false)
  const [audioEnabled, setAudioEnabled] = useState(false)
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user')

  const streamRef = useRef<MediaStream | null>(null)

  const hasVideo = stream?.getVideoTracks().length ? stream.getVideoTracks().length > 0 : false
  const hasAudio = stream?.getAudioTracks().length ? stream.getAudioTracks().length > 0 : false

  const startStream = useCallback(
    async (options: MediaStreamOptions = defaultOptions): Promise<MediaStream | null> => {
      setIsLoading(true)
      setError(null)

      try {
        // Stop existing stream
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop())
        }

        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: options.video,
          audio: options.audio,
        })

        streamRef.current = mediaStream
        setStream(mediaStream)
        setVideoEnabled(mediaStream.getVideoTracks().some((t) => t.enabled))
        setAudioEnabled(mediaStream.getAudioTracks().some((t) => t.enabled))
        setIsLoading(false)

        return mediaStream
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to access media devices')
        setError(error)
        setIsLoading(false)
        console.error('[MediaStream] Error:', error)
        return null
      }
    },
    []
  )

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setStream(null)
      setVideoEnabled(false)
      setAudioEnabled(false)
    }
  }, [])

  const toggleVideo = useCallback(() => {
    if (streamRef.current) {
      const videoTracks = streamRef.current.getVideoTracks()
      videoTracks.forEach((track) => {
        track.enabled = !track.enabled
      })
      setVideoEnabled((prev) => !prev)
    }
  }, [])

  const toggleAudio = useCallback(() => {
    if (streamRef.current) {
      const audioTracks = streamRef.current.getAudioTracks()
      audioTracks.forEach((track) => {
        track.enabled = !track.enabled
      })
      setAudioEnabled((prev) => !prev)
    }
  }, [])

  const switchCamera = useCallback(async () => {
    const newFacingMode = facingMode === 'user' ? 'environment' : 'user'
    setFacingMode(newFacingMode)

    const videoConstraints = typeof defaultOptions.video === 'object' ? defaultOptions.video : {}
    await startStream({
      video: {
        ...videoConstraints,
        facingMode: newFacingMode,
      },
      audio: defaultOptions.audio,
    })
  }, [facingMode, startStream])

  const getDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      return {
        video: devices.filter((d) => d.kind === 'videoinput'),
        audio: devices.filter((d) => d.kind === 'audioinput'),
      }
    } catch (err) {
      console.error('[MediaStream] Failed to enumerate devices:', err)
      return { video: [], audio: [] }
    }
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

  return {
    stream,
    error,
    isLoading,
    hasVideo,
    hasAudio,
    videoEnabled,
    audioEnabled,
    startStream,
    stopStream,
    toggleVideo,
    toggleAudio,
    switchCamera,
    getDevices,
  }
}

export default useMediaStream
