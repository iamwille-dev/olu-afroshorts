import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { mediaDirectory } from './auditions/media'
import { openStorage, type Originals, type Recording } from './auditions/r2'

export async function migrate(db: DatabaseSync, storage: Originals) {
  db.exec('PRAGMA busy_timeout=5000')
  const rows = db
    .prepare(
      'SELECT account,takeId,asset,response FROM receipts ORDER BY rowid',
    )
    .all()
  const update = db.prepare(
    'UPDATE receipts SET asset=? WHERE account=? AND takeId=? AND asset=?',
  )
  let changed = 0
  for (const row of rows) {
    const receipt: Recording = JSON.parse(String(row.response))
    const asset = String(row.asset)
    const uri = storage.uri(receipt)
    if (asset === uri) {
      await storage.verify(receipt)
    } else {
      if (dirname(asset) !== mediaDirectory())
        throw new Error('Unexpected asset location')
      const hash = createHash('sha256')
      let bytes = 0
      for await (const chunk of createReadStream(asset)) {
        hash.update(chunk)
        bytes += chunk.length
      }
      if (bytes !== receipt.bytes || hash.digest('hex') !== receipt.sha256)
        throw new Error('Local asset integrity check failed')
      await storage.put(asset, receipt)
      if (
        !update.run(uri, String(row.account), String(row.takeId), asset).changes
      )
        throw new Error('Asset changed concurrently. Retry migration.')
      changed++
    }
    console.log('Verified', receipt.receiptId, receipt.bytes, receipt.sha256)
  }
  return { verified: rows.length, changed }
}

async function main() {
  const storage = openStorage()
  if (!storage) throw new Error('Set OLU_R2_CONFIG_FILE')
  const db = new DatabaseSync(join(mediaDirectory(), 'auditions.sqlite'))
  try {
    console.log(await migrate(db, storage))
  } finally {
    db.close()
    storage.close()
  }
}

if (require.main === module)
  void main().catch((error) => {
    console.error(
      'Migration stopped',
      error.name,
      error.$metadata?.httpStatusCode ?? '',
      error.message,
    )
    process.exitCode = 1
  })
