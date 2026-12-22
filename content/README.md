# Teaching material

Everything the academy teaches lives here as plain text. `npm run content`
checks it and writes the JSON the app loads; `node scripts/verify-content.mjs`
then asks Stockfish whether the solutions are right.

## Files

`lessons/<stage>/<NN>-<id>.txt`: `NN` gives the order inside the stage, `id` is
permanent, because the learner's progress is stored under it. Stages:
`foundations` (0+), `beginner` (600+), `improver` (1000+), `club` (1400+),
`advanced` (1800+), `expert` (2100+), `master` (2350+).

A file is a header followed by `[kind]` blocks. `#` starts a comment line. A line
that starts with two spaces continues the one above. ` // ` starts a new
paragraph.

```
title.en / title.fr / title.ar      up to 46 characters
goal.en  / goal.fr  / goal.ar       what the learner will be able to do, up to 130
skill: tactics                      board_vision tactics checkmates openings strategy endgames time_management conversion
minutes: 7                          honest reading and solving time
```

### Blocks

`fen: start` is the initial position. Boards without both kings are allowed in
`text`, `squares` and `collect`. Every block takes `arrows: g:e2e4 r:d8h4`
(green, red, blue, yellow), `squares: e4 d5` (highlights) and `flip: yes` (seen
from Black's side) where they make sense. In `move` and `play` the learner is
the side to move and the board turns by itself.

```
[text]                  one idea, explained on a position
fen: …
en: … fr: … ar: …       up to 340 characters, better 150 to 250

[move]                  the learner finds the move or the whole line
fen: …
solution: Nf7+ Kg8 Nxd8         learner, reply, learner, …; starts and ends with the learner
alts: Ne6                       other first moves that are just as good
told: yes                       only when the prompt itself names the move, as in "castle now"
en: / fr: / ar:                 the task; do not give the answer away
hint.en: …                      optional
success.en: …                   why it works; the most important text of the step

[quiz]
fen: …                          optional
en: …                           the question
+ right | juste | صحيح
? why it is right | … | …
- wrong | faux | خطأ
? why it is wrong | … | …

[squares]                       the learner taps squares
fen: …
answer: e4 d5                   or `@moves d4`: all squares the piece on d4 can go to
en: …     why.en: …

[collect]                       one lone piece picks up stars; rules lessons only
fen: 8/8/8/8/8/8/8/R7 w - - 0 1
piece: a1
targets: a6 f6 f2
en: …

[demo]                          a line shown move by move
fen: start
en: …                           optional introduction
> e4 e5 | note | note | ملاحظة  the note belongs to the last move of the line
> Nf3 {g:f3e5} | …              arrows go in braces before the first bar
> f6? | …                       mark moves that lose something with ? or ??, good ones with !

[play]                          the learner plays the position out against Stockfish
fen: …
goal: win                       win, draw or mate
en: …                           the plan to follow

[practice]                      puzzles from the library
themes: fork                    Lichess theme names, any of them may match
rating: 900
count: 5
en: …                           optional
```

## Rules

1. **Only true things.** Look at every position with the workbench before writing
   about it, and never describe a threat, a mate length or a verdict you have
   not checked:
   - `node scripts/lab.mjs show "<fen>"`: diagram and best four moves
   - `node scripts/lab.mjs line "<fen or start>" "e4 e5 Nf3"`: plays a line, evaluates every move
   - `node scripts/lab.mjs puzzles fork,pin 900 6`: real game positions with verified solutions
   - `node scripts/lab.mjs opening "e4 c5"`: opening name and what masters play
2. **Learning by doing.** A lesson is 6 to 10 steps, and at least half of them ask
   the learner to do something. Order: a concrete position, the idea in one
   sentence, guided exercises, a harder one, the rule to take along.
3. **One lesson, one idea.** Positions should differ from one another; no
   exercise may repeat a position whose answer was just shown.
4. **Three equal languages.** English, French and Arabic say the same thing, each
   as a native coach would say it, not word for word. French uses *vous*. Arabic
   is clear modern standard Arabic addressed to one learner (أنت), without
   diacritics except where a word would be misread.
5. **Notation** goes in double brackets and always in English letters: `[[Nf3]]`,
   `[[O-O]]`, `[[Rxd8+]]`. The app shows it with figurines or in the reader's
   letters. Bare squares and files (`e4`, `d-file`) are plain text or `**e4**`.
   All three languages must mention the same moves.
6. **Tone**: warm, precise, short sentences, no filler, no exclamation marks except
   for a real achievement, no emoji, no dashes as punctuation. Say what to look
   for next time, not only what happened.

## Arabic chess terms

king الملك, queen الوزير, rook الرخ, bishop الفيل, knight الحصان, pawn البيدق (البيادق),
check كش, checkmate كش ملك or مات, stalemate جمود, draw تعادل, castling التبييت,
move نقلة, capture أخذ, exchange (trade) تبادل, the exchange (rook for minor piece) الجودة,
fork شوكة, pin تسمير, skewer سفّود, discovered attack هجوم بالكشف, double check كش مزدوج,
sacrifice تضحية, deflection إبعاد, attraction استدراج, file عمود, rank صف, diagonal قطر,
square مربع, kingside جناح الملك, queenside جناح الوزير, centre المركز, development إخراج القطع,
open file عمود مفتوح, passed pawn بيدق حر, isolated معزول, doubled مزدوج, backward متخلف,
outpost موقع متقدم, promotion الترقية, en passant الأخذ بالتجاوز, opening افتتاح,
middlegame وسط اللعب, endgame نهاية, opposition التقابل, zugzwang زوغزوانغ,
initiative المبادرة, tempo نقلة or زمن, prophylaxis الوقاية, light/dark squares المربعات الفاتحة/الداكنة.

## French chess terms

roi, dame, tour, fou, cavalier, pion, échec, mat, pat, roque, fourchette, clouage,
enfilade, attaque à la découverte, échec double, qualité, colonne, rangée, diagonale,
aile roi, aile dame, pion passé, pion isolé, pions doublés, pion arriéré, avant-poste,
prise en passant, opposition, développement, coup, trait.

## Checking

```
cargo run --release -p forge -- content content apps/web/public/data/content
node scripts/verify-content.mjs apps/web/public/data/content rook
```

Errors stop the build. Look at every warning: a move that cannot be played in
the positions shown is usually a mistake in the text.
