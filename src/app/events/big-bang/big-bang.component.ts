import { Component, ElementRef, ViewChild, AfterViewInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EventBase } from '../../timeline/event-base';

@Component({
  selector: 'app-big-bang',
  imports: [CommonModule],
  templateUrl: './big-bang.component.html',
  styleUrl: './big-bang.component.css',
})
export class BigBangComponent extends EventBase implements AfterViewInit {
  static readonly metadata = {
    id: 'big-bang',
    name: 'The Big Bang',
    timeInSeconds: 0, // The Big Bang happens at t=0
    timeDisplayMode: 'fromBeginning' as const,
    color: '#ff0066',
    icon: '💥',
    shortDescription: 'The beginning of everything',
  };

  @ViewChild('canvas', { static: false }) canvasRef!: ElementRef<HTMLCanvasElement>;

  private ctx!: CanvasRenderingContext2D;
  private animationStartTime = 0;
  private readonly ANIMATION_DURATION = 5000; // 5 seconds
  private animationFrame: number | null = null;
  private lastRadius = 0;
  private readonly SCALE_FACTOR = 2; // Render at half resolution for performance
  private noiseTime = 0; // Time offset for noise fluctuation
  private readonly TILE_SIZE = 256;
  private readonly SCROLL_SPEED_X = 0.05; // pixels per ms (canvas scale)
  private readonly SCROLL_SPEED_Y = 0.03;
  private scrollX = 0;
  private scrollY = 0;
  private readonly chunkCache = new Map<string, HTMLCanvasElement>();
  private readonly pendingChunks = new Set<string>();
  private placeholderTile!: HTMLCanvasElement;
  private initialLoadComplete = false;

  protected animationComplete = signal(false);
  protected textStage = signal(0); // 0 = no text, 1 = first text, 2 = second text

  private readonly NOISE_CONFIG = {
    octaves: 4,
    baseFrequency: 0.003,
    persistence: 0.5,
    lacunarity: 10,
    warpStrength: 30.0,
  };

  constructor() {
    super();
    // Block continuation until user reads both text stages
    this.canContinue.set(false);
    this.placeholderTile = this.makePlaceholderTile();
  }

  protected advanceText(): void {
    const currentStage = this.textStage();
    if (currentStage === 1) {
      this.textStage.set(2);
      // After second text, allow continuation
      this.canContinue.set(true);
    }
  }

  ngAfterViewInit(): void {
    this.initCanvas();
    this.beginInitialLoad();
  }

  ngOnDestroy(): void {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }
  }

  private initCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d')!;

    // Set canvas size to fill container at reduced resolution
    canvas.width = Math.floor(canvas.offsetWidth / this.SCALE_FACTOR);
    canvas.height = Math.floor(canvas.offsetHeight / this.SCALE_FACTOR);

    // Disable image smoothing for better performance
    this.ctx.imageSmoothingEnabled = false;
  }

  private beginInitialLoad(): void {
    const canvas = this.canvasRef.nativeElement;
    const margin = 1; // one tile margin around viewport
    const startX = Math.floor(this.scrollX / this.TILE_SIZE) - margin;
    const startY = Math.floor(this.scrollY / this.TILE_SIZE) - margin;
    const endX = Math.floor((this.scrollX + canvas.width) / this.TILE_SIZE) + margin;
    const endY = Math.floor((this.scrollY + canvas.height) / this.TILE_SIZE) + margin;

    const keys: Array<{ cx: number; cy: number; key: string }> = [];
    for (let cy = startY; cy <= endY; cy++) {
      for (let cx = startX; cx <= endX; cx++) {
        const key = `${cx},${cy}`;
        if (this.chunkCache.has(key)) continue;
        keys.push({ cx, cy, key });
      }
    }

    const schedule = (fn: () => void) => {
      const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void) => number);
      if (ric) {
        ric(fn);
      } else {
        setTimeout(fn, 0);
      }
    };

    const process = () => {
      const start = performance.now();
      const budget = 8; // ms per slice
      while (keys.length && performance.now() - start < budget) {
        const { cx, cy, key } = keys.pop()!;
        const tile = this.generateChunk(cx, cy);
        this.chunkCache.set(key, tile);
        this.pendingChunks.delete(key);
      }

      if (keys.length) {
        schedule(process);
      } else {
        this.initialLoadComplete = true;
        this.startAnimation();
      }
    };

    // Start black screen and kick async load
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, canvas.width, canvas.height);
    schedule(process);
  }

  private startAnimation(): void {
    this.animationStartTime = Date.now();
    this.lastRadius = 0;

    // Fill with black initially
    const canvas = this.canvasRef.nativeElement;
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, canvas.width, canvas.height);

    this.animate();
  }

  private animate = (): void => {
    if (!this.initialLoadComplete) {
      // Still loading initial chunks; keep the screen black and schedule next check
      this.ctx.fillStyle = '#000000';
      this.ctx.fillRect(0, 0, this.canvasRef.nativeElement.width, this.canvasRef.nativeElement.height);
      this.animationFrame = requestAnimationFrame(this.animate);
      return;
    }

    const elapsed = Date.now() - this.animationStartTime;
    const progress = Math.min(elapsed / this.ANIMATION_DURATION, 1);

    // Update noise time for fluctuation
    this.noiseTime = elapsed * 0.00005; // Very slow fluctuation
    this.scrollX = elapsed * this.SCROLL_SPEED_X;
    this.scrollY = elapsed * this.SCROLL_SPEED_Y;

    this.drawExpansion(progress);

    if (progress < 1) {
      this.animationFrame = requestAnimationFrame(this.animate);
    } else {
      // Animation complete, show first text
      if (!this.animationComplete()) {
        this.animationComplete.set(true);
        setTimeout(() => {
          this.textStage.set(1);
        }, 500);
      }

      // Continue animation for fluctuation
      this.redrawEntireCanvas();
      this.animationFrame = requestAnimationFrame(this.animate);
    }
  };

  private drawExpansion(progress: number): void {
    const canvas = this.canvasRef.nativeElement;
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const maxRadius = Math.sqrt(centerX * centerX + centerY * centerY);
    const currentRadius = maxRadius * this.easeOutCubic(progress);

    // Only clear and redraw if this is the first frame
    if (this.lastRadius === 0) {
      this.ctx.fillStyle = '#000000';
      this.ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Draw only the new ring of pixels using chunked tiles
    this.drawChunked(currentRadius);
    this.lastRadius = currentRadius;
  }

  private redrawEntireCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const maxRadius = Math.sqrt(centerX * centerX + centerY * centerY);

    // Clear and redraw everything with chunked tiles
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.drawChunked(maxRadius);
  }

  private drawChunked(radius?: number): void {
    const canvas = this.canvasRef.nativeElement;
    const ctx = this.ctx;

    ctx.save();
    if (radius !== undefined) {
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.clip();
    }

    // Align drawing to integers to avoid subpixel seams
    const baseX = Math.floor(this.scrollX / this.TILE_SIZE);
    const baseY = Math.floor(this.scrollY / this.TILE_SIZE);
    const offsetX = Math.floor(-(this.scrollX - baseX * this.TILE_SIZE));
    const offsetY = Math.floor(-(this.scrollY - baseY * this.TILE_SIZE));

    // Draw an extra tile on each side to cover rounding
    const tilesX = Math.ceil(canvas.width / this.TILE_SIZE) + 2;
    const tilesY = Math.ceil(canvas.height / this.TILE_SIZE) + 2;

    for (let iy = -1; iy < tilesY - 1; iy++) {
      for (let ix = -1; ix < tilesX - 1; ix++) {
        const cx = baseX + ix;
        const cy = baseY + iy;
        const tile = this.getChunk(cx, cy);
        const drawX = Math.floor(offsetX + ix * this.TILE_SIZE);
        const drawY = Math.floor(offsetY + iy * this.TILE_SIZE);
        ctx.drawImage(tile, drawX, drawY);
      }
    }

    ctx.restore();
  }

  private getChunk(cx: number, cy: number): HTMLCanvasElement {
    const key = `${cx},${cy}`;
    const cached = this.chunkCache.get(key);
    if (cached) return cached;

    if (!this.pendingChunks.has(key)) {
      this.pendingChunks.add(key);
      this.scheduleChunkGeneration(cx, cy, key);
    }

    // Placeholder while chunk is generating
    return this.placeholderTile;
  }

  private scheduleChunkGeneration(cx: number, cy: number, key: string): void {
    const schedule = (fn: () => void) => {
      const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void) => number);
      if (ric) {
        ric(fn);
      } else {
        setTimeout(fn, 0);
      }
    };

    schedule(() => {
      const tile = this.generateChunk(cx, cy);
      this.chunkCache.set(key, tile);
      this.pendingChunks.delete(key);
      requestAnimationFrame(() => this.redrawEntireCanvas());
    });
  }

  private generateChunk(cx: number, cy: number): HTMLCanvasElement {
    const tile = document.createElement('canvas');
    tile.width = this.TILE_SIZE;
    tile.height = this.TILE_SIZE;
    const tctx = tile.getContext('2d')!;
    const imageData = tctx.createImageData(this.TILE_SIZE, this.TILE_SIZE);
    const data = imageData.data;

    for (let py = 0; py < this.TILE_SIZE; py++) {
      for (let px = 0; px < this.TILE_SIZE; px++) {
        const gx = cx * this.TILE_SIZE + px;
        const gy = cy * this.TILE_SIZE + py;

        // Multi-scale domain warping using global coords
        const warp1X = this.perlinNoise(gx * 0.015, gy * 0.015) * this.NOISE_CONFIG.warpStrength * 0.5;
        const warp1Y = this.perlinNoise(gx * 0.015 + 100, gy * 0.015 + 100) * this.NOISE_CONFIG.warpStrength * 0.5;

        const warp2X = this.perlinNoise(gx * 0.03, gy * 0.03 + 200) * this.NOISE_CONFIG.warpStrength * 0.3;
        const warp2Y = this.perlinNoise(gx * 0.03 + 300, gy * 0.03) * this.NOISE_CONFIG.warpStrength * 0.3;

        const warp3X = this.perlinNoise(gx * 0.06, gy * 0.06 + 400) * this.NOISE_CONFIG.warpStrength * 0.2;
        const warp3Y = this.perlinNoise(gx * 0.06 + 500, gy * 0.06) * this.NOISE_CONFIG.warpStrength * 0.2;

        const sampleX = gx + warp1X + warp2X + warp3X;
        const sampleY = gy + warp1Y + warp2Y + warp3Y;

        let noiseValue = 0;
        let amplitude = 1;
        let frequency = this.NOISE_CONFIG.baseFrequency;
        let maxValue = 0;

        for (let i = 0; i < this.NOISE_CONFIG.octaves; i++) {
          const angle = i * 0.7;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const rotX = sampleX * cos - sampleY * sin;
          const rotY = sampleX * sin + sampleY * cos;

          // Use static field for seamless tiling; scrolling provides motion
          noiseValue += this.perlinNoise(rotX * frequency, rotY * frequency) * amplitude;
          maxValue += amplitude;
          amplitude *= this.NOISE_CONFIG.persistence;
          frequency *= this.NOISE_CONFIG.lacunarity;
        }

        noiseValue = noiseValue / maxValue;
        const t = (noiseValue + 1) / 2;

        let r, g, b;
        if (t < 0.2) {
          const localT = t / 0.2;
          r = Math.floor(0 + localT * 30);
          g = Math.floor(20 + localT * 80);
          b = Math.floor(100 + localT * 155);
        } else if (t < 0.4) {
          const localT = (t - 0.2) / 0.2;
          r = Math.floor(30 + localT * 20);
          g = Math.floor(100 + localT * 120);
          b = Math.floor(255 - localT * 55);
        } else if (t < 0.6) {
          const localT = (t - 0.4) / 0.2;
          r = Math.floor(50 + localT * 150);
          g = Math.floor(220 - localT * 20);
          b = Math.floor(200 - localT * 150);
        } else if (t < 0.8) {
          const localT = (t - 0.6) / 0.2;
          r = Math.floor(200 + localT * 55);
          g = Math.floor(200 - localT * 50);
          b = Math.floor(50 - localT * 30);
        } else {
          const localT = (t - 0.8) / 0.2;
          r = Math.floor(255);
          g = Math.floor(150 - localT * 100);
          b = Math.floor(20 - localT * 20);
        }

        const index = (py * this.TILE_SIZE + px) * 4;
        data[index] = Math.max(0, Math.min(255, r));
        data[index + 1] = Math.max(0, Math.min(255, g));
        data[index + 2] = Math.max(0, Math.min(255, b));
        data[index + 3] = 255;
      }
    }

    tctx.putImageData(imageData, 0, 0);
    return tile;
  }

  private makePlaceholderTile(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.TILE_SIZE;
    c.height = this.TILE_SIZE;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, this.TILE_SIZE, this.TILE_SIZE);
    return c;
  }

  // Simple Perlin noise implementation
  private perlinNoise(x: number, y: number): number {
    // Create a simple 2D noise function
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;

    x -= Math.floor(x);
    y -= Math.floor(y);

    const u = this.fade(x);
    const v = this.fade(y);

    const a = this.hash(X) + Y;
    const b = this.hash(X + 1) + Y;

    return this.lerp(v,
      this.lerp(u, this.grad(this.hash(a), x, y), this.grad(this.hash(b), x - 1, y)),
      this.lerp(u, this.grad(this.hash(a + 1), x, y - 1), this.grad(this.hash(b + 1), x - 1, y - 1))
    );
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private lerp(t: number, a: number, b: number): number {
    return a + t * (b - a);
  }

  private grad(hash: number, x: number, y: number): number {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2.0 * v : 2.0 * v);
  }

  private hash(i: number): number {
    // Simple hash function
    i = (i ^ 61) ^ (i >> 16);
    i = i + (i << 3);
    i = i ^ (i >> 4);
    i = i * 0x27d4eb2d;
    i = i ^ (i >> 15);
    return i & 255;
  }

  private easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
  }
}
