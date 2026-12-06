'use client';

import { Camera, RefreshCw, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';

/** Captures a JPEG selfie (as a data URL) from the camera, with a file upload fallback. */
export function SelfieCapture({ value, onChange }: { value: string | null; onChange: (image: string | null) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream;
  }, [stream]);

  async function start() {
    setCameraError(null);
    onChange(null);
    try {
      setStream(
        await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: 640, height: 480 },
        }),
      );
    } catch {
      setCameraError(
        'We could not open your camera. Allow camera access, or upload a clear photo of your face instead.',
      );
    }
  }

  function capture() {
    const el = video.current;
    if (!el) return;
    const canvas = document.createElement('canvas');
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext('2d')?.drawImage(el, 0, 0);
    onChange(canvas.toDataURL('image/jpeg', 0.85));
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  }

  function upload(file: File | undefined) {
    if (!file) return;
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 960 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = image.width * scale;
      canvas.height = image.height * scale;
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      onChange(canvas.toDataURL('image/jpeg', 0.85));
      URL.revokeObjectURL(image.src);
    };
    image.src = URL.createObjectURL(file);
  }

  return (
    <div className="space-y-4">
      <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-[20px] bg-[#f2f4f7] sm:aspect-[704/329]">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Your selfie" className="h-full w-full object-cover" />
        ) : stream ? (
          <video ref={video} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        ) : (
          <div className="px-6 text-center text-sm text-[#475466]">
            <Camera className="mx-auto mb-2 size-8 text-[#98a2b3]" />
            Face the camera in good light, with nothing covering your face.
          </div>
        )}
        {(stream || value) && (
          <span
            aria-hidden
            className={`pointer-events-none absolute aspect-[3/4] h-4/5 rounded-[50%] border-4 ${value ? 'border-success' : 'border-white/90'}`}
          />
        )}
      </div>
      <p className="text-center text-sm text-[#475466]">
        {stream
          ? 'Position your face inside the oval, then take the shot.'
          : value
            ? 'Looks good? Submit it below, or retake.'
            : ''}
      </p>
      {cameraError && <p className="text-center text-sm text-orange-700">{cameraError}</p>}
      <div className="flex flex-col items-center gap-3">
        {stream ? (
          <Button className="h-15 w-full text-base" onClick={capture}>
            <Camera className="size-5" /> Take shot
          </Button>
        ) : (
          <Button variant={value ? 'outline' : 'primary'} className="h-15 w-full text-base" onClick={start}>
            {value ? <RefreshCw className="size-5" /> : <Camera className="size-5" />}
            {value ? 'Retake' : 'Open camera'}
          </Button>
        )}
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-brand-600 hover:underline">
          <Upload className="size-4" /> Camera not working? Upload a photo
          <input
            type="file"
            accept="image/*"
            capture="user"
            className="sr-only"
            onChange={(e) => upload(e.target.files?.[0])}
          />
        </label>
      </div>
    </div>
  );
}
