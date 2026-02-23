import { Component, OnInit, OnDestroy, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EventBase } from '../../timeline/event-base';
import { ParticleStateService } from '../../services/particle-state.service';

interface Nucleon {
  id: number;
  type: 'proton' | 'neutron';
  x: number;
  y: number;
  vx: number;
  vy: number;
  offsetX: number;
  offsetY: number;
  groupId: number;
}

interface Atom {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  nucleons: Nucleon[];
}

interface Electron {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  opacity: number;
}

@Component({
  selector: 'app-recombination',
  imports: [CommonModule],
  templateUrl: './recombination.component.html',
  styleUrl: './recombination.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecombinationComponent extends EventBase implements OnInit, OnDestroy {
  static readonly metadata = {
    id: 'recombination',
    name: 'Recombination',
    timeInSeconds: 380000 * 365.25 * 24 * 60 * 60, // 380,000 years in seconds
    timeDisplayMode: 'fromBeginning' as const,
    color: '#3366ff',
    icon: '⚛️',
    shortDescription: 'Atoms form as electrons bind to nuclei',
  };

  protected atoms: Atom[] = [];
  protected electrons: Electron[] = [];
  private animationFrame: number | null = null;
  private mouseX: number = -1000;
  private mouseY: number = -1000;
  private readonly FLEE_DISTANCE = 3;
  private readonly FLEE_FORCE = 0.3;
  private startTime: number = 0;
  private lastMouseUpdate = 0;

  constructor(
    private cdr: ChangeDetectorRef,
    private particleStateService: ParticleStateService
  ) {
    super();
  }

  ngOnInit(): void {
    this.initAtoms();
    this.initElectrons();
    this.startTime = Date.now();
    this.animate();
  }

  ngOnDestroy(): void {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }
  }

  private initAtoms(): void {
    // Get nucleons from previous event and group them into atoms
    if (this.particleStateService.hasNucleons()) {
      const savedNucleons = this.particleStateService.getNucleons();

      // Group nucleons by their groupId to reconstruct atoms
      const nucleonGroups = new Map<number, any[]>();
      savedNucleons.forEach((n: any, index: number) => {
        const groupId = n.groupId ?? index;
        if (!nucleonGroups.has(groupId)) {
          nucleonGroups.set(groupId, []);
        }
        nucleonGroups.get(groupId)!.push({
          id: index,
          type: n.type,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          offsetX: 0,
          offsetY: 0,
          groupId: groupId
        });
      });

      // Create atoms from groups
      let atomId = 0;
      nucleonGroups.forEach((nucleons, groupId) => {
        const protonCount = nucleons.filter(n => n.type === 'proton').length;
        const neutronCount = nucleons.filter(n => n.type === 'neutron').length;

        // Calculate offsets for nucleon positions
        const offsets = this.getFormationOffsets(protonCount, neutronCount);
        const protons = nucleons.filter(n => n.type === 'proton');
        const neutrons = nucleons.filter(n => n.type === 'neutron');
        const sortedNucleons = [...protons, ...neutrons];

        sortedNucleons.forEach((n, i) => {
          n.offsetX = offsets[i].offsetX;
          n.offsetY = offsets[i].offsetY;
        });

        this.atoms.push({
          id: atomId++,
          x: 10 + Math.random() * 80,
          y: 25 + Math.random() * 60,
          vx: (Math.random() - 0.5) * 0.2,
          vy: (Math.random() - 0.5) * 0.2,
          nucleons: sortedNucleons
        });
      });
    }

    // If no saved nucleons, create some default atoms
    if (this.atoms.length === 0) {
      for (let i = 0; i < 20; i++) {
        const isHydrogen = Math.random() > 0.25;
        const nucleons = isHydrogen ? this.createHydrogen(i) : this.createHelium(i);

        this.atoms.push({
          id: i,
          x: 10 + Math.random() * 80,
          y: 25 + Math.random() * 60,
          vx: (Math.random() - 0.5) * 0.2,
          vy: (Math.random() - 0.5) * 0.2,
          nucleons
        });
      }
    }
  }

  private createHydrogen(baseId: number): Nucleon[] {
    return [{
      id: baseId * 10,
      type: 'proton',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      offsetX: 0,
      offsetY: 0,
      groupId: baseId
    }];
  }

  private createHelium(baseId: number): Nucleon[] {
    const offsets = this.getFormationOffsets(2, 2);
    return [
      { id: baseId * 10, type: 'proton', x: 0, y: 0, vx: 0, vy: 0, offsetX: offsets[0].offsetX, offsetY: offsets[0].offsetY, groupId: baseId },
      { id: baseId * 10 + 1, type: 'proton', x: 0, y: 0, vx: 0, vy: 0, offsetX: offsets[1].offsetX, offsetY: offsets[1].offsetY, groupId: baseId },
      { id: baseId * 10 + 2, type: 'neutron', x: 0, y: 0, vx: 0, vy: 0, offsetX: offsets[2].offsetX, offsetY: offsets[2].offsetY, groupId: baseId },
      { id: baseId * 10 + 3, type: 'neutron', x: 0, y: 0, vx: 0, vy: 0, offsetX: offsets[3].offsetX, offsetY: offsets[3].offsetY, groupId: baseId }
    ];
  }

  private getFormationOffsets(protonCount: number, neutronCount: number): { offsetX: number, offsetY: number }[] {
    const offsets: { offsetX: number, offsetY: number }[] = [];
    const totalNucleons = protonCount + neutronCount;

    if (totalNucleons === 1) {
      offsets.push({ offsetX: 0, offsetY: 0 });
    } else if (totalNucleons === 2) {
      offsets.push({ offsetX: -1.5, offsetY: 0 });
      offsets.push({ offsetX: 1.5, offsetY: 0 });
    } else if (totalNucleons === 3) {
      offsets.push({ offsetX: 0, offsetY: -1.5 });
      offsets.push({ offsetX: -1.5, offsetY: 1.5 });
      offsets.push({ offsetX: 1.5, offsetY: 1.5 });
    } else if (totalNucleons === 4) {
      offsets.push({ offsetX: -1.5, offsetY: -1.5 });
      offsets.push({ offsetX: 1.5, offsetY: 1.5 });
      offsets.push({ offsetX: 1.5, offsetY: -1.5 });
      offsets.push({ offsetX: -1.5, offsetY: 1.5 });
    }

    return offsets;
  }

  private initElectrons(): void {
    // Create many fast-moving electrons in the background
    for (let i = 0; i < 80; i++) {
      this.electrons.push({
        id: i,
        x: Math.random() * 100,
        y: Math.random() * 100,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        opacity: 0.3 + Math.random() * 0.7
      });
    }
  }

  protected onMouseMove(event: MouseEvent): void {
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
    this.updateAtoms();
    this.updateElectrons();

    if (this.animationFrame === null || Date.now() % 2 === 0) {
      this.cdr.detectChanges();
    }
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private updateAtoms(): void {
    this.atoms.forEach(atom => {
      // Calculate distance from mouse
      const dx = atom.x - this.mouseX;
      const dy = atom.y - this.mouseY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // Apply flee force if mouse is nearby
      if (distance < this.FLEE_DISTANCE && distance > 0) {
        const force = (1 - distance / this.FLEE_DISTANCE) * this.FLEE_FORCE;
        atom.vx += (dx / distance) * force;
        atom.vy += (dy / distance) * force;
      }

      // Apply damping
      atom.vx *= 0.98;
      atom.vy *= 0.98;

      // Add slight random drift
      atom.vx += (Math.random() - 0.5) * 0.01;
      atom.vy += (Math.random() - 0.5) * 0.01;

      // Limit maximum velocity
      const speed = Math.sqrt(atom.vx * atom.vx + atom.vy * atom.vy);
      const maxSpeed = 0.5;
      if (speed > maxSpeed) {
        atom.vx = (atom.vx / speed) * maxSpeed;
        atom.vy = (atom.vy / speed) * maxSpeed;
      }

      // Update position
      atom.x += atom.vx;
      atom.y += atom.vy;

      // Wrap around edges
      if (atom.x < -5) atom.x = 105;
      else if (atom.x > 105) atom.x = -5;
      if (atom.y < 20) atom.y = 105;
      else if (atom.y > 105) atom.y = 20;
    });
  }

  private updateElectrons(): void {
    this.electrons.forEach(electron => {
      // Fast movement
      electron.x += electron.vx;
      electron.y += electron.vy;

      // Wrap around edges
      if (electron.x < 0) electron.x = 100;
      else if (electron.x > 100) electron.x = 0;
      if (electron.y < 0) electron.y = 100;
      else if (electron.y > 100) electron.y = 0;
    });
  }
}

