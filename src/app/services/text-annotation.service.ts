import { Injectable } from '@angular/core';

export interface TextAnnotation {
  id: string;
  text: string;
  x: number;
  y: number;
  align: 'start' | 'middle' | 'end';
  opacity: number;
  color: string;
}

export interface ArrowIndicator {
  id: string;
  x: number;
  y: number;
  opacity: number;
  color: string;
  clickable?: boolean;
}

export interface TextPhaseConfig {
  texts: Array<{
    id: string;
    text: string;
    x?: number;
    y: number;
    align?: 'start' | 'middle' | 'end';
    delay: number; // seconds to wait before showing
    fadeDuration?: number; // seconds to fade in
  }>;
  arrow?: {
    id: string;
    x?: number;
    y: number;
    delay: number;
    clickable?: boolean;
  };
}

@Injectable({
  providedIn: 'root'
})
export class TextAnnotationService {
  private currentPhase: number = 0;
  private phaseStartTime: number = 0;
  private phases: TextPhaseConfig[] = [];
  private onPhaseChange?: (phase: number) => void;

  constructor() {}

  initPhases(phases: TextPhaseConfig[], onPhaseChange?: (phase: number) => void): void {
    this.phases = phases;
    this.onPhaseChange = onPhaseChange;
    this.currentPhase = 0;
    this.phaseStartTime = 0;
  }

  setPhaseStartTime(time: number): void {
    this.phaseStartTime = time;
  }

  updateAnnotations(
    elapsedSeconds: number,
    currentTexts: TextAnnotation[],
    currentArrows: ArrowIndicator[]
  ): { texts: TextAnnotation[], arrows: ArrowIndicator[] } {
    if (this.phaseStartTime === 0 || this.currentPhase >= this.phases.length) {
      return { texts: currentTexts, arrows: currentArrows };
    }

    const timeSincePhaseStart = elapsedSeconds - this.phaseStartTime;
    const phase = this.phases[this.currentPhase];

    // Update texts
    phase.texts.forEach(textConfig => {
      if (timeSincePhaseStart >= textConfig.delay) {
        const existing = currentTexts.find(t => t.id === textConfig.id);
        const fadeDuration = textConfig.fadeDuration || 1;
        const fadeProgress = Math.min(1, (timeSincePhaseStart - textConfig.delay) / fadeDuration);

        if (!existing) {
          currentTexts.push({
            id: textConfig.id,
            text: textConfig.text,
            x: textConfig.x ?? 50,
            align: textConfig.align ?? 'middle',
            y: textConfig.y,
            opacity: fadeProgress,
            color: this.randomColor()
          });
        } else if (existing.opacity < 1) {
          existing.opacity = fadeProgress;
        }
      }
    });

    // Update arrow
    if (phase.arrow && timeSincePhaseStart >= phase.arrow.delay) {
      const existing = currentArrows.find(a => a.id === phase.arrow!.id);
      const fadeProgress = Math.min(1, timeSincePhaseStart - phase.arrow.delay);

      if (!existing) {
        currentArrows.push({
          id: phase.arrow.id,
          x: phase.arrow.x ?? 50,
          y: phase.arrow.y,
          opacity: fadeProgress,
          color: '#ffffff',
          clickable: phase.arrow.clickable ?? false
        });
      } else if (existing.opacity < 1) {
        existing.opacity = fadeProgress;
      }
    }

    return { texts: currentTexts, arrows: currentArrows };
  }

  nextPhase(): { texts: TextAnnotation[], arrows: ArrowIndicator[] } {
    if (this.currentPhase < this.phases.length - 1) {
      this.currentPhase++;
      if (this.onPhaseChange) {
        this.onPhaseChange(this.currentPhase);
      }
      return { texts: [], arrows: [] };
    }
    return { texts: [], arrows: [] };
  }

  getCurrentPhase(): number {
    return this.currentPhase;
  }

  reset(): void {
    this.currentPhase = 0;
    this.phaseStartTime = 0;
  }

  private randomColor(): string {
    const colors = [
      '#ff3366', '#33ff66', '#3366ff', '#ff33ff', '#ffff33', '#33ffff',
      '#ff6633', '#66ff33', '#3366ff', '#ff3399', '#99ff33', '#33ff99'
    ];
    return colors[Math.floor(Math.random() * colors.length)];
  }
}

