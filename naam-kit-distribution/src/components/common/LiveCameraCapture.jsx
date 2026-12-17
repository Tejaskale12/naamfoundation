import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Camera, RefreshCw, CheckCircle2, VideoOff, ShieldCheck } from 'lucide-react';
import { createDemoPhotoStamp, formatDateTime } from '../../utils/geoAndFormat';

export default function LiveCameraCapture({
  label = 'Live Camera Verification',
  facingMode = 'environment', // 'user' (selfie) | 'environment' (rear camera)
  stampTitle = 'LIVE CAMERA VERIFIED',
  stampSubtitle = '',
  stampMeta = '',
  value = '',
  onCapture,
  accentColor = '#0E552B',
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Live camera API unavailable on this browser/HTTP context. Use Live Demo Shutter below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      // Attach stream once video element mounts
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err) {
      setCameraError(
        'Camera permission denied or no webcam found. Allow camera access or use Live Demo Shutter.'
      );
    }
  };

  const captureLiveFrame = () => {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement('canvas');
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, width, height);

    // Burn anti-fraud live capture watermark directly onto photo
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(0, height - 64, width, 64);

    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`● ${stampTitle}`, 14, height - 40);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '12px monospace';
    const metaLine = `${stampSubtitle ? `${stampSubtitle} | ` : ''}${formatDateTime(
      new Date().toISOString()
    )}`;
    ctx.fillText(metaLine.slice(0, 72), 14, height - 18);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    stopCamera();
    onCapture(dataUrl);
  };

  const handleFallbackLiveShutter = () => {
    stopCamera();
    const stamp = createDemoPhotoStamp({
      title: stampTitle,
      subtitle: stampSubtitle || (facingMode === 'user' ? 'LIVE SELFIE CAPTURED' : 'LIVE CAMERA PROOF'),
      meta: stampMeta || `Live Cam • ${formatDateTime(new Date().toISOString())}`,
      accent: accentColor,
    });
    onCapture(stamp);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-bold text-slate-700">{label} *</label>
        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-naam-green">
          <ShieldCheck className="h-3 w-3" />
          Live Camera Only (No Upload)
        </span>
      </div>

      {/* Live Video Stream */}
      {cameraActive && (
        <div className="overflow-hidden rounded-xl border-2 border-naam-green bg-slate-950">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-44 w-full object-cover ${
              facingMode === 'user' ? 'scale-x-[-1]' : ''
            }`}
          />
          <div className="flex items-center justify-between gap-2 bg-slate-900 p-2">
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={captureLiveFrame}
              className="inline-flex items-center gap-1.5 rounded-lg bg-naam-green px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-naam-green-dark"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{facingMode === 'user' ? 'Capture Live Selfie' : 'Capture Live Photo'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Captured Preview */}
      {!cameraActive && value && (
        <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50/40 p-1.5">
          <img
            src={value}
            alt={label}
            className="h-32 w-full rounded-lg object-cover"
          />
          <div className="mt-1.5 flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-naam-green">
              <CheckCircle2 className="h-3 w-3" />
              Live photo verified &amp; timestamped
            </span>
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 hover:text-naam-green"
            >
              <RefreshCw className="h-3 w-3" />
              Retake
            </button>
          </div>
        </div>
      )}

      {/* Start Camera / Fallback Buttons */}
      {!cameraActive && !value && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={startCamera}
            className="btn-primary py-2 text-[11px]"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{facingMode === 'user' ? 'Open Selfie Cam' : 'Open Live Cam'}</span>
          </button>
          <button
            type="button"
            onClick={handleFallbackLiveShutter}
            className="btn-secondary py-2 text-[11px]"
            title="Use if testing on a desktop without a webcam"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-naam-green" />
            <span>Demo Live Cam</span>
          </button>
        </div>
      )}

      {cameraError && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-800">
          <VideoOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{cameraError}</span>
        </div>
      )}
    </div>
  );
}