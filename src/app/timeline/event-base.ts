import { signal, WritableSignal } from '@angular/core';

/**
 * Base class for all timeline event components
 * Provides common functionality like canContinue control
 */
export abstract class EventBase {
  /**
   * Controls whether the user can proceed to the next event
   * Events can set this to false to require interaction before continuing
   */
  public canContinue: WritableSignal<boolean> = signal(true);
}

