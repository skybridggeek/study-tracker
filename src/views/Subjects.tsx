import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import {
  SUBJECT_COLORS,
  colorWithAlpha,
  formatDuration,
  initials,
  subjectTotalSeconds,
  subjectWeekSeconds,
  uid,
} from '../lib'
import type { StudySession, Subject } from '../types'

interface SubjectsProps {
  subjects: Subject[]
  sessions: StudySession[]
  now: Date
  onSaveSubject: (subject: Subject) => void
  onDeleteSubject: (subjectId: string) => void
}

interface SubjectModalProps {
  initial: Subject | null
  existingNames: string[]
  onCancel: () => void
  onSubmit: (subject: Subject) => void
}

function SubjectModal({
  initial,
  existingNames,
  onCancel,
  onSubmit,
}: SubjectModalProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [color, setColor] = useState(initial?.color ?? SUBJECT_COLORS[0])
  const [weeklyHours, setWeeklyHours] = useState(
    initial && initial.weeklyGoalMinutes > 0
      ? String(Number((initial.weeklyGoalMinutes / 60).toFixed(2)))
      : '',
  )
  const [error, setError] = useState('')

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onCancel])

  const palette = SUBJECT_COLORS.includes(color)
    ? SUBJECT_COLORS
    : [color, ...SUBJECT_COLORS]

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Give the subject a name.')
      return
    }
    if (
      existingNames.some(
        (existing) => existing.toLowerCase() === trimmed.toLowerCase(),
      )
    ) {
      setError('You already have a subject with that name.')
      return
    }
    let goalMinutes = 0
    if (weeklyHours.trim() !== '') {
      const hours = Number(weeklyHours)
      if (!Number.isFinite(hours) || hours < 0 || hours > 168) {
        setError('Weekly goal must be between 0 and 168 hours.')
        return
      }
      goalMinutes = Math.round(hours * 60)
    }
    onSubmit({
      id: initial?.id ?? uid('subject'),
      name: trimmed,
      color,
      weeklyGoalMinutes: goalMinutes,
      createdAt: initial?.createdAt ?? Date.now(),
    })
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="subject-modal-title"
      >
        <div className="modal-head">
          <h2 id="subject-modal-title">
            {initial ? 'Edit subject' : 'New subject'}
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={onCancel}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <form className="modal-form" onSubmit={handleSubmit}>
          <label className="field">
            <span className="field-label">Name</span>
            <input
              type="text"
              className="input"
              autoFocus
              maxLength={40}
              placeholder="e.g. Organic Chemistry"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setError('')
              }}
            />
          </label>

          <div className="field">
            <span className="field-label">Color</span>
            <div className="swatch-row">
              {palette.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  className={`swatch${swatch === color ? ' is-active' : ''}`}
                  style={{ background: swatch }}
                  aria-label={`Choose color ${swatch}`}
                  aria-pressed={swatch === color}
                  onClick={() => setColor(swatch)}
                />
              ))}
            </div>
          </div>

          <label className="field">
            <span className="field-label">
              Weekly goal <span className="field-hint">(hours, optional)</span>
            </span>
            <input
              type="number"
              className="input"
              min="0"
              max="168"
              step="0.5"
              placeholder="e.g. 5"
              value={weeklyHours}
              onChange={(event) => {
                setWeeklyHours(event.target.value)
                setError('')
              }}
            />
          </label>

          {error && <p className="form-error">{error}</p>}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {initial ? 'Save changes' : 'Add subject'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function Subjects({
  subjects,
  sessions,
  now,
  onSaveSubject,
  onDeleteSubject,
}: SubjectsProps) {
  const [editing, setEditing] = useState<Subject | 'new' | null>(null)

  const requestDelete = (subject: Subject) => {
    const count = sessions.filter(
      (session) => session.subjectId === subject.id,
    ).length
    const detail =
      count > 0
        ? ` Its ${count} ${count === 1 ? 'session' : 'sessions'} will also be deleted.`
        : ''
    if (window.confirm(`Delete "${subject.name}"?${detail}`)) {
      onDeleteSubject(subject.id)
    }
  }

  return (
    <div className="view-stack">
      <header className="page-head">
        <div>
          <h1>Subjects</h1>
          <p>Organize your courses and set gentle weekly targets.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setEditing('new')}
        >
          <Icon name="plus" size={17} />
          New subject
        </button>
      </header>

      {subjects.length === 0 ? (
        <div className="card empty-state">
          <span className="empty-icon">
            <Icon name="subjects" size={26} />
          </span>
          <p className="empty-title">No subjects yet</p>
          <p className="empty-text">
            Add the courses or topics you study to organize sessions and track
            weekly goals.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setEditing('new')}
          >
            <Icon name="plus" size={17} />
            Add your first subject
          </button>
        </div>
      ) : (
        <div className="subjects-grid">
          {subjects.map((subject) => {
            const weekSeconds = subjectWeekSeconds(
              sessions,
              subject.id,
              now,
            )
            const totalSeconds = subjectTotalSeconds(sessions, subject.id)
            const count = sessions.filter(
              (session) => session.subjectId === subject.id,
            ).length
            const goalSeconds = subject.weeklyGoalMinutes * 60
            const progress =
              goalSeconds > 0
                ? Math.min(1, weekSeconds / goalSeconds)
                : 0
            const reached = goalSeconds > 0 && weekSeconds >= goalSeconds
            return (
              <article
                className="card subject-card"
                key={subject.id}
                style={
                  {
                    '--subject-color': subject.color,
                    '--subject-soft': colorWithAlpha(subject.color, 0.14),
                  } as CSSProperties
                }
              >
                <div className="subject-card-top">
                  <span className="subject-avatar">
                    {initials(subject.name)}
                  </span>
                  <div className="subject-card-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${subject.name}`}
                      title="Edit subject"
                      onClick={() => setEditing(subject)}
                    >
                      <Icon name="pencil" size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={`Delete ${subject.name}`}
                      title="Delete subject"
                      onClick={() => requestDelete(subject)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </div>
                <div className="subject-card-body">
                  <h2>{subject.name}</h2>
                  <p className="subject-card-meta">
                    {formatDuration(totalSeconds)} total · {count}{' '}
                    {count === 1 ? 'session' : 'sessions'}
                  </p>
                </div>
                <div className="subject-goal">
                  {goalSeconds > 0 ? (
                    <>
                      <div className="subject-goal-head">
                        <span>
                          {reached ? 'Weekly goal reached' : 'This week'}
                        </span>
                        <strong>
                          {formatDuration(weekSeconds)} /{' '}
                          {formatDuration(goalSeconds)}
                        </strong>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{
                            width: `${progress * 100}%`,
                            background: subject.color,
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <span className="muted">
                      This week: {formatDuration(weekSeconds)} · no weekly goal
                    </span>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {editing !== null && (
        <SubjectModal
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          existingNames={subjects
            .filter((subject) => editing === 'new' || subject.id !== editing.id)
            .map((subject) => subject.name)}
          onCancel={() => setEditing(null)}
          onSubmit={(subject) => {
            onSaveSubject(subject)
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
