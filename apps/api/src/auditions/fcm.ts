import { createPrivateKey } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { JWT } from 'google-auth-library'
import type { Transport } from './apns'

// Never log SDK request errors: they include the device token, reviewer
// feedback and authorization headers. Only explicit token errors revoke a
// device, so e.g. a project configuration error can't empty the registry.
type FcmError = {
  response?: {
    status: number
    data?: { error?: { details?: { errorCode?: string; '@type'?: string }[] } }
  }
}

export function fcm(
  file = process.env.OLU_FCM_CREDENTIALS_FILE,
): Transport | undefined {
  if (!file) return
  try {
    const { type, project_id, client_email, private_key } = JSON.parse(
      readFileSync(file, 'utf8'),
    )
    if (
      type !== 'service_account' ||
      typeof project_id !== 'string' ||
      !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project_id) ||
      typeof client_email !== 'string' ||
      !client_email.endsWith('.gserviceaccount.com') ||
      typeof private_key !== 'string' ||
      createPrivateKey(private_key).asymmetricKeyType !== 'rsa'
    )
      throw new Error()
    const auth = new JWT({
      email: client_email,
      key: private_key,
      scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
      transporterOptions: { timeout: 10000 },
    })
    const url = `https://fcm.googleapis.com/v1/projects/${project_id}/messages:send`
    const controller = new AbortController()
    return {
      configured: (environment) => environment === 'fcm',
      async send({ token, environment }, payload, tag, expires) {
        if (environment !== 'fcm') return 'failed'
        const { aps, ...route } = JSON.parse(payload)
        const remaining = expires - Math.floor(Date.now() / 1000)
        if (remaining <= 0) return 'failed'
        try {
          const result = await auth.request<{ name: string }>({
            url,
            method: 'POST',
            timeout: 10000,
            retry: false,
            signal: controller.signal,
            data: {
              message: {
                token,
                notification: aps.alert,
                // Expo maps this JSON string to notification.request.content.data,
                // including when Android opens a stopped app from a tray tap.
                data: { body: JSON.stringify(route) },
                android: {
                  priority: 'HIGH',
                  ttl: remaining + 's',
                  restricted_package_name: 'com.afroshorts.olu',
                  notification: {
                    channel_id: 'auditions',
                    sound: 'default',
                    tag,
                  },
                },
              },
            },
          })
          return result.data.name ? 'accepted' : 'retry'
        } catch (error) {
          const response = (error as FcmError)?.response
          const details = response?.data?.error?.details
          const code =
            Array.isArray(details) &&
            details.find(
              (detail) =>
                detail['@type'] ===
                'type.googleapis.com/google.firebase.fcm.v1.FcmError',
            )?.errorCode
          if (code === 'UNREGISTERED' || code === 'SENDER_ID_MISMATCH')
            return 'invalid'
          if (response?.status === 400 || response?.status === 413)
            return 'failed'
          return 'retry'
        }
      },
      close() {
        controller.abort()
      },
    }
  } catch {
    console.error('FCM service account unavailable')
  }
}
