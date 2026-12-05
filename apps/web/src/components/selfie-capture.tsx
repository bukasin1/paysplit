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
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } }));
    } catch {
      setCameraError('We could not open your camera. Allow camera access, or upload a clear photo of your face instead.');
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
      <div className="mx-auto flex aspect-[4/3] w-full max-w-sm items-center justify-center overflow-hidden rounded-2xl bg-gray-900">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Your selfie" className="h-full w-full object-cover" />
        ) : stream ? (
          <video ref={video} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        ) : (
          <div className="px-6 text-center text-sm text-gray-400">
            <Camera className="mx-auto mb-2 size-8" />
            Face the camera in good light, with nothing covering your face.
          </div>
        )}
      </div>
      {cameraError && <p className="text-center text-sm text-orange-700">{cameraError}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {stream ? (
          <Button onClick={capture}>
            <Camera className="size-4" /> Take photo
          </Button>
        ) : (
          <Button variant={value ? 'outline' : 'primary'} onClick={start}>
            {value ? <RefreshCw className="size-4" /> : <Camera className="size-4" />}
            {value ? 'Retake' : 'Open camera'}
          </Button>
        )}
        <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-gray-300 bg-white px-5 text-sm font-medium text-gray-800 hover:bg-gray-50">
          <Upload className="size-4" /> Upload photo
          <input type="file" accept="image/*" capture="user" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
        </label>
      </div>
    </div>
  );
}
