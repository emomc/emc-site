"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

type Particle = {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  phase: number;
  size: number;
  accent: boolean;
};

type MotionState = {
  progress: number;
  scanX: number;
};

function randomFrom(seed: number) {
  let value = seed;

  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

export default function ParticleWordmark() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useGSAP(() => {
    const canvasElement = canvasRef.current;
    if (!canvasElement || !canvasElement.parentElement) return;

    const canvas: HTMLCanvasElement = canvasElement;
    const root: HTMLElement = canvasElement.parentElement;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return;
    const drawingContext: CanvasRenderingContext2D = context;

    const motion: MotionState = { progress: 0, scanX: -1 };
    const pointer = { x: -1000, y: -1000, active: false };
    const media = gsap.matchMedia();
    let particles: Particle[] = [];
    let reducedMotion = false;
    let bounds = { left: 0, right: 0, top: 0, bottom: 0 };
    let width = 0;
    let height = 0;
    let active = true;

    function draw(time: number) {
      drawingContext.clearRect(0, 0, width, height);

      const progress = motion.progress;
      const easedProgress = 1 - (1 - progress) ** 3;
      const scatter = 1 - easedProgress;
      const elapsed = time;
      const repelRadius = 112;

      if (motion.scanX >= 0 && progress === 1) {
        drawingContext.beginPath();
        drawingContext.moveTo(motion.scanX, bounds.top - 18);
        drawingContext.lineTo(motion.scanX, bounds.bottom + 18);
        drawingContext.strokeStyle = "rgba(220, 112, 81, 0.12)";
        drawingContext.lineWidth = 1;
        drawingContext.stroke();
      }

      for (let index = 0; index < particles.length; index += 1) {
        const particle = particles[index];
        const curl = Math.sin(scatter * Math.PI * 2 + particle.phase) * scatter * 30;
        let x = particle.fromX + (particle.x - particle.fromX) * easedProgress + curl;
        let y = particle.fromY + (particle.y - particle.fromY) * easedProgress
          + Math.cos(scatter * Math.PI * 2 + particle.phase) * scatter * 22;

        if (progress === 1) {
          x += Math.sin(elapsed * 0.9 + particle.phase) * 0.7;
          y += Math.cos(elapsed * 0.8 + particle.phase * 1.4) * 0.7;
        }

        if (pointer.active && progress === 1) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distance = Math.hypot(dx, dy);

          if (distance > 0 && distance < repelRadius) {
            const force = (1 - distance / repelRadius) ** 2 * 18;
            x += (dx / distance) * force;
            y += (dy / distance) * force;
          }
        }

        const isScanned = Math.abs(x - motion.scanX) < 12 && progress === 1;
        drawingContext.fillStyle = particle.accent || isScanned ? "#dc7051" : "#242829";
        drawingContext.fillRect(x, y, particle.size, particle.size);
      }
    }

    function resize() {
      if (!active) return;

      const rect = root.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      drawingContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const source = document.createElement("canvas");
      source.width = Math.ceil(width);
      source.height = Math.ceil(height);
      const sourceContext = source.getContext("2d", { willReadFrequently: true });

      if (!sourceContext) return;

      const fontFamily = getComputedStyle(root).fontFamily || "sans-serif";
      sourceContext.font = `800 100px ${fontFamily}`;
      const reference = sourceContext.measureText("EMC");
      const referenceWidth = reference.width || 230;
      const referenceHeight = (reference.actualBoundingBoxAscent || 75)
        + (reference.actualBoundingBoxDescent || 2);
      const fontSize = Math.min(
        (width * 0.9 * 100) / referenceWidth,
        (height * 0.66 * 100) / referenceHeight,
      );

      sourceContext.font = `800 ${fontSize}px ${fontFamily}`;
      sourceContext.textAlign = "center";
      sourceContext.textBaseline = "middle";
      const metrics = sourceContext.measureText("EMC");
      const textWidth = metrics.width;
      const textHeight = (metrics.actualBoundingBoxAscent || fontSize * 0.75)
        + (metrics.actualBoundingBoxDescent || fontSize * 0.02);
      const textX = width / 2;
      const textY = height / 2;

      sourceContext.fillStyle = "#000";
      sourceContext.fillText("EMC", textX, textY);

      const pixels = sourceContext.getImageData(0, 0, source.width, source.height).data;
      const step = Math.max(4, Math.min(8, Math.sqrt((width * height) / 14500)));
      const random = randomFrom(Math.round(width * 17 + height * 31));
      const nextParticles: Particle[] = [];
      const left = Math.max(0, Math.floor(textX - textWidth / 2 - step));
      const right = Math.min(source.width, Math.ceil(textX + textWidth / 2 + step));
      const top = Math.max(0, Math.floor(textY - textHeight / 2 - step));
      const bottom = Math.min(source.height, Math.ceil(textY + textHeight / 2 + step));

      for (let y = top; y < bottom; y += step) {
        for (let x = left; x < right; x += step) {
          if (pixels[(y * source.width + x) * 4 + 3] < 96) continue;

          nextParticles.push({
            x: x + random() * 1.5,
            y: y + random() * 1.5,
            fromX: random() * width,
            fromY: random() * height,
            phase: random() * Math.PI * 2,
            size: random() > 0.92 ? 2.2 : 1.1 + random() * 0.7,
            accent: random() > 0.965,
          });
        }
      }

      particles = nextParticles;
      bounds = {
        left: textX - textWidth / 2,
        right: textX + textWidth / 2,
        top: textY - textHeight / 2,
        bottom: textY + textHeight / 2,
      };

      const distance = width + textWidth + 100;
      gsap.killTweensOf(motion);

      if (reducedMotion) {
        motion.progress = 1;
        motion.scanX = -1;
        draw(0);
        return;
      }

      motion.progress = 0;
      motion.scanX = bounds.left - 50;
      draw(0);

      gsap.timeline({ delay: 0.2 })
        .to(motion, { progress: 1, duration: 2.4, ease: "power3.inOut" })
        .to(motion, {
          scanX: bounds.left - 50 + distance,
          duration: 7.5,
          repeat: -1,
          ease: "none",
        }, "-=0.25");
    }

    const render = (time: number) => draw(time);
    const observer = new ResizeObserver(resize);
    const onPointerMove = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
    };
    const onPointerLeave = () => {
      pointer.active = false;
    };

    media.add("(prefers-reduced-motion: reduce)", () => {
      reducedMotion = true;
      pointer.active = false;
      gsap.ticker.remove(render);
      gsap.killTweensOf(motion);
      motion.progress = 1;
      motion.scanX = -1;
      draw(0);

      return () => {
        reducedMotion = false;
        gsap.ticker.add(render);
        resize();
      };
    });

    observer.observe(root);
    root.addEventListener("pointermove", onPointerMove, { passive: true });
    root.addEventListener("pointerleave", onPointerLeave);
    if (!reducedMotion) gsap.ticker.add(render);
    resize();
    document.fonts?.ready.then(() => {
      if (active) resize();
    });

    return () => {
      active = false;
      observer.disconnect();
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerleave", onPointerLeave);
      gsap.ticker.remove(render);
      gsap.killTweensOf(motion);
      media.revert();
    };
  }, { scope: canvasRef });

  return <canvas ref={canvasRef} className="home-emc-canvas" aria-hidden="true" />;
}
