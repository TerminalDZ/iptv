import { locale } from '@/i18n'

// Opening names come in English. French and Arabic have established names for
// the families; variation names stay as they are, since they are mostly the
// names of people and places.
const FAMILIES: Record<string, [fr: string, ar: string]> = {
  "Alekhine Defense": ['Défense Alekhine', 'دفاع أليخين'],
  "Anderssen's Opening": ["Ouverture Anderssen", 'افتتاح أندرسن'],
  "Benko Gambit": ['Gambit Benko', 'غامبيت بنكو'],
  "Benoni Defense": ['Défense Benoni', 'دفاع بينوني'],
  "Bird Opening": ['Ouverture Bird', 'افتتاح بيرد'],
  "Bishop's Opening": ['Ouverture du fou', 'افتتاح الفيل'],
  "Blackmar-Diemer Gambit": ['Gambit Blackmar-Diemer', 'غامبيت بلاكمار ديمر'],
  "Blumenfeld Countergambit": ['Contre-gambit Blumenfeld', 'الغامبيت المضاد لبلومنفلد'],
  "Bogo-Indian Defense": ['Défense bogo-indienne', 'الدفاع البوغو هندي'],
  "Budapest Defense": ['Gambit de Budapest', 'غامبيت بودابست'],
  "Caro-Kann Defense": ['Défense Caro-Kann', 'دفاع كارو كان'],
  "Catalan Opening": ['Ouverture catalane', 'الافتتاح الكتالوني'],
  "Center Game": ['Partie du centre', 'لعبة المركز'],
  "Danish Gambit": ['Gambit danois', 'الغامبيت الدنماركي'],
  "Dutch Defense": ['Défense hollandaise', 'الدفاع الهولندي'],
  "Elephant Gambit": ["Gambit de l'éléphant", 'غامبيت الفيل'],
  "Englund Gambit": ['Gambit Englund', 'غامبيت إنغلوند'],
  "English Opening": ['Ouverture anglaise', 'الافتتاح الإنجليزي'],
  "English Defense": ['Défense anglaise', 'الدفاع الإنجليزي'],
  "Four Knights Game": ['Partie des quatre cavaliers', 'لعبة الأحصنة الأربعة'],
  "French Defense": ['Défense française', 'الدفاع الفرنسي'],
  "Giuoco Piano": ['Giuoco Piano', 'اللعبة الهادئة'],
  "Grob Opening": ['Ouverture Grob', 'افتتاح غروب'],
  "Grünfeld Defense": ['Défense Grünfeld', 'دفاع غرونفلد'],
  "Hungarian Opening": ['Ouverture hongroise', 'الافتتاح المجري'],
  "Indian Defense": ['Défense indienne', 'الدفاع الهندي'],
  "Italian Game": ['Partie italienne', 'اللعبة الإيطالية'],
  "King's Gambit": ['Gambit du roi', 'غامبيت الملك'],
  "King's Gambit Accepted": ['Gambit du roi accepté', 'غامبيت الملك المقبول'],
  "King's Gambit Declined": ['Gambit du roi refusé', 'غامبيت الملك المرفوض'],
  "King's Indian Attack": ['Attaque est-indienne', 'الهجوم الهندي الملكي'],
  "King's Indian Defense": ['Défense est-indienne', 'الدفاع الهندي الملكي'],
  "King's Knight Opening": ['Ouverture du cavalier roi', 'افتتاح حصان الملك'],
  "King's Pawn Game": ['Partie du pion roi', 'لعبة بيدق الملك'],
  "Latvian Gambit": ['Gambit letton', 'الغامبيت اللاتفي'],
  "London System": ['Système de Londres', 'نظام لندن'],
  "Modern Defense": ['Défense moderne', 'الدفاع الحديث'],
  "Neo-Grünfeld Defense": ['Défense néo-Grünfeld', 'دفاع غرونفلد الجديد'],
  "Nimzo-Indian Defense": ['Défense nimzo-indienne', 'الدفاع النيمزو هندي'],
  "Nimzo-Larsen Attack": ['Attaque Larsen', 'هجوم لارسن'],
  "Nimzowitsch Defense": ['Défense Nimzowitsch', 'دفاع نيمزوفيتش'],
  "Old Indian Defense": ['Défense vieille-indienne', 'الدفاع الهندي القديم'],
  "Owen Defense": ['Défense Owen', 'دفاع أوين'],
  "Petrov's Defense": ['Défense Petrov', 'دفاع بيتروف'],
  "Philidor Defense": ['Défense Philidor', 'دفاع فيليدور'],
  "Pirc Defense": ['Défense Pirc', 'دفاع بيرتس'],
  "Polish Opening": ['Ouverture polonaise', 'الافتتاح البولندي'],
  "Ponziani Opening": ['Ouverture Ponziani', 'افتتاح بونزياني'],
  "Queen's Gambit": ['Gambit dame', 'غامبيت الوزير'],
  "Queen's Gambit Accepted": ['Gambit dame accepté', 'غامبيت الوزير المقبول'],
  "Queen's Gambit Declined": ['Gambit dame refusé', 'غامبيت الوزير المرفوض'],
  "Queen's Indian Defense": ['Défense ouest-indienne', 'الدفاع الهندي الوزيري'],
  "Queen's Pawn Game": ['Partie du pion dame', 'لعبة بيدق الوزير'],
  "Richter-Veresov Attack": ['Attaque Richter-Veresov', 'هجوم ريختر فيريسوف'],
  "Russian Game": ['Partie russe', 'اللعبة الروسية'],
  "Ruy Lopez": ['Partie espagnole', 'اللعبة الإسبانية'],
  "Réti Opening": ['Ouverture Réti', 'افتتاح ريتي'],
  "Scandinavian Defense": ['Défense scandinave', 'الدفاع الإسكندنافي'],
  "Scotch Game": ['Partie écossaise', 'اللعبة الاسكتلندية'],
  "Semi-Slav Defense": ['Défense semi-slave', 'الدفاع شبه السلافي'],
  "Sicilian Defense": ['Défense sicilienne', 'الدفاع الصقلي'],
  "Slav Defense": ['Défense slave', 'الدفاع السلافي'],
  "Tarrasch Defense": ['Défense Tarrasch', 'دفاع تاراش'],
  "Three Knights Opening": ['Partie des trois cavaliers', 'افتتاح الأحصنة الثلاثة'],
  "Torre Attack": ['Attaque Torre', 'هجوم توري'],
  "Trompowsky Attack": ['Attaque Trompowsky', 'هجوم ترومبوفسكي'],
  "Van Geet Opening": ['Ouverture Van Geet', 'افتتاح فان غيت'],
  "Van't Kruijs Opening": ["Ouverture Van't Kruijs", 'افتتاح فانت كرويس'],
  "Vienna Game": ['Partie viennoise', 'لعبة فيينا'],
  "Zukertort Opening": ['Ouverture Zukertort', 'افتتاح زوكرتورت'],
}
const WORDS: [RegExp, string, string][] = [
  [/^(.+) Variation$/, 'variante $1', 'تفريعة $1'],
  [/^(.+) Attack$/, 'attaque $1', 'هجوم $1'],
  [/^(.+) Defense$/, 'défense $1', 'دفاع $1'],
  [/^(.+) Gambit$/, 'gambit $1', 'غامبيت $1'],
  [/^(.+) System$/, 'système $1', 'نظام $1'],
  [/^(.+) Line$/, 'ligne $1', 'خط $1'],
]

function part(text: string, column: 0 | 1): string {
  for (const [pattern, fr, ar] of WORDS) {
    if (pattern.test(text)) return text.replace(pattern, column ? ar : fr)
  }
  return text
}

/** Localised form of names such as `Sicilian Defense: Najdorf Variation`. */
export function openingName(name: string): string {
  if (locale.value === 'en' || !name) return name
  const column = locale.value === 'fr' ? 0 : 1
  const [family = '', ...rest] = name.split(': ')
  const head = FAMILIES[family]?.[column] ?? part(family, column)
  if (!rest.length) return head
  const tail = rest.join(': ').split(', ').map((p) => part(p, column)).join(column ? '، ' : ', ')
  return `${head}${column ? ': ' : ' : '}${tail}`
}
