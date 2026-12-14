// Validated exercise database. The generator may ONLY select exercises from this list.
// Every entry is a well-established movement; ids are stable and mirrored in supabase/seed.sql.
import type { Equipment, Exercise, Location, Muscle, Pattern, PoseKey, Restriction } from './types';
import { ATHLETIC, type AthleticDef } from './exercises-athletic';
import { ATHLETIC_2 } from './exercises-athletic-2';

type L = { en: string; nl: string };
type LL = { en: string[]; nl: string[] };

interface Def {
  id: string; name: L; pattern: Pattern; primary: Muscle[]; secondary?: Muscle[];
  equipment: Equipment[]; difficulty: 1 | 2 | 3; compound?: boolean; contra?: Restriction[];
  steps: LL; mistakes: LL; pose: PoseKey; breathing?: L;
}

const BREATH: Record<string, L> = {
  push: { en: 'Inhale as you lower, exhale forcefully as you press.', nl: 'Adem in tijdens het zakken, adem krachtig uit tijdens het drukken.' },
  pull: { en: 'Exhale as you pull, inhale as you return under control.', nl: 'Adem uit tijdens het trekken, adem in tijdens het gecontroleerd terugkeren.' },
  lower: { en: 'Big breath and brace before descending; exhale after passing the hardest point.', nl: 'Neem een diepe ademteug en span je romp aan vóór het zakken; adem uit na het zwaarste punt.' },
  iso: { en: 'Exhale on the effort, inhale on the way back.', nl: 'Adem uit bij de inspanning, adem in op de terugweg.' },
  core: { en: 'Breathe steadily; never hold your breath for the whole set.', nl: 'Adem rustig door; houd je adem nooit de hele set vast.' },
  cardio: { en: 'Keep a rhythmic breathing pattern that matches your pace.', nl: 'Houd een ritmische ademhaling aan die past bij je tempo.' },
  power: { en: 'Breathe in and brace before each rep; exhale sharply on the explosive part.', nl: 'Adem in en span aan vóór elke herhaling; adem krachtig uit bij het explosieve deel.' },
  skill: { en: 'Exhale sharply with every punch; breathe in through your nose when you reset.', nl: 'Adem kort en krachtig uit bij elke stoot; adem in door je neus als je terugkeert.' },
};

const breathFor = (p: Pattern): L =>
  p === 'horizontal_push' || p === 'vertical_push' ? BREATH.push
  : p === 'horizontal_pull' || p === 'vertical_pull' ? BREATH.pull
  : p === 'squat' || p === 'hinge' || p === 'lunge' ? BREATH.lower
  : p === 'core' || p === 'carry' ? BREATH.core
  : p === 'mobility' || p === 'balance' ? BREATH.core
  : p === 'conditioning' || p === 'agility' || p === 'speed' || p === 'reaction' ? BREATH.cardio : p === 'power' ? BREATH.power : p === 'skill' ? BREATH.skill : BREATH.iso;

const BW_LOC: Location[] = ['commercial_gym', 'home_gym', 'home_none', 'outdoor'];
function locationsFor(eq: Equipment[]): Location[] {
  if (eq.every(e => e === 'bodyweight')) return BW_LOC;
  if (eq.every(e => e === 'bodyweight' || e === 'pullup_bar' || e === 'bands')) return ['commercial_gym', 'home_gym', 'home_none', 'outdoor'];
  if (eq.some(e => e === 'machines' || e === 'cables')) return ['commercial_gym', 'home_gym'];
  if (eq.every(e => ['bodyweight', 'cones', 'tennis_ball', 'jump_rope', 'agility_ladder', 'balance', 'reaction_lights', 'medball'].includes(e))) return BW_LOC;
  return ['commercial_gym', 'home_gym'];
}

const D: Def[] = [
  // ───────── CHEST / HORIZONTAL PUSH ─────────
  { id: 'bb_bench_press', name: { en: 'Barbell Bench Press', nl: 'Bankdrukken met halter' }, pattern: 'horizontal_push', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['barbell', 'bench'], difficulty: 2, compound: true, contra: ['no_lying_flat', 'no_wrist_loading'], pose: 'press_flat',
    steps: { en: ['Lie on the bench, eyes under the bar, feet flat on the floor.', 'Grip slightly wider than shoulders, pull shoulder blades back and down.', 'Lower the bar to mid-chest with elbows ~45° from your torso.', 'Press up and slightly back until arms are straight.'], nl: ['Ga op de bank liggen met je ogen onder de stang en je voeten plat op de grond.', 'Pak de stang iets breder dan schouderbreedte, trek je schouderbladen naar achter en omlaag.', 'Laat de stang zakken naar het midden van je borst met ellebogen op ~45° van je romp.', 'Druk omhoog en iets naar achter tot je armen gestrekt zijn.'] },
    mistakes: { en: ['Bouncing the bar off the chest', 'Flaring elbows to 90°', 'Lifting hips off the bench'], nl: ['De stang van je borst laten stuiteren', 'Ellebogen 90° naar buiten', 'Heupen van de bank tillen'] } },
  { id: 'db_bench_press', name: { en: 'Dumbbell Bench Press', nl: 'Dumbbell bankdrukken' }, pattern: 'horizontal_push', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['dumbbells', 'bench'], difficulty: 1, compound: true, contra: ['no_lying_flat'], pose: 'press_flat',
    steps: { en: ['Sit with dumbbells on your thighs, then lie back and bring them to chest level.', 'Press the dumbbells up until they almost touch above your chest.', 'Lower slowly until your elbows are just below bench height.'], nl: ['Ga zitten met de dumbbells op je dijen, leun achterover en breng ze naar borsthoogte.', 'Druk de dumbbells omhoog tot ze elkaar boven je borst bijna raken.', 'Laat langzaam zakken tot je ellebogen net onder bankhoogte zijn.'] },
    mistakes: { en: ['Dropping the dumbbells too fast', 'Uneven pressing'], nl: ['Dumbbells te snel laten zakken', 'Ongelijk drukken'] } },
  { id: 'incline_db_press', name: { en: 'Incline Dumbbell Press', nl: 'Schuine dumbbell press' }, pattern: 'horizontal_push', primary: ['chest', 'shoulders'], secondary: ['triceps'], equipment: ['dumbbells', 'bench'], difficulty: 2, compound: true, pose: 'press_flat',
    steps: { en: ['Set the bench to 30°. Start with dumbbells at upper chest.', 'Press up and slightly inward.', 'Lower under control to a comfortable stretch.'], nl: ['Zet de bank op 30°. Begin met de dumbbells bij je bovenborst.', 'Druk omhoog en iets naar binnen.', 'Laat gecontroleerd zakken tot een comfortabele rek.'] },
    mistakes: { en: ['Bench angle too steep', 'Arching the lower back excessively'], nl: ['Bank te steil', 'Onderrug overmatig hol trekken'] } },
  { id: 'machine_chest_press', name: { en: 'Machine Chest Press', nl: 'Chest press machine' }, pattern: 'horizontal_push', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['machines'], difficulty: 1, compound: true, pose: 'press_flat',
    steps: { en: ['Adjust the seat so handles are at mid-chest.', 'Press forward until arms are extended without locking out hard.', 'Return slowly until you feel a stretch in the chest.'], nl: ['Stel de zitting zo in dat de handvatten op borsthoogte zitten.', 'Druk naar voren tot je armen gestrekt zijn zonder ze hard op slot te zetten.', 'Keer langzaam terug tot je een rek in je borst voelt.'] },
    mistakes: { en: ['Seat too low', 'Shoulders rolling forward'], nl: ['Zitting te laag', 'Schouders die naar voren rollen'] } },
  { id: 'push_up', name: { en: 'Push-up', nl: 'Push-up' }, pattern: 'horizontal_push', primary: ['chest'], secondary: ['triceps', 'shoulders', 'abs'], equipment: ['bodyweight'], difficulty: 1, compound: true, contra: ['no_wrist_loading'], pose: 'pushup',
    steps: { en: ['Hands slightly wider than shoulders, body in a straight line.', 'Lower your chest toward the floor, elbows ~45°.', 'Push the floor away until arms are straight.'], nl: ['Handen iets breder dan je schouders, lichaam in één rechte lijn.', 'Laat je borst richting de vloer zakken, ellebogen op ~45°.', 'Duw de vloer weg tot je armen gestrekt zijn.'] },
    mistakes: { en: ['Sagging hips', 'Half range of motion'], nl: ['Doorzakkende heupen', 'Halve bewegingsuitslag'] } },
  { id: 'incline_push_up', name: { en: 'Incline Push-up', nl: 'Schuine push-up' }, pattern: 'horizontal_push', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['bodyweight'], difficulty: 1, compound: true, contra: ['no_wrist_loading'], pose: 'pushup',
    steps: { en: ['Place hands on a sturdy elevated surface.', 'Keep the body straight and lower the chest to the edge.', 'Press back to straight arms.'], nl: ['Plaats je handen op een stevige verhoogde ondergrond.', 'Houd je lichaam recht en laat je borst naar de rand zakken.', 'Druk terug tot gestrekte armen.'] },
    mistakes: { en: ['Head poking forward', 'Hips piking up'], nl: ['Hoofd naar voren steken', 'Heupen omhoog'] } },
  { id: 'cable_fly', name: { en: 'Cable Fly', nl: 'Cable fly' }, pattern: 'horizontal_push', primary: ['chest'], secondary: ['shoulders'], equipment: ['cables'], difficulty: 1, pose: 'fly',
    steps: { en: ['Set pulleys at shoulder height, step forward into a split stance.', 'With soft elbows, bring the handles together in front of your chest.', 'Open slowly until you feel a stretch.'], nl: ['Zet de katrollen op schouderhoogte en stap naar voren in spreidstand.', 'Breng met licht gebogen ellebogen de handvatten samen voor je borst.', 'Open langzaam tot je een rek voelt.'] },
    mistakes: { en: ['Turning it into a press', 'Overstretching the shoulder'], nl: ['Er een drukbeweging van maken', 'De schouder te ver oprekken'] } },
  { id: 'band_chest_press', name: { en: 'Band Chest Press', nl: 'Chest press met elastiek' }, pattern: 'horizontal_push', primary: ['chest'], secondary: ['triceps'], equipment: ['bands'], difficulty: 1, compound: true, pose: 'press_flat',
    steps: { en: ['Anchor the band behind you at chest height.', 'Press forward until arms are straight.', 'Return slowly, resisting the band.'], nl: ['Bevestig het elastiek achter je op borsthoogte.', 'Druk naar voren tot je armen gestrekt zijn.', 'Keer langzaam terug en houd spanning op het elastiek.'] },
    mistakes: { en: ['Letting the band snap back', 'Shrugging'], nl: ['Het elastiek terug laten schieten', 'Schouders optrekken'] } },
  { id: 'dips', name: { en: 'Parallel Bar Dips', nl: 'Dips' }, pattern: 'vertical_push', primary: ['chest', 'triceps'], secondary: ['shoulders'], equipment: ['machines'], difficulty: 3, compound: true, contra: ['no_wrist_loading'], pose: 'dip',
    steps: { en: ['Support yourself on the bars with straight arms.', 'Lower until your upper arms are roughly parallel to the floor.', 'Press back up without swinging.'], nl: ['Steun op de leggers met gestrekte armen.', 'Zak tot je bovenarmen ongeveer parallel aan de vloer zijn.', 'Druk weer omhoog zonder te zwaaien.'] },
    mistakes: { en: ['Going too deep', 'Shoulders shrugging to ears'], nl: ['Te diep zakken', 'Schouders tot aan je oren'] } },

  // ───────── SHOULDERS / VERTICAL PUSH ─────────
  { id: 'bb_overhead_press', name: { en: 'Barbell Overhead Press', nl: 'Overhead press met halter' }, pattern: 'vertical_push', primary: ['shoulders'], secondary: ['triceps', 'abs'], equipment: ['barbell'], difficulty: 3, compound: true, contra: ['no_overhead', 'no_spinal_loading'], pose: 'press_overhead',
    steps: { en: ['Hold the bar at your collarbones, grip just outside shoulders.', 'Brace your glutes and abs, press the bar straight up.', 'Move your head through once the bar passes your forehead.', 'Lower back to the collarbones under control.'], nl: ['Houd de stang op je sleutelbeenderen, grip net buiten schouderbreedte.', 'Span billen en buik aan en druk de stang recht omhoog.', 'Breng je hoofd naar voren zodra de stang je voorhoofd passeert.', 'Laat gecontroleerd zakken naar je sleutelbeenderen.'] },
    mistakes: { en: ['Leaning back excessively', 'Pressing the bar forward'], nl: ['Te ver achterover leunen', 'De stang naar voren drukken'] } },
  { id: 'db_shoulder_press', name: { en: 'Seated Dumbbell Shoulder Press', nl: 'Zittende dumbbell schouderpress' }, pattern: 'vertical_push', primary: ['shoulders'], secondary: ['triceps'], equipment: ['dumbbells', 'bench'], difficulty: 1, compound: true, contra: ['no_overhead'], pose: 'press_overhead',
    steps: { en: ['Sit upright, dumbbells at shoulder height, palms forward.', 'Press overhead until arms are nearly straight.', 'Lower to ear level.'], nl: ['Zit rechtop, dumbbells op schouderhoogte, handpalmen naar voren.', 'Druk boven je hoofd tot je armen bijna gestrekt zijn.', 'Laat zakken tot oorhoogte.'] },
    mistakes: { en: ['Arching the lower back', 'Clashing dumbbells at the top'], nl: ['Onderrug hol trekken', 'Dumbbells bovenin tegen elkaar slaan'] } },
  { id: 'landmine_press', name: { en: 'Half-kneeling Landmine Press', nl: 'Landmine press (halfgeknield)' }, pattern: 'vertical_push', primary: ['shoulders', 'chest'], secondary: ['triceps', 'abs'], equipment: ['barbell'], difficulty: 2, compound: true, pose: 'press_overhead',
    steps: { en: ['Kneel on one knee, holding the end of a landmine bar at shoulder height.', 'Press up and forward along the bar’s arc.', 'Lower under control.'], nl: ['Kniel op één knie en houd het uiteinde van de landmine-stang op schouderhoogte.', 'Druk omhoog en naar voren langs de boog van de stang.', 'Laat gecontroleerd zakken.'] },
    mistakes: { en: ['Rotating the torso', 'Shrugging'], nl: ['Romp meedraaien', 'Schouders optrekken'] } },
  { id: 'pike_push_up', name: { en: 'Pike Push-up', nl: 'Pike push-up' }, pattern: 'vertical_push', primary: ['shoulders'], secondary: ['triceps'], equipment: ['bodyweight'], difficulty: 2, compound: true, contra: ['no_overhead', 'no_wrist_loading'], pose: 'pushup',
    steps: { en: ['Start in a downward-dog position with hips high.', 'Bend the elbows to lower your head toward the floor.', 'Press back up.'], nl: ['Begin in een omgekeerde V-houding met je heupen hoog.', 'Buig je ellebogen en laat je hoofd richting de vloer zakken.', 'Druk weer omhoog.'] },
    mistakes: { en: ['Hips dropping', 'Elbows flaring wide'], nl: ['Heupen zakken', 'Ellebogen wijd naar buiten'] } },
  { id: 'lateral_raise', name: { en: 'Dumbbell Lateral Raise', nl: 'Laterale raise met dumbbells' }, pattern: 'isolation_shoulder', primary: ['shoulders'], equipment: ['dumbbells'], difficulty: 1, pose: 'raise',
    steps: { en: ['Stand tall with dumbbells at your sides.', 'Raise your arms out to the side to shoulder height, elbows soft.', 'Lower slowly.'], nl: ['Sta rechtop met de dumbbells langs je zij.', 'Hef je armen zijwaarts tot schouderhoogte, ellebogen licht gebogen.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Swinging the body', 'Raising above shoulder height with shrugging'], nl: ['Met je lichaam zwaaien', 'Hoger dan schouderhoogte met opgetrokken schouders'] } },
  { id: 'cable_lateral_raise', name: { en: 'Cable Lateral Raise', nl: 'Laterale raise aan de kabel' }, pattern: 'isolation_shoulder', primary: ['shoulders'], equipment: ['cables'], difficulty: 1, pose: 'raise',
    steps: { en: ['Stand side-on to a low pulley, handle in the far hand.', 'Raise the arm out to shoulder height.', 'Lower under control.'], nl: ['Sta zijwaarts naast een lage katrol, handvat in je verste hand.', 'Hef je arm zijwaarts tot schouderhoogte.', 'Laat gecontroleerd zakken.'] },
    mistakes: { en: ['Leaning away excessively', 'Using momentum'], nl: ['Te ver wegleunen', 'Momentum gebruiken'] } },
  { id: 'band_lateral_raise', name: { en: 'Band Lateral Raise', nl: 'Laterale raise met elastiek' }, pattern: 'isolation_shoulder', primary: ['shoulders'], equipment: ['bands'], difficulty: 1, pose: 'raise',
    steps: { en: ['Stand on the band, ends in each hand.', 'Raise your arms sideways to shoulder height.', 'Lower slowly.'], nl: ['Sta op het elastiek met de uiteinden in je handen.', 'Hef je armen zijwaarts tot schouderhoogte.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Shrugging', 'Bending elbows too much'], nl: ['Schouders optrekken', 'Ellebogen te veel buigen'] } },
  { id: 'face_pull', name: { en: 'Cable Face Pull', nl: 'Face pull aan de kabel' }, pattern: 'isolation_shoulder', primary: ['shoulders', 'back'], equipment: ['cables'], difficulty: 1, pose: 'row',
    steps: { en: ['Set a rope at upper-chest height.', 'Pull toward your face, splitting the rope and rotating hands back.', 'Return slowly.'], nl: ['Zet een touw op hoogte van je bovenborst.', 'Trek naar je gezicht, trek het touw uit elkaar en draai je handen naar achter.', 'Keer langzaam terug.'] },
    mistakes: { en: ['Leaning back', 'Pulling to the chest'], nl: ['Achterover leunen', 'Naar je borst trekken'] } },
  { id: 'band_pull_apart', name: { en: 'Band Pull-apart', nl: 'Band pull-apart' }, pattern: 'isolation_shoulder', primary: ['shoulders', 'back'], equipment: ['bands'], difficulty: 1, pose: 'fly',
    steps: { en: ['Hold a band at shoulder height with straight arms.', 'Pull the band apart until it touches your chest.', 'Return slowly.'], nl: ['Houd een elastiek op schouderhoogte met gestrekte armen.', 'Trek het elastiek uit elkaar tot het je borst raakt.', 'Keer langzaam terug.'] },
    mistakes: { en: ['Arching the back', 'Shrugging'], nl: ['Rug hol trekken', 'Schouders optrekken'] } },

  // ───────── BACK / PULLS ─────────
  { id: 'pull_up', name: { en: 'Pull-up', nl: 'Pull-up' }, pattern: 'vertical_pull', primary: ['back'], secondary: ['biceps', 'forearms'], equipment: ['pullup_bar'], difficulty: 3, compound: true, contra: ['no_overhead', 'no_grip_heavy'], pose: 'pullup',
    steps: { en: ['Hang with an overhand grip slightly wider than shoulders.', 'Pull your chest toward the bar, driving elbows down.', 'Lower to a full hang under control.'], nl: ['Hang aan de stang met bovenhandse grip, iets breder dan schouderbreedte.', 'Trek je borst naar de stang en breng je ellebogen omlaag.', 'Laat gecontroleerd zakken tot je volledig hangt.'] },
    mistakes: { en: ['Kipping/swinging', 'Partial reps'], nl: ['Zwaaien', 'Halve herhalingen'] } },
  { id: 'chin_up', name: { en: 'Chin-up', nl: 'Chin-up' }, pattern: 'vertical_pull', primary: ['back', 'biceps'], secondary: ['forearms'], equipment: ['pullup_bar'], difficulty: 3, compound: true, contra: ['no_overhead', 'no_grip_heavy'], pose: 'pullup',
    steps: { en: ['Hang with an underhand grip at shoulder width.', 'Pull until your chin clears the bar.', 'Lower fully.'], nl: ['Hang met onderhandse grip op schouderbreedte.', 'Trek op tot je kin boven de stang komt.', 'Laat volledig zakken.'] },
    mistakes: { en: ['Craning the neck', 'Swinging'], nl: ['Nek strekken om de stang te halen', 'Zwaaien'] } },
  { id: 'band_assisted_pull_up', name: { en: 'Band-assisted Pull-up', nl: 'Pull-up met elastiekondersteuning' }, pattern: 'vertical_pull', primary: ['back'], secondary: ['biceps'], equipment: ['pullup_bar', 'bands'], difficulty: 2, compound: true, contra: ['no_overhead'], pose: 'pullup',
    steps: { en: ['Loop a band over the bar and place a knee or foot in it.', 'Pull your chest toward the bar.', 'Lower under control.'], nl: ['Hang een elastiek over de stang en zet een knie of voet erin.', 'Trek je borst naar de stang.', 'Laat gecontroleerd zakken.'] },
    mistakes: { en: ['Bouncing out of the bottom', 'Shrugging'], nl: ['Onderin afzetten op het elastiek', 'Schouders optrekken'] } },
  { id: 'lat_pulldown', name: { en: 'Lat Pulldown', nl: 'Lat pulldown' }, pattern: 'vertical_pull', primary: ['back'], secondary: ['biceps'], equipment: ['cables'], difficulty: 1, compound: true, contra: ['no_overhead'], pose: 'pulldown',
    steps: { en: ['Sit with thighs under the pad, grip wider than shoulders.', 'Pull the bar to your upper chest, leaning back slightly.', 'Let the bar rise until arms are straight.'], nl: ['Zit met je dijen onder het kussen, grip breder dan schouderbreedte.', 'Trek de stang naar je bovenborst en leun licht achterover.', 'Laat de stang omhoog komen tot je armen gestrekt zijn.'] },
    mistakes: { en: ['Pulling behind the neck', 'Leaning way back'], nl: ['Achter je nek trekken', 'Ver achterover leunen'] } },
  { id: 'bb_row', name: { en: 'Barbell Bent-over Row', nl: 'Voorovergebogen roeien met halter' }, pattern: 'horizontal_pull', primary: ['back'], secondary: ['biceps', 'hamstrings'], equipment: ['barbell'], difficulty: 3, compound: true, contra: ['no_hip_hinge_loaded', 'no_spinal_loading'], pose: 'row',
    steps: { en: ['Hinge forward to ~45° with a neutral spine.', 'Row the bar to your lower ribs.', 'Lower with control, keeping your torso still.'], nl: ['Buig vanuit je heupen voorover tot ~45° met neutrale rug.', 'Roei de stang naar je onderste ribben.', 'Laat gecontroleerd zakken zonder je romp te bewegen.'] },
    mistakes: { en: ['Rounding the back', 'Standing up during the row'], nl: ['Bolle rug', 'Rechtop komen tijdens het roeien'] } },
  { id: 'chest_supported_db_row', name: { en: 'Chest-supported Dumbbell Row', nl: 'Dumbbell row met borststeun' }, pattern: 'horizontal_pull', primary: ['back'], secondary: ['biceps', 'shoulders'], equipment: ['dumbbells', 'bench'], difficulty: 1, compound: true, pose: 'row',
    steps: { en: ['Lie face down on an incline bench, dumbbells hanging.', 'Row elbows back toward your hips.', 'Lower to a full stretch.'], nl: ['Lig met je buik op een schuine bank, dumbbells hangend.', 'Roei je ellebogen naar achter richting je heupen.', 'Laat zakken tot een volledige rek.'] },
    mistakes: { en: ['Lifting the chest off the pad', 'Shrugging'], nl: ['Borst van het kussen tillen', 'Schouders optrekken'] } },
  { id: 'one_arm_db_row', name: { en: 'One-arm Dumbbell Row', nl: 'Eenarmige dumbbell row' }, pattern: 'horizontal_pull', primary: ['back'], secondary: ['biceps'], equipment: ['dumbbells', 'bench'], difficulty: 1, compound: true, pose: 'row',
    steps: { en: ['Support one hand and knee on a bench.', 'Row the dumbbell toward your hip.', 'Lower to a full stretch.'], nl: ['Steun met één hand en knie op een bank.', 'Roei de dumbbell richting je heup.', 'Laat zakken tot een volledige rek.'] },
    mistakes: { en: ['Twisting the torso', 'Rowing to the shoulder'], nl: ['Romp draaien', 'Naar je schouder roeien'] } },
  { id: 'seated_cable_row', name: { en: 'Seated Cable Row', nl: 'Zittend roeien aan de kabel' }, pattern: 'horizontal_pull', primary: ['back'], secondary: ['biceps'], equipment: ['cables'], difficulty: 1, compound: true, pose: 'row',
    steps: { en: ['Sit tall with feet on the platform, knees soft.', 'Pull the handle to your stomach, squeezing shoulder blades.', 'Extend arms forward under control.'], nl: ['Zit rechtop met je voeten op het platform, knieën licht gebogen.', 'Trek het handvat naar je buik en knijp je schouderbladen samen.', 'Strek je armen gecontroleerd naar voren.'] },
    mistakes: { en: ['Rocking the torso', 'Rounding forward'], nl: ['Met je romp schommelen', 'Rond naar voren buigen'] } },
  { id: 'machine_row', name: { en: 'Machine Row', nl: 'Roeimachine (seated row)' }, pattern: 'horizontal_pull', primary: ['back'], secondary: ['biceps'], equipment: ['machines'], difficulty: 1, compound: true, pose: 'row',
    steps: { en: ['Set the chest pad so you can reach the handles with straight arms.', 'Row back, driving elbows behind you.', 'Return slowly.'], nl: ['Stel het borstkussen zo in dat je de handvatten met gestrekte armen haalt.', 'Roei naar achter en breng je ellebogen achter je.', 'Keer langzaam terug.'] },
    mistakes: { en: ['Using momentum', 'Partial range'], nl: ['Momentum gebruiken', 'Halve beweging'] } },
  { id: 'band_row', name: { en: 'Band Row', nl: 'Roeien met elastiek' }, pattern: 'horizontal_pull', primary: ['back'], secondary: ['biceps'], equipment: ['bands'], difficulty: 1, compound: true, pose: 'row',
    steps: { en: ['Anchor the band at chest height, step back for tension.', 'Row the handles to your ribs.', 'Return slowly.'], nl: ['Bevestig het elastiek op borsthoogte en stap naar achter voor spanning.', 'Roei de handvatten naar je ribben.', 'Keer langzaam terug.'] },
    mistakes: { en: ['Leaning back', 'Elbows flaring'], nl: ['Achterover leunen', 'Ellebogen naar buiten'] } },
  { id: 'inverted_row', name: { en: 'Inverted Row', nl: 'Inverted row' }, pattern: 'horizontal_pull', primary: ['back'], secondary: ['biceps', 'abs'], equipment: ['pullup_bar'], difficulty: 2, compound: true, pose: 'row',
    steps: { en: ['Hang under a low bar with a straight body and heels on the ground.', 'Pull your chest to the bar.', 'Lower under control.'], nl: ['Hang onder een lage stang met gestrekt lichaam en hielen op de grond.', 'Trek je borst naar de stang.', 'Laat gecontroleerd zakken.'] },
    mistakes: { en: ['Hips sagging', 'Craning the neck'], nl: ['Doorzakkende heupen', 'Nek vooruit steken'] } },
  { id: 'kb_row', name: { en: 'Kettlebell Row', nl: 'Kettlebell row' }, pattern: 'horizontal_pull', primary: ['back'], secondary: ['biceps'], equipment: ['kettlebells'], difficulty: 1, compound: true, contra: ['no_hip_hinge_loaded'], pose: 'row',
    steps: { en: ['Stagger your stance and hinge forward, one hand on your thigh.', 'Row the kettlebell to your hip.', 'Lower fully.'], nl: ['Zet je voeten versprongen en buig voorover, één hand op je dij.', 'Roei de kettlebell naar je heup.', 'Laat volledig zakken.'] },
    mistakes: { en: ['Rotating the torso', 'Rounding the back'], nl: ['Romp draaien', 'Bolle rug'] } },

  // ───────── ARMS ─────────
  { id: 'db_curl', name: { en: 'Dumbbell Biceps Curl', nl: 'Biceps curl met dumbbells' }, pattern: 'isolation_arm', primary: ['biceps'], secondary: ['forearms'], equipment: ['dumbbells'], difficulty: 1, pose: 'curl',
    steps: { en: ['Stand with dumbbells at your sides, palms forward.', 'Curl up without moving your elbows forward.', 'Lower slowly to full extension.'], nl: ['Sta met de dumbbells langs je zij, handpalmen naar voren.', 'Curl omhoog zonder je ellebogen naar voren te bewegen.', 'Laat langzaam zakken tot volledige strekking.'] },
    mistakes: { en: ['Swinging the body', 'Cutting the bottom short'], nl: ['Met je lichaam zwaaien', 'Onderin niet volledig strekken'] } },
  { id: 'hammer_curl', name: { en: 'Hammer Curl', nl: 'Hammer curl' }, pattern: 'isolation_arm', primary: ['biceps', 'forearms'], equipment: ['dumbbells'], difficulty: 1, pose: 'curl',
    steps: { en: ['Hold dumbbells with palms facing each other.', 'Curl up keeping the neutral grip.', 'Lower slowly.'], nl: ['Houd de dumbbells met je handpalmen naar elkaar toe.', 'Curl omhoog met neutrale grip.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Elbows drifting forward', 'Using momentum'], nl: ['Ellebogen naar voren', 'Momentum gebruiken'] } },
  { id: 'cable_curl', name: { en: 'Cable Curl', nl: 'Biceps curl aan de kabel' }, pattern: 'isolation_arm', primary: ['biceps'], equipment: ['cables'], difficulty: 1, pose: 'curl',
    steps: { en: ['Face a low pulley with a straight bar.', 'Curl the bar up, elbows fixed.', 'Lower under tension.'], nl: ['Sta voor een lage katrol met een rechte stang.', 'Curl de stang omhoog met vaste ellebogen.', 'Laat onder spanning zakken.'] },
    mistakes: { en: ['Leaning back', 'Elbows moving'], nl: ['Achterover leunen', 'Bewegende ellebogen'] } },
  { id: 'band_curl', name: { en: 'Band Curl', nl: 'Biceps curl met elastiek' }, pattern: 'isolation_arm', primary: ['biceps'], equipment: ['bands'], difficulty: 1, pose: 'curl',
    steps: { en: ['Stand on the band holding the ends.', 'Curl up to shoulder height.', 'Lower slowly.'], nl: ['Sta op het elastiek en houd de uiteinden vast.', 'Curl omhoog tot schouderhoogte.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Fast eccentric', 'Swinging'], nl: ['Te snel laten zakken', 'Zwaaien'] } },
  { id: 'cable_pushdown', name: { en: 'Cable Triceps Pushdown', nl: 'Triceps pushdown aan de kabel' }, pattern: 'isolation_arm', primary: ['triceps'], equipment: ['cables'], difficulty: 1, pose: 'triceps',
    steps: { en: ['Grip the rope or bar at a high pulley, elbows at your sides.', 'Push down until arms are straight.', 'Return to ~90° elbow bend.'], nl: ['Pak het touw of de stang aan een hoge katrol, ellebogen langs je zij.', 'Duw omlaag tot je armen gestrekt zijn.', 'Keer terug tot ~90° in je elleboog.'] },
    mistakes: { en: ['Elbows flaring', 'Leaning over the weight'], nl: ['Ellebogen naar buiten', 'Over het gewicht hangen'] } },
  { id: 'overhead_db_extension', name: { en: 'Overhead Dumbbell Triceps Extension', nl: 'Triceps extensie boven het hoofd' }, pattern: 'isolation_arm', primary: ['triceps'], equipment: ['dumbbells'], difficulty: 1, contra: ['no_overhead'], pose: 'triceps',
    steps: { en: ['Hold one dumbbell overhead with both hands.', 'Lower it behind your head, elbows pointing up.', 'Extend back to the top.'], nl: ['Houd één dumbbell met beide handen boven je hoofd.', 'Laat hem achter je hoofd zakken, ellebogen omhoog.', 'Strek terug naar boven.'] },
    mistakes: { en: ['Elbows flaring wide', 'Arching the lower back'], nl: ['Ellebogen wijd naar buiten', 'Onderrug hol trekken'] } },
  { id: 'skull_crusher', name: { en: 'Dumbbell Skull Crusher', nl: 'Skull crusher met dumbbells' }, pattern: 'isolation_arm', primary: ['triceps'], equipment: ['dumbbells', 'bench'], difficulty: 2, contra: ['no_lying_flat'], pose: 'triceps',
    steps: { en: ['Lie on a bench with dumbbells above your chest.', 'Bend elbows to lower dumbbells beside your head.', 'Extend back up.'], nl: ['Lig op een bank met de dumbbells boven je borst.', 'Buig je ellebogen en laat de dumbbells naast je hoofd zakken.', 'Strek weer uit.'] },
    mistakes: { en: ['Elbows drifting', 'Going too heavy'], nl: ['Bewegende ellebogen', 'Te zwaar gewicht'] } },
  { id: 'band_pushdown', name: { en: 'Band Triceps Pushdown', nl: 'Triceps pushdown met elastiek' }, pattern: 'isolation_arm', primary: ['triceps'], equipment: ['bands'], difficulty: 1, pose: 'triceps',
    steps: { en: ['Anchor the band high.', 'Push down until arms are straight, elbows tucked.', 'Return slowly.'], nl: ['Bevestig het elastiek hoog.', 'Duw omlaag tot je armen gestrekt zijn, ellebogen tegen je lichaam.', 'Keer langzaam terug.'] },
    mistakes: { en: ['Elbows moving forward', 'Shrugging'], nl: ['Ellebogen naar voren', 'Schouders optrekken'] } },
  { id: 'diamond_push_up', name: { en: 'Close-grip Push-up', nl: 'Smalle push-up' }, pattern: 'horizontal_push', primary: ['triceps', 'chest'], equipment: ['bodyweight'], difficulty: 2, compound: true, contra: ['no_wrist_loading'], pose: 'pushup',
    steps: { en: ['Hands under shoulders or slightly closer.', 'Lower with elbows tucked along your ribs.', 'Press back up.'], nl: ['Handen onder je schouders of iets smaller.', 'Zak met je ellebogen dicht langs je ribben.', 'Druk weer omhoog.'] },
    mistakes: { en: ['Elbows flaring', 'Sagging hips'], nl: ['Ellebogen naar buiten', 'Doorzakkende heupen'] } },
  { id: 'wrist_curl', name: { en: 'Dumbbell Wrist Curl', nl: 'Pols curl met dumbbells' }, pattern: 'isolation_arm', primary: ['forearms'], equipment: ['dumbbells', 'bench'], difficulty: 1, contra: ['no_wrist_loading'], pose: 'curl',
    steps: { en: ['Rest forearms on your thighs, palms up.', 'Curl the wrists up.', 'Lower slowly.'], nl: ['Laat je onderarmen op je dijen rusten, handpalmen omhoog.', 'Krul je polsen omhoog.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Moving the forearms', 'Going too heavy'], nl: ['Onderarmen bewegen', 'Te zwaar'] } },
  { id: 'farmer_carry', name: { en: "Farmer's Carry", nl: 'Farmer’s carry' }, pattern: 'carry', primary: ['forearms', 'abs'], secondary: ['back', 'glutes'], equipment: ['dumbbells'], difficulty: 1, compound: true, contra: ['no_grip_heavy', 'no_spinal_loading'], pose: 'carry',
    steps: { en: ['Pick up heavy dumbbells with a neutral spine.', 'Walk tall with short, controlled steps.', 'Set them down by squatting, not bending.'], nl: ['Pak zware dumbbells op met neutrale rug.', 'Loop rechtop met korte, gecontroleerde passen.', 'Zet ze neer door te hurken, niet door voorover te buigen.'] },
    mistakes: { en: ['Leaning to one side', 'Shrugging'], nl: ['Naar één kant hangen', 'Schouders optrekken'] } },

  // ───────── LEGS: SQUAT ─────────
  { id: 'bb_back_squat', name: { en: 'Barbell Back Squat', nl: 'Squat met halter' }, pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['hamstrings', 'abs'], equipment: ['barbell'], difficulty: 3, compound: true, contra: ['no_spinal_loading', 'no_deep_knee_flexion'], pose: 'squat',
    steps: { en: ['Bar on your upper back, feet shoulder-width, toes slightly out.', 'Brace and sit down between your hips, knees tracking over toes.', 'Descend to at least parallel if comfortable.', 'Drive up through your whole foot.'], nl: ['Stang op je bovenrug, voeten op schouderbreedte, tenen licht naar buiten.', 'Span aan en zak tussen je heupen, knieën in lijn met je tenen.', 'Zak tot minstens parallel als dat comfortabel is.', 'Kom omhoog door je hele voet.'] },
    mistakes: { en: ['Knees caving in', 'Heels lifting', 'Losing the brace at the bottom'], nl: ['Knieën die naar binnen vallen', 'Hielen die loskomen', 'Spanning verliezen onderin'] } },
  { id: 'goblet_squat', name: { en: 'Goblet Squat', nl: 'Goblet squat' }, pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['abs'], equipment: ['dumbbells'], difficulty: 1, compound: true, contra: ['no_deep_knee_flexion'], pose: 'squat',
    steps: { en: ['Hold a dumbbell vertically against your chest.', 'Squat down keeping the chest tall and elbows inside the knees.', 'Stand back up.'], nl: ['Houd een dumbbell verticaal tegen je borst.', 'Zak in een squat met je borst omhoog en ellebogen binnen je knieën.', 'Kom weer omhoog.'] },
    mistakes: { en: ['Rounding forward', 'Knees caving'], nl: ['Naar voren rond buigen', 'Knieën naar binnen'] } },
  { id: 'kb_goblet_squat', name: { en: 'Kettlebell Goblet Squat', nl: 'Kettlebell goblet squat' }, pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['abs'], equipment: ['kettlebells'], difficulty: 1, compound: true, contra: ['no_deep_knee_flexion'], pose: 'squat',
    steps: { en: ['Hold the kettlebell by the horns at your chest.', 'Squat between your heels, chest up.', 'Drive back to standing.'], nl: ['Houd de kettlebell bij de hendels voor je borst.', 'Zak tussen je hielen, borst omhoog.', 'Kom terug naar stand.'] },
    mistakes: { en: ['Heels lifting', 'Collapsing the chest'], nl: ['Hielen die loskomen', 'Borst die inzakt'] } },
  { id: 'leg_press', name: { en: 'Leg Press', nl: 'Leg press' }, pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['hamstrings'], equipment: ['machines'], difficulty: 1, compound: true, contra: ['no_deep_knee_flexion'], pose: 'squat',
    steps: { en: ['Feet shoulder-width in the middle of the platform.', 'Lower until knees are around 90° without your lower back rounding.', 'Press back without locking the knees.'], nl: ['Voeten op schouderbreedte midden op het platform.', 'Laat zakken tot je knieën rond 90° zijn zonder dat je onderrug rond wordt.', 'Druk terug zonder je knieën op slot te zetten.'] },
    mistakes: { en: ['Hips lifting off the pad', 'Locking knees'], nl: ['Heupen die van het kussen komen', 'Knieën op slot'] } },
  { id: 'bodyweight_squat', name: { en: 'Bodyweight Squat', nl: 'Squat met lichaamsgewicht' }, pattern: 'squat', primary: ['quads', 'glutes'], equipment: ['bodyweight'], difficulty: 1, compound: true, contra: ['no_deep_knee_flexion'], pose: 'squat',
    steps: { en: ['Feet shoulder-width, arms forward for balance.', 'Sit down and back as deep as comfortable.', 'Stand up tall.'], nl: ['Voeten op schouderbreedte, armen naar voren voor balans.', 'Zak naar beneden en naar achter, zo diep als comfortabel is.', 'Kom rechtop.'] },
    mistakes: { en: ['Knees caving', 'Heels lifting'], nl: ['Knieën naar binnen', 'Hielen los'] } },
  { id: 'box_squat_partial', name: { en: 'Box Squat to High Box', nl: 'Box squat op hoge box' }, pattern: 'squat', primary: ['quads', 'glutes'], equipment: ['bodyweight'], difficulty: 1, compound: true, pose: 'squat',
    steps: { en: ['Stand in front of a box or chair at knee height or higher.', 'Sit back until you lightly touch the box.', 'Stand up without rocking.'], nl: ['Sta voor een box of stoel op kniehoogte of hoger.', 'Zak naar achter tot je de box licht raakt.', 'Kom omhoog zonder te schommelen.'] },
    mistakes: { en: ['Dropping onto the box', 'Using momentum'], nl: ['Op de box ploffen', 'Momentum gebruiken'] } },
  { id: 'split_squat', name: { en: 'Dumbbell Split Squat', nl: 'Split squat met dumbbells' }, pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['hamstrings'], equipment: ['dumbbells'], difficulty: 2, compound: true, contra: ['no_deep_knee_flexion'], pose: 'lunge',
    steps: { en: ['Take a long stride stance holding dumbbells.', 'Lower the back knee toward the floor.', 'Drive up through the front foot.'], nl: ['Neem een lange spreidstand met dumbbells in je handen.', 'Laat je achterste knie richting de vloer zakken.', 'Duw omhoog via je voorste voet.'] },
    mistakes: { en: ['Front knee caving', 'Stance too short'], nl: ['Voorste knie naar binnen', 'Te korte stand'] } },
  { id: 'bulgarian_split_squat', name: { en: 'Bulgarian Split Squat', nl: 'Bulgaarse split squat' }, pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['hamstrings'], equipment: ['dumbbells', 'bench'], difficulty: 3, compound: true, contra: ['no_deep_knee_flexion'], pose: 'lunge',
    steps: { en: ['Rear foot on a bench, front foot forward.', 'Lower until the front thigh is near parallel.', 'Push back up through the front heel.'], nl: ['Achterste voet op een bank, voorste voet naar voren.', 'Zak tot je voorste dij bijna parallel is.', 'Duw terug omhoog via je voorste hiel.'] },
    mistakes: { en: ['Front foot too close', 'Leaning far forward'], nl: ['Voorste voet te dichtbij', 'Ver naar voren leunen'] } },
  { id: 'reverse_lunge', name: { en: 'Reverse Lunge', nl: 'Reverse lunge' }, pattern: 'lunge', primary: ['quads', 'glutes'], equipment: ['bodyweight'], difficulty: 1, compound: true, contra: ['no_deep_knee_flexion'], pose: 'lunge',
    steps: { en: ['Stand tall and step one foot back.', 'Lower the back knee toward the floor.', 'Push through the front foot to return.'], nl: ['Sta rechtop en zet één voet naar achter.', 'Laat je achterste knie richting de vloer zakken.', 'Duw via je voorste voet terug.'] },
    mistakes: { en: ['Torso collapsing', 'Front knee wobbling'], nl: ['Inzakkende romp', 'Wiebelende voorste knie'] } },
  { id: 'step_up', name: { en: 'Step-up', nl: 'Step-up' }, pattern: 'lunge', primary: ['quads', 'glutes'], equipment: ['bodyweight'], difficulty: 1, compound: true, pose: 'lunge',
    steps: { en: ['Place one foot on a sturdy step or box.', 'Drive through that foot to stand on top.', 'Step down slowly.'], nl: ['Zet één voet op een stevige trede of box.', 'Duw via die voet omhoog tot je erop staat.', 'Stap langzaam terug.'] },
    mistakes: { en: ['Pushing off the back foot', 'Box too high'], nl: ['Afzetten met de achterste voet', 'Box te hoog'] } },
  { id: 'leg_extension', name: { en: 'Leg Extension', nl: 'Leg extension' }, pattern: 'isolation_leg', primary: ['quads'], equipment: ['machines'], difficulty: 1, pose: 'legext',
    steps: { en: ['Adjust the pad above your ankles, knees aligned with the pivot.', 'Extend your legs until straight.', 'Lower slowly.'], nl: ['Stel het kussen in boven je enkels, knieën in lijn met het draaipunt.', 'Strek je benen tot ze recht zijn.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Swinging the weight', 'Lifting hips'], nl: ['Het gewicht laten zwaaien', 'Heupen optillen'] } },

  // ───────── LEGS: HINGE ─────────
  { id: 'bb_deadlift', name: { en: 'Barbell Deadlift', nl: 'Deadlift met halter' }, pattern: 'hinge', primary: ['hamstrings', 'glutes', 'back'], secondary: ['forearms', 'quads'], equipment: ['barbell'], difficulty: 3, compound: true, contra: ['no_spinal_loading', 'no_hip_hinge_loaded', 'no_grip_heavy'], pose: 'hinge',
    steps: { en: ['Bar over mid-foot, grip just outside your legs.', 'Brace, pull the slack out and keep a neutral spine.', 'Push the floor away and stand tall.', 'Hinge back down with control.'], nl: ['Stang boven je middenvoet, grip net buiten je benen.', 'Span aan, haal de speling uit de stang en houd je rug neutraal.', 'Duw de vloer weg en kom rechtop.', 'Scharnier gecontroleerd terug naar beneden.'] },
    mistakes: { en: ['Rounding the back', 'Bar drifting away', 'Hyperextending at the top'], nl: ['Bolle rug', 'Stang die van je lichaam afdrijft', 'Bovenin overstrekken'] } },
  { id: 'db_rdl', name: { en: 'Dumbbell Romanian Deadlift', nl: 'Roemeense deadlift met dumbbells' }, pattern: 'hinge', primary: ['hamstrings', 'glutes'], secondary: ['back'], equipment: ['dumbbells'], difficulty: 2, compound: true, contra: ['no_hip_hinge_loaded'], pose: 'hinge',
    steps: { en: ['Hold dumbbells in front of your thighs, knees soft.', 'Push hips back, sliding the weights down your legs.', 'Stop when you feel a strong hamstring stretch; stand up by squeezing glutes.'], nl: ['Houd de dumbbells voor je dijen, knieën licht gebogen.', 'Duw je heupen naar achter en schuif de gewichten langs je benen omlaag.', 'Stop bij een sterke rek in je hamstrings; kom omhoog door je billen aan te spannen.'] },
    mistakes: { en: ['Squatting instead of hinging', 'Rounding the back'], nl: ['Hurken in plaats van scharnieren', 'Bolle rug'] } },
  { id: 'kb_swing', name: { en: 'Kettlebell Swing', nl: 'Kettlebell swing' }, pattern: 'hinge', primary: ['glutes', 'hamstrings'], secondary: ['back', 'abs'], equipment: ['kettlebells'], difficulty: 2, compound: true, contra: ['no_hip_hinge_loaded'], pose: 'hinge',
    steps: { en: ['Hike the kettlebell back between your legs.', 'Snap your hips forward to float it to chest height.', 'Let it fall and hinge to absorb.'], nl: ['Zwaai de kettlebell naar achter tussen je benen.', 'Stuw je heupen krachtig naar voren zodat hij tot borsthoogte zweeft.', 'Laat hem vallen en scharnier om op te vangen.'] },
    mistakes: { en: ['Lifting with the arms', 'Squatting the swing'], nl: ['Met je armen tillen', 'Squatten in plaats van scharnieren'] } },
  { id: 'hip_thrust', name: { en: 'Barbell Hip Thrust', nl: 'Hip thrust met halter' }, pattern: 'hinge', primary: ['glutes'], secondary: ['hamstrings'], equipment: ['barbell', 'bench'], difficulty: 2, compound: true, pose: 'bridge',
    steps: { en: ['Upper back on a bench, bar padded over your hips.', 'Drive hips up until your torso is level.', 'Pause, then lower under control.'], nl: ['Bovenrug tegen een bank, stang met kussen over je heupen.', 'Duw je heupen omhoog tot je romp horizontaal is.', 'Pauzeer en laat gecontroleerd zakken.'] },
    mistakes: { en: ['Overarching the lower back', 'Feet too far out'], nl: ['Onderrug overstrekken', 'Voeten te ver weg'] } },
  { id: 'glute_bridge', name: { en: 'Glute Bridge', nl: 'Glute bridge' }, pattern: 'hinge', primary: ['glutes'], secondary: ['hamstrings'], equipment: ['bodyweight'], difficulty: 1, contra: ['no_lying_flat'], pose: 'bridge',
    steps: { en: ['Lie on your back, knees bent, feet flat.', 'Squeeze glutes to lift your hips.', 'Lower slowly.'], nl: ['Lig op je rug met gebogen knieën en voeten plat.', 'Span je billen aan en til je heupen op.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Arching the lower back', 'Pushing through toes'], nl: ['Onderrug hol trekken', 'Via je tenen duwen'] } },
  { id: 'single_leg_glute_bridge', name: { en: 'Single-leg Glute Bridge', nl: 'Eenbenige glute bridge' }, pattern: 'hinge', primary: ['glutes'], secondary: ['hamstrings'], equipment: ['bodyweight'], difficulty: 2, contra: ['no_lying_flat'], pose: 'bridge',
    steps: { en: ['Lie on your back with one foot planted and the other leg raised.', 'Drive the hips up through the planted heel.', 'Lower with control.'], nl: ['Lig op je rug met één voet op de grond en het andere been omhoog.', 'Duw je heupen omhoog via de hiel op de grond.', 'Laat gecontroleerd zakken.'] },
    mistakes: { en: ['Hips tilting', 'Rushing'], nl: ['Kantelende heupen', 'Haasten'] } },
  { id: 'lying_leg_curl', name: { en: 'Lying Leg Curl', nl: 'Liggende leg curl' }, pattern: 'isolation_leg', primary: ['hamstrings'], equipment: ['machines'], difficulty: 1, pose: 'legcurl',
    steps: { en: ['Lie face down, pad just above your heels.', 'Curl your heels toward your glutes.', 'Lower slowly.'], nl: ['Lig op je buik met het kussen net boven je hielen.', 'Krul je hielen naar je billen.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Hips lifting', 'Fast eccentric'], nl: ['Heupen omhoog', 'Te snel laten zakken'] } },
  { id: 'band_leg_curl', name: { en: 'Band Leg Curl', nl: 'Leg curl met elastiek' }, pattern: 'isolation_leg', primary: ['hamstrings'], equipment: ['bands'], difficulty: 1, pose: 'legcurl',
    steps: { en: ['Anchor a band low and loop it around your ankle, lying face down.', 'Curl the heel toward your glutes.', 'Return slowly.'], nl: ['Bevestig een elastiek laag en lus het om je enkel, liggend op je buik.', 'Krul je hiel naar je billen.', 'Keer langzaam terug.'] },
    mistakes: { en: ['Hips lifting', 'Jerky reps'], nl: ['Heupen omhoog', 'Schokkerige herhalingen'] } },
  { id: 'cable_pull_through', name: { en: 'Cable Pull-through', nl: 'Cable pull-through' }, pattern: 'hinge', primary: ['glutes', 'hamstrings'], equipment: ['cables'], difficulty: 1, compound: true, pose: 'hinge',
    steps: { en: ['Face away from a low pulley, rope between your legs.', 'Hinge back letting the rope pull your hips.', 'Drive hips forward to stand tall.'], nl: ['Sta met je rug naar een lage katrol, touw tussen je benen.', 'Scharnier naar achter en laat het touw aan je heupen trekken.', 'Stuw je heupen naar voren tot je rechtop staat.'] },
    mistakes: { en: ['Pulling with arms', 'Squatting'], nl: ['Met je armen trekken', 'Hurken'] } },

  // ───────── CALVES ─────────
  { id: 'standing_calf_raise', name: { en: 'Standing Calf Raise', nl: 'Staande kuitheffing' }, pattern: 'calf', primary: ['calves'], equipment: ['bodyweight'], difficulty: 1, pose: 'calf',
    steps: { en: ['Stand with the balls of your feet on a step.', 'Rise as high as possible onto your toes.', 'Lower slowly into a stretch.'], nl: ['Sta met de bal van je voeten op een trede.', 'Kom zo hoog mogelijk op je tenen.', 'Laat langzaam zakken tot een rek.'] },
    mistakes: { en: ['Bouncing', 'Partial range'], nl: ['Veren', 'Halve beweging'] } },
  { id: 'machine_calf_raise', name: { en: 'Machine Calf Raise', nl: 'Kuitheffing machine' }, pattern: 'calf', primary: ['calves'], equipment: ['machines'], difficulty: 1, pose: 'calf',
    steps: { en: ['Set the shoulder pads and stand on the platform edge.', 'Rise onto your toes and pause.', 'Lower into a full stretch.'], nl: ['Stel de schouderkussens in en sta op de rand van het platform.', 'Kom op je tenen en pauzeer.', 'Laat zakken tot een volledige rek.'] },
    mistakes: { en: ['Bending knees to cheat', 'Too fast'], nl: ['Knieën buigen om mee te helpen', 'Te snel'] } },
  { id: 'db_calf_raise', name: { en: 'Dumbbell Calf Raise', nl: 'Kuitheffing met dumbbells' }, pattern: 'calf', primary: ['calves'], equipment: ['dumbbells'], difficulty: 1, pose: 'calf',
    steps: { en: ['Hold dumbbells at your sides, balls of feet on a step.', 'Rise up onto your toes.', 'Lower slowly.'], nl: ['Houd dumbbells langs je zij, bal van je voeten op een trede.', 'Kom omhoog op je tenen.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Bouncing', 'Leaning'], nl: ['Veren', 'Leunen'] } },

  // ───────── CORE ─────────
  { id: 'plank', name: { en: 'Forearm Plank', nl: 'Plank op onderarmen' }, pattern: 'core', primary: ['abs'], equipment: ['bodyweight'], difficulty: 1, pose: 'plank',
    steps: { en: ['Forearms under shoulders, body straight from head to heels.', 'Squeeze glutes and brace your abs.', 'Hold while breathing steadily.'], nl: ['Onderarmen onder je schouders, lichaam recht van hoofd tot hielen.', 'Span je billen en buik aan.', 'Houd vast terwijl je rustig doorademt.'] },
    mistakes: { en: ['Hips sagging', 'Holding breath'], nl: ['Doorzakkende heupen', 'Adem inhouden'] } },
  { id: 'dead_bug', name: { en: 'Dead Bug', nl: 'Dead bug' }, pattern: 'core', primary: ['abs'], equipment: ['bodyweight'], difficulty: 1, contra: ['no_lying_flat'], pose: 'crunch',
    steps: { en: ['Lie on your back, arms up, knees at 90°.', 'Lower opposite arm and leg while keeping your lower back flat.', 'Return and switch sides.'], nl: ['Lig op je rug, armen omhoog, knieën op 90°.', 'Laat tegenovergestelde arm en been zakken terwijl je onderrug plat blijft.', 'Keer terug en wissel van kant.'] },
    mistakes: { en: ['Lower back arching', 'Moving too fast'], nl: ['Onderrug die hol wordt', 'Te snel bewegen'] } },
  { id: 'crunch', name: { en: 'Crunch', nl: 'Crunch' }, pattern: 'core', primary: ['abs'], equipment: ['bodyweight'], difficulty: 1, contra: ['no_lying_flat'], pose: 'crunch',
    steps: { en: ['Lie with knees bent, hands lightly at your temples.', 'Curl your ribs toward your pelvis.', 'Lower slowly.'], nl: ['Lig met gebogen knieën, handen licht bij je slapen.', 'Rol je ribben richting je bekken.', 'Laat langzaam zakken.'] },
    mistakes: { en: ['Pulling on the neck', 'Using momentum'], nl: ['Aan je nek trekken', 'Momentum gebruiken'] } },
  { id: 'cable_crunch', name: { en: 'Kneeling Cable Crunch', nl: 'Knielende cable crunch' }, pattern: 'core', primary: ['abs'], equipment: ['cables'], difficulty: 2, pose: 'crunch',
    steps: { en: ['Kneel below a high pulley holding a rope by your head.', 'Crunch your ribs toward your hips.', 'Return slowly.'], nl: ['Kniel onder een hoge katrol en houd een touw naast je hoofd.', 'Krul je ribben naar je heupen.', 'Keer langzaam terug.'] },
    mistakes: { en: ['Hinging at the hips', 'Pulling with arms'], nl: ['Scharnieren in je heupen', 'Met je armen trekken'] } },
  { id: 'pallof_press', name: { en: 'Pallof Press', nl: 'Pallof press' }, pattern: 'core', primary: ['abs'], equipment: ['bands'], difficulty: 1, pose: 'press_flat',
    steps: { en: ['Stand side-on to an anchored band at chest height.', 'Press the band straight out without letting your torso rotate.', 'Return to your chest.'], nl: ['Sta zijwaarts naast een bevestigd elastiek op borsthoogte.', 'Druk het elastiek recht naar voren zonder dat je romp meedraait.', 'Breng terug naar je borst.'] },
    mistakes: { en: ['Rotating', 'Standing too close'], nl: ['Meedraaien', 'Te dicht bij het anker staan'] } },
  { id: 'hanging_knee_raise', name: { en: 'Hanging Knee Raise', nl: 'Hangende knieheffing' }, pattern: 'core', primary: ['abs'], secondary: ['forearms'], equipment: ['pullup_bar'], difficulty: 2, contra: ['no_grip_heavy', 'no_overhead'], pose: 'pullup',
    steps: { en: ['Hang from the bar with straight arms.', 'Raise your knees toward your chest, tilting the pelvis.', 'Lower without swinging.'], nl: ['Hang aan de stang met gestrekte armen.', 'Breng je knieën naar je borst en kantel je bekken.', 'Laat zakken zonder te zwaaien.'] },
    mistakes: { en: ['Swinging', 'Only lifting legs from hips'], nl: ['Zwaaien', 'Alleen de benen optillen vanuit de heup'] } },
  { id: 'side_plank', name: { en: 'Side Plank', nl: 'Zijplank' }, pattern: 'core', primary: ['abs'], secondary: ['glutes'], equipment: ['bodyweight'], difficulty: 1, pose: 'plank',
    steps: { en: ['Lie on your side, forearm under your shoulder.', 'Lift your hips into a straight line.', 'Hold, then switch sides.'], nl: ['Lig op je zij met je onderarm onder je schouder.', 'Til je heupen op tot één rechte lijn.', 'Houd vast en wissel dan van kant.'] },
    mistakes: { en: ['Hips dropping', 'Rolling forward'], nl: ['Heupen die zakken', 'Naar voren rollen'] } },
  { id: 'bird_dog', name: { en: 'Bird Dog', nl: 'Bird dog' }, pattern: 'core', primary: ['abs', 'back'], secondary: ['glutes'], equipment: ['bodyweight'], difficulty: 1, contra: ['no_wrist_loading'], pose: 'plank',
    steps: { en: ['Start on hands and knees.', 'Extend opposite arm and leg until level with your torso.', 'Return slowly and switch.'], nl: ['Begin op handen en knieën.', 'Strek tegenovergestelde arm en been tot ze in lijn zijn met je romp.', 'Keer langzaam terug en wissel.'] },
    mistakes: { en: ['Hips rotating', 'Arching the back'], nl: ['Draaiende heupen', 'Holle rug'] } },

  // ───────── CONDITIONING ─────────
  { id: 'jump_squat', name: { en: 'Jump Squat', nl: 'Squat jump' }, pattern: 'conditioning', primary: ['quads', 'glutes'], secondary: ['calves'], equipment: ['bodyweight'], difficulty: 2, compound: true, contra: ['no_jumping', 'no_deep_knee_flexion'], pose: 'jump',
    steps: { en: ['Squat to a comfortable depth.', 'Jump explosively.', 'Land softly and sink straight into the next rep.'], nl: ['Zak in een squat tot een comfortabele diepte.', 'Spring explosief omhoog.', 'Land zacht en zak direct door naar de volgende herhaling.'] },
    mistakes: { en: ['Stiff landings', 'Knees caving on landing'], nl: ['Stijve landingen', 'Knieën naar binnen bij de landing'] } },
  { id: 'burpee', name: { en: 'Burpee', nl: 'Burpee' }, pattern: 'conditioning', primary: ['quads', 'chest'], secondary: ['abs', 'shoulders'], equipment: ['bodyweight'], difficulty: 2, compound: true, contra: ['no_jumping', 'no_wrist_loading'], pose: 'jump',
    steps: { en: ['Squat down and place your hands on the floor.', 'Jump or step your feet back to a plank.', 'Return feet to hands and jump up.'], nl: ['Zak door je knieën en zet je handen op de grond.', 'Spring of stap met je voeten naar achter tot een plank.', 'Breng je voeten terug naar je handen en spring omhoog.'] },
    mistakes: { en: ['Sagging in the plank', 'Landing heavily'], nl: ['Doorzakken in de plank', 'Hard landen'] } },
  { id: 'mountain_climber', name: { en: 'Mountain Climber', nl: 'Mountain climber' }, pattern: 'conditioning', primary: ['abs'], secondary: ['shoulders', 'quads'], equipment: ['bodyweight'], difficulty: 1, contra: ['no_wrist_loading'], pose: 'plank',
    steps: { en: ['Start in a high plank.', 'Drive knees alternately toward your chest.', 'Keep hips level throughout.'], nl: ['Begin in een hoge plank.', 'Breng afwisselend je knieën naar je borst.', 'Houd je heupen de hele tijd op gelijke hoogte.'] },
    mistakes: { en: ['Hips bouncing high', 'Shoulders behind hands'], nl: ['Heupen die omhoog springen', 'Schouders achter je handen'] } },
  { id: 'interval_run', name: { en: 'Interval Run', nl: 'Intervalloop' }, pattern: 'conditioning', primary: ['quads', 'calves'], secondary: ['hamstrings', 'glutes'], equipment: ['bodyweight'], difficulty: 2, compound: true, contra: ['no_running', 'no_jumping'], pose: 'jump',
    steps: { en: ['Warm up with 5 minutes of easy jogging.', 'Run hard for the work interval at a pace you can control.', 'Walk or jog easy for the recovery interval.'], nl: ['Warm 5 minuten op met rustig joggen.', 'Loop hard tijdens het werkinterval in een tempo dat je onder controle hebt.', 'Wandel of jog rustig tijdens het herstelinterval.'] },
    mistakes: { en: ['Starting too fast', 'Skipping the warm-up'], nl: ['Te snel starten', 'De warming-up overslaan'] } },
  { id: 'bike_intervals', name: { en: 'Bike Intervals', nl: 'Fietsintervallen' }, pattern: 'conditioning', primary: ['quads', 'glutes'], secondary: ['calves'], equipment: ['machines'], difficulty: 1, compound: true, pose: 'bike',
    steps: { en: ['Set the seat so your knee is slightly bent at the bottom.', 'Pedal hard for the work interval.', 'Pedal easy during the recovery interval.'], nl: ['Stel het zadel zo in dat je knie onderin licht gebogen is.', 'Trap hard tijdens het werkinterval.', 'Trap rustig tijdens het herstelinterval.'] },
    mistakes: { en: ['Seat too low', 'Starting the first interval too hard'], nl: ['Zadel te laag', 'Het eerste interval te hard starten'] } },
  { id: 'rower_intervals', name: { en: 'Rowing Intervals', nl: 'Roei-intervallen' }, pattern: 'conditioning', primary: ['back', 'quads'], secondary: ['hamstrings', 'biceps'], equipment: ['machines'], difficulty: 2, compound: true, contra: ['no_spinal_loading'], pose: 'row',
    steps: { en: ['Drive with the legs first, then lean back slightly and pull the handle to your ribs.', 'Return arms, then body, then legs.', 'Row hard for the work interval, easy for the recovery.'], nl: ['Duw eerst af met je benen, leun dan iets achterover en trek het handvat naar je ribben.', 'Keer terug: eerst armen, dan romp, dan benen.', 'Roei hard tijdens het werkinterval, rustig tijdens het herstel.'] },
    mistakes: { en: ['Pulling with the arms first', 'Rounding the back'], nl: ['Eerst met je armen trekken', 'Bolle rug'] } },
  { id: 'brisk_walk', name: { en: 'Incline Walk / Easy Cardio', nl: 'Stevig wandelen / rustige cardio' }, pattern: 'conditioning', primary: ['calves', 'glutes'], secondary: ['quads'], equipment: ['bodyweight'], difficulty: 1, compound: true, pose: 'carry',
    steps: { en: ['Walk briskly (treadmill on an incline, outside, or easy cycling).', 'Keep a pace where you can still talk in short sentences.', 'Keep the effort steady for the whole duration.'], nl: ['Wandel stevig (loopband op een helling, buiten, of rustig fietsen).', 'Houd een tempo aan waarbij je nog in korte zinnen kunt praten.', 'Houd de inspanning de hele tijd gelijk.'] },
    mistakes: { en: ['Holding the treadmill handles', 'Going too hard (this should feel easy)'], nl: ['Je vasthouden aan de loopband', 'Te hard gaan (dit hoort rustig te voelen)'] } },
  { id: 'jump_rope', name: { en: 'Jump Rope', nl: 'Touwtjespringen' }, pattern: 'conditioning', primary: ['calves'], secondary: ['shoulders', 'quads'], equipment: ['bodyweight'], difficulty: 2, contra: ['no_jumping'], pose: 'jump',
    steps: { en: ['Hold the handles at hip height, elbows close to your body.', 'Turn the rope from the wrists and jump just high enough to clear it.', 'Land softly on the balls of your feet.'], nl: ['Houd de handvatten op heuphoogte, ellebogen dicht bij je lichaam.', 'Draai het touw vanuit je polsen en spring net hoog genoeg.', 'Land zacht op de bal van je voeten.'] },
    mistakes: { en: ['Jumping too high', 'Swinging the rope with the whole arm'], nl: ['Te hoog springen', 'Het touw met je hele arm draaien'] } },
  { id: 'shadow_boxing', name: { en: 'Shadow Boxing', nl: 'Schaduwboksen' }, pattern: 'conditioning', primary: ['shoulders', 'abs'], secondary: ['calves', 'back'], equipment: ['bodyweight'], difficulty: 1, compound: true, pose: 'punch',
    steps: { en: ['Stand in your fighting stance with your guard up.', 'Throw relaxed combinations while moving your feet.', 'Exhale on every punch and return to guard each time.'], nl: ['Sta in je gevechtshouding met je dekking omhoog.', 'Gooi ontspannen combinaties terwijl je je voeten beweegt.', 'Adem uit bij elke stoot en keer telkens terug naar je dekking.'] },
    mistakes: { en: ['Dropping the guard', 'Standing still'], nl: ['Dekking laten zakken', 'Stil blijven staan'] } },
  // ───────── EXPLOSIVE POWER ─────────
  { id: 'box_jump', name: { en: 'Box Jump', nl: 'Box jump' }, pattern: 'power', primary: ['quads', 'glutes'], secondary: ['calves'], equipment: ['plyo_box'], difficulty: 2, compound: true, contra: ['no_jumping'], pose: 'jump',
    steps: { en: ['Stand an arm’s length from a sturdy box.', 'Swing your arms and jump explosively onto the box, landing softly with both feet.', 'Stand tall, then step down — don’t jump down.'], nl: ['Sta een armlengte van een stevige box.', 'Zwaai je armen en spring explosief op de box; land zacht met beide voeten.', 'Kom rechtop en stap naar beneden — spring niet naar beneden.'] },
    mistakes: { en: ['Box too high', 'Landing with knees caving in'], nl: ['Box te hoog', 'Landen met naar binnen vallende knieën'] } },
  { id: 'broad_jump', name: { en: 'Broad Jump', nl: 'Verspringen uit stand' }, pattern: 'power', primary: ['glutes', 'quads'], secondary: ['hamstrings', 'calves'], equipment: ['bodyweight'], difficulty: 2, compound: true, contra: ['no_jumping'], pose: 'jump',
    steps: { en: ['Feet hip-width, swing arms back and load the hips.', 'Jump forward as far as you can.', 'Stick the landing softly, then walk back and reset.'], nl: ['Voeten op heupbreedte, zwaai je armen naar achter en laad je heupen.', 'Spring zo ver mogelijk naar voren.', 'Land zacht en stabiel, loop terug en reset.'] },
    mistakes: { en: ['Stiff-legged landing', 'Rushing the reps'], nl: ['Landen met gestrekte benen', 'De herhalingen afraffelen'] } },
  { id: 'med_ball_slam', name: { en: 'Medicine Ball Slam', nl: 'Medicine ball slam' }, pattern: 'power', primary: ['abs', 'back'], secondary: ['shoulders'], equipment: ['medball'], difficulty: 1, compound: true, contra: ['no_overhead'], pose: 'press_overhead',
    steps: { en: ['Lift the ball overhead, rising onto your toes.', 'Slam it into the floor as hard as you can, hinging at the hips.', 'Catch or pick it up and repeat.'], nl: ['Til de bal boven je hoofd en kom op je tenen.', 'Smijt hem zo hard mogelijk op de grond, buigend vanuit je heupen.', 'Vang of pak hem op en herhaal.'] },
    mistakes: { en: ['Using only the arms', 'Rounding the back when picking up'], nl: ['Alleen je armen gebruiken', 'Bolle rug bij het oppakken'] } },
  { id: 'med_ball_rotational_throw', name: { en: 'Rotational Med Ball Throw', nl: 'Rotatieworp met medicine ball' }, pattern: 'power', primary: ['abs', 'glutes'], secondary: ['shoulders', 'back'], equipment: ['medball'], difficulty: 2, compound: true, pose: 'punch',
    steps: { en: ['Stand side-on to a wall, ball at your back hip.', 'Drive from the back foot, rotate the hips and throw the ball into the wall.', 'Catch it and reset. Do both sides.'], nl: ['Sta zijwaarts naar een muur, bal bij je achterste heup.', 'Zet af met je achterste voet, draai je heupen en gooi de bal tegen de muur.', 'Vang hem en reset. Doe beide kanten.'] },
    mistakes: { en: ['Throwing with the arms only', 'Not turning the back foot'], nl: ['Alleen met je armen gooien', 'Je achterste voet niet meedraaien'] } },
  { id: 'med_ball_chest_pass', name: { en: 'Med Ball Chest Pass', nl: 'Borstpass met medicine ball' }, pattern: 'power', primary: ['chest', 'triceps'], secondary: ['shoulders', 'abs'], equipment: ['medball'], difficulty: 1, compound: true, pose: 'punch',
    steps: { en: ['Hold the ball at your chest, staggered stance facing a wall.', 'Push it explosively into the wall.', 'Catch and repeat with maximum speed.'], nl: ['Houd de bal bij je borst, versprongen stand richting een muur.', 'Duw hem explosief tegen de muur.', 'Vang en herhaal met maximale snelheid.'] },
    mistakes: { en: ['Slow, pushing reps', 'Elbows flaring'], nl: ['Langzame, duwende herhalingen', 'Ellebogen naar buiten'] } },
  { id: 'plyo_push_up', name: { en: 'Explosive Push-up', nl: 'Explosieve push-up' }, pattern: 'power', primary: ['chest', 'triceps'], secondary: ['shoulders'], equipment: ['bodyweight'], difficulty: 3, compound: true, contra: ['no_wrist_loading'], pose: 'pushup',
    steps: { en: ['Start in a strong push-up position.', 'Lower under control, then push so hard that your hands leave the floor.', 'Land softly with bent elbows.'], nl: ['Begin in een stevige push-uphouding.', 'Zak gecontroleerd en duw zo hard dat je handen loskomen.', 'Land zacht met gebogen ellebogen.'] },
    mistakes: { en: ['Sagging hips', 'Landing on locked arms'], nl: ['Doorzakkende heupen', 'Landen op gestrekte armen'] } },
  // ───────── BOXING TECHNIQUE ─────────
  { id: 'heavy_bag_rounds', name: { en: 'Heavy Bag Rounds', nl: 'Bokszak-rondes' }, pattern: 'skill', primary: ['shoulders', 'abs'], secondary: ['back', 'triceps', 'calves'], equipment: ['heavy_bag'], difficulty: 2, compound: true, contra: ['no_wrist_loading'], pose: 'punch',
    steps: { en: ['Wrap your hands and wear gloves.', 'Work combinations with good technique: jab, cross, hooks — move after every combination.', 'Keep your guard up and turn your hips into the power shots.'], nl: ['Tape je handen in en draag handschoenen.', 'Werk combinaties met goede techniek: jab, cross, hoeken — beweeg na elke combinatie.', 'Houd je dekking hoog en draai je heupen mee bij de krachtstoten.'] },
    mistakes: { en: ['Dropping the guard after punching', 'Pushing instead of snapping punches'], nl: ['Dekking laten zakken na een stoot', 'Duwen in plaats van snel stoten'] } },
  { id: 'band_punches', name: { en: 'Resisted Band Punches', nl: 'Stoten met weerstandsband' }, pattern: 'skill', primary: ['shoulders', 'chest'], secondary: ['abs', 'triceps'], equipment: ['bands'], difficulty: 1, contra: ['no_wrist_loading'], pose: 'punch',
    steps: { en: ['Anchor a band behind you at shoulder height and hold the ends.', 'Throw fast straight punches against the band, rotating your hips.', 'Return to guard under control.'], nl: ['Bevestig een band achter je op schouderhoogte en houd de uiteinden vast.', 'Gooi snelle rechte stoten tegen de band in, met heupdraai.', 'Keer gecontroleerd terug naar je dekking.'] },
    mistakes: { en: ['Leaning forward', 'Letting the band pull the arm back'], nl: ['Voorover leunen', 'Je arm terug laten trekken door de band'] } },
  { id: 'slip_roll_drill', name: { en: 'Slip & Roll Drill', nl: 'Slip & roll-oefening' }, pattern: 'skill', primary: ['quads', 'abs'], secondary: ['glutes', 'calves'], equipment: ['bodyweight'], difficulty: 1, pose: 'punch',
    steps: { en: ['Stand in your stance (optionally next to a rope or line at shoulder height).', 'Slip left and right by rotating the shoulders, then roll under by bending the knees.', 'Return to guard and add a counter punch after each defence.'], nl: ['Sta in je gevechtshouding (eventueel naast een touw of lijn op schouderhoogte).', 'Slip links en rechts door je schouders te draaien, en duik onder door door je knieën te zakken.', 'Keer terug naar je dekking en voeg na elke verdediging een counterstoot toe.'] },
    mistakes: { en: ['Bending at the waist instead of the knees', 'Eyes off the opponent'], nl: ['Vanuit je middel buigen in plaats van je knieën', 'Je ogen van je tegenstander halen'] } },
  // ───────── FOOTWORK & COORDINATION ─────────
  { id: 'ladder_in_out', name: { en: 'Agility Ladder: In-In-Out-Out', nl: 'Loopladder: in-in-uit-uit' }, pattern: 'agility', primary: ['calves', 'quads'], secondary: ['glutes'], equipment: ['agility_ladder'], difficulty: 1, pose: 'carry',
    steps: { en: ['Face the ladder sideways or forwards.', 'Step both feet into a square, then both feet out — quick, light steps on the balls of the feet.', 'Move through the whole ladder; focus on rhythm before speed.'], nl: ['Sta naar de ladder toe.', 'Stap met beide voeten in een vak en daarna weer uit — snelle, lichte passen op de bal van je voeten.', 'Ga door de hele ladder; eerst ritme, dan snelheid.'] },
    mistakes: { en: ['Looking down the whole time', 'Heavy, flat-footed steps'], nl: ['De hele tijd naar beneden kijken', 'Zware passen met platte voeten'] } },
  { id: 'ladder_lateral_shuffle', name: { en: 'Agility Ladder: Lateral Shuffle', nl: 'Loopladder: zijwaartse shuffle' }, pattern: 'agility', primary: ['calves', 'glutes'], secondary: ['quads'], equipment: ['agility_ladder'], difficulty: 1, pose: 'carry',
    steps: { en: ['Stand beside the ladder.', 'Shuffle sideways with both feet touching each square.', 'Stay low and keep your hands up like your guard.'], nl: ['Sta naast de ladder.', 'Shuffle zijwaarts en raak met beide voeten elk vak.', 'Blijf laag en houd je handen omhoog als je dekking.'] },
    mistakes: { en: ['Crossing the feet', 'Standing up tall'], nl: ['Je voeten kruisen', 'Rechtop gaan staan'] } },
  { id: 'boxer_footwork', name: { en: 'Boxer Footwork Drill', nl: 'Bokser-voetenwerk' }, pattern: 'agility', primary: ['calves', 'quads'], secondary: ['glutes', 'abs'], equipment: ['bodyweight'], difficulty: 1, pose: 'carry',
    steps: { en: ['From your stance, step-drag forward, back, left and right — never cross your feet.', 'Add pivots on the front foot to change angles.', 'Stay on the balls of your feet with your guard up the whole round.'], nl: ['Vanuit je gevechtshouding: stap-sleep naar voren, achter, links en rechts — kruis nooit je voeten.', 'Voeg pivots op je voorste voet toe om van hoek te veranderen.', 'Blijf de hele ronde op de bal van je voeten met je dekking omhoog.'] },
    mistakes: { en: ['Feet too close together', 'Bouncing too high'], nl: ['Voeten te dicht bij elkaar', 'Te hoog stuiteren'] } },
  { id: 'lateral_shuffle', name: { en: 'Lateral Shuffle & Sprint', nl: 'Zijwaartse shuffle met sprint' }, pattern: 'agility', primary: ['quads', 'glutes'], secondary: ['calves'], equipment: ['bodyweight'], difficulty: 1, contra: ['no_running'], pose: 'carry',
    steps: { en: ['Mark two points about 4 m apart.', 'Shuffle sideways to one side, touch the floor, shuffle back.', 'Finish each rep with a short forward sprint.'], nl: ['Markeer twee punten op ongeveer 4 m afstand.', 'Shuffle zijwaarts naar één kant, raak de grond aan, shuffle terug.', 'Eindig elke herhaling met een korte sprint naar voren.'] },
    mistakes: { en: ['Standing tall', 'Crossing the feet'], nl: ['Rechtop staan', 'Je voeten kruisen'] } },
  { id: 'skater_hops', name: { en: 'Skater Hops', nl: 'Skater hops' }, pattern: 'agility', primary: ['glutes', 'quads'], secondary: ['calves', 'abs'], equipment: ['bodyweight'], difficulty: 2, contra: ['no_jumping'], pose: 'jump',
    steps: { en: ['Hop sideways from one leg to the other, like a speed skater.', 'Land softly and hold balance for a moment.', 'Keep your chest up and knee over toes.'], nl: ['Spring zijwaarts van het ene been op het andere, als een schaatser.', 'Land zacht en houd even je balans vast.', 'Houd je borst omhoog en je knie boven je tenen.'] },
    mistakes: { en: ['Knee caving on landing', 'Rushing without balance'], nl: ['Knie naar binnen bij landing', 'Afraffelen zonder balans'] } },
  { id: 'kb_carry_march', name: { en: 'Suitcase March', nl: 'Suitcase march' }, pattern: 'carry', primary: ['abs'], secondary: ['forearms', 'glutes'], equipment: ['kettlebells'], difficulty: 1, compound: true, pose: 'carry',
    steps: { en: ['Hold one kettlebell at your side.', 'March slowly, lifting knees to hip height without leaning.', 'Switch hands halfway.'], nl: ['Houd één kettlebell naast je.', 'Marcheer langzaam en til je knieën tot heuphoogte zonder te leunen.', 'Wissel halverwege van hand.'] },
    mistakes: { en: ['Leaning toward the weight', 'Rushing'], nl: ['Naar het gewicht leunen', 'Haasten'] } },
  { id: 'band_squat', name: { en: 'Banded Squat', nl: 'Squat met elastiek' }, pattern: 'squat', primary: ['quads', 'glutes'], equipment: ['bands'], difficulty: 1, compound: true, contra: ['no_deep_knee_flexion'], pose: 'squat',
    steps: { en: ['Stand on a band and hold it at shoulder height.', 'Squat down keeping your chest tall.', 'Drive up against the band.'], nl: ['Sta op een elastiek en houd het op schouderhoogte.', 'Zak in een squat met je borst omhoog.', 'Duw omhoog tegen het elastiek in.'] },
    mistakes: { en: ['Knees caving', 'Heels lifting'], nl: ['Knieën naar binnen', 'Hielen los'] } },
  { id: 'band_good_morning', name: { en: 'Band Good Morning', nl: 'Good morning met elastiek' }, pattern: 'hinge', primary: ['hamstrings', 'glutes'], equipment: ['bands'], difficulty: 1, pose: 'hinge',
    steps: { en: ['Stand on a band with it looped behind your neck.', 'Hinge forward with soft knees and a neutral spine.', 'Stand tall by driving the hips forward.'], nl: ['Sta op een elastiek met de lus achter je nek.', 'Scharnier naar voren met licht gebogen knieën en neutrale rug.', 'Kom rechtop door je heupen naar voren te stuwen.'] },
    mistakes: { en: ['Rounding the back', 'Bending knees too much'], nl: ['Bolle rug', 'Knieën te veel buigen'] } },
];

// ───────── athletic metadata for the original library (derived; explicit where the pattern alone is ambiguous) ─────────
const Q_BY_PATTERN: Partial<Record<Pattern, [string[], string[]]>> = {
  horizontal_push: [['max_strength', 'functional_strength'], ['joint_stability']], vertical_push: [['max_strength', 'functional_strength'], ['shoulder_mobility', 'core_stability']],
  horizontal_pull: [['functional_strength', 'max_strength'], ['joint_stability', 'grip']], vertical_pull: [['relative_strength', 'max_strength'], ['grip', 'shoulder_mobility']],
  squat: [['max_strength', 'functional_strength'], ['core_stability', 'ankle_mobility']], hinge: [['max_strength', 'functional_strength'], ['core_stability', 'grip']],
  lunge: [['functional_strength', 'dynamic_balance'], ['joint_stability', 'hip_mobility']], isolation_arm: [['muscular_endurance'], ['joint_stability']],
  isolation_shoulder: [['muscular_endurance', 'joint_stability'], ['injury_resilience']], isolation_leg: [['muscular_endurance'], ['joint_stability']],
  core: [['core_stability'], ['isometric', 'injury_resilience']], calf: [['tendon'], ['joint_stability', 'muscular_endurance']],
  carry: [['grip', 'core_stability'], ['work_capacity', 'functional_strength']], conditioning: [['work_capacity', 'anaerobic_capacity'], ['aerobic_capacity']],
  power: [['explosive_power', 'rfd'], ['force_velocity']], skill: [['limb_coordination', 'eye_hand'], ['rotational_power']], agility: [['footwork', 'agility'], ['rhythm', 'change_of_direction']],
};
const Q_OVERRIDE: Record<string, [string[], string[]]> = {
  push_up: [['relative_strength', 'functional_strength'], ['core_stability']], pull_up: [['relative_strength', 'grip'], ['max_strength']], chin_up: [['relative_strength', 'grip'], ['max_strength']],
  inverted_row: [['relative_strength'], ['core_stability']], dips: [['relative_strength', 'max_strength'], ['joint_stability']],
  face_pull: [['joint_stability', 'injury_resilience'], ['shoulder_mobility']], band_pull_apart: [['joint_stability', 'shoulder_mobility'], ['injury_resilience']],
  pallof_press: [['core_stability', 'rotational_power'], ['injury_resilience']], side_plank: [['core_stability', 'isometric'], ['joint_stability']], plank: [['core_stability', 'isometric'], []],
  bird_dog: [['core_stability', 'movement_control'], ['limb_coordination']], dead_bug: [['core_stability', 'limb_coordination'], ['movement_control']],
  kb_swing: [['explosive_power', 'functional_strength'], ['work_capacity', 'grip']], hip_thrust: [['max_strength'], ['functional_strength']],
  farmer_carry: [['grip', 'functional_strength'], ['core_stability', 'work_capacity']], wrist_curl: [['grip'], ['joint_stability']],
  jump_squat: [['jump', 'explosive_power'], ['reactive_strength']], burpee: [['work_capacity', 'anaerobic_capacity'], ['limb_coordination']],
  mountain_climber: [['work_capacity', 'core_stability'], ['anaerobic_capacity']], interval_run: [['repeated_sprint', 'anaerobic_capacity'], ['acceleration', 'vo2max']],
  bike_intervals: [['anaerobic_capacity', 'aerobic_power'], ['vo2max']], rower_intervals: [['aerobic_power', 'anaerobic_capacity'], ['work_capacity']],
  brisk_walk: [['aerobic_capacity', 'recovery_capacity'], []], jump_rope: [['rhythm', 'footwork'], ['aerobic_capacity', 'reactive_strength']],
  shadow_boxing: [['limb_coordination', 'aerobic_capacity'], ['footwork', 'rhythm']], box_jump: [['jump', 'explosive_power'], ['rfd']], broad_jump: [['jump', 'explosive_power'], ['acceleration']],
  med_ball_rotational_throw: [['rotational_power', 'explosive_power'], ['rfd']], med_ball_chest_pass: [['explosive_power', 'rfd'], ['force_velocity']],
  med_ball_slam: [['explosive_power', 'work_capacity'], ['rfd']], plyo_push_up: [['explosive_power', 'relative_strength'], ['rfd']],
  heavy_bag_rounds: [['limb_coordination', 'anaerobic_capacity'], ['rotational_power', 'eye_hand']], band_punches: [['rfd', 'limb_coordination'], ['rotational_power']],
  slip_roll_drill: [['reaction', 'movement_control'], ['limb_coordination']], ladder_in_out: [['footwork', 'limb_coordination'], ['rhythm']],
  ladder_lateral_shuffle: [['footwork', 'lateral_speed'], ['rhythm']], boxer_footwork: [['footwork', 'dynamic_balance'], ['rhythm']],
  lateral_shuffle: [['lateral_speed', 'change_of_direction'], ['deceleration']], skater_hops: [['lateral_speed', 'dynamic_balance'], ['reactive_strength']],
  single_leg_glute_bridge: [['functional_strength', 'joint_stability'], []], bulgarian_split_squat: [['functional_strength', 'dynamic_balance'], ['hip_mobility']],
};
const IMPACT: Record<string, 0 | 1 | 2 | 3> = { box_jump: 2, broad_jump: 2, jump_squat: 2, burpee: 1, interval_run: 2, jump_rope: 1, skater_hops: 2, plyo_push_up: 2, lateral_shuffle: 1, mountain_climber: 1 };

/** Animation per exercise (pose library in components/exercise/poses.ts). Overrides the pose in the raw definitions. */
const POSE_FOR: Record<string, PoseKey> = {
  // original library — more specific movements now available
  interval_run: 'run', brisk_walk: 'walk', jump_rope: 'rope', mountain_climber: 'crawl', med_ball_slam: 'slam', rower_intervals: 'rower',
  broad_jump: 'broad_jump', skater_hops: 'lat_bound', ladder_in_out: 'line_hop', ladder_lateral_shuffle: 'shuffle', boxer_footwork: 'shuffle',
  lateral_shuffle: 'shuffle', hanging_knee_raise: 'hang_raise', bird_dog: 'quadruped', pallof_press: 'cable_row',
  // speed & agility
  a_skip: 'skip', wall_drive: 'wall_drive', sprint_acceleration: 'accel', flying_sprint: 'run', sled_sprint: 'accel', sled_push: 'sled_push',
  hill_sprint: 'accel', falling_start: 'accel', repeated_sprints: 'run', pro_agility_shuttle: 'shuffle', t_drill: 'shuffle', cone_zigzag: 'carioca',
  reactive_cone_drill: 'tap', deceleration_drill: 'spanish', split_step_drill: 'split_step', backpedal_drill: 'run', carioca: 'carioca',
  ladder_icky_shuffle: 'shuffle', fencing_lunge_drill: 'fence_lunge',
  // power
  lateral_bound: 'lat_bound', single_leg_hop: 'hop', pogo_jumps: 'pogo', depth_jump: 'jump', split_squat_jump: 'split_jump', line_hops: 'line_hop',
  db_snatch: 'snatch', hang_power_clean: 'clean', push_press: 'press_overhead', trap_bar_jump: 'jump', med_ball_scoop_toss: 'scoop',
  med_ball_shot_put: 'punch', explosive_step_up: 'stepup', sprawl: 'sprawl', med_ball_wall_ball: 'wallball', pop_up_drill: 'popup',
  // rotation & combat
  cable_woodchopper: 'chop', band_woodchopper: 'chop', landmine_rotation: 'chop', landmine_punch: 'punch', cable_punch: 'punch',
  heavy_bag_kicks: 'kick', shadow_kickboxing: 'kick',
  // reaction & coordination
  tennis_ball_drop: 'accel', wall_ball_catch: 'catch', reaction_ball: 'shuffle', reaction_light_drill: 'tap', app_direction_drill: 'shuffle',
  juggling: 'juggle', double_unders: 'rope',
  // balance
  single_leg_balance: 'balance', y_balance_reach: 'reach', balance_pad_stand: 'balance', single_leg_ball_toss: 'balance_toss',
  single_leg_landing: 'hop', hip_airplane: 'sl_rdl',
  // mobility
  worlds_greatest_stretch: 'wgs', hip_90_90: 'hip_switch', cossack_squat: 'cossack', ankle_rocks: 'kneel_lunge', open_book: 'open_book',
  cat_cow: 'quadruped', band_pass_through: 'pass_through', serratus_wall_slide: 'press_overhead', couch_stretch: 'couch', leg_swings: 'leg_swing',
  adductor_rockback: 'rockback',
  // strength & resilience
  trap_bar_deadlift: 'hinge', front_squat: 'squat', single_leg_rdl: 'sl_rdl', nordic_curl: 'nordic', copenhagen_plank: 'plank', lateral_lunge: 'cossack',
  walking_lunge: 'lunge', isometric_split_squat: 'lunge', wall_sit: 'wallsit', single_leg_press: 'legpress', seated_calf_raise: 'seated_calf',
  single_leg_calf_raise: 'calf', tibialis_raise: 'tib', spanish_squat: 'spanish', eccentric_step_down: 'stepdown', single_leg_squat_box: 'sl_squat',
  monster_walk: 'shuffle', sled_drag_backward: 'drag',
  // upper body, grip & core
  straight_arm_pulldown: 'sa_pulldown', cable_external_rotation: 'ext_rot', band_external_rotation: 'ext_rot', scapular_push_up: 'scap_pushup',
  ytw_raise: 'prone_raise', single_arm_cable_row: 'cable_row', weighted_pull_up: 'pullup', dead_hang: 'hang', towel_hang: 'hang', plate_pinch: 'carry',
  scapular_pull_up: 'hang', archer_push_up: 'pushup', wall_handstand_hold: 'handstand', hollow_body_hold: 'hollow', l_sit: 'lsit',
  hanging_leg_raise: 'hang_raise', turkish_get_up: 'getup', bear_crawl: 'crawl', neck_isometrics: 'neck', band_swim_pull: 'swim_pull', overhead_carry: 'carry_oh',
  // conditioning
  zone2_bike: 'bike', threshold_bike: 'bike', cadence_drill: 'bike', airbike_sprints: 'bike', skierg_intervals: 'slam', rower_zone2: 'rower',
  tempo_run: 'run', zone2_run: 'run', vo2_intervals: 'run', treadmill_incline_intervals: 'walk',
};

function safetyKeys(e: { pattern: Pattern; contraindications: Restriction[]; impact: number; difficulty: number }): string[] {
  const k = ['safe.pain'];
  if (e.impact >= 2) k.push('safe.impact');
  if (e.pattern === 'speed' || e.pattern === 'agility') k.push('safe.warm');
  if (e.contraindications.includes('no_overhead')) k.push('safe.overhead');
  if (e.contraindications.includes('no_spinal_loading') || e.contraindications.includes('no_hip_hinge_loaded')) k.push('safe.spine');
  if (e.difficulty === 3) k.push('safe.advanced');
  if (e.pattern === 'skill') k.push('safe.wraps');
  return k;
}

function fromAthletic(a: AthleticDef): Exercise {
  const base = {
    id: a.id, name: a.name, pattern: a.pattern, primary: a.primary, secondary: a.secondary, equipment: a.equipment, locations: locationsFor(a.equipment),
    difficulty: a.difficulty, compound: a.compound, contraindications: a.contra, instructions: a.steps, breathing: breathFor(a.pattern), mistakes: a.mistakes,
    demo: { pose: POSE_FOR[a.id] ?? a.pose, verified: false },
    qualities: a.q, qualities2: a.q2, impact: a.impact, regressions: a.reg ? [a.reg] : [], progressions: a.prog ? [a.prog] : [],
  };
  return { ...base, safety: safetyKeys({ ...base, contraindications: a.contra }) };
}

const CORE: Exercise[] = D.map(d => {
  const [q, q2] = Q_OVERRIDE[d.id] ?? Q_BY_PATTERN[d.pattern] ?? [['functional_strength'], []];
  const contra = d.contra ?? [];
  const impact = IMPACT[d.id] ?? 0;
  const ex: Exercise = {
    id: d.id, name: d.name, pattern: d.pattern, primary: d.primary, secondary: d.secondary ?? [],
    equipment: d.equipment, locations: locationsFor(d.equipment), difficulty: d.difficulty,
    compound: !!d.compound, contraindications: contra,
    instructions: d.steps, breathing: d.breathing ?? breathFor(d.pattern), mistakes: d.mistakes,
    demo: { pose: POSE_FOR[d.id] ?? d.pose, verified: false },
    qualities: q, qualities2: q2, impact, regressions: [], progressions: [], safety: [],
  };
  ex.safety = safetyKeys(ex);
  return ex;
});

export const EXERCISES: Exercise[] = [...CORE, ...ATHLETIC.map(fromAthletic), ...ATHLETIC_2.map(fromAthletic)];

// Automatic regressions/progressions for entries without explicit ones: same pattern, shared primary muscle, one level easier/harder.
for (const e of EXERCISES) {
  const sib = (dd: number) => EXERCISES.filter(x => x.id !== e.id && x.pattern === e.pattern && x.difficulty === e.difficulty + dd && x.primary.some(m => e.primary.includes(m))).slice(0, 2).map(x => x.id);
  if (!e.regressions.length) e.regressions = sib(-1);
  if (!e.progressions.length) e.progressions = sib(1);
}

/** Athletic exercises whose work is given in seconds. */
export const ATHLETIC_TIMED = [...ATHLETIC, ...ATHLETIC_2].filter(a => a.timed).map(a => a.id);

export const EXERCISE_BY_ID: Record<string, Exercise> = Object.fromEntries(EXERCISES.map(e => [e.id, e]));
export const getExercise = (id: string): Exercise | undefined => EXERCISE_BY_ID[id];
