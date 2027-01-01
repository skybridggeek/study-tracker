import { useEffect, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import {
  colorWithAlpha,
  dateFromInputs,
  dayKey,
  formatDuration,
  formatTime,
  relativeDayLabel,
  sortedSessions,
  subjectById,
  sumSeconds,
  todayKey,
  uid,
} from '../lib'
import type { StudySession, Subject, ViewName } from '../types'

interface HistoryProps {
  sessions: StudySession[]
  subjects: Subject[]
  now: Date
  onAddSession: (session: StudySession) => void
  onDeleteSession: (sessionId: string) => void
  onNavigate: (view: ViewName) => void
}

interface SessionModalProps {
  subjects: Subject[]
  now: Date
  onCancel: () => void
  onSubmit: (session: StudySession) => void
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0')
}

function SessionModal({
  subjects,
  now,
  onCancel,
  onSubmit,
}: SessionModalProps) {
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? '')
  const [dateValue, setDateValue] = useState(todayKey(now))
  const [timeValue, setTimeValue] = useState(
    `${twoDigits(now.getHours())}:${twoDigits(now.getMinutes())}`,
  )
  const [minutes, setMinutes] = useState('30')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onCancel])

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!subjectId || !subjects.some((subject) => subject.id === subjectId)) {
      setError('Choose a subject.')
      return
    }
    const started = dateFromInputs(dateValue, timeValue)
    if (!started) {
      setError('Enter a valid date and start time.')
      return
    }
    if (started.getTime() > Date.now() + 5 * 60 * 1000) {
      setError("A session can't start in the future.")
      return
    }
    const durationMinutes = Number(minutes)
    if (
      !Number.isFinite(durationMinutes) ||
      durationMinutes < 1 ||
      durationMinutes > 1440
    ) {
      setError('Duration must be between 1 and 1440 minutes.')
      return
    }
    onSubmit({
      id: uid('session'),
      subjectId,
      startedAt: started.toISOString(),
      durationSeconds: Math.round(durationMinutes * 60),
      note: note.trim().slice(0, 500),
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
        aria-labelledby="session-modal-title"
      >
        <div className="modal-head">
          <h2 id="session-modal-title">Log a session</h2>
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
            <span className="field-label">Subject</span>
            <select
              className="select"
              value={subjectId}
              onChange={(event) => {
                setSubjectId(event.target.value)
                setError('')
              }}
            >
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </label>
          <div className="form-row">
            <label className="field">
              <span className="field-label">Date</span>
              <input
                type="date"
                className="input"
                max={todayKey(now)}
                value={dateValue}
                onChange={(event) => {
                  setDateValue(event.target.value)
                  setError('')
                }}
              />
            </label>
            <label className="field">
              <span className="field-label">Start time</span>
              <input
                type="time"
                className="input"
                value={timeValue}
                onChange={(event) => {
                  setTimeValue(event.target.value)
                  setError('')
                }}
              />
            </label>
          </div>
          <label className="field">
            <span className="field-label">Duration (minutes)</span>
            <input
              type="number"
              className="input"
              min="1"
              max="1440"
              step="1"
              value={minutes}
              onChange={(event) => {
                setMinutes(event.target.value)
                setError('')
              }}
            />
          </label>
          <label className="field">
            <span className="field-label">
              Note <span className="field-hint">(optional)</span>
            </span>
            <input
              type="text"
              className="input"
              maxLength={120}
              placeholder="e.g. Practice questions 1-20"
              value={note}
              onChange={(event) => setNote(event.target.value)}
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
              Add session
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function History({
  sessions,
  subjects,
  now,
  onAddSession,
  onDeleteSession,
  onNavigate,
}: HistoryProps) {
  const [filter, setFilter] = useState('all')
  const [adding, setAdding] = useState(false)

  const activeFilter =
    filter === 'all' || subjects.some((subject) => subject.id === filter)
      ? filter
      : 'all'

  const filtered = sortedSessions(
    activeFilter === 'all'
      ? sessions
      : sessions.filter((session) => session.subjectId === activeFilter),
  )
  const totalSeconds = sumSeconds(filtered)

  const groups: {
    key: string
    date: Date
    sessions: StudySession[]
  }[] = []
  filtered.forEach((session) => {
    const date = new Date(session.startedAt)
    const key = dayKey(date)
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.sessions.push(session)
    } else {
      groups.push({ key, date, sessions: [session] })
    }
  })

  const requestDelete = (session: StudySession) => {
    if (window.confirm('Delete this study session?')) {
      onDeleteSession(session.id)
    }
  }

  return (
    <div className="view-stack">
      <header className="page-head">
        <div>
          <h1>History</h1>
          <p>Every focus session you have logged, grouped by day.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={subjects.length === 0}
          onClick={() => setAdding(true)}
        >
          <Icon name="plus" size={17} />
          Log a session
        </button>
      </header>

      {sessions.length === 0 ? (
        <div className="card empty-state">
          <span className="empty-icon">
            <Icon name="history" size={26} />
          </span>
          <p className="empty-title">Nothing logged yet</p>
          <p className="empty-text">
            Finish a focus timer, or add a session you completed earlier by hand.
          </p>
          <div className="empty-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('focus')}
            >
              <Icon name="timer" size={17} />
              Start focusing
            </button>
            {subjects.length > 0 && (
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => setAdding(true)}
              >
                <Icon name="plus" size={16} />
                Add manually
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="card history-toolbar">
            <label className="toolbar-filter">
              <Icon name="subjects" size={17} />
              <select
                className="select select-bare"
                aria-label="Filter by subject"
                value={activeFilter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="all">All subjects</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </label>
            <span className="toolbar-summary">
              {filtered.length}{' '}
              {filtered.length === 1 ? 'session' : 'sessions'} ·{' '}
              {formatDuration(totalSeconds)}
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="card empty-state">
              <span className="empty-icon">
                <Icon name="history" size={24} />
              </span>
              <p className="empty-title">No sessions for this subject</p>
              <p className="empty-text">
                Try another subject or log a new session.
              </p>
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => setFilter('all')}
              >
                Show all subjects
              </button>
            </div>
          ) : (
            <div className="day-groups">
              {groups.map((group) => (
                <section className="day-group" key={group.key}>
                  <div className="day-head">
                    <h2>{relativeDayLabel(group.date, now)}</h2>
                    <span>{formatDuration(sumSeconds(group.sessions))}</span>
                  </div>
                  <div className="card session-table">
                    {group.sessions.map((session) => {
                      const subject = subjectById(
                        subjects,
                        session.subjectId,
                      )
                      const color = subject?.color ?? '#6558f5'
                      const end = new Date(
                        new Date(session.startedAt).getTime() +
                          session.durationSeconds * 1000,
                      )
                      return (
                        <div className="history-row" key={session.id}>
                          <span
                            className="subject-avatar sm"
                            style={{
                              background: colorWithAlpha(color, 0.16),
                              color,
                            }}
                          >
                            <Icon name="book" size={15} />
                          </span>
                          <div className="session-main">
                            <p className="session-subject">
                              {subject?.name ?? 'Deleted subject'}
                            </p>
                            <p className="session-meta">
                              {formatTime(session.startedAt)} –{' '}
                              {formatTime(end.toISOString())}
                              {session.note ? ` · ${session.note}` : ''}
                            </p>
                          </div>
                          <span className="duration-pill">
                            {formatDuration(session.durationSeconds)}
                          </span>
                          <button
                            type="button"
                            className="icon-btn danger"
                            aria-label="Delete session"
                            title="Delete session"
                            onClick={() => requestDelete(session)}
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {adding && (
        <SessionModal
          subjects={subjects}
          now={now}
          onCancel={() => setAdding(false)}
          onSubmit={(session) => {
            onAddSession(session)
            setAdding(false)
          }}
        />
      )}
    </div>
  )
}
