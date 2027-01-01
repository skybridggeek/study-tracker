import { Icon } from '../components/Icon'
import {
  colorWithAlpha,
  currentStreak,
  dayKey,
  formatDateLong,
  formatDateShort,
  formatDuration,
  formatTime,
  getWeekDays,
  greeting,
  sessionsInWeek,
  sessionsOnDay,
  sortedSessions,
  subjectById,
  sumSeconds,
} from '../lib'
import type { AppData, ViewName } from '../types'

interface DashboardProps {
  data: AppData
  now: Date
  onNavigate: (view: ViewName) => void
}

const RING_RADIUS = 54
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

export function Dashboard({ data, now, onNavigate }: DashboardProps) {
  const todaySessions = sessionsOnDay(data.sessions, now)
  const todaySeconds = sumSeconds(todaySessions)
  const goalSeconds = data.settings.dailyGoalMinutes * 60
  const goalProgress = Math.min(1, todaySeconds / goalSeconds)
  const goalPercent = Math.round(goalProgress * 100)
  const weekSessions = sessionsInWeek(data.sessions, now)
  const weekSeconds = sumSeconds(weekSessions)
  const allSeconds = sumSeconds(data.sessions)
  const streak = currentStreak(data.sessions, now)
  const weekDays = getWeekDays(now)
  const daySeconds = weekDays.map(
    (day) => sumSeconds(sessionsOnDay(data.sessions, day)),
  )
  const maxDaySeconds = Math.max(...daySeconds, 0)
  const todayKeyValue = dayKey(now)

  const subjectTotals = data.subjects
    .map((subject) => ({
      subject,
      seconds: sumSeconds(
        weekSessions.filter((session) => session.subjectId === subject.id),
      ),
    }))
    .sort((a, b) => b.seconds - a.seconds)
  const maxSubjectSeconds = Math.max(
    ...subjectTotals.map((item) => item.seconds),
    0,
  )
  const recentSessions = sortedSessions(data.sessions).slice(0, 5)

  const heroMessage =
    todaySeconds === 0
      ? 'A fresh page. Pick a subject and start a focus session.'
      : todaySeconds >= goalSeconds
        ? "You reached today's goal. Anything else is a bonus."
        : `You have logged ${formatDuration(todaySeconds)} today. Keep the momentum going.`

  return (
    <div className="view-stack">
      <section className="hero-card">
        <div className="hero-copy">
          <span className="hero-eyebrow">
            <Icon name="sparkles" size={15} />
            {formatDateLong(now)}
          </span>
          <h1>{greeting(now)}</h1>
          <p>{heroMessage}</p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn hero-btn-primary"
              onClick={() => onNavigate('focus')}
            >
              <Icon name="play" size={16} />
              Start focusing
            </button>
            <button
              type="button"
              className="btn hero-btn-ghost"
              onClick={() => onNavigate('history')}
            >
              View history
              <Icon name="arrowRight" size={16} />
            </button>
          </div>
        </div>
        <div className="hero-goal">
          <div className="goal-ring" aria-label={`${goalPercent}% of daily goal`}>
            <svg viewBox="0 0 132 132" width="132" height="132">
              <circle
                className="goal-ring-track"
                cx="66"
                cy="66"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="9"
              />
              <circle
                className="goal-ring-progress"
                cx="66"
                cy="66"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={
                  RING_CIRCUMFERENCE * (1 - goalProgress)
                }
                transform="rotate(-90 66 66)"
              />
            </svg>
            <div className="goal-ring-label">
              <strong>{goalPercent}%</strong>
              <span>daily goal</span>
            </div>
          </div>
          <p className="hero-goal-caption">
            {formatDuration(todaySeconds)} of{' '}
            {formatDuration(data.settings.dailyGoalMinutes * 60)}
          </p>
        </div>
      </section>

      <section className="stats-grid">
        <article className="stat-card">
          <span className="stat-icon stat-icon-flame">
            <Icon name="flame" size={19} />
          </span>
          <div>
            <p className="stat-label">Current streak</p>
            <p className="stat-value">
              {streak} {streak === 1 ? 'day' : 'days'}
            </p>
            <p className="stat-sub">
              {streak > 0
                ? todaySessions.length > 0
                  ? 'Studied today — keep it going.'
                  : 'Study today to keep the streak alive.'
                : 'Log a session to start a streak.'}
            </p>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon stat-icon-target">
            <Icon name="target" size={19} />
          </span>
          <div>
            <p className="stat-label">This week</p>
            <p className="stat-value">{formatDuration(weekSeconds)}</p>
            <p className="stat-sub">
              {weekSessions.length}{' '}
              {weekSessions.length === 1 ? 'session' : 'sessions'} so far
            </p>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon stat-icon-clock">
            <Icon name="clock" size={19} />
          </span>
          <div>
            <p className="stat-label">All time</p>
            <p className="stat-value">{formatDuration(allSeconds)}</p>
            <p className="stat-sub">
              {data.sessions.length}{' '}
              {data.sessions.length === 1 ? 'session' : 'sessions'} logged
            </p>
          </div>
        </article>
      </section>

      <div className="dashboard-grid">
        <section className="card chart-card">
          <div className="card-head">
            <div>
              <h2>Weekly activity</h2>
              <p className="card-sub">
                {formatDuration(weekSeconds)} across this week
              </p>
            </div>
            <span className="badge">
              <Icon name="calendar" size={14} />
              Mon – Sun
            </span>
          </div>
          <div className="week-chart" role="img" aria-label="Study time for each day this week">
            {weekDays.map((day, index) => {
              const seconds = daySeconds[index]
              const isToday = dayKey(day) === todayKeyValue
              const isFuture = day.getTime() > now.getTime() && !isToday
              const heightPercent =
                maxDaySeconds > 0
                  ? Math.max(seconds > 0 ? 6 : 0, (seconds / maxDaySeconds) * 100)
                  : 0
              return (
                <div
                  className={`week-column${isToday ? ' is-today' : ''}${
                    isFuture ? ' is-future' : ''
                  }`}
                  key={day.toISOString()}
                  title={`${formatDateShort(day)}: ${formatDuration(seconds)}`}
                >
                  <span className="week-value">
                    {seconds > 0 ? formatDuration(seconds) : ''}
                  </span>
                  <div className="week-bar-track">
                    <div
                      className="week-bar"
                      style={{ height: `${heightPercent}%` }}
                    />
                  </div>
                  <span className="week-day">{formatDateShort(day)}</span>
                </div>
              )
            })}
          </div>
        </section>

        <section className="card subject-breakdown">
          <div className="card-head">
            <div>
              <h2>By subject</h2>
              <p className="card-sub">Time spent this week</p>
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('subjects')}
            >
              Manage
            </button>
          </div>
          {subjectTotals.length === 0 ? (
            <div className="empty-inline">
              <p>Add a subject to see where your study time goes.</p>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => onNavigate('subjects')}
              >
                <Icon name="plus" size={15} />
                Add subject
              </button>
            </div>
          ) : (
            <div className="subject-bars">
              {subjectTotals.map(({ subject, seconds }) => {
                const width =
                  maxSubjectSeconds > 0 ? (seconds / maxSubjectSeconds) * 100 : 0
                return (
                  <div className="subject-bar-row" key={subject.id}>
                    <div className="subject-bar-head">
                      <span className="subject-name">
                        <span
                          className="dot"
                          style={{ background: subject.color }}
                        />
                        {subject.name}
                      </span>
                      <span className="subject-minutes">
                        {formatDuration(seconds)}
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${width}%`,
                          background: colorWithAlpha(subject.color, 0.9),
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>

      <section className="card recent-card">
        <div className="card-head">
          <div>
            <h2>Recent sessions</h2>
            <p className="card-sub">Your latest study log entries</p>
          </div>
          {data.sessions.length > 0 && (
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('history')}
            >
              View all
              <Icon name="chevronRight" size={15} />
            </button>
          )}
        </div>
        {recentSessions.length === 0 ? (
          <div className="empty-state compact">
            <span className="empty-icon">
              <Icon name="timer" size={24} />
            </span>
            <p className="empty-title">No sessions yet</p>
            <p className="empty-text">
              Start the timer and your study log will appear here.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigate('focus')}
            >
              <Icon name="play" size={15} />
              Start focusing
            </button>
          </div>
        ) : (
          <div className="session-list">
            {recentSessions.map((session) => {
              const subject = subjectById(data.subjects, session.subjectId)
              const started = new Date(session.startedAt)
              return (
                <div className="session-row" key={session.id}>
                  <span
                    className="subject-avatar sm"
                    style={{
                      background: colorWithAlpha(subject?.color ?? '#6558f5', 0.16),
                      color: subject?.color ?? '#6558f5',
                    }}
                  >
                    <Icon name="book" size={16} />
                  </span>
                  <div className="session-main">
                    <p className="session-subject">
                      {subject?.name ?? 'Deleted subject'}
                    </p>
                    <p className="session-meta">
                      {formatDateShort(started)} · {formatTime(session.startedAt)}
                      {session.note ? ` · ${session.note}` : ''}
                    </p>
                  </div>
                  <span className="duration-pill">
                    {formatDuration(session.durationSeconds)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
