import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Mail,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'

type EmailConfigurationPageProps = {
  onBack: () => void
}

type EmailSettings = {
  senderName: string
  senderEmail: string
  replyToEmail: string | null
  smtpHost: string
  smtpPort: number
  encryptionMode: 'STARTTLS' | 'SSL_TLS'
  smtpUsername: string
  appPasswordConfigured: boolean
  enabled: boolean
  maximumRetries: number
  connectionTimeoutSeconds: number
  lastTestStatus: string | null
  lastTestAt: string | null
  lastTestError: string | null
  updatedAt: string | null
}

type SettingsResponse = {
  configured: boolean
  settings: EmailSettings | null
}

type ApiResponse = {
  message?: string
  detail?: string | string[]
}

const initialSettings: EmailSettings = {
  senderName: 'Mac Mini Fabric Control',
  senderEmail: '',
  replyToEmail: '',
  smtpHost: 'smtp.office365.com',
  smtpPort: 587,
  encryptionMode: 'STARTTLS',
  smtpUsername: '',
  appPasswordConfigured: false,
  enabled: false,
  maximumRetries: 3,
  connectionTimeoutSeconds: 20,
  lastTestStatus: null,
  lastTestAt: null,
  lastTestError: null,
  updatedAt: null,
}

function errorMessage(
  data: ApiResponse,
  fallback: string,
) {
  if (Array.isArray(data.detail)) {
    return data.detail.join(' ')
  }

  return data.detail || fallback
}

export function EmailConfigurationPage({
  onBack,
}: EmailConfigurationPageProps) {
  const [settings, setSettings] =
    useState<EmailSettings>(initialSettings)

  const [appPassword, setAppPassword] =
    useState('')

  const [testRecipient, setTestRecipient] =
    useState('')

  const [showPassword, setShowPassword] =
    useState(false)

  const [loading, setLoading] =
    useState(true)

  const [saving, setSaving] =
    useState(false)

  const [testing, setTesting] =
    useState(false)

  const [error, setError] =
    useState('')

  const [success, setSuccess] =
    useState('')

  async function loadSettings() {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(
        '/api/superadmin/email/settings',
        {
          credentials: 'include',
        },
      )

      const data =
        await response.json() as SettingsResponse & ApiResponse

      if (!response.ok) {
        throw new Error(
          errorMessage(
            data,
            'Unable to load email settings.',
          ),
        )
      }

      if (data.configured && data.settings) {
        setSettings({
          ...data.settings,
          replyToEmail:
            data.settings.replyToEmail || '',
        })

        setTestRecipient(
          data.settings.senderEmail,
        )
      }

    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load email settings.',
      )

    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    fetch(
      '/api/superadmin/email/settings',
      {
        credentials: 'include',
      },
    )
      .then(async response => {
        const data =
          await response.json() as SettingsResponse & ApiResponse

        if (!response.ok) {
          throw new Error(
            errorMessage(
              data,
              'Unable to load email settings.',
            ),
          )
        }

        return data
      })
      .then(data => {
        if (
          !active
          || !data.configured
          || !data.settings
        ) {
          return
        }

        setSettings({
          ...data.settings,
          replyToEmail:
            data.settings.replyToEmail || '',
        })

        setTestRecipient(
          data.settings.senderEmail,
        )
      })
      .catch(requestError => {
        if (!active) {
          return
        }

        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to load email settings.',
        )
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  function updateSetting<
    Key extends keyof EmailSettings
  >(
    key: Key,
    value: EmailSettings[Key],
  ) {
    setSettings(current => ({
      ...current,
      [key]: value,
    }))
  }

  async function save(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(
        '/api/superadmin/email/settings',
        {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sender_name: settings.senderName,
            sender_email: settings.senderEmail,
            reply_to_email:
              settings.replyToEmail || null,
            smtp_host: settings.smtpHost,
            smtp_port: settings.smtpPort,
            encryption_mode:
              settings.encryptionMode,
            smtp_username:
              settings.smtpUsername,
            smtp_app_password:
              appPassword || null,
            enabled: settings.enabled,
            maximum_retries:
              settings.maximumRetries,
            connection_timeout_seconds:
              settings.connectionTimeoutSeconds,
          }),
        },
      )

      const data =
        await response.json() as ApiResponse

      if (!response.ok) {
        throw new Error(
          errorMessage(
            data,
            'Unable to save email settings.',
          ),
        )
      }

      setAppPassword('')

      setSuccess(
        data.message ||
          'Email settings saved successfully.',
      )

      await loadSettings()

    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to save email settings.',
      )

    } finally {
      setSaving(false)
    }
  }

  async function sendTest() {
    setTesting(true)
    setError('')
    setSuccess('')

    try {
      if (!testRecipient.trim()) {
        throw new Error(
          'Enter a test recipient email address.',
        )
      }

      const response = await fetch(
        '/api/superadmin/email/test',
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            recipient: testRecipient.trim(),
          }),
        },
      )

      const data =
        await response.json() as ApiResponse

      if (!response.ok) {
        throw new Error(
          errorMessage(
            data,
            'Test email delivery failed.',
          ),
        )
      }

      setSuccess(
        data.message ||
          'Test email sent successfully.',
      )

      await loadSettings()

    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Test email delivery failed.',
      )

    } finally {
      setTesting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-700" />

          <p className="mt-4 font-semibold text-slate-700">
            Loading email configuration...
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100 px-5 py-8">
      <main className="mx-auto max-w-5xl">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-bold text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </button>

        <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                <Mail className="h-7 w-7" />
              </div>

              <h1 className="mt-5 text-3xl font-bold text-slate-950">
                Email Configuration
              </h1>

              <p className="mt-3 max-w-2xl leading-7 text-slate-600">
                Configure the application sender account.
                The SMTP app password is stored in a
                protected application secret file and is
                never returned to the browser.
              </p>
            </div>

            <span
              className={[
                'w-fit rounded-full px-4 py-2 text-xs font-bold',
                settings.enabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-700',
              ].join(' ')}
            >
              {settings.enabled
                ? 'EMAIL ENABLED'
                : 'EMAIL DISABLED'
              }
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
            >
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <form
            className="mt-8 space-y-7"
            onSubmit={save}
          >
            <div>
              <h2 className="text-lg font-bold text-slate-950">
                Sender details
              </h2>

              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    Sender display name
                  </span>

                  <input
                    required
                    value={settings.senderName}
                    onChange={event =>
                      updateSetting(
                        'senderName',
                        event.target.value,
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    Sender email
                  </span>

                  <input
                    required
                    type="email"
                    value={settings.senderEmail}
                    onChange={event =>
                      updateSetting(
                        'senderEmail',
                        event.target.value,
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                    placeholder="fabric-control@company.com"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-sm font-bold text-slate-700">
                    Reply-to email, optional
                  </span>

                  <input
                    type="email"
                    value={
                      settings.replyToEmail || ''
                    }
                    onChange={event =>
                      updateSetting(
                        'replyToEmail',
                        event.target.value,
                      )
             }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-7">
              <h2 className="text-lg font-bold text-slate-950">
                SMTP server
              </h2>

              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    SMTP host
                  </span>

                  <input
                    required
                    value={settings.smtpHost}
                    onChange={event =>
                      updateSetting(
                        'smtpHost',
                        event.target.value,
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    SMTP port
                  </span>

                  <input
                    required
                    type="number"
                    min="1"
                    max="65535"
                    value={settings.smtpPort}
                    onChange={event =>
                      updateSetting(
                        'smtpPort',
                        Number(event.target.value),
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    Encryption
                  </span>

                  <select
                    value={
                      settings.encryptionMode
                    }
                    onChange={event =>
                      updateSetting(
                        'encryptionMode',
                        event.target.value as
                          'STARTTLS' |
                          'SSL_TLS',
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  >
                    <option value="STARTTLS">
                      STARTTLS
                    </option>

                    <option value="SSL_TLS">
                      SSL/TLS
                    </option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    SMTP username
                  </span>

                  <input
                    required
                    value={
                      settings.smtpUsername
                    }
                    onChange={event =>
                      updateSetting(
                        'smtpUsername',
                        event.target.value,
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="flex items-center justify-between gap-3 text-sm font-bold text-slate-700">
                    <span>SMTP app password</span>

                    <span className="text-xs font-semibold text-slate-500">
                      {settings.appPasswordConfigured
                        ? 'Configured. Leave blank to keep it.'
                        : 'Required for first setup.'
                      }
                    </span>
                  </span>

                  <div className="relative mt-2">
                    <input
                      type={
                        showPassword
                          ? 'text'
                          : 'password'
                      }
                      autoComplete="new-password"
                      value={appPassword}
                      onChange={event =>
                        setAppPassword(
                          event.target.value,
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-12 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                      placeholder={
                        settings.appPasswordConfigured
                          ? 'Enter only to replace the configured password'
                          : 'Enter SMTP app password'
                      }
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setShowPassword(
                          value => !value,
                        )
                      }
                      className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500"
                      aria-label={
                        showPassword
                          ? 'Hide app password'
                          : 'Show app password'
                      }
                    >
                      {showPassword
                        ? <EyeOff className="h-5 w-5" />
                        : <Eye className="h-5 w-5" />
                      }
                    </button>
                  </div>
                </label>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-7">
              <h2 className="text-lg font-bold text-slate-950">
                Delivery policy
              </h2>

              <div className="mt-4 grid gap-5 sm:grid-cols-3">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    Maximum retries
                  </span>

                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={
                      settings.maximumRetries
                    }
                    onChange={event =>
                      updateSetting(
                        'maximumRetries',
                        Number(event.target.value),
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    Timeout, seconds
                  </span>

                  <input
                    type="number"
                    min="5"
                    max="120"
                    value={
                      settings.connectionTimeoutSeconds
                    }
                    onChange={event =>
                      updateSetting(
                        'connectionTimeoutSeconds',
                        Number(event.target.value),
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  />
                </label>

                <label className="flex items-end">
                  <span className="flex w-full items-center justify-between rounded-xl border border-slate-300 px-4 py-3">
                    <span className="text-sm font-bold text-slate-700">
                      Enable email
                    </span>

                    <input
                      type="checkbox"
                      checked={settings.enabled}
                      onChange={event =>
                        updateSetting(
                          'enabled',
                          event.target.checked,
                        )
                      }
                      className="h-5 w-5 accent-blue-700"
                    />
                  </span>
                </label>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200 pt-7">
              <button
                disabled={saving}
                className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white transition hover:bg-blue-800 disabled:opacity-60"
              >
                {saving
                  ? 'Saving...'
                  : 'Save Email Settings'
                }
              </button>
            </div>
          </form>
        </section>

        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Send className="h-6 w-6" />
            </div>

            <div>
              <h2 className="text-xl font-bold text-slate-950">
                Send Test Email
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                Save the SMTP configuration before
                sending a test message.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <input
              type="email"
              value={testRecipient}
              onChange={event =>
                setTestRecipient(
                  event.target.value,
                )
              }
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
              placeholder="test-recipient@company.com"
            />

            <button
              type="button"
              disabled={
                testing
                || !settings.appPasswordConfigured
              }
              onClick={sendTest}
              className="rounded-xl bg-emerald-700 px-6 py-3 font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {testing
                ? 'Sending...'
                : 'Send Test Email'
              }
            </button>
          </div>

          <div className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-700">
                App password
              </p>

              <p className="mt-1 text-slate-600">
                {settings.appPasswordConfigured
                  ? 'Configured'
                  : 'Not configured'
                }
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-700">
                Last test
              </p>

              <p className="mt-1 text-slate-600">
                {settings.lastTestStatus ||
                  'Not tested'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-700">
                Last tested at
              </p>

              <p className="mt-1 text-slate-600">
                {settings.lastTestAt
                  ? new Date(
                      settings.lastTestAt,
                    ).toLocaleString()
                  : 'Not tested'
                }
              </p>
            </div>
          </div>

          {settings.lastTestError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <strong>Last test error:</strong>{' '}
              {settings.lastTestError}
            </div>
          )}

          <div className="mt-5 flex items-start gap-3 rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-900">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />

            <p>
              SMTP testing sends only a configuration
              verification message. It does not enable
              monitoring, VM provisioning, enforcement,
              or automatic deletion.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}
