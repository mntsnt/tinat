"use client";

import React, { ReactNode, useEffect, useState, useRef, useCallback } from "react";
import { motion, useInView, type Variants } from "framer-motion";

const SMOOTH_EASE = [0.16, 1, 0.3, 1] as const;

interface FadeInProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: "up" | "down" | "left" | "right" | "none";
  distance?: number;
  duration?: number;
  once?: boolean;
}

export function FadeIn({
  children,
  className = "",
  delay = 0,
  direction = "up",
  distance = 28,
  duration = 0.65,
  once = true,
}: FadeInProps) {
  const getInitialPosition = () => {
    switch (direction) {
      case "up":
        return { opacity: 0, y: distance };
      case "down":
        return { opacity: 0, y: -distance };
      case "left":
        return { opacity: 0, x: distance };
      case "right":
        return { opacity: 0, x: -distance };
      case "none":
        return { opacity: 0 };
    }
  };

  return (
    <motion.div
      initial={getInitialPosition()}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once, margin: "-50px" }}
      transition={{
        duration,
        delay,
        ease: SMOOTH_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerContainerProps {
  children: ReactNode;
  className?: string;
  stagger?: number;
  delay?: number;
  once?: boolean;
}

export function StaggerContainer({
  children,
  className = "",
  stagger = 0.08,
  delay = 0,
  once = true,
}: StaggerContainerProps) {
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: stagger,
        delayChildren: delay,
      },
    },
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      whileInView="show"
      viewport={{ once, margin: "-50px" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
  distance?: number;
  duration?: number;
}

export function StaggerItem({
  children,
  className = "",
  distance = 24,
  duration = 0.55,
}: StaggerItemProps) {
  const itemVariants: Variants = {
    hidden: { opacity: 0, y: distance },
    show: {
      opacity: 1,
      y: 0,
      transition: {
        duration,
        ease: SMOOTH_EASE,
      },
    },
  };

  return (
    <motion.div variants={itemVariants} className={className}>
      {children}
    </motion.div>
  );
}

interface FloatingCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

export function FloatingCard({
  children,
  className = "",
  delay = 0.2,
}: FloatingCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 32, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.8,
        delay,
        ease: SMOOTH_EASE,
      }}
      className={className}
    >
      <motion.div
        animate={{ y: [0, -6, 0] }}
        transition={{
          duration: 5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

interface HoverScaleProps {
  children: ReactNode;
  className?: string;
}

export function HoverScale({ children, className = "" }: HoverScaleProps) {
  return (
    <motion.div
      whileHover={{ y: -4, transition: { duration: 0.2, ease: "easeOut" } }}
      whileTap={{ scale: 0.99 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface AnimatedNumberProps {
  value: number;
  fallback?: string;
  duration?: number;
}

export function AnimatedNumber({
  value,
  fallback = "—",
  duration = 1.4,
}: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-40px" });
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    if (!isInView || typeof value !== "number" || isNaN(value)) return;

    const start = 0;
    const end = value;
    if (end === 0) {
      setDisplayValue(0);
      return;
    }

    const startTime = performance.now();
    const durationMs = duration * 1000;

    const step = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      // Ease out cubic
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      const current = Math.floor(start + (end - start) * easeProgress);
      setDisplayValue(current);

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        setDisplayValue(end);
      }
    };

    requestAnimationFrame(step);
  }, [isInView, value, duration]);

  if (typeof value !== "number" || isNaN(value)) {
    return <span>{fallback}</span>;
  }

  return (
    <span ref={ref} className="tabular-nums">
      {displayValue.toLocaleString()}
    </span>
  );
}

interface InteractiveTiltDeckProps {
  children: ReactNode;
  className?: string;
}

const DEFAULT_DECK_TRANSFORM =
  "perspective(1200px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)";
const DEFAULT_DECK_SHADOW =
  "0 10px 25px -8px rgba(0, 0, 0, 0.08), 0 4px 10px -4px rgba(0, 0, 0, 0.04)";

/**
 * Tilts a wide showcase deck smoothly around its central axis on pointer hover,
 * accompanied by a subtle reactive sheen and directional elevation shadow.
 */
export function InteractiveTiltDeck({ children, className = "" }: InteractiveTiltDeckProps) {
  const deckRef = useRef<HTMLDivElement>(null);
  const rafId = useRef<number | null>(null);

  const [tiltStyle, setTiltStyle] = useState<React.CSSProperties>({
    transform: DEFAULT_DECK_TRANSFORM,
    transformOrigin: "center center",
    transition:
      "transform 0.55s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.55s cubic-bezier(0.16, 1, 0.3, 1)",
    boxShadow: DEFAULT_DECK_SHADOW,
  });

  const [sheenStyle, setSheenStyle] = useState<React.CSSProperties>({
    opacity: 0,
    background: "none",
    transition: "opacity 0.45s ease-out",
  });

  useEffect(() => {
    return () => {
      if (rafId.current !== null) cancelAnimationFrame(rafId.current);
    };
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!deckRef.current) return;
    if (
      typeof window !== "undefined" &&
      (!window.matchMedia("(hover: hover)").matches ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) {
      return;
    }

    const rect = deckRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Normalized -0.5 to +0.5 around central axes
    const normX = mouseX / rect.width - 0.5;
    const normY = mouseY / rect.height - 0.5;

    const rotX = -normY * 6;
    const rotY = normX * 7;

    const glareX = (mouseX / rect.width) * 100;
    const glareY = (mouseY / rect.height) * 100;

    const shadowX = -normX * 22;
    const shadowY = 14 - normY * 14;

    if (rafId.current !== null) cancelAnimationFrame(rafId.current);

    rafId.current = requestAnimationFrame(() => {
      setTiltStyle({
        transform: `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale3d(1.01, 1.01, 1.01)`,
        transformOrigin: "center center",
        transition: "transform 0.1s ease-out, box-shadow 0.1s ease-out",
        boxShadow: `${shadowX.toFixed(1)}px ${shadowY.toFixed(1)}px 38px -10px rgba(6, 78, 59, 0.18), 0 8px 18px -6px rgba(0, 0, 0, 0.08)`,
      });

      setSheenStyle({
        opacity: 1,
        background: `radial-gradient(circle 420px at ${glareX.toFixed(1)}% ${glareY.toFixed(1)}%, rgba(16, 185, 129, 0.08), rgba(255, 255, 255, 0.06) 45%, transparent 75%)`,
        transition: "opacity 0.2s ease-out",
      });
    });
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (rafId.current !== null) cancelAnimationFrame(rafId.current);

    setTiltStyle({
      transform: DEFAULT_DECK_TRANSFORM,
      transformOrigin: "center center",
      transition:
        "transform 0.6s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.6s cubic-bezier(0.16, 1, 0.3, 1)",
      boxShadow: DEFAULT_DECK_SHADOW,
    });

    setSheenStyle({
      opacity: 0,
      transition: "opacity 0.5s ease-out",
    });
  }, []);

  return (
    <div
      ref={deckRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        ...tiltStyle,
        willChange: "transform, box-shadow",
      }}
      className={className}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20"
        style={sheenStyle}
      />
      {children}
    </div>
  );
}
