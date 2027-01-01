import { Icon } from '../components/Icon'
import {
  COUNTDOWN_PRESETS,
  colorWithAlpha,
  currentStreak,
  formatClock,
  formatDuration,
  formatTime,
  sessionsInWeek,
  sessionsOnDay,
  sortedSessions,
  subjectById,
  sumSeconds,
} from '../lib'
import type {
  StudySession,
  Subject,
  TimerMode,
  TimerState,
  ViewName,
} from '../types'

interface FocusProps {
  subjects: Subject[]
  sessions: StudySession[]
  timer: TimerState
  elapsedSeconds: number
  now: Date
  onUpdateTimer: (updater: (timer: TimerState) => TimerState) => void
  onSaveSession: (
    subjectId: string,
    durationSeconds: number,
    note: string,
  ) => void
  onNavigate: (view: ViewName) => void
}

const RING_RADIUS = 126
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

export function Focus({
  subjects,
  sessions,
  timer,
  elapsedSeconds,
  now,
  onUpdateTimer,
  onSaveSession,
  onNavigate,
}: FocusProps) {
  const subject = subjectById(subjects, timer.subjectId)
  const running = timer.runningSince !== null
  const elapsed = elapsedSeconds
  const locked = running || elapsed > 0.5 || timer.completed
  const remaining = Math.max(0, timer.targetSeconds - elapsed)
  const displaySeconds =
    timer.mode === 'countdown' ? Math.ceil(remaining) : Math.floor(elapsed)
  const ringProgress =
    timer.mode === 'countdown'
      ? Math.min(1, elapsed / timer.targetSeconds)
      : elapsed > 0
        ? (elapsed % 60) / 60
        : 0

  const todaySessions = sortedSessions(sessionsOnDay(sessions, now))
  const todaySeconds = sumSeconds(todaySessions)
  const weekSessions = sessionsInWeek(sessions, now)
  const weekSeconds = sumSeconds(weekSessions)
  const streak = currentStreak(sessions, now)
  const canSave =
    Boolean(timer.subjectId) &&
    (timer.completed || elapsed >= 1)

  const setMode = (mode: TimerMode) => {
    if (locked) return
    onUpdateTimer((current) => ({
      ...current,
      mode,
      targetSeconds:
        mode === 'countdown' && current.mode !== 'countdown'
          ? 25 * 60
          : current.targetSeconds,
      elapsedBefore: 0,
      runningSince: null,
      completed: false,
    }))
  }

  const toggleRunning = () => {
    if (!timer.subjectId) return
    if (running) {
      onUpdateTimer((current) => {
        if (current.runningSince === null) return current
        const nextElapsed =
          current.elapsedBefore + (Date.now() - current.runningSince) / 1000
        return {
          ...current,
          elapsedBefore:
            current.mode === 'countdown'
              ? Math.min(nextElapsed, current.targetSeconds)
              : nextElapsed,
          runningSince: null,
        }
      })
      return
    }
    onUpdateTimer((current) => ({
      ...current,
      elapsedBefore:
        current.mode === 'countdown' &&
        current.elapsedBefore >= current.targetSeconds
          ? 0
          : current.elapsedBefore,
      runningSince: Date.now(),
      completed: false,
    }))
  }

  const resetTimer = () => {
    if (elapsed >= 1 && !timer.completed) {
      const confirmed = window.confirm(
        'Discard this timer and start over? The time will not be saved.',
      )
      if (!confirmed) return
    }
    onUpdateTimer((current) => ({
      ...current,
      elapsedBefore: 0,
      runningSince: null,
      completed: false,
      note: '',
    }))
  }

  const saveSession = () => {
    if (!timer.subjectId || !canSave) return
    const seconds = timer.completed
      ? timer.targetSeconds
      : Math.max(1, Math.round(elapsed))
    onSaveSession(timer.subjectId, seconds, timer.note.trim())
  }

  const statusLabel = timer.completed
    ? 'Session complete'
    : running
      ? timer.mode === 'countdown'
        ? 'Focusing'
        : 'Stopwatch running'
      : elapsed >= 1
        ? 'Paused'
        : timer.mode === 'countdown'
          ? `${Math.round(timer.targetSeconds / 60)} minute focus`
          : 'Stopwatch ready'

  return (
    <div className="view-stack">
      <header className="page-head">
        <div>
          <h1>Focus</h1>
          <p>Choose a subject, start the clock, and let the rest wait.</p>
        </div>
        <span className="badge badge-soft">
          <Icon name="clock" size={15} />
          {formatDuration(todaySeconds)} today
        </span>
      </header>

      <div className="focus-grid">
        <section className="card timer-card">
          <div className="timer-top">
            <label className="field field-inline">
              <span className="field-label">Subject</span>
              {subjects.length === 0 ? (
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => onNavigate('subjects')}
                >
                  <Icon name="plus" size={15} />
                  Add a subject first
                </button>
              ) : (
                <select
                  className="select subject-select"
                  value={timer.subjectId ?? ''}
                  disabled={locked}
                  onChange={(event) =>
                    onUpdateTimer((current) => ({
                      ...current,
                      subjectId: event.target.value || null,
                    }))
                  }
                >
                  {subjects.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </label>

            <div className="segmented" role="group" aria-label="Timer mode">
              <button
                type="button"
                className={timer.mode === 'stopwatch' ? 'is-active' : ''}
                disabled={locked}
                onClick={() => setMode('stopwatch')}
              >
                Stopwatch
              </button>
              <button
                type="button"
                className={timer.mode === 'countdown' ? 'is-active' : ''}
                disabled={locked}
                onClick={() => setMode('countdown')}
              >
                Pomodoro
              </button>
            </div>
          </div>

          {timer.mode === 'countdown' && (
            <div className="preset-row">
              <span className="preset-label">Duration</span>
              {COUNTDOWN_PRESETS.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  className={`preset-chip${
                    timer.targetSeconds === minutes * 60 ? ' is-active' : ''
                  }`}
                  disabled={locked}
                  onClick={() =>
                    onUpdateTimer((current) => ({
                      ...current,
                      targetSeconds: minutes * 60,
                      elapsedBefore: 0,
                      completed: false,
                    }))
                  }
                >
                  {minutes} min
                </button>
              ))}
            </div>
          )}

          <div className={`timer-ring-wrap${running ? ' is-running' : ''}`}>
            <svg
              className="timer-ring"
              viewBox="0 0 300 300"
              width="300"
              height="300"
              aria-hidden="true"
            >
              <circle
                className="timer-ring-track"
                cx="150"
                cy="150"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="10"
              />
              <circle
                className={`timer-ring-progress${
                  subject ? '' : ' is-muted'
                }`}
                cx="150"
                cy="150"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={
                  RING_CIRCUMFERENCE * (1 - ringProgress)
                }
                transform="rotate(-90 150 150)"
                style={
                  subject
                    ? { stroke: subject.color }
                    : undefined
                }
              />
            </svg>
            <div className="timer-face">
              <div className="timer-subject">
                {subject && (
                  <span
                    className="dot"
                    style={{ background: subject.color }}
                  />
                )}
                {subject?.name ?? 'Pick a subject'}
              </div>
              <div
                className="timer-display"
                role="timer"
                aria-live="off"
              >
                {formatClock(displaySeconds)}
              </div>
              <div
                className={`timer-status${
                  timer.completed ? ' is-complete' : ''
                }`}
              >
                {timer.completed && <Icon name="sparkles" size={15} />}
                {statusLabel}
              </div>
            </div>
          </div>

          {timer.completed && (
            <div className="complete-banner">
              <Icon name="check" size={17} />
              Great focus! Save this session to add it to your log.
            </div>
          )}

          <div className="timer-controls">
            {timer.completed ? (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={!timer.subjectId}
                onClick={saveSession}
              >
                <Icon name="check" size={18} />
                Save session
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={!timer.subjectId}
                onClick={toggleRunning}
              >
                <Icon name={running ? 'pause' : 'play'} size={18} />
                {running ? 'Pause' : elapsed >= 1 ? 'Resume' : 'Start'}
              </button>
            )}
            {!timer.completed && (
              <button
                type="button"
                className="btn btn-soft btn-lg"
                disabled={!canSave}
                onClick={saveSession}
              >
                <Icon name="check" size={17} />
                Finish &amp; save
              </button>
            )}
            <button
              type="button"
              className="icon-btn timer-reset"
              aria-label="Reset timer"
              title="Reset timer"
              disabled={elapsed < 1 && !timer.completed && !running}
              onClick={resetTimer}
            >
              <Icon name="reset" size={19} />
            </button>
          </div>

          <label className="field timer-note">
            <span className="field-label">Session note (optional)</span>
            <input
              type="text"
              className="input"
              maxLength={120}
              placeholder="What are you working on? e.g. Chapter 4 practice problems"
              value={timer.note}
              onChange={(event) => {
                const value = event.target.value
                onUpdateTimer((current) => ({ ...current, note: value }))
              }}
            />
          </label>
        </section>

        <div className="focus-side">
          <section className="card side-card">
            <div className="card-head">
              <div>
                <h2>Today</h2>
                <p className="card-sub">{formatDuration(todaySeconds)} studied</p>
              </div>
              <span className="badge">
                {todaySessions.length}{' '}
                {todaySessions.length === 1 ? 'session' : 'sessions'}
              </span>
            </div>
            {todaySessions.length === 0 ? (
              <div className="empty-inline">
                <p>No sessions logged yet today. Your first one starts here.</p>
              </div>
            ) : (
              <div className="side-session-list">
                {todaySessions.slice(0, 4).map((session) => {
                  const sessionSubject = subjectById(
                    subjects,
                    session.subjectId,
                  )
                  return (
                    <div className="side-session" key={session.id}>
                      <span
                        className="subject-avatar sm"
                        style={{
                          background: colorWithAlpha(
                            sessionSubject?.color ?? '#6558f5',
                            0.16,
                          ),
                          color: sessionSubject?.color ?? '#6558f5',
                        }}
                      >
                        <Icon name="book" size={15} />
                      </span>
                      <div className="session-main">
                        <p className="session-subject">
                          {sessionSubject?.name ?? 'Deleted subject'}
                        </p>
                        <p className="session-meta">
                          {formatTime(session.startedAt)}
                          {session.note ? ` · ${session.note}` : ''}
                        </p>
                      </div>
                      <span className="duration-pill">
                        {formatDuration(session.durationSeconds)}
                      </span>
                    </div>
                  )
                })}
                {todaySessions.length > 4 && (
                  <button
                    type="button"
                    className="link-btn side-more"
                    onClick={() => onNavigate('history')}
                  >
                    View all {todaySessions.length} sessions
                    <Icon name="chevronRight" size={14} />
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="card side-card week-summary-card">
            <h2>This week</h2>
            <div className="mini-stat-row">
              <div>
                <span className="mini-stat-label">Time</span>
                <strong>{formatDuration(weekSeconds)}</strong>
              </div>
              <div>
                <span className="mini-stat-label">Sessions</span>
                <strong>{weekSessions.length}</strong>
              </div>
              <div>
                <span className="mini-stat-label">Streak</span>
                <strong>
                  {streak} {streak === 1 ? 'day' : 'days'}
                </strong>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
