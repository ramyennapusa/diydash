import React, { useState } from 'react'
import apiClient from '../services/api'
import { newId, errorMessage } from './projectSectionUtils'
import { PlusIcon, CheckIcon, PaperclipIcon, XIcon } from './Icons'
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

const RECEIPT_MAX_BYTES = 10 * 1024 * 1024
const RECEIPT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp']
const RECEIPT_ACCEPT = '.pdf,.jpg,.jpeg,.png,.heic,.webp,application/pdf,image/jpeg,image/png,image/heic,image/webp'

const receiptType = (file) => {
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  const byExt = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', webp: 'image/webp' }[ext]
  const type = byExt || (file.type || '').toLowerCase()
  return RECEIPT_TYPES.includes(type) ? type : null
}

const parseAmount = (v) => {
  const n = Number(String(v).replace(/[^0-9.]/g, ''))
  return String(v).trim() === '' || !Number.isFinite(n) ? null : n
}

const ProjectBudget = ({ budget = null, documents = [], projectId, onUpdate, canEdit = false, isDemo = false }) => {
  const [local, setLocal] = useState(null)
  // Receipt being uploaded for the open form, and the expense whose receipt is opening.
  const [receiptBusy, setReceiptBusy] = useState(false)
  const [receiptError, setReceiptError] = useState(null)
  const [openingReceiptId, setOpeningReceiptId] = useState(null)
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

  const receiptName = (id) => documents.find(d => d.id === id)?.name || 'Receipt'

  /** Deletes receipt files no longer attached to an expense (best effort). */
  const deleteReceipts = async (ids) => {
    for (const id of ids) {
      try { await apiClient.deleteDocument(projectId, id) } catch { /* left for later clean-up */ }
    }
    if (ids.length) await onUpdate?.(false)
  }

  const openReceipt = async (id) => {
    setError(null)
    // Open the tab inside the click so pop-up blockers allow it, then point it at the link.
    const win = window.open('', '_blank')
    setOpeningReceiptId(id)
    try {
      const url = await apiClient.getDocumentUrl(projectId, id)
      if (win) { win.opener = null; win.location.href = url } else { window.location.href = url }
    } catch (err) {
      win?.close()
      setError(errorMessage(err))
    } finally {
      setOpeningReceiptId(null)
    }
  }

  const openForm = (form) => {
    setReceiptError(null)
    setExpenseForm({ uploaded: [], originalReceiptId: form.receiptId || null, ...form })
  }

  const attachReceipt = async (file) => {
    if (!file) return
    setReceiptError(null)
    const type = receiptType(file)
    if (!type) { setReceiptError('Receipts can be a photo (JPEG, PNG, HEIC, WebP) or a PDF.'); return }
    if (file.size > RECEIPT_MAX_BYTES) { setReceiptError('Receipts can be up to 10 MB.'); return }
    setReceiptBusy(true)
    try {
      const doc = await apiClient.uploadDocument(projectId, file, { kind: 'receipt' })
      setExpenseForm(f => f && { ...f, receiptId: doc.id, receiptName: doc.name || file.name, uploaded: [...f.uploaded, doc.id] })
    } catch (err) {
      setReceiptError(errorMessage(err))
    } finally {
      setReceiptBusy(false)
    }
  }

  const cancelForm = () => {
    const uploaded = expenseForm?.uploaded || []
    setExpenseForm(null)
    deleteReceipts(uploaded)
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
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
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
    const form = expenseForm
    const item = { id: form.id, name: name.slice(0, 200), amount, paid: !!form.paid, receiptId: form.receiptId || null }
    setExpenseForm(null)
    const saved = await writeBudget(b => {
      const i = b.expenses.findIndex(x => x.id === item.id)
      const existing = i >= 0 ? b.expenses[i] : null
      const merged = { ...existing, ...item, addedAt: existing?.addedAt || new Date().toISOString() }
      if (!merged.receiptId) delete merged.receiptId
      return { ...b, expenses: i >= 0 ? b.expenses.map(x => (x.id === item.id ? merged : x)) : [...b.expenses, merged] }
    })
    // Replaced / removed receipts go once the expense is saved; unsaved uploads always go.
    const candidates = saved ? [...form.uploaded, form.originalReceiptId] : form.uploaded
    await deleteReceipts([...new Set(candidates.filter(id => id && id !== (saved ? item.receiptId : form.originalReceiptId)))])
  }

  const togglePaid = (id) =>
    writeBudget(b => ({ ...b, expenses: b.expenses.map(x => (x.id === id ? { ...x, paid: !x.paid } : x)) }))

  const deleteExpense = async (id) => {
    if (!window.confirm('Delete this expense?')) return
    const form = expenseForm
    setExpenseForm(null)
    const receipts = [...(form?.uploaded || []), expenses.find(x => x.id === id)?.receiptId].filter(Boolean)
    if (await writeBudget(b => ({ ...b, expenses: b.expenses.filter(x => x.id !== id) }))) {
      await deleteReceipts([...new Set(receipts)])
    }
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
            onClick={() => openForm({ id: newId('exp'), name: '', amount: '', paid: false, isNew: true })}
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
          <div className="expense-receipt">
            {receiptBusy ? (
              <span className="expense-receipt-status">Uploading receipt…</span>
            ) : expenseForm.receiptId ? (
              <>
                <button type="button" className="expense-receipt-chip" onClick={() => openReceipt(expenseForm.receiptId)} title="View receipt">
                  <PaperclipIcon size={15} />
                  <span>{expenseForm.receiptName || receiptName(expenseForm.receiptId)}</span>
                </button>
                <button
                  type="button"
                  className="expense-receipt-remove"
                  onClick={() => setExpenseForm({ ...expenseForm, receiptId: null, receiptName: null })}
                  aria-label="Remove receipt"
                  title="Remove receipt"
                >
                  <XIcon size={14} />
                </button>
              </>
            ) : (
              <label className="expense-receipt-add">
                <PaperclipIcon size={15} />
                <span>Add receipt <span className="expense-receipt-hint">(optional · photo or PDF)</span></span>
                <input
                  type="file"
                  accept={RECEIPT_ACCEPT}
                  aria-label="Add receipt"
                  onChange={e => { attachReceipt(e.target.files?.[0]); e.target.value = '' }}
                />
              </label>
            )}
            {receiptError && <span className="expense-receipt-error" role="alert">{receiptError}</span>}
          </div>
          <div className="expense-form-actions">
            {!expenseForm.isNew && (
              <button type="button" className="section-danger-button" onClick={() => deleteExpense(expenseForm.id)}>Delete</button>
            )}
            <span className="section-spacer" />
            <button type="button" className="section-secondary-button" onClick={cancelForm}>Cancel</button>
            <button
              type="submit"
              className="section-primary-button"
              disabled={receiptBusy || !expenseForm.name.trim() || parseAmount(expenseForm.amount) == null}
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
                onClick={() => editable && openForm({ id: x.id, name: x.name, amount: String(x.amount), paid: !!x.paid, receiptId: x.receiptId || null, isNew: false })}
                disabled={!editable}
              >
                <span className="expense-name">{x.name}</span>
                {x.paid && <span className="expense-paid-label">Paid</span>}
              </button>
              {x.receiptId && (
                <button
                  type="button"
                  className="expense-receipt-link"
                  onClick={() => openReceipt(x.receiptId)}
                  disabled={openingReceiptId === x.receiptId}
                  aria-label={`View receipt for ${x.name}`}
                  title="View receipt"
                >
                  <PaperclipIcon size={16} />
                </button>
              )}
              <span className="expense-amount">{money(Number(x.amount) || 0)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default ProjectBudget
