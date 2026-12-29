#![windows_subsystem = "windows"]
//! 独立的 Windows 音频会话。仅从父进程的匿名管道接收 48 kHz 双声道浮点 PCM。
//! 不接收网址、文件、凭据或脚本。父进程关闭后管道 EOF 会让进程自动退出。
mod capture;
use cpal::{
    traits::{DeviceTrait, HostTrait, StreamTrait},
    FromSample, SizedSample,
};
use serde_json::json;
use std::{
    collections::VecDeque,
    io::{self, Read, Write},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex,
    },
};
type Frames = Arc<Mutex<VecDeque<[f32; 2]>>>;
const BLOCK: usize = 1024;
fn stream<T: SizedSample + FromSample<f32>>(
    device: &cpal::Device,
    config: &cpal::StreamConfig,
    frames: Frames,
    rendered: Arc<AtomicU64>,
) -> Result<cpal::Stream, cpal::BuildStreamError> {
    let channels = config.channels as usize;
    let step = 48000.0 / config.sample_rate.0 as f64;
    let mut phase = 0.0;
    let mut waiting = true;
    // 回调保留独立余量。写入线程短暂持锁时，继续消费已经取出的样本。
    let mut data = VecDeque::<[f32; 2]>::with_capacity(BLOCK * 12);
    let silent = std::env::var("MINT_TEST").as_deref() == Ok("1");
    device.build_output_stream(
        config,
        move |buf: &mut [T], _| {
            buf.fill(T::from_sample(0.0));
            if let Ok(mut incoming) = frames.try_lock() {
                let n = incoming.len().min(data.capacity() - data.len());
                data.extend(incoming.drain(..n));
            }
            if waiting && data.len() < BLOCK * 4 {
                capture::PEAK.store(0, Ordering::Relaxed);
                return;
            }
            waiting = false;
            let mut count = 0;
            let mut peak = 0.0f32;
            for out in buf.chunks_exact_mut(channels) {
                if data.len() < 2 {
                    waiting = true;
                    phase = 0.;
                    break;
                }
                let (a, b) = (data[0], data[1]);
                let left = a[0] + (b[0] - a[0]) * phase as f32;
                let right = a[1] + (b[1] - a[1]) * phase as f32;
                peak = peak.max(left.abs()).max(right.abs());
                if left.abs() + right.abs() > 0.00001 {
                    count += 1;
                }
                if !silent {
                    out[0] = T::from_sample(if channels == 1 {
                        (left + right) * 0.5
                    } else {
                        left
                    });
                    if channels > 1 {
                        out[1] = T::from_sample(right);
                    }
                }
                phase += step;
                while phase >= 1.0 {
                    data.pop_front();
                    phase -= 1.0;
                }
            }
            capture::PEAK.store((peak.sqrt() * 100.) as u32, Ordering::Relaxed);
            rendered.fetch_add(count, Ordering::Relaxed);
        },
        |_| std::process::exit(4),
        None,
    )
}
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let host = cpal::default_host();
    let mut args = std::env::args().skip(1);
    let mode = args.next().unwrap_or_default();
    if mode == "--list" {
        let list: Vec<String> = host
            .output_devices()?
            .filter_map(|d| d.name().ok())
            .collect();
        println!("{}", json!(list));
        return Ok(());
    }
    if mode != "--output" {
        return Ok(());
    }
    let name = args.next().unwrap_or_default();
    let device = if name.is_empty() {
        host.default_output_device()
    } else {
        host.output_devices()?
            .find(|d| d.name().ok().as_ref() == Some(&name))
    }
    .ok_or("未找到音频设备")?;
    let cfg = device.default_output_config()?;
    let frames: Frames = Arc::new(Mutex::new(VecDeque::with_capacity(BLOCK * 10)));
    let rendered = Arc::new(AtomicU64::new(0));
    let config = cfg.config();
    macro_rules! build {
        ($t:ty) => {
            stream::<$t>(&device, &config, frames.clone(), rendered.clone())?
        };
    }
    let output = match cfg.sample_format() {
        cpal::SampleFormat::F32 => build!(f32),
        cpal::SampleFormat::I16 => build!(i16),
        cpal::SampleFormat::I32 => build!(i32),
        cpal::SampleFormat::U16 => build!(u16),
        cpal::SampleFormat::F64 => build!(f64),
        _ => return Err("不支持当前采样格式".into()),
    };
    output.play()?;
    let name = device.name()?;
    let named = capture::label_session();
    let hwnd = capture::open(
        format!("{}  ·  {} Hz", name, config.sample_rate.0),
        args.next().as_deref() != Some("--hidden"),
    );
    println!(
        "{}",
        json!({"pid":std::process::id(),"device":name,"rate":config.sample_rate.0,"channels":config.channels,"hwnd":hwnd,"named":named})
    );
    io::stdout().flush()?;
    let mut block = [0u8; BLOCK * 8];
    let mut input = io::stdin().lock();
    let mut packets = 0;
    while input.read_exact(&mut block).is_ok() {
        let mut packet = [[0f32; 2]; BLOCK];
        for (out, frame) in packet.iter_mut().zip(block.chunks_exact(8)) {
            let sample = |x: &[u8]| {
                let v = f32::from_le_bytes(x.try_into().unwrap());
                if v.is_finite() {
                    v.clamp(-1., 1.)
                } else {
                    0.
                }
            };
            *out = [sample(&frame[..4]), sample(&frame[4..])];
        }
        let mut q = frames.lock().unwrap();
        let excess = (q.len() + BLOCK).saturating_sub(BLOCK * 10);
        q.drain(..excess);
        q.extend(packet);
        drop(q);
        packets += 1;
        if packets % 16 == 0 {
            println!("{}", rendered.load(Ordering::Relaxed));
            io::stdout().flush()?;
        }
    }
    Ok(())
}
