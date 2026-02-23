import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EventBase } from '../../timeline/event-base';
import { ParticleStateService } from '../../services/particle-state.service';

interface Particle {
  id: number;
  shape: 'circle' | 'triangle' | 'square' | 'hexagon' | 'octagon';
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  rotationSpeed: number;
  size: number;
  opacity: number;
  spawnTime: number; // Random time between 2-6 seconds when this particle starts fading in
}

interface TextBox {
  id: string;
  text: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
}

@Component({
  selector: 'app-fundamental-particles',
  imports: [CommonModule],
  templateUrl: './fundamental-particles.component.html',
  styleUrl: './fundamental-particles.component.css',
})
export class FundamentalParticlesComponent extends EventBase implements OnInit, OnDestroy {
  static readonly metadata = {
    id: 'fundamental-particles',
    name: 'Formation of Fundamental Particles',
    timeInSeconds: 1e-12, // 1 picosecond
    timeDisplayMode: 'fromBeginning' as const,
    color: '#00ccff',
    icon: '⚡️',
    shortDescription: 'Fundamental particles emerge',
  };

  protected particles: Particle[] = [];
  protected textBoxes: TextBox[] = [];
  private animationFrame: number | null = null;
  private readonly PARTICLE_COUNT = 150;
  private readonly shapes: Array<'circle' | 'triangle' | 'square' | 'hexagon' | 'octagon'> = [
    'circle', 'triangle', 'square', 'hexagon', 'octagon'
  ];
  private mouseX: number = -1000;
  private mouseY: number = -1000;
  private readonly FLEE_DISTANCE = 3; // Distance at which particles start fleeing
  private readonly FLEE_FORCE = 0.3; // Strength of the flee force
  private startTime: number = 0;

  constructor(
    private cdr: ChangeDetectorRef,
    private particleStateService: ParticleStateService
  ) {
    super();
  }

  ngOnInit(): void {
    this.initParticles();
    this.startTime = Date.now();
    this.animate();
  }

  ngOnDestroy(): void {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }
    // Save particle state for seamless transition
    this.particleStateService.setParticles(this.particles.map(p => ({
      id: p.id,
      shape: p.shape,
      color: p.color,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      rotation: p.rotation,
      size: p.size,
      opacity: p.opacity,
      spawnTime: p.spawnTime
    })));
  }

  private initParticles(): void {
    for (let i = 0; i < this.PARTICLE_COUNT; i++) {
      this.particles.push({
        id: i,
        shape: this.shapes[Math.floor(Math.random() * this.shapes.length)],
        color: this.randomColor(),
        x: Math.random() * 100,
        y: Math.random() * 100,
        vx: (Math.random() - 0.5) * 0.1,
        vy: (Math.random() - 0.5) * 0.1,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 1.5,
        size: 3 + Math.random() * 5,
        opacity: 0,
        spawnTime: 2 + Math.random() * 4, // Random time between 2-6 seconds
      });
    }
  }

  protected onMouseMove(event: MouseEvent): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    // Convert to percentage coordinates (0-100)
    this.mouseX = ((event.clientX - rect.left) / rect.width) * 100;
    this.mouseY = ((event.clientY - rect.top) / rect.height) * 100;
  }

  protected onMouseLeave(): void {
    // Reset mouse position when cursor leaves
    this.mouseX = -1000;
    this.mouseY = -1000;
  }

  private randomColor(): string {
    const colors = [
      '#ff0066', '#ff6600', '#ffcc00', '#00ff66', '#00ccff',
      '#6600ff', '#ff00cc', '#00ffff', '#ff3366', '#66ff33',
      '#3366ff', '#ff9933', '#33ff99', '#9933ff', '#ff3399'
    ];
    return colors[Math.floor(Math.random() * colors.length)];
  }

  private animate = (): void => {
    const elapsedSeconds = (Date.now() - this.startTime) / 1000;

    // Fade in particles randomly between 2-6 seconds
    this.particles.forEach(particle => {
      if (elapsedSeconds < particle.spawnTime) {
        // Not yet time for this particle to appear
        particle.opacity = 0;
      } else if (elapsedSeconds < particle.spawnTime + 1) {
        // Fade in over 1 second
        const fadeProgress = elapsedSeconds - particle.spawnTime;
        particle.opacity = fadeProgress;
      } else {
        // Fully visible
        particle.opacity = 1;
      }
    });

    // Spawn first text box at 10 seconds
    if (elapsedSeconds >= 10 && !this.textBoxes.find(tb => tb.id === 'text1')) {
      this.spawnTextBox('text1', 'The universe cools down enough\nfor fundamental particles to form.');
      console.log('Spawned text box 1, total boxes:', this.textBoxes.length);
    }

    // Spawn second text box at 15 seconds
    if (elapsedSeconds >= 15 && !this.textBoxes.find(tb => tb.id === 'text2')) {
      this.spawnTextBox('text2', 'These particles are quarks, electrons,\nneutrinos, and photons.');
      console.log('Spawned text box 2, total boxes:', this.textBoxes.length);
    }

    this.particles.forEach(particle => {
      // Calculate distance from mouse
      const dx = particle.x - this.mouseX;
      const dy = particle.y - this.mouseY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // Apply flee force if mouse is nearby
      if (distance < this.FLEE_DISTANCE && distance > 0) {
        const force = (1 - distance / this.FLEE_DISTANCE) * this.FLEE_FORCE;
        particle.vx += (dx / distance) * force;
        particle.vy += (dy / distance) * force;
      }

      // Apply damping to gradually slow down particles
      particle.vx *= 0.98;
      particle.vy *= 0.98;

      // Add slight random drift
      particle.vx += (Math.random() - 0.5) * 0.01;
      particle.vy += (Math.random() - 0.5) * 0.01;

      // Limit maximum velocity
      const speed = Math.sqrt(particle.vx * particle.vx + particle.vy * particle.vy);
      const maxSpeed = 0.5;
      if (speed > maxSpeed) {
        particle.vx = (particle.vx / speed) * maxSpeed;
        particle.vy = (particle.vy / speed) * maxSpeed;
      }

      // Update position
      particle.x += particle.vx;
      particle.y += particle.vy;

      // Wrap around edges
      if (particle.x < -5) {
        particle.x = 105;
      } else if (particle.x > 105) {
        particle.x = -5;
      }

      if (particle.y < -5) {
        particle.y = 105;
      } else if (particle.y > 105) {
        particle.y = -5;
      }

      // Update rotation
      particle.rotation += particle.rotationSpeed;
    });

    // Update text boxes with similar physics
    this.textBoxes.forEach(textBox => {
      // Calculate distance from mouse
      const dx = textBox.x - this.mouseX;
      const dy = textBox.y - this.mouseY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // Apply flee force if mouse is nearby
      if (distance < this.FLEE_DISTANCE * 3 && distance > 0) { // Larger flee distance for text boxes
        const force = (1 - distance / (this.FLEE_DISTANCE * 3)) * this.FLEE_FORCE * 0.5;
        textBox.vx += (dx / distance) * force;
        textBox.vy += (dy / distance) * force;
      }

      // Apply lighter damping for text boxes
      textBox.vx *= 0.99;
      textBox.vy *= 0.99;

      // Limit maximum velocity
      const speed = Math.sqrt(textBox.vx * textBox.vx + textBox.vy * textBox.vy);
      const maxSpeed = 0.6;
      if (speed > maxSpeed) {
        textBox.vx = (textBox.vx / speed) * maxSpeed;
        textBox.vy = (textBox.vy / speed) * maxSpeed;
      }

      // Update position
      textBox.x += textBox.vx;
      textBox.y += textBox.vy;

      // If getting close to edges, apply force toward center
      const centerX = 50;
      const centerY = 50;
      const marginX = 10;
      const marginTop = 25;
      const marginBottom = 15;

      if (textBox.x < marginX || textBox.x > 100 - marginX ||
          textBox.y < marginTop || textBox.y > 100 - marginBottom) {
        // Calculate direction to center
        const toCenterX = centerX - textBox.x;
        const toCenterY = centerY - textBox.y;
        const distToCenter = Math.sqrt(toCenterX * toCenterX + toCenterY * toCenterY);

        if (distToCenter > 0) {
          // Apply stronger force toward center
          const pullForce = 0.15;
          textBox.vx += (toCenterX / distToCenter) * pullForce;
          textBox.vy += (toCenterY / distToCenter) * pullForce;
        }
      }
    });

    // Trigger change detection
    this.cdr.detectChanges();
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private spawnTextBox(id: string, text: string): void {
    // Spawn from a random edge
    const edge = Math.floor(Math.random() * 4); // 0=top, 1=right, 2=bottom, 3=left
    let x = 50, y = 50;
    let vx = 0, vy = 0;

    const centerX = 50;
    const centerY = 50;

    switch (edge) {
      case 0: // top
        x = Math.random() * 100;
        y = -15;
        vx = (centerX - x) * 0.03;
        vy = 0.5;
        break;
      case 1: // right
        x = 115;
        y = Math.random() * 100;
        vx = -0.5;
        vy = (centerY - y) * 0.03;
        break;
      case 2: // bottom
        x = Math.random() * 100;
        y = 115;
        vx = (centerX - x) * 0.03;
        vy = -0.5;
        break;
      case 3: // left
        x = -15;
        y = Math.random() * 100;
        vx = 0.5;
        vy = (centerY - y) * 0.03;
        break;
    }

    this.textBoxes = [...this.textBoxes, {
      id,
      text,
      x,
      y,
      vx,
      vy,
      color: this.randomColor()
    }];
  }

  protected getShapePath(shape: string): string {
    switch (shape) {
      case 'circle':
        return 'M 25,50 A 25,25 0 1,1 25,49.99 Z';
      case 'triangle':
        return 'M 50,10 L 90,80 L 10,80 Z';
      case 'square':
        return 'M 20,20 L 80,20 L 80,80 L 20,80 Z';
      case 'hexagon':
        return 'M 50,10 L 80,30 L 80,70 L 50,90 L 20,70 L 20,30 Z';
      case 'octagon':
        return 'M 50,10 L 70,20 L 80,40 L 80,60 L 70,80 L 50,90 L 30,80 L 20,60 L 20,40 L 30,20 Z';
      default:
        return 'M 25,50 A 25,25 0 1,1 25,49.99 Z';
    }
  }
}

