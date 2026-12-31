import React, { useState } from 'react'
import apiClient from '../services/api'
import { newId, errorMessage } from './projectSectionUtils'
import { PlusIcon, CheckIcon } from './Icons'
import '../styles/ProjectSections.css'

const defaultCurrency = () => {
  try {
    const region = new Intl.Locale(navigator.language || 'en-US').maximize().region
    const map = { US: 'USD', GB: 'GBP', IN: 'INR', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CH: 'CHF', SG: 'SGD', MX: 'MXN' }
    const euro = ['DE', 'FR', 'ES', 'IT', 'NL', 'IE', 'PT', 'BE', 'AT', 'FI', 'GR']
    return map[region] || (euro.includes(region) ? 'EUR' : 'USD')
  } catch {
    return 'USD'
  }
}

const parseAmount = (v) => {
  const n = Number(String(v).replace(/[^0-9.]/g, ''))
  return String(v).trim() === '' || !Number.isFinite(n) ? null : n
}

const ProjectBudget = ({ budget = null, projectId, onUpdate, canEdit = false, isDemo = false }) => {
  const [local, setLocal] = useState(null)
  const [error, setError] = useState(null)
  const [editingTotal, setEditingTotal] = useState(false)
  const [totalInput, setTotalInput] = useState('')
  const [expenseForm, setExpenseForm] = useState(null) // { id, name, amount, paid, isNew }
  const editable = canEdit && !isDemo

  const current = local || budget || {}
  const currency = current.currency || defaultCurrency()
  const expenses = current.expenses || []
  const total = Number.isFinite(current.total) ? current.total : null
  const spent = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const paid = expenses.filter(e => e.paid).reduce((s, e) => s + (Number(e.amount) || 0), 0)
  const remaining = total != null ? total - spent : null
  const over = remaining != null && remaining < 0

  const money = (v) => {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency', currency, maximumFractionDigits: Number.isInteger(v) ? 0 : 2,
      }).format(v)
    } catch {
      return `${currency} ${v.toFixed(2)}`
    }
  }

  // Apply the change on top of the latest saved budget so collaborators' edits aren't lost.
  const writeBudget = async (change) => {
    setError(null)
    const base = { currency, expenses: [], ...(budget || {}) }
    setLocal(change({ ...base, expenses: [...(base.expenses || [])] }))
    try {
      const latestRaw = (await apiClient.getProject(projectId))?.budget || {}
      const latest = { currency, expenses: [], ...latestRaw }
      const next = change({ ...latest, expenses: [...(latest.expenses || [])] })
      if (next.total == null) delete next.total
      await apiClient.updateProject(projectId, { budget: next })
      await onUpdate?.(false)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLocal(null)
    }
  }

  const saveTotal = async (e) => {
    e.preventDefault()
    const value = parseAmount(totalInput)
    setEditingTotal(false)
    await writeBudget(b => ({ ...b, total: value }))
  }

  const saveExpense = async (e) => {
    e.preventDefault()
    const amount = parseAmount(expenseForm.amount)
    const name = expenseForm.name.trim()
    if (!name || amount == null) return
    const item = { id: expenseForm.id, name: name.slice(0, 200), amount, paid: !!expenseForm.paid }
    setExpenseForm(null)
    await writeBudget(b => {
      const i = b.expenses.findIndex(x => x.id === item.id)
      const existing = i >= 0 ? b.expenses[i] : null
      const merged = { ...existing, ...item, addedAt: existing?.addedAt || new Date().toISOString() }
      return { ...b, expenses: i >= 0 ? b.expenses.map(x => (x.id === item.id ? merged : x)) : [...b.expenses, merged] }
    })
  }

  const togglePaid = (id) =>
    writeBudget(b => ({ ...b, expenses: b.expenses.map(x => (x.id === id ? { ...x, paid: !x.paid } : x)) }))

  const deleteExpense = async (id) => {
    if (!window.confirm('Delete this expense?')) return
    setExpenseForm(null)
    await writeBudget(b => ({ ...b, expenses: b.expenses.filter(x => x.id !== id) }))
  }

  return (
    <div className="section-tab">
      {error && <div className="section-error" role="alert">{error}</div>}

      <div className="budget-summary">
        <div className="budget-figures">
          <div>
            <div className="budget-label">Spent</div>
            <div className="budget-spent" data-testid="budget-spent">{money(spent)}</div>
          </div>
          {remaining != null && (
            <div className="budget-right">
              <div className={`budget-label ${over ? 'budget-over' : ''}`}>{over ? 'Over budget' : 'Remaining'}</div>
              <div className={`budget-remaining ${over ? 'budget-over' : ''}`} data-testid="budget-remaining">{money(Math.abs(remaining))}</div>
            </div>
          )}
        </div>
        {total > 0 && (
          <div className="budget-bar" aria-hidden="true">
            <div className={`budget-bar-fill ${over ? 'budget-bar-fill--over' : ''}`} style={{ width: `${Math.min(100, (spent / total) * 100)}%` }} />
          </div>
        )}
        <div className="budget-footer">
          <span>
            {total != null ? `Budget ${money(total)}` : 'No budget set'}
            {expenses.length > 0 && ` · ${money(paid)} paid`}
          </span>
          {editable && !editingTotal && (
            <button type="button" className="section-link-button" onClick={() => { setTotalInput(total != null ? String(total) : ''); setEditingTotal(true) }}>
              {total == null ? 'Set budget' : 'Edit'}
            </button>
          )}
        </div>
        {editingTotal && (
          <form className="budget-total-form" onSubmit={saveTotal}>
            <input
              inputMode="decimal"
              placeholder={`Total budget (${currency})`}
              aria-label="Total budget"
              value={totalInput}
              autoFocus
              onChange={e => setTotalInput(e.target.value)}
            />
            <button type="submit" className="section-primary-button">Save</button>
            <button type="button" className="section-secondary-button" onClick={() => setEditingTotal(false)}>Cancel</button>
          </form>
        )}
      </div>

      <div className="section-tab-header">
        <span className="section-tab-title">Expenses</span>
        {editable && (
          <button
            type="button"
            className="tab-add-button"
            onClick={() => setExpenseForm({ id: newId('exp'), name: '', amount: '', paid: false, isNew: true })}
            aria-label="Add expense"
            title="Add expense"
          >
            <PlusIcon size={18} strokeWidth={2.2} />
          </button>
        )}
      </div>

      {expenseForm && (
        <form className="expense-form" onSubmit={saveExpense}>
          <input
            placeholder="What is it for? e.g. Paint"
            aria-label="Expense name"
            value={expenseForm.name}
            maxLength={200}
            autoFocus
            onChange={e => setExpenseForm({ ...expenseForm, name: e.target.value })}
          />
          <input
            inputMode="decimal"
            placeholder={`Amount (${currency})`}
            aria-label="Amount"
            value={expenseForm.amount}
            onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })}
          />
          <label className="expense-paid-toggle">
            <input type="checkbox" checked={expenseForm.paid} onChange={e => setExpenseForm({ ...expenseForm, paid: e.target.checked })} />
            Paid
          </label>
          <div className="expense-form-actions">
            {!expenseForm.isNew && (
              <button type="button" className="section-danger-button" onClick={() => deleteExpense(expenseForm.id)}>Delete</button>
            )}
            <span className="section-spacer" />
            <button type="button" className="section-secondary-button" onClick={() => setExpenseForm(null)}>Cancel</button>
            <button
              type="submit"
              className="section-primary-button"
              disabled={!expenseForm.name.trim() || parseAmount(expenseForm.amount) == null}
            >
              Save
            </button>
          </div>
        </form>
      )}

      {expenses.length === 0 && !expenseForm ? (
        <p className="section-muted">
          {editable ? "Add what you've spent or plan to spend. Tick items once they're paid." : 'No expenses yet.'}
        </p>
      ) : (
        <ul className="expenses-list">
          {expenses.map(x => (
            <li key={x.id} className="expense-row">
              <button
                type="button"
                className={`expense-check ${x.paid ? 'expense-check--paid' : ''}`}
                onClick={() => editable && togglePaid(x.id)}
                disabled={!editable}
                aria-label={x.paid ? `Mark ${x.name} as not paid` : `Mark ${x.name} as paid`}
              >
                {x.paid ? <CheckIcon size={13} strokeWidth={3} /> : ''}
              </button>
              <button
                type="button"
                className="expense-main"
                onClick={() => editable && setExpenseForm({ id: x.id, name: x.name, amount: String(x.amount), paid: !!x.paid, isNew: false })}
                disabled={!editable}
              >
                <span className="expense-name">{x.name}</span>
                {x.paid && <span className="expense-paid-label">Paid</span>}
              </button>
              <span className="expense-amount">{money(Number(x.amount) || 0)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default ProjectBudget
