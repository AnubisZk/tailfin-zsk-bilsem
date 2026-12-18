/** Physical paint colors. The simulator and hangar use the same recipes. */
export interface PaintScheme {
  readonly name: string;
  readonly base: string;
  readonly shadow: string;
  readonly stripe: string;
  readonly trim: string;
  readonly foil: string;
  readonly motif: 'sweep' | 'ribbon' | 'chevron';
}

export const LIVERIES = {
  ash: {
    name: 'Air Mobility',
    base: '#777f87',
    shadow: '#32393f',
    stripe: '#4d575e',
    trim: '#d19a36',
    foil: '#ebc36c',
    motif: 'chevron',
  },
  cobalt: {
    name: 'Cobalt Sprint',
    base: '#16316b',
    shadow: '#101c37',
    stripe: '#156be1',
    trim: '#ff5621',
    foil: '#ffbc57',
    motif: 'sweep',
  },
  midnight: {
    name: 'Midnight Gold',
    base: '#10243e',
    shadow: '#071832',
    stripe: '#234766',
    trim: '#c9672e',
    foil: '#efc082',
    motif: 'sweep',
  },
  glacier: {
    name: 'Glacier',
    base: '#074657',
    shadow: '#082734',
    stripe: '#107f90',
    trim: '#1bc5c0',
    foil: '#aefff2',
    motif: 'ribbon',
  },
  meridian: {
    name: 'Meridian',
    base: '#76172e',
    shadow: '#3a0b23',
    stripe: '#bc183c',
    trim: '#f24439',
    foil: '#ffc49a',
    motif: 'chevron',
  },
} as const satisfies Record<string, PaintScheme>;

export type LiveryId = keyof typeof LIVERIES;

export interface Marking {
  readonly visible: boolean;
  readonly text: string;
}

export interface Insignia {
  readonly airline: Marking;
  readonly github: Marking;
  readonly x: Marking;
}

export interface AircraftFinish extends Insignia {
  readonly livery: LiveryId;
}

export const CREATOR: Insignia = {
  airline: { visible: true, text: 'FELIX YANG' },
  github: { visible: true, text: 'felixpy' },
  x: { visible: true, text: 'gofelixpy' },
};

/** Altıeylül BİLSEM symbol, relative to the asset root. */
export const CLUB_LOGO_ASSET = 'brand/altieylul-bilsem-full.png';

/** Factory markings for the Altıeylül BİLSEM fleet. */
export const CLUB_MARKS: Insignia = {
  airline: { visible: true, text: 'ALTIEYLÜL BİLSEM' },
  github: { visible: true, text: 'ZSKpowered' },
  x: { visible: false, text: '' },
};

export const TAILFIN_MARKS: Insignia = {
  airline: { visible: true, text: 'TAILFIN' },
  github: { visible: false, text: CREATOR.github.text },
  x: { visible: false, text: CREATOR.x.text },
};
