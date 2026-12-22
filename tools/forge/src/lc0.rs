//! Reads Leela Chess Zero weight files (protobuf, gzipped) without a protobuf
//! dependency: only the handful of fields Maia uses are needed.

use firzan_maia::{Block, Conv, Dense, FILTERS, Net, PLANES};
use std::io::Read;

#[derive(Default, Clone)]
struct Message<'a> {
    fields: Vec<(u32, Value<'a>)>,
}

#[derive(Clone, Copy)]
enum Value<'a> {
    Varint,
    Fixed32(u32),
    Bytes(&'a [u8]),
}

impl<'a> Message<'a> {
    fn parse(mut b: &'a [u8]) -> Self {
        fn varint(b: &mut &[u8]) -> u64 {
            let mut v = 0;
            for shift in (0..70).step_by(7) {
                let byte = b[0];
                *b = &b[1..];
                v |= u64::from(byte & 127) << shift;
                if byte < 128 {
                    break;
                }
            }
            v
        }
        let mut fields = vec![];
        while !b.is_empty() {
            let tag = varint(&mut b);
            let value = match tag & 7 {
                0 => {
                    varint(&mut b);
                    Value::Varint
                }
                1 => {
                    b = &b[8..];
                    continue;
                }
                2 => {
                    let n = varint(&mut b) as usize;
                    let (head, tail) = b.split_at(n);
                    b = tail;
                    Value::Bytes(head)
                }
                5 => {
                    let v = u32::from_le_bytes(b[..4].try_into().unwrap());
                    b = &b[4..];
                    Value::Fixed32(v)
                }
                t => panic!("wire type {t}"),
            };
            fields.push(((tag >> 3) as u32, value));
        }
        Self { fields }
    }

    fn messages(&self, id: u32) -> Vec<Message<'a>> {
        self.fields
            .iter()
            .filter(|(f, _)| *f == id)
            .map(|(_, v)| match v {
                Value::Bytes(b) => Message::parse(b),
                _ => panic!("field {id} is not a message"),
            })
            .collect()
    }

    fn message(&self, id: u32) -> Message<'a> {
        self.messages(id).pop().unwrap_or_default()
    }

    fn float(&self, id: u32) -> f32 {
        self.fields
            .iter()
            .find_map(|(f, v)| match v {
                Value::Fixed32(x) if *f == id => Some(f32::from_bits(*x)),
                _ => None,
            })
            .unwrap_or(0.0)
    }

    /// A `Layer`: 16-bit values spread linearly between a minimum and a maximum.
    fn layer(&self, id: u32) -> Vec<f32> {
        let layer = self.message(id);
        let (min, max) = (layer.float(1), layer.float(2));
        let bytes = layer.fields.iter().find_map(|(f, v)| match v {
            Value::Bytes(b) if *f == 3 => Some(*b),
            _ => None,
        });
        bytes
            .unwrap_or(&[])
            .chunks_exact(2)
            .map(|c| {
                let t = f32::from(u16::from_le_bytes([c[0], c[1]])) / 65535.0;
                min + t * (max - min)
            })
            .collect()
    }

    /// A `ConvBlock` with its batch normalisation folded into the weights, the
    /// way lc0 does it in `network_legacy.cc`.
    fn conv(&self, id: u32, inputs: usize) -> Conv {
        let block = self.message(id);
        let mut weights = block.layer(1);
        let means = block.layer(3);
        let mut biases = block.layer(2);
        if means.is_empty() {
            return Conv { inputs, weights, biases };
        }
        let (variances, mut gammas, betas) = (block.layer(4), block.layer(5), block.layer(6));
        biases.resize(means.len(), 0.0);
        gammas.resize(means.len(), 1.0);
        let per_output = weights.len() / means.len();
        for o in 0..means.len() {
            let gamma = gammas[o] / (variances[o] + 1e-5).sqrt();
            for w in &mut weights[o * per_output..(o + 1) * per_output] {
                *w *= gamma;
            }
            let beta = betas.get(o).copied().unwrap_or(0.0);
            biases[o] = -gamma * (means[o] - biases[o]) + beta;
        }
        Conv { inputs, weights, biases }
    }
}

pub fn read(gz: &[u8], rating: u16) -> std::io::Result<Net> {
    let mut raw = Vec::new();
    flate2::read::GzDecoder::new(gz).read_to_end(&mut raw)?;
    let weights = Message::parse(&raw).message(10);
    let blocks = weights
        .messages(2)
        .iter()
        .map(|r| {
            let se = r.message(3);
            let dense = |w: u32, b: u32| Dense { weights: se.layer(w), biases: se.layer(b) };
            Block {
                conv1: r.conv(1, FILTERS),
                conv2: r.conv(2, FILTERS),
                squeeze: dense(1, 2),
                excite: dense(3, 4),
            }
        })
        .collect();
    Ok(Net {
        rating,
        input: weights.conv(1, PLANES),
        blocks,
        policy1: weights.conv(11, FILTERS),
        policy2: weights.conv(3, FILTERS),
    })
}
