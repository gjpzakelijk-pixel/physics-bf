// Food library — based on Physics BF Pro's food table, extended for Physics BF (fibre, sugar, salt, price, shop category,
// substitution group, lactose). Values per 100 g (raw / as sold unless noted) are rounded guideline values in line with
// common Dutch/EU reference tables (NEVO / product labels) — estimates, not lab data. The package label always wins.
// Prices are rough Dutch supermarket estimates (€ per 100 g, 2026) for budgeting only.
export type Allergen = 'gluten' | 'melk' | 'ei' | 'vis' | 'schaaldieren' | 'noten' | 'pinda' | 'soja' | 'sesam';
export type Kind = 'plant' | 'dairy' | 'egg' | 'fish' | 'shellfish' | 'meat' | 'beef' | 'pork' | 'honey';
export type Aisle = 'Groenten' | 'Fruit' | 'Vlees en vis' | 'Vegetarische producten' | 'Zuivel en alternatieven' | 'Granen en koolhydraten' | 'Kruiden' | 'Overige producten';
export const AISLES: Aisle[] = ['Groenten', 'Fruit', 'Vlees en vis', 'Vegetarische producten', 'Zuivel en alternatieven', 'Granen en koolhydraten', 'Kruiden', 'Overige producten'];
export type Swap = 'poultry' | 'redmeat' | 'fish' | 'legume' | 'soyprot' | 'eggdairy' | 'plantdairy' | 'protpowder' | 'grain' | 'breakfastgrain' | 'bread' | 'potato' | 'veg' | 'fruit' | 'fat' | 'nutseed' | 'sauce' | 'herb' | 'sweet';
export interface Food {
  id: string; name: string; kcal: number; p: number; c: number; f: number; kind: Kind; aisle: Aisle; allergens: Allergen[]; piece?: number; step: number;
  fiber: number; sugar: number; salt: number; price: number; swap: Swap; lactose: boolean;
  /** how the weight is meant: raw/dry as sold, drained, or ready to eat */
  weighed: 'raw' | 'dry' | 'drained' | 'ready';
}

// [id, name, kcal, p, c, f, kind, aisle, allergens, piece, step]   (Pro's original rows)
type Row = [string, string, number, number, number, number, Kind, Aisle, Allergen[]?, number?, number?];
const G: Aisle = 'Groenten', FR: Aisle = 'Fruit', V: Aisle = 'Vlees en vis', VG: Aisle = 'Vegetarische producten', Z: Aisle = 'Zuivel en alternatieven', B: Aisle = 'Granen en koolhydraten', K: Aisle = 'Kruiden', O: Aisle = 'Overige producten';
const rows: Row[] = [
  ['havermout', 'Havermout', 370, 13, 59, 7, 'plant', B, ['gluten']], ['havermout_gv', 'Glutenvrije havermout', 370, 13, 59, 7, 'plant', B],
  ['volkorenbrood', 'Volkorenbrood', 235, 11, 39, 3, 'plant', B, ['gluten'], 35, 35], ['gv_brood', 'Glutenvrij brood', 240, 5, 43, 5, 'plant', B, [], 35, 35],
  ['wrap', 'Volkoren wrap', 300, 9, 48, 7, 'plant', B, ['gluten'], 62, 62], ['muesli', 'Muesli zonder toegevoegde suiker', 365, 11, 60, 7, 'plant', B, ['gluten', 'noten']],
  ['rijst', 'Zilvervliesrijst', 355, 8, 73, 3, 'plant', B], ['basmati', 'Basmatirijst', 350, 8, 78, 1, 'plant', B],
  ['pasta', 'Volkorenpasta', 345, 13, 63, 2.5, 'plant', B, ['gluten']], ['couscous', 'Volkoren couscous', 355, 13, 68, 2.5, 'plant', B, ['gluten']],
  ['quinoa', 'Quinoa', 368, 14, 60, 6, 'plant', B], ['rijstwafel', 'Rijstwafels', 385, 8, 81, 3, 'plant', B, [], 8, 8], ['rijstnoedels', 'Rijstnoedels', 360, 7, 80, 1, 'plant', B],
  ['aardappel', 'Aardappelen', 80, 2, 17, 0, 'plant', B], ['zoete_aardappel', 'Zoete aardappel', 86, 1.6, 18, 0.1, 'plant', B],
  ['kipfilet', 'Kipfilet', 110, 23, 0, 1.8, 'meat', V], ['kalkoenfilet', 'Kalkoenfilet', 107, 24, 0, 1, 'meat', V], ['rundergehakt', 'Mager rundergehakt', 150, 21, 0, 7, 'beef', V],
  ['biefstuk', 'Biefstuk', 115, 22, 0, 3, 'beef', V], ['kipvlees', 'Kipfilet broodbeleg', 105, 21, 1.5, 1.5, 'meat', V], ['varkenshaas', 'Varkenshaas', 115, 22, 0, 3, 'pork', V],
  ['zalm', 'Zalmfilet', 205, 20, 0, 13.5, 'fish', V, ['vis']], ['kabeljauw', 'Kabeljauwfilet', 78, 18, 0, 0.7, 'fish', V, ['vis']], ['tonijn', 'Tonijn in water', 110, 25, 0, 1, 'fish', V, ['vis']],
  ['garnalen', 'Garnalen', 85, 19, 0, 1, 'shellfish', V, ['schaaldieren']],
  ['tofu', 'Tofu naturel', 130, 14, 2, 7.5, 'plant', VG, ['soja']], ['tempeh', 'Tempeh', 180, 19, 6, 9, 'plant', VG, ['soja']], ['seitan', 'Seitan', 140, 25, 5, 2, 'plant', VG, ['gluten', 'soja']],
  ['ei', 'Ei', 140, 12.5, 0.8, 9.8, 'egg', Z, ['ei'], 55, 55],
  ['kwark', 'Magere kwark', 55, 9.5, 3.8, 0.2, 'dairy', Z, ['melk']], ['skyr', 'Skyr naturel', 62, 11, 4, 0.2, 'dairy', Z, ['melk']], ['melk', 'Halfvolle melk', 47, 3.5, 4.7, 1.5, 'dairy', Z, ['melk']],
  ['huttenkase', 'Hüttenkäse', 95, 12, 2.5, 4, 'dairy', Z, ['melk']], ['kaas30', 'Kaas 30+', 290, 31, 0, 18, 'dairy', Z, ['melk']], ['feta', 'Feta', 270, 16, 1, 22, 'dairy', Z, ['melk']],
  ['whey', 'Wei-eiwitpoeder', 385, 78, 7, 5, 'dairy', O, ['melk']], ['erwteiwit', 'Erwteneiwitpoeder', 385, 80, 3, 6, 'plant', O],
  ['sojayoghurt', 'Sojayoghurt ongezoet', 50, 4.5, 1.5, 2.5, 'plant', Z, ['soja']], ['sojadrink', 'Sojadrink ongezoet', 33, 3.3, 0.5, 1.8, 'plant', Z, ['soja']], ['rijstdrink', 'Rijstdrink met calcium', 50, 0.3, 10, 1, 'plant', Z],
  ['kikkererwten', 'Kikkererwten', 125, 7, 17, 2.3, 'plant', VG], ['linzen', 'Linzen', 95, 8, 13, 0.5, 'plant', VG], ['kidneybonen', 'Kidneybonen', 105, 8, 14, 0.6, 'plant', VG], ['hummus', 'Hummus', 270, 7, 11, 21, 'plant', VG, ['sesam']],
  ['banaan', 'Banaan', 90, 1.2, 20, 0.3, 'plant', FR, [], 120, 60], ['appel', 'Appel', 54, 0.3, 12, 0.2, 'plant', FR, [], 135, 135], ['blauwe_bessen', 'Blauwe bessen', 50, 0.7, 10, 0.4, 'plant', FR], ['aardbeien', 'Aardbeien', 33, 0.7, 6, 0.4, 'plant', FR], ['sinaasappel', 'Sinaasappel', 47, 1, 9, 0.2, 'plant', FR, [], 130, 130],
  ['broccoli', 'Broccoli', 32, 3.3, 3, 0.5, 'plant', G], ['spinazie', 'Spinazie', 22, 2.7, 1.2, 0.5, 'plant', G], ['paprika', 'Paprika', 28, 1, 5, 0.3, 'plant', G], ['tomaat', 'Tomaat', 20, 0.8, 3, 0.3, 'plant', G], ['komkommer', 'Komkommer', 13, 0.7, 1.8, 0.1, 'plant', G],
  ['wortel', 'Wortel', 35, 0.8, 7, 0.2, 'plant', G], ['courgette', 'Courgette', 18, 1.5, 2, 0.3, 'plant', G], ['sperziebonen', 'Sperziebonen', 30, 2, 4, 0.2, 'plant', G], ['sla', 'Gemengde sla', 16, 1.4, 1.5, 0.3, 'plant', G], ['ui', 'Ui', 37, 1, 7.5, 0.1, 'plant', G], ['wokgroente', 'Wokgroente', 30, 2, 4.5, 0.3, 'plant', G], ['champignons', 'Champignons', 20, 2.7, 0.6, 0.4, 'plant', G],
  ['passata', 'Tomatenpassata', 32, 1.4, 5.5, 0.2, 'plant', O], ['avocado', 'Avocado', 180, 2, 2, 18, 'plant', G],
  ['olijfolie', 'Olijfolie', 900, 0, 0, 100, 'plant', O, [], undefined, 1], ['pindakaas', 'Pindakaas 100% pinda', 620, 26, 12, 51, 'plant', O, ['pinda']], ['amandelen', 'Ongezouten amandelen', 610, 21, 7, 53, 'plant', O, ['noten']], ['walnoten', 'Walnoten', 690, 15, 7, 66, 'plant', O, ['noten']],
  ['pompoenpitten', 'Pompoenpitten', 590, 30, 8, 48, 'plant', O], ['chiazaad', 'Chiazaad', 450, 18, 6, 31, 'plant', O], ['honing', 'Honing', 325, 0.4, 80, 0, 'honey', O],
  ['zonnebloempasta', 'Zonnebloempittenpasta', 620, 22, 12, 52, 'plant', O], ['sojasaus', 'Sojasaus minder zout', 60, 6, 7, 0, 'plant', O, ['soja', 'gluten']],
  // ── added for Physics BF ──
  ['lf_kwark', 'Lactosevrije magere kwark', 60, 10, 3.5, 0.3, 'dairy', Z, ['melk']], ['lf_melk', 'Lactosevrije halfvolle melk', 46, 3.4, 4.8, 1.5, 'dairy', Z, ['melk']],
  ['haverdrink', 'Haverdrink', 45, 0.7, 6.6, 1.5, 'plant', Z, ['gluten']], ['kokosdrink', 'Kokosdrink ongezoet', 20, 0.1, 2.7, 1, 'plant', Z],
  ['kippendij', 'Kippendijfilet', 125, 19, 0, 5.5, 'meat', V], ['makreel', 'Makreelfilet', 205, 19, 0, 14, 'fish', V, ['vis']], ['sardines', 'Sardines in olijfolie', 210, 24, 0, 13, 'fish', V, ['vis']],
  ['zwarte_bonen', 'Zwarte bonen', 100, 7, 14, 0.5, 'plant', VG], ['bruine_bonen', 'Bruine bonen', 95, 7, 12, 0.5, 'plant', VG], ['edamame', 'Edamame (diepvries)', 120, 11, 7, 5, 'plant', VG, ['soja']],
  ['bulgur', 'Bulgur', 345, 12, 69, 1.5, 'plant', B, ['gluten']], ['gv_pasta', 'Glutenvrije pasta', 355, 7, 78, 1.5, 'plant', B], ['mais', 'Maïs', 85, 3, 15, 1.2, 'plant', G],
  ['bloemkool', 'Bloemkool', 25, 2, 3, 0.3, 'plant', G], ['dv_groente', 'Diepvries groentemix', 35, 2.5, 4.5, 0.4, 'plant', G], ['kool', 'Spitskool', 25, 1.3, 4, 0.2, 'plant', G],
  ['peer', 'Peer', 55, 0.4, 12, 0.1, 'plant', FR, [], 170, 170], ['kiwi', 'Kiwi', 60, 1, 11, 0.5, 'plant', FR, [], 75, 75], ['dadels', 'Dadels', 280, 2.5, 64, 0.4, 'plant', FR, [], 8, 8], ['rozijnen', 'Rozijnen', 300, 3, 69, 0.5, 'plant', FR],
  ['citroen', 'Citroen', 30, 1, 5, 0.3, 'plant', FR, [], 100, 50],
  ['knoflook', 'Knoflook', 140, 6, 28, 0.5, 'plant', K, [], 5, 5], ['gember', 'Verse gember', 80, 1.8, 15, 0.8, 'plant', K], ['kruiden', 'Gedroogde kruiden en specerijen', 250, 10, 40, 5, 'plant', K, [], undefined, 1], ['verse_kruiden', 'Verse kruiden (peterselie/koriander)', 40, 3, 4, 0.8, 'plant', K],
  ['lijnzaad', 'Gebroken lijnzaad', 535, 18, 29, 42, 'plant', O], ['tahin', 'Tahin', 600, 18, 10, 54, 'plant', O, ['sesam']], ['kokosmelk', 'Kokosmelk light', 75, 0.7, 2, 7, 'plant', O],
  ['gv_crackers', 'Glutenvrije crackers', 400, 8, 80, 5, 'plant', B, [], 10, 10], ['volkoren_crackers', 'Volkoren crackers', 400, 12, 65, 8, 'plant', B, ['gluten'], 10, 10],
  ['eiwitten', 'Eiwit (pasteurised)', 48, 11, 0.7, 0.2, 'egg', Z, ['ei']], ['tonijn_olie', 'Tonijn in olijfolie', 190, 26, 0, 9.5, 'fish', V, ['vis']],
];

// [fiber, sugar, salt, €/100g, swap group, weighed]   — lactose = dairy, except the lactose-free products
const X: Record<string, [number, number, number, number, Swap, Food['weighed']]> = {
  havermout: [10, 1, 0, 0.25, 'breakfastgrain', 'dry'], havermout_gv: [10, 1, 0, 0.6, 'breakfastgrain', 'dry'], volkorenbrood: [6.5, 3, 1, 0.35, 'bread', 'ready'], gv_brood: [5, 3, 1, 1.1, 'bread', 'ready'],
  wrap: [6, 3, 1, 0.6, 'bread', 'ready'], muesli: [8, 15, 0.1, 0.55, 'breakfastgrain', 'dry'], rijst: [3.5, 0.5, 0, 0.3, 'grain', 'dry'], basmati: [1.5, 0.2, 0, 0.35, 'grain', 'dry'],
  pasta: [8, 3, 0, 0.3, 'grain', 'dry'], couscous: [7, 1, 0, 0.35, 'grain', 'dry'], quinoa: [7, 4, 0, 0.9, 'grain', 'dry'], rijstwafel: [3, 0.5, 0.05, 1.2, 'bread', 'ready'], rijstnoedels: [1.5, 0.5, 0.1, 0.6, 'grain', 'dry'],
  aardappel: [1.5, 0.7, 0, 0.12, 'potato', 'raw'], zoete_aardappel: [3, 4.2, 0.1, 0.35, 'potato', 'raw'],
  kipfilet: [0, 0, 0.15, 1.1, 'poultry', 'raw'], kalkoenfilet: [0, 0, 0.15, 1.2, 'poultry', 'raw'], rundergehakt: [0, 0, 0.2, 1.1, 'redmeat', 'raw'], biefstuk: [0, 0, 0.15, 2.0, 'redmeat', 'raw'],
  kipvlees: [0, 1, 2, 2.0, 'poultry', 'ready'], varkenshaas: [0, 0, 0.15, 1.6, 'redmeat', 'raw'], zalm: [0, 0, 0.15, 2.2, 'fish', 'raw'], kabeljauw: [0, 0, 0.3, 2.0, 'fish', 'raw'],
  tonijn: [0, 0, 0.8, 1.3, 'fish', 'drained'], garnalen: [0, 0, 1, 2.5, 'fish', 'ready'], tofu: [1, 0.5, 0, 0.7, 'soyprot', 'ready'], tempeh: [5, 0.5, 0, 1.1, 'soyprot', 'ready'], seitan: [0.6, 0.5, 1, 1.6, 'soyprot', 'ready'],
  ei: [0, 0.4, 0.35, 0.45, 'eggdairy', 'raw'], kwark: [0, 3.8, 0.1, 0.25, 'eggdairy', 'ready'], skyr: [0, 4, 0.1, 0.45, 'eggdairy', 'ready'], melk: [0, 4.7, 0.1, 0.11, 'plantdairy', 'ready'],
  huttenkase: [0, 2.5, 0.7, 0.6, 'eggdairy', 'ready'], kaas30: [0, 0, 1.8, 1.0, 'eggdairy', 'ready'], feta: [0, 1, 2.5, 1.2, 'eggdairy', 'ready'], whey: [0, 7, 0.5, 2.5, 'protpowder', 'ready'], erwteiwit: [0.5, 0.5, 1.5, 2.5, 'protpowder', 'ready'],
  sojayoghurt: [1, 1.5, 0.1, 0.35, 'eggdairy', 'ready'], sojadrink: [0.5, 0.5, 0.1, 0.15, 'plantdairy', 'ready'], rijstdrink: [0.3, 7, 0.1, 0.2, 'plantdairy', 'ready'],
  kikkererwten: [5, 1, 0.5, 0.25, 'legume', 'drained'], linzen: [4, 1, 0.4, 0.25, 'legume', 'drained'], kidneybonen: [6, 1, 0.5, 0.25, 'legume', 'drained'], hummus: [6, 1, 1, 1.2, 'sauce', 'ready'],
  banaan: [2.5, 17, 0, 0.25, 'fruit', 'raw'], appel: [2.3, 10, 0, 0.3, 'fruit', 'raw'], blauwe_bessen: [2.5, 10, 0, 1.6, 'fruit', 'raw'], aardbeien: [2, 5, 0, 0.9, 'fruit', 'raw'], sinaasappel: [2, 9, 0, 0.3, 'fruit', 'raw'],
  broccoli: [2.6, 1.5, 0, 0.4, 'veg', 'raw'], spinazie: [2.2, 0.4, 0.1, 0.6, 'veg', 'raw'], paprika: [1.8, 4, 0, 0.45, 'veg', 'raw'], tomaat: [1.2, 2.6, 0, 0.4, 'veg', 'raw'], komkommer: [0.7, 1.5, 0, 0.25, 'veg', 'raw'],
  wortel: [2.8, 5, 0.1, 0.15, 'veg', 'raw'], courgette: [1, 1.7, 0, 0.3, 'veg', 'raw'], sperziebonen: [2.7, 1.5, 0, 0.5, 'veg', 'raw'], sla: [1.3, 1, 0, 0.6, 'veg', 'raw'], ui: [1.7, 5, 0, 0.15, 'veg', 'raw'],
  wokgroente: [2.5, 3, 0, 0.4, 'veg', 'raw'], champignons: [1, 0.5, 0, 0.55, 'veg', 'raw'], passata: [1.5, 4.5, 0.1, 0.25, 'sauce', 'ready'], avocado: [6.7, 0.7, 0, 1.0, 'fat', 'raw'],
  olijfolie: [0, 0, 0, 0.8, 'fat', 'ready'], pindakaas: [6, 4, 0, 0.9, 'nutseed', 'ready'], amandelen: [12, 4, 0, 1.5, 'nutseed', 'ready'], walnoten: [6.7, 2.6, 0, 1.8, 'nutseed', 'ready'],
  pompoenpitten: [6, 1.4, 0, 1.4, 'nutseed', 'ready'], chiazaad: [34, 0, 0, 1.2, 'nutseed', 'ready'], honing: [0, 80, 0, 0.9, 'sweet', 'ready'], zonnebloempasta: [6, 3, 0, 1.5, 'nutseed', 'ready'], sojasaus: [0.5, 3, 8.5, 0.8, 'sauce', 'ready'],
  lf_kwark: [0, 3.5, 0.1, 0.4, 'eggdairy', 'ready'], lf_melk: [0, 4.8, 0.1, 0.15, 'plantdairy', 'ready'], haverdrink: [0.8, 4, 0.1, 0.2, 'plantdairy', 'ready'], kokosdrink: [0.1, 0, 0.1, 0.25, 'plantdairy', 'ready'],
  kippendij: [0, 0, 0.2, 0.9, 'poultry', 'raw'], makreel: [0, 0, 0.2, 1.2, 'fish', 'raw'], sardines: [0, 0, 0.8, 1.4, 'fish', 'drained'],
  zwarte_bonen: [7, 0.5, 0.4, 0.3, 'legume', 'drained'], bruine_bonen: [6, 0.5, 0.4, 0.25, 'legume', 'drained'], edamame: [5, 2, 0, 0.8, 'legume', 'raw'],
  bulgur: [12, 0.5, 0, 0.4, 'grain', 'dry'], gv_pasta: [2, 0.5, 0, 0.6, 'grain', 'dry'], mais: [2.5, 4, 0.5, 0.35, 'veg', 'drained'],
  bloemkool: [2.4, 2, 0, 0.3, 'veg', 'raw'], dv_groente: [3, 3, 0, 0.25, 'veg', 'raw'], kool: [2.5, 3, 0, 0.2, 'veg', 'raw'],
  peer: [3, 10, 0, 0.3, 'fruit', 'raw'], kiwi: [3, 9, 0, 0.5, 'fruit', 'raw'], dadels: [7, 63, 0, 1.0, 'sweet', 'ready'], rozijnen: [4, 59, 0, 0.8, 'sweet', 'ready'], citroen: [2.8, 2.5, 0, 0.4, 'fruit', 'raw'],
  knoflook: [2, 1, 0, 1.0, 'herb', 'raw'], gember: [2, 1.7, 0, 1.0, 'herb', 'raw'], kruiden: [20, 5, 0.1, 3.0, 'herb', 'ready'], verse_kruiden: [3, 1, 0.1, 4.0, 'herb', 'raw'],
  lijnzaad: [27, 1.5, 0, 0.6, 'nutseed', 'ready'], tahin: [9, 0.5, 0, 1.5, 'sauce', 'ready'], kokosmelk: [0, 1.5, 0, 0.5, 'sauce', 'ready'],
  gv_crackers: [3, 2, 1, 1.4, 'bread', 'ready'], volkoren_crackers: [10, 3, 1.2, 1.0, 'bread', 'ready'], eiwitten: [0, 0.7, 0.4, 0.6, 'eggdairy', 'ready'], tonijn_olie: [0, 0, 0.8, 1.6, 'fish', 'drained'],
};
const LACTOSE_FREE = new Set(['lf_kwark', 'lf_melk']);

export const FOODS: Food[] = rows.map(([id, name, kcal, p, c, f, kind, aisle, allergens = [], piece, step]) => {
  const [fiber, sugar, salt, price, swap, weighed] = X[id] ?? [0, 0, 0, 1, 'veg', 'raw'];
  return { id, name, kcal, p, c, f, kind, aisle, allergens, piece, step: step ?? 5, fiber, sugar, salt, price, swap, weighed, lactose: kind === 'dairy' && !LACTOSE_FREE.has(id) };
});
export const FOOD = Object.fromEntries(FOODS.map(f => [f.id, f])) as Record<string, Food>;
export const ALLERGENS: Allergen[] = ['gluten', 'melk', 'ei', 'vis', 'schaaldieren', 'noten', 'pinda', 'soja', 'sesam'];
