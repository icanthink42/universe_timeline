import { Component, signal, Type, computed, ViewChild, ViewContainerRef, effect, ComponentRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { UnobservabilityComponent } from '../events/unobservability/unobservability.component';
import { BigBangComponent } from '../events/big-bang/big-bang.component';
import { FundamentalParticlesComponent } from '../events/fundamental-particles/fundamental-particles.component';
import { ProtonsNeutronsComponent } from '../events/protons-neutrons/protons-neutrons.component';
import { NucleosynthesisComponent } from '../events/nucleosynthesis/nucleosynthesis.component';
import { RecombinationComponent } from '../events/recombination/recombination.component';
import { EventBase } from './event-base';

interface TimelineEventMetadata {
  id: string;
  name: string;
  timeInSeconds: number; // Time from Big Bang in seconds
  timeDisplayMode: 'fromBeginning' | 'ago'; // How to display the time
  color: string;
  icon: string;
  shortDescription: string;
  component: Type<any>;
}

@Component({
  selector: 'app-timeline',
  imports: [CommonModule, UnobservabilityComponent, BigBangComponent, FundamentalParticlesComponent, ProtonsNeutronsComponent, NucleosynthesisComponent, RecombinationComponent],
  templateUrl: './timeline.html',
  styleUrl: './timeline.css',
})
export class Timeline {
  private readonly UNIVERSE_AGE_YEARS = 13_800_000_000;
  private readonly UNIVERSE_AGE_SECONDS = 13_800_000_000 * 365.25 * 24 * 60 * 60; // ~4.36e17 seconds

  @ViewChild('eventContainer', { read: ViewContainerRef }) eventContainer?: ViewContainerRef;

  // Debug mode: allows clicking event markers to jump to them
  protected debugMode: boolean = false;

  // Register events here - sorted by time from beginning (earliest to latest)
  protected events = signal<TimelineEventMetadata[]>([
    {
      ...UnobservabilityComponent.metadata,
      component: UnobservabilityComponent
    },
    {
      ...BigBangComponent.metadata,
      component: BigBangComponent
    },
    {
      ...FundamentalParticlesComponent.metadata,
      component: FundamentalParticlesComponent
    },
    {
      ...ProtonsNeutronsComponent.metadata,
      component: ProtonsNeutronsComponent
    },
    {
      ...NucleosynthesisComponent.metadata,
      component: NucleosynthesisComponent
    },
    {
      ...RecombinationComponent.metadata,
      component: RecombinationComponent
    }
  ]);

  protected currentEventIndex = signal<number>(0);
  protected currentEventComponent = signal<EventBase | null>(null);

  constructor() {
    // Check for debug mode in URL
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      this.debugMode = urlParams.get('debug') === 'true';
    }
  }

  // Computed values
  protected currentEvent = computed(() => {
    return this.events()[this.currentEventIndex()];
  });

  protected canGoNext = computed(() => {
    const hasNextEvent = this.currentEventIndex() < this.events().length - 1;
    const currentComponent = this.currentEventComponent();
    const canContinue = currentComponent ? currentComponent.canContinue() : true;
    return hasNextEvent && canContinue;
  });

  protected canGoPrevious = computed(() => {
    return this.currentEventIndex() > 0;
  });

  protected progress = computed(() => {
    const total = this.events().length;
    const current = this.currentEventIndex() + 1;
    return (current / total) * 100;
  });

  // Calculate position percentage on timeline (0-100) using equal spacing
  protected getEventPosition(index: number): number {
    const totalEvents = this.events().length;
    if (totalEvents <= 1) return 0;
    // Equally space events along the timeline
    return (index / (totalEvents - 1)) * 100;
  }

  // Toggle time display mode for an event
  protected toggleTimeDisplay(index: number): void {
    const currentEvents = this.events();
    const event = currentEvents[index];
    const newMode = event.timeDisplayMode === 'fromBeginning' ? 'ago' : 'fromBeginning';

    // Update the event with new display mode
    const updatedEvents = [...currentEvents];
    updatedEvents[index] = { ...event, timeDisplayMode: newMode };
    this.events.set(updatedEvents);
  }

  protected nextEvent(): void {
    if (this.canGoNext()) {
      this.currentEventIndex.update(i => i + 1);
      this.loadEventComponent();
    }
  }

  protected previousEvent(): void {
    if (this.canGoPrevious()) {
      this.currentEventIndex.update(i => i - 1);
      this.loadEventComponent();
    }
  }

  protected jumpToEvent(index: number): void {
    if (this.debugMode && index >= 0 && index < this.events().length) {
      this.currentEventIndex.set(index);
      this.loadEventComponent();
    }
  }

  private loadEventComponent(): void {
    if (!this.eventContainer) return;

    this.eventContainer.clear();
    const currentEvent = this.currentEvent();
    const componentRef: ComponentRef<any> = this.eventContainer.createComponent(currentEvent.component);

    // Store reference to the component if it extends EventBase
    if (componentRef.instance instanceof EventBase) {
      this.currentEventComponent.set(componentRef.instance);
    } else {
      this.currentEventComponent.set(null);
    }
  }

  ngAfterViewInit(): void {
    // Load initial event component
    setTimeout(() => this.loadEventComponent());
  }

  protected formatTime(timeInSeconds: number, displayMode: 'fromBeginning' | 'ago'): string {
    let value: number;
    let timeFromNow: number;

    if (displayMode === 'fromBeginning') {
      value = timeInSeconds;
      // If time is negative, it's before the beginning
      if (value < 0) {
        return 'before the beginning of the universe';
      }
      return this.formatTimeValue(value, 'after the beginning of the universe');
    } else {
      // Calculate time ago from present
      timeFromNow = this.UNIVERSE_AGE_SECONDS - timeInSeconds;
      return this.formatTimeValue(timeFromNow, 'ago');
    }
  }

  private formatTimeValue(seconds: number, suffix: string): string {
    const absSeconds = Math.abs(seconds);

    // Handle exactly 0
    if (absSeconds === 0) {
      return `0 seconds ${suffix}`;
    }

    // Years (anything above ~1 year)
    if (absSeconds >= 31_557_600) { // 1 year in seconds
      const years = seconds / 31_557_600;
      if (years >= 1_000_000_000) {
        return `${(years / 1_000_000_000).toFixed(2)} billion years ${suffix}`;
      } else if (years >= 1_000_000) {
        return `${(years / 1_000_000).toFixed(2)} million years ${suffix}`;
      } else if (years >= 1_000) {
        return `${(years / 1_000).toFixed(2)} thousand years ${suffix}`;
      } else {
        return `${years.toFixed(2)} years ${suffix}`;
      }
    }
    // Days
    else if (absSeconds >= 86_400) {
      return `${(seconds / 86_400).toFixed(2)} days ${suffix}`;
    }
    // Hours
    else if (absSeconds >= 3_600) {
      return `${(seconds / 3_600).toFixed(2)} hours ${suffix}`;
    }
    // Minutes
    else if (absSeconds >= 60) {
      return `${(seconds / 60).toFixed(2)} minutes ${suffix}`;
    }
    // Seconds
    else if (absSeconds >= 1) {
      return `${seconds.toFixed(3)} seconds ${suffix}`;
    }
    // Milliseconds
    else if (absSeconds >= 1e-3) {
      return `${(seconds * 1e3).toFixed(3)} milliseconds ${suffix}`;
    }
    // Microseconds (10^-6)
    else if (absSeconds >= 1e-6) {
      return `${(seconds * 1e6).toFixed(3)} microseconds ${suffix}`;
    }
    // Nanoseconds
    else if (absSeconds >= 1e-9) {
      return `${(seconds * 1e9).toFixed(3)} nanoseconds ${suffix}`;
    }
    // Picoseconds
    else if (absSeconds >= 1e-12) {
      return `${(seconds * 1e12).toFixed(3)} picoseconds ${suffix}`;
    }
    // Femtoseconds
    else if (absSeconds >= 1e-15) {
      return `${(seconds * 1e15).toFixed(3)} femtoseconds ${suffix}`;
    }
    // Attoseconds
    else if (absSeconds >= 1e-18) {
      return `${(seconds * 1e18).toFixed(3)} attoseconds ${suffix}`;
    }
    // Zeptoseconds
    else if (absSeconds >= 1e-21) {
      return `${(seconds * 1e21).toFixed(3)} zeptoseconds ${suffix}`;
    }
    // Yoctoseconds (smallest SI unit)
    else if (absSeconds >= 1e-24) {
      return `${(seconds * 1e24).toFixed(3)} yoctoseconds ${suffix}`;
    }
    // For Planck time and smaller, use Planck times as unit
    else {
      const planckTime = 5.391e-44; // Planck time in seconds
      const planckTimes = seconds / planckTime;
      return `${planckTimes.toFixed(3)} Planck times ${suffix}`;
    }
  }
}
