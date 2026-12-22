//! The compact weight file: 8-bit weights with one scale per output, which is a
//! quarter of a float and changes predictions by a fraction of a percent.

use crate::{Block, Conv, Dense, FILTERS, Net, PLANES, POLICY_PLANES};

const MAGIC: &[u8; 4] = b"FZM1";

fn put_layer(out: &mut Vec<u8>, weights: &[f32], biases: &[f32]) {
    let per_output = weights.len() / biases.len();
    for (row, bias) in weights.chunks_exact(per_output).zip(biases) {
        let peak = row.iter().fold(0.0f32, |m, w| m.max(w.abs())).max(1e-9);
        let scale = peak / 127.0;
        out.extend(bias.to_le_bytes());
        out.extend(scale.to_le_bytes());
        out.extend(row.iter().map(|w| (w / scale).round() as i8 as u8));
    }
}

pub fn encode(net: &Net) -> Vec<u8> {
    let mut out = MAGIC.to_vec();
    out.extend(net.rating.to_le_bytes());
    out.push(net.blocks.len() as u8);
    out.push((net.blocks[0].squeeze.biases.len()) as u8);
    put_layer(&mut out, &net.input.weights, &net.input.biases);
    for b in &net.blocks {
        put_layer(&mut out, &b.conv1.weights, &b.conv1.biases);
        put_layer(&mut out, &b.conv2.weights, &b.conv2.biases);
        put_layer(&mut out, &b.squeeze.weights, &b.squeeze.biases);
        put_layer(&mut out, &b.excite.weights, &b.excite.biases);
    }
    put_layer(&mut out, &net.policy1.weights, &net.policy1.biases);
    put_layer(&mut out, &net.policy2.weights, &net.policy2.biases);
    out
}

struct Cursor<'a>(&'a [u8]);

impl<'a> Cursor<'a> {
    fn take(&mut self, n: usize) -> Option<&'a [u8]> {
        let (head, tail) = self.0.split_at_checked(n)?;
        self.0 = tail;
        Some(head)
    }

    fn f32(&mut self) -> Option<f32> {
        Some(f32::from_le_bytes(self.take(4)?.try_into().ok()?))
    }

    fn layer(&mut self, outputs: usize, per_output: usize) -> Option<(Vec<f32>, Vec<f32>)> {
        let mut weights = Vec::with_capacity(outputs * per_output);
        let mut biases = Vec::with_capacity(outputs);
        for _ in 0..outputs {
            biases.push(self.f32()?);
            let scale = self.f32()?;
            weights.extend(self.take(per_output)?.iter().map(|b| f32::from(*b as i8) * scale));
        }
        Some((weights, biases))
    }

    fn conv(&mut self, inputs: usize, outputs: usize) -> Option<Conv> {
        let (weights, biases) = self.layer(outputs, inputs * 9)?;
        Some(Conv { inputs, weights, biases })
    }

    fn dense(&mut self, inputs: usize, outputs: usize) -> Option<Dense> {
        let (weights, biases) = self.layer(outputs, inputs)?;
        Some(Dense { weights, biases })
    }
}

pub fn decode(bytes: &[u8]) -> Option<Net> {
    let mut c = Cursor(bytes);
    if c.take(4)? != MAGIC {
        return None;
    }
    let rating = u16::from_le_bytes(c.take(2)?.try_into().ok()?);
    let (blocks, squeeze) = (c.take(1)?[0], usize::from(c.take(1)?[0]));
    let input = c.conv(PLANES, FILTERS)?;
    let blocks = (0..blocks)
        .map(|_| {
            Some(Block {
                conv1: c.conv(FILTERS, FILTERS)?,
                conv2: c.conv(FILTERS, FILTERS)?,
                squeeze: c.dense(FILTERS, squeeze)?,
                excite: c.dense(squeeze, 2 * FILTERS)?,
            })
        })
        .collect::<Option<Vec<_>>>()?;
    let policy1 = c.conv(FILTERS, FILTERS)?;
    let policy2 = c.conv(FILTERS, POLICY_PLANES)?;
    c.0.is_empty().then_some(Net { rating, input, blocks, policy1, policy2 })
}
