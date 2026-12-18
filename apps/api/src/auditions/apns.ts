import { createPrivateKey, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { connect, type ClientHttp2Session } from 'node:http2'

export type Destination = {
  token: string
  environment: 'production' | 'sandbox' | 'fcm'
}
export type Outcome = 'accepted' | 'invalid' | 'retry' | 'failed'
export type Transport = {
  configured(environment: Destination['environment']): boolean
  send(
    device: Destination,
    payload: string,
    collapse: string,
    expires: number,
  ): Promise<Outcome>
  close(): void
}

const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url')

function signer(
  environment: Destination['environment'],
  file?: string,
  kid?: string,
) {
  const iss = environment === 'production'
    ? process.env.OLU_APNS_PRODUCTION_TEAM_ID ?? process.env.OLU_APNS_TEAM_ID
    : process.env.OLU_APNS_TEAM_ID
  if (!file && !kid) return
  try {
    if (
      !file ||
      !kid ||
      !iss ||
      !/^[A-Z0-9]{10}$/.test(kid) ||
      !/^[A-Z0-9]{10}$/.test(iss)
    )
      throw new Error()
    const key = createPrivateKey(readFileSync(file))
    if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error()
    let jwt = '',
      issued = 0
    return function authorize() {
      const now = Math.floor(Date.now() / 1000)
      if (!jwt || now - issued >= 3000) {
        const input =
          encode({ alg: 'ES256', kid }) + '.' + encode({ iss, iat: now })
        jwt =
          input +
          '.' +
          sign('sha256', Buffer.from(input), {
            key,
            dsaEncoding: 'ieee-p1363',
          }).toString('base64url')
        issued = now
      }
      return 'bearer ' + jwt
    }
  } catch {
    console.error('APNs signing key unavailable for', environment)
  }
}

export function apns(): Transport | undefined {
  const sandbox = signer(
    'sandbox',
    process.env.OLU_APNS_KEY_FILE,
    process.env.OLU_APNS_KEY_ID,
  )
  const production = signer(
    'production',
    process.env.OLU_APNS_PRODUCTION_KEY_FILE,
    process.env.OLU_APNS_PRODUCTION_KEY_ID,
  )
  if (!sandbox && !production) return
  const signers = new Map([
    ['sandbox', sandbox],
    ['production', production],
  ])
  // A development installation may still be signed by the original team.
  const sandboxTopic = process.env.OLU_APNS_TOPIC ?? 'com.afroshorts.olu'
  const productionTopic = process.env.OLU_APNS_PRODUCTION_TOPIC ?? sandboxTopic
  const pool = new Map<string, ClientHttp2Session>()
  return {
    configured(environment) {
      return !!signers.get(environment)
    },
    async send({ token, environment }, payload, collapse, expires) {
      const authorize = signers.get(environment)
      if (!authorize) return 'retry'
      let client = pool.get(environment)
      if (!client || client.closed || client.destroyed) {
        const host =
          environment === 'sandbox'
            ? 'api.sandbox.push.apple.com'
            : 'api.push.apple.com'
        client = connect('https://' + host)
        pool.set(environment, client)
        client.on('error', () => client?.destroy())
        client.setTimeout(60000, () => client?.close())
      }
      return new Promise<Outcome>((resolve) => {
        const stream = client.request({
          ':method': 'POST',
          ':path': '/3/device/' + token,
          authorization: authorize(),
          'apns-topic': environment === 'production' ? productionTopic : sandboxTopic,
          'apns-push-type': 'alert',
          'apns-priority': '10',
          'apns-expiration': String(expires),
          'apns-collapse-id': collapse,
        })
        let status = 0,
          response = ''
        const timer = setTimeout(() => client.destroy(), 10000)
        stream.on('response', (headers) => {
          status = Number(headers[':status'])
        })
        stream.setEncoding('utf8')
        stream.on('data', (chunk) => {
          response += chunk
        })
        stream.on('error', () => resolve('retry'))
        stream.on('close', () => {
          clearTimeout(timer)
          resolve('retry')
        })
        stream.on('end', () => {
          if (status === 200) return resolve('accepted')
          let reason = ''
          try {
            reason = JSON.parse(response).reason
          } catch {}
          if (
            status === 410 ||
            reason === 'BadDeviceToken' ||
            reason === 'DeviceTokenNotForTopic'
          )
            return resolve('invalid')
          if (status === 400 || status === 413) return resolve('failed')
          resolve('retry')
        })
        stream.end(payload)
      })
    },
    close() {
      for (const client of pool.values()) client.destroy()
    },
  }
}
