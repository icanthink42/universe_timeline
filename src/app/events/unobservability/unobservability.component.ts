import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EventBase } from '../../timeline/event-base';

@Component({
  selector: 'app-unobservability',
  imports: [CommonModule],
  templateUrl: './unobservability.component.html',
  styleUrl: './unobservability.component.css',
})
export class UnobservabilityComponent extends EventBase {
  static readonly metadata = {
    id: 'unobservability',
    name: 'Unobservability',
    timeInSeconds: -1e-43, // Before the Planck time (unobservable era)
    timeDisplayMode: 'fromBeginning' as const,
    color: '#000000',
    icon: '⚫',
    shortDescription: 'Beyond the observable universe',
  };

  constructor() {
    super();
    // Example: require user to click something before continuing
    // this.canContinue.set(false);
  }

  // Example method that an event could call to enable continuation
  protected acknowledgeUnknown(): void {
    this.canContinue.set(true);
  }
}

