import { Readable } from 'node:stream'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync } from 'node:fs'

export type Recording = { receiptId: string; bytes: number; sha256: string }

export function openStorage() {
  const path = process.env.OLU_R2_CONFIG_FILE
  if (!path) {
    if (process.env.NODE_ENV === 'production')
      throw new Error('OLU_R2_CONFIG_FILE is required')
    return
  }
  let config
  try {
    config = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    throw new Error('Unreadable R2 configuration')
  }
  const { accountId, bucket, accessKeyId, secretAccessKey } = config ?? {}
  if (
    !/^[a-f0-9]{32}$/.test(accountId) ||
    typeof bucket !== 'string' ||
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
    typeof accessKeyId !== 'string' ||
    !accessKeyId.trim() ||
    typeof secretAccessKey !== 'string' ||
    !secretAccessKey.trim()
  )
    throw new Error('Invalid R2 configuration')
  return new Originals(
    bucket,
    new S3Client({
      endpoint: 'https://' + accountId + '.r2.cloudflarestorage.com',
      region: 'auto',
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      requestHandler: { connectionTimeout: 8000, socketTimeout: 60000 },
    }),
  )
}

export class Originals {
  constructor(
    private readonly bucket: string,
    private readonly client: S3Client,
  ) {}

  close() {
    this.client.destroy()
  }

  private target(r: Recording) {
    if (!/^[0-9a-f-]{36}$/.test(r.receiptId))
      throw new Error('Invalid receipt ID')
    return { Bucket: this.bucket, Key: 'originals/' + r.receiptId }
  }

  uri(r: Recording) {
    return 'r2://' + this.bucket + '/' + this.target(r).Key
  }

  async read(r: Recording, start: number, end: number, signal: AbortSignal) {
    const { Body, ContentLength, ContentRange } = await this.client.send(
      new GetObjectCommand({
        ...this.target(r),
        Range: 'bytes=' + start + '-' + end,
      }),
      { abortSignal: signal },
    )
    if (!(Body instanceof Readable)) throw new Error('Missing R2 object')
    if (
      ContentLength !== end - start + 1 ||
      (ContentRange &&
        ContentRange !== 'bytes ' + start + '-' + end + '/' + r.bytes)
    ) {
      Body.destroy()
      throw new Error('Invalid R2 range')
    }
    return Body
  }

  async verify(r: Recording) {
    const { Body } = await this.client.send(
      new GetObjectCommand(this.target(r)),
      { abortSignal: AbortSignal.timeout(120000) },
    )
    if (!(Body instanceof Readable)) throw new Error('Missing R2 object')
    const hash = createHash('sha256')
    let length = 0
    for await (const chunk of Body) {
      hash.update(chunk)
      length += chunk.length
    }
    if (length !== r.bytes || hash.digest('hex') !== r.sha256)
      throw new Error('R2 verification failed')
  }

  async put(path: string, r: Recording) {
    const stream = createReadStream(path)
    try {
      await this.client.send(
        new PutObjectCommand({
          ...this.target(r),
          Body: stream,
          ContentLength: r.bytes,
          ContentType: 'application/octet-stream',
          Metadata: { sha256: r.sha256 },
          IfNoneMatch: '*',
        }),
        { abortSignal: AbortSignal.timeout(120000) },
      )
    } catch (error) {
      // A migration interrupted after PUT can safely resume after readback.
      if (
        (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
          ?.httpStatusCode !== 412
      )
        throw error
    } finally {
      stream.destroy()
    }
    await this.verify(r)
  }

  async discard(r: Recording) {
    await this.client.send(new DeleteObjectCommand(this.target(r)), {
      abortSignal: AbortSignal.timeout(15000),
    })
  }
}
