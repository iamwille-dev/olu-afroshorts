import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Pack } from './packs'

export type Body = Record<string, unknown>
type User = { id: string; role: 'editor' | 'reviewer' | 'admin' }
type Content = Omit<Pack, 'id' | 'lines' | 'language' | 'languageName'> & {
  lines: Omit<Pack['lines'][number], 'id'>[]
}
type Script = Content & {
  id: string
  language?: string
  languageName?: string
  sourceId?: string
  version: number
  updatedAt: string
  status: 'draft' | 'submitted' | 'changes' | 'approved' | 'published'
  feedback: string | null
}

function text(value: unknown, field: string, limit: number, required: boolean) {
  if (value === undefined && !required) return ''
  if (
    typeof value !== 'string' ||
    value.length > limit ||
    value.includes('\u0000') ||
    (required && !value.trim())
  )
    throw new BadRequestException(
      `Check ${field} (maximum ${limit} characters)`,
    )
  return value
}

function content(body: Body, required = false, language?: string): Content {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BadRequestException('Expected a script')
  const { title, role, description, rateKobo = 0, lines = [] } = body
  if (
    typeof rateKobo !== 'number' ||
    !Number.isInteger(rateKobo) ||
    rateKobo < 0 ||
    rateKobo > 100000000
  )
    throw new BadRequestException('Invalid rate')
  if (!Array.isArray(lines) || lines.length > 50 || (required && !lines.length))
    throw new BadRequestException('Use 1 to 50 lines')
  return {
    title: text(title, 'title', 100, required),
    role: text(role, 'role', 60, required),
    description: text(description, 'description', 500, required),
    rateKobo,
    lines: lines.map((line, i) => {
      if (!line || typeof line !== 'object' || Array.isArray(line))
        throw new BadRequestException('Invalid line')
      return {
        en: text(line.en, `English line ${i + 1}`, 300, required),
        ...(language
          ? {
              translation: text(
                line.translation,
                `translation for line ${i + 1}`,
                300,
                required,
              ),
            }
          : { ig: text(line.ig, `Igbo line ${i + 1}`, 300, required) }),
        direction: text(
          line.direction,
          `direction for line ${i + 1}`,
          300,
          required,
        ),
      }
    }),
  }
}

const stale = () =>
  new ConflictException('This audition changed. Refresh before continuing.')

// Each action appends the entire approved or edited snapshot. The composite
// key rejects concurrent transitions based on the same expected version.
export class ScriptStore {
  constructor(private db: DatabaseSync) {
    db.exec(`
 CREATE TABLE IF NOT EXISTS script_versions(
 id TEXT NOT NULL, version INTEGER NOT NULL, author TEXT NOT NULL,
 actor TEXT NOT NULL, action TEXT NOT NULL, snapshot TEXT NOT NULL,
 PRIMARY KEY(id,version)
 );
 CREATE UNIQUE INDEX IF NOT EXISTS script_translations ON script_versions(
   json_extract(snapshot, '$.sourceId'), json_extract(snapshot, '$.language')
 ) WHERE version = 1 AND action = 'clone';
 CREATE VIEW IF NOT EXISTS current_scripts AS
 SELECT s.* FROM script_versions s
 WHERE s.version=(SELECT MAX(version) FROM script_versions WHERE id=s.id);
 `)
  }
  list(user: User) {
    const scope =
      user.role === 'admin'
        ? '1'
        : user.role === 'editor'
          ? 'author=?'
          : "author<>? AND json_extract(snapshot,'$.status') IN ('submitted','approved','published')"
    const rows = this.db
      .prepare(
        `SELECT snapshot FROM current_scripts WHERE ${scope} ORDER BY json_extract(snapshot,'$.updatedAt') DESC`,
      )
      .all(...(user.role === 'admin' ? [] : [user.id]))
    return {
      role: user.role,
      scripts: rows.map((r) => JSON.parse(String(r.snapshot)) as Script),
    }
  }
  published(id?: string): Pack[] {
    const rows = this.db
      .prepare(
        "SELECT snapshot FROM script_versions WHERE action='publish' AND (? IS NULL OR id=?) ORDER BY rowid DESC",
      )
      .all(id ?? null, id ?? null)
    return rows.map((row) => {
      const {
        id,
        title,
        role,
        description,
        rateKobo,
        lines,
        language,
        languageName,
      } = JSON.parse(String(row.snapshot)) as Script
      return {
        id,
        title,
        role,
        description,
        rateKobo,
        ...(language && { language, languageName }),
        lines: lines.map((line, i) => ({
          ...line,
          id: String(i + 1),
        })),
      }
    })
  }
  private append(
    script: Script,
    author: string,
    actor: string,
    action: string,
  ) {
    const insert = this.db.prepare(
      'INSERT INTO script_versions VALUES (?,?,?,?,?,?) ON CONFLICT(id,version) DO NOTHING',
    )
    if (
      !insert.run(
        script.id,
        script.version,
        author,
        actor,
        action,
        JSON.stringify(script),
      ).changes
    )
      throw stale()
    return script
  }
  create(user: User, body: Body) {
    if (user.role === 'reviewer') throw new ForbiddenException()
    return this.append(
      {
        ...content(body),
        id: randomUUID(),
        version: 1,
        updatedAt: new Date().toISOString(),
        status: 'draft',
        feedback: null,
      },
      user.id,
      user.id,
      'create',
    )
  }
  cloneLanguage(user: User, body: Body) {
    if (user.role === 'reviewer') throw new ForbiddenException()
    const code = text(body?.language, 'language code', 3, true)
    if (!/^[a-z]{2,3}$/i.test(code))
      throw new BadRequestException('Enter a two or three letter language code')
    const language = new Intl.Locale(code).language
    const names = new Intl.DisplayNames('en', {
      type: 'language',
      fallback: 'none',
    })
    if (
      !language ||
      !names.of(language) ||
      ['mul', 'zxx', 'mis', 'und'].includes(language)
    )
      throw new BadRequestException(
        'Unrecognized language code. Try a code such as yo or fr.',
      )
    if (language === 'ig' || language === 'en')
      throw new BadRequestException(
        'Choose a language other than Igbo or English',
      )

    // Serialize the check and inserts so retries can only add missing drafts.
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const sources = this.db
        .prepare(
          `
        SELECT author, snapshot FROM current_scripts s
        WHERE (? = 'admin' OR author = ?)
          AND json_extract(snapshot, '$.sourceId') IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM script_versions c WHERE c.version = 1 AND c.action = 'clone'
              AND json_extract(c.snapshot, '$.sourceId') = s.id
              AND json_extract(c.snapshot, '$.language') = ?
          )
      `,
        )
        .all(user.role, user.id, language)
      const drafts = sources.map((row) => {
        const source = JSON.parse(String(row.snapshot)) as Script
        return this.append(
          {
            id: randomUUID(),
            sourceId: source.id,
            language,
            title: source.title,
            description: source.description,
            role: source.role,
            rateKobo: source.rateKobo,
            lines: source.lines.map(({ en, direction }) => ({
              en,
              direction,
              translation: '',
            })),
            version: 1,
            updatedAt: new Date().toISOString(),
            status: 'draft',
            feedback: null,
          },
          String(row.author),
          user.id,
          'clone',
        )
      })
      this.db.exec('COMMIT')
      return { language, drafts }
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
  update(user: User, id: string, body: Body, action = 'save') {
    const review = action === 'approve' || action === 'return'
    if (user.role !== 'admin' && review !== (user.role === 'reviewer'))
      throw new ForbiddenException()
    const row = this.db
      .prepare('SELECT author,snapshot FROM current_scripts WHERE id=?')
      .get(id)
    if (!row) throw new NotFoundException()
    const author = String(row.author)
    if (
      user.role !== 'admin' &&
      (review ? author === user.id : author !== user.id)
    )
      throw new ForbiddenException()
    const current = JSON.parse(String(row.snapshot)) as Script
    if (current.version !== body?.version) throw stale()
    const next: Script = {
      ...current,
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
    }
    switch (action) {
      case 'save':
      case 'submit':
        if (current.status !== 'draft' && current.status !== 'changes')
          throw stale()
        if (action === 'save')
          Object.assign(
            next,
            content({ ...current, ...body }, false, current.language),
          )
        else {
          content(current, true, current.language)
          next.status = 'submitted'
          next.feedback = null
        }
        break
      case 'approve':
      case 'return':
        if (current.status !== 'submitted') throw stale()
        next.status = 'approved'
        if (action === 'return') {
          next.status = 'changes'
          next.feedback = text(body.feedback, 'feedback', 1000, true)
        }
        break
      case 'publish':
        if (current.status !== 'approved') throw stale()
        if (current.language)
          next.languageName = new Intl.DisplayNames('en', {
            type: 'language',
          }).of(current.language)
        next.status = 'published'
        break
      default:
        throw new NotFoundException()
    }
    return this.append(next, author, user.id, action)
  }
}
