export interface MasterShade {
  id: string;
  brand: 'Asian Paints' | 'Birla Opus';
  code: string;
  name: string;
  hex: string;
  family: string;
  tonality?: string;
  temperature?: string;
  r?: number;
  g?: number;
  b?: number;
}

export type MasterShadeBrand = 'All' | 'Asian Paints' | 'Birla Opus';
