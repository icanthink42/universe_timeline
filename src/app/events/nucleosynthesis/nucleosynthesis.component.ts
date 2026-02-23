import { Component, OnInit, OnDestroy, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EventBase } from '../../timeline/event-base';
import { ParticleStateService } from '../../services/particle-state.service';
import { TextAnnotationService, TextAnnotation, ArrowIndicator } from '../../services/text-annotation.service';

interface Nucleon {
  id: number;
  type: 'proton' | 'neutron';
  x: number;
  y: number;
  vx: number;
  vy: number;
  opacity: number;
  groupId?: number;
  groupStartTime?: number;
  isFormed?: boolean;
  offsetX?: number;
  offsetY?: number;
  isFreeNeutron?: boolean;
  formationTime?: number;
}


@Component({
  selector: 'app-nucleosynthesis',
  imports: [CommonModule],
  templateUrl: './nucleosynthesis.component.html',
  styleUrl: './nucleosynthesis.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NucleosynthesisComponent extends EventBase implements OnInit, OnDestroy {
  static readonly metadata = {
    id: 'nucleosynthesis',
    name: 'Nucleosynthesis',
    timeInSeconds: 180, // 3 minutes
    timeDisplayMode: 'fromBeginning' as const,
    color: '#ffcc00',
    icon: '🟣',
    shortDescription: 'Formation of the first atoms',
  };

  protected nucleons: Nucleon[] = [];
  protected textAnnotations: TextAnnotation[] = [];
  protected arrowIndicators: ArrowIndicator[] = [];
  private animationFrame: number | null = null;
  private mouseX: number = -1000;
  private mouseY: number = -1000;
  private readonly FLEE_DISTANCE = 3;
  private readonly FLEE_FORCE = 0.3;
  private startTime: number = 0;
  private animationPhase: 'nucleons' | 'grouping' | 'atoms' = 'nucleons';
  private lastMouseUpdate = 0;
  private formedGroups = new Set<number>();
  private allNucleiFormedTime: number = 0;
  protected textPhase: number = 0; // 0 = initial texts, 1 = time texts
  private phaseStartTimeSet: boolean = false;

  constructor(
    private cdr: ChangeDetectorRef,
    private particleStateService: ParticleStateService,
    private textAnnotationService: TextAnnotationService
  ) {
    super();
  }

  ngOnInit(): void {
    this.initNucleons();
    this.initTextPhases();
    this.startTime = Date.now();
    this.animate();
  }

  private initTextPhases(): void {
    this.textAnnotationService.initPhases([
      // Phase 0: Initial formation texts
      {
        texts: [
          { id: 'text1', text: 'The universe cools enough for nuclei,\nthe core of atoms, to form.', y: 30, delay: 0 },
          { id: 'text2', text: 'Only hydrogen and helium nuclei\nform at this point.', y: 39, delay: 3 },
          { id: 'text3', text: 'These nuclei still don\'t have\ntheir electron clouds.', y: 48, delay: 6 },
          { id: 'text4', text: 'It will take much longer for\nanything more complex to form.', y: 57, delay: 9 }
        ],
        arrow: { id: 'arrow1', y: 65, delay: 12, clickable: true }
      },
      // Phase 1: Time scale texts
      {
        texts: [
          { id: 'time1', text: 'It took 3 minutes to reach this point.', y: 45, delay: 0 },
          { id: 'time2', text: 'The universe will remain in this state\nfor another 380,000 years.', y: 55, delay: 3 }
        ]
      }
    ], (phase) => {
      this.textPhase = phase;
    });
  }

  ngOnDestroy(): void {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }
  }

  private initNucleons(): void {
    if (this.particleStateService.hasNucleons()) {
      const savedNucleons = this.particleStateService.getNucleons();
      this.nucleons = savedNucleons.map((n, i) => ({
        id: i,
        type: n.type,
        x: n.x,
        y: n.y,
        vx: n.vx,
        vy: n.vy,
        opacity: 1
      }));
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
    const elapsedSeconds = (Date.now() - this.startTime) / 1000;

    // Phase 1: Nucleons float (0-2s)
    if (elapsedSeconds < 2) {
      this.animationPhase = 'nucleons';
      this.updateNucleons();
    }
    // Phase 2: Sporadic grouping (2-12s)
    else if (elapsedSeconds < 12) {
      if (this.animationPhase === 'nucleons') {
        this.assignGroups();
        this.animationPhase = 'grouping';
      }
      this.groupNucleonsSporadically(elapsedSeconds);
      this.updateFormedNucleons();
    }
    // Phase 3: Show only formed atoms
    else {
      if (this.animationPhase === 'grouping') {
        this.nucleons = this.nucleons.filter(n => n.isFormed);
        this.animationPhase = 'atoms';
        this.allNucleiFormedTime = elapsedSeconds;
      }
      this.updateFormedNucleons();
      this.updateTextAnnotations(elapsedSeconds);
    }

    if (this.animationFrame === null || Date.now() % 2 === 0) {
      this.cdr.detectChanges();
    }
    this.animationFrame = requestAnimationFrame(this.animate);
  };

  private assignGroups(): void {
    const assigned = new Set<number>();
    let groupId = 0;

    // Separate protons and neutrons
    const protons = this.nucleons.filter(n => n.type === 'proton');
    const neutrons = this.nucleons.filter(n => n.type === 'neutron');

    // Strategy: Use up all neutrons by forming Helium-4 and some deuterium
    // Remaining protons become Hydrogen-1

    const availableNeutrons = [...neutrons];

    // Phase 1: Form Helium-4 (2 protons + 2 neutrons) - most stable
    for (let i = 0; i < protons.length - 1; i++) {
      const proton1 = protons[i];
      if (assigned.has(proton1.id)) continue;

      // Need 2 neutrons for Helium-4
      if (availableNeutrons.filter(n => !assigned.has(n.id)).length < 2) break;

      // Find another nearby proton
      const proton2 = protons.find((p, idx) =>
        idx > i && !assigned.has(p.id) &&
        Math.hypot(p.x - proton1.x, p.y - proton1.y) < 25
      );

      if (!proton2) continue;

      // Find 2 nearest neutrons
      const nearbyNeutrons = availableNeutrons
        .filter(n => !assigned.has(n.id))
        .sort((a, b) => {
          const distA = Math.hypot(a.x - proton1.x, a.y - proton1.y);
          const distB = Math.hypot(b.x - proton1.x, b.y - proton1.y);
          return distA - distB;
        })
        .slice(0, 2);

      if (nearbyNeutrons.length === 2) {
        // Form Helium-4
        const startTime = 2 + Math.random() * 10;
        proton1.groupId = groupId;
        proton1.groupStartTime = startTime;
        proton2.groupId = groupId;
        proton2.groupStartTime = startTime;
        assigned.add(proton1.id);
        assigned.add(proton2.id);

        nearbyNeutrons.forEach(n => {
          n.groupId = groupId;
          n.groupStartTime = startTime;
          assigned.add(n.id);
        });

        groupId++;
      }
    }

    // Phase 2: Form some Deuterium (1 proton + 1 neutron) with remaining neutrons
    const remainingNeutrons = availableNeutrons.filter(n => !assigned.has(n.id));
    for (const neutron of remainingNeutrons) {
      const nearbyProton = protons.find(p =>
        !assigned.has(p.id) &&
        Math.hypot(p.x - neutron.x, p.y - neutron.y) < 25
      );

      if (nearbyProton) {
        const startTime = 2 + Math.random() * 10;
        nearbyProton.groupId = groupId;
        nearbyProton.groupStartTime = startTime;
        neutron.groupId = groupId;
        neutron.groupStartTime = startTime;
        assigned.add(nearbyProton.id);
        assigned.add(neutron.id);
        groupId++;
      }
    }

    // Phase 3: Remaining protons become Hydrogen-1
    for (const proton of protons) {
      if (!assigned.has(proton.id)) {
        proton.groupId = groupId;
        proton.groupStartTime = 2 + Math.random() * 10;
        assigned.add(proton.id);
        groupId++;
      }
    }

    // Phase 4: Any leftover neutrons (free neutrons - unstable but exist briefly)
    for (const neutron of neutrons) {
      if (!assigned.has(neutron.id)) {
        neutron.groupId = groupId;
        neutron.groupStartTime = 2 + Math.random() * 10;
        assigned.add(neutron.id);
        groupId++;
      }
    }
  }

  private groupNucleonsSporadically(elapsedSeconds: number): void {
    // Calculate group centers for unformed nucleons only
    const groupCenters = new Map<number, { x: number; y: number; count: number }>();

    this.nucleons.forEach(nucleon => {
      if (nucleon.isFormed) {
        if (nucleon.groupId !== undefined) {
          this.formedGroups.add(nucleon.groupId);
        }
        return;
      }

      if (nucleon.groupId !== undefined && nucleon.groupStartTime !== undefined) {
        if (!groupCenters.has(nucleon.groupId)) {
          groupCenters.set(nucleon.groupId, { x: 0, y: 0, count: 0 });
        }
        const center = groupCenters.get(nucleon.groupId)!;
        center.x += nucleon.x;
        center.y += nucleon.y;
        center.count++;
      }
    });

    groupCenters.forEach(center => {
      center.x /= center.count;
      center.y /= center.count;
    });

    // Update unformed nucleons only
    this.nucleons.forEach(nucleon => {
      if (nucleon.isFormed) return;

      // Normal physics for nucleons without a group or not yet started
      if (nucleon.groupId === undefined || nucleon.groupStartTime === undefined || elapsedSeconds < nucleon.groupStartTime) {
        this.applyNucleonPhysics(nucleon);
        return;
      }

      // Grouping behavior
      const timeSinceStart = elapsedSeconds - nucleon.groupStartTime;
      const pullStrength = Math.min(timeSinceStart * 0.2, 0.4);

      const center = groupCenters.get(nucleon.groupId);
      if (center) {
        const dx = center.x - nucleon.x;
        const dy = center.y - nucleon.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        nucleon.vx += (dx / (distance + 0.1)) * pullStrength;
        nucleon.vy += (dy / (distance + 0.1)) * pullStrength;

        // Form atom when nucleons are close together
        if (distance < 2 && timeSinceStart > 0.5 && !this.formedGroups.has(nucleon.groupId)) {
          this.formAtomGroup(nucleon.groupId);
          this.formedGroups.add(nucleon.groupId);
        }
      }

      this.applyNucleonPhysics(nucleon);
    });
  }

  private applyNucleonPhysics(nucleon: Nucleon): void {
    const dx = nucleon.x - this.mouseX;
    const dy = nucleon.y - this.mouseY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < this.FLEE_DISTANCE && distance > 0) {
      const force = (1 - distance / this.FLEE_DISTANCE) * this.FLEE_FORCE;
      nucleon.vx += (dx / distance) * force;
      nucleon.vy += (dy / distance) * force;
    }

    nucleon.vx *= 0.98;
    nucleon.vy *= 0.98;
    nucleon.vx += (Math.random() - 0.5) * 0.01;
    nucleon.vy += (Math.random() - 0.5) * 0.01;

    const speed = Math.sqrt(nucleon.vx * nucleon.vx + nucleon.vy * nucleon.vy);
    const maxSpeed = 0.5;
    if (speed > maxSpeed) {
      nucleon.vx = (nucleon.vx / speed) * maxSpeed;
      nucleon.vy = (nucleon.vy / speed) * maxSpeed;
    }

    nucleon.x += nucleon.vx;
    nucleon.y += nucleon.vy;

    if (nucleon.x < -5) nucleon.x = 105;
    else if (nucleon.x > 105) nucleon.x = -5;
    if (nucleon.y < -5) nucleon.y = 105;
    else if (nucleon.y > 105) nucleon.y = -5;
  }

  private formAtomGroup(groupId: number): void {
    const groupNucleons = this.nucleons.filter(n => n.groupId === groupId && !n.isFormed);

    if (groupNucleons.length === 0) return;

    const avgX = groupNucleons.reduce((sum, n) => sum + n.x, 0) / groupNucleons.length;
    const avgY = groupNucleons.reduce((sum, n) => sum + n.y, 0) / groupNucleons.length;
    const avgVx = groupNucleons.reduce((sum, n) => sum + n.vx, 0) / groupNucleons.length;
    const avgVy = groupNucleons.reduce((sum, n) => sum + n.vy, 0) / groupNucleons.length;

    const margin = 10;
    const clampedX = Math.max(margin, Math.min(100 - margin, avgX));
    const clampedY = Math.max(25, Math.min(85, avgY));

    const protons = groupNucleons.filter(n => n.type === 'proton');
    const neutrons = groupNucleons.filter(n => n.type === 'neutron');

    // Sort to ensure consistent ordering: protons first, then neutrons
    const sortedNucleons = [...protons, ...neutrons];

    // Calculate offsets for each nucleon based on formation pattern
    const offsets = this.getFormationOffsets(protons.length, neutrons.length);

    // Check if this is a free neutron (unstable, will decay)
    const isFreeNeutron = groupNucleons.length === 1 && groupNucleons[0].type === 'neutron';

    sortedNucleons.forEach((nucleon, index) => {
      nucleon.isFormed = true;
      nucleon.x = clampedX;
      nucleon.y = clampedY;
      nucleon.vx = avgVx;
      nucleon.vy = avgVy;
      nucleon.opacity = 1;
      nucleon.offsetX = offsets[index].offsetX;
      nucleon.offsetY = offsets[index].offsetY;

      if (isFreeNeutron) {
        nucleon.isFreeNeutron = true;
        nucleon.formationTime = Date.now();
      }
    });
  }

  private getFormationOffsets(protonCount: number, neutronCount: number): { offsetX: number, offsetY: number }[] {
    const offsets: { offsetX: number, offsetY: number }[] = [];
    const totalNucleons = protonCount + neutronCount;

    if (totalNucleons === 1) {
      // Single nucleon at center (Hydrogen-1 or free neutron)
      offsets.push({ offsetX: 0, offsetY: 0 });
    } else if (totalNucleons === 2) {
      // Deuterium: proton left, neutron right
      offsets.push({ offsetX: -1.5, offsetY: 0 }); // Proton
      offsets.push({ offsetX: 1.5, offsetY: 0 });  // Neutron (or 2nd proton)
    } else if (totalNucleons === 3) {
      // Helium-3: protons first (top, bottom-left), then neutron (bottom-right)
      offsets.push({ offsetX: 0, offsetY: -1.5 });    // Proton 1 (top)
      offsets.push({ offsetX: -1.5, offsetY: 1.5 });  // Proton 2 (bottom-left)
      offsets.push({ offsetX: 1.5, offsetY: 1.5 });   // Neutron (bottom-right)
    } else if (totalNucleons === 4) {
      // Helium-4: P (top-left), P (bottom-right), N (top-right), N (bottom-left)
      // Ordered as: protons first, neutrons second
      offsets.push({ offsetX: -1.5, offsetY: -1.5 }); // Proton 1 (top-left)
      offsets.push({ offsetX: 1.5, offsetY: 1.5 });   // Proton 2 (bottom-right)
      offsets.push({ offsetX: 1.5, offsetY: -1.5 });  // Neutron 1 (top-right)
      offsets.push({ offsetX: -1.5, offsetY: 1.5 });  // Neutron 2 (bottom-left)
    }

    return offsets;
  }

  private updateNucleons(): void {
    this.nucleons.forEach(nucleon => {
      if (nucleon.isFormed) return;
      this.applyNucleonPhysics(nucleon);
    });
  }

  private updateFormedNucleons(): void {
    // Group formed nucleons by groupId
    const groups = new Map<number, Nucleon[]>();
    this.nucleons.filter(n => n.isFormed).forEach(nucleon => {
      if (nucleon.groupId !== undefined) {
        if (!groups.has(nucleon.groupId)) {
          groups.set(nucleon.groupId, []);
        }
        groups.get(nucleon.groupId)!.push(nucleon);
      }
    });

    // Update each group as a unit
    groups.forEach(groupNucleons => {
      if (groupNucleons.length === 0) return;

      // Use the first nucleon as the group center reference
      const center = groupNucleons[0];

      // Fade out free neutrons over 5 seconds
      if (center.isFreeNeutron && center.formationTime !== undefined) {
        const timeSinceFormation = (Date.now() - center.formationTime) / 1000;
        const fadeStart = 3; // Start fading after 3 seconds
        const fadeDuration = 5; // Fade over 5 seconds

        if (timeSinceFormation > fadeStart) {
          const fadeProgress = (timeSinceFormation - fadeStart) / fadeDuration;
          center.opacity = Math.max(0, 1 - fadeProgress);

          // If fully faded, mark for removal
          if (center.opacity <= 0) {
            return;
          }
        }
      }

      const dx = center.x - this.mouseX;
      const dy = center.y - this.mouseY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < this.FLEE_DISTANCE && distance > 0) {
        const force = (1 - distance / this.FLEE_DISTANCE) * this.FLEE_FORCE;
        center.vx += (dx / distance) * force;
        center.vy += (dy / distance) * force;
      }

      center.vx *= 0.98;
      center.vy *= 0.98;
      center.vx += (Math.random() - 0.5) * 0.01;
      center.vy += (Math.random() - 0.5) * 0.01;

      const speed = Math.sqrt(center.vx * center.vx + center.vy * center.vy);
      const maxSpeed = 0.5;
      if (speed > maxSpeed) {
        center.vx = (center.vx / speed) * maxSpeed;
        center.vy = (center.vy / speed) * maxSpeed;
      }

      center.x += center.vx;
      center.y += center.vy;

      if (center.x < -5) center.x = 105;
      else if (center.x > 105) center.x = -5;
      if (center.y < -5) center.y = 105;
      else if (center.y > 105) center.y = -5;

      // Update all other nucleons in the group to follow the center
      groupNucleons.slice(1).forEach(nucleon => {
        nucleon.x = center.x;
        nucleon.y = center.y;
        nucleon.vx = center.vx;
        nucleon.vy = center.vy;
        nucleon.opacity = center.opacity; // Match opacity for fading
      });
    });

    // Remove faded free neutrons
    this.nucleons = this.nucleons.filter(n => !n.isFreeNeutron || n.opacity > 0);
  }

  protected getFormedNucleons(): Nucleon[] {
    return this.nucleons.filter(n => n.isFormed);
  }

  protected getUnformedNucleons(): Nucleon[] {
    return this.nucleons.filter(n => !n.isFormed);
  }

  protected onArrowClick(): void {
    // Start fade out animation
    const fadeOutDuration = 500; // ms
    const fadeOutStart = Date.now();

    const fadeOut = () => {
      const elapsed = Date.now() - fadeOutStart;
      const progress = Math.min(1, elapsed / fadeOutDuration);

      this.textAnnotations.forEach(t => {
        t.opacity = 1 - progress;
      });
      this.arrowIndicators.forEach(a => {
        a.opacity = 1 - progress;
      });

      // Trigger change detection for smooth fade
      this.cdr.detectChanges();

      if (progress < 1) {
        requestAnimationFrame(fadeOut);
      } else {
        // Fade out complete, switch phase
        this.textAnnotationService.nextPhase();
        this.textAnnotations = [];
        this.arrowIndicators = [];
        // Reset for new phase
        const currentElapsed = (Date.now() - this.startTime) / 1000;
        this.textAnnotationService.setPhaseStartTime(currentElapsed);
        this.allNucleiFormedTime = currentElapsed;
        this.phaseStartTimeSet = true;
        this.cdr.detectChanges();
      }
    };

    fadeOut();
  }

  private updateTextAnnotations(elapsedSeconds: number): void {
    if (this.allNucleiFormedTime === 0) return;

    // Set phase start time once when nuclei first form
    if (!this.phaseStartTimeSet) {
      this.textAnnotationService.setPhaseStartTime(this.allNucleiFormedTime);
      this.phaseStartTimeSet = true;
    }

    const result = this.textAnnotationService.updateAnnotations(
      elapsedSeconds,
      this.textAnnotations,
      this.arrowIndicators
    );

    this.textAnnotations = result.texts;
    this.arrowIndicators = result.arrows;
  }
}

