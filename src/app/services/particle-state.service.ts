import { Injectable } from '@angular/core';

interface ParticleState {
  id: number;
  shape: 'circle' | 'triangle' | 'square' | 'hexagon' | 'octagon';
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  size: number;
  opacity: number;
  spawnTime?: number;
}

interface NucleonState {
  id: number;
  type: 'proton' | 'neutron';
  x: number;
  y: number;
  vx: number;
  vy: number;
}

@Injectable({
  providedIn: 'root'
})
export class ParticleStateService {
  private particles: ParticleState[] = [];
  private nucleons: NucleonState[] = [];

  setParticles(particles: ParticleState[]): void {
    this.particles = particles.map(p => ({ ...p }));
  }

  getParticles(): ParticleState[] {
    return this.particles.map(p => ({ ...p }));
  }

  hasParticles(): boolean {
    return this.particles.length > 0;
  }

  setNucleons(nucleons: NucleonState[]): void {
    this.nucleons = nucleons.map(n => ({ ...n }));
  }

  getNucleons(): NucleonState[] {
    return this.nucleons.map(n => ({ ...n }));
  }

  hasNucleons(): boolean {
    return this.nucleons.length > 0;
  }
}

