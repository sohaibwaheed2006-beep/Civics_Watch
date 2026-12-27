/** The camera, inside the page. Used by the first step of a new report. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, SwitchCamera, X } from 'lucide-react';

export interface CameraCaptureProps {
  onCapture: (file: File) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

const NO_CAMERA = 'This browser cannot use the camera here. Choose a photo from your device instead.';
const BLOCKED = 'The camera could not be opened. Allow camera access for this site, or choose a photo from your device.';

/** Live camera view with a shutter. The camera is released on unmount. */
export const CameraCapture: React.FC<CameraCaptureProps> = ({ onCapture, onClose, onError }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [starting, setStarting] = useState(true);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onErrorRef.current(NO_CAMERA);
      return;
    }
    let cancelled = false;
    setStarting(true);
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing }, audio: false })
      .then(async (stream) => {
        // Closed or flipped while the permission prompt was open.
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        if (!cancelled) setStarting(false);
      })
      .catch(() => {
        if (!cancelled) onErrorRef.current(BLOCKED);
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, [facing, stop]);

  // Copies the picture of this moment out of the video and makes a file of
  // it.
  const capture = () => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (blob) onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92
    );
  };

  const round =
    'flex h-12 w-12 items-center justify-center rounded-full bg-ink-950/70 text-white transition-colors hover:bg-ink-950';

  return (
    <div className="relative mx-auto aspect-[3/4] max-h-[70dvh] w-full max-w-xl overflow-hidden rounded-xl bg-ink-950 sm:aspect-[4/3]">
      <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
      {starting && (
        <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-sm font-medium text-white">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Opening the camera…
        </p>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-5">
        <button type="button" onClick={onClose} aria-label="Close camera" className={round}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={capture}
          disabled={starting}
          aria-label="Take the photo"
          className="h-[72px] w-[72px] rounded-full border-4 border-white bg-white/25 p-1.5 transition-transform active:scale-90 disabled:opacity-40"
        >
          <span className="block h-full w-full rounded-full bg-white" />
        </button>
        <button
          type="button"
          onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
          aria-label="Switch camera"
          className={round}
        >
          <SwitchCamera className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
