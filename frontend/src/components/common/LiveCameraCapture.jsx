import React, { useState, useRef, useEffect } from 'react';
import { Camera, CheckCircle2, MapPin, RefreshCw, VideoOff } from 'lucide-react';
import { DEMO_MODE, getLocation } from '../../services/api';
import { formatDateTime } from '../../utils/geoAndFormat';

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));

// Prints the geotag on the preview. The server prints it again on the saved photo.
function drawGeoTag(canvas, title, { latitude, longitude }) {
  const ctx = canvas.getContext('2d');
  const size = Math.max(12, Math.round(canvas.width / 38));
  const bar = Math.round(size * 4.2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.fillRect(0, canvas.height - bar, canvas.width, bar);
  const lines = [title, `Lat ${latitude.toFixed(6)}, Long ${longitude.toFixed(6)}`, formatDateTime(new Date().toISOString())];
  lines.forEach((line, i) => {
    ctx.fillStyle = i ? '#FFFFFF' : '#FBBF24';
    ctx.font = `${i ? 'normal' : 'bold'} ${size}px sans-serif`;
    ctx.fillText(line, size, canvas.height - bar + size * (1.3 + i * 1.2));
  });
}

// value / onCapture use: { url, blob, latitude, longitude }
export default function LiveCameraCapture({ label, title, value, onCapture, demoCoords }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const locationRef = useRef(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [ready, setReady] = useState(false); // true when the camera picture is visible
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOn(false);
    setReady(false);
  };
  useEffect(() => stopCamera, []);
  useEffect(() => {
    if (cameraOn && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraOn]);

  const startCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('The camera works only on https:// or localhost.');
      return;
    }
    // Start finding the location early, so taking the photo is quick
    locationRef.current = getLocation();
    locationRef.current.catch(() => {});
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      setCameraOn(true);
    } catch {
      setError('Cannot open the camera. Allow camera access and try again.');
    }
  };

  const finish = async (canvas, place) => {
    const blob = await toBlob(canvas);
    drawGeoTag(canvas, title, place);
    onCapture({ url: canvas.toDataURL('image/jpeg', 0.8), blob, ...place });
  };

  const takePhoto = async () => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    setBusy(true);
    setError('');
    try {
      const place = await locationRef.current.catch(() => getLocation());
      await finish(canvas, place);
      stopCamera();
    } catch (err) {
      setError(err.message); // no location means no photo, because it cannot be geotagged
    } finally {
      setBusy(false);
    }
  };

  const takeDemoPhoto = () => {
    stopCamera();
    setError('');
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#5B7F95';
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DEMO PHOTO', 320, 220);
    ctx.textAlign = 'left';
    return finish(canvas, { latitude: demoCoords[0], longitude: demoCoords[1] });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-slate-700">{label} *</span>
        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-naam-green">
          <MapPin className="h-3 w-3" />
          Geotagged
        </span>
      </div>

      {cameraOn && (
        <div className="overflow-hidden rounded-xl border-2 border-naam-green bg-slate-950">
          <video ref={videoRef} onLoadedData={() => setReady(true)} autoPlay playsInline muted className="h-52 w-full object-cover" />
          <div className="flex items-center justify-between gap-2 bg-slate-900 p-2">
            <button type="button" onClick={stopCamera} className="rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20">
              Cancel
            </button>
            <button type="button" onClick={takePhoto} disabled={busy || !ready}
              className="inline-flex items-center gap-1.5 rounded-lg bg-naam-green px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-naam-green-dark disabled:opacity-60">
              <Camera className="h-3.5 w-3.5" />
              <span>{!ready ? 'Starting camera...' : busy ? 'Getting location...' : 'Take Photo'}</span>
            </button>
          </div>
        </div>
      )}

      {!cameraOn && value && (
        <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50/40 p-1.5">
          <img src={value.url} alt={label} className="w-full rounded-lg" />
          <div className="mt-1.5 flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-naam-green">
              <CheckCircle2 className="h-3 w-3" />
              Location and time added
            </span>
            <button type="button" onClick={startCamera} className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 hover:text-naam-green">
              <RefreshCw className="h-3 w-3" />
              Retake
            </button>
          </div>
        </div>
      )}

      {!cameraOn && !value && (
        <div className={`grid gap-2 ${DEMO_MODE ? 'grid-cols-2' : ''}`}>
          <button type="button" onClick={startCamera} className="btn-primary py-2 text-[11px]">
            <Camera className="h-3.5 w-3.5" />
            <span>Open Camera</span>
          </button>
          {DEMO_MODE && (
            <button type="button" onClick={takeDemoPhoto} className="btn-secondary py-2 text-[11px]" title="For testing without a camera">
              Demo Photo
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-800">
          <VideoOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
