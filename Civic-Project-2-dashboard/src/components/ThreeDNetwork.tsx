import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchReports } from "@/lib/reports";

interface Point3D {
  x: number;
  y: number;
  z: number;
  origX: number;
  origY: number;
  origZ: number;
  color: string;
  size: number;
  pulseSpeed: number;
  pulsePhase: number;
}

export function ThreeDNetwork() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { data } = useQuery({ queryKey: ["reports"], queryFn: fetchReports });
  const reports = data ?? [];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId: number;
    let width = (canvas.width = canvas.offsetWidth);
    let height = (canvas.height = canvas.offsetHeight);

    const points: Point3D[] = [];
    const numGlobePoints = 180;
    const radius = Math.min(width, height) * 0.35;

    // Create a 3D sphere using Fibonacci spiral algorithm
    for (let i = 0; i < numGlobePoints; i++) {
      const phi = Math.acos(1 - (2 * i) / numGlobePoints);
      const theta = Math.sqrt(numGlobePoints * Math.PI) * phi;

      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta);
      const z = radius * Math.cos(phi);

      points.push({
        x,
        y,
        z,
        origX: x,
        origY: y,
        origZ: z,
        color: "oklch(0.72 0.18 235 / 0.35)",
        size: 1.5,
        pulseSpeed: 0,
        pulsePhase: 0,
      });
    }

    // Filter reports with coords and add them as bright pulsing hotspot nodes
    const withCoords = reports.filter((r) => r.latitude != null && r.longitude != null);
    withCoords.forEach((r, idx) => {
      // Convert lat/lng to 3D Cartesian coordinates
      const latRad = ((r.latitude ?? 20.59) * Math.PI) / 180;
      const lngRad = ((r.longitude ?? 78.96) * Math.PI) / 180;

      const x = radius * Math.cos(latRad) * Math.cos(lngRad);
      const y = radius * Math.sin(latRad);
      const z = radius * Math.cos(latRad) * Math.sin(lngRad);

      points.push({
        x,
        y,
        z,
        origX: x,
        origY: y,
        origZ: z,
        color: r.status === "resolved" ? "oklch(0.72 0.2 155)" : "oklch(0.65 0.22 27)",
        size: 4 + Math.random() * 2,
        pulseSpeed: 0.05 + Math.random() * 0.05,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    });

    let angleX = 0.003;
    let angleY = 0.005;

    let targetAngleX = 0.003;
    let targetAngleY = 0.005;

    // Interactive mouse rotation
    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left - width / 2;
      const mouseY = e.clientY - rect.top - height / 2;

      targetAngleY = mouseX * 0.00003;
      targetAngleX = -mouseY * 0.00003;
    };

    window.addEventListener("mousemove", handleMouseMove);

    // Resize handler
    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
    };
    window.addEventListener("resize", handleResize);

    // 3D rotation functions
    const rotateX = (point: Point3D, angle: number) => {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const y1 = point.y * cos - point.z * sin;
      const z1 = point.z * cos + point.y * sin;
      point.y = y1;
      point.z = z1;
    };

    const rotateY = (point: Point3D, angle: number) => {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const x1 = point.x * cos - point.z * sin;
      const z1 = point.z * cos + point.x * sin;
      point.x = x1;
      point.z = z1;
    };

    // Render loop
    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Damp rotation angles towards target
      angleX += (targetAngleX - angleX) * 0.1;
      angleY += (targetAngleY - angleY) * 0.1;

      // Project and draw
      const fov = 350;
      const cameraDistance = radius * 2.2;

      // Rotate all points
      points.forEach((p) => {
        rotateX(p, angleX);
        rotateY(p, angleY);
      });

      // Sort points by Z (depth sorting) so closer things render on top
      const sortedPoints = [...points].sort((a, b) => b.z - a.z);

      // Draw connection wires for the globe skeleton
      ctx.lineWidth = 0.5;
      for (let i = 0; i < sortedPoints.length; i++) {
        const p1 = sortedPoints[i];
        
        // Find nearest points to link
        let connections = 0;
        for (let j = i + 1; j < sortedPoints.length; j++) {
          if (connections > 2) break; // Limit wire density
          const p2 = sortedPoints[j];
          
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const dz = p1.z - p2.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

          if (dist < radius * 0.45) {
            // Screen projection
            const sz1 = fov / (cameraDistance - p1.z);
            const sx1 = p1.x * sz1 + width / 2;
            const sy1 = p1.y * sz1 + height / 2;

            const sz2 = fov / (cameraDistance - p2.z);
            const sx2 = p2.x * sz2 + width / 2;
            const sy2 = p2.y * sz2 + height / 2;

            // Fade opacity based on depth
            const alpha = Math.min(1, Math.max(0, (p1.z + p2.z + radius * 2) / (radius * 4))) * 0.18;
            
            ctx.beginPath();
            ctx.moveTo(sx1, sy1);
            ctx.lineTo(sx2, sy2);
            ctx.strokeStyle = `oklch(0.72 0.18 235 / ${alpha})`;
            ctx.stroke();
            connections++;
          }
        }
      }

      // Draw particle nodes
      sortedPoints.forEach((p) => {
        const sz = fov / (cameraDistance - p.z);
        const sx = p.x * sz + width / 2;
        const sy = p.y * sz + height / 2;

        // Don't draw if behind camera
        if (cameraDistance - p.z <= 0) return;

        // Size changes for depth + pulse animation
        p.pulsePhase += p.pulseSpeed;
        const pulse = p.pulseSpeed > 0 ? Math.sin(p.pulsePhase) * 2.5 : 0;
        const finalSize = Math.max(0.5, p.size * sz + pulse);

        // Alpha fade out for back of sphere
        const depthAlpha = Math.min(1, Math.max(0.1, (p.z + radius) / (radius * 2)));

        ctx.beginPath();
        ctx.arc(sx, sy, finalSize, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = p.pulseSpeed > 0 ? 10 : 0;
        ctx.shadowColor = p.color;
        ctx.globalAlpha = depthAlpha;
        ctx.fill();
        ctx.globalAlpha = 1.0;
        ctx.shadowBlur = 0;
      });

      // Center title or hud details
      ctx.font = "10px monospace";
      ctx.fillStyle = "oklch(0.72 0.18 235 / 0.4)";
      ctx.textAlign = "center";
      ctx.fillText("HOLOGRAPHIC GEOSPATIAL ENGINE v3.1", width / 2, height - 15);

      animationId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("resize", handleResize);
    };
  }, [reports]);

  return (
    <div className="relative w-full h-[320px] rounded-2xl border border-border/60 bg-black/40 overflow-hidden backdrop-blur flex items-center justify-center">
      {/* Grid background overlay */}
      <div className="absolute inset-0 bg-grid opacity-20 pointer-events-none" />
      
      {/* 3D Canvas */}
      <canvas ref={canvasRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />
      
      {/* Technical HUD Overlay */}
      <div className="absolute top-4 left-4 font-mono text-[9px] uppercase tracking-widest text-muted-foreground flex flex-col gap-1 pointer-events-none">
        <span className="flex items-center gap-1.5 text-primary">
          <span className="size-1.5 rounded-full bg-primary animate-pulse" />
          SYSTEM LIVE FEED
        </span>
        <span>GEOTAG ACTIVE COORDS: {reports.length}</span>
        <span>LATENCY: 12ms // VERIFICATION: GEMINI-2.5</span>
      </div>

      <div className="absolute top-4 right-4 font-mono text-[9px] text-muted-foreground pointer-events-none text-right">
        <span>ROTATION: AUTO + MOUSE</span>
      </div>
    </div>
  );
}
