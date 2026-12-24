"use client";

import { useState } from "react";
import { Crosshair, Loader2 } from "lucide-react";

export type GpsValue = { lat: number; lng: number; altitude: number | null; accuracy: number };

export function GpsCaptureField({
  value,
  accuracyThreshold,
  onChange,
}: {
  value?: GpsValue | null;
  accuracyThreshold?: number;
  onChange: (value: GpsValue) => void;
}) {
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");
  const [accuracy, setAccuracy] = useState(value?.accuracy ?? null);

  async function capture() {
    setError("");
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this device.");
      return;
    }
    setCapturing(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          altitude: position.coords.altitude,
          accuracy: position.coords.accuracy,
        };
        setAccuracy(next.accuracy);
        if (accuracyThreshold && next.accuracy > accuracyThreshold) {
          setError(`Accuracy is ${Math.round(next.accuracy)} m; required: under ${accuracyThreshold} m.`);
        } else {
          onChange(next);
        }
        setCapturing(false);
      },
      (positionError) => {
        setError(positionError.message || "Unable to capture location.");
        setCapturing(false);
      },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 }
    );
  }

  const thresholdPassed = accuracy !== null && (!accuracyThreshold || accuracy <= accuracyThreshold);

  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-foreground">GPS capture</p>
          {accuracy !== null && <p className={`text-xs ${thresholdPassed ? "text-emerald-700" : "text-amber-700"}`}>Accuracy: {Math.round(accuracy)} m{accuracyThreshold ? ` (limit ${accuracyThreshold} m)` : ""}</p>}
        </div>
        <button type="button" onClick={capture} disabled={capturing} className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-60">
          {capturing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5" />}
          {capturing ? "Capturing…" : "Capture GPS"}
        </button>
      </div>
      {value && <p className="font-mono text-[11px] text-muted-foreground">{value.lat.toFixed(6)}, {value.lng.toFixed(6)} · altitude {value.altitude == null ? "N/A" : `${Math.round(value.altitude)} m`}</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
