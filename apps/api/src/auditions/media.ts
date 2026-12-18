import {
  BadRequestException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'

const probe = promisify(execFile)

export function mediaDirectory() {
  const path = resolve(process.env.DATA_DIR || '.data', 'auditions')
  mkdirSync(path, { recursive: true, mode: 0o700 })
  return path
}

export const maxBytes = { audio: 16 * 1024 ** 2, video: 96 * 1024 ** 2 }

export type Upload = Pick<Express.Multer.File, 'size' | 'path'>

interface Stream {
  codec_type: string
  codec_name: string
  width?: number
  height?: number
  duration?: string
  channels?: number
  sample_rate?: string
}

export async function inspect(file: Upload, mode: 'video' | 'audio') {
  if (file.size > maxBytes[mode]) throw new PayloadTooLargeException()
  if (!file.size) throw new BadRequestException('Empty recording')
  let result: { streams: Stream[]; format: { duration: string } }
  try {
    // Local development intake only. Run untrusted production inspection in an isolated worker.
    const { stdout } = await probe(
      'ffprobe',
      [
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-format_whitelist',
        'mov,wav',
        '-show_entries',
        'stream=codec_type,codec_name,duration,width,height,channels,sample_rate:format=duration',
        '-of',
        'json',
        '-i',
        file.path,
      ],
      { timeout: 8000, maxBuffer: 65536 },
    )
    result = JSON.parse(stdout)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new ServiceUnavailableException('Media inspection unavailable')
    }
    throw new UnprocessableEntityException('Unreadable recording')
  }
  const audio = result.streams.find((s) => s.codec_type === 'audio')
  const video = result.streams.find((s) => s.codec_type === 'video')
  const seconds = Number(result.format.duration)
  // Some Android camera profiles multiplex narrowband AMR into video.
  // Accept only as a low-quality preview, never as a speech master.
  const previewOnly = mode === 'video' && audio?.codec_name === 'amr_nb'
  if (
    !audio ||
    (!previewOnly && !/^(aac|pcm_s16le|pcm_s24le|pcm_f32le)$/.test(audio.codec_name)) ||
    !(seconds >= 0.2 && seconds <= 40) ||
    (mode === 'audio' && video) ||
    (mode === 'video' &&
      (!video ||
        !['h264', 'hevc', 'mpeg4'].includes(video.codec_name) ||
        !(Number(video.height) * Number(video.width) <= 3840 * 2160)))
  ) {
    throw new UnprocessableEntityException(
      'Check recording duration and tracks',
    )
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file.path)) hash.update(chunk)
  return {
    previewOnly,
    sha256: hash.digest('hex'),
    seconds,
    streams: result.streams,
    bytes: file.size,
  }
}
