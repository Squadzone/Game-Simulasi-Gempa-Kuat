import { useEffect, useRef } from 'react';

interface ShowcaseAnimationProps {
  isStudent?: boolean;
  isTsunami?: boolean;
  isHouse?: boolean;
  className?: string;
  height?: number;
}

export default function ShowcaseAnimation({
  isStudent = false,
  isTsunami = false,
  isHouse = false,
  className = '',
  height = 126,
}: ShowcaseAnimationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let timerId = 0;
    let disposed = false;
    const startTime = performance.now();
    let currentScrollX = 0;
    const scheduleNext = () => {
      if (disposed) return;
      timerId = window.setTimeout(() => {
        if (!disposed) render(performance.now());
      }, document.hidden ? 250 : 34);
    };

    const renderTsunami = (elapsed: number, w: number, h: number) => {
      const totalWorldW = 880;
      const maxScroll = totalWorldW - w;
      const cycleProgress = (elapsed % 13) / 13;
      const wave = 0.5 - 0.5 * Math.cos(cycleProgress * Math.PI * 2);
      const targetScroll = wave * maxScroll;

      currentScrollX += (targetScroll - currentScrollX) * 0.08;
      const groundY = h - 20;
      const hillTopY = groundY - 40;

      const getHillSurfaceY = (x: number): number => {
        if (x <= 510) return groundY;
        if (x >= 680) return hillTopY;
        const p = (x - 510) / 170;
        const smooth = p * p * (3 - 2 * p);
        return groundY - smooth * (groundY - hillTopY);
      };

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(-currentScrollX, 0);

      // 1. Coastal sky gradient (ocean -> village -> starry hilltop)
      const skyGrad = ctx.createLinearGradient(0, 0, totalWorldW, 0);
      skyGrad.addColorStop(0, '#0a2542');
      skyGrad.addColorStop(0.38, '#10355a');
      skyGrad.addColorStop(0.72, '#0d2846');
      skyGrad.addColorStop(1, '#08172c');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, totalWorldW, h);

      // Stars over hilltop & twilight horizon
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      for (let sx = 420; sx < totalWorldW - 12; sx += 28) {
        const sy = 7 + ((sx * 31) % 28);
        const sz = ((sx * 7) % 3) * 0.45 + 1;
        ctx.fillRect(sx, sy, sz, sz);
      }

      // Moon crescent near hilltop
      ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
      ctx.beginPath();
      ctx.arc(815, 22, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#08172c';
      ctx.beginPath();
      ctx.arc(818, 20, 6.8, 0, Math.PI * 2);
      ctx.fill();

      // 2. Sandy beach & Village flat ground & Rising Green Hill Terrain
      // Sandy beach (150..295)
      ctx.fillStyle = '#b98f56';
      ctx.fillRect(140, groundY, 160, h - groundY);
      ctx.fillStyle = '#d4aa6d';
      ctx.fillRect(160, groundY - 3, 140, 4);

      // Village asphalt road & rising hillside (295..880)
      ctx.fillStyle = '#1f3b2c';
      ctx.beginPath();
      ctx.moveTo(295, groundY);
      for (let gx = 300; gx <= totalWorldW; gx += 12) {
        ctx.lineTo(gx, getHillSurfaceY(gx));
      }
      ctx.lineTo(totalWorldW, h);
      ctx.lineTo(295, h);
      ctx.closePath();
      ctx.fill();

      // Asphalt road ribbon atop terrain (295..705)
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(295, groundY + 2);
      for (let gx = 305; gx <= 705; gx += 12) {
        ctx.lineTo(gx, getHillSurfaceY(gx) + 2);
      }
      ctx.stroke();

      // Grass top edge along hillside
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(520, getHillSurfaceY(520));
      for (let gx = 530; gx <= totalWorldW; gx += 12) {
        ctx.lineTo(gx, getHillSurfaceY(gx));
      }
      ctx.stroke();

      // 3. Modular Coastal Houses (Village zone 310..495)
      const houses = [
        { x: 325, w: 42, h: 28, wall: '#e2d9c8', roof: '#b85c3a' },
        { x: 382, w: 46, h: 32, wall: '#dbe7ec', roof: '#9c4d35' },
        { x: 446, w: 40, h: 27, wall: '#f0e4d2', roof: '#a44a32' },
      ];
      for (const hs of houses) {
        const hy = groundY - hs.h;
        ctx.fillStyle = hs.wall;
        ctx.fillRect(hs.x, hy, hs.w, hs.h);
        // Pitched terracotta roof
        ctx.fillStyle = hs.roof;
        ctx.beginPath();
        ctx.moveTo(hs.x - 4, hy + 1);
        ctx.lineTo(hs.x + hs.w * 0.5, hy - 13);
        ctx.lineTo(hs.x + hs.w + 4, hy + 1);
        ctx.closePath();
        ctx.fill();
        // Warm windows
        ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.fillRect(hs.x + 6, hy + 7, 9, 8);
        ctx.fillRect(hs.x + hs.w - 15, hy + 7, 9, 8);
        ctx.fillStyle = '#475569';
        ctx.fillRect(hs.x + hs.w * 0.5 - 4, groundY - 14, 8, 14);
      }

      // 4. Coastal Coconut Palms (swaying subtly)
      const drawPalm = (px: number, py: number, scale: number, swayOffset: number) => {
        const sway = Math.sin(elapsed * 2.8 + swayOffset) * 1.6;
        ctx.strokeStyle = '#7a5f46';
        ctx.lineWidth = 3 * scale;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px - 3 * scale, py - 18 * scale, px + sway, py - 34 * scale);
        ctx.stroke();
        const topX = px + sway;
        const topY = py - 34 * scale;
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 2.2 * scale;
        for (let a = -2; a <= 2; a++) {
          ctx.beginPath();
          ctx.moveTo(topX, topY);
          ctx.quadraticCurveTo(
            topX + a * 7 * scale,
            topY - 6 * scale,
            topX + a * 11 * scale,
            topY + 4 * scale,
          );
          ctx.stroke();
        }
      };
      drawPalm(225, groundY, 0.92, 0.2);
      drawPalm(288, groundY, 1.0, 1.4);
      drawPalm(525, getHillSurfaceY(525), 0.85, 2.5);
      drawPalm(665, getHillSurfaceY(665), 0.88, 3.3);

      // Coastal Tsunami Evacuation Sign at x = 258
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(257, groundY - 26, 2.4, 26);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(241, groundY - 38, 34, 12);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(241, groundY - 38, 34, 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 5.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EVAKUASI ↑', 258, groundY - 30);

      // Flowing green evacuation chevrons up the road toward hill
      const arrowShift = (elapsed * 46) % 24;
      ctx.fillStyle = '#22c55e';
      for (let ax = 290 + arrowShift; ax < 695; ax += 24) {
        const ay = getHillSurfaceY(ax) - 4;
        const ayNext = getHillSurfaceY(ax + 6) - 4;
        const slopeAngle = Math.atan2(ayNext - ay, 6);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(slopeAngle);
        ctx.beginPath();
        ctx.moveTo(-3, -3);
        ctx.lineTo(3, 0);
        ctx.lineTo(-3, 3);
        ctx.lineTo(-1, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 5. Real-time Receding Tide -> Tsunami Wave Crest on left sea zone (0..225)
      const surgePhase = (elapsed * 0.28) % 1;
      const drawbackShift = surgePhase < 0.35 ? -Math.sin((surgePhase / 0.35) * Math.PI) * 28 : 0;
      const crestAdvance = surgePhase >= 0.35 ? ((surgePhase - 0.35) / 0.65) * 145 : 0;
      const waveEdgeX = 165 + drawbackShift + crestAdvance;
      const waveCrestH = surgePhase >= 0.35 ? 16 + Math.sin(((surgePhase - 0.35) / 0.65) * Math.PI) * 26 : 9;

      const seaGrad = ctx.createLinearGradient(0, groundY - waveCrestH, 0, h);
      seaGrad.addColorStop(0, '#38bdf8');
      seaGrad.addColorStop(0.45, '#0284c7');
      seaGrad.addColorStop(1, '#072a4f');
      ctx.fillStyle = seaGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, groundY - 14 - Math.sin(elapsed * 2.5) * 2);
      for (let wx = 12; wx < waveEdgeX - 24; wx += 14) {
        const swell = Math.sin(wx * 0.08 - elapsed * 3.8) * 2.5;
        ctx.lineTo(wx, groundY - 12 - waveCrestH * 0.32 + swell);
      }
      // Rising curling tsunami wall
      ctx.quadraticCurveTo(
        waveEdgeX - 10,
        groundY - waveCrestH - 5,
        waveEdgeX,
        groundY - waveCrestH * 0.45,
      );
      ctx.quadraticCurveTo(
        waveEdgeX + 8,
        groundY - 2,
        waveEdgeX + 4,
        groundY + 2,
      );
      ctx.lineTo(waveEdgeX + 4, h);
      ctx.closePath();
      ctx.fill();

      // White foam along tsunami crest
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(Math.max(0, waveEdgeX - 26), groundY - waveCrestH * 0.45);
      ctx.quadraticCurveTo(
        waveEdgeX - 8,
        groundY - waveCrestH - 4,
        waveEdgeX + 2,
        groundY - waveCrestH * 0.32,
      );
      ctx.stroke();

      // 6. Hilltop Safe Zone Plaza & Flag (720..820)
      const pulseRadius = 18 + ((elapsed * 22) % 20);
      const pulseAlpha = Math.max(0, 1 - ((elapsed * 22) % 20) / 20);
      ctx.strokeStyle = `rgba(34, 197, 94, ${pulseAlpha * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(755, hillTopY - 3, pulseRadius * 1.5, pulseRadius * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.ellipse(755, hillTopY - 3, 32, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 6.5px sans-serif';
      ctx.fillText('TITIK KUMPUL', 755, hillTopY - 1);

      // Green Hilltop Flag
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(796, hillTopY - 46, 2.8, 46);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(785, hillTopY - 46, 26, 13);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(785, hillTopY - 46, 26, 13);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 5.5px sans-serif';
      ctx.fillText('BUKIT', 798, hillTopY - 40);
      ctx.fillText('AMAN', 798, hillTopY - 35);

      // 7. Evacuating Characters (Beach Alert -> Running Uphill -> Safe Hilltop)
      // Spotter on beach gesturing inland
      const alertBob = Math.sin(elapsed * 18) * 1.2;
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(237, groundY - 9, 2.2, 9);
      ctx.fillRect(241, groundY - 9, 2.2, 9);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(236 + alertBob * 0.4, groundY - 21, 8, 13);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(240 + alertBob * 0.4, groundY - 26, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Running Player + Warga NPC heading uphill (315 -> 665)
      const walkBob = Math.abs(Math.sin(elapsed * 12)) * 2.5;
      const legCycle = Math.sin(elapsed * 12) * 4;
      const leadX = 315 + ((elapsed * 36) % 345);
      const leadY = getHillSurfaceY(leadX);

      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(leadX - 3 + legCycle * 0.5, leadY - 10, 2.4, 10);
      ctx.fillRect(leadX + 1 - legCycle * 0.5, leadY - 10, 2.4, 10);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(leadX - 4, leadY - 23 - walkBob, 8, 14);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(leadX, leadY - 28 - walkBob, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(leadX, leadY - 30 - walkBob, 4.8, Math.PI, 0);
      ctx.fill();

      const compX = leadX - 20;
      const compY = getHillSurfaceY(compX);
      const compBob = Math.abs(Math.sin(elapsed * 12 + 0.8)) * 2.2;
      ctx.fillStyle = '#374151';
      ctx.fillRect(compX - 3 - legCycle * 0.4, compY - 9, 2.2, 9);
      ctx.fillRect(compX + 1 + legCycle * 0.4, compY - 9, 2.2, 9);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(compX - 3.5, compY - 21 - compBob, 7, 13);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(compX, compY - 26 - compBob, 4.3, 0, Math.PI * 2);
      ctx.fill();

      // Safe survivors celebrating on hilltop safe zone
      const waveAngle = Math.sin(elapsed * 7) * 0.45;
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(742, hillTopY - 11, 2.5, 11);
      ctx.fillRect(746, hillTopY - 11, 2.5, 11);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(741, hillTopY - 24, 8, 14);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(745, hillTopY - 29, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbcfe8';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(749, hillTopY - 21);
      ctx.lineTo(755 + Math.sin(waveAngle) * 5, hillTopY - 34 + Math.cos(waveAngle) * 3);
      ctx.stroke();

      ctx.fillStyle = '#374151';
      ctx.fillRect(762, hillTopY - 10, 2.2, 10);
      ctx.fillRect(766, hillTopY - 10, 2.2, 10);
      ctx.fillStyle = '#059669';
      ctx.fillRect(761, hillTopY - 22, 7.5, 13);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(765, hillTopY - 27, 4.4, 0, Math.PI * 2);
      ctx.fill();

      // Celebration sparkles on hilltop
      ctx.fillStyle = '#86efac';
      for (let si = 0; si < 5; si++) {
        const spX = 725 + ((si * 31 + elapsed * 15) % 80);
        const spY = hillTopY - 14 - ((si * 23 + elapsed * 18) % 42);
        ctx.beginPath();
        ctx.arc(spX, spY, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Side vignette shadows
      const leftVignette = ctx.createLinearGradient(0, 0, 26, 0);
      leftVignette.addColorStop(0, 'rgba(4, 12, 24, 0.85)');
      leftVignette.addColorStop(1, 'rgba(4, 12, 24, 0)');
      ctx.fillStyle = leftVignette;
      ctx.fillRect(0, 0, 26, h);

      const rightVignette = ctx.createLinearGradient(w - 26, 0, w, 0);
      rightVignette.addColorStop(0, 'rgba(4, 12, 24, 0)');
      rightVignette.addColorStop(1, 'rgba(4, 12, 24, 0.85)');
      ctx.fillStyle = rightVignette;
      ctx.fillRect(w - 26, 0, 26, h);
    };

    const renderHouse = (elapsed: number, w: number, h: number) => {
      const groundY = h - 18;
      ctx.clearRect(0, 0, w, h);

      // Sky gradient (warm dusk)
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0f2544');
      sky.addColorStop(1, '#1e3a5f');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Lawn yard ground
      ctx.fillStyle = '#1f5133';
      ctx.fillRect(0, groundY, w, h - groundY);

      // 1-story cutaway Indonesian family house on left/center
      const hx = 28;
      const hw = 250;
      const hh = Math.min(72, h - 42);
      const hy = groundY - hh;

      // House back wall
      ctx.fillStyle = '#e7dfd0';
      ctx.fillRect(hx, hy, hw, hh);
      // Terracotta roof
      ctx.fillStyle = '#a44a32';
      ctx.beginPath();
      ctx.moveTo(hx - 12, hy);
      ctx.lineTo(hx + hw * 0.5, hy - 20);
      ctx.lineTo(hx + hw + 12, hy);
      ctx.closePath();
      ctx.fill();

      // Interior room divider
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(hx + 115, hy + 4, 4, hh - 4);

      // Kitchen LPG & dining table
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(hx + 24, groundY - 22, 14, 22);
      ctx.fillStyle = '#ef4444';
      const gasPulse = 0.5 + 0.5 * Math.sin(elapsed * 6);
      ctx.beginPath();
      ctx.arc(hx + 31, groundY - 26, 4 + gasPulse * 2, 0, Math.PI * 2);
      ctx.fill();

      // MCB box
      ctx.fillStyle = '#475569';
      ctx.fillRect(hx + 126, hy + 18, 12, 16);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(hx + 129, hy + 23, 6, 4);

      // Dining table (Drop-Cover-Hold)
      ctx.fillStyle = '#7c5032';
      ctx.fillRect(hx + 165, groundY - 26, 46, 5);
      ctx.fillRect(hx + 168, groundY - 21, 4, 21);
      ctx.fillRect(hx + 204, groundY - 21, 4, 21);

      // Tas Siaga near front door
      ctx.fillStyle = '#d97706';
      ctx.fillRect(hx + 225, groundY - 16, 12, 16);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(hx + 225, groundY - 11, 12, 3);

      // Front Doorway & walkway
      ctx.fillStyle = '#334155';
      ctx.fillRect(hx + hw - 6, groundY - 40, 8, 40);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(hx + hw + 2, groundY - 2, 130, 4);

      // Safe Yard Titik Kumpul Pad
      const padX = w - 68;
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.ellipse(padX, groundY - 2, 34, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AMAN', padX, groundY);

      // Family walking toward yard
      const colors = ['#0284c7', '#e11d48', '#f59e0b', '#22c55e'];
      const sizes = [1, 0.96, 0.92, 0.78];
      for (let i = 0; i < 4; i++) {
        const prog = ((elapsed * 0.22 + i * 0.08) % 1);
        const fx = hx + hw - 2 + prog * (padX - (hx + hw - 2));
        const sc = sizes[i];
        const bob = Math.abs(Math.sin(elapsed * 9 + i)) * 2;
        ctx.fillStyle = colors[i];
        ctx.fillRect(fx - 3.5 * sc, groundY - 19 * sc - bob, 7 * sc, 12 * sc);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(fx, groundY - 23 * sc - bob, 4 * sc, 0, Math.PI * 2);
        ctx.fill();
      }

      // Labels
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = 'bold 7px sans-serif';
      ctx.fillText('DAPUR LPG', hx + 56, hy + 12);
      ctx.fillText('RUANG TAMU', hx + 184, hy + 12);
    };

    const render = (now: number) => {
      const elapsed = Math.max(0, (now - startTime) / 1000);
      const w = canvas.width;
      const h = canvas.height;
      if (isHouse) {
        renderHouse(elapsed, w, h);
        scheduleNext();
        return;
      }
      if (isTsunami) {
        renderTsunami(elapsed, w, h);
        scheduleNext();
        return;
      }
      const totalWorldW = 880;
      const maxScroll = totalWorldW - w;

      // Auto scroll ping-pong loop (takes ~13 seconds for full loop)
      const cycleProgress = (elapsed % 13) / 13;
      const wave = 0.5 - 0.5 * Math.cos(cycleProgress * Math.PI * 2);
      const targetScroll = wave * maxScroll;

      currentScrollX += (targetScroll - currentScrollX) * 0.08;
      const groundY = h - 22;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(-currentScrollX, 0);

      // 1. BACKGROUNDS
      // Zone 1: Classroom / Office (0..260)
      ctx.fillStyle = isStudent ? '#1e3352' : '#18283e';
      ctx.fillRect(0, 0, 260, groundY);
      ctx.fillStyle = '#2c4a6f';
      ctx.fillRect(0, groundY - 30, 260, 30);

      // Zone 2 & 3: Corridor (260..550)
      ctx.fillStyle = '#162335';
      ctx.fillRect(260, 0, 290, groundY);

      // Zone 4: Outdoor Open Yard / Lapangan (550..totalWorldW)
      const skyGrad = ctx.createLinearGradient(550, 0, totalWorldW, groundY);
      skyGrad.addColorStop(0, '#0c1b30');
      skyGrad.addColorStop(0.5, '#0e2443');
      skyGrad.addColorStop(1, '#08172c');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(550, 0, totalWorldW - 550, groundY);

      // Outdoor stars
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      for (let sx = 565; sx < totalWorldW - 10; sx += 30) {
        const sy = 8 + ((sx * 31) % 36);
        const sz = ((sx * 7) % 3) * 0.5 + 1;
        ctx.fillRect(sx, sy, sz, sz);
      }

      // Ceiling & Lamp
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 550, 9);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(96, 9, 28, 4);

      // Light cone
      const lightCone = ctx.createLinearGradient(110, 13, 110, groundY);
      lightCone.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
      lightCone.addColorStop(1, 'rgba(254, 240, 138, 0.02)');
      ctx.fillStyle = lightCone;
      ctx.beginPath();
      ctx.moveTo(96, 13);
      ctx.lineTo(124, 13);
      ctx.lineTo(155, groundY);
      ctx.lineTo(65, groundY);
      ctx.closePath();
      ctx.fill();

      // Chalkboard in room
      ctx.fillStyle = '#143826';
      ctx.fillRect(18, 18, 58, 34);
      ctx.strokeStyle = '#7c5338';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(18, 18, 58, 34);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.font = 'bold 7px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isStudent ? 'KELAS 1' : 'LT.5 UTAMA', 47, 31);
      ctx.font = '6px sans-serif';
      ctx.fillText('DROP · COVER', 47, 43);

      // Doorway 1 at x = 250
      ctx.fillStyle = '#475569';
      ctx.fillRect(250, groundY - 60, 4, 60);
      ctx.fillRect(285, groundY - 60, 4, 60);
      ctx.fillRect(250, groundY - 62, 39, 4);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(256, groundY - 74, 27, 9);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 6px sans-serif';
      ctx.fillText('KELUAR', 269, groundY - 67);

      // Toppled rubble in corridor at x = 380
      ctx.fillStyle = '#5c3d28';
      ctx.beginPath();
      ctx.moveTo(375, groundY);
      ctx.lineTo(405, groundY);
      ctx.lineTo(395, groundY - 22);
      ctx.lineTo(365, groundY - 14);
      ctx.closePath();
      ctx.fill();

      // Detour arc indicator
      ctx.strokeStyle = '#F5A623';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(390, groundY - 24, 18, Math.PI, 0, false);
      ctx.stroke();
      ctx.setLineDash([]);

      // P3K Bag on corridor wall at x = 470
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(465, groundY - 46, 16, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(471, groundY - 43, 4, 10);
      ctx.fillRect(468, groundY - 40, 10, 4);

      // Double glass exit doors at x = 545
      ctx.fillStyle = '#334155';
      ctx.fillRect(544, groundY - 68, 6, 68);
      ctx.fillStyle = 'rgba(155, 208, 236, 0.45)';
      ctx.fillRect(530, groundY - 66, 14, 66);
      ctx.fillRect(550, groundY - 66, 14, 66);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(535, groundY - 80, 24, 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 6px sans-serif';
      ctx.fillText('LAPANGAN', 547, groundY - 73);

      // Outdoor fence
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(565, groundY - 30);
      ctx.lineTo(totalWorldW, groundY - 30);
      ctx.moveTo(565, groundY - 14);
      ctx.lineTo(totalWorldW, groundY - 14);
      for (let fx = 575; fx <= totalWorldW; fx += 26) {
        ctx.moveTo(fx, groundY);
        ctx.lineTo(fx, groundY - 34);
      }
      ctx.stroke();

      // Titik Kumpul Assembly Pad at x = 740
      const pulseRadius = 18 + ((elapsed * 22) % 20);
      const pulseAlpha = Math.max(0, 1 - ((elapsed * 22) % 20) / 20);
      ctx.strokeStyle = `rgba(34, 197, 94, ${pulseAlpha * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(740, groundY - 4, pulseRadius * 1.5, pulseRadius * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.ellipse(740, groundY - 4, 32, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 6.5px sans-serif';
      ctx.fillText('TITIK KUMPUL', 740, groundY - 2);

      // Assembly Flag at x = 780
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(780, groundY - 62, 3, 62);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(769, groundY - 62, 26, 14);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(769, groundY - 62, 26, 14);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 6px sans-serif';
      ctx.fillText(isStudent ? 'SEKOLAH' : 'GEDUNG', 782, groundY - 55);
      ctx.fillText('AMAN', 782, groundY - 50);

      // Ground Slabs
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, groundY, 550, h - groundY);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 0; gx <= 550; gx += 28) {
        ctx.moveTo(gx, groundY);
        ctx.lineTo(gx, h);
      }
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(550, groundY, totalWorldW - 550, h - groundY);
      ctx.fillStyle = '#166534';
      ctx.fillRect(550, groundY, totalWorldW - 550, 4);

      // Flowing green evacuation chevrons
      const arrowShift = (elapsed * 45) % 24;
      ctx.fillStyle = '#22c55e';
      for (let ax = 220 + arrowShift; ax < 540; ax += 24) {
        if (ax > 360 && ax < 410) continue;
        ctx.beginPath();
        ctx.moveTo(ax - 3, groundY - 8);
        ctx.lineTo(ax + 3, groundY - 5);
        ctx.lineTo(ax - 3, groundY - 2);
        ctx.lineTo(ax - 1, groundY - 5);
        ctx.closePath();
        ctx.fill();
      }

      // CHARACTERS
      // Action 1: Shaking Desk + Drop-Cover-Hold crouch
      const deskShake = Math.sin(elapsed * 32) * 1.5;
      const deskX = 110 + deskShake;
      ctx.fillStyle = '#8a5e3b';
      ctx.fillRect(deskX - 22, groundY - 32, 44, 5);
      ctx.fillStyle = '#5c3d28';
      ctx.fillRect(deskX - 20, groundY - 27, 4, 27);
      ctx.fillRect(deskX + 16, groundY - 27, 4, 27);

      // Character crouched under desk holding leg
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.ellipse(deskX - 3, groundY - 11, 10, 8, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(deskX - 10, groundY - 14, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#332211';
      ctx.beginPath();
      ctx.arc(deskX - 11, groundY - 16, 5, Math.PI * 0.8, Math.PI * 2.2);
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(deskX - 3, groundY - 11);
      ctx.lineTo(deskX - 18, groundY - 16);
      ctx.stroke();

      // Falling tremor dust particles
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (let di = 0; di < 6; di++) {
        const dx = 80 + ((di * 47 + elapsed * 40) % 90);
        const dy = 18 + ((di * 31 + elapsed * 50) % 62);
        ctx.fillRect(dx, dy, 1.8, 1.8);
      }

      // Action 2: Walking Evacuees (Player + Companion)
      const walkBob = Math.abs(Math.sin(elapsed * 10)) * 2.5;
      const legCycle = Math.sin(elapsed * 10) * 4;
      const leadCharX = 295 + ((elapsed * 24) % 190);

      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(leadCharX - 3 + legCycle * 0.5, groundY - 10, 2.5, 10);
      ctx.fillRect(leadCharX + 1 - legCycle * 0.5, groundY - 10, 2.5, 10);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(leadCharX - 4, groundY - 23 - walkBob, 8, 14);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(leadCharX, groundY - 28 - walkBob, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(leadCharX, groundY - 30 - walkBob, 5, Math.PI, 0);
      ctx.fill();

      const compX = leadCharX - 22;
      const compBob = Math.abs(Math.sin(elapsed * 10 + 0.8)) * 2.2;
      ctx.fillStyle = '#374151';
      ctx.fillRect(compX - 3 - legCycle * 0.4, groundY - 9, 2.2, 9);
      ctx.fillRect(compX + 1 + legCycle * 0.4, groundY - 9, 2.2, 9);
      ctx.fillStyle = '#be123c';
      ctx.fillRect(compX - 3.5, groundY - 21 - compBob, 7, 13);
      ctx.fillStyle = '#059669';
      ctx.fillRect(compX - 6.5, groundY - 20 - compBob, 3, 9);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(compX, groundY - 26 - compBob, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#332211';
      ctx.beginPath();
      ctx.arc(compX, groundY - 28 - compBob, 4.5, Math.PI, 0);
      ctx.fill();

      // Action 3: Safe characters celebrating at Titik Kumpul
      const waveAngle = Math.sin(elapsed * 7) * 0.45;
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(728, groundY - 11, 2.5, 11);
      ctx.fillRect(732, groundY - 11, 2.5, 11);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(727, groundY - 24, 8, 14);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(731, groundY - 29, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(731, groundY - 31, 5, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#fbcfe8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(735, groundY - 21);
      ctx.lineTo(741 + Math.sin(waveAngle) * 5, groundY - 34 + Math.cos(waveAngle) * 3);
      ctx.stroke();

      ctx.fillStyle = '#374151';
      ctx.fillRect(748, groundY - 10, 2.2, 10);
      ctx.fillRect(752, groundY - 10, 2.2, 10);
      ctx.fillStyle = '#be123c';
      ctx.fillRect(747, groundY - 22, 7.5, 13);
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.arc(751, groundY - 27, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#86efac';
      for (let si = 0; si < 5; si++) {
        const spX = 710 + ((si * 31 + elapsed * 15) % 80);
        const spY = groundY - 15 - ((si * 23 + elapsed * 20) % 55);
        ctx.beginPath();
        ctx.arc(spX, spY, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Vignette shadows on sides
      const leftVignette = ctx.createLinearGradient(0, 0, 26, 0);
      leftVignette.addColorStop(0, 'rgba(4, 12, 24, 0.85)');
      leftVignette.addColorStop(1, 'rgba(4, 12, 24, 0)');
      ctx.fillStyle = leftVignette;
      ctx.fillRect(0, 0, 26, h);

      const rightVignette = ctx.createLinearGradient(w - 26, 0, w, 0);
      rightVignette.addColorStop(0, 'rgba(4, 12, 24, 0)');
      rightVignette.addColorStop(1, 'rgba(4, 12, 24, 0.85)');
      ctx.fillStyle = rightVignette;
      ctx.fillRect(w - 26, 0, 26, h);

      scheduleNext();
    };

    render(performance.now());
    return () => {
      disposed = true;
      window.clearTimeout(timerId);
    };
  }, [isStudent, isTsunami, isHouse]);

  return (
    <div className={className}>
      <div className="w-full k3-recess rounded-xl overflow-hidden border border-[#38a3ff]/35 relative shadow-inner">
        <canvas
          ref={canvasRef}
          width={450}
          height={height}
          className="w-full block"
          style={{ height: `${height}px` }}
          aria-label={
            isHouse
              ? 'Animasi alur gameplay simulasi rumah dan tas siaga keluarga'
              : isTsunami
                ? 'Animasi alur gameplay simulasi evakuasi tsunami'
                : 'Animasi alur gameplay simulasi evakuasi gempa'
          }
        />
      </div>
    </div>
  );
}
