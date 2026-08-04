import { useEffect, useRef, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Camera, CameraOff, Mic, MicOff, AlertTriangle, CheckCircle2, RefreshCw, ChevronDown } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

export type PermissionStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'error'

export interface MediaPermissionPromptProps {
  isOpen: boolean
  onClose: () => void
  onPermissionGranted: (stream: MediaStream) => void
  onContinueWithout: () => void
}

export function MediaPermissionPrompt({
  isOpen,
  onClose,
  onPermissionGranted,
  onContinueWithout,
}: MediaPermissionPromptProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus>('idle')
  const [hasCamera, setHasCamera] = useState(false)
  const [hasMic, setHasMic] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Device selection state
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([])
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedAudioDevice, setSelectedAudioDevice] = useState<string>('')
  const [selectedVideoDevice, setSelectedVideoDevice] = useState<string>('')

  // Stop and clean up the preview stream
  const stopPreviewStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  // Enumerate available devices
  const enumerateDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const audioDev = devices.filter(d => d.kind === 'audioinput' && d.deviceId)
      const videoDev = devices.filter(d => d.kind === 'videoinput' && d.deviceId)
      setAudioDevices(audioDev)
      setVideoDevices(videoDev)

      // Auto-select current device from active tracks
      if (streamRef.current) {
        const audioTrack = streamRef.current.getAudioTracks()[0]
        const videoTrack = streamRef.current.getVideoTracks()[0]
        if (audioTrack) {
          const settings = audioTrack.getSettings()
          if (settings.deviceId) setSelectedAudioDevice(settings.deviceId)
        }
        if (videoTrack) {
          const settings = videoTrack.getSettings()
          if (settings.deviceId) setSelectedVideoDevice(settings.deviceId)
        }
      }
    } catch {
      // Device enumeration may fail before permissions
    }
  }, [])

  // Request camera and mic permissions with optional device constraints
  const requestPermissions = useCallback(async (audioDeviceId?: string, videoDeviceId?: string) => {
    setPermissionStatus('requesting')
    setErrorMessage(null)

    try {
      // Stop any existing stream before re-acquiring
      stopPreviewStream()

      const constraints: MediaStreamConstraints = {
        video: {
          ...(videoDeviceId ? { deviceId: { exact: videoDeviceId } } : {}),
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
          facingMode: videoDeviceId ? undefined : 'user',
        },
        audio: {
          ...(audioDeviceId ? { deviceId: { exact: audioDeviceId } } : {}),
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints)

      streamRef.current = stream

      const videoTracks = stream.getVideoTracks()
      const audioTracks = stream.getAudioTracks()

      setHasCamera(videoTracks.length > 0)
      setHasMic(audioTracks.length > 0)
      setPermissionStatus('granted')

      // Show preview
      if (videoRef.current && videoTracks.length > 0) {
        videoRef.current.srcObject = stream
        videoRef.current.play().catch(() => {})
      }

      // Enumerate devices now that we have permission
      await enumerateDevices()
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Unknown error')
      console.error('[MediaPermission] Error:', error)

      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setPermissionStatus('denied')
        setErrorMessage(
          'Camera and microphone access was denied. You can still join matches in receive-only mode, or update permissions in your browser settings.'
        )
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        setPermissionStatus('error')
        setErrorMessage(
          'No camera or microphone found. Please connect a device and try again, or continue in receive-only mode.'
        )
      } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        setPermissionStatus('error')
        setErrorMessage(
          'Your camera or microphone is already in use by another application. Please close it and try again.'
        )
      } else {
        setPermissionStatus('error')
        setErrorMessage(`Could not access camera/microphone: ${error.message}`)
      }
    }
  }, [stopPreviewStream, enumerateDevices])

  // Switch audio device
  const handleSwitchAudio = useCallback(async (deviceId: string) => {
    setSelectedAudioDevice(deviceId)
    await requestPermissions(deviceId, selectedVideoDevice || undefined)
  }, [requestPermissions, selectedVideoDevice])

  // Switch video device
  const handleSwitchVideo = useCallback(async (deviceId: string) => {
    setSelectedVideoDevice(deviceId)
    await requestPermissions(selectedAudioDevice || undefined, deviceId)
  }, [requestPermissions, selectedAudioDevice])

  // Auto-request permissions when modal opens
  useEffect(() => {
    if (isOpen && permissionStatus === 'idle') {
      requestPermissions()
    }
  }, [isOpen, permissionStatus, requestPermissions])

  // Wire stream to the video element AFTER it renders
  // (the <video> is conditionally rendered so ref isn't available during requestPermissions)
  useEffect(() => {
    if (permissionStatus === 'granted' && hasCamera && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [permissionStatus, hasCamera])

  // Clean up when modal closes without proceeding
  useEffect(() => {
    if (!isOpen && permissionStatus !== 'idle') {
      // Reset status for next open, but DON'T stop stream if user is proceeding
      setPermissionStatus('idle')
      setErrorMessage(null)
    }
  }, [isOpen])

  // Proceed with media — pass the live stream to the caller, DON'T stop it
  const handleProceedWithMedia = useCallback(() => {
    if (streamRef.current) {
      // Pass the live stream to the match — it will be reused by useWebRTC
      onPermissionGranted(streamRef.current)
      streamRef.current = null // Transfer ownership, don't stop
      if (videoRef.current) videoRef.current.srcObject = null
    } else {
      onPermissionGranted(null as any)
    }
  }, [onPermissionGranted])

  const handleContinueWithout = useCallback(() => {
    stopPreviewStream()
    onContinueWithout()
  }, [stopPreviewStream, onContinueWithout])

  const handleClose = useCallback(() => {
    stopPreviewStream()
    setPermissionStatus('idle')
    onClose()
  }, [stopPreviewStream, onClose])

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Camera & Microphone"
      size="md"
      closeOnOverlayClick={false}
    >
      <div className="space-y-5">
        {/* Camera preview area */}
        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-dark-800 border border-dark-700">
          {permissionStatus === 'granted' && hasCamera ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform scale-x-[-1]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center">
              {permissionStatus === 'requesting' ? (
                <>
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                    className="mb-3"
                  >
                    <RefreshCw size={32} className="text-primary-400" />
                  </motion.div>
                  <p className="text-dark-300 text-sm">Requesting camera access...</p>
                  <p className="text-dark-500 text-xs mt-1">Check your browser for a permission prompt</p>
                </>
              ) : permissionStatus === 'denied' ? (
                <>
                  <CameraOff size={40} className="text-rose-400 mb-3" />
                  <p className="text-dark-300 text-sm">Camera access denied</p>
                </>
              ) : permissionStatus === 'error' ? (
                <>
                  <AlertTriangle size={40} className="text-amber-400 mb-3" />
                  <p className="text-dark-300 text-sm">Camera unavailable</p>
                </>
              ) : (
                <>
                  <Camera size={40} className="text-dark-500 mb-3" />
                  <p className="text-dark-400 text-sm">Camera preview will appear here</p>
                </>
              )}
            </div>
          )}

          {/* Status badges overlay */}
          {permissionStatus === 'granted' && (
            <div className="absolute bottom-3 left-3 flex items-center gap-2">
              <div className={cn(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur-sm',
                hasCamera
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
              )}>
                {hasCamera ? <Camera size={12} /> : <CameraOff size={12} />}
                {hasCamera ? 'Camera ready' : 'No camera'}
              </div>
              <div className={cn(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur-sm',
                hasMic
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
              )}>
                {hasMic ? <Mic size={12} /> : <MicOff size={12} />}
                {hasMic ? 'Mic ready' : 'No mic'}
              </div>
            </div>
          )}
        </div>

        {/* Device selectors — shown after permissions granted */}
        {permissionStatus === 'granted' && (
          <div className="space-y-3">
            {/* Camera selector */}
            {videoDevices.length > 1 && (
              <div className="p-3 rounded-xl bg-dark-800/50">
                <label className="text-xs text-dark-400 mb-1.5 block">Camera</label>
                <div className="relative">
                  <select
                    value={selectedVideoDevice}
                    onChange={(e) => handleSwitchVideo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-dark-700 border border-dark-600 text-sm text-white focus:outline-none focus:border-primary-500 transition-colors appearance-none cursor-pointer pr-8"
                  >
                    {videoDevices.map((device, i) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `Camera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400 pointer-events-none" />
                </div>
              </div>
            )}

            {/* Microphone selector */}
            {audioDevices.length > 1 && (
              <div className="p-3 rounded-xl bg-dark-800/50">
                <label className="text-xs text-dark-400 mb-1.5 block">Microphone</label>
                <div className="relative">
                  <select
                    value={selectedAudioDevice}
                    onChange={(e) => handleSwitchAudio(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-dark-700 border border-dark-600 text-sm text-white focus:outline-none focus:border-primary-500 transition-colors appearance-none cursor-pointer pr-8"
                  >
                    {audioDevices.map((device, i) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `Microphone ${i + 1}`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400 pointer-events-none" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Error message */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-sm"
            >
              {errorMessage}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Success state */}
        {permissionStatus === 'granted' && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2"
          >
            <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
            <span className="text-emerald-300 text-sm">
              Your camera and microphone are ready. You can start matching now.
            </span>
          </motion.div>
        )}

        {/* Action buttons */}
        <div className="flex gap-3 pt-2">
          {permissionStatus === 'granted' ? (
            <Button
              variant="primary"
              fullWidth
              onClick={handleProceedWithMedia}
              className="bg-gradient-to-r from-gold-500 to-gold-400 text-dark-950 font-bold hover:from-gold-400 hover:to-gold-300"
            >
              Start Matching
            </Button>
          ) : permissionStatus === 'denied' || permissionStatus === 'error' ? (
            <>
              <Button
                variant="ghost"
                fullWidth
                onClick={() => requestPermissions()}
                leftIcon={<RefreshCw size={16} />}
              >
                Try Again
              </Button>
              <Button
                variant="primary"
                fullWidth
                onClick={handleContinueWithout}
              >
                Continue Without Camera
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              fullWidth
              onClick={handleClose}
            >
              Cancel
            </Button>
          )}
        </div>

        {/* Info text */}
        <p className="text-center text-dark-500 text-xs">
          Your camera and microphone are only active during matches.
          You can toggle them at any time during a call.
        </p>
      </div>
    </Modal>
  )
}

export default MediaPermissionPrompt
