import type { Localized } from '@/i18n'

/** Mirrors `STAGES` in crates/firzan-core/src/plan.rs. */
export const STAGES: { id: string; from: number; name: Localized; goal: Localized }[] = [
  {
    id: 'foundations', from: 0,
    name: { en: 'Foundations', fr: 'Fondations', ar: 'الأساسيات' },
    goal: { en: 'Know the rules and play a full game with confidence.', fr: 'Connaître les règles et jouer une partie complète avec assurance.', ar: 'أن تعرف القواعد وتلعب مباراة كاملة بثقة.' },
  },
  {
    id: 'beginner', from: 600,
    name: { en: 'Beginner', fr: 'Débutant', ar: 'مبتدئ' },
    goal: { en: 'Stop giving pieces away, spot simple tactics and mate with the heavy pieces.', fr: 'Ne plus donner ses pièces, voir les tactiques simples et mater avec les pièces lourdes.', ar: 'أن تتوقف عن إهداء القطع، وترى التكتيكات البسيطة، وتنهي بالقطع الثقيلة.' },
  },
  {
    id: 'improver', from: 1000,
    name: { en: 'Improver', fr: 'Intermédiaire', ar: 'متقدّم ناشئ' },
    goal: { en: 'Combine tactics, open sensibly and win basic pawn endings.', fr: 'Combiner les tactiques, bien débuter et gagner les finales de pions simples.', ar: 'أن تدمج التكتيكات، وتفتتح بحكمة، وتكسب نهايات البيادق الأساسية.' },
  },
  {
    id: 'club', from: 1400,
    name: { en: 'Club player', fr: 'Joueur de club', ar: 'لاعب نادٍ' },
    goal: { en: 'Make a plan, calculate three moves deep and hold rook endings.', fr: 'Faire un plan, calculer à trois coups et tenir les finales de tours.', ar: 'أن تضع خطة، وتحسب ثلاث نقلات، وتصمد في نهايات الرخ.' },
  },
  {
    id: 'advanced', from: 1800,
    name: { en: 'Advanced', fr: 'Avancé', ar: 'متقدّم' },
    goal: { en: 'Understand pawn structures, prophylaxis and exchange sacrifices.', fr: 'Comprendre les structures, la prophylaxie et les sacrifices de qualité.', ar: 'أن تفهم بُنى البيادق والوقاية وتضحية الجودة.' },
  },
  {
    id: 'expert', from: 2100,
    name: { en: 'Expert', fr: 'Expert', ar: 'خبير' },
    goal: { en: 'Convert small advantages and defend worse positions.', fr: 'Convertir de petits avantages et défendre des positions inférieures.', ar: 'أن تحوّل الأفضلية الصغيرة إلى فوز وتدافع عن الوضعيات الصعبة.' },
  },
  {
    id: 'master', from: 2350,
    name: { en: 'Master', fr: 'Maître', ar: 'أستاذ' },
    goal: { en: 'Prepare like a professional and play at your best when it matters.', fr: 'Se préparer comme un professionnel et jouer à son meilleur au moment décisif.', ar: 'أن تستعد كالمحترفين وتلعب بأفضل ما لديك في اللحظات الحاسمة.' },
  },
]
