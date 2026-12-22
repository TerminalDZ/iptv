import type { Localized } from '@/i18n'

/**
 * How a bot picks its moves:
 * - `maia`: samples from what people of that rating play. Weaker bots use the
 *   1100 network with a flatter distribution and sometimes miss captures.
 * - `stockfish`: the engine limited to a rating, or unlimited.
 */
export interface Bot {
  id: string
  elo: number
  name: Localized
  style: Localized
  color: string
  brain: { kind: 'maia'; net: number; temperature: number; blunder?: number } | { kind: 'stockfish'; elo?: number; movetime: number }
}

export const BOTS: Bot[] = [
  { id: 'baydaq', elo: 400, color: '#f3c9a5', name: { en: 'Baydaq', fr: 'Baydaq', ar: 'بيدق' }, style: { en: 'Has just learnt the rules and moves whatever looks nice.', fr: 'Vient d’apprendre les règles et joue ce qui lui plaît.', ar: 'تعلّم القواعد للتو ويحرّك ما يعجبه.' }, brain: { kind: 'maia', net: 1100, temperature: 2.6, blunder: 0.42 } },
  { id: 'nour', elo: 600, color: '#f0a883', name: { en: 'Nour', fr: 'Nour', ar: 'نور' }, style: { en: 'Loves giving check and forgets to look at your threats.', fr: 'Adore donner échec et oublie de regarder vos menaces.', ar: 'تحب الكش وتنسى النظر إلى تهديداتك.' }, brain: { kind: 'maia', net: 1100, temperature: 1.9, blunder: 0.26 } },
  { id: 'samir', elo: 800, color: '#f1c453', name: { en: 'Samir', fr: 'Samir', ar: 'سمير' }, style: { en: 'Develops his pieces, then leaves one hanging.', fr: 'Développe ses pièces, puis en laisse une en prise.', ar: 'يُخرج قطعه ثم يترك إحداها بلا حماية.' }, brain: { kind: 'maia', net: 1100, temperature: 1.4, blunder: 0.13 } },
  { id: 'lina', elo: 1000, color: '#c9d86a', name: { en: 'Lina', fr: 'Lina', ar: 'لينا' }, style: { en: 'Knows her first opening and falls for simple forks.', fr: 'Connaît sa première ouverture et tombe dans les fourchettes simples.', ar: 'تعرف افتتاحها الأول وتقع في الشوكات البسيطة.' }, brain: { kind: 'maia', net: 1100, temperature: 1.05, blunder: 0.05 } },
  { id: 'karim', elo: 1150, color: '#8fd19a', name: { en: 'Karim', fr: 'Karim', ar: 'كريم' }, style: { en: 'Plays like the average newcomer to online chess.', fr: 'Joue comme le débutant moyen en ligne.', ar: 'يلعب كأي لاعب جديد على الإنترنت.' }, brain: { kind: 'maia', net: 1100, temperature: 0.7 } },
  { id: 'faras', elo: 1300, color: '#5fcaa9', name: { en: 'Faras', fr: 'Faras', ar: 'فرس' }, style: { en: 'Looks for knight forks and quick attacks.', fr: 'Cherche les fourchettes de cavalier et les attaques rapides.', ar: 'يبحث عن شوكات الحصان والهجمات السريعة.' }, brain: { kind: 'maia', net: 1300, temperature: 0.65 } },
  { id: 'amina', elo: 1500, color: '#49c5c1', name: { en: 'Amina', fr: 'Amina', ar: 'أمينة' }, style: { en: 'A solid club player who punishes loose pieces.', fr: 'Une solide joueuse de club qui punit les pièces en l’air.', ar: 'لاعبة نادٍ متينة تعاقب القطع المكشوفة.' }, brain: { kind: 'maia', net: 1500, temperature: 0.6 } },
  { id: 'fil', elo: 1700, color: '#5bb3e6', name: { en: 'Al-Fil', fr: 'Al-Fil', ar: 'الفيل' }, style: { en: 'Patient, fond of long diagonals and good endgames.', fr: 'Patient, amateur de grandes diagonales et de bonnes finales.', ar: 'صبور، يحب الأقطار الطويلة والنهايات الجيدة.' }, brain: { kind: 'maia', net: 1700, temperature: 0.55 } },
  { id: 'rukh', elo: 1900, color: '#7f9cf0', name: { en: 'Rukh', fr: 'Rukh', ar: 'رُخ' }, style: { en: 'Plays straight at your weaknesses along open files.', fr: 'Attaque vos faiblesses sur les colonnes ouvertes.', ar: 'يهاجم نقاط ضعفك عبر الأعمدة المفتوحة.' }, brain: { kind: 'maia', net: 1900, temperature: 0.45 } },
  { id: 'lajlaj', elo: 2100, color: '#b18cf0', name: { en: 'Al-Lajlaj', fr: 'Al-Lajlaj', ar: 'اللجلاج' }, style: { en: 'Named after a master of the tenth century. Few mistakes, all of them small.', fr: 'Porte le nom d’un maître du Xe siècle. Peu d’erreurs, toutes petites.', ar: 'على اسم أستاذ من القرن العاشر. أخطاؤه قليلة وصغيرة.' }, brain: { kind: 'stockfish', elo: 2100, movetime: 500 } },
  { id: 'adli', elo: 2350, color: '#e08cd8', name: { en: 'Al-Adli', fr: 'Al-Adli', ar: 'العدلي' }, style: { en: 'The great player of ninth-century Baghdad. Expect master-level pressure.', fr: 'Le grand joueur du Bagdad du IXe siècle. Une pression de maître.', ar: 'لاعب بغداد الأشهر في القرن التاسع. توقّع ضغط الأساتذة.' }, brain: { kind: 'stockfish', elo: 2350, movetime: 700 } },
  { id: 'suli', elo: 2650, color: '#f08aa6', name: { en: 'As-Suli', fr: 'As-Suli', ar: 'الصولي' }, style: { en: 'The champion of the tenth century, with grandmaster strength.', fr: 'Le champion du Xe siècle, avec la force d’un grand maître.', ar: 'بطل القرن العاشر، وبقوة أستاذ كبير.' }, brain: { kind: 'stockfish', elo: 2650, movetime: 1000 } },
  { id: 'shah', elo: 3400, color: '#f5eddc', name: { en: 'The Shah', fr: 'Le Chah', ar: 'الشاه' }, style: { en: 'Stockfish without limits. Nobody beats it; study how it wins.', fr: 'Stockfish sans limites. Personne ne le bat ; étudiez comment il gagne.', ar: 'ستوكفيش بلا قيود. لا أحد يهزمه؛ تعلّم كيف يفوز.' }, brain: { kind: 'stockfish', movetime: 1200 } },
]
