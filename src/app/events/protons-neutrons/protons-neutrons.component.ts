import { Component, OnInit, OnDestroy, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EventBase } from '../../timeline/event-base';
import { ParticleStateService } from '../../services/particle-state.service';
import { TextAnnotationService, TextAnnotation } from '../../services/text-annotation.service';

interface Particle {
  id: number;
  shape: 'circle' | 'triangle' | 'square' | 'hexagon' | 'octagon';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  rotationSpeed: number;
  color: string;
  size: number;
  opacity: number;
  groupId?: number;
  groupStartTime?: number; // When this particle's group should start forming
}

interface Nucleon {
  id: number;
  type: 'proton' | 'neutron';
  x: number;
  y: number;
  vx: number;
  vy: number;
  opacity: number;
}


@Component({
  selector: 'app-protons-neutrons',
  imports: [CommonModule],
  templateUrl: './protons-neutrons.component.html',
  styleUrl: './protons-neutrons.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProtonsNeutronsComponent extends EventBase implements OnInit, OnDestroy {
  static readonly metadata = {
    id: 'protons-neutrons',
    name: 'Formation of Protons and Neutrons',
    timeInSeconds: 1e-6, // 1 microsecond
    timeDisplayMode: 'fromBeginning' as const,
    color: '#ff3366',
    icon: '➕',
    shortDescription: 'Quarks combine to form nucleons',
  };

  protected particles: Particle[] = [];
  protected nucleons: Nucleon[] = [];
  protected textAnnotations: TextAnnotation[] = [];
  private animationFrame: number | null = null;
  private mouseX: number = -1000;
  private mouseY: number = -1000;
  private readonly FLEE_DISTANCE = 3;
  private readonly FLEE_FORCE = 0.3;
  private startTime: number = 0;
  private animationPhase: 'particles' | 'grouping' | 'fading' | 'nucleons' = 'particles';
  private allNucleonsFormedTime: number = -1;

  constructor(
    private cdr: ChangeDetectorRef,
    private particleStateService: ParticleStateService,
    private textAnnotationService: TextAnnotationService
  ) {
    super();
  }

  ngOnInit(): void {
    this.initParticles();
    this.initTextPhases();
    this.startTime = Date.now();
    this.animate();
  }

  private initTextPhases(): void {
    this.textAnnotationService.initPhases([
      {
        texts: [
          { id: 'text1', text: 'As the universe further cools, the strong nuclear force\nbinds quarks into protons and neutrons.', x: 50, y: 30, delay: 0, align: 'middle' },
          { id: 'text2', text: 'These, along with electrons which had previously formed,\nare the building blocks of atoms.', x: 50, y: 50, delay: 3, align: 'middle' },
          { id: 'text3', text: 'The electromagnetic force fights to bind these particles\ninto atoms, but the universe is too hot for this to happen.', x: 50, y: 70, delay: 6, align: 'middle' }
        ]
      }
    ]);
  }

  ngOnDestroy(): void {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }
    // Save nucleon state for seamless transition
    this.particleStateService.setNucleons(this.nucleons.map(n => ({
      id: n.id,
      type: n.type,
      x: n.x,
      y: n.y,
      vx: n.vx,
      vy: n.vy
    })));
  }

  private initParticles(): void {
    if (this.particleStateService.hasParticles()) {
      const savedParticles = this.particleStateService.getParticles();
      this.particles = savedParticles
        .filter(p => p.opacity > 0) // Only include particles that have already appeared
        .map((p, i) => ({
          id: i,
          shape: p.shape,
          x: p.x,
          y: p.y,
          vx: p.vx,
          vy: p.vy,
          rotation: p.rotation,
          rotationSpeed: (Math.random() - 0.5) * 1.5,
          color: p.color,
          size: p.size,
          opacity: p.opacity
        }));
    }
  }

  private lastMouseUpdate = 0;

  protected onMouseMove(event: MouseEvent): void {
    // Throttle mouse updates to every 16ms (60fps)
    const now = Date.now();
    if (now - this.lastMouseUpdate < 16) return;

    this.lastMouseUpdate = now;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.mouseX = ((event.clientX - rect.left) / rect.width) * 100;
    this.mouseY = ((event.clientY - rect.top) / rect.height) * 100;
  }

  protected onMouseLeave(): void {
    this.mouseX = -1000;
    this.mouseY = -1000;
  }

  private animate = (): void => {
    const elapsedSeconds = (Date.now() - this.startTime) / 1000;

    // Phase 1: Particles float (0-2s)
    if (elapsedSeconds < 2) {
      this.animationPhase = 'particles';
      this.updateParticles();
    }
    // Phase 2: Sporadic grouping (2-12s)
    else if (elapsedSeconds < 12) {
      if (this.animationPhase === 'particles') {
        this.assignGroups();
        this.animationPhase = 'grouping';
      }
      this.groupParticlesSporadically(elapsedSeconds);
      if (this.nucleons.length > 0) {
        this.updateNucleons(); // Update nucleons as they form
      }
    }
    // Phase 3: Show only nucleons and move them
    else {
      if (this.animationPhase === 'grouping') {
        this.particles = [];
        this.animationPhase = 'nucleons';
        this.allNucleonsFormedTime = elapsedSeconds;
      }
      this.updateNucleons();
      this.updateTextAnnotations(elapsedSeconds);
    }

    // Throttle change detection - only update every 2 frames for performance
    if (this.animationFrame === null || Date.now() % 2 === 0) {
      this.cdr.detectChanges();
    }
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private updateParticles(): void {
    this.particles.forEach(particle => {
      const dx = particle.x - this.mouseX;
      const dy = particle.y - this.mouseY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < this.FLEE_DISTANCE && distance > 0) {
        const force = (1 - distance / this.FLEE_DISTANCE) * this.FLEE_FORCE;
        particle.vx += (dx / distance) * force;
        particle.vy += (dy / distance) * force;
      }

      particle.vx *= 0.98;
      particle.vy *= 0.98;
      particle.vx += (Math.random() - 0.5) * 0.01;
      particle.vy += (Math.random() - 0.5) * 0.01;

      const speed = Math.sqrt(particle.vx * particle.vx + particle.vy * particle.vy);
      const maxSpeed = 0.5;
      if (speed > maxSpeed) {
        particle.vx = (particle.vx / speed) * maxSpeed;
        particle.vy = (particle.vy / speed) * maxSpeed;
      }

      particle.x += particle.vx;
      particle.y += particle.vy;

      if (particle.x < -5) particle.x = 105;
      else if (particle.x > 105) particle.x = -5;
      if (particle.y < -5) particle.y = 105;
      else if (particle.y > 105) particle.y = -5;

      // Update rotation
      particle.rotation += particle.rotationSpeed;
    });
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

  private updateTextAnnotations(elapsedSeconds: number): void {
    if (this.allNucleonsFormedTime < 0) return;

    this.textAnnotationService.setPhaseStartTime(this.allNucleonsFormedTime);
    const result = this.textAnnotationService.updateAnnotations(
      elapsedSeconds,
      this.textAnnotations,
      []
    );

    this.textAnnotations = result.texts;
  }

  private assignGroups(): void {
    const groupSize = 3;
    const assigned = new Set<number>();
    let groupId = 0;
    const groups: number[][] = [];

    // For each particle, find its nearest neighbors
    for (let i = 0; i < this.particles.length; i++) {
      if (assigned.has(i)) continue;

      const particle = this.particles[i];
      const neighbors: { index: number; distance: number }[] = [];

      // Find distances to all other unassigned particles
      for (let j = 0; j < this.particles.length; j++) {
        if (i === j || assigned.has(j)) continue;

        const other = this.particles[j];
        const dx = particle.x - other.x;
        const dy = particle.y - other.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        neighbors.push({ index: j, distance });
      }

      // Sort by distance and take the nearest 2
      neighbors.sort((a, b) => a.distance - b.distance);
      const group = [i, ...neighbors.slice(0, 2).map(n => n.index)];

      // Assign group ID and random start time to these particles
      if (group.length === 3) {
        const startTime = 2 + Math.random() * 10; // Random time between 2-12 seconds
        group.forEach(idx => {
          this.particles[idx].groupId = groupId;
          this.particles[idx].groupStartTime = startTime;
          assigned.add(idx);
        });
        groups.push(group);
        groupId++;
      }
    }
  }

  private groupParticlesSporadically(elapsedSeconds: number): void {
    // Update regular particle movement
    this.updateParticles();

    // Calculate center of each group that should be active
    const groupCenters = new Map<number, { x: number; y: number; count: number }>();

    this.particles.forEach(particle => {
      if (particle.groupId !== undefined && particle.groupStartTime !== undefined) {
        if (!groupCenters.has(particle.groupId)) {
          groupCenters.set(particle.groupId, { x: 0, y: 0, count: 0 });
        }
        const center = groupCenters.get(particle.groupId)!;
        center.x += particle.x;
        center.y += particle.y;
        center.count++;
      }
    });

    // Calculate average position for each group
    groupCenters.forEach(center => {
      center.x /= center.count;
      center.y /= center.count;
    });

    // Pull particles toward their group center ONLY if their start time has passed
    this.particles.forEach(particle => {
      if (particle.groupId !== undefined && particle.groupStartTime !== undefined) {
        if (elapsedSeconds >= particle.groupStartTime) {
          const timeSinceStart = elapsedSeconds - particle.groupStartTime;
          const pullStrength = Math.min(timeSinceStart * 0.2, 0.4); // Ramp up pull strength

          const center = groupCenters.get(particle.groupId);
          if (center) {
            const dx = center.x - particle.x;
            const dy = center.y - particle.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            particle.vx += (dx / (distance + 0.1)) * pullStrength;
            particle.vy += (dy / (distance + 0.1)) * pullStrength;

            // Fade out particles that are very close to group center
            if (distance < 2 && timeSinceStart > 0.5) {
              const newOpacity = Math.max(0, 1 - (timeSinceStart - 0.5) * 2);

              // Create nucleon when opacity gets very low
              if (newOpacity < 0.1 && !this.nucleons.find(n => n.id === particle.groupId)) {
                this.createNucleonForGroup(particle.groupId);
              }

              particle.opacity = newOpacity;
            }
          }
        }
      }
    });

    // Remove fully faded particles
    this.particles = this.particles.filter(p => p.opacity > 0);
  }

  private createNucleonForGroup(groupId: number): void {
    // Find all particles in this group
    const groupParticles = this.particles.filter(p => p.groupId === groupId);

    if (groupParticles.length > 0) {
      let avgX = groupParticles.reduce((sum, p) => sum + p.x, 0) / groupParticles.length;
      let avgY = groupParticles.reduce((sum, p) => sum + p.y, 0) / groupParticles.length;
      const avgVx = groupParticles.reduce((sum, p) => sum + p.vx, 0) / groupParticles.length;
      const avgVy = groupParticles.reduce((sum, p) => sum + p.vy, 0) / groupParticles.length;

      // Clamp position to stay within safe bounds
      const margin = 10;
      avgX = Math.max(margin, Math.min(100 - margin, avgX));
      avgY = Math.max(25, Math.min(85, avgY)); // Extra margin top/bottom for timeline

      this.nucleons.push({
        id: groupId,
        type: Math.random() > 0.5 ? 'proton' : 'neutron',
        x: avgX,
        y: avgY,
        vx: avgVx,
        vy: avgVy,
        opacity: 1
      });
    }
  }

  private updateNucleons(): void {
    const REPEL_DISTANCE = 8; // Distance at which protons repel
    const REPEL_FORCE = 0.2;
    const CELL_SIZE = 15; // Size of spatial grid cells
    const repelDistSq = REPEL_DISTANCE * REPEL_DISTANCE;

    // Spatial partitioning: create grid of cells
    const grid = new Map<string, Nucleon[]>();

    // Place all protons into grid cells
    this.nucleons.forEach(nucleon => {
      if (nucleon.type === 'proton') {
        const cellX = Math.floor(nucleon.x / CELL_SIZE);
        const cellY = Math.floor(nucleon.y / CELL_SIZE);
        const key = `${cellX},${cellY}`;

        if (!grid.has(key)) {
          grid.set(key, []);
        }
        grid.get(key)!.push(nucleon);
      }
    });

    // Check protons only in same and adjacent cells
    grid.forEach((protons, key) => {
      const [cellX, cellY] = key.split(',').map(Number);

      // Check against protons in this cell and 8 adjacent cells
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const neighborKey = `${cellX + dx},${cellY + dy}`;
          const neighbors = grid.get(neighborKey);

          if (neighbors) {
            for (const nucleon of protons) {
              for (const other of neighbors) {
                if (nucleon.id >= other.id) continue; // Avoid duplicate checks

                const deltaX = nucleon.x - other.x;
                const deltaY = nucleon.y - other.y;
                const distSq = deltaX * deltaX + deltaY * deltaY;

                if (distSq < repelDistSq && distSq > 0.1) {
                  const distance = Math.sqrt(distSq);
                  const force = (1 - distance / REPEL_DISTANCE) * REPEL_FORCE;
                  const forceX = (deltaX / distance) * force;
                  const forceY = (deltaY / distance) * force;

                  nucleon.vx += forceX;
                  nucleon.vy += forceY;
                  other.vx -= forceX;
                  other.vy -= forceY;
                }
              }
            }
          }
        }
      }
    });

    this.nucleons.forEach(nucleon => {

      // Calculate distance from mouse
      const dx = nucleon.x - this.mouseX;
      const dy = nucleon.y - this.mouseY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // Apply flee force if mouse is nearby
      if (distance < this.FLEE_DISTANCE && distance > 0) {
        const force = (1 - distance / this.FLEE_DISTANCE) * this.FLEE_FORCE;
        nucleon.vx += (dx / distance) * force;
        nucleon.vy += (dy / distance) * force;
      }

      // Apply damping
      nucleon.vx *= 0.98;
      nucleon.vy *= 0.98;

      // Add slight random drift
      nucleon.vx += (Math.random() - 0.5) * 0.01;
      nucleon.vy += (Math.random() - 0.5) * 0.01;

      // Limit maximum velocity
      const speed = Math.sqrt(nucleon.vx * nucleon.vx + nucleon.vy * nucleon.vy);
      const maxSpeed = 0.5;
      if (speed > maxSpeed) {
        nucleon.vx = (nucleon.vx / speed) * maxSpeed;
        nucleon.vy = (nucleon.vy / speed) * maxSpeed;
      }

      // Update position
      nucleon.x += nucleon.vx;
      nucleon.y += nucleon.vy;

      // Wrap around edges
      if (nucleon.x < -5) nucleon.x = 105;
      else if (nucleon.x > 105) nucleon.x = -5;
      if (nucleon.y < -5) nucleon.y = 105;
      else if (nucleon.y > 105) nucleon.y = -5;
    });
  }
}

