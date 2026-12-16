// Core library: abdominal strength, core stability and functional / sport-specific core work (bodyweight first).
// These are MobExercises so the guided player, timer, voice and animations work unchanged; CORE_META adds the
// training details (primary / secondary muscles, rest, breathing, easier / harder variants, type and abdominal load).
import { X } from './lib-a';
import type { MobExercise } from './types';

type O = Parameters<typeof X>[3];
const C = (o: Partial<O>): O => ({ cats: ['core'], parts: ['core'], muscles: [], goals: ['activate'], equipment: ['mat'], difficulty: 1, intensity: 1, when: 'both', sets: 3, sides: false, pose: 'plank', tags: ['strength', 'full', 'boxing'], ...o } as O);

export const LIB_CORE: MobExercise[] = [
  // ───────── abdominal strength ─────────
  X('crunch_bw', 'Crunch', 'Crunch', C({ muscles: ['abs'], reps: 15, pose: 'crunch', contra: ['no_lying_flat'] }),
    'Lie on your back, knees bent, feet flat, fingertips lightly behind the ears.|Curl your shoulder blades off the floor by bringing the ribs towards the pelvis.|Pause briefly and lower slowly.', 'Ga op je rug liggen, knieën gebogen, voeten plat, vingertoppen licht achter je oren.|Rol je schouderbladen van de vloer door je ribben naar je bekken te brengen.|Houd kort vast en zak langzaam terug.',
    'Pulling on the neck.|Using momentum instead of the abs.', 'Aan je nek trekken.|Zwaaien in plaats van je buikspieren gebruiken.', 'Builds strength in the front abdominal wall.', 'Bouwt kracht op in de rechte buikspieren.'),
  X('reverse_crunch', 'Reverse Crunch', 'Reverse crunch', C({ muscles: ['abs', 'hip_flexors'], reps: 12, pose: 'reverse_crunch', difficulty: 2, contra: ['no_lying_flat'] }),
    'Lie on your back, arms by your sides, knees bent at 90° above the hips.|Curl the pelvis off the floor, bringing the knees towards the chest.|Lower slowly until the lower back touches the floor again.', 'Lig op je rug, armen langs je lichaam, knieën 90° gebogen boven je heupen.|Rol je bekken van de vloer en breng je knieën richting je borst.|Zak langzaam terug tot je onderrug weer de vloer raakt.',
    'Swinging the legs.|Letting the lower back arch on the way down.', 'Met de benen zwaaien.|Je onderrug hol laten worden bij het zakken.', 'Targets the lower part of the abdominal wall and pelvic control.', 'Richt zich op het onderste deel van de buikwand en controle over je bekken.'),
  X('bicycle_crunch', 'Bicycle Crunch', 'Bicycle crunch', C({ muscles: ['abs', 'obliques'], reps: 20, pose: 'bicycle', difficulty: 2, contra: ['no_lying_flat'] }),
    'Lie on your back, hands lightly behind the head, legs raised.|Bring one knee in while turning the opposite shoulder towards it.|Switch sides in a slow, controlled pedalling rhythm.', 'Lig op je rug, handen licht achter je hoofd, benen opgetild.|Breng één knie in terwijl je de tegenovergestelde schouder ernaartoe draait.|Wissel in een rustig, gecontroleerd fietsritme.',
    'Pulling the head forward with the hands.|Rushing the reps.', 'Je hoofd met je handen naar voren trekken.|Te snel gaan.', 'Combines abdominal flexion with rotation for the obliques.', 'Combineert buigen met draaien voor de schuine buikspieren.'),
  X('leg_raise', 'Lying Leg Raise', 'Liggend benen heffen', C({ muscles: ['abs', 'hip_flexors'], reps: 10, pose: 'leg_raise', difficulty: 2, contra: ['no_lying_flat'] }),
    'Lie on your back with legs straight and hands under or beside the hips.|Press the lower back into the floor and raise the legs to vertical.|Lower slowly, stopping before the back starts to arch.', 'Lig op je rug met gestrekte benen en handen onder of naast je heupen.|Druk je onderrug in de vloer en hef je benen tot verticaal.|Laat langzaam zakken en stop voordat je rug hol gaat.',
    'Arching the lower back.|Dropping the legs quickly.', 'Je onderrug hol trekken.|De benen snel laten vallen.', 'Strengthens the abs and hip flexors with control of the pelvis.', 'Versterkt buikspieren en heupbuigers met controle over je bekken.'),
  X('flutter_kicks', 'Flutter Kicks', 'Flutter kicks', C({ muscles: ['abs', 'hip_flexors'], sec: 30, pose: 'flutter', difficulty: 2, contra: ['no_lying_flat'] }),
    'Lie on your back, lower back pressed down, legs a hand’s width off the floor.|Kick the straight legs up and down in small, quick alternations.|Keep breathing and keep the back flat.', 'Lig op je rug, onderrug in de vloer, benen een handbreedte van de grond.|Beweeg je gestrekte benen afwisselend in kleine, snelle slagen op en neer.|Blijf ademen en houd je rug plat.',
    'Back lifting off the floor.|Holding the breath.', 'Je rug die loskomt van de vloer.|Je adem inhouden.', 'Builds endurance in the lower abs under constant tension.', 'Bouwt uithoudingsvermogen op in de onderbuik onder constante spanning.'),
  X('scissor_kicks', 'Scissor Kicks', 'Scissor kicks', C({ muscles: ['abs', 'hip_flexors', 'adductors'], sec: 30, pose: 'scissor', difficulty: 2, contra: ['no_lying_flat'] }),
    'Lie on your back with legs raised slightly off the floor.|Cross one leg over the other, then open and cross the other way.|Keep the movement small, controlled and the lower back down.', 'Lig op je rug met je benen iets boven de grond.|Kruis het ene been over het andere, open en kruis dan andersom.|Houd de beweging klein en gecontroleerd en je onderrug laag.',
    'Legs too low so the back arches.|Big, swinging movements.', 'Benen te laag waardoor je rug hol gaat.|Grote, zwaaiende bewegingen.', 'Trains the lower abs and inner thighs together.', 'Traint onderbuik en binnenkant dijen samen.'),
  X('toe_touches', 'Toe Touches', 'Toe touches', C({ muscles: ['abs'], reps: 15, pose: 'toe_touch', contra: ['no_lying_flat'] }),
    'Lie on your back with legs pointing straight up.|Reach both hands towards the toes by curling the shoulders up.|Lower the shoulders under control.', 'Lig op je rug met je benen recht omhoog.|Reik met beide handen naar je tenen door je schouders op te rollen.|Laat je schouders gecontroleerd zakken.',
    'Swinging the arms instead of curling.|Letting the legs drop forward.', 'Met je armen zwaaien in plaats van oprollen.|Je benen naar voren laten zakken.', 'Short-range abdominal curl with the legs fixed vertical.', 'Korte buikspierbeweging met de benen verticaal.'),
  X('v_ups', 'V-ups', 'V-ups', C({ muscles: ['abs', 'hip_flexors'], reps: 10, pose: 'v_up', difficulty: 3, intensity: 2, contra: ['no_lying_flat'] }),
    'Lie flat with arms overhead and legs straight.|Lift the arms and legs at the same time to touch above the hips (a V-shape).|Lower slowly back to the start.', 'Lig gestrekt met je armen boven je hoofd en gestrekte benen.|Til armen en benen tegelijk op en raak elkaar boven je heupen (een V-vorm).|Zak langzaam terug naar de start.',
    'Throwing the body up with momentum.|Collapsing back to the floor.', 'Jezelf met vaart omhoog gooien.|Terugploffen op de vloer.', 'Demanding full-body abdominal strength and coordination.', 'Vraagt veel buikspierkracht en coördinatie.'),
  X('hollow_rocks', 'Hollow Body Rocks', 'Hollow body rocks', C({ muscles: ['abs', 'transverse_abs'], sec: 25, pose: 'hollow_rock', difficulty: 3, contra: ['no_lying_flat'] }),
    'Get into a hollow hold: lower back down, shoulders and legs lifted.|Rock gently forwards and backwards as one rigid unit.|Keep the shape; stop when the back starts to lift.', 'Neem de hollow hold aan: onderrug laag, schouders en benen opgetild.|Schommel rustig voor- en achteruit als één stevig geheel.|Houd de vorm; stop als je rug loskomt.',
    'Losing the hollow shape.|Bending at the hips to rock.', 'De hollow-vorm verliezen.|In je heupen buigen om te schommelen.', 'Gymnastic core strength: keep the trunk rigid while moving.', 'Turnkracht in de romp: stevig blijven terwijl je beweegt.'),
  X('heel_touches', 'Heel Touches', 'Heel touches', C({ muscles: ['obliques', 'abs'], reps: 20, pose: 'heel_touch', contra: ['no_lying_flat'] }),
    'Lie on your back, knees bent, shoulders slightly lifted.|Side-bend to touch one heel with the same-side hand.|Alternate sides with the shoulders off the floor.', 'Lig op je rug, knieën gebogen, schouders iets opgetild.|Buig zijwaarts en raak met je hand de hak aan dezelfde kant aan.|Wissel af terwijl je schouders van de vloer blijven.',
    'Dropping the head and shoulders between reps.|Pulling with the neck.', 'Hoofd en schouders laten zakken tussen de herhalingen.|Met je nek trekken.', 'Low-impact work for the obliques.', 'Rustige oefening voor de schuine buikspieren.'),
  X('mountain_climbers_core', 'Mountain Climbers', 'Mountain climbers', C({ parts: ['core', 'shoulders', 'hips'], muscles: ['abs', 'hip_flexors', 'delts'], sec: 30, pose: 'mountain', intensity: 3, difficulty: 2, contra: ['no_wrist_loading'], tags: ['hiit', 'boxing', 'full'] }),
    'Start in a high plank with hands under the shoulders.|Drive one knee towards the chest, then switch legs quickly.|Keep the hips level with the shoulders.', 'Begin in een hoge plank met je handen onder je schouders.|Breng één knie naar je borst en wissel snel van been.|Houd je heupen op schouderhoogte.',
    'Hips piking up.|Shoulders drifting behind the hands.', 'Heupen die omhoog schieten.|Schouders die achter je handen komen.', 'Dynamic core work that also raises the heart rate.', 'Dynamische core-oefening die ook je hartslag verhoogt.'),
  X('seated_knee_tucks', 'Seated Knee Tucks', 'Zittende knee tucks', C({ muscles: ['abs', 'hip_flexors'], reps: 12, pose: 'knee_tuck', difficulty: 2 }),
    'Sit with hands behind you on the floor, leaning back slightly.|Extend the legs out just off the floor.|Pull the knees in towards the chest and extend again.', 'Ga zitten met je handen achter je op de vloer en leun iets achterover.|Strek je benen net boven de vloer.|Trek je knieën naar je borst en strek weer uit.',
    'Rounding the upper back.|Letting the feet touch down.', 'Je bovenrug bol maken.|Je voeten laten neerkomen.', 'Abdominal and hip-flexor strength without lying flat.', 'Kracht voor buik en heupbuigers zonder plat te liggen.'),

  // ───────── core stability ─────────
  X('side_plank_hold', 'Side Plank', 'Zijplank', C({ parts: ['core', 'shoulders', 'hips'], muscles: ['obliques', 'glute_med', 'delts'], sec: 25, sides: true, pose: 'side_plank', difficulty: 2 }),
    'Lie on your side with the elbow under the shoulder.|Lift the hips until the body forms a straight line from head to feet.|Hold, breathing steadily, then switch sides.', 'Lig op je zij met je elleboog onder je schouder.|Til je heupen op tot je lichaam een rechte lijn vormt van hoofd tot voeten.|Houd vast, adem rustig door en wissel van kant.',
    'Hips sagging or rolling backwards.|Shoulder shrugging to the ear.', 'Heupen die zakken of naar achter rollen.|Schouder die naar je oor kruipt.', 'Lateral core stability for posture and punching power.', 'Zijwaartse rompstabiliteit voor houding en stootkracht.'),
  X('copenhagen_plank', 'Copenhagen Plank', 'Copenhagen plank', C({ parts: ['core', 'groin', 'hips'], muscles: ['adductors', 'obliques'], sec: 20, sides: true, pose: 'copenhagen', difficulty: 3, equipment: ['bench'], safety: ['pain'], se: ['Start with the knee (not the foot) on the bench if this is new for you.', 'Begin met je knie (niet je voet) op de bank als dit nieuw voor je is.'] }),
    'Lie on your side with the top leg on a bench, elbow under the shoulder.|Lift the hips so the body is straight; the bottom leg hangs under the bench.|Hold, then switch sides.', 'Lig op je zij met je bovenste been op een bank en je elleboog onder je schouder.|Til je heupen op zodat je lichaam recht is; het onderste been hangt onder de bank.|Houd vast en wissel van kant.',
    'Starting too long (foot on bench) too soon.|Hips dropping.', 'Te snel beginnen met de lange variant (voet op de bank).|Heupen die zakken.', 'Strengthens the inner thighs (groin) and lateral core; helps prevent groin strains.', 'Versterkt de liezen en zijkant van de romp; helpt liesblessures voorkomen.'),
  X('hollow_hold', 'Hollow Body Hold', 'Hollow body hold', C({ muscles: ['abs', 'transverse_abs'], sec: 25, pose: 'hollow', difficulty: 2, contra: ['no_lying_flat'] }),
    'Lie on your back, press the lower back into the floor.|Lift shoulders and straight legs slightly; arms reach past the ears.|Hold the banana shape while breathing calmly.', 'Lig op je rug en druk je onderrug in de vloer.|Til je schouders en gestrekte benen iets op; armen reiken langs je oren.|Houd de bananenvorm vast en adem rustig.',
    'Lower back lifting off the floor.|Holding the breath.', 'Onderrug die loskomt van de vloer.|Je adem inhouden.', 'Teaches full-body tension and a strong, braced trunk.', 'Leert spanning door je hele lichaam en een stevige romp.'),
  X('bear_plank', 'Bear Plank', 'Bear plank', C({ parts: ['core', 'shoulders', 'quads'], muscles: ['transverse_abs', 'abs', 'quads', 'delts'], sec: 30, pose: 'bear_plank', contra: ['no_wrist_loading'] }),
    'Start on hands and knees, hands under shoulders, knees under hips.|Lift the knees two finger-widths off the floor.|Hold with a flat back and steady breathing.', 'Begin op handen en knieën, handen onder je schouders, knieën onder je heupen.|Til je knieën twee vingers van de vloer.|Houd vast met een vlakke rug en rustige ademhaling.',
    'Hips shooting up high.|Rounding the back.', 'Heupen die hoog omhoog gaan.|Je rug bol maken.', 'Joint-friendly anti-extension hold that also wakes up shoulders and quads.', 'Gewrichtsvriendelijke houdoefening die ook schouders en bovenbenen activeert.'),
  X('plank_shoulder_taps', 'Plank Shoulder Taps', 'Plank shoulder taps', C({ parts: ['core', 'shoulders'], muscles: ['abs', 'obliques', 'delts'], reps: 16, pose: 'shoulder_tap', difficulty: 2, contra: ['no_wrist_loading'] }),
    'Start in a high plank with feet slightly wider than hips.|Lift one hand and tap the opposite shoulder.|Alternate without letting the hips rock.', 'Begin in een hoge plank met je voeten iets breder dan je heupen.|Til één hand op en tik de andere schouder aan.|Wissel af zonder dat je heupen heen en weer bewegen.',
    'Hips swaying side to side.|Rushing the taps.', 'Heupen die heen en weer zwaaien.|De tikken haasten.', 'Anti-rotation stability under a moving load.', 'Stabiliteit tegen draaien terwijl je beweegt.'),
  X('plank_walkouts', 'Plank Walkouts', 'Plank walkouts', C({ parts: ['core', 'shoulders', 'hamstrings'], muscles: ['abs', 'delts', 'hamstrings'], reps: 6, pose: 'inchworm', difficulty: 2, contra: ['no_wrist_loading'] }),
    'Stand tall, hinge and place the hands on the floor.|Walk the hands out past a plank position, as far as you can control.|Walk back and stand up.', 'Sta rechtop, buig voorover en zet je handen op de vloer.|Loop met je handen naar voren tot voorbij de plank, zo ver als je kunt controleren.|Loop terug en kom omhoog.',
    'Hips sagging at the far point.|Walking out further than you can hold.', 'Heupen die doorzakken op het verste punt.|Verder uitlopen dan je kunt houden.', 'Dynamic anti-extension work with shoulder stability.', 'Dynamische rompstabiliteit met schouderstabiliteit.'),
  X('side_plank_rotation', 'Side Plank Rotations', 'Zijplank met rotatie', C({ parts: ['core', 'shoulders', 'upper_back'], muscles: ['obliques', 'delts', 'serratus'], reps: 8, sides: true, pose: 'side_plank_rot', difficulty: 3 }),
    'Hold a side plank with the top arm reaching to the ceiling.|Rotate the chest down and thread the top arm under the body.|Rotate back open under control; switch sides.', 'Houd een zijplank met je bovenste arm naar het plafond.|Draai je borst naar beneden en steek je arm onder je lichaam door.|Draai gecontroleerd terug open; wissel van kant.',
    'Hips dropping during the rotation.|Fast, jerky turns.', 'Heupen die zakken tijdens het draaien.|Snelle, schokkerige draaiingen.', 'Rotational strength while holding lateral stability.', 'Draaikracht terwijl je zijwaartse stabiliteit vasthoudt.'),
  X('sl_glute_bridge', 'Single-leg Glute Bridge', 'Glute bridge op één been', C({ parts: ['glutes', 'hamstrings', 'core'], muscles: ['glutes', 'hamstrings', 'erectors'], reps: 10, sides: true, pose: 'sl_bridge', difficulty: 2, contra: ['no_lying_flat'] }),
    'Lie on your back, one foot planted, the other leg extended.|Drive through the heel to lift the hips level.|Lower slowly; complete all reps, then switch legs.', 'Lig op je rug, één voet geplant, het andere been gestrekt.|Duw door je hak om je heupen recht omhoog te brengen.|Zak langzaam; doe alle herhalingen en wissel dan van been.',
    'Hips tilting to one side.|Pushing through the toes.', 'Heupen die naar één kant kantelen.|Door je tenen duwen.', 'Glute strength with pelvic stability, one side at a time.', 'Bilkracht met stabiliteit van je bekken, één kant tegelijk.'),
  X('superman_hold', 'Superman Hold', 'Superman hold', C({ parts: ['lower_back', 'glutes', 'upper_back'], muscles: ['erectors', 'glutes', 'lower_traps'], sec: 20, pose: 'superman' }),
    'Lie face down with arms reaching forward.|Lift arms, chest and legs a few centimetres off the floor.|Hold with the neck long, looking at the floor.', 'Lig op je buik met je armen naar voren.|Til armen, borst en benen een paar centimeter van de vloer.|Houd vast met een lange nek en kijk naar de vloer.',
    'Craning the neck to look up.|Lifting too high and pinching the lower back.', 'Je nek ver omhoog buigen om vooruit te kijken.|Te hoog tillen en je onderrug samenknijpen.', 'Strengthens the back of the core for posture.', 'Versterkt de achterkant van je romp voor een goede houding.'),

  // ───────── functional & sport-specific ─────────
  X('russian_twist', 'Russian Twist', 'Russian twist', C({ muscles: ['obliques', 'abs'], reps: 16, pose: 'russian_twist', difficulty: 2, tags: ['boxing', 'strength', 'full', 'explosive'] }),
    'Sit leaning back slightly with knees bent; lift the feet if you can.|Rotate the shoulders to bring the hands beside one hip.|Turn to the other side with a long spine.', 'Ga zitten en leun iets achterover met gebogen knieën; til je voeten op als dat lukt.|Draai je schouders en breng je handen naast één heup.|Draai naar de andere kant met een lange rug.',
    'Rounding the back.|Only moving the arms instead of the ribcage.', 'Je rug bol maken.|Alleen je armen bewegen in plaats van je borstkas.', 'Rotational core strength for punching and throwing.', 'Draaikracht in de romp voor stoten en werpen.'),
  X('plank_reach', 'Plank Reach (anti-rotation)', 'Plank met reik (anti-rotatie)', C({ parts: ['core', 'shoulders'], muscles: ['transverse_abs', 'obliques', 'delts'], reps: 10, pose: 'plank_rot', difficulty: 2, contra: ['no_wrist_loading'] }),
    'Start in a high plank, feet hip-width.|Reach one arm straight forward without letting the hips turn.|Return and alternate sides.', 'Begin in een hoge plank met je voeten op heupbreedte.|Reik één arm recht naar voren zonder dat je heupen draaien.|Keer terug en wissel van kant.',
    'Hips twisting as the arm lifts.|Holding the breath.', 'Heupen die draaien als je arm omhoog gaat.|Je adem inhouden.', 'Resists rotation: the core keeps the trunk square.', 'Werkt tegen draaien: je romp blijft recht.'),
  X('standing_knee_drives', 'Standing Knee Drives', 'Staande knie-stoten', C({ parts: ['core', 'hips'], muscles: ['abs', 'hip_flexors', 'obliques'], reps: 12, sides: true, pose: 'knee_drive', equipment: ['none'], intensity: 2, tags: ['boxing', 'hiit', 'full'] }),
    'Stand tall with arms overhead.|Drive one knee up while pulling the arms down towards it, crunching the abs.|Return to tall and repeat; switch sides.', 'Sta rechtop met je armen boven je hoofd.|Stoot één knie omhoog en trek je armen naar beneden richting de knie, span je buik aan.|Kom terug naar lang staan en herhaal; wissel van kant.',
    'Leaning back.|Losing balance on the standing leg.', 'Achterover leunen.|Je balans verliezen op het standbeen.', 'Standing core work that mimics Muay Thai knee strikes.', 'Staande core-oefening die lijkt op een kniestoot.'),
  X('cross_mountain_climbers', 'Cross-body Mountain Climbers', 'Cross-body mountain climbers', C({ parts: ['core', 'shoulders', 'hips'], muscles: ['obliques', 'abs', 'hip_flexors'], sec: 30, pose: 'mountain', intensity: 3, difficulty: 2, contra: ['no_wrist_loading'], tags: ['hiit', 'boxing', 'full'] }),
    'Start in a high plank.|Drive one knee towards the opposite elbow.|Alternate quickly while keeping the hips low.', 'Begin in een hoge plank.|Breng één knie naar de tegenovergestelde elleboog.|Wissel snel af en houd je heupen laag.',
    'Hips rising.|Bouncing the shoulders.', 'Heupen die omhoog gaan.|Stuiterende schouders.', 'Adds rotation to mountain climbers for the obliques.', 'Voegt draaiing toe aan mountain climbers voor de schuine buikspieren.'),
  X('plank_rotation', 'Rotational Plank', 'Plank met rotatie', C({ parts: ['core', 'shoulders', 'upper_back'], muscles: ['obliques', 'delts', 'serratus'], reps: 10, pose: 'plank_rot', difficulty: 2, contra: ['no_wrist_loading'] }),
    'Start in a high plank.|Rotate into a side plank, reaching the top arm to the ceiling.|Return to plank and rotate to the other side.', 'Begin in een hoge plank.|Draai naar een zijplank en reik met je bovenste arm naar het plafond.|Keer terug naar de plank en draai naar de andere kant.',
    'Hips sagging in the transition.|Rushing the turn.', 'Heupen die doorzakken bij de overgang.|De draai haasten.', 'Moves between stable positions with control of rotation.', 'Gecontroleerd wisselen tussen stabiele posities.'),
  X('bear_crawl', 'Bear Crawl', 'Bear crawl', C({ parts: ['core', 'shoulders', 'quads', 'full_body'], muscles: ['transverse_abs', 'delts', 'quads'], sec: 30, pose: 'crawl', intensity: 2, difficulty: 2, contra: ['no_wrist_loading'], tags: ['boxing', 'hiit', 'full', 'explosive'] }),
    'Start in a bear plank with the knees just off the floor.|Crawl forward moving opposite hand and foot together.|Keep the back flat and the knees low.', 'Begin in een bear plank met je knieën net boven de vloer.|Kruip naar voren met tegenovergestelde hand en voet tegelijk.|Houd je rug vlak en je knieën laag.',
    'Hips high in the air.|Big, fast steps.', 'Heupen hoog in de lucht.|Grote, snelle stappen.', 'Full-body coordination with a braced core.', 'Coördinatie door je hele lichaam met een stevige romp.'),
  X('situp_punches', 'Sit-up Punches', 'Sit-up met stoten', C({ parts: ['core', 'shoulders'], muscles: ['abs', 'obliques', 'delts'], reps: 12, pose: 'situp_punch', difficulty: 2, contra: ['no_lying_flat'], tags: ['boxing', 'hiit'] }),
    'Lie on your back, knees bent, hands in guard.|Sit up and throw a one-two (jab–cross) at the top.|Lower under control with the guard up.', 'Lig op je rug, knieën gebogen, handen in dekking.|Kom omhoog en gooi bovenaan een één-twee (jab–cross).|Zak gecontroleerd terug met je dekking omhoog.',
    'Swinging up with the arms.|Dropping the guard on the way down.', 'Met je armen omhoog zwaaien.|Je dekking laten zakken bij het terugzakken.', 'Boxing core: trunk flexion and rotation with punches.', 'Bokscore: buigen en draaien met stoten.'),
  X('boxing_core_twists', 'Boxing Core Twists', 'Boks-core rotaties', C({ parts: ['core', 'hips', 'shoulders'], muscles: ['obliques', 'abs', 'glutes'], sec: 40, pose: 'punch', equipment: ['none'], intensity: 2, tags: ['boxing', 'sparring', 'hiit'] }),
    'Stand in your fighting stance with the core braced.|Throw controlled hooks and crosses, turning from the hips and pivoting the feet.|Exhale on each punch and return to guard.', 'Sta in je gevechtshouding met je romp aangespannen.|Gooi gecontroleerde hoeken en rechtse stoten vanuit je heupen en draai op je voeten mee.|Adem uit bij elke stoot en keer terug naar je dekking.',
    'Punching with the arms only.|Losing the stance.', 'Alleen met je armen stoten.|Je stand verliezen.', 'Transfers rotational core power into punches.', 'Brengt draaikracht vanuit je romp over in je stoten.'),
  X('medball_rot_throw', 'Medicine Ball Rotational Throw', 'Medicijnbal rotatieworp', C({ parts: ['core', 'hips', 'shoulders'], muscles: ['obliques', 'glutes', 'abs'], reps: 6, sides: true, pose: 'scoop', equipment: ['ball'], intensity: 2, difficulty: 2, tags: ['boxing', 'explosive', 'strength'] }),
    'Stand side-on to a solid wall holding a medicine ball at the back hip.|Rotate explosively from the hips and throw the ball into the wall.|Catch, reset and repeat; switch sides.', 'Sta zijwaarts naast een stevige muur met een medicijnbal bij je achterste heup.|Draai explosief vanuit je heupen en gooi de bal tegen de muur.|Vang, reset en herhaal; wissel van kant.',
    'Throwing with the arms only.|Rounding the back.', 'Alleen met je armen gooien.|Je rug bol maken.', 'Explosive rotational power (only with a medicine ball and a suitable wall).', 'Explosieve draaikracht (alleen met een medicijnbal en een geschikte muur).'),
  X('pallof_press_band', 'Pallof Press', 'Pallof press', C({ parts: ['core', 'shoulders'], muscles: ['obliques', 'transverse_abs'], reps: 10, sides: true, pose: 'pallof', equipment: ['band'], tags: ['boxing', 'strength', 'full'] }),
    'Anchor a band at chest height and stand side-on to it.|Hold the band at the chest and press it straight forward.|Resist the pull to rotate, then bring it back; switch sides.', 'Maak een band vast op borsthoogte en sta er zijwaarts naast.|Houd de band bij je borst en druk hem recht naar voren.|Weersta de trek om te draaien en breng terug; wissel van kant.',
    'Letting the band turn the shoulders.|Leaning away from the anchor.', 'De band je schouders laten draaien.|Weg leunen van het ankerpunt.', 'The classic anti-rotation exercise (only with a resistance band).', 'De klassieke anti-rotatie-oefening (alleen met een weerstandsband).'),
];

export type CoreKind = 'stability' | 'rotation' | 'anti_rotation' | 'strength' | 'balance' | 'posture' | 'functional';
export interface CoreMeta {
  kinds: CoreKind[]; primary: string[]; secondary: string[]; restSec: number;
  /** abdominal load: 1 activation … 3 heavy (avoid on consecutive days) */
  load: 1 | 2 | 3;
  breathing: { en: string; nl: string };
  easier?: string; harder?: string;
  group: 'abs' | 'stability' | 'functional';
  boxing?: boolean; sport?: boolean;
}
const BR = {
  curl: { en: 'Exhale as you curl up, inhale as you lower.', nl: 'Adem uit bij het oprollen, adem in bij het zakken.' },
  hold: { en: 'Breathe slowly through the nose into the sides of the ribs; never hold your breath.', nl: 'Adem rustig door je neus naar de zijkant van je ribben; houd je adem nooit vast.' },
  move: { en: 'Keep a steady rhythm: one breath for every one or two reps.', nl: 'Houd een rustig ritme aan: één ademhaling per één of twee herhalingen.' },
  power: { en: 'Inhale and brace before the rep, exhale sharply on the effort.', nl: 'Adem in en span aan vóór de herhaling, adem krachtig uit bij de inspanning.' },
};
const m = (group: CoreMeta['group'], kinds: CoreKind[], load: CoreMeta['load'], primary: string[], secondary: string[], restSec: number, breathing: CoreMeta['breathing'], easier?: string, harder?: string, x: Partial<CoreMeta> = {}): CoreMeta =>
  ({ group, kinds, load, primary, secondary, restSec, breathing, easier, harder, ...x });

/** Core details for the new exercises and for existing mobility exercises that belong in the core library. */
export const CORE_META: Record<string, CoreMeta> = {
  crunch_bw: m('abs', ['strength'], 2, ['abs'], ['obliques'], 30, BR.curl, 'dead_bug', 'bicycle_crunch'),
  reverse_crunch: m('abs', ['strength'], 2, ['abs'], ['hip_flexors', 'obliques'], 40, BR.curl, 'dead_bug', 'leg_raise'),
  bicycle_crunch: m('abs', ['strength', 'rotation'], 2, ['obliques', 'abs'], ['hip_flexors'], 40, BR.move, 'heel_touches', 'v_ups'),
  leg_raise: m('abs', ['strength'], 3, ['abs'], ['hip_flexors'], 45, BR.curl, 'reverse_crunch', 'v_ups'),
  flutter_kicks: m('abs', ['strength'], 2, ['abs'], ['hip_flexors'], 30, BR.move, 'dead_bug', 'scissor_kicks'),
  scissor_kicks: m('abs', ['strength'], 2, ['abs'], ['hip_flexors', 'adductors'], 30, BR.move, 'flutter_kicks', 'hollow_rocks'),
  toe_touches: m('abs', ['strength'], 1, ['abs'], [], 30, BR.curl, 'crunch_bw', 'v_ups'),
  v_ups: m('abs', ['strength'], 3, ['abs', 'hip_flexors'], ['obliques'], 60, BR.curl, 'toe_touches', 'hollow_rocks'),
  hollow_rocks: m('abs', ['strength', 'stability'], 3, ['abs', 'transverse_abs'], ['hip_flexors'], 60, BR.move, 'hollow_hold', undefined),
  heel_touches: m('abs', ['strength'], 1, ['obliques'], ['abs'], 30, BR.move, 'crunch_bw', 'bicycle_crunch'),
  mountain_climbers_core: m('abs', ['functional', 'stability'], 2, ['abs', 'hip_flexors'], ['delts', 'quads'], 30, BR.move, 'bear_plank', 'cross_mountain_climbers', { boxing: true, sport: true }),
  seated_knee_tucks: m('abs', ['strength'], 2, ['abs', 'hip_flexors'], [], 40, BR.curl, 'reverse_crunch', 'v_ups'),
  plank_hold: m('stability', ['stability', 'posture'], 1, ['transverse_abs', 'abs'], ['delts', 'glutes'], 30, BR.hold, 'bear_plank', 'plank_shoulder_taps'),
  side_plank_hold: m('stability', ['stability'], 2, ['obliques'], ['glute_med', 'delts'], 30, BR.hold, 'bird_dog', 'side_plank_rotation', { boxing: true }),
  copenhagen_plank: m('stability', ['stability'], 3, ['adductors', 'obliques'], ['glute_med'], 45, BR.hold, 'side_plank_hold', undefined, { sport: true }),
  dead_bug: m('stability', ['stability', 'anti_rotation'], 1, ['transverse_abs', 'abs'], ['hip_flexors'], 30, BR.move, undefined, 'hollow_hold'),
  bird_dog: m('stability', ['stability', 'balance', 'anti_rotation', 'posture'], 1, ['erectors', 'glutes'], ['abs', 'delts'], 20, BR.move, undefined, 'plank_reach'),
  hollow_hold: m('stability', ['stability'], 2, ['abs', 'transverse_abs'], ['hip_flexors'], 45, BR.hold, 'dead_bug', 'hollow_rocks'),
  bear_plank: m('stability', ['stability'], 1, ['transverse_abs'], ['delts', 'quads'], 30, BR.hold, 'plank_hold', 'bear_crawl'),
  plank_shoulder_taps: m('stability', ['anti_rotation', 'stability'], 2, ['abs', 'obliques'], ['delts'], 30, BR.move, 'plank_hold', 'plank_reach'),
  plank_walkouts: m('stability', ['stability', 'functional'], 2, ['abs', 'delts'], ['hamstrings'], 40, BR.move, 'plank_hold', undefined),
  side_plank_rotation: m('stability', ['rotation', 'stability'], 2, ['obliques'], ['delts', 'serratus'], 40, BR.move, 'side_plank_hold', undefined),
  glute_bridge: m('stability', ['stability', 'posture'], 1, ['glutes'], ['hamstrings', 'erectors'], 30, BR.move, undefined, 'sl_glute_bridge'),
  sl_glute_bridge: m('stability', ['stability', 'balance'], 2, ['glutes'], ['hamstrings', 'erectors'], 30, BR.move, 'glute_bridge', undefined),
  superman_hold: m('stability', ['posture', 'stability'], 1, ['erectors'], ['glutes', 'lower_traps'], 30, BR.hold, 'bird_dog', undefined),
  russian_twist: m('functional', ['rotation'], 2, ['obliques'], ['abs'], 40, BR.move, 'heel_touches', 'medball_rot_throw', { boxing: true, sport: true }),
  plank_reach: m('functional', ['anti_rotation', 'stability'], 2, ['transverse_abs', 'obliques'], ['delts'], 30, BR.move, 'bird_dog', 'plank_shoulder_taps'),
  standing_knee_drives: m('functional', ['functional', 'balance'], 1, ['abs', 'hip_flexors'], ['obliques'], 30, BR.power, 'march_in_place', undefined, { boxing: true, sport: true }),
  cross_mountain_climbers: m('functional', ['rotation', 'functional'], 2, ['obliques', 'abs'], ['hip_flexors', 'delts'], 30, BR.move, 'mountain_climbers_core', undefined, { boxing: true, sport: true }),
  plank_rotation: m('functional', ['rotation', 'stability'], 2, ['obliques'], ['delts', 'serratus'], 40, BR.move, 'plank_shoulder_taps', 'side_plank_rotation'),
  bear_crawl: m('functional', ['functional', 'stability'], 2, ['transverse_abs'], ['delts', 'quads'], 45, BR.move, 'bear_plank', undefined, { sport: true }),
  sl_balance_reach: m('functional', ['balance', 'functional'], 1, ['glute_med'], ['abs', 'feet'], 20, BR.move, 'single_leg_balance', undefined, { sport: true }),
  situp_punches: m('functional', ['strength', 'rotation'], 2, ['abs', 'obliques'], ['delts'], 40, BR.power, 'crunch_bw', undefined, { boxing: true }),
  boxing_core_twists: m('functional', ['rotation', 'functional'], 1, ['obliques'], ['abs', 'glutes'], 30, BR.power, undefined, 'medball_rot_throw', { boxing: true, sport: true }),
  medball_rot_throw: m('functional', ['rotation', 'functional'], 2, ['obliques', 'glutes'], ['abs'], 60, BR.power, 'russian_twist', undefined, { boxing: true, sport: true }),
  pallof_press_band: m('functional', ['anti_rotation'], 1, ['obliques', 'transverse_abs'], [], 30, BR.hold, 'dead_bug', undefined, { boxing: true, sport: true }),
};
export const CORE_IDS = Object.keys(CORE_META);
