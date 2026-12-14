// Sports catalog: one data entry per sport. Adding a sport = adding one entry here (no other code changes).
// q: how much the sport depends on each athletic quality (1 = useful, 2 = important, 3 = decisive).
// legLoad / upperLoad: how much a sport session itself fatigues that region (0..2), used for scheduling.
import type { Muscle, Pattern } from '../types';
import type { Quality } from './qualities';

type L = { en: string; nl: string };
type QW = Partial<Record<Quality, number>>;
export type Energy = 'aerobic' | 'mixed' | 'anaerobic' | 'alactic';
export type SportCategory = 'combat' | 'team' | 'racket' | 'endurance' | 'strength' | 'board' | 'other';
export interface RoleOption { id: string; name: L; q?: QW; energy?: Energy }
export interface RoleGroup { id: 'position' | 'discipline' | 'style' | 'distance' | 'level_class'; name: L; options: RoleOption[] }
export interface SportDef {
  id: string; name: L; cat: SportCategory; energy: Energy; q: QW;
  muscles: Muscle[]; patterns: Pattern[]; legLoad: 0 | 1 | 2; upperLoad: 0 | 1 | 2;
  roles?: RoleGroup[];
  /** combat sports: default round length (min) and rounds */
  rounds?: { n: number; min: number };
  /** sport-specific tests worth doing (ids from tests.ts) */
  tests?: string[];
}

const o = (id: string, en: string, nl: string, q?: QW, energy?: Energy): RoleOption => ({ id, name: { en, nl }, q, energy });
const POS: L = { en: 'Position', nl: 'Positie' };
const DISC: L = { en: 'Discipline', nl: 'Discipline' };
const STYLE: L = { en: 'Style', nl: 'Stijl' };
const DIST: L = { en: 'Distance', nl: 'Afstand' };

const COMBAT_STYLE = (extra: RoleOption[] = []): RoleGroup => ({ id: 'style', name: STYLE, options: [
  o('pressure', 'Pressure fighter', 'Drukvechter', { work_capacity: 2, anaerobic_capacity: 1, functional_strength: 1 }),
  o('outfighter', 'Out-fighter / mover', 'Afstandsvechter / beweger', { footwork: 2, lateral_speed: 1, aerobic_capacity: 1 }),
  o('counter', 'Counter-fighter', 'Counteraar', { reaction: 2, eye_hand: 1, rfd: 1 }),
  ...extra] });

export const CATALOG: SportDef[] = [
  // ───────── COMBAT ─────────
  { id: 'boxing', name: { en: 'Boxing', nl: 'Boksen' }, cat: 'combat', energy: 'mixed', rounds: { n: 3, min: 3 },
    q: { explosive_power: 3, reaction: 3, rotational_power: 3, footwork: 3, anaerobic_capacity: 2, aerobic_capacity: 2, eye_hand: 2, core_stability: 2, rfd: 2, shoulder_mobility: 1 },
    muscles: ['back', 'abs', 'shoulders', 'glutes'], patterns: ['core', 'horizontal_pull'], legLoad: 1, upperLoad: 2,
    roles: [COMBAT_STYLE(), { id: 'level_class', name: { en: 'Weight class', nl: 'Gewichtsklasse' }, options: [
      o('light', 'Light (≤ 64 kg)', 'Licht (≤ 64 kg)', { relative_strength: 1, footwork: 1 }), o('middle', 'Middle (64–81 kg)', 'Midden (64–81 kg)'),
      o('heavy', 'Heavy (> 81 kg)', 'Zwaar (> 81 kg)', { max_strength: 1, explosive_power: 1 })] }],
    tests: ['reaction_tap', 'med_ball_throw', 'broad_jump', 'grip'] },
  { id: 'kickboxing', name: { en: 'Kickboxing', nl: 'Kickboksen' }, cat: 'combat', energy: 'mixed', rounds: { n: 3, min: 3 },
    q: { hip_mobility: 3, dynamic_balance: 3, explosive_power: 2, rotational_power: 2, anaerobic_capacity: 2, aerobic_capacity: 2, reaction: 2, footwork: 2 },
    muscles: ['abs', 'glutes', 'back', 'hamstrings'], patterns: ['core', 'lunge'], legLoad: 2, upperLoad: 2, roles: [COMBAT_STYLE()], tests: ['single_leg_balance', 'reaction_tap', 'broad_jump'] },
  { id: 'mma', name: { en: 'MMA', nl: 'MMA' }, cat: 'combat', energy: 'mixed', rounds: { n: 3, min: 5 },
    q: { functional_strength: 3, grip: 3, explosive_power: 3, work_capacity: 3, anaerobic_capacity: 2, aerobic_capacity: 2, rotational_power: 2, core_stability: 2, reaction: 2 },
    muscles: ['back', 'abs', 'glutes', 'forearms'], patterns: ['horizontal_pull', 'core', 'carry'], legLoad: 2, upperLoad: 2,
    roles: [{ id: 'style', name: STYLE, options: [o('striker', 'Striker', 'Striker', { reaction: 1, footwork: 1, rotational_power: 1 }), o('grappler', 'Grappler / wrestler', 'Grappler / worstelaar', { grip: 1, isometric: 1, max_strength: 1 }), o('all_round', 'All-round', 'Allround')] }],
    tests: ['grip', 'pull_up_test', 'broad_jump'] },
  { id: 'muay_thai', name: { en: 'Muay Thai', nl: 'Muay Thai' }, cat: 'combat', energy: 'mixed', rounds: { n: 5, min: 3 },
    q: { hip_mobility: 3, dynamic_balance: 3, rotational_power: 3, explosive_power: 2, anaerobic_capacity: 2, core_stability: 2, tendon: 1, grip: 1 },
    muscles: ['glutes', 'abs', 'calves', 'back'], patterns: ['core', 'lunge'], legLoad: 2, upperLoad: 2, roles: [COMBAT_STYLE()], tests: ['single_leg_balance', 'med_ball_throw'] },
  { id: 'judo', name: { en: 'Judo', nl: 'Judo' }, cat: 'combat', energy: 'mixed',
    q: { grip: 3, dynamic_balance: 3, functional_strength: 3, explosive_power: 2, isometric: 2, anaerobic_capacity: 2, core_stability: 2 },
    muscles: ['back', 'forearms', 'glutes', 'abs'], patterns: ['horizontal_pull', 'vertical_pull', 'hinge'], legLoad: 2, upperLoad: 2,
    roles: [{ id: 'level_class', name: { en: 'Weight class', nl: 'Gewichtsklasse' }, options: [o('light', 'Light', 'Licht', { relative_strength: 1 }), o('middle', 'Middle', 'Midden'), o('heavy', 'Heavy', 'Zwaar', { max_strength: 1 })] }],
    tests: ['grip', 'pull_up_test'] },
  { id: 'karate', name: { en: 'Karate', nl: 'Karate' }, cat: 'combat', energy: 'mixed',
    q: { reaction: 3, acceleration: 2, limb_coordination: 3, explosive_power: 2, hip_mobility: 2, dynamic_balance: 2, footwork: 2 },
    muscles: ['glutes', 'abs', 'quads', 'shoulders'], patterns: ['core', 'lunge'], legLoad: 1, upperLoad: 1,
    roles: [{ id: 'discipline', name: DISC, options: [o('kumite', 'Kumite (sparring)', 'Kumite (vechten)', { reaction: 1, anaerobic_capacity: 1 }), o('kata', 'Kata', 'Kata', { movement_control: 2, static_balance: 1, hip_mobility: 1 })] }],
    tests: ['reaction_tap', 'single_leg_balance'] },
  { id: 'taekwondo', name: { en: 'Taekwondo', nl: 'Taekwondo' }, cat: 'combat', energy: 'mixed',
    q: { hip_mobility: 3, dynamic_balance: 3, explosive_power: 2, reaction: 2, acceleration: 2, rfd: 2, footwork: 2 },
    muscles: ['glutes', 'hamstrings', 'abs', 'quads'], patterns: ['lunge', 'core'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'discipline', name: DISC, options: [o('kyorugi', 'Sparring (kyorugi)', 'Sparring (kyorugi)', { reaction: 1, anaerobic_capacity: 1 }), o('poomsae', 'Forms (poomsae)', 'Vormen (poomsae)', { movement_control: 2, static_balance: 1 })] }],
    tests: ['single_leg_balance', 'vertical_jump'] },
  { id: 'bjj', name: { en: 'Brazilian jiu-jitsu', nl: 'Braziliaans jiujitsu' }, cat: 'combat', energy: 'mixed',
    q: { grip: 3, core_stability: 3, muscular_endurance: 3, isometric: 2, hip_mobility: 2, functional_strength: 2, aerobic_capacity: 2 },
    muscles: ['back', 'forearms', 'abs', 'glutes'], patterns: ['horizontal_pull', 'carry', 'core'], legLoad: 1, upperLoad: 2,
    roles: [{ id: 'style', name: STYLE, options: [o('gi', 'Gi', 'Gi', { grip: 1 }), o('nogi', 'No-gi', 'No-gi', { explosive_power: 1 })] }], tests: ['grip', 'plank_test'] },
  { id: 'wrestling', name: { en: 'Wrestling', nl: 'Worstelen' }, cat: 'combat', energy: 'anaerobic',
    q: { explosive_power: 3, functional_strength: 3, grip: 2, max_strength: 2, anaerobic_capacity: 3, isometric: 2, joint_stability: 2 },
    muscles: ['back', 'glutes', 'abs', 'forearms'], patterns: ['hinge', 'horizontal_pull', 'carry'], legLoad: 2, upperLoad: 2,
    roles: [{ id: 'style', name: STYLE, options: [o('freestyle', 'Freestyle', 'Vrije stijl', { acceleration: 1 }), o('greco', 'Greco-Roman', 'Grieks-Romeins', { max_strength: 1, grip: 1 })] }], tests: ['grip', 'broad_jump', 'pull_up_test'] },
  { id: 'fencing', name: { en: 'Fencing', nl: 'Schermen' }, cat: 'combat', energy: 'alactic',
    q: { reaction: 3, footwork: 3, acceleration: 3, eye_hand: 2, deceleration: 2, rfd: 2, dynamic_balance: 1 },
    muscles: ['quads', 'glutes', 'calves', 'shoulders'], patterns: ['lunge', 'core'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'discipline', name: { en: 'Weapon', nl: 'Wapen' }, options: [o('foil', 'Foil', 'Floret'), o('epee', 'Épée', 'Degen', { reaction: 1 }), o('sabre', 'Sabre', 'Sabel', { acceleration: 1 })] }], tests: ['reaction_tap', 'agility_5105'] },

  // ───────── TEAM ─────────
  { id: 'football', name: { en: 'Football (soccer)', nl: 'Voetbal' }, cat: 'team', energy: 'mixed',
    q: { acceleration: 3, change_of_direction: 3, repeated_sprint: 3, footwork: 2, aerobic_capacity: 2, eccentric: 2, deceleration: 2, max_speed: 2, eye_foot: 2 },
    muscles: ['hamstrings', 'glutes', 'abs', 'calves'], patterns: ['hinge', 'lunge'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'position', name: POS, options: [
      o('goalkeeper', 'Goalkeeper', 'Keeper', { reaction: 3, jump: 2, lateral_speed: 2, explosive_power: 1, eye_hand: 2 }, 'alactic'),
      o('defender', 'Defender', 'Verdediger', { jump: 1, max_strength: 1, deceleration: 1 }),
      o('midfielder', 'Midfielder', 'Middenvelder', { aerobic_capacity: 2, repeated_sprint: 1, work_capacity: 1 }),
      o('forward', 'Forward', 'Aanvaller', { acceleration: 1, max_speed: 2, explosive_power: 1 }, 'alactic')] }],
    tests: ['sprint_10', 'sprint_30', 'agility_5105', 'beep_test'] },
  { id: 'basketball', name: { en: 'Basketball', nl: 'Basketbal' }, cat: 'team', energy: 'mixed',
    q: { jump: 3, acceleration: 3, agility: 3, deceleration: 2, reactive_strength: 2, eye_hand: 2, repeated_sprint: 2 },
    muscles: ['quads', 'glutes', 'calves', 'abs'], patterns: ['lunge', 'core'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'position', name: POS, options: [o('guard', 'Guard', 'Guard', { agility: 1, acceleration: 1 }), o('forward', 'Forward', 'Forward', { jump: 1 }), o('center', 'Center', 'Center', { max_strength: 2, jump: 1 })] }],
    tests: ['vertical_jump', 'agility_5105', 'sprint_20'] },
  { id: 'volleyball', name: { en: 'Volleyball', nl: 'Volleybal' }, cat: 'team', energy: 'alactic',
    q: { jump: 3, reactive_strength: 2, joint_stability: 2, shoulder_mobility: 2, reaction: 2, eye_hand: 2, tendon: 2 },
    muscles: ['quads', 'glutes', 'shoulders', 'calves'], patterns: ['squat', 'isolation_shoulder'], legLoad: 2, upperLoad: 1,
    roles: [{ id: 'position', name: POS, options: [o('setter', 'Setter', 'Spelverdeler', { eye_hand: 1, agility: 1 }), o('hitter', 'Outside / opposite', 'Buiten / diagonaal', { jump: 1, rotational_power: 1 }), o('middle', 'Middle blocker', 'Midden', { jump: 2 }), o('libero', 'Libero', 'Libero', { reaction: 2, lateral_speed: 2 })] }],
    tests: ['vertical_jump', 'reaction_tap'] },
  { id: 'handball', name: { en: 'Handball', nl: 'Handbal' }, cat: 'team', energy: 'mixed',
    q: { rotational_power: 3, explosive_power: 2, acceleration: 2, change_of_direction: 2, shoulder_mobility: 2, jump: 2, functional_strength: 2 },
    muscles: ['shoulders', 'chest', 'abs', 'quads'], patterns: ['horizontal_push', 'core'], legLoad: 2, upperLoad: 2,
    roles: [{ id: 'position', name: POS, options: [o('goalkeeper', 'Goalkeeper', 'Keeper', { reaction: 2, hip_mobility: 2 }), o('back', 'Back', 'Opbouw', { rotational_power: 1, jump: 1 }), o('wing', 'Wing', 'Hoek', { acceleration: 1, max_speed: 1 }), o('pivot', 'Pivot', 'Cirkelloper', { max_strength: 1, isometric: 1 })] }],
    tests: ['med_ball_throw', 'sprint_20', 'vertical_jump'] },
  { id: 'rugby', name: { en: 'Rugby', nl: 'Rugby' }, cat: 'team', energy: 'mixed',
    q: { max_strength: 3, acceleration: 3, functional_strength: 3, explosive_power: 2, repeated_sprint: 2, joint_stability: 2 },
    muscles: ['back', 'glutes', 'quads', 'shoulders'], patterns: ['squat', 'hinge', 'horizontal_push'], legLoad: 2, upperLoad: 2,
    roles: [{ id: 'position', name: POS, options: [o('forward', 'Forward', 'Voorwaarts', { max_strength: 1, isometric: 1 }), o('back', 'Back', 'Driekwart', { max_speed: 2, change_of_direction: 1 })] }],
    tests: ['sprint_10', 'broad_jump', 'beep_test'] },
  { id: 'american_football', name: { en: 'American football', nl: 'American football' }, cat: 'team', energy: 'alactic',
    q: { explosive_power: 3, acceleration: 3, max_strength: 3, rfd: 2, change_of_direction: 2 },
    muscles: ['glutes', 'quads', 'back', 'chest'], patterns: ['squat', 'hinge', 'horizontal_push'], legLoad: 2, upperLoad: 2,
    roles: [{ id: 'position', name: POS, options: [o('lineman', 'Lineman', 'Lineman', { max_strength: 2 }), o('skill', 'Skill position (WR/RB/DB)', 'Skillpositie (WR/RB/DB)', { max_speed: 2, change_of_direction: 1 }), o('linebacker', 'Linebacker', 'Linebacker', { explosive_power: 1, reaction: 1 })] }],
    tests: ['sprint_10', 'vertical_jump', 'broad_jump'] },
  { id: 'hockey', name: { en: 'Field hockey', nl: 'Hockey' }, cat: 'team', energy: 'mixed',
    q: { footwork: 2, aerobic_capacity: 2, agility: 3, repeated_sprint: 2, acceleration: 2, eye_hand: 2, hip_mobility: 1 },
    muscles: ['glutes', 'quads', 'abs', 'hamstrings'], patterns: ['lunge', 'core'], legLoad: 2, upperLoad: 1,
    roles: [{ id: 'position', name: POS, options: [o('goalkeeper', 'Goalkeeper', 'Keeper', { reaction: 2, lateral_speed: 2 }), o('defender', 'Defender', 'Verdediger'), o('midfielder', 'Midfielder', 'Middenvelder', { aerobic_capacity: 1 }), o('forward', 'Forward', 'Aanvaller', { acceleration: 1 })] }],
    tests: ['sprint_20', 'agility_5105', 'beep_test'] },
  { id: 'ice_hockey', name: { en: 'Ice hockey', nl: 'IJshockey' }, cat: 'team', energy: 'anaerobic',
    q: { lateral_speed: 3, dynamic_balance: 3, explosive_power: 3, anaerobic_capacity: 2, acceleration: 2, hip_mobility: 1 },
    muscles: ['glutes', 'quads', 'abs', 'hamstrings'], patterns: ['lunge', 'squat'], legLoad: 2, upperLoad: 1,
    roles: [{ id: 'position', name: POS, options: [o('goalie', 'Goalie', 'Keeper', { reaction: 2, hip_mobility: 2 }), o('defense', 'Defense', 'Verdediger', { max_strength: 1 }), o('forward', 'Forward', 'Aanvaller', { acceleration: 1 })] }],
    tests: ['broad_jump', 'single_leg_balance'] },
  { id: 'water_polo', name: { en: 'Water polo', nl: 'Waterpolo' }, cat: 'team', energy: 'mixed',
    q: { rotational_power: 2, shoulder_mobility: 2, joint_stability: 2, aerobic_capacity: 3, explosive_power: 2, core_stability: 2, functional_strength: 2 },
    muscles: ['shoulders', 'back', 'chest', 'abs'], patterns: ['horizontal_pull', 'vertical_pull', 'core'], legLoad: 1, upperLoad: 2,
    roles: [{ id: 'position', name: POS, options: [o('goalkeeper', 'Goalkeeper', 'Keeper', { reaction: 2, jump: 1 }), o('field', 'Field player', 'Veldspeler'), o('center', 'Center', 'Midvoor', { max_strength: 1, isometric: 1 })] }],
    tests: ['med_ball_throw', 'pull_up_test'] },
  { id: 'baseball', name: { en: 'Baseball', nl: 'Honkbal' }, cat: 'team', energy: 'alactic',
    q: { rotational_power: 3, eye_hand: 3, explosive_power: 2, shoulder_mobility: 2, joint_stability: 2, acceleration: 2, reaction: 2 },
    muscles: ['abs', 'glutes', 'shoulders', 'back'], patterns: ['core', 'hinge'], legLoad: 1, upperLoad: 1,
    roles: [{ id: 'position', name: POS, options: [o('pitcher', 'Pitcher', 'Werper', { shoulder_mobility: 1, joint_stability: 2 }), o('catcher', 'Catcher', 'Achtervanger', { hip_mobility: 2 }), o('fielder', 'Fielder', 'Veldspeler', { acceleration: 1, reaction: 1 })] }],
    tests: ['med_ball_throw', 'sprint_20'] },
  { id: 'softball', name: { en: 'Softball', nl: 'Softbal' }, cat: 'team', energy: 'alactic',
    q: { reaction: 3, rotational_power: 3, eye_hand: 2, explosive_power: 2, acceleration: 2, shoulder_mobility: 1 },
    muscles: ['abs', 'glutes', 'shoulders', 'back'], patterns: ['core', 'hinge'], legLoad: 1, upperLoad: 1,
    roles: [{ id: 'position', name: POS, options: [o('pitcher', 'Pitcher', 'Werper', { joint_stability: 2 }), o('fielder', 'Fielder', 'Veldspeler', { reaction: 1 })] }], tests: ['reaction_tap', 'med_ball_throw'] },
  { id: 'cricket', name: { en: 'Cricket', nl: 'Cricket' }, cat: 'team', energy: 'alactic',
    q: { rotational_power: 2, eye_hand: 3, acceleration: 2, explosive_power: 2, limb_coordination: 2, joint_stability: 1 },
    muscles: ['abs', 'glutes', 'shoulders', 'back'], patterns: ['core', 'lunge'], legLoad: 1, upperLoad: 1,
    roles: [{ id: 'position', name: POS, options: [o('batter', 'Batter', 'Batsman', { reaction: 1 }), o('fast_bowler', 'Fast bowler', 'Snelle bowler', { eccentric: 2, tendon: 1 }), o('spinner', 'Spin bowler', 'Spinbowler'), o('keeper', 'Wicket-keeper', 'Wicketkeeper', { hip_mobility: 2, reaction: 1 })] }],
    tests: ['sprint_20', 'reaction_tap'] },

  // ───────── RACKET ─────────
  { id: 'tennis', name: { en: 'Tennis', nl: 'Tennis' }, cat: 'racket', energy: 'mixed',
    q: { rotational_power: 3, footwork: 3, eye_hand: 3, change_of_direction: 2, shoulder_mobility: 2, joint_stability: 2, aerobic_capacity: 1 },
    muscles: ['abs', 'shoulders', 'glutes', 'back'], patterns: ['core', 'lunge'], legLoad: 1, upperLoad: 1,
    roles: [{ id: 'style', name: STYLE, options: [o('baseliner', 'Baseliner', 'Baselinespeler', { aerobic_capacity: 1, lateral_speed: 1 }), o('serve_volley', 'Serve & volley', 'Serve & volley', { acceleration: 1, reaction: 1 })] }],
    tests: ['agility_5105', 'med_ball_throw', 'reaction_tap'] },
  { id: 'padel', name: { en: 'Padel', nl: 'Padel' }, cat: 'racket', energy: 'mixed',
    q: { agility: 3, reaction: 3, rotational_power: 2, lateral_speed: 2, eye_hand: 2, shoulder_mobility: 1 },
    muscles: ['abs', 'shoulders', 'glutes', 'back'], patterns: ['core', 'lunge'], legLoad: 1, upperLoad: 1, tests: ['agility_5105', 'reaction_tap'] },
  { id: 'badminton', name: { en: 'Badminton', nl: 'Badminton' }, cat: 'racket', energy: 'mixed',
    q: { footwork: 3, acceleration: 3, reaction: 3, deceleration: 2, jump: 2, shoulder_mobility: 1 },
    muscles: ['quads', 'glutes', 'calves', 'shoulders'], patterns: ['lunge', 'core'], legLoad: 2, upperLoad: 1,
    roles: [{ id: 'discipline', name: DISC, options: [o('singles', 'Singles', 'Enkel', { aerobic_capacity: 1 }), o('doubles', 'Doubles', 'Dubbel', { reaction: 1 })] }], tests: ['agility_5105', 'reaction_tap'] },
  { id: 'table_tennis', name: { en: 'Table tennis', nl: 'Tafeltennis' }, cat: 'racket', energy: 'alactic',
    q: { eye_hand: 3, reaction: 3, footwork: 3, rotational_power: 1, lateral_speed: 2 },
    muscles: ['quads', 'abs', 'shoulders', 'calves'], patterns: ['core', 'lunge'], legLoad: 1, upperLoad: 0, tests: ['reaction_tap', 'hand_eye'] },
  { id: 'squash', name: { en: 'Squash', nl: 'Squash' }, cat: 'racket', energy: 'mixed',
    q: { agility: 3, aerobic_capacity: 3, acceleration: 3, deceleration: 2, repeated_sprint: 2, hip_mobility: 1 },
    muscles: ['quads', 'glutes', 'calves', 'abs'], patterns: ['lunge', 'core'], legLoad: 2, upperLoad: 1, tests: ['agility_5105', 'beep_test'] },

  // ───────── ENDURANCE ─────────
  { id: 'swimming', name: { en: 'Swimming', nl: 'Zwemmen' }, cat: 'endurance', energy: 'aerobic',
    q: { shoulder_mobility: 3, core_stability: 3, aerobic_capacity: 3, joint_stability: 2, explosive_power: 1, tspine_mobility: 2 },
    muscles: ['back', 'abs', 'glutes', 'shoulders'], patterns: ['horizontal_pull', 'vertical_pull', 'core'], legLoad: 0, upperLoad: 2,
    roles: [
      { id: 'discipline', name: { en: 'Stroke', nl: 'Slag' }, options: [o('freestyle', 'Freestyle', 'Vrije slag'), o('butterfly', 'Butterfly', 'Vlinderslag', { explosive_power: 1, shoulder_mobility: 1 }), o('backstroke', 'Backstroke', 'Rugslag', { shoulder_mobility: 1 }), o('breaststroke', 'Breaststroke', 'Schoolslag', { hip_mobility: 2, explosive_power: 1 })] },
      { id: 'distance', name: DIST, options: [o('sprint', 'Sprint (50–100 m)', 'Sprint (50–100 m)', { explosive_power: 2, anaerobic_capacity: 2 }, 'anaerobic'), o('distance', 'Distance (400 m+)', 'Lange afstand (400 m+)', { aerobic_capacity: 2, threshold: 2 }, 'aerobic')] }],
    tests: ['pull_up_test', 'plank_test', 'vertical_jump'] },
  { id: 'cycling', name: { en: 'Road cycling', nl: 'Wielrennen' }, cat: 'endurance', energy: 'aerobic',
    q: { aerobic_capacity: 3, threshold: 3, muscular_endurance: 3, max_strength: 2, core_stability: 2, hip_mobility: 1 },
    muscles: ['quads', 'glutes', 'abs', 'back'], patterns: ['squat', 'lunge', 'core'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'discipline', name: { en: 'Rider type', nl: 'Rennerstype' }, options: [o('sprinter', 'Sprinter', 'Sprinter', { explosive_power: 2, max_strength: 1, rfd: 1 }, 'mixed'), o('climber', 'Climber', 'Klimmer', { relative_strength: 2, threshold: 1 }), o('tt', 'Time-trialist', 'Tijdrijder', { threshold: 2, core_stability: 1 }), o('allrounder', 'All-rounder', 'Allrounder'), o('recreational', 'Recreational', 'Recreatief', { injury_resilience: 1 })] }],
    tests: ['resting_hr', 'hr_recovery', 'submax_test'] },
  { id: 'mtb', name: { en: 'Mountain biking', nl: 'Mountainbiken' }, cat: 'endurance', energy: 'mixed',
    q: { grip: 3, dynamic_balance: 3, aerobic_capacity: 2, anaerobic_capacity: 2, core_stability: 2, explosive_power: 1 },
    muscles: ['quads', 'glutes', 'forearms', 'abs'], patterns: ['squat', 'hinge', 'carry'], legLoad: 2, upperLoad: 1,
    roles: [{ id: 'discipline', name: DISC, options: [o('xc', 'Cross-country', 'Cross-country', { aerobic_capacity: 2 }), o('enduro', 'Enduro / downhill', 'Enduro / downhill', { grip: 1, isometric: 1, anaerobic_capacity: 1 })] }], tests: ['grip', 'single_leg_balance'] },
  { id: 'running', name: { en: 'Running', nl: 'Hardlopen' }, cat: 'endurance', energy: 'aerobic',
    q: { aerobic_capacity: 3, mechanics: 2, joint_stability: 2, tendon: 2, threshold: 2, ankle_mobility: 1, eccentric: 1 },
    muscles: ['glutes', 'hamstrings', 'calves', 'abs'], patterns: ['lunge', 'calf'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'distance', name: DIST, options: [o('5k', '5–10 km', '5–10 km', { vo2max: 2 }), o('half', 'Half marathon', 'Halve marathon', { threshold: 1 }), o('trail', 'Trail', 'Trail', { dynamic_balance: 2, eccentric: 1 })] }],
    tests: ['cooper', 'resting_hr', 'single_leg_balance'] },
  { id: 'marathon', name: { en: 'Marathon', nl: 'Marathonlopen' }, cat: 'endurance', energy: 'aerobic',
    q: { aerobic_capacity: 3, threshold: 3, mechanics: 2, tendon: 3, injury_resilience: 2, muscular_endurance: 2 },
    muscles: ['glutes', 'calves', 'hamstrings', 'abs'], patterns: ['lunge', 'calf'], legLoad: 2, upperLoad: 0, tests: ['cooper', 'resting_hr', 'hr_recovery'] },
  { id: 'sprinting', name: { en: 'Sprinting', nl: 'Sprinten' }, cat: 'endurance', energy: 'alactic',
    q: { acceleration: 3, max_speed: 3, explosive_power: 3, reactive_strength: 2, rfd: 2, mechanics: 2, max_strength: 2 },
    muscles: ['glutes', 'hamstrings', 'quads', 'calves'], patterns: ['hinge', 'squat'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'distance', name: DIST, options: [o('100', '60–100 m', '60–100 m', { acceleration: 1 }), o('200', '200 m', '200 m'), o('400', '400 m', '400 m', { sprint_endurance: 2, anaerobic_capacity: 2 }, 'anaerobic')] }],
    tests: ['sprint_10', 'sprint_30', 'broad_jump', 'vertical_jump'] },
  { id: 'triathlon', name: { en: 'Triathlon', nl: 'Triatlon' }, cat: 'endurance', energy: 'aerobic',
    q: { aerobic_capacity: 3, threshold: 2, muscular_endurance: 2, injury_resilience: 3, shoulder_mobility: 1, core_stability: 2 },
    muscles: ['glutes', 'back', 'abs', 'calves'], patterns: ['horizontal_pull', 'lunge', 'core'], legLoad: 2, upperLoad: 1,
    roles: [{ id: 'distance', name: DIST, options: [o('sprint', 'Sprint / Olympic', 'Sprint / olympisch', { threshold: 1 }), o('long', 'Half / full Ironman', 'Halve / hele Ironman', { aerobic_capacity: 1, tendon: 1 })] }], tests: ['resting_hr', 'cooper'] },
  { id: 'rowing', name: { en: 'Rowing', nl: 'Roeien' }, cat: 'endurance', energy: 'aerobic',
    q: { functional_strength: 3, core_stability: 3, aerobic_capacity: 3, anaerobic_capacity: 2, max_strength: 2, hip_mobility: 1 },
    muscles: ['back', 'glutes', 'hamstrings', 'abs'], patterns: ['horizontal_pull', 'hinge'], legLoad: 2, upperLoad: 2, tests: ['pull_up_test', 'resting_hr'] },
  { id: 'kayaking', name: { en: 'Kayaking', nl: 'Kajakken' }, cat: 'endurance', energy: 'aerobic',
    q: { rotational_power: 3, shoulder_mobility: 2, joint_stability: 2, aerobic_capacity: 3, core_stability: 2 },
    muscles: ['back', 'shoulders', 'abs', 'biceps'], patterns: ['horizontal_pull', 'core'], legLoad: 0, upperLoad: 2,
    roles: [{ id: 'discipline', name: DISC, options: [o('sprint', 'Sprint', 'Sprint', { explosive_power: 2 }, 'mixed'), o('marathon', 'Marathon / touring', 'Marathon / toeren')] }], tests: ['pull_up_test', 'plank_test'] },

  // ───────── STRENGTH / GYM ─────────
  { id: 'gymnastics', name: { en: 'Gymnastics', nl: 'Turnen' }, cat: 'strength', energy: 'alactic',
    q: { relative_strength: 3, movement_control: 3, shoulder_mobility: 3, hip_mobility: 2, isometric: 2, explosive_power: 2, static_balance: 2 },
    muscles: ['shoulders', 'abs', 'back', 'chest'], patterns: ['vertical_pull', 'core', 'vertical_push'], legLoad: 1, upperLoad: 2, tests: ['pull_up_test', 'plank_test', 'vertical_jump'] },
  { id: 'calisthenics', name: { en: 'Calisthenics', nl: 'Calisthenics' }, cat: 'strength', energy: 'alactic',
    q: { relative_strength: 3, movement_control: 3, isometric: 2, core_stability: 2, shoulder_mobility: 2 },
    muscles: ['back', 'chest', 'abs', 'shoulders'], patterns: ['vertical_pull', 'horizontal_push', 'core'], legLoad: 0, upperLoad: 2, tests: ['pull_up_test', 'push_up_test', 'plank_test'] },
  { id: 'crossfit', name: { en: 'CrossFit', nl: 'CrossFit' }, cat: 'strength', energy: 'mixed',
    q: { functional_strength: 3, work_capacity: 3, anaerobic_capacity: 2, max_strength: 2, explosive_power: 2, shoulder_mobility: 1 },
    muscles: ['quads', 'back', 'shoulders', 'glutes'], patterns: ['squat', 'hinge', 'vertical_push'], legLoad: 2, upperLoad: 2, tests: ['pull_up_test', 'push_up_test', 'broad_jump'] },
  { id: 'hyrox', name: { en: 'HYROX', nl: 'HYROX' }, cat: 'strength', energy: 'aerobic',
    q: { muscular_endurance: 3, aerobic_capacity: 3, work_capacity: 3, functional_strength: 2, grip: 2, threshold: 2 },
    muscles: ['quads', 'glutes', 'back', 'forearms'], patterns: ['lunge', 'carry', 'squat'], legLoad: 2, upperLoad: 1, tests: ['cooper', 'grip', 'resting_hr'] },
  { id: 'powerlifting', name: { en: 'Powerlifting', nl: 'Powerlifting' }, cat: 'strength', energy: 'alactic',
    q: { max_strength: 3, core_stability: 3, joint_stability: 2, movement_quality: 2, rfd: 1 },
    muscles: ['quads', 'glutes', 'back', 'chest'], patterns: ['squat', 'hinge', 'horizontal_push'], legLoad: 2, upperLoad: 2, tests: ['grip', 'broad_jump'] },
  { id: 'weightlifting', name: { en: 'Olympic weightlifting', nl: 'Olympisch gewichtheffen' }, cat: 'strength', energy: 'alactic',
    q: { explosive_power: 3, rfd: 3, max_strength: 3, hip_mobility: 2, ankle_mobility: 2, shoulder_mobility: 2, movement_quality: 2 },
    muscles: ['quads', 'glutes', 'back', 'shoulders'], patterns: ['squat', 'hinge', 'vertical_push'], legLoad: 2, upperLoad: 2, tests: ['vertical_jump', 'broad_jump'] },
  { id: 'bodybuilding', name: { en: 'Bodybuilding', nl: 'Bodybuilding' }, cat: 'strength', energy: 'mixed',
    q: { muscular_endurance: 2, max_strength: 2, movement_quality: 2, joint_stability: 1 },
    muscles: ['chest', 'back', 'shoulders', 'quads'], patterns: ['isolation_shoulder', 'isolation_arm', 'isolation_leg'], legLoad: 1, upperLoad: 1, tests: ['push_up_test', 'pull_up_test'] },
  { id: 'climbing', name: { en: 'Climbing & bouldering', nl: 'Klimmen en boulderen' }, cat: 'strength', energy: 'mixed',
    q: { grip: 3, relative_strength: 3, movement_control: 2, isometric: 2, shoulder_mobility: 2, hip_mobility: 2, joint_stability: 2 },
    muscles: ['back', 'forearms', 'biceps', 'abs'], patterns: ['vertical_pull', 'horizontal_pull', 'core'], legLoad: 0, upperLoad: 2,
    roles: [{ id: 'discipline', name: DISC, options: [o('boulder', 'Bouldering', 'Boulderen', { explosive_power: 1, max_strength: 1 }, 'alactic'), o('lead', 'Lead / sport', 'Lead / sportklimmen', { muscular_endurance: 2 })] }], tests: ['grip', 'pull_up_test'] },

  // ───────── BOARD / SNOW ─────────
  { id: 'surfing', name: { en: 'Surfing', nl: 'Surfen' }, cat: 'board', energy: 'mixed',
    q: { dynamic_balance: 3, shoulder_mobility: 2, movement_control: 3, muscular_endurance: 2, explosive_power: 1, proprioception: 2 },
    muscles: ['shoulders', 'back', 'abs', 'glutes'], patterns: ['horizontal_pull', 'core', 'squat'], legLoad: 1, upperLoad: 2, tests: ['single_leg_balance', 'push_up_test'] },
  { id: 'skateboarding', name: { en: 'Skateboarding', nl: 'Skateboarden' }, cat: 'board', energy: 'alactic',
    q: { dynamic_balance: 3, limb_coordination: 3, explosive_power: 2, jump: 2, ankle_mobility: 2, proprioception: 2 },
    muscles: ['quads', 'glutes', 'calves', 'abs'], patterns: ['squat', 'lunge'], legLoad: 2, upperLoad: 0, tests: ['single_leg_balance', 'vertical_jump'] },
  { id: 'skiing', name: { en: 'Skiing', nl: 'Skiën' }, cat: 'board', energy: 'mixed',
    q: { max_strength: 2, eccentric: 3, dynamic_balance: 3, isometric: 2, joint_stability: 2, anaerobic_capacity: 1 },
    muscles: ['quads', 'glutes', 'abs', 'hamstrings'], patterns: ['squat', 'lunge'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'discipline', name: DISC, options: [o('alpine', 'Alpine / piste', 'Alpine / piste'), o('freeride', 'Freeride / moguls', 'Freeride / bulten', { reactive_strength: 1 }), o('nordic', 'Cross-country', 'Langlaufen', { aerobic_capacity: 3, muscular_endurance: 2 }, 'aerobic')] }], tests: ['single_leg_balance', 'plank_test'] },
  { id: 'snowboarding', name: { en: 'Snowboarding', nl: 'Snowboarden' }, cat: 'board', energy: 'mixed',
    q: { core_stability: 3, dynamic_balance: 3, joint_stability: 2, eccentric: 2, isometric: 1, proprioception: 2 },
    muscles: ['quads', 'abs', 'glutes', 'calves'], patterns: ['squat', 'core'], legLoad: 2, upperLoad: 0, tests: ['single_leg_balance', 'plank_test'] },

  // ───────── OTHER ─────────
  { id: 'golf', name: { en: 'Golf', nl: 'Golf' }, cat: 'other', energy: 'aerobic',
    q: { rotational_power: 3, tspine_mobility: 3, hip_mobility: 3, static_balance: 2, core_stability: 2, movement_control: 1 },
    muscles: ['abs', 'glutes', 'back', 'forearms'], patterns: ['core', 'hinge'], legLoad: 0, upperLoad: 1, tests: ['med_ball_throw', 'single_leg_balance'] },
  { id: 'dance', name: { en: 'Dance', nl: 'Dansen' }, cat: 'other', energy: 'mixed',
    q: { rhythm: 3, limb_coordination: 3, hip_mobility: 3, aerobic_capacity: 2, dynamic_balance: 2, jump: 1, ankle_mobility: 2 },
    muscles: ['glutes', 'abs', 'calves', 'quads'], patterns: ['core', 'lunge'], legLoad: 2, upperLoad: 0,
    roles: [{ id: 'style', name: STYLE, options: [o('ballet', 'Ballet / classical', 'Ballet / klassiek', { static_balance: 2, ankle_mobility: 1 }), o('urban', 'Urban / hip-hop', 'Urban / hiphop', { explosive_power: 1, rhythm: 1 }), o('latin', 'Latin / ballroom', 'Latin / stijldansen', { core_stability: 1 })] }], tests: ['single_leg_balance', 'beep_test'] },
];

/** Exercises that only make sense for specific sports (technique drills). Everything else is shared across sports. */
const STRIKING = ['boxing', 'kickboxing', 'mma', 'muay_thai', 'karate', 'taekwondo'];
const GRAPPLING = ['mma', 'judo', 'bjj', 'wrestling'];
export const SPORT_SPECIFIC: Record<string, string[]> = {
  heavy_bag_rounds: STRIKING, band_punches: STRIKING, cable_punch: STRIKING, slip_roll_drill: ['boxing', 'kickboxing', 'mma', 'muay_thai'],
  shadow_boxing: STRIKING, boxer_footwork: [...STRIKING, 'fencing'],
  heavy_bag_kicks: ['kickboxing', 'muay_thai', 'mma', 'taekwondo', 'karate'], shadow_kickboxing: ['kickboxing', 'muay_thai', 'mma', 'taekwondo', 'karate'],
  sprawl: [...GRAPPLING], towel_hang: [...GRAPPLING, 'climbing'], neck_isometrics: [...GRAPPLING, 'boxing', 'rugby', 'american_football'],
  fencing_lunge_drill: ['fencing'], pop_up_drill: ['surfing'], band_swim_pull: ['swimming', 'water_polo', 'triathlon', 'kayaking'],
};
export const fitsSport = (exId: string, sports: (string | undefined)[]) => !SPORT_SPECIFIC[exId] || sports.some(s => !!s && SPORT_SPECIFIC[exId].includes(s));

export const SPORT_BY_ID: Record<string, SportDef> = Object.fromEntries(CATALOG.map(s => [s.id, s]));
export const sportDef = (id: string): SportDef | undefined => SPORT_BY_ID[id];
export const SPORT_COUNT = CATALOG.length;
