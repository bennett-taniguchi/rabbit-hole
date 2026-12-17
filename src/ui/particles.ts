interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  shape: 'dot' | 'spark' | 'confetti' | 'smoke';
  spin: number;
  angle: number;
}

/** Lightweight full-screen canvas particle system. */
export class Particles {
  private ctx: CanvasRenderingContext2D;
  private ps: Particle[] = [];
  private running = false;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    const resize = () => {
      canvas.width = innerWidth * this.dpr;
      canvas.height = innerHeight * this.dpr;
    };
    resize();
    addEventListener('resize', resize);
  }

  burst(x: number, y: number, colors: string[], count = 40, power = 7) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = power * (0.35 + Math.random());
      this.add({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        max: 40 + Math.random() * 30, size: 2 + Math.random() * 3.5,
        color: pick(colors), gravity: 0.12, drag: 0.95, shape: Math.random() < 0.5 ? 'spark' : 'dot',
      });
    }
    this.kick();
  }

  /** Inward swirl toward a point, used while the forge charges. */
  implode(x: number, y: number, colors: string[], count = 30) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 90 + Math.random() * 90;
      const max = 24 + Math.random() * 10;
      this.add({
        x: x + Math.cos(a) * r, y: y + Math.sin(a) * r,
        vx: (-Math.cos(a) * r) / max, vy: (-Math.sin(a) * r) / max,
        max, size: 2 + Math.random() * 2, color: pick(colors), gravity: 0, drag: 1, shape: 'dot',
      });
    }
    this.kick();
  }

  confetti(count = 160) {
    const colors = ['#ff4d6d', '#ffd23f', '#3bceac', '#5e9cff', '#c77dff', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      this.add({
        x: fromLeft ? -10 : innerWidth + 10, y: innerHeight * (0.45 + Math.random() * 0.3),
        vx: (fromLeft ? 1 : -1) * (6 + Math.random() * 9), vy: -(8 + Math.random() * 10),
        max: 120 + Math.random() * 60, size: 5 + Math.random() * 5,
        color: pick(colors), gravity: 0.25, drag: 0.985, shape: 'confetti',
      });
    }
    this.kick();
  }

  smoke(x: number, y: number, count = 18) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.6 + Math.random() * 1.6;
      this.add({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.8,
        max: 50 + Math.random() * 30, size: 10 + Math.random() * 14,
        color: '#8a8f99', gravity: -0.01, drag: 0.97, shape: 'smoke',
      });
    }
    this.kick();
  }

  private add(p: Omit<Particle, 'life' | 'spin' | 'angle'>) {
    this.ps.push({ ...p, life: 0, spin: (Math.random() - 0.5) * 0.4, angle: Math.random() * 6 });
  }

  private kick() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(this.tick);
  }

  private tick = () => {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    this.ps = this.ps.filter((p) => ++p.life < p.max);
    for (const p of this.ps) {
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.angle += p.spin;
      const t = p.life / p.max;
      ctx.globalAlpha = p.shape === 'smoke' ? 0.35 * (1 - t) : 1 - t * t;
      ctx.fillStyle = ctx.strokeStyle = p.color;
      if (p.shape === 'spark') {
        ctx.lineWidth = p.size * 0.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 2.5, p.y - p.vy * 2.5);
        ctx.stroke();
      } else if (p.shape === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 + Math.abs(Math.sin(p.angle * 2)) * p.size * 0.5);
        ctx.restore();
      } else {
        const r = p.shape === 'smoke' ? p.size * (0.6 + t) : p.size * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (this.ps.length) requestAnimationFrame(this.tick);
    else this.running = false;
  };
}

const pick = <T,>(xs: T[]) => xs[(Math.random() * xs.length) | 0];
