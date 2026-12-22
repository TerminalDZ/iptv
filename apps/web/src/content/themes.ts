import { locale, LOCALES, type Triple } from '@/i18n'

type Entry = { name: Triple; about: Triple }

/** Puzzle themes in teaching order, grouped for the theme page. */
export const THEME_GROUPS: { id: 'motifs' | 'mates' | 'matePatterns' | 'ideas' | 'endings' | 'phases'; themes: Record<string, Entry> }[] = [
  {
    id: 'motifs',
    themes: {
      hangingPiece: { name: ['Hanging piece', 'Pièce en prise', 'قطعة بلا حماية'], about: ['Take what nobody defends.', 'Prenez ce que personne ne défend.', 'خذ ما لا يحميه أحد.'] },
      fork: { name: ['Fork', 'Fourchette', 'الشوكة'], about: ['One piece attacks two targets.', 'Une pièce attaque deux cibles.', 'قطعة واحدة تهاجم هدفين.'] },
      pin: { name: ['Pin', 'Clouage', 'التسمير'], about: ['A piece cannot move without exposing a bigger one.', 'Une pièce ne peut bouger sans en exposer une plus forte.', 'قطعة لا تتحرك دون كشف قطعة أثمن.'] },
      skewer: { name: ['Skewer', 'Enfilade', 'السفّود'], about: ['The bigger piece moves, the one behind falls.', 'La grosse pièce bouge, celle de derrière tombe.', 'تبتعد القطعة الأثمن فتسقط التي خلفها.'] },
      discoveredAttack: { name: ['Discovered attack', 'Attaque à la découverte', 'الهجوم بالكشف'], about: ['A piece moves away and unmasks another.', 'Une pièce s’écarte et en démasque une autre.', 'تتحرك قطعة فتكشف هجوم قطعة خلفها.'] },
      discoveredCheck: { name: ['Discovered check', 'Échec à la découverte', 'الكش بالكشف'], about: ['The unmasked piece gives check.', 'La pièce démasquée donne échec.', 'القطعة المكشوفة تعطي كشًا.'] },
      doubleCheck: { name: ['Double check', 'Échec double', 'الكش المزدوج'], about: ['Two pieces give check: the king must move.', 'Deux pièces donnent échec : le roi doit bouger.', 'قطعتان تعطيان كشًا: على الملك أن يتحرك.'] },
      trappedPiece: { name: ['Trapped piece', 'Pièce enfermée', 'قطعة محاصرة'], about: ['The target has no safe square.', "La cible n'a plus de case sûre.", 'الهدف لم يبق له مربع آمن.'] },
      capturingDefender: { name: ['Remove the defender', 'Élimination du défenseur', 'إزالة المدافع'], about: ['Capture the piece that holds the position together.', 'Capturez la pièce qui tient la position.', 'خذ القطعة التي تسند الوضعية.'] },
      deflection: { name: ['Deflection', 'Déviation', 'الإبعاد'], about: ['Force a defender away from its duty.', 'Écartez un défenseur de sa tâche.', 'أجبر المدافع على ترك واجبه.'] },
      attraction: { name: ['Attraction', 'Attraction', 'الاستدراج'], about: ['Drag a piece, often the king, to a bad square.', 'Attirez une pièce, souvent le roi, sur une mauvaise case.', 'اجذب قطعة، غالبًا الملك، إلى مربع سيئ.'] },
      interference: { name: ['Interference', 'Interception', 'الاعتراض'], about: ['Cut the line between two enemy pieces.', 'Coupez la ligne entre deux pièces adverses.', 'اقطع الخط بين قطعتين للخصم.'] },
      intermezzo: { name: ['In-between move', 'Coup intermédiaire', 'النقلة البينية'], about: ['Before the expected move, a stronger threat.', 'Avant le coup attendu, une menace plus forte.', 'قبل النقلة المتوقعة، تهديد أقوى.'] },
      clearance: { name: ['Clearance', 'Dégagement', 'الإخلاء'], about: ['Vacate a square or line for another piece.', 'Libérez une case ou une ligne pour une autre pièce.', 'أخلِ مربعًا أو خطًا لقطعة أخرى.'] },
      xRayAttack: { name: ['X-ray', 'Rayons X', 'الأشعة السينية'], about: ['A piece acts through another one.', "Une pièce agit à travers une autre.", 'قطعة تؤثر عبر قطعة أخرى.'] },
    },
  },
  {
    id: 'mates',
    themes: {
      mateIn1: { name: ['Mate in 1', 'Mat en 1', 'مات في 1'], about: ['One move ends the game.', 'Un coup termine la partie.', 'نقلة واحدة تنهي المباراة.'] },
      mateIn2: { name: ['Mate in 2', 'Mat en 2', 'مات في 2'], about: ['Every reply runs into mate.', 'Toute réponse mène au mat.', 'كل رد يؤدي إلى المات.'] },
      mateIn3: { name: ['Mate in 3', 'Mat en 3', 'مات في 3'], about: ['Calculate forcing moves to the end.', 'Calculez les coups forcés jusqu’au bout.', 'احسب النقلات الإجبارية حتى النهاية.'] },
      mateIn4: { name: ['Mate in 4', 'Mat en 4', 'مات في 4'], about: ['A longer hunt for the king.', 'Une chasse au roi plus longue.', 'مطاردة أطول للملك.'] },
      mateIn5: { name: ['Mate in 5 or more', 'Mat en 5 ou plus', 'مات في 5 أو أكثر'], about: ['Deep calculation.', 'Calcul profond.', 'حساب عميق.'] },
    },
  },
  {
    id: 'matePatterns',
    themes: {
      backRankMate: { name: ['Back-rank mate', 'Mat du couloir', 'مات الصف الأخير'], about: ['The king is locked in by its own pawns.', 'Le roi est enfermé par ses pions.', 'الملك محبوس خلف بيادقه.'] },
      smotheredMate: { name: ['Smothered mate', "Mat à l'étouffée", 'المات المخنوق'], about: ['A knight mates a king with no room.', "Un cavalier mate un roi sans espace.", 'حصان يميت ملكًا لا متنفس له.'] },
      anastasiaMate: { name: ["Anastasia's mate", "Mat d'Anastasie", 'مات أناستاسيا'], about: ['Knight and rook on the edge file.', 'Cavalier et tour sur la colonne du bord.', 'حصان ورخ على عمود الحافة.'] },
      arabianMate: { name: ['Arabian mate', 'Mat arabe', 'المات العربي'], about: ['Knight and rook in the corner, known since shatranj.', 'Cavalier et tour dans le coin, connu depuis le chatrandj.', 'حصان ورخ في الزاوية، معروف منذ الشطرنج القديم.'] },
      bodenMate: { name: ["Boden's mate", 'Mat de Boden', 'مات بودن'], about: ['Two bishops on crossing diagonals.', 'Deux fous sur des diagonales croisées.', 'فيلان على قطرين متقاطعين.'] },
      doubleBishopMate: { name: ['Two-bishop mate', 'Mat des deux fous', 'مات الفيلين'], about: ['Two bishops on neighbouring diagonals.', 'Deux fous sur des diagonales voisines.', 'فيلان على قطرين متجاورين.'] },
      dovetailMate: { name: ["Dovetail mate", "Mat de Cozio", 'مات ذيل الحمامة'], about: ['A queen beside the king, its own pieces in the way.', 'Une dame à côté du roi, gêné par ses pièces.', 'وزير بجوار ملك تعيقه قطعه.'] },
      swallowstailMate: { name: ["Swallow's tail mate", "Mat en queue d'aronde", 'مات ذيل السنونو'], about: ['A protected queen in front of the king.', 'Une dame protégée face au roi.', 'وزير محمي أمام الملك.'] },
      hookMate: { name: ['Hook mate', 'Mat du crochet', 'مات الخطاف'], about: ['Rook, knight and pawn work as a chain.', 'Tour, cavalier et pion forment une chaîne.', 'رخ وحصان وبيدق في سلسلة.'] },
      operaMate: { name: ['Opera mate', "Mat de l'Opéra", 'مات الأوبرا'], about: ['Rook on the last rank, bishop behind it.', 'Tour sur la dernière rangée, soutenue par un fou.', 'رخ على الصف الأخير يسنده فيل.'] },
      pillsburysMate: { name: ["Pillsbury's mate", 'Mat de Pillsbury', 'مات بيلزبري'], about: ['Rook on the open g-file, bishop on the diagonal.', 'Tour sur la colonne g, fou sur la diagonale.', 'رخ على العمود g وفيل على القطر.'] },
      morphysMate: { name: ["Morphy's mate", 'Mat de Morphy', 'مات مورفي'], about: ['The bishop mates, the rook takes the exits.', 'Le fou mate, la tour prend les sorties.', 'الفيل يميت والرخ يسد المخارج.'] },
      epauletteMate: { name: ['Epaulette mate', 'Mat des épaulettes', 'مات الكتفين'], about: ['The king stands between its own rooks.', 'Le roi est coincé entre ses tours.', 'الملك محشور بين رخيه.'] },
      blindSwineMate: { name: ['Blind swine mate', 'Mat des cochons aveugles', 'مات الرخين على السابع'], about: ['Two rooks on the seventh rank.', 'Deux tours sur la septième rangée.', 'رخان على الصف السابع.'] },
      cornerMate: { name: ['Corner mate', 'Mat du coin', 'مات الزاوية'], about: ['Rook and minor piece trap the king in the corner.', 'Tour et pièce mineure enferment le roi dans le coin.', 'رخ وقطعة صغيرة يحبسان الملك في الزاوية.'] },
      killBoxMate: { name: ['Kill box mate', 'Mat de la boîte', 'مات الصندوق'], about: ['Queen and rook box the king in.', 'Dame et tour enferment le roi dans une boîte.', 'وزير ورخ يحبسان الملك في صندوق.'] },
      triangleMate: { name: ['Triangle mate', 'Mat du triangle', 'مات المثلث'], about: ['Queen and rook form a triangle with the king.', 'Dame et tour forment un triangle avec le roi.', 'وزير ورخ يشكلان مثلثًا مع الملك.'] },
      vukovicMate: { name: ['Vuković mate', 'Mat de Vuković', 'مات فوكوفيتش'], about: ['Protected rook, knight covering the flight squares.', 'Tour protégée, cavalier contrôlant les fuites.', 'رخ محمي وحصان يغطي مربعات الهرب.'] },
      balestraMate: { name: ['Balestra mate', 'Mat de l’arbalète', 'مات القوس'], about: ['Bishop mates, queen covers the rest.', 'Le fou mate, la dame couvre le reste.', 'الفيل يميت والوزير يغطي الباقي.'] },
    },
  },
  {
    id: 'ideas',
    themes: {
      sacrifice: { name: ['Sacrifice', 'Sacrifice', 'التضحية'], about: ['Give material to get more back.', 'Donner du matériel pour en obtenir plus.', 'تقديم قطعة لكسب ما هو أكبر.'] },
      kingsideAttack: { name: ['Kingside attack', "Attaque à l'aile roi", 'هجوم على جناح الملك'], about: ['Strike at the castled king.', 'Frappez le roi roqué.', 'اضرب الملك المبيّت.'] },
      queensideAttack: { name: ['Queenside attack', "Attaque à l'aile dame", 'هجوم على جناح الوزير'], about: ['The king castled long.', 'Le roi a fait le grand roque.', 'الملك بيّت تبييتًا طويلًا.'] },
      attackingF2F7: { name: ['Attack on f2 or f7', 'Attaque sur f2 ou f7', 'هجوم على f2 أو f7'], about: ['The weakest squares of the opening.', "Les cases les plus faibles de l'ouverture.", 'أضعف مربعات الافتتاح.'] },
      exposedKing: { name: ['Exposed king', 'Roi exposé', 'ملك مكشوف'], about: ['A king without shelter invites tactics.', "Un roi sans abri appelle la tactique.", 'ملك بلا ساتر يستدعي التكتيك.'] },
      quietMove: { name: ['Quiet move', 'Coup tranquille', 'نقلة هادئة'], about: ['No check, no capture, a deadly threat.', 'Ni échec ni prise, une menace mortelle.', 'لا كش ولا أخذ، بل تهديد قاتل.'] },
      defensiveMove: { name: ['Defensive move', 'Coup défensif', 'نقلة دفاعية'], about: ['The only move that holds.', 'Le seul coup qui tient.', 'النقلة الوحيدة التي تصمد.'] },
      zugzwang: { name: ['Zugzwang', 'Zugzwang', 'زوغزوانغ'], about: ['Any move makes things worse.', 'Tout coup aggrave la situation.', 'أي نقلة تزيد الوضع سوءًا.'] },
      advancedPawn: { name: ['Advanced pawn', 'Pion avancé', 'بيدق متقدم'], about: ['A pawn close to promotion is a weapon.', 'Un pion proche de la promotion est une arme.', 'البيدق القريب من الترقية سلاح.'] },
      promotion: { name: ['Promotion', 'Promotion', 'الترقية'], about: ['Bring the pawn home.', 'Menez le pion à dame.', 'أوصل البيدق إلى الترقية.'] },
      underPromotion: { name: ['Underpromotion', 'Sous-promotion', 'ترقية إلى غير الوزير'], about: ['Sometimes a queen is the wrong piece.', "Parfois, la dame n'est pas la bonne pièce.", 'أحيانًا لا يكون الوزير هو الخيار الصحيح.'] },
      enPassant: { name: ['En passant', 'Prise en passant', 'الأخذ بالتجاوز'], about: ['The rule people forget.', "La règle qu'on oublie.", 'القاعدة التي تُنسى.'] },
      castling: { name: ['Castling', 'Roque', 'التبييت'], about: ['Castling as a tactical blow.', 'Le roque comme coup tactique.', 'التبييت كضربة تكتيكية.'] },
      advantage: { name: ['Gaining an advantage', "Prise d'avantage", 'كسب أفضلية'], about: ['Win something small but lasting.', 'Gagnez un petit avantage durable.', 'اكسب شيئًا صغيرًا لكنه دائم.'] },
      crushing: { name: ['Crushing', 'Coup décisif', 'ضربة حاسمة'], about: ['Punish a serious mistake.', 'Punissez une erreur grave.', 'عاقب خطأً جسيمًا.'] },
    },
  },
  {
    id: 'endings',
    themes: {
      pawnEndgame: { name: ['Pawn endings', 'Finales de pions', 'نهايات البيادق'], about: ['Kings and pawns only.', 'Rois et pions seulement.', 'ملوك وبيادق فقط.'] },
      rookEndgame: { name: ['Rook endings', 'Finales de tours', 'نهايات الرخ'], about: ['The most common endings of all.', 'Les finales les plus fréquentes.', 'أكثر النهايات شيوعًا.'] },
      bishopEndgame: { name: ['Bishop endings', 'Finales de fous', 'نهايات الفيل'], about: ['Bishops and pawns.', 'Fous et pions.', 'أفيال وبيادق.'] },
      knightEndgame: { name: ['Knight endings', 'Finales de cavaliers', 'نهايات الحصان'], about: ['Knights and pawns.', 'Cavaliers et pions.', 'أحصنة وبيادق.'] },
      queenEndgame: { name: ['Queen endings', 'Finales de dames', 'نهايات الوزير'], about: ['Queens and pawns.', 'Dames et pions.', 'وزراء وبيادق.'] },
      queenRookEndgame: { name: ['Queen and rook endings', 'Finales de dames et tours', 'نهايات الوزير والرخ'], about: ['Heavy pieces, exposed kings.', 'Pièces lourdes, rois exposés.', 'قطع ثقيلة وملوك مكشوفة.'] },
    },
  },
  {
    id: 'phases',
    themes: {
      opening: { name: ['Opening', 'Ouverture', 'الافتتاح'], about: ['Traps and blows of the first moves.', 'Pièges et coups des premiers instants.', 'فخاخ وضربات النقلات الأولى.'] },
      middlegame: { name: ['Middlegame', 'Milieu de jeu', 'وسط اللعب'], about: ['All pieces in play.', 'Toutes les pièces en jeu.', 'كل القطع في اللعب.'] },
      endgame: { name: ['Endgame', 'Finale', 'النهاية'], about: ['Few pieces, precise moves.', 'Peu de pièces, des coups précis.', 'قطع قليلة ونقلات دقيقة.'] },
    },
  },
]

const ALL = Object.assign({}, ...THEME_GROUPS.map((g) => g.themes)) as Record<string, Entry>
const say = (triple?: Triple) => triple?.[LOCALES.indexOf(locale.value)] ?? ''
export const themeName = (id: string) => say(ALL[id]?.name)
export const themeAbout = (id: string) => say(ALL[id]?.about)
export const isTheme = (id: string) => id in ALL
