import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  color: string;
  size: number;
}

export function FuturisticGlobe() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId: number;
    let width = canvas.width = canvas.offsetWidth;
    let height = canvas.height = canvas.offsetHeight;

    const particles: Particle[] = [];
    const particleCount = 200;
    const radius = Math.min(width, height) * 0.35;

    // Create 3D particles on a sphere surface
    for (let i = 0; i < particleCount; i++) {
      const theta = Math.acos(Math.random() * 2 - 1);
      const phi = Math.random() * Math.PI * 2;

      const x = radius * Math.sin(theta) * Math.cos(phi);
      const y = radius * Math.sin(theta) * Math.sin(phi);
      const z = radius * Math.cos(theta);

      // Gradient coloration matching the logo
      const color = i % 3 === 0 
        ? "rgba(168, 85, 247, 0.6)" // Purple
        : i % 3 === 1 
          ? "rgba(110, 231, 183, 0.6)" // Emerald
          : "rgba(59, 130, 246, 0.6)"; // Blue

      particles.push({
        x,
        y,
        z,
        px: 0,
        py: 0,
        color,
        size: Math.random() * 2.5 + 1
      });
    }

    let angleX = 0.003;
    let angleY = 0.004;

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
    };

    window.addEventListener("resize", handleResize);

    let mouseX = 0;
    let mouseY = 0;
    let targetAngleX = 0.003;
    let targetAngleY = 0.004;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseX = e.clientX - rect.left - width / 2;
      mouseY = e.clientY - rect.top - height / 2;
      
      // Let mouse movement dynamically guide rotation speed and direction
      targetAngleY = mouseX * 0.00002;
      targetAngleX = mouseY * 0.00002;
    };

    window.addEventListener("mousemove", handleMouseMove);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Smooth transition for mouse guided rotation
      angleX += (targetAngleX - angleX) * 0.1;
      angleY += (targetAngleY - angleY) * 0.1;

      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);
      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);

      // Project and draw connections between close points
      const projected: { x: number; y: number; z: number; color: string; size: number }[] = [];

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Rotate about Y axis
        let x1 = p.x * cosY - p.z * sinY;
        let z1 = p.z * cosY + p.x * sinY;

        // Rotate about X axis
        let y2 = p.y * cosX - z1 * sinX;
        let z2 = z1 * cosX + p.y * sinX;

        p.x = x1;
        p.y = y2;
        p.z = z2;

        // Perspective projection
        const fov = 400;
        const scale = fov / (fov + z2);
        const projX = x1 * scale + width / 2;
        const projY = y2 * scale + height / 2;

        projected.push({
          x: projX,
          y: projY,
          z: z2,
          color: p.color,
          size: p.size * scale
        });
      }

      // Draw connections/gridlines for close particles
      ctx.lineWidth = 0.5;
      for (let i = 0; i < projected.length; i++) {
        const p1 = projected[i];
        for (let j = i + 1; j < projected.length; j++) {
          const p2 = projected[j];
          const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
          if (dist < 65) {
            // Farther points have fainter lines
            const alpha = (1 - dist / 65) * 0.15 * (400 / (400 + p1.z));
            ctx.strokeStyle = `rgba(147, 51, 234, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }
        }
      }

      // Draw the particle nodes
      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        const alpha = 0.25 + (1 - (p.z + radius) / (radius * 2)) * 0.75; // depth visibility

        ctx.fillStyle = p.color.replace("0.6", alpha.toFixed(2));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();

        // Pulsing glow for highlighted nodes
        if (i % 25 === 0) {
          ctx.strokeStyle = `rgba(168, 85, 247, ${alpha * 0.3})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (3 + Math.sin(Date.now() * 0.005 + i) * 2), 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      animationId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMouseMove);
      cancelAnimationFrame(animationId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full pointer-events-none opacity-40 select-none"
    />
  );
}
