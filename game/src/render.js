// Moonlit Cove — all Canvas drawing: the cove at every hour of the day,
// the fisher and rod, fish, HUD, and the title / shop / settlement screens.
window.MC = window.MC || {};

MC.render = (function makeRender() {
  const C = MC.config;
  const W = C.WIDTH;
  const H = C.HEIGHT;

  // Sky/water keyframes across the day; colours are lerped between stops.
  const SKY = [
    { hour: 6,  top: '#3d4a7a', mid: '#c97b6a', low: '#f2b27d', waterTop: '#3f6d8e', waterDeep: '#17384f', hill: '#2c3a5e' },
    { hour: 9,  top: '#5ea8d8', mid: '#9fd0e8', low: '#e8f3e2', waterTop: '#4d97b5', waterDeep: '#1d506e', hill: '#4a7a6a' },
    { hour: 13, top: '#4a9fd8', mid: '#a5d8f0', low: '#fdf3d8', waterTop: '#55a8c2', waterDeep: '#1c5a78', hill: '#527f6a' },
    { hour: 17, top: '#5a6bb0', mid: '#e89a6a', low: '#ffd9a0', waterTop: '#4a7d9e', waterDeep: '#1a4258', hill: '#3d4a68' },
    { hour: 19, top: '#2c2f5e', mid: '#8a4a72', low: '#e88a5c', waterTop: '#33597a', waterDeep: '#122e42', hill: '#232848' },
    { hour: 20, top: '#10142e', mid: '#232a52', low: '#3d4470', waterTop: '#22445e', waterDeep: '#0a1f30', hill: '#161c38' },
  ];

  function hexRgb(hex) {
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  function mix(a, b, t) {
    const ca = hexRgb(a);
    const cb = hexRgb(b);
    const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
    return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
  }
  function palette(hour) {
    let a = SKY[0];
    let b = SKY[SKY.length - 1];
    for (let i = 0; i < SKY.length - 1; i += 1) {
      if (hour >= SKY[i].hour && hour <= SKY[i + 1].hour) { a = SKY[i]; b = SKY[i + 1]; break; }
    }
    const t = b.hour === a.hour ? 0 : (hour - a.hour) / (b.hour - a.hour);
    const out = {};
    for (const key of ['top', 'mid', 'low', 'waterTop', 'waterDeep', 'hill']) out[key] = mix(a[key], b[key], t);
    out.night = Math.max(0, Math.min(1, (hour - 18.2) / 1.6));
    return out;
  }

  function formatClock(hour) {
    const h = Math.floor(hour);
    const m = Math.floor((hour - h) * 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }
  function phaseName(hour) {
    if (hour < 8) return 'Dawn';
    if (hour < 11.5) return 'Morning';
    if (hour < 15) return 'Midday';
    if (hour < 17.5) return 'Afternoon';
    if (hour < 19) return 'Golden hour';
    return 'Dusk';
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(ctx, x, y, w, h, alpha) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 22, 38, ' + (alpha || 0.88) + ')';
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 150, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.save();
    ctx.font = (weight || 600) + ' ' + size + 'px Georgia, "Times New Roman", serif';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function button(ctx, rect, label, hot) {
    ctx.save();
    ctx.fillStyle = hot ? '#e8a34c' : 'rgba(232, 163, 76, 0.88)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,210,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 24, '#2a1a08', 'center', 700);
    ctx.restore();
  }

  // ---------- scenery ----------
  function drawSky(ctx, world, pal) {
    const g = ctx.createLinearGradient(0, 0, 0, C.WATER_Y);
    g.addColorStop(0, pal.top);
    g.addColorStop(0.62, pal.mid);
    g.addColorStop(1, pal.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, C.WATER_Y);

    if (pal.night > 0.05) { // stars fade in at dusk
      ctx.save();
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 90; i += 1) {
        const sx = (i * 173) % W;
        const sy = (i * 97) % 240;
        ctx.globalAlpha = pal.night * (0.35 + ((i * 31) % 10) / 16);
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.restore();
    }

    // Sun travels the arc 06:00 -> 19:00, then the moon takes over.
    const dayT = Math.max(0, Math.min(1, (world.hour - 6) / 13));
    const sunX = 130 + dayT * 1020;
    const sunY = 320 - Math.sin(dayT * Math.PI) * 235;
    if (world.hour < 19.4) {
      const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 120);
      glow.addColorStop(0, 'rgba(255, 226, 160, 0.95)');
      glow.addColorStop(0.25, 'rgba(255, 196, 110, 0.45)');
      glow.addColorStop(1, 'rgba(255, 196, 110, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, Math.PI * 2); ctx.fill();
    }
    if (pal.night > 0.1) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, pal.night + 0.25);
      ctx.fillStyle = '#f4ecd8';
      ctx.beginPath(); ctx.arc(1115, 86, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.top;
      ctx.beginPath(); ctx.arc(1132, 76, 26, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Drifting clouds (fixed pseudo-random layout, slow drift).
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 6; i += 1) {
      const cx = ((i * 271 + world.clock * (4 + i)) % (W + 260)) - 130;
      const cy = 52 + (i * 53) % 150;
      const s = 0.7 + (i % 3) * 0.28;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62 * s, 17 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 38 * s, cy + 5 * s, 44 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 42 * s, cy + 6 * s, 40 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Distant hills and the lighthouse headland.
    ctx.fillStyle = pal.hill;
    ctx.beginPath();
    ctx.moveTo(0, C.WATER_Y);
    ctx.quadraticCurveTo(240, 268, 520, 330);
    ctx.quadraticCurveTo(760, 372, 980, 318);
    ctx.quadraticCurveTo(1140, 282, W, 330);
    ctx.lineTo(W, C.WATER_Y);
    ctx.closePath();
    ctx.fill();
    drawLighthouse(ctx, world, pal);
  }

  function drawLighthouse(ctx, world, pal) {
    const x = 1168;
    const baseY = C.WATER_Y + 4;
    ctx.save();
    ctx.fillStyle = '#3a3f52';
    ctx.beginPath();
    ctx.moveTo(x - 58, baseY);
    ctx.lineTo(x - 30, baseY - 42);
    ctx.lineTo(x + 42, baseY - 42);
    ctx.lineTo(x + 66, baseY);
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = i % 2 ? '#c8554a' : '#f0e6d4';
      const wTop = 17 - i * 1.6;
      const wBot = 19 - i * 1.6;
      const yTop = baseY - 42 - (i + 1) * 27;
      const yBot = baseY - 42 - i * 27;
      ctx.beginPath();
      ctx.moveTo(x - wBot, yBot); ctx.lineTo(x + wBot, yBot);
      ctx.lineTo(x + wTop, yTop); ctx.lineTo(x - wTop, yTop);
      ctx.closePath(); ctx.fill();
    }
    const lampY = baseY - 162;
    ctx.fillStyle = '#2c3044';
    ctx.fillRect(x - 13, lampY - 12, 26, 24);
    ctx.beginPath();
    ctx.moveTo(x - 17, lampY - 12); ctx.lineTo(x, lampY - 30); ctx.lineTo(x + 17, lampY - 12);
    ctx.closePath(); ctx.fill();
    if (pal.night > 0.08) {
      const sweep = Math.sin(world.clock * 0.45) * 0.5;
      ctx.save();
      ctx.globalAlpha = pal.night * 0.34;
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.moveTo(x, lampY);
      ctx.lineTo(x - 430, lampY + 120 + sweep * 160);
      ctx.lineTo(x - 430, lampY + 230 + sweep * 160);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(x, lampY, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawWater(ctx, world, pal) {
    const g = ctx.createLinearGradient(0, C.WATER_Y, 0, H);
    g.addColorStop(0, pal.waterTop);
    g.addColorStop(1, pal.waterDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, C.WATER_Y, W, H - C.WATER_Y);

    // Sun/moon glitter path and moving surface sparkles.
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 46; i += 1) {
      const y = C.WATER_Y + 8 + (i * 37) % 120;
      const x = ((i * 211 + Math.sin(world.clock * 1.4 + i) * 26) % W + W) % W;
      const len = 14 + (i % 5) * 7;
      ctx.globalAlpha = 0.16 + 0.3 * Math.abs(Math.sin(world.clock * 1.8 + i * 1.7));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
    }
    ctx.restore();

    // Light rays slanting into the cove.
    ctx.save();
    ctx.globalAlpha = 0.07 + (1 - pal.night) * 0.06;
    ctx.fillStyle = '#fff3cf';
    for (let i = 0; i < 5; i += 1) {
      const x = 420 + i * 180 + Math.sin(world.clock * 0.3 + i) * 18;
      ctx.beginPath();
      ctx.moveTo(x, C.WATER_Y);
      ctx.lineTo(x + 70, C.WATER_Y);
      ctx.lineTo(x + 190, H);
      ctx.lineTo(x + 60, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Cove floor: sand, rocks, seaweed, coral.
    ctx.fillStyle = pal.night > 0.5 ? '#274b57' : '#4d7d7a';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, 756);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 756 + Math.sin(x * 0.011) * 13);
    ctx.lineTo(W, H);
    ctx.closePath(); ctx.fill();
    ctx.save();
    for (let i = 0; i < 9; i += 1) {
      const x = 360 + i * 104 + (i % 3) * 22;
      ctx.strokeStyle = i % 2 ? '#2e7d5b' : '#3f9e6e';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let blade = -1; blade <= 1; blade += 1) {
        ctx.beginPath();
        ctx.moveTo(x + blade * 9, 772);
        ctx.quadraticCurveTo(
          x + blade * 12 + Math.sin(world.clock * 1.2 + i + blade) * 9, 716,
          x + blade * 16 + Math.sin(world.clock * 1.5 + i * 2 + blade) * 15, 668 - (i % 3) * 16);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#54626e';
    for (let i = 0; i < 6; i += 1) {
      const x = 430 + i * 150;
      ctx.beginPath();
      ctx.ellipse(x, 776, 44 - (i % 3) * 8, 17, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Bubbles rising.
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 22; i += 1) {
      const x = 350 + ((i * 167) % 880);
      const y = H - ((world.clock * (16 + (i % 4) * 7) + i * 61) % 400);
      if (y < C.WATER_Y + 14) continue;
      ctx.beginPath(); ctx.arc(x + Math.sin(world.clock * 2 + i) * 4, y, 2 + (i % 3), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    // Surface line with a gentle wave.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y = C.WATER_Y + Math.sin(x * 0.02 + world.clock * 2.2) * 2.2;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ---------- creatures ----------
  function drawFish(ctx, f, world, highlight) {
    const s = f.species;
    const size = f.size;
    const wiggle = Math.sin(f.phase) * 0.22;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.dir, 1);
    if (highlight) {
      ctx.shadowColor = 'rgba(255, 220, 140, 0.9)';
      ctx.shadowBlur = 18;
    }
    // Tail.
    ctx.fillStyle = s.fin;
    ctx.beginPath();
    ctx.moveTo(-size * 0.42, 0);
    ctx.lineTo(-size * 0.78, -size * 0.3 + wiggle * size * 0.4);
    ctx.lineTo(-size * 0.72, wiggle * size * 0.4);
    ctx.lineTo(-size * 0.78, size * 0.3 + wiggle * size * 0.4);
    ctx.closePath(); ctx.fill();
    // Body.
    ctx.fillStyle = s.body;
    ctx.beginPath();
    ctx.moveTo(size * 0.55, 0);
    ctx.quadraticCurveTo(size * 0.2, -size * 0.34, -size * 0.3, -size * 0.2);
    ctx.quadraticCurveTo(-size * 0.52, 0, -size * 0.3, size * 0.2);
    ctx.quadraticCurveTo(size * 0.2, size * 0.34, size * 0.55, 0);
    ctx.fill();
    // Dorsal + pectoral fins.
    ctx.fillStyle = s.fin;
    ctx.beginPath();
    ctx.moveTo(-size * 0.05, -size * 0.27);
    ctx.quadraticCurveTo(size * 0.12, -size * 0.52, size * 0.3, -size * 0.24);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(size * 0.08, size * 0.14, size * 0.16, size * 0.07, 0.7, 0, Math.PI * 2);
    ctx.fill();
    // Patterns.
    ctx.save();
    ctx.clip();
    if (s.pattern === 'stripes' || s.pattern === 'stripe') {
      ctx.fillStyle = 'rgba(60, 40, 20, 0.35)';
      const bars = s.pattern === 'stripes' ? 4 : 1;
      for (let i = 0; i < bars; i += 1) ctx.fillRect(-size * 0.25 + i * size * 0.17, -size * 0.4, size * 0.07, size * 0.8);
    } else if (s.pattern === 'spots' || s.pattern === 'patches') {
      ctx.fillStyle = s.pattern === 'spots' ? 'rgba(40,60,40,0.5)' : 'rgba(255,250,230,0.75)';
      for (let i = 0; i < 7; i += 1) {
        ctx.beginPath();
        ctx.arc(-size * 0.3 + (i * 37 % 60) / 100 * size, -size * 0.16 + (i * 53 % 32) / 100 * size, size * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (s.pattern === 'plates') {
      ctx.strokeStyle = 'rgba(50,45,35,0.55)';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.arc(-size * 0.2 + i * size * 0.18, 0, size * 0.2, -1.1, 1.1);
        ctx.stroke();
      }
    } else if (s.pattern === 'glow') {
      ctx.fillStyle = 'rgba(200, 230, 255, 0.95)';
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.arc(-size * 0.36 + i * size * 0.15, Math.sin(i * 1.4) * size * 0.08, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    if (s.pattern === 'whiskers') {
      ctx.strokeStyle = s.fin;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.05);
      ctx.quadraticCurveTo(size * 0.78, size * 0.16, size * 0.86, size * 0.34);
      ctx.moveTo(size * 0.5, -size * 0.02);
      ctx.quadraticCurveTo(size * 0.8, -size * 0.06, size * 0.88, -size * 0.2);
      ctx.stroke();
    }
    // Eye + gill.
    ctx.fillStyle = '#14202a';
    ctx.beginPath(); ctx.arc(size * 0.36, -size * 0.07, Math.max(2.2, size * 0.045), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(size * 0.38, -size * 0.09, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20, 32, 42, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(size * 0.24, 0, size * 0.17, -1.2, 1.2); ctx.stroke();
    ctx.restore();
    void world;
  }

  // ---------- pier, fisher, rod, line ----------
  function rodTip(world) {
    let bend = 0;
    if (world.phase === 'charging') bend = -world.power * 0.32;
    if (world.phase === 'reeling') bend = world.reel.tension * 0.42;
    if (world.phase === 'bite') bend = 14;
    return {
      x: C.ROD_TIP.x + world.lean * 34 - bend * 0.35,
      y: C.ROD_TIP.y + bend * 0.55,
      bend,
    };
  }

  function drawPierAndFisher(ctx, world, pal) {
    ctx.save();
    // Pier planks and posts.
    ctx.fillStyle = '#6d4c30';
    ctx.fillRect(0, 348, C.PIER_X + 26, 16);
    ctx.fillStyle = '#7d5a38';
    for (let x = 4; x < C.PIER_X + 20; x += 34) ctx.fillRect(x, 348, 30, 5);
    ctx.fillStyle = '#54391f';
    for (const px of [36, 128, 222, 282]) ctx.fillRect(px, 362, 15, 150);
    ctx.strokeStyle = 'rgba(30,20,10,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(43, 400); ctx.lineTo(135, 470);
    ctx.moveTo(135, 400); ctx.lineTo(229, 470);
    ctx.stroke();
    // Bucket with the day's catch peeking out.
    ctx.fillStyle = '#8a4a3a';
    ctx.beginPath();
    ctx.moveTo(96, 348); ctx.lineTo(104, 316); ctx.lineTo(146, 316); ctx.lineTo(152, 348);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a85a44';
    ctx.fillRect(100, 310, 50, 9);
    if (world.basket.length > 0) {
      const top = world.basket[world.basket.length - 1];
      const species = C.SPECIES.find((s) => s.name === top.name) || C.SPECIES[0];
      ctx.save();
      ctx.translate(126, 306);
      ctx.rotate(-0.5 + Math.sin(world.clock * 7) * 0.08);
      ctx.fillStyle = species.fin;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-16, -13); ctx.lineTo(-13, 0); ctx.lineTo(-16, 13);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Lantern on a post — lit as dusk falls.
    ctx.fillStyle = '#54391f';
    ctx.fillRect(30, 258, 8, 92);
    ctx.fillRect(30, 258, 34, 7);
    const lit = pal.night > 0.05 || world.hour > 17.6;
    if (lit) {
      const glow = ctx.createRadialGradient(60, 292, 2, 60, 292, 92);
      glow.addColorStop(0, 'rgba(255, 214, 140, 0.75)');
      glow.addColorStop(1, 'rgba(255, 214, 140, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-36, 196, 192, 192);
    }
    ctx.fillStyle = '#2c3044';
    ctx.fillRect(50, 274, 20, 30);
    ctx.fillStyle = lit ? '#ffd98c' : '#9db3ba';
    ctx.fillRect(54, 279, 12, 20);

    // Fisher silhouette with hat and scarf.
    const fx = 218;
    const fy = 348;
    const sway = Math.sin(world.clock * 1.6) * 1.6;
    ctx.fillStyle = '#26324a';
    ctx.beginPath(); // legs
    ctx.moveTo(fx - 13, fy); ctx.lineTo(fx - 6, fy - 52); ctx.lineTo(fx + 3, fy - 52); ctx.lineTo(fx + 6, fy);
    ctx.lineTo(fx + 17, fy); ctx.lineTo(fx + 13, fy - 50); ctx.lineTo(fx + 22, fy);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); // coat
    ctx.moveTo(fx - 17, fy - 48);
    ctx.quadraticCurveTo(fx - 20, fy - 96, fx - 6 + sway, fy - 108);
    ctx.lineTo(fx + 16 + sway, fy - 106);
    ctx.quadraticCurveTo(fx + 24, fy - 76, fx + 19, fy - 46);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8b48c'; // head
    ctx.beginPath(); ctx.arc(fx + 5 + sway, fy - 122, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c8554a'; // scarf
    ctx.fillRect(fx - 8 + sway, fy - 112, 27, 9);
    ctx.beginPath();
    ctx.moveTo(fx - 6 + sway, fy - 104);
    ctx.quadraticCurveTo(fx - 26 + sway + Math.sin(world.clock * 3) * 4, fy - 88, fx - 20 + sway, fy - 70);
    ctx.lineTo(fx - 4 + sway, fy - 84);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9a441'; // sou'wester hat
    ctx.beginPath();
    ctx.ellipse(fx + 5 + sway, fy - 132, 24, 6, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(fx + 5 + sway, fy - 133, 13, Math.PI, Math.PI * 2);
    ctx.fill();

    // Arms reaching to the rod grip, then the rod itself.
    const grip = { x: fx + 52, y: fy - 78 };
    ctx.strokeStyle = '#26324a';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx + 14 + sway, fy - 98);
    ctx.quadraticCurveTo(fx + 38, fy - 92, grip.x, grip.y);
    ctx.stroke();
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath(); ctx.arc(grip.x, grip.y, 6.5, 0, Math.PI * 2); ctx.fill();

    const tip = rodTip(world);
    ctx.strokeStyle = world.rodTier >= 3 ? '#7a4a8e' : '#4a3421';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(grip.x - 16, grip.y + 9);
    ctx.quadraticCurveTo(
      (grip.x + tip.x) / 2, (grip.y + tip.y) / 2 - 16 - tip.bend * 0.3,
      tip.x, tip.y);
    ctx.stroke();
    // Reel drum.
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.arc(grip.x + 4, grip.y + 12, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a6270';
    ctx.beginPath(); ctx.arc(grip.x + 4, grip.y + 12, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return tip;
  }

  function drawLineAndBobber(ctx, world, tip) {
    const phase = world.phase;
    if (phase === 'idle' || phase === 'charging') {
      // Aim aids: predicted landing spot + hook depth line.
      if (world.screen === 'play') {
        const landX = 390 + (world.power / 100) * 750;
        const depthY = C.WATER_Y + 46 + world.aimDepth * 322;
        ctx.save();
        ctx.setLineDash([7, 9]);
        ctx.strokeStyle = 'rgba(255, 236, 190, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(350, depthY); ctx.lineTo(1226, depthY); ctx.stroke();
        if (phase === 'charging') {
          ctx.strokeStyle = 'rgba(255, 214, 140, 0.9)';
          ctx.beginPath(); ctx.arc(landX, C.WATER_Y, 17, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(landX, C.WATER_Y - 26); ctx.lineTo(landX, depthY); ctx.stroke();
        }
        ctx.setLineDash([]);
        const label = world.aimDepth < 0.3 ? 'shallow' : world.aimDepth < 0.62 ? 'mid-water' : 'deep';
        text(ctx, 'hook depth: ' + label, 1226, depthY - 14, 16, 'rgba(255,240,210,0.9)', 'right', 600);
        ctx.restore();
      }
      // Slack line hanging from the tip.
      ctx.save();
      ctx.strokeStyle = 'rgba(240, 248, 255, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo(tip.x + 26, tip.y + 62, tip.x + 12, tip.y + 104);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const b = world.bobber;
    ctx.save();
    ctx.strokeStyle = phase === 'reeling' && world.reel.tension > 78
      ? 'rgba(255, 120, 100, 0.95)' : 'rgba(240, 248, 255, 0.9)';
    ctx.lineWidth = phase === 'reeling' ? 2.2 : 1.7;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    if (phase === 'reeling' || phase === 'casting') {
      ctx.lineTo(b.x, b.y);
    } else {
      ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.max(tip.y, b.y) + 42, b.x, b.y);
    }
    ctx.stroke();
    // Leader down to the hook while waiting / biting, and to the fish
    // itself while reeling so it is visibly on the end of the line.
    if (phase === 'reeling' && world.hookFish) {
      ctx.strokeStyle = 'rgba(240, 248, 255, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(world.hookFish.x, world.hookFish.y);
      ctx.stroke();
    }
    if (phase === 'waiting' || phase === 'bite') {
      ctx.strokeStyle = 'rgba(240, 248, 255, 0.55)';
      ctx.beginPath();
      ctx.moveTo(b.landX, C.WATER_Y);
      ctx.lineTo(b.landX, b.depthY);
      ctx.stroke();
      ctx.fillStyle = '#ffd98c';
      ctx.beginPath(); ctx.arc(b.landX, b.depthY, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Bobber.
    if (phase !== 'caught') {
      const dip = phase === 'bite' ? 9 : Math.sin(world.clock * 3.2) * 2.4;
      const bx = phase === 'casting' || phase === 'reeling' ? b.x : b.landX;
      const by = (phase === 'casting' || phase === 'reeling' ? b.y : C.WATER_Y) + dip;
      ctx.fillStyle = '#e8554a';
      ctx.beginPath(); ctx.arc(bx, by, 8, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f6f0e2';
      ctx.beginPath(); ctx.arc(bx, by, 8, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#2c3044';
      ctx.fillRect(bx - 1.4, by - 15, 2.8, 8);
    }
    ctx.restore();

    if (phase === 'bite') {
      const pulse = 1 + Math.sin(world.clock * 16) * 0.14;
      ctx.save();
      ctx.translate(b.landX, C.WATER_Y - 62);
      ctx.scale(pulse, pulse);
      text(ctx, '!', 0, 0, 58, '#ffd94c', 'center', 900);
      ctx.restore();
    }
  }

  // ---------- HUD & overlays ----------
  function drawHud(ctx, world) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 20, 36, 0.72)';
    ctx.fillRect(0, 0, W, 56);
    ctx.fillStyle = 'rgba(255, 214, 150, 0.35)';
    ctx.fillRect(0, 56, W, 2);
    const bait = world.selectedBait();
    const baitText = bait.reusable ? bait.short + ' ∞' : bait.short + ' ×' + world.baitCounts[bait.id];
    text(ctx, '☀ Day ' + world.day + '  ·  ' + formatClock(world.hour) + ' ' + phaseName(world.hour), 24, 29, 21, '#ffe9c4', 'left', 700);
    text(ctx, '$' + world.money, 430, 29, 23, '#ffd94c', 'left', 800);
    text(ctx, '🧺 ' + world.basket.length + ' fish · $' + world.basketValue(), 560, 29, 20, '#d8ecf4', 'left', 600);
    text(ctx, '🎣 caught today: ' + world.dayCatchCount, 830, 29, 20, '#d8ecf4', 'left', 600);
    text(ctx, baitText + '  ·  ' + world.rod().name, 1256, 29, 18, '#bcd8e4', 'right', 600);
    // Day progress ribbon.
    const t = Math.max(0, Math.min(1, (world.hour - C.DAY_START) / (C.DAY_END - C.DAY_START)));
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(24, 47, 300, 4);
    ctx.fillStyle = '#ffb85c';
    ctx.fillRect(24, 47, 300 * t, 4);
    ctx.restore();
  }

  function hintFor(world) {
    if (world.paused) return 'Paused — P to resume';
    switch (world.phase) {
      case 'idle': return 'Hold Space / mouse to charge a cast · ↑↓ or mouse sets hook depth · 1-3 bait · B shop';
      case 'charging': return 'Release to cast — farther and deeper finds rarer fish';
      case 'casting': return '…';
      case 'waiting': return 'Wait for the bobber to dive… (pressing now reels in empty)';
      case 'bite': return 'NOW! Press Space / click to strike!';
      case 'reeling': return 'Hold to reel · release on surges · lean ←/→ toward the pull · keep tension in the green';
      case 'caught': return 'Into the basket it goes.';
      case 'lost': return 'Shake it off — cast again.';
      default: return '';
    }
  }

  function drawPhaseUi(ctx, world) {
    if (world.phase === 'charging') {
      const x = 440;
      const y = 700;
      const w = 400;
      panel(ctx, x - 18, y - 34, w + 36, 74, 0.72);
      text(ctx, 'CAST POWER', x, y - 14, 15, '#ffe9c4', 'left', 700);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      roundRect(ctx, x, y, w, 18, 9); ctx.fill();
      const grad = ctx.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#7fd08c');
      grad.addColorStop(0.65, '#ffd94c');
      grad.addColorStop(1, '#ff7a5c');
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, Math.max(10, w * world.power / 100), 18, 9); ctx.fill();
    }

    if (world.phase === 'reeling' && world.hookFish) {
      const r = world.reel;
      const x = 390;
      const y = 676;
      const w = 500;
      panel(ctx, x - 20, y - 60, w + 40, 126, 0.78);
      const f = world.hookFish;
      text(ctx, f.species.name + (r.surging ? '  —  SURGING! ease off!' : ''), x, y - 42, 21,
        r.surging ? '#ff9a7a' : '#ffe9c4', 'left', 800);
      text(ctx, 'lean ' + (r.pullDir < 0 ? '←' : '→'), x + w, y - 42, 19, '#a8d8f0', 'right', 700);
      // Tension bar with safe green zone; red ends snap / slack.
      ctx.fillStyle = 'rgba(255,90,70,0.55)';
      roundRect(ctx, x, y - 12, w, 20, 10); ctx.fill();
      ctx.fillStyle = 'rgba(255, 217, 92, 0.75)';
      ctx.fillRect(x + w * 0.08, y - 12, w * 0.2, 20);
      ctx.fillRect(x + w * 0.72, y - 12, w * 0.28, 20);
      ctx.fillStyle = 'rgba(110, 220, 140, 0.9)';
      ctx.fillRect(x + w * 0.28, y - 12, w * 0.44, 20);
      const tx = x + w * Math.min(1, r.tension / 100);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(tx, y - 20); ctx.lineTo(tx - 8, y - 34); ctx.lineTo(tx + 8, y - 34);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(tx - 2, y - 14, 4, 24);
      text(ctx, 'slack', x + 4, y + 22, 13, '#ffb0a0', 'left', 600);
      text(ctx, 'TENSION', x + w / 2, y + 22, 13, '#cfe8d8', 'center', 700);
      text(ctx, 'snap!', x + w - 4, y + 22, 13, '#ffb0a0', 'right', 600);
      // Catch progress.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      roundRect(ctx, x, y + 36, w, 13, 7); ctx.fill();
      ctx.fillStyle = '#62b6e8';
      roundRect(ctx, x, y + 36, Math.max(8, w * r.progress / 100), 13, 7); ctx.fill();
      text(ctx, 'reeling in… ' + Math.round(r.progress) + '%', x + w / 2, y + 43, 13, '#eaf6ff', 'center', 700);
    }

    if (world.phase === 'caught' && world.lastCatch) {
      const c = world.lastCatch;
      const rarity = C.RARITY[c.rarity];
      panel(ctx, 415, 120, 450, 148, 0.92);
      text(ctx, c.trophy ? '★ TROPHY CATCH! ★' : 'Caught!', 640, 152, 30, '#ffd94c', 'center', 800);
      text(ctx, c.name, 640, 192, 34, rarity.color, 'center', 800);
      text(ctx, c.weight.toFixed(2) + ' kg · ' + rarity.label + ' · worth $' + c.value, 640, 230, 21, '#e8f2f8', 'center', 600);
      text(ctx, 'Basket: ' + world.basket.length + ' fish · $' + world.basketValue() + '  (B to sell)', 640, 256, 17, '#a8c8d8', 'center', 600);
    }
  }

  function drawTitle(ctx, world) {
    panel(ctx, 300, 84, 680, 560, 0.82);
    text(ctx, 'Moonlit Cove', 640, 150, 72, '#ffe9c4', 'center', 800);
    text(ctx, 'a quiet day of fishing, from dawn to dusk', 640, 198, 22, '#a8d8f0', 'center', 600);
    const lines = [
      'Hold Space (or mouse) to charge your cast, release to throw.',
      '↑ ↓ or the mouse sets hook depth — deep and far finds rarer fish.',
      'When the bobber dives and "!" flashes, strike at once!',
      'Then hold to reel: ease off when the fish surges,',
      'lean ← → toward its pull, and keep tension in the green.',
      'Too slack and it shakes free; too tight and the line snaps.',
      '',
      'Sell your basket at the pier shop (B), buy better bait and rods,',
      'and be home by dusk — moon eels only bite after dark.',
    ];
    lines.forEach((line, i) => {
      text(ctx, line, 640, 252 + i * 34, 21, '#e8f2f8', 'center', 600);
    });
    button(ctx, C.UI.titleStart, '▶  Start fishing', false);
    text(ctx, 'Keyboard + mouse · M mute · P pause', 640, 700, 16, 'rgba(220,238,248,0.85)', 'center', 600);
    void world;
  }

  function shopRows(world) {
    const rows = [];
    rows.push({
      title: 'Sell basket (' + world.basket.length + ' fish)',
      desc: world.basket.length ? world.basket.map((f) => f.name).slice(0, 3).join(', ') + (world.basket.length > 3 ? '…' : '') : 'Nothing to sell yet',
      price: world.basket.length ? '+$' + world.basketValue() : '—',
    });
    for (const bait of C.BAITS) {
      const owned = bait.reusable && world.baitCounts[bait.id] > 0;
      rows.push({
        title: bait.name + (bait.reusable ? '' : ' ×' + bait.pack) +
          '   (have ' + (bait.reusable ? (owned ? 'yes' : 'no') : world.baitCounts[bait.id]) + ')',
        desc: bait.blurb,
        price: owned ? 'owned' : '$' + bait.price,
      });
    }
    const next = C.RODS[world.rodTier + 1];
    rows.push({
      title: next ? 'Upgrade: ' + next.name : 'Rod: ' + world.rod().name + ' (best)',
      desc: next ? 'Faster reel, gentler tension. Current: ' + world.rod().name : 'Nothing finer on the pier.',
      price: next ? '$' + next.price : '—',
    });
    rows.push({
      title: world.shopFrom === 'end' ? 'Sleep, then fish Day ' + (world.day + 1) : 'Back to the pier',
      desc: world.shopFrom === 'end' ? 'A new dawn, a fresh basket.' : 'The fish are waiting.',
      price: '↵',
    });
    return rows;
  }

  function drawShop(ctx, world) {
    panel(ctx, 260, 96, 760, 640, 0.93);
    text(ctx, '⚓ The Pier Shop', 640, 140, 40, '#ffe9c4', 'center', 800);
    text(ctx, 'Money $' + world.money + '   ·   Basket ' + world.basket.length + ' fish ($' + world.basketValue() + ')' +
      '   ·   Caught today ' + world.dayCatchCount, 640, 182, 20, '#a8d8f0', 'center', 600);
    if (world.log.length > 0) {
      const recent = world.log.slice(-4).map((f) => f.name + ' $' + f.value).join('  ·  ');
      text(ctx, 'Today: ' + recent, 640, 214, 16, '#8fb8c8', 'center', 600);
    }
    const rows = shopRows(world);
    rows.forEach((row, i) => {
      const y = C.UI.shopRowsY + i * C.UI.shopRowH;
      const selected = world.shopIndex === i;
      ctx.save();
      ctx.fillStyle = selected ? 'rgba(232, 163, 76, 0.28)' : 'rgba(255,255,255,0.06)';
      roundRect(ctx, C.UI.shopX, y, C.UI.shopW, C.UI.shopRowH - 8, 12);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#e8a34c';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();
      text(ctx, (selected ? '▶ ' : '') + row.title, C.UI.shopX + 22, y + 19, 21, '#f4ecd8', 'left', 700);
      text(ctx, row.desc, C.UI.shopX + 22, y + 42, 15, '#9fc4d4', 'left', 600);
      text(ctx, row.price, C.UI.shopX + C.UI.shopW - 22, y + 27, 23, '#ffd94c', 'right', 800);
    });
    text(ctx, '↑↓ choose · Enter buy · click a row · B / Esc close', 640, 648, 16, '#8fb8c8', 'center', 600);
  }

  function drawEnd(ctx, world) {
    const s = world.settlement || { earned: 0, count: 0, best: null, rating: 'D', day: world.day, money: world.money };
    panel(ctx, 290, 78, 700, 660, 0.93);
    text(ctx, '🌙 Day ' + s.day + ' — the day\'s catch', 640, 124, 38, '#ffe9c4', 'center', 800);
    // Catch log.
    const shown = world.log.slice(0, 9);
    if (shown.length === 0) {
      text(ctx, 'An empty basket and a good story about the one that got away.', 640, 210, 20, '#c8dcea', 'center', 600);
    }
    shown.forEach((f, i) => {
      const y = 172 + i * 34;
      text(ctx, f.name + (f.trophy ? ' ★' : ''), 360, y, 20, C.RARITY[f.rarity].color, 'left', 700);
      text(ctx, C.RARITY[f.rarity].label, 640, y, 16, '#8fb8c8', 'center', 600);
      text(ctx, f.weight.toFixed(2) + ' kg', 780, y, 18, '#d8ecf4', 'right', 600);
      text(ctx, '$' + f.value, 920, y, 20, '#ffd94c', 'right', 800);
    });
    if (world.log.length > shown.length) {
      text(ctx, '…and ' + (world.log.length - shown.length) + ' more', 640, 172 + shown.length * 34, 16, '#8fb8c8', 'center', 600);
    }
    const sumY = Math.min(512, 244 + shown.length * 34);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,214,150,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(350, sumY - 34); ctx.lineTo(930, sumY - 34); ctx.stroke();
    ctx.restore();
    text(ctx, 'Fish caught: ' + s.count, 360, sumY, 21, '#e8f2f8', 'left', 600);
    text(ctx, 'Sold for: $' + s.earned, 920, sumY, 24, '#ffd94c', 'right', 800);
    text(ctx, s.best ? 'Best: ' + s.best.name + ' (' + s.best.weight.toFixed(2) + ' kg, $' + s.best.value + ')' : 'Best: —',
      360, sumY + 36, 19, '#c8dcea', 'left', 600);
    text(ctx, 'Wallet: $' + s.money, 920, sumY + 36, 20, '#e8f2f8', 'right', 700);
    // Rating badge.
    ctx.save();
    ctx.fillStyle = s.rating === 'S' ? '#ffd94c' : 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(640, sumY + 92, 34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8a34c';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    text(ctx, s.rating, 640, sumY + 93, 40, s.rating === 'S' ? '#2a1a08' : '#ffe9c4', 'center', 900);
    text(ctx, 'angler rating', 640, sumY + 140, 14, '#8fb8c8', 'center', 600);
    button(ctx, C.UI.endShop, 'Shop → Day ' + (world.day + 1), false);
    button(ctx, C.UI.endRestart, '↺ New game', false);
  }

  function draw(ctx, world) {
    const pal = palette(world.hour);
    drawSky(ctx, world, pal);
    drawWater(ctx, world, pal);

    for (const f of world.fish) drawFish(ctx, f, world, false);
    if (world.hookFish && (world.phase === 'waiting' || world.phase === 'bite' ||
        world.phase === 'reeling' || world.phase === 'lost')) {
      drawFish(ctx, world.hookFish, world, world.phase === 'reeling');
    }
    if (world.phase === 'caught' && world.lastCatch) {
      const species = C.SPECIES.find((s) => s.name === world.lastCatch.name) || C.SPECIES[0];
      drawFish(ctx, {
        species, x: C.PIER_X + 66, y: C.WATER_Y - 26 - Math.abs(Math.sin(world.clock * 6)) * 10,
        dir: -1, size: species.size, phase: world.clock * 10,
      }, world, true);
    }

    // Ripples and splash particles.
    ctx.save();
    for (const r of world.ripples) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * r.life) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(230, 248, 255, 0.9)';
    for (const p of world.particles) {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    const tip = drawPierAndFisher(ctx, world, pal);
    drawLineAndBobber(ctx, world, tip);

    if (world.screen === 'play' || world.screen === 'shop') drawHud(ctx, world);
    if (world.screen === 'play') {
      drawPhaseUi(ctx, world);
      ctx.save();
      ctx.fillStyle = 'rgba(8, 20, 36, 0.66)';
      ctx.fillRect(0, H - 40, W, 40);
      text(ctx, hintFor(world), W / 2, H - 19, 17, '#d8ecf4', 'center', 600);
      ctx.restore();
      if (world.paused) {
        panel(ctx, 490, 320, 300, 110, 0.9);
        text(ctx, 'Paused', 640, 362, 36, '#ffe9c4', 'center', 800);
        text(ctx, 'P to resume', 640, 400, 18, '#a8d8f0', 'center', 600);
      }
    }

    if (world.toastTimer > 0 && world.toast && world.screen !== 'title') {
      ctx.save();
      ctx.font = '600 20px Georgia, serif';
      const w = Math.min(920, ctx.measureText(world.toast).width + 48);
      panel(ctx, (W - w) / 2, 68, w, 44, 0.85);
      text(ctx, world.toast, W / 2, 91, 20, '#fff3d8', 'center', 600);
      ctx.restore();
    }

    if (world.screen === 'title') drawTitle(ctx, world);
    if (world.screen === 'shop') drawShop(ctx, world);
    if (world.screen === 'end') drawEnd(ctx, world);
  }

  return { draw, formatClock };
}());
