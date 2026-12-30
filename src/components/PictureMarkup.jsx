import { useRef, useState } from 'react'
import '../styles/PictureMarkup.css'
import {
  CANVAS_WIDTH, MARKUP_COLORS, MAX_TEXT_LENGTH, STROKE_SCREEN_PX, TEXT_SCREEN_PX,
  newMarkupId, outlineFor, simplifyPoints, strokePath,
} from '../utils/markup'

const DRAG_THRESHOLD = 6

function Stroke({ item }) {
  return (
    <path
      d={strokePath(item.points)}
      fill="none"
      stroke={item.color}
      strokeWidth={item.width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}

function Text({ item, editing, selected }) {
  // Approximate box: makes the text easy to grab and shows which one is selected.
  const width = Math.max(item.text.length, 1) * item.size * 0.58
  return (
    <g data-text-id={item.id}>
      {editing && (
        <rect
          x={item.x - 8}
          y={item.y - item.size}
          width={width + 16}
          height={item.size * 1.35}
          rx="6"
          className={`markup-text-box${selected ? ' markup-text-box--selected' : ''}`}
        />
      )}
      <text
        x={item.x}
        y={item.y}
        fontSize={item.size}
        fill={item.color}
        stroke={outlineFor(item.color)}
        strokeWidth={item.size * 0.14}
        className="markup-text"
      >
        {item.text}
      </text>
    </g>
  )
}

/** The markup drawn over a picture. `aspect` is the picture's height ÷ width. */
export function MarkupLayer({ aspect, items, editing = false, tool, color, selectedId, dispatch, textInputRef }) {
  const [liveStroke, setLiveStroke] = useState(null)
  const gestureRef = useRef(null)
  const height = CANVAS_WIDTH * aspect

  const toCanvas = (e) => {
    const matrix = e.currentTarget.getScreenCTM()
    if (!matrix) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    return {
      x: Math.max(0, Math.min(CANVAS_WIDTH, p.x)),
      y: Math.max(0, Math.min(height, p.y)),
      unitsPerPx: 1 / (matrix.a || 1),
    }
  }

  const handlePointerDown = (e) => {
    if (gestureRef.current || !e.isPrimary || e.button !== 0) return
    const p = toCanvas(e)
    if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    if (tool === 'pencil') {
      const stroke = { color, width: Math.round(STROKE_SCREEN_PX * p.unitsPerPx), points: [p.x, p.y] }
      gestureRef.current = { pointerId: e.pointerId, stroke }
      setLiveStroke(stroke)
      return
    }
    const id = e.target.closest('[data-text-id]')?.getAttribute('data-text-id')
    const item = id && items.find(i => i.id === id)
    if (item) dispatch({ type: 'select', id })
    gestureRef.current = { pointerId: e.pointerId, start: p, item, dragging: false }
  }

  const handlePointerMove = (e) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== e.pointerId) return
    const p = toCanvas(e)
    if (!p) return
    if (gesture.stroke) {
      gesture.stroke.points.push(p.x, p.y)
      setLiveStroke({ ...gesture.stroke })
    } else if (gesture.item) {
      const dx = p.x - gesture.start.x
      const dy = p.y - gesture.start.y
      if (!gesture.dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      gesture.dragging = true
      dispatch({
        type: 'changeText',
        patch: { x: Math.round(gesture.item.x + dx), y: Math.round(gesture.item.y + dy) },
      })
    }
  }

  const handlePointerUp = (e) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== e.pointerId) return
    gestureRef.current = null
    if (gesture.stroke) {
      const { width, points } = gesture.stroke
      setLiveStroke(null)
      dispatch({
        type: 'add',
        item: { id: newMarkupId(), type: 'stroke', color, width, points: simplifyPoints(points) },
      })
      return
    }
    if (!gesture.item) {
      dispatch({
        type: 'add',
        item: {
          id: newMarkupId(), type: 'text', color, size: Math.round(TEXT_SCREEN_PX * gesture.start.unitsPerPx), text: '',
          x: Math.round(gesture.start.x), y: Math.round(gesture.start.y),
        },
      })
    }
    // Focus inside the tap itself, or phones won't open the keyboard.
    textInputRef.current?.focus()
  }

  const handlePointerCancel = () => {
    gestureRef.current = null
    setLiveStroke(null)
  }

  return (
    <svg
      className={`markup-layer${editing ? ` markup-layer--editing markup-layer--${tool}` : ''}`}
      viewBox={`0 0 ${CANVAS_WIDTH} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Picture markup"
      {...(editing ? {
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerCancel,
        onMouseDown: (e) => e.preventDefault(), // keep focus in the text box
      } : {})}
    >
      {items.map(item => (item.type === 'stroke'
        ? <Stroke key={item.id} item={item} />
        : <Text key={item.id} item={item} editing={editing && tool === 'text'} selected={item.id === selectedId} />
      ))}
      {liveStroke && <Stroke item={liveStroke} />}
    </svg>
  )
}

export function MarkupToolbar({
  tool, onToolChange, color, onColorChange, selectedText, dispatch, textInputRef,
  canUndo, saving, error, onCancel, onSave,
}) {
  return (
    <div className="markup-toolbar" role="toolbar" aria-label="Markup tools">
      <div className="markup-toolbar-row">
        <button
          type="button"
          className={`markup-tool${tool === 'pencil' ? ' markup-tool--on' : ''}`}
          aria-pressed={tool === 'pencil'}
          onClick={() => onToolChange('pencil')}
        >
          ✏️ Pencil
        </button>
        <button
          type="button"
          className={`markup-tool${tool === 'text' ? ' markup-tool--on' : ''}`}
          aria-pressed={tool === 'text'}
          onClick={() => onToolChange('text')}
        >
          <strong>T</strong> Text
        </button>
        <div className="markup-colors" role="group" aria-label="Colour">
          {MARKUP_COLORS.map(c => (
            <button
              key={c.value}
              type="button"
              className={`markup-color${color === c.value ? ' markup-color--on' : ''}`}
              style={{ background: c.value }}
              aria-label={c.name}
              aria-pressed={color === c.value}
              title={c.name}
              onClick={() => onColorChange(c.value)}
            />
          ))}
        </div>
        <button type="button" className="markup-tool" onClick={() => dispatch({ type: 'undo' })} disabled={!canUndo || saving}>
          ↩ Undo
        </button>
        <button type="button" className="markup-tool" onClick={onCancel} disabled={saving}>Cancel</button>
        <button type="button" className="markup-tool markup-tool--save" onClick={onSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
      {tool === 'text' && (
        <input
          ref={textInputRef}
          type="text"
          className="markup-text-input"
          aria-label="Markup text"
          placeholder={selectedText ? 'Type your text' : 'Click the picture to place text'}
          maxLength={MAX_TEXT_LENGTH}
          readOnly={!selectedText}
          value={selectedText?.text ?? ''}
          onChange={(e) => dispatch({ type: 'changeText', patch: { text: e.target.value } })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) dispatch({ type: 'finishText' })
          }}
        />
      )}
      {error && <div className="markup-error" role="alert">{error}</div>}
    </div>
  )
}
