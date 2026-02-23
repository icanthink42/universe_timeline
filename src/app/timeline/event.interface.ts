export interface TimelineEvent {
  id: string;
  name: string;
  timeInSeconds: number; // Time in seconds from the Big Bang (0 = Big Bang)
  timeDisplayMode: 'fromBeginning' | 'ago'; // How to display the time
  color: string;
  shortDescription: string;
  detailedContent: string; // Can contain HTML
  icon?: string; // Optional emoji or icon
}

