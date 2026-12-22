"""Turns the public Lichess datasets into the flat files that `forge` reads.

Usage: python prepare.py <data dir>   (needs `pip install duckdb`)

The directory must hold the Parquet files of three datasets from
https://huggingface.co/Lichess:
  puzzles/   chess-puzzles, all files                          (CC0)
  masters/   tournament-chess-games, all files                 (CC BY-SA 4.0)
  lichess/a.parquet   one shard of standard-chess-games         (CC0)
"""
import duckdb, os, sys
os.chdir(sys.argv[1])
c=duckdb.connect()
M="read_parquet('masters/*.parquet', union_by_name=true)"
clean=lambda f: f"regexp_replace(regexp_replace({f}, '\\{{[^}}]*\\}}', '', 'g'), '\\s+', ' ', 'g')"
# Opening book of strong players: both sides 2200 or higher.
c.sql(f"""copy (select WhiteElo, BlackElo, Result, coalesce(TimeControl,'-') tc, {clean('movetext')} m from {M}
 where WhiteElo>=2200 and BlackElo>=2200 and Result in ('1-0','0-1','1/2-1/2') and (Variant is null or Variant in ('Standard','standard')) and length(movetext)>60)
 to 'masters.tsv' (delimiter '\t', header false, quote '', escape '')""")
# Opening book of club players.
c.sql(f"""copy (select WhiteElo, BlackElo, Result, TimeControl tc, {clean('movetext')} m from 'lichess/a.parquet'
 where WhiteElo between 1000 and 2000 and BlackElo between 1000 and 2000 and Result in ('1-0','0-1','1/2-1/2') and try_cast(split_part(TimeControl,'+',1) as int)>=180)
 to 'club.tsv' (delimiter '\t', header false, quote '', escape '')""")
# Games with evaluations, to calibrate the performance rating.
c.sql("""copy (select WhiteElo, BlackElo, Result, TimeControl tc, regexp_replace(movetext,'\\s+',' ','g') m from 'lichess/a.parquet' where movetext like '%eval%')
 to 'evals.tsv' (delimiter '\t', header false, quote '', escape '')""")
# Puzzles: well tested, liked, and balanced over rating and theme.
c.sql("""create table p as select PuzzleId id, Rating r, FEN fen, Moves mv, array_to_string(Themes,' ') th, Popularity pop, NbPlays n,
 list_filter(Themes, lambda t: t not in ('short','long','veryLong','oneMove','master','masterVsMaster','superGM','equality','middlegame','endgame','opening','crushing','advantage','mate','collinearMove')) tl
 from 'puzzles/*.parquet' where Popularity>=88 and NbPlays>=300 and RatingDeviation<=90""")
c.sql("""create table band as select *, case when r<800 then 0 when r<1000 then 1 when r<1200 then 2 when r<1400 then 3 when r<1600 then 4 when r<1800 then 5 when r<2000 then 6 when r<2200 then 7 when r<2500 then 8 else 9 end b from p""")
c.sql("""create table pick as
 with t as (select id,b,pop,n,unnest(tl) theme from band),
 r as (select id, row_number() over (partition by b,theme order by pop desc, n desc) k from t),
 themed as (select distinct id from r where k<=170),
 rest as (select id, row_number() over (partition by b order by pop desc, n desc) k from band where id not in (select id from themed))
 select id from themed union select id from rest where k<=4500""")
c.sql("""copy (select id, r, fen, mv, th from band join pick using(id)) to 'puzzles.tsv' (delimiter '\t', header false, quote '', escape '')""")
print(c.sql("select b,count(*) from band join pick using(id) group by 1 order by 1").fetchall())
