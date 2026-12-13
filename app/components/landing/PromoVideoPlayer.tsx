"use client";

import { useRef } from "react";
import { InteractiveTiltDeck } from "./LandingMotion";

interface PromoVideoPlayerProps {
  src?: string;
  poster?: string;
}

/**
 * Ambient looping showcase deck with central-axis hover response,
 * rounded framing, and pause-on-hover behavior without interactive controls.
 */
export function PromoVideoPlayer({
  src = "/tinat-promo.mp4",
  poster,
}: PromoVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    videoRef.current?.pause();
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const playPromise = videoRef.current?.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  };

  return (
    <div
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      className="w-full"
    >
      <InteractiveTiltDeck className="relative overflow-hidden rounded-xl border border-border bg-card p-1.5 transition-colors hover:border-emerald-500/35 sm:p-2">
        <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-white">
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            aria-label="Tinat platform walkthrough animation"
            className="pointer-events-none h-full w-full select-none object-contain bg-white"
          >
            Your browser does not support HTML5 video playback.
          </video>
        </div>
      </InteractiveTiltDeck>
    </div>
  );
}
