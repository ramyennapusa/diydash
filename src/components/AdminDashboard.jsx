import { useCallback, useEffect, useMemo, useState } from 'react'
import apiClient from '../services/api'
import './AdminDashboard.css'

// ---------- formatting ----------

const money = (n, digits = 2) =>
  n === null || n === undefined
    ? '—'
    : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
const num = (n) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('en-US').format(n))
const shortDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const shortMonth = (ym) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })

function relative(iso) {
  if (!iso) return '—'
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return '—'
  const mins = Math.round((Date.now() - t) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days < 45) return `${days} d ago`
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const shortDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'

// ---------- pieces ----------

function Tile({ label, value, note, tone }) {
  return (
    <div className="admin-tile">
      <div className="admin-tile-label">{label}</div>
      <div className={`admin-tile-value${tone ? ` admin-tile-value--${tone}` : ''}`}>{value}</div>
      {note ? <div className="admin-tile-note">{note}</div> : null}
    </div>
  )
}

function Section({ title, subtitle, children, actions }) {
  return (
    <section className="admin-section">
      <div className="admin-section-head">
        <div>
          <h2 className="admin-section-title">{title}</h2>
          {subtitle ? <p className="admin-section-subtitle">{subtitle}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

/**
 * One series of bars (days or months) with a hover/focus tooltip and a table view.
 * `points` are { label, value }; `format` renders a value.
 */
export function BarChart({ title, points, format = num, summary }) {
  const [active, setActive] = useState(null)
  const max = Math.max(0, ...points.map((p) => p.value))
  const top = max > 0 ? max : 1
  const shown = active === null ? null : points[active]
  return (
    <figure className="admin-chart">
      <figcaption className="admin-chart-head">
        <span className="admin-chart-title">{title}</span>
        <span className="admin-chart-summary">{shown ? `${shown.label}: ${format(shown.value)}` : summary}</span>
      </figcaption>
      <div className="admin-chart-plot" role="img" aria-label={`${title}. ${summary || ''}`} onMouseLeave={() => setActive(null)}>
        <div className="admin-chart-max">{format(max)}</div>
        <div className="admin-chart-bars">
          {points.map((p, i) => (
            <button
              type="button"
              key={p.label}
              className={`admin-bar${active === i ? ' admin-bar--active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              aria-label={`${p.label}: ${format(p.value)}`}
            >
              <span
                className={`admin-bar-fill${p.value < 0 ? ' admin-bar-fill--negative' : ''}`}
                style={{ height: p.value === 0 ? 0 : `max(2px, ${(Math.abs(p.value) / top) * 100}%)` }}
              />
            </button>
          ))}
        </div>
        <div className="admin-chart-axis">
          <span>{points[0]?.label}</span>
          <span>{points[points.length - 1]?.label}</span>
        </div>
      </div>
      <details className="admin-chart-table">
        <summary>View as table</summary>
        <table>
          <tbody>
            {points.map((p) => (
              <tr key={p.label}>
                <th scope="row">{p.label}</th>
                <td>{format(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

/** Horizontal bars for a ranked list (e.g. cost by service). */
function RankedBars({ rows, format }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  if (!rows.length) return <p className="admin-empty">Nothing yet.</p>
  return (
    <ul className="admin-ranked">
      {rows.map((r) => (
        <li key={r.label} className="admin-ranked-row">
          <span className="admin-ranked-label" title={r.label}>{r.label}</span>
          <span className="admin-ranked-track">
            <span className="admin-ranked-fill" style={{ width: max > 0 ? `max(2px, ${(Math.max(r.value, 0) / max) * 100}%)` : 0 }} />
          </span>
          <span className="admin-ranked-value">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}

const dayPoints = (series, key = 'count') => (series || []).map((d) => ({ label: shortDay(d.day), value: d[key] }))
const total = (series, key = 'count') => (series || []).reduce((a, d) => a + (d[key] || 0), 0)

const PLAN_LABEL = { pro: 'Pro', complimentary: 'Pro (free)', free: 'Free' }

const USER_COLUMNS = [
  { key: 'email', label: 'User', sort: (u) => (u.name || u.email || '').toLowerCase() },
  { key: 'signedUpAt', label: 'Signed up', sort: (u) => Date.parse(u.signedUpAt) || 0 },
  { key: 'lastActiveAt', label: 'Last active', sort: (u) => Date.parse(u.lastActiveAt) || 0 },
  { key: 'plan', label: 'Plan', sort: (u) => ({ pro: 2, complimentary: 1, free: 0 }[u.plan] || 0) },
  { key: 'projects', label: 'Projects', sort: (u) => u.projects, numeric: true },
  { key: 'tasks', label: 'Tasks done', sort: (u) => u.tasksDone, numeric: true },
  { key: 'pictures', label: 'Pictures', sort: (u) => u.pictures, numeric: true },
  { key: 'files', label: 'Files', sort: (u) => u.files, numeric: true },
  { key: 'sharedWithThem', label: 'Shared with them', sort: (u) => u.sharedWithThem, numeric: true },
  { key: 'aiThisMonth', label: 'AI (free, this month)', sort: (u) => u.aiThisMonth, numeric: true }
]

function UsersTable({ users }) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ key: 'lastActiveAt', dir: -1 })
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const col = USER_COLUMNS.find((c) => c.key === sort.key) || USER_COLUMNS[0]
    return users
      .filter((u) => !q || (u.email || '').toLowerCase().includes(q) || (u.name || '').toLowerCase().includes(q))
      .slice()
      .sort((a, b) => {
        const x = col.sort(a)
        const y = col.sort(b)
        if (x === y) return (Date.parse(b.signedUpAt) || 0) - (Date.parse(a.signedUpAt) || 0)
        return x > y ? sort.dir : -sort.dir
      })
  }, [users, query, sort])

  const toggle = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: key === 'email' ? 1 : -1 }))

  return (
    <>
      <input
        type="search"
        className="admin-search"
        placeholder="Search by name or email"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search users"
      />
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              {USER_COLUMNS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={c.numeric ? 'admin-num' : undefined}
                  aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                >
                  <button type="button" className="admin-sort" onClick={() => toggle(c.key)}>
                    {c.label}
                    {sort.key === c.key ? <span aria-hidden="true">{sort.dir === 1 ? ' ▲' : ' ▼'}</span> : null}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.email}>
                <td>
                  <div className="admin-user-name">{u.name || u.email}</div>
                  {u.name ? <div className="admin-user-email">{u.email}</div> : null}
                  {u.status === 'UNCONFIRMED' ? <div className="admin-user-email">Email not confirmed</div> : null}
                </td>
                <td>{shortDate(u.signedUpAt)}</td>
                <td>
                  {relative(u.lastActiveAt)}
                  {u.usesIos || u.usesWeb ? (
                    <div className="admin-user-email">{[u.usesIos && 'iPhone', u.usesWeb && 'Web'].filter(Boolean).join(' · ')}</div>
                  ) : null}
                </td>
                <td>
                  <span className={`admin-plan admin-plan--${u.plan}`}>{PLAN_LABEL[u.plan] || u.plan}</span>
                  {u.proProduct ? (
                    <div className="admin-user-email">
                      {u.proProduct}
                      {u.proEnvironment === 'Sandbox' ? ' · TestFlight' : ''}
                    </div>
                  ) : null}
                </td>
                <td className="admin-num">
                  {u.projects}
                  {u.projects ? <div className="admin-user-email">{u.activeProjects} active</div> : null}
                </td>
                <td className="admin-num">{u.tasks ? `${u.tasksDone} / ${u.tasks}` : '0'}</td>
                <td className="admin-num">{u.pictures}</td>
                <td className="admin-num">{u.files}</td>
                <td className="admin-num">{u.sharedWithThem}</td>
                <td className="admin-num">{u.plan === 'free' ? u.aiThisMonth : '—'}</td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td colSpan={USER_COLUMNS.length} className="admin-empty">No users match.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  )
}

// ---------- page ----------

export default function AdminDashboard() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshingCosts, setRefreshingCosts] = useState(false)

  const load = useCallback(async ({ refreshCosts = false } = {}) => {
    setError(null)
    if (refreshCosts) setRefreshingCosts(true)
    else setLoading(true)
    try {
      setStats(await apiClient.getAdminStats({ refreshCosts }))
    } catch (err) {
      setError(err.status === 403 ? 'This page is only for Draft2Done admins.' : err.message || 'Could not load the dashboard.')
    } finally {
      setLoading(false)
      setRefreshingCosts(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (loading && !stats) {
    return (
      <div className="admin-page">
        <p className="admin-loading">Loading dashboard…</p>
      </div>
    )
  }
  if (error && !stats) {
    return (
      <div className="admin-page">
        <h1 className="admin-title">Admin dashboard</h1>
        <p className="admin-error" role="alert">{error}</p>
      </div>
    )
  }

  const { users, activity, projects, content, sharing, limits, usage, pro, costs, money: m, userList, errors = {} } = stats
  const prod = pro.production
  const sandbox = pro.sandbox
  const commissionPct = Math.round(pro.appleCommission * 100)
  const statusOrder = ['Planning', 'In Progress', 'Completed']
  const statusRows = [
    ...statusOrder.filter((s) => projects.byStatus[s] !== undefined),
    ...Object.keys(projects.byStatus).filter((s) => !statusOrder.includes(s))
  ].map((s) => ({ label: s, value: projects.byStatus[s] }))

  return (
    <div className="admin-page">
      <header className="admin-header">
        <div>
          <h1 className="admin-title">Admin dashboard</h1>
          <p className="admin-subtitle">Updated {relative(stats.generatedAt)} · days are in UTC</p>
        </div>
        <button type="button" className="admin-button" onClick={() => load()} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>
      {error ? <p className="admin-error" role="alert">{error}</p> : null}

      {/* ---------- headline ---------- */}
      <div className="admin-tiles admin-tiles--headline">
        <Tile
          label="Revenue per month (est.)"
          value={money(m.estimatedMonthlyRevenueNet)}
          note={`${num(prod.paying)} paying · after Apple's ${commissionPct}%`}
        />
        <Tile
          label="AWS this month"
          value={costs ? money(costs.monthToDate) : '—'}
          note={costs ? (costs.forecastThisMonth !== null ? `Forecast ${money(costs.forecastThisMonth)}` : 'No forecast yet') : 'Not available'}
        />
        <Tile
          label="Profit per month (est.)"
          value={money(m.estimatedMonthlyProfit)}
          tone={m.estimatedMonthlyProfit === null ? undefined : m.estimatedMonthlyProfit < 0 ? 'negative' : 'positive'}
          note={`Revenue − AWS forecast − ${money(m.fixedMonthly)} other costs`}
        />
        <Tile label="Users" value={num(users.total)} note={`+${num(users.newThisWeek)} this week · +${num(users.newThisMonth)} in 30 days`} />
        <Tile
          label="Active in the last 7 days"
          value={activity.trackingSince ? num(activity.last7Days) : '—'}
          note={activity.trackingSince ? `${num(activity.today)} today · ${num(activity.last30Days)} in 30 days` : 'Tracking starts with this release'}
        />
        <Tile label="Pro subscribers" value={num(prod.active)} note={`${num(prod.inTrial)} in free trial · ${num(pro.complimentary)} complimentary`} />
      </div>

      {/* ---------- growth ---------- */}
      <Section title="Growth" subtitle="Last 30 days">
        <div className="admin-charts">
          <BarChart title="Sign-ups per day" points={dayPoints(users.signupsByDay)} summary={`${num(total(users.signupsByDay))} in 30 days`} />
          <BarChart title="Projects created per day" points={dayPoints(projects.createdByDay)} summary={`${num(total(projects.createdByDay))} in 30 days`} />
        </div>
      </Section>

      {/* ---------- usage ---------- */}
      <Section title="How people use Draft2Done">
        <div className="admin-tiles">
          <Tile label="Projects" value={num(projects.total)} note={`${num(projects.updatedThisWeek)} changed this week`} />
          <Tile label="Tasks" value={num(content.tasks)} note={`${num(content.tasksDone)} done · ${projects.avgTasksPerProject} per project`} />
          <Tile label="Pictures" value={num(content.pictures)} note={content.videos ? `${num(content.videos)} videos` : undefined} />
          <Tile label="Files" value={num(content.documents)} note={`${num(content.receipts)} receipts`} />
          <Tile label="Shared projects" value={num(sharing.sharedProjects)} note={`${num(sharing.distinctCollaborators)} people invited · ${num(sharing.pendingRequests)} pending`} />
          <Tile label="Users with a project" value={num(users.withProjects)} note={`of ${num(users.total)} signed up`} />
          <Tile label="Budgets" value={num(content.withBudget)} note={`${num(content.expenses)} expenses`} />
          <Tile label="Notes" value={num(content.withNotes)} note="projects with notes" />
        </div>
        <div className="admin-two">
          <div className="admin-panel">
            <h3 className="admin-panel-title">Projects by status</h3>
            <RankedBars rows={statusRows} format={num} />
          </div>
          <div className="admin-panel">
            <h3 className="admin-panel-title">Where people use it</h3>
            {activity.trackingSince ? (
              <RankedBars
                rows={[
                  { label: 'iPhone app', value: activity.iosUsers },
                  { label: 'Website', value: activity.webUsers }
                ]}
                format={num}
              />
            ) : (
              <p className="admin-empty">Starts filling in once people open the app after this release.</p>
            )}
            <h3 className="admin-panel-title admin-panel-title--spaced">Free plan limits</h3>
            <ul className="admin-facts">
              <li><span>At the 3-project limit</span><strong>{num(limits.freeAtProjectLimit)}</strong></li>
              <li><span>At the 20-file limit</span><strong>{num(limits.freeAtFileLimit)}</strong></li>
              <li><span>Used all 5 AI suggestions this month</span><strong>{num(limits.freeAtAiLimit)}</strong></li>
            </ul>
          </div>
        </div>
      </Section>

      {/* ---------- subscriptions ---------- */}
      <Section
        title="Draft2Done Pro"
        subtitle={`App Store subscriptions. Revenue is estimated from our own records at $1.99/month and $14.99/year, minus Apple's ${commissionPct}%. Apple's Payments and Financial Reports in App Store Connect have the exact amounts.`}
      >
        <div className="admin-tiles">
          <Tile label="Active" value={num(prod.active)} note={`${num(prod.monthly)} monthly · ${num(prod.yearly)} yearly`} />
          <Tile label="Paying" value={num(prod.paying)} note={`${num(prod.inTrial)} in free trial`} />
          <Tile label="Monthly recurring revenue" value={money(prod.mrrGross)} note={`${money(prod.mrrNet)} after Apple`} />
          <Tile label="Turned off auto-renew" value={num(prod.cancelling)} note="Still Pro until the period ends" />
          <Tile label="Ended" value={num(prod.expired)} note={`${num(prod.refunded)} refunded`} />
          <Tile label="Complimentary" value={num(pro.complimentary)} note="Pro given for free" />
        </div>
        <div className="admin-charts">
          <BarChart
            title="Revenue per month (after Apple)"
            points={pro.revenueByMonth.map((r) => ({ label: shortMonth(r.month), value: r.net }))}
            format={(v) => money(v)}
            summary={`${money(pro.revenueByMonth.reduce((a, r) => a + r.net, 0))} in 6 months`}
          />
          <div className="admin-panel">
            <h3 className="admin-panel-title">Subscription events</h3>
            <div className="admin-table-wrap">
              <table className="admin-table admin-table--compact">
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col" className="admin-num">Trials</th>
                    <th scope="col" className="admin-num">New paid</th>
                    <th scope="col" className="admin-num">Renewals</th>
                    <th scope="col" className="admin-num">Cancelled</th>
                    <th scope="col" className="admin-num">Refunds</th>
                  </tr>
                </thead>
                <tbody>
                  {pro.revenueByMonth.slice().reverse().map((r) => (
                    <tr key={r.month}>
                      <th scope="row">{shortMonth(r.month)}</th>
                      <td className="admin-num">{r.trialsStarted}</td>
                      <td className="admin-num">{r.newPaid}</td>
                      <td className="admin-num">{r.renewals}</td>
                      <td className="admin-num">{r.cancellations}</td>
                      <td className="admin-num">{r.refunds}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {Object.keys(pro.otherCurrencies).length ? (
              <p className="admin-note">
                Also charged in other currencies (not in the chart):{' '}
                {Object.entries(pro.otherCurrencies).map(([c, v]) => `${c} ${v}`).join(', ')}
              </p>
            ) : null}
          </div>
        </div>
        <p className="admin-note">
          TestFlight (not real money): {num(sandbox.active)} active, {num(sandbox.everSubscribed)} in total. Events are recorded from this release onward.
        </p>
      </Section>

      {/* ---------- costs ---------- */}
      <Section
        title="AWS costs"
        subtitle={costs ? `From AWS Cost Explorer${costs.cachedAt ? ` · checked ${relative(new Date(costs.cachedAt).toISOString())}` : ''}` : undefined}
        actions={
          <button type="button" className="admin-button admin-button--quiet" onClick={() => load({ refreshCosts: true })} disabled={refreshingCosts}>
            {refreshingCosts ? 'Checking…' : 'Check costs now'}
          </button>
        }
      >
        {errors.costs ? <p className="admin-error">{errors.costs}</p> : null}
        {costs ? (
          <>
            <div className="admin-tiles">
              <Tile label="This month so far" value={money(costs.monthToDate)} />
              <Tile label="Forecast this month" value={money(costs.forecastThisMonth)} />
              <Tile label="Last month" value={money(costs.lastMonth)} />
              <Tile
                label="Other costs per month"
                value={money(m.fixedMonthly)}
                note={m.fixedMonthlyCosts.map((c) => c.name).join(', ') || 'None set'}
              />
            </div>
            <div className="admin-charts">
              <BarChart
                title="AWS cost per day"
                points={dayPoints(costs.byDay, 'amount')}
                format={(v) => money(v)}
                summary={`${money(total(costs.byDay, 'amount'))} in 30 days`}
              />
              <div className="admin-panel">
                <h3 className="admin-panel-title">This month by service</h3>
                <RankedBars rows={costs.thisMonthByService.map((s) => ({ label: s.service, value: s.amount }))} format={(v) => money(v)} />
                <h3 className="admin-panel-title admin-panel-title--spaced">Last month by service</h3>
                <RankedBars rows={costs.lastMonthByService.map((s) => ({ label: s.service, value: s.amount }))} format={(v) => money(v)} />
              </div>
            </div>
            <p className="admin-note">Costs are cached for 12 hours, because each check costs $0.02. Cost Explorer can be up to a day behind.</p>
          </>
        ) : null}
      </Section>

      {/* ---------- API ---------- */}
      <Section title="API and AI usage" subtitle="Requests to the backend from the iPhone app and the website, last 30 days">
        {errors.usage ? <p className="admin-error">{errors.usage}</p> : null}
        {usage ? (
          <>
            <div className="admin-tiles">
              <Tile label="Requests" value={num(usage.requests30Days)} />
              <Tile label="Errors" value={num(usage.errors30Days)} tone={usage.errors30Days ? 'negative' : undefined} />
              <Tile label="AI task suggestions" value={num(usage.aiTaskSuggestions30Days)} note={`${num(limits.freeAiThisMonth)} by free users this month`} />
              <Tile label="AI product suggestions" value={num(usage.aiProductSuggestions30Days)} />
            </div>
            <div className="admin-charts">
              <BarChart title="Requests per day" points={dayPoints(usage.requestsByDay)} summary={`${num(usage.requests30Days)} in 30 days`} />
              <BarChart title="AI task suggestions per day" points={dayPoints(usage.aiTasksByDay)} summary={`${num(usage.aiTaskSuggestions30Days)} in 30 days`} />
            </div>
            <details className="admin-details">
              <summary>Requests by function</summary>
              <div className="admin-table-wrap">
                <table className="admin-table admin-table--compact">
                  <thead>
                    <tr>
                      <th scope="col">Function</th>
                      <th scope="col" className="admin-num">Requests</th>
                      <th scope="col" className="admin-num">Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.byFunction.map((f) => (
                      <tr key={f.name}>
                        <th scope="row">{f.name}</th>
                        <td className="admin-num">{num(f.invocations)}</td>
                        <td className="admin-num">{num(f.errors)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : null}
      </Section>

      {/* ---------- users ---------- */}
      <Section title="Users" subtitle={`${num(users.total)} accounts · ${num(users.unconfirmed)} haven't confirmed their email`}>
        <UsersTable users={userList} />
      </Section>
    </div>
  )
}
