// Parametric pose library for SVG exercise demonstrations.
// Angles in degrees: 0 = pointing down, 90 = pointing right (forward), 180 = up, -90 = left (behind).
import type { PoseKey } from '@/lib/engine/types';

export interface Joints {
  t: number;              // torso (hip -> shoulder)
  th: number; sh: number; // near leg: thigh, shin
  th2?: number; sh2?: number; // far leg (defaults to near leg)
  ua: number; fa: number; // near arm: upper arm, forearm
  ua2?: number; fa2?: number;
  ft?: number;            // foot angle (default 90 = flat, toes forward)
  lift?: number;          // extra vertical lift in px (jumps)
}
export type Anchor = 'foot' | 'hand' | 'hip' | 'shoulder' | 'toe';
export type Limb = 'arms' | 'legs' | 'torso';
export interface PoseDef {
  view: 'side' | 'front';
  anchor: Anchor;
  a: Joints; b: Joints;
  hl: Limb[];
  prop?: 'bar' | 'dumbbell' | 'kettlebell' | 'none';
  scene?: 'bench' | 'seat' | 'pullbar' | 'dipbars' | 'mat' | 'step' | 'none';
  /** keep this body point on the floor by solving the torso angle (push-ups, planks) */
  groundFoot?: boolean;
  loop?: 'yoyo' | 'walk';
}

const stand = { t: 180, th: 0, sh: 0, ua: 0, fa: 0 };

export const POSES: Record<Exclude<PoseKey, 'none'>, PoseDef> = {
  squat: { view: 'side', anchor: 'foot', hl: ['legs'], prop: 'none', scene: 'none',
    a: { ...stand, ua: 85, fa: 85 }, b: { t: 145, th: 82, sh: -32, ua: 75, fa: 75 } },
  hinge: { view: 'side', anchor: 'foot', hl: ['legs', 'torso'], prop: 'bar',
    a: { ...stand }, b: { t: 98, th: 14, sh: -8, ua: 0, fa: 0 } },
  lunge: { view: 'side', anchor: 'foot', hl: ['legs'], prop: 'dumbbell',
    a: { ...stand, th2: 0, sh2: 0 }, b: { t: 180, th: 80, sh: 0, th2: -25, sh2: -95, ua: 0, fa: 0 } },
  press_flat: { view: 'side', anchor: 'hip', hl: ['arms'], prop: 'bar', scene: 'bench',
    a: { t: 90, th: -75, sh: 0, ua: 180, fa: 180 }, b: { t: 90, th: -75, sh: 0, ua: 15, fa: 165 } },
  press_overhead: { view: 'side', anchor: 'foot', hl: ['arms'], prop: 'bar',
    a: { ...stand, ua: 25, fa: 168 }, b: { ...stand, ua: 178, fa: 180 } },
  row: { view: 'side', anchor: 'foot', hl: ['arms', 'torso'], prop: 'dumbbell',
    a: { t: 125, th: 18, sh: -12, ua: 0, fa: 0 }, b: { t: 125, th: 18, sh: -12, ua: -75, fa: 5 } },
  pulldown: { view: 'side', anchor: 'hip', hl: ['arms'], prop: 'bar', scene: 'seat',
    a: { t: 172, th: 90, sh: 0, ua: 168, fa: 178 }, b: { t: 165, th: 90, sh: 0, ua: -20, fa: 150 } },
  pullup: { view: 'side', anchor: 'hand', hl: ['arms'], prop: 'none', scene: 'pullbar',
    a: { t: 180, th: 4, sh: -8, ua: 180, fa: 180 }, b: { t: 178, th: 18, sh: -20, ua: -15, fa: 160 } },
  curl: { view: 'side', anchor: 'foot', hl: ['arms'], prop: 'dumbbell',
    a: { ...stand, ua: 3, fa: 5 }, b: { ...stand, ua: 6, fa: 150 } },
  triceps: { view: 'side', anchor: 'foot', hl: ['arms'], prop: 'none',
    a: { t: 170, th: 4, sh: -4, ua: 8, fa: 150 }, b: { t: 170, th: 4, sh: -4, ua: 8, fa: 4 } },
  raise: { view: 'front', anchor: 'foot', hl: ['arms'], prop: 'dumbbell',
    a: { ...stand, ua: 8, fa: 8 }, b: { ...stand, ua: 88, fa: 92 } },
  fly: { view: 'front', anchor: 'foot', hl: ['arms'], prop: 'none',
    a: { ...stand, ua: 92, fa: 92 }, b: { ...stand, ua: 40, fa: -100 } },
  plank: { view: 'side', anchor: 'foot', hl: ['torso'], scene: 'mat', groundFoot: true,
    a: { t: 96, th: -84, sh: -84, ua: 0, fa: 90 }, b: { t: 98, th: -82, sh: -82, ua: 0, fa: 90 } },
  pushup: { view: 'side', anchor: 'foot', hl: ['arms'], scene: 'mat', groundFoot: true,
    a: { t: 102, th: -78, sh: -78, ua: -12, fa: -12 }, b: { t: 93, th: -87, sh: -87, ua: -75, fa: 10 } },
  crunch: { view: 'side', anchor: 'hip', hl: ['torso'], scene: 'mat',
    a: { t: 92, th: -130, sh: -20, ua: 150, fa: 40 }, b: { t: 58, th: -130, sh: -20, ua: 120, fa: 20 } },
  calf: { view: 'side', anchor: 'toe', hl: ['legs'], scene: 'step',
    a: { ...stand, ft: 100 }, b: { ...stand, ft: 145 } },
  carry: { view: 'side', anchor: 'foot', hl: ['torso', 'arms'], prop: 'dumbbell', loop: 'walk',
    a: { ...stand, th: 18, sh: -4, th2: -16, sh2: -24 }, b: { ...stand, th: -16, sh: -24, th2: 18, sh2: -4 } },
  bridge: { view: 'side', anchor: 'shoulder', hl: ['legs', 'torso'], scene: 'mat',
    a: { t: -92, th: 125, sh: 25, ua: -100, fa: -90 }, b: { t: -72, th: 100, sh: 0, ua: -100, fa: -90 } },
  legext: { view: 'side', anchor: 'hip', hl: ['legs'], scene: 'seat',
    a: { t: 172, th: 90, sh: 5, ua: 10, fa: 60 }, b: { t: 172, th: 90, sh: 85, ua: 10, fa: 60 } },
  legcurl: { view: 'side', anchor: 'hip', hl: ['legs'], scene: 'bench',
    a: { t: 90, th: -90, sh: -90, ua: 150, fa: 100 }, b: { t: 90, th: -90, sh: 150, ua: 150, fa: 100 } },
  jump: { view: 'side', anchor: 'foot', hl: ['legs'],
    a: { t: 140, th: 75, sh: -35, ua: -40, fa: -30 }, b: { t: 180, th: 0, sh: 0, ua: 170, fa: 175, ft: 150, lift: 26 } },
  punch: { view: 'side', anchor: 'foot', hl: ['arms', 'torso'], loop: 'walk',
    a: { t: 172, th: 8, sh: -6, th2: -14, sh2: -8, ua: 30, fa: 160, ua2: 25, fa2: 165 }, b: { t: 168, th: 8, sh: -6, th2: -14, sh2: -8, ua: 92, fa: 90, ua2: 25, fa2: 165 } },
  bike: { view: 'side', anchor: 'hip', hl: ['legs'], scene: 'seat', loop: 'walk',
    a: { t: 155, th: 62, sh: -5, th2: 100, sh2: 35, ua: 120, fa: 100 }, b: { t: 155, th: 100, sh: 35, th2: 62, sh2: -5, ua: 120, fa: 100 } },
  dip: { view: 'side', anchor: 'hand', hl: ['arms'], scene: 'dipbars',
    a: { t: 175, th: -5, sh: -60, ua: 0, fa: 0 }, b: { t: 160, th: -5, sh: -60, ua: -80, fa: 0 } },
};
