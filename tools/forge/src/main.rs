//! Command-line builder for the data that ships with Firzan.
//! See `tools/forge/README.md` for the full recipe.

mod games;
mod lc0;
mod puzzles;

use std::{env, fs, process::exit};

fn read(path: &str) -> String {
    fs::read_to_string(path).unwrap_or_else(|e| fail(&format!("{path}: {e}")))
}

fn read_bytes(path: &str) -> Vec<u8> {
    fs::read(path).unwrap_or_else(|e| fail(&format!("{path}: {e}")))
}

fn write(path: &str, bytes: &[u8]) {
    if let Some(dir) = std::path::Path::new(path).parent() {
        fs::create_dir_all(dir).unwrap_or_else(|e| fail(&format!("{}: {e}", dir.display())));
    }
    fs::write(path, bytes).unwrap_or_else(|e| fail(&format!("{path}: {e}")));
    println!("{path}: {:.0} KB", bytes.len() as f64 / 1024.0);
}

fn fail(message: &str) -> ! {
    eprintln!("forge: {message}");
    exit(1)
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args.as_slice() {
        ["maia", input, rating, output] => {
            let net = lc0::read(&read_bytes(input), rating.parse().expect("rating"))
                .unwrap_or_else(|e| fail(&e.to_string()));
            write(output, &firzan_maia::format::encode(&net));
        }
        ["maia-check", games, limit, nets @ ..] => {
            let nets: Vec<_> = nets
                .iter()
                .map(|p| firzan_maia::format::decode(&read_bytes(p)).unwrap_or_else(|| fail(p)))
                .collect();
            games::check_maia(&read(games), &nets, limit.parse().expect("limit"));
        }
        ["book", games, plies, min_games, output] => write(
            output,
            &games::book(
                &read(games),
                plies.parse().expect("plies"),
                min_games.parse().expect("min games"),
                12,
            ),
        ),
        ["calibrate", games] => games::calibrate(&read(games)),
        ["puzzles", input, outdir] => {
            for (name, bytes) in puzzles::shards(&read(input)) {
                write(&format!("{outdir}/{name}"), &bytes);
            }
        }
        ["openings", output, inputs @ ..] => {
            let text: String = inputs.iter().map(|p| read(p)).collect();
            write(output, puzzles::openings(&text).as_bytes());
        }
        _ => fail("unknown command; see tools/forge/README.md"),
    }
}
