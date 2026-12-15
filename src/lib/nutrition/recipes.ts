// Meal library — Physics BF Pro's recipes (kept as-is) plus Physics BF additions. Every ingredient has a role:
// p / c / f portions are scaled to the macro targets, v (vegetables, herbs, small extras) stays fixed.
export type Slot = 'ontbijt' | 'lunch' | 'diner' | 'tussendoor' | 'pre' | 'post';
export type Role = 'p' | 'c' | 'f' | 'v';
export type Equip = 'stove' | 'oven' | 'microwave' | 'blender';
export interface Recipe {
  id: string; name: string; slots: Slot[]; minutes: number; items: [food: string, grams: number, role: Role][]; how: string;
  /** any one of these is enough (empty = no cooking equipment needed) */
  equip: Equip[]; prep: boolean; portable: boolean; family: boolean; steps?: string[];
}
const r = (id: string, name: string, slots: Slot[], minutes: number, items: Recipe['items'], how: string): Recipe => ({ id, name, slots, minutes, items, how, equip: [], prep: false, portable: false, family: false });

const PRO: Recipe[] = [
  r('kwark_haver', 'Kwark met havermout en bessen', ['ontbijt'], 5, [['kwark', 250, 'p'], ['havermout', 50, 'c'], ['blauwe_bessen', 80, 'v'], ['walnoten', 12, 'f']], 'Meng kwark en havermout, laat kort wellen en maak af met bessen en noten.'),
  r('haver_whey', 'Warme havermout met banaan', ['ontbijt'], 8, [['havermout', 60, 'c'], ['melk', 250, 'v'], ['whey', 25, 'p'], ['banaan', 60, 'v'], ['pindakaas', 12, 'f']], 'Kook de havermout in de melk. Roer het eiwitpoeder er van het vuur af door.'),
  r('eieren_toast', 'Roerei met volkorenbrood en tomaat', ['ontbijt', 'lunch'], 10, [['ei', 110, 'p'], ['huttenkase', 80, 'p'], ['volkorenbrood', 70, 'c'], ['tomaat', 100, 'v'], ['olijfolie', 4, 'f']], 'Bak de eieren op laag vuur in de olie. Serveer met brood, hüttenkäse en tomaat.'),
  r('skyr_muesli', 'Skyr met muesli en aardbeien', ['ontbijt', 'tussendoor', 'post'], 3, [['skyr', 250, 'p'], ['muesli', 45, 'c'], ['aardbeien', 100, 'v']], 'Schep alles in een kom.'),
  r('soja_haver', 'Plantaardige overnight oats', ['ontbijt'], 5, [['havermout', 55, 'c'], ['sojadrink', 220, 'v'], ['erwteiwit', 25, 'p'], ['chiazaad', 12, 'f'], ['blauwe_bessen', 80, 'v']], 'Meng alles en laat een nacht in de koelkast staan.'),
  r('tofu_scramble', 'Tofu scramble met toast', ['ontbijt', 'lunch'], 12, [['tofu', 160, 'p'], ['volkorenbrood', 70, 'c'], ['spinazie', 80, 'v'], ['olijfolie', 4, 'f']], 'Verkruimel en bak de tofu, voeg spinazie toe en serveer op toast.'),
  r('vrij_ontbijt', 'Glutenvrije havermout met erwteneiwit', ['ontbijt'], 8, [['havermout_gv', 55, 'c'], ['rijstdrink', 200, 'v'], ['erwteiwit', 28, 'p'], ['pompoenpitten', 12, 'f'], ['aardbeien', 80, 'v']], 'Kook de havermout in de rijstdrink. Roer het eiwitpoeder en de pitten erdoor.'),
  r('vrij_brood', 'Glutenvrij brood met linzen en avocado', ['ontbijt', 'lunch'], 6, [['gv_brood', 70, 'c'], ['linzen', 150, 'p'], ['erwteiwit', 15, 'p'], ['avocado', 40, 'f'], ['tomaat', 80, 'v']], 'Prak linzen met avocado en het eiwitpoeder en besmeer het brood.'),
  r('brood_kip', 'Volkorenbrood met kipfilet en hummus', ['lunch'], 6, [['volkorenbrood', 140, 'c'], ['kipvlees', 100, 'p'], ['hummus', 25, 'f'], ['komkommer', 100, 'v']], 'Besmeer het brood met hummus en beleg met kip en komkommer.'),
  r('wrap_tonijn', 'Wrap met tonijn en sla', ['lunch'], 8, [['wrap', 124, 'c'], ['tonijn', 110, 'p'], ['sla', 50, 'v'], ['paprika', 80, 'v'], ['avocado', 35, 'f']], 'Verdeel alles over de wraps en rol ze op.'),
  r('salade_kikker', 'Couscoussalade met kikkererwten en feta', ['lunch', 'diner'], 12, [['couscous', 60, 'c'], ['kikkererwten', 130, 'p'], ['feta', 35, 'f'], ['kwark', 120, 'p'], ['komkommer', 100, 'v'], ['tomaat', 100, 'v']], 'Wel de couscous. Meng met groente, kikkererwten en feta. Gebruik de kwark als dressing.'),
  r('quinoa_kip', 'Quinoasalade met kip', ['lunch', 'diner'], 20, [['quinoa', 65, 'c'], ['kipfilet', 140, 'p'], ['paprika', 100, 'v'], ['sla', 50, 'v'], ['olijfolie', 8, 'f']], 'Kook de quinoa, gril de kip en meng met groente en olie.'),
  r('brood_kaas', 'Volkorenbrood met hüttenkäse en ei', ['lunch'], 10, [['volkorenbrood', 140, 'c'], ['huttenkase', 120, 'p'], ['ei', 55, 'p'], ['tomaat', 100, 'v']], 'Kook het ei en beleg het brood.'),
  r('linzensoep', 'Linzensoep met brood', ['lunch', 'diner'], 25, [['linzen', 220, 'p'], ['volkorenbrood', 70, 'c'], ['wortel', 100, 'v'], ['passata', 150, 'v'], ['seitan', 60, 'p'], ['olijfolie', 6, 'f']], 'Fruit de wortel, voeg linzen, passata en water toe en laat 15 minuten koken. Serveer met gebakken seitan.'),
  r('wrap_tempeh', 'Wrap met tempeh en hummus', ['lunch'], 12, [['wrap', 124, 'c'], ['tempeh', 130, 'p'], ['hummus', 20, 'f'], ['sla', 50, 'v'], ['wortel', 60, 'v']], 'Bak de tempeh krokant en vul de wraps.'),
  r('rijst_bonen', 'Rijstbowl met kidneybonen', ['lunch', 'diner'], 20, [['rijst', 60, 'c'], ['kidneybonen', 170, 'p'], ['erwteiwit', 20, 'p'], ['paprika', 100, 'v'], ['avocado', 40, 'f']], 'Kook de rijst en verwarm de bonen met paprika. Meng het eiwitpoeder met wat water en kruiden tot een saus.'),
  r('kip_rijst', 'Kip met rijst en broccoli', ['diner', 'lunch', 'post'], 20, [['rijst', 75, 'c'], ['kipfilet', 160, 'p'], ['broccoli', 200, 'v'], ['olijfolie', 9, 'f']], 'Kook de rijst, stoom de broccoli en bak de kip gaar in de olie.'),
  r('zalm_aardappel', 'Zalm met aardappelen en sperziebonen', ['diner'], 25, [['aardappel', 300, 'c'], ['zalm', 140, 'p'], ['sperziebonen', 200, 'v']], 'Bak de zalm in de oven op 180 graden, kook de aardappelen en sperziebonen.'),
  r('pasta_gehakt', 'Volkorenpasta met rundergehakt', ['diner'], 25, [['pasta', 80, 'c'], ['rundergehakt', 140, 'p'], ['passata', 180, 'v'], ['courgette', 120, 'v'], ['ui', 50, 'v']], 'Rul het gehakt volledig gaar, voeg groente en passata toe en meng met de pasta.'),
  r('wok_kalkoen', 'Noedelwok met kalkoen', ['diner'], 15, [['rijstnoedels', 75, 'c'], ['kalkoenfilet', 160, 'p'], ['wokgroente', 250, 'v'], ['sojasaus', 15, 'v'], ['olijfolie', 9, 'f']], 'Wok de kalkoen gaar, voeg groente toe en meng met noedels en sojasaus.'),
  r('kabeljauw_zoet', 'Kabeljauw met zoete aardappel', ['diner'], 30, [['zoete_aardappel', 280, 'c'], ['kabeljauw', 190, 'p'], ['spinazie', 200, 'v'], ['olijfolie', 12, 'f']], 'Rooster de zoete aardappel 25 minuten en bak de vis de laatste 12 minuten mee.'),
  r('biefstuk_aardappel', 'Biefstuk met aardappelen en salade', ['diner'], 25, [['aardappel', 300, 'c'], ['biefstuk', 160, 'p'], ['sla', 80, 'v'], ['tomaat', 100, 'v'], ['olijfolie', 10, 'f']], 'Kook de aardappelen, bak de biefstuk en serveer met salade.'),
  r('garnaal_rijst', 'Rijst met garnalen en paprika', ['diner'], 18, [['basmati', 80, 'c'], ['garnalen', 180, 'p'], ['paprika', 150, 'v'], ['olijfolie', 11, 'f']], 'Bak garnalen en paprika en serveer op de rijst.'),
  r('tofu_wok', 'Tofuwok met rijst', ['diner'], 18, [['rijst', 70, 'c'], ['tofu', 200, 'p'], ['wokgroente', 250, 'v'], ['sojasaus', 15, 'v']], 'Bak de tofu krokant, voeg groente en sojasaus toe en serveer met rijst.'),
  r('seitan_pasta', 'Pasta met seitan en champignons', ['diner'], 20, [['pasta', 75, 'c'], ['seitan', 150, 'p'], ['champignons', 150, 'v'], ['passata', 150, 'v'], ['olijfolie', 9, 'f']], 'Bak seitan en champignons, voeg passata toe en meng met de pasta.'),
  r('curry_kikker', 'Kikkererwtencurry met tempeh', ['diner'], 25, [['basmati', 55, 'c'], ['tempeh', 120, 'p'], ['kikkererwten', 100, 'p'], ['passata', 200, 'v'], ['spinazie', 150, 'v'], ['olijfolie', 4, 'f']], 'Fruit currykruiden, voeg passata en kikkererwten toe en serveer met gebakken tempeh.'),
  r('linzen_aardappel', 'Zoete aardappel met linzen en pompoenpitten', ['diner', 'lunch'], 30, [['zoete_aardappel', 250, 'c'], ['linzen', 200, 'p'], ['erwteiwit', 20, 'p'], ['broccoli', 150, 'v'], ['pompoenpitten', 15, 'f']], 'Rooster de zoete aardappel, verwarm linzen en broccoli en maak een saus van eiwitpoeder, water en kruiden.'),
  r('eiwitshake', 'Eiwitshake met banaan', ['tussendoor', 'post'], 3, [['whey', 30, 'p'], ['melk', 200, 'v'], ['banaan', 60, 'c']], 'Doe alles in de blender.'),
  r('kwark_fruit', 'Kwark met appel en amandelen', ['tussendoor'], 3, [['kwark', 250, 'p'], ['appel', 135, 'c'], ['amandelen', 15, 'f']], 'Snijd de appel en meng door de kwark.'),
  r('rijstwafel_pinda', 'Rijstwafels met pindakaas', ['tussendoor'], 2, [['rijstwafel', 24, 'c'], ['pindakaas', 20, 'f'], ['skyr', 150, 'p']], 'Besmeer de rijstwafels en eet de skyr erbij.'),
  r('shake_plant', 'Plantaardige shake', ['tussendoor', 'post'], 3, [['erwteiwit', 28, 'p'], ['rijstdrink', 200, 'v'], ['aardbeien', 100, 'v'], ['banaan', 60, 'c'], ['zonnebloempasta', 10, 'f']], 'Doe alles in de blender.'),
  r('soja_fruit', 'Sojayoghurt met fruit en pitten', ['tussendoor', 'ontbijt'], 3, [['sojayoghurt', 250, 'p'], ['erwteiwit', 18, 'p'], ['aardbeien', 120, 'v'], ['banaan', 60, 'c'], ['pompoenpitten', 12, 'f']], 'Meng het eiwitpoeder door de yoghurt en maak af met fruit en pitten.'),
];
// equipment (any of), meal prep, portable, family — for Pro's recipes
const META: Record<string, [Equip[], boolean, boolean, boolean]> = {
  kwark_haver: [[], true, true, false], haver_whey: [['stove', 'microwave'], false, false, false], eieren_toast: [['stove'], false, false, true], skyr_muesli: [[], false, true, false],
  soja_haver: [[], true, true, false], tofu_scramble: [['stove'], false, false, false], vrij_ontbijt: [['stove', 'microwave'], false, false, false], vrij_brood: [[], false, true, false],
  brood_kip: [[], false, true, false], wrap_tonijn: [[], false, true, false], salade_kikker: [['stove', 'microwave'], true, true, true], quinoa_kip: [['stove'], true, true, false],
  brood_kaas: [['stove', 'microwave'], false, true, false], linzensoep: [['stove'], true, true, true], wrap_tempeh: [['stove'], false, true, false], rijst_bonen: [['stove'], true, true, false],
  kip_rijst: [['stove'], true, true, true], zalm_aardappel: [['oven'], false, false, true], pasta_gehakt: [['stove'], true, true, true], wok_kalkoen: [['stove'], false, false, true],
  kabeljauw_zoet: [['oven'], false, false, true], biefstuk_aardappel: [['stove'], false, false, true], garnaal_rijst: [['stove'], false, false, false], tofu_wok: [['stove'], true, true, false],
  seitan_pasta: [['stove'], true, true, false], curry_kikker: [['stove'], true, true, true], linzen_aardappel: [['oven'], true, true, false], eiwitshake: [[], false, true, false],
  kwark_fruit: [[], false, true, false], rijstwafel_pinda: [[], false, true, false], shake_plant: [['blender'], false, true, false], soja_fruit: [[], false, true, false],
};
PRO.forEach(x => { const m = META[x.id]; if (m) [x.equip, x.prep, x.portable, x.family] = m; });

const n = (id: string, name: string, slots: Slot[], minutes: number, items: Recipe['items'], steps: string[], equip: Equip[], prep = false, portable = false, family = false): Recipe =>
  ({ id, name, slots, minutes, items, how: steps.join(' '), steps, equip, prep, portable, family });

const ADDED: Recipe[] = [
  // breakfast
  n('omelet_groente', 'Omelet met spinazie en champignons', ['ontbijt', 'lunch'], 10, [['ei', 165, 'p'], ['eiwitten', 100, 'p'], ['spinazie', 80, 'v'], ['champignons', 80, 'v'], ['volkorenbrood', 70, 'c'], ['olijfolie', 4, 'f']],
    ['Klop eieren en eiwit los met peper en kruiden.', 'Bak de champignons 3 minuten in de olie, voeg de spinazie toe.', 'Giet het ei erover en laat op laag vuur stollen. Serveer met brood.'], ['stove'], false, false, true),
  n('lf_kwark_bowl', 'Lactosevrije kwark met havermout, kiwi en lijnzaad', ['ontbijt', 'post'], 5, [['lf_kwark', 250, 'p'], ['havermout', 50, 'c'], ['kiwi', 75, 'v'], ['lijnzaad', 10, 'f']],
    ['Schep de kwark in een kom en roer de havermout erdoor.', 'Snijd de kiwi en strooi met het lijnzaad erover.'], [], true, true),
  n('chia_pudding', 'Chiapudding met sojadrink en aardbeien', ['ontbijt', 'tussendoor'], 5, [['sojadrink', 200, 'v'], ['chiazaad', 25, 'f'], ['erwteiwit', 20, 'p'], ['havermout_gv', 25, 'c'], ['aardbeien', 100, 'v']],
    ['Roer sojadrink, chiazaad, eiwitpoeder en havermout door elkaar.', 'Laat minimaal 2 uur (of een nacht) opstijven in de koelkast.', 'Maak af met aardbeien.'], [], true, true),
  n('bonen_ontbijt', 'Hartige bonen met ei op glutenvrij brood', ['ontbijt', 'lunch'], 12, [['bruine_bonen', 150, 'c'], ['ei', 110, 'p'], ['gv_brood', 70, 'c'], ['tomaat', 100, 'v'], ['kruiden', 2, 'v'], ['olijfolie', 4, 'f']],
    ['Verwarm de bonen met de in blokjes gesneden tomaat en kruiden.', 'Bak of pocheer de eieren.', 'Serveer op het (geroosterde) brood.'], ['stove'], false, false, true),
  n('haver_appel', 'Havermout met appel, kaneel en rozijnen', ['ontbijt'], 8, [['havermout', 55, 'c'], ['lf_melk', 250, 'v'], ['lf_kwark', 100, 'p'], ['appel', 135, 'v'], ['rozijnen', 10, 'v'], ['kruiden', 1, 'v']],
    ['Kook de havermout 4 minuten in de melk met kaneel.', 'Roer de geraspte appel en rozijnen erdoor.', 'Serveer met een schep kwark.'], ['stove', 'microwave']),
  // lunch
  n('bonensalade_tonijn', 'Bonensalade met tonijn en maïs', ['lunch', 'diner'], 10, [['kidneybonen', 150, 'c'], ['tonijn', 110, 'p'], ['mais', 80, 'v'], ['paprika', 100, 'v'], ['ui', 30, 'v'], ['citroen', 20, 'v'], ['olijfolie', 8, 'f']],
    ['Spoel bonen en maïs af en laat uitlekken.', 'Snijd paprika en rode ui fijn.', 'Meng alles met tonijn, citroensap, olie, peper en zout.'], [], true, true),
  n('sardines_brood', 'Volkorenbrood met sardines en tomaat', ['lunch'], 6, [['volkorenbrood', 140, 'c'], ['sardines', 100, 'p'], ['tomaat', 120, 'v'], ['sla', 40, 'v']],
    ['Prak de sardines met wat citroen en peper.', 'Beleg het brood met sla, sardines en plakjes tomaat.'], [], false, true),
  n('makreel_aardappelsalade', 'Aardappelsalade met makreel en sperziebonen', ['lunch', 'diner'], 20, [['aardappel', 250, 'c'], ['makreel', 110, 'p'], ['sperziebonen', 150, 'v'], ['ui', 30, 'v'], ['verse_kruiden', 5, 'v'], ['olijfolie', 5, 'f']],
    ['Kook de aardappelen in de schil en de sperziebonen 6 minuten.', 'Bak of rooster de makreel en verkruimel hem.', 'Meng alles met ui, kruiden en olie.'], ['stove'], true, true),
  n('quinoa_edamame', 'Quinoabowl met edamame en tofu', ['lunch', 'diner'], 15, [['quinoa', 65, 'c'], ['edamame', 120, 'p'], ['tofu', 100, 'p'], ['wortel', 80, 'v'], ['komkommer', 80, 'v'], ['citroen', 15, 'v'], ['tahin', 12, 'f']],
    ['Kook de quinoa 12 minuten en de edamame 4 minuten.', 'Bak de tofu goudbruin.', 'Verdeel met de rauwe groente en maak een dressing van tahin, citroen en water.'], ['stove'], true, true),
  n('linzensalade_groente', 'Linzen-bulgursalade met geroosterde groente', ['lunch', 'diner'], 25, [['linzen', 200, 'p'], ['bulgur', 50, 'c'], ['paprika', 100, 'v'], ['courgette', 100, 'v'], ['verse_kruiden', 5, 'v'], ['olijfolie', 8, 'f']],
    ['Rooster paprika en courgette 20 minuten op 200 °C met de helft van de olie.', 'Wel de bulgur in heet water.', 'Meng alles met linzen, kruiden en de rest van de olie.'], ['oven'], true, true),
  n('eiersalade_crackers', 'Eiersalade op volkoren crackers', ['lunch', 'tussendoor'], 12, [['ei', 165, 'p'], ['lf_kwark', 60, 'p'], ['volkoren_crackers', 40, 'c'], ['komkommer', 100, 'v'], ['verse_kruiden', 3, 'v']],
    ['Kook de eieren 9 minuten, laat schrikken en pel.', 'Prak met kwark, kruiden, peper en zout.', 'Serveer op crackers met komkommer.'], ['stove'], true, true),
  // dinner
  n('chili_sin_carne', 'Chili sin carne met rijst', ['diner', 'lunch'], 30, [['rijst', 70, 'c'], ['zwarte_bonen', 150, 'p'], ['kidneybonen', 100, 'p'], ['erwteiwit', 15, 'p'], ['passata', 200, 'v'], ['paprika', 100, 'v'], ['ui', 50, 'v'], ['mais', 60, 'v'], ['kruiden', 3, 'v'], ['olijfolie', 6, 'f']],
    ['Kook de rijst.', 'Fruit ui en paprika in de olie, voeg chilikruiden toe.', 'Voeg passata, bonen en maïs toe en laat 15 minuten zachtjes koken.', 'Roer het eiwitpoeder met wat water los en meng het er op het laatst door.'], ['stove'], true, true, true),
  n('linzenstoof', 'Aardappel-linzenstoof met spinazie', ['diner'], 30, [['aardappel', 250, 'c'], ['linzen', 220, 'p'], ['spinazie', 150, 'v'], ['ui', 50, 'v'], ['knoflook', 5, 'v'], ['kruiden', 2, 'v'], ['olijfolie', 7, 'f']],
    ['Snijd de aardappelen in blokjes en kook 12 minuten.', 'Fruit ui en knoflook, voeg kruiden, linzen en spinazie toe.', 'Schep de aardappelen erdoor en laat 5 minuten stoven.'], ['stove'], true, true, true),
  n('kippendij_traybake', 'Ovenschotel met kippendij, zoete aardappel en broccoli', ['diner'], 35, [['zoete_aardappel', 250, 'c'], ['kippendij', 160, 'p'], ['broccoli', 200, 'v'], ['ui', 50, 'v'], ['kruiden', 3, 'v'], ['olijfolie', 6, 'f']],
    ['Verwarm de oven voor op 200 °C.', 'Leg zoete aardappel, ui en kip met olie en kruiden op een bakplaat en bak 20 minuten.', 'Voeg de broccoli toe en bak nog 12 minuten tot de kip volledig gaar is.'], ['oven'], true, true, true),
  n('kip_bulgur', 'Kip met bulgur en geroosterde groente', ['diner', 'lunch'], 25, [['bulgur', 70, 'c'], ['kipfilet', 160, 'p'], ['courgette', 120, 'v'], ['paprika', 100, 'v'], ['knoflook', 5, 'v'], ['olijfolie', 8, 'f']],
    ['Wel de bulgur in heet water.', 'Bak de kip in reepjes volledig gaar.', 'Bak de groente met knoflook en meng alles door elkaar.'], ['stove'], true, true),
  n('zalm_quinoa', 'Zalm met quinoa en spinazie', ['diner'], 25, [['quinoa', 65, 'c'], ['zalm', 140, 'p'], ['spinazie', 150, 'v'], ['citroen', 20, 'v']],
    ['Kook de quinoa.', 'Bak de zalm 12–15 minuten in de oven op 200 °C.', 'Laat de spinazie kort slinken en serveer met citroen.'], ['oven'], false, false, true),
  n('vispasta_tonijn', 'Pasta met tonijn, courgette en tomaat', ['diner'], 20, [['pasta', 80, 'c'], ['tonijn', 120, 'p'], ['passata', 200, 'v'], ['courgette', 120, 'v'], ['ui', 40, 'v'], ['kruiden', 2, 'v'], ['olijfolie', 7, 'f']],
    ['Kook de pasta.', 'Fruit ui en courgette, voeg passata en kruiden toe.', 'Roer de tonijn er op het laatst door en meng met de pasta.'], ['stove'], true, true, true),
  n('tofu_curry', 'Tofu-kokoscurry met rijst', ['diner'], 25, [['basmati', 70, 'c'], ['tofu', 180, 'p'], ['kokosmelk', 80, 'f'], ['dv_groente', 200, 'v'], ['gember', 5, 'v'], ['knoflook', 5, 'v'], ['kruiden', 3, 'v']],
    ['Kook de rijst.', 'Bak de tofu met gember, knoflook en kerrie.', 'Voeg groente en kokosmelk toe en laat 8 minuten pruttelen.'], ['stove'], true, true, true),
  n('gehakt_kool', 'Rundergehakt met spitskool en aardappelen', ['diner'], 30, [['aardappel', 280, 'c'], ['rundergehakt', 140, 'p'], ['kool', 250, 'v'], ['ui', 40, 'v'], ['kruiden', 2, 'v'], ['olijfolie', 5, 'f']],
    ['Kook de aardappelen.', 'Rul het gehakt met ui volledig gaar en breng op smaak.', 'Roerbak de spitskool 5 minuten mee en serveer.'], ['stove'], true, false, true),
  n('pasta_ei_edamame', 'Pasta met broccoli, ei en edamame', ['diner'], 20, [['pasta', 75, 'c'], ['ei', 110, 'p'], ['edamame', 100, 'p'], ['broccoli', 150, 'v'], ['knoflook', 5, 'v'], ['olijfolie', 6, 'f']],
    ['Kook pasta, broccoli en edamame samen (broccoli en edamame de laatste 4 minuten).', 'Kook of bak de eieren.', 'Meng met knoflook en olie en serveer met het ei.'], ['stove']),
  n('tempeh_noedels', 'Rijstnoedels met tempeh en wokgroente', ['diner'], 15, [['rijstnoedels', 70, 'c'], ['tempeh', 150, 'p'], ['wokgroente', 250, 'v'], ['gember', 5, 'v'], ['knoflook', 5, 'v'], ['olijfolie', 5, 'f']],
    ['Week de noedels volgens de verpakking.', 'Bak de tempeh krokant met gember en knoflook.', 'Wok de groente 3 minuten mee en meng met de noedels.'], ['stove']),
  n('kalkoen_aardappel', 'Kalkoen met gebakken aardappeltjes en sperziebonen', ['diner'], 25, [['aardappel', 280, 'c'], ['kalkoenfilet', 160, 'p'], ['sperziebonen', 200, 'v'], ['kruiden', 2, 'v'], ['olijfolie', 8, 'f']],
    ['Kook de aardappelen 10 minuten en bak ze daarna goudbruin.', 'Bak de kalkoen volledig gaar.', 'Kook de sperziebonen 6 minuten.'], ['stove'], true, false, true),
  // pre / post workout & snacks
  n('pre_rijstwafel', 'Rijstwafels met banaan en dadels', ['pre', 'tussendoor'], 2, [['rijstwafel', 24, 'c'], ['banaan', 120, 'v'], ['dadels', 16, 'v']],
    ['Eet 60–90 minuten vóór de training: snel verteerbare koolhydraten, weinig vet en vezels.'], [], false, true),
  n('pre_haver', 'Kleine kom havermout met rozijnen', ['pre'], 5, [['havermout', 40, 'c'], ['rijstdrink', 150, 'v'], ['rozijnen', 15, 'v'], ['erwteiwit', 10, 'p']],
    ['Verwarm havermout en rijstdrink 2–3 minuten.', 'Roer rozijnen en eiwitpoeder erdoor. Eet 1,5–2 uur vóór de training.'], ['stove', 'microwave']),
  n('pre_toast', 'Toast met honing en banaan', ['pre', 'tussendoor'], 3, [['volkorenbrood', 70, 'c'], ['honing', 10, 'v'], ['banaan', 60, 'v']],
    ['Rooster het brood, besmeer met honing en beleg met banaan. Eet 60–90 minuten vóór de training.'], [], false, true),
  n('post_kwark', 'Kwark met banaan en havermout', ['post', 'tussendoor'], 3, [['kwark', 250, 'p'], ['havermout', 40, 'c'], ['banaan', 120, 'v']],
    ['Meng alles in een kom. Eiwit en koolhydraten voor herstel binnen 1–2 uur na de training.'], [], false, true),
  n('post_plantshake', 'Herstelshake met sojadrink, banaan en havermout', ['post', 'tussendoor'], 3, [['sojadrink', 250, 'v'], ['erwteiwit', 30, 'p'], ['banaan', 120, 'c'], ['havermout_gv', 30, 'c']],
    ['Blend alles glad. Drink binnen 1–2 uur na de training.'], ['blender'], false, true),
  n('snack_edamame', 'Edamame met zeezout', ['tussendoor'], 5, [['edamame', 150, 'p'], ['citroen', 10, 'v']],
    ['Kook of magnetron de edamame 4 minuten en bestrooi met een snufje zout.'], ['stove', 'microwave'], true, true),
  n('snack_crackers_hummus', 'Glutenvrije crackers met hummus en wortel', ['tussendoor'], 3, [['gv_crackers', 30, 'c'], ['hummus', 40, 'f'], ['wortel', 100, 'v'], ['erwteiwit', 10, 'p']],
    ['Roer het eiwitpoeder door de hummus.', 'Dip de crackers en wortelreepjes.'], [], false, true),
  n('snack_ei', 'Gekookte eieren met komkommer', ['tussendoor'], 10, [['ei', 110, 'p'], ['komkommer', 120, 'v'], ['volkoren_crackers', 20, 'c']],
    ['Kook de eieren 9 minuten.', 'Eet ze met komkommer en een cracker.'], ['stove'], true, true),
  n('snack_appel_pindakaas', 'Appel met pindakaas en kwark', ['tussendoor'], 3, [['appel', 135, 'c'], ['pindakaas', 20, 'f'], ['lf_kwark', 150, 'p']],
    ['Snijd de appel in partjes en dip in pindakaas. Eet de kwark erbij.'], [], false, true),
  n('snack_sojayoghurt_noten', 'Sojayoghurt met walnoten en peer', ['tussendoor', 'ontbijt'], 3, [['sojayoghurt', 200, 'p'], ['erwteiwit', 15, 'p'], ['peer', 170, 'c'], ['walnoten', 12, 'f']],
    ['Roer het eiwitpoeder door de yoghurt.', 'Maak af met stukjes peer en walnoten.'], [], false, true),
  n('snack_tonijn_crackers', 'Tonijn op glutenvrije crackers', ['tussendoor', 'lunch'], 4, [['tonijn', 80, 'p'], ['gv_crackers', 30, 'c'], ['tomaat', 80, 'v'], ['olijfolie', 4, 'f']],
    ['Meng de tonijn met olie en peper.', 'Beleg de crackers en eet met tomaat.'], [], false, true),
];

export const RECIPES: Recipe[] = [...PRO, ...ADDED];
export const RECIPE = Object.fromEntries(RECIPES.map(x => [x.id, x])) as Record<string, Recipe>;
