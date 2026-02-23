import { Component, signal } from '@angular/core';
import { Timeline } from './timeline/timeline';

@Component({
  selector: 'app-root',
  imports: [Timeline],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('universe-timeline');
}
