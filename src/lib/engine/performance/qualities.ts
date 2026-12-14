// Athletic qualities: the shared vocabulary between sports, exercises, tests and the dashboard.
// Every sport is described as weights over these qualities; every exercise lists the qualities it trains.

export const QUALITY_GROUPS = {
  strength: ['max_strength', 'functional_strength', 'relative_strength', 'muscular_endurance', 'explosive_power', 'rotational_power',
    'grip', 'jump', 'reactive_strength', 'eccentric', 'isometric', 'rfd', 'force_velocity'],
  speed: ['acceleration', 'max_speed', 'footwork', 'change_of_direction', 'agility', 'lateral_speed', 'deceleration', 'mechanics'],
  conditioning: ['aerobic_capacity', 'anaerobic_capacity', 'aerobic_power', 'vo2max', 'sprint_endurance', 'repeated_sprint', 'threshold',
    'recovery_capacity', 'work_capacity'],
  coordination: ['eye_hand', 'eye_foot', 'reaction', 'rhythm', 'movement_control', 'spatial', 'proprioception', 'dynamic_balance',
    'static_balance', 'limb_coordination'],
  mobility: ['hip_mobility', 'ankle_mobility', 'shoulder_mobility', 'tspine_mobility', 'core_stability', 'joint_stability', 'tendon',
    'injury_resilience', 'movement_quality'],
} as const;

export type QualityGroup = keyof typeof QUALITY_GROUPS;
export type Quality = (typeof QUALITY_GROUPS)[QualityGroup][number];
export const QUALITIES = Object.values(QUALITY_GROUPS).flat() as Quality[];
export const groupOf = (q: Quality): QualityGroup => (Object.keys(QUALITY_GROUPS) as QualityGroup[]).find(g => (QUALITY_GROUPS[g] as readonly string[]).includes(q))!;

/** The 10 axes of the performance radar. Each quality feeds exactly one axis. */
export const AXES = ['strength', 'explosiveness', 'speed', 'endurance', 'agility', 'coordination', 'reaction', 'mobility', 'balance', 'recovery'] as const;
export type Axis = (typeof AXES)[number];
export const AXIS_OF: Record<Quality, Axis> = {
  max_strength: 'strength', functional_strength: 'strength', relative_strength: 'strength', muscular_endurance: 'endurance',
  explosive_power: 'explosiveness', rotational_power: 'explosiveness', grip: 'strength', jump: 'explosiveness', reactive_strength: 'explosiveness',
  eccentric: 'strength', isometric: 'strength', rfd: 'explosiveness', force_velocity: 'explosiveness',
  acceleration: 'speed', max_speed: 'speed', footwork: 'agility', change_of_direction: 'agility', agility: 'agility', lateral_speed: 'agility',
  deceleration: 'agility', mechanics: 'speed',
  aerobic_capacity: 'endurance', anaerobic_capacity: 'endurance', aerobic_power: 'endurance', vo2max: 'endurance', sprint_endurance: 'endurance',
  repeated_sprint: 'endurance', threshold: 'endurance', recovery_capacity: 'recovery', work_capacity: 'endurance',
  eye_hand: 'coordination', eye_foot: 'coordination', reaction: 'reaction', rhythm: 'coordination', movement_control: 'coordination',
  spatial: 'coordination', proprioception: 'balance', dynamic_balance: 'balance', static_balance: 'balance', limb_coordination: 'coordination',
  hip_mobility: 'mobility', ankle_mobility: 'mobility', shoulder_mobility: 'mobility', tspine_mobility: 'mobility', core_stability: 'balance',
  joint_stability: 'balance', tendon: 'recovery', injury_resilience: 'recovery', movement_quality: 'mobility',
};

/** Goals a user can pick in the athlete profile (grouped, readable). Each maps to qualities. */
export const GOAL_QUALITIES: Record<string, Quality[]> = {
  strength: ['max_strength', 'functional_strength', 'relative_strength'],
  power: ['explosive_power', 'rfd', 'force_velocity'],
  rotation: ['rotational_power', 'core_stability'],
  jump: ['jump', 'reactive_strength'],
  grip: ['grip', 'isometric'],
  speed: ['acceleration', 'max_speed', 'mechanics'],
  agility: ['agility', 'change_of_direction', 'deceleration', 'lateral_speed'],
  footwork: ['footwork', 'rhythm', 'limb_coordination'],
  endurance: ['aerobic_capacity', 'threshold', 'aerobic_power'],
  anaerobic: ['anaerobic_capacity', 'sprint_endurance', 'repeated_sprint', 'work_capacity'],
  reaction: ['reaction', 'eye_hand', 'eye_foot'],
  coordination: ['movement_control', 'spatial', 'limb_coordination'],
  balance: ['dynamic_balance', 'static_balance', 'proprioception'],
  mobility: ['hip_mobility', 'ankle_mobility', 'shoulder_mobility', 'tspine_mobility'],
  resilience: ['tendon', 'joint_stability', 'injury_resilience', 'eccentric'],
  muscular_endurance: ['muscular_endurance', 'work_capacity'],
};
export const GOAL_IDS = Object.keys(GOAL_QUALITIES);

/** Training modes (can be combined). Each adds quality weight and/or changes periodisation. */
export const MODES = ['all_round', 'strength', 'power', 'speed_agility', 'endurance', 'footwork', 'reaction', 'mobility',
  'competition', 'off_season', 'in_season', 'recovery', 'hybrid'] as const;
export type Mode = (typeof MODES)[number];
export const MODE_QUALITIES: Record<Mode, Partial<Record<Quality, number>>> = {
  all_round: { functional_strength: 1, explosive_power: 1, agility: 1, aerobic_capacity: 1, movement_quality: 1, dynamic_balance: 0.5 },
  strength: { max_strength: 2, functional_strength: 1, eccentric: 0.5 },
  power: { explosive_power: 2, rfd: 1.5, jump: 1, rotational_power: 1, reactive_strength: 1 },
  speed_agility: { acceleration: 2, change_of_direction: 1.5, agility: 1.5, deceleration: 1, lateral_speed: 1 },
  endurance: { aerobic_capacity: 2, threshold: 1.5, muscular_endurance: 1, recovery_capacity: 1 },
  footwork: { footwork: 2, rhythm: 1, limb_coordination: 1.5, dynamic_balance: 1 },
  reaction: { reaction: 2, eye_hand: 1.5, eye_foot: 1, spatial: 1 },
  mobility: { hip_mobility: 1.5, ankle_mobility: 1, shoulder_mobility: 1, tspine_mobility: 1, core_stability: 1, joint_stability: 1 },
  competition: { rfd: 0.5, acceleration: 0.5 },
  off_season: { max_strength: 1, functional_strength: 0.5 },
  in_season: {},
  recovery: { movement_quality: 1, recovery_capacity: 1 },
  hybrid: { max_strength: 1.5, aerobic_capacity: 1.5, work_capacity: 1 },
};
