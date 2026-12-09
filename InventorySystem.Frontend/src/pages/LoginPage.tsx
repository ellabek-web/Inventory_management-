import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../api'
import { useAuth } from '../auth'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [businessName, setBusinessName] = useState('Elias Plc')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await login(email, password, businessName)
      navigate('/')
    } catch (loginError) {
      setError(
        loginError instanceof ApiError
          ? loginError.message
          : 'Unable to sign in. Check the API connection and your credentials.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <div className="login-visual">
        <div className="login-orbit orbit-one" />
        <div className="login-orbit orbit-two" />
        <div className="login-visual-content">
          <div className="brand brand-light">
            <div className="brand-mark">IS</div>
            <div>
              <strong>InventoryOS</strong>
              <span>Operations console</span>
            </div>
          </div>
          <div className="login-quote">
            <p className="eyebrow">YOUR BUSINESS, IN VIEW</p>
            <h1>Move stock with confidence.</h1>
            <p>One calm workspace for your products, purchases, sales, and inventory decisions.</p>
          </div>
          <div className="login-stat-row">
            <div><strong>01</strong><span>Secure workspace</span></div>
            <div><strong>24/7</strong><span>Ledger visibility</span></div>
          </div>
        </div>
      </div>

      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="mobile-brand brand">
            <div className="brand-mark">IS</div>
            <strong>InventoryOS</strong>
          </div>
          <p className="eyebrow">WELCOME BACK</p>
          <h2>Sign in to your workspace</h2>
          <p className="muted">Use your administrator account to continue.</p>

          <form onSubmit={handleSubmit} className="form-stack">
            <label>
              Email address
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="elias@gmail.com"
                required
                autoComplete="email"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
                autoComplete="current-password"
              />
            </label>
            <label>
              Business
              <input
                type="text"
                value={businessName}
                onChange={(event) => setBusinessName(event.target.value)}
                placeholder="Elias Plc"
              />
              <small className="field-help">Used to identify your tenant.</small>
            </label>

            {error && <div className="alert error">{error}</div>}

            <button className="button primary wide" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'} <span>→</span>
            </button>
          </form>

          <p className="login-footer">Protected by tenant-scoped access controls.</p>
        </div>
      </section>
    </main>
  )
}

