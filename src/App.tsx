import { useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from './components/Icon'
import {
  currentStreak,
  formatClock,
  formatDuration,
  sessionsOnDay,
  subjectById,
  sumSeconds,
  uid,
} from './lib'
import {
  createDefaultData,
  createDefaultTimer,
  loadData,
  loadTimer,
  saveData,
  saveTimer,
} from './storage'
import type {
  AppData,
  Settings,
  StudySession,
  Subject,
  TimerState,
  ViewName,
} from './types'
import { Dashboard } from './views/Dashboard'
import { Focus } from './views/Focus'
import { History } from './views/History'
import { SettingsView } from './views/Settings'
import { Subjects } from './views/Subjects'

const NAV_ITEMS: { view: ViewName; label: string; icon: IconName }[] = [
  { view: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { view: 'focus', label: 'Focus', icon: 'timer' },
  { view: 'subjects', label: 'Subjects', icon: 'subjects' },
  { view: 'history', label: 'History', icon: 'history' },
]

function playChime() {
  try {
    const context = new AudioContext()
    const start = context.currentTime
    const notes = [523.25, 659.25, 783.99]
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      const noteStart = start + index * 0.16
      gain.gain.setValueAtTime(0.0001, noteStart)
      gain.gain.exponentialRampToValueAtTime(0.16, noteStart + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.28)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(noteStart)
      oscillator.stop(noteStart + 0.3)
    })
    window.setTimeout(() => {
      void context.close()
    }, 1400)
  } catch {
    // Audio is a nice-to-have and may be blocked by the platform.
  }
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData())
  const [timer, setTimer] = useState<TimerState>(() => {
    const initialSubjects = loadData().subjects
    const firstId = initialSubjects[0]?.id ?? null
    const loaded = loadTimer(firstId)
    if (
      loaded.subjectId &&
      !initialSubjects.some((subject) => subject.id === loaded.subjectId)
    ) {
      return { ...loaded, subjectId: firstId }
    }
    if (!loaded.subjectId && firstId) {
      return { ...loaded, subjectId: firstId }
    }
    return loaded
  })
  const [view, setView] = useState<ViewName>('dashboard')
  const [now, setNow] = useState(() => Date.now())
  const previousCompleted = useRef(timer.completed)

  useEffect(() => {
    saveData(data)
  }, [data])

  useEffect(() => {
    saveTimer(timer)
  }, [timer])

  useEffect(() => {
    const root = document.documentElement
    if (data.settings.theme === 'system') {
      root.removeAttribute('data-theme')
    } else {
      root.setAttribute('data-theme', data.settings.theme)
    }
  }, [data.settings.theme])

  useEffect(() => {
    const delay = timer.runningSince !== null ? 250 : 15000
    const id = window.setInterval(() => {
      const stamp = Date.now()
      setNow(stamp)
      setTimer((previous) => {
        if (previous.runningSince === null) return previous
        const elapsed =
          previous.elapsedBefore + (stamp - previous.runningSince) / 1000
        if (
          previous.mode === 'countdown' &&
          elapsed >= previous.targetSeconds
        ) {
          return {
            ...previous,
            elapsedBefore: previous.targetSeconds,
            runningSince: null,
            completed: true,
          }
        }
        return previous
      })
    }, delay)
    return () => window.clearInterval(id)
  }, [timer.runningSince, timer.mode])

  useEffect(() => {
    if (timer.completed && !previousCompleted.current) {
      playChime()
    }
    previousCompleted.current = timer.completed
  }, [timer.completed])

  const elapsedSeconds =
    timer.elapsedBefore +
    (timer.runningSince !== null
      ? Math.max(0, (now - timer.runningSince) / 1000)
      : 0)
  const timerDisplaySeconds =
    timer.mode === 'countdown'
      ? Math.max(0, Math.ceil(timer.targetSeconds - elapsedSeconds))
      : Math.floor(elapsedSeconds)
  const timerActive =
    timer.runningSince !== null ||
    timer.elapsedBefore > 0 ||
    timer.completed
  const timerSubject = subjectById(data.subjects, timer.subjectId)
  const nowDate = new Date(now)
  const todaySeconds = sumSeconds(sessionsOnDay(data.sessions, nowDate))
  const dailyGoalSeconds = data.settings.dailyGoalMinutes * 60
  const dailyGoalProgress = Math.min(1, todaySeconds / dailyGoalSeconds)
  const streak = currentStreak(data.sessions, nowDate)

  const updateTimer = (updater: (current: TimerState) => TimerState) => {
    setTimer(updater)
  }

  const saveSubject = (subject: Subject) => {
    setData((previous) => {
      const exists = previous.subjects.some((item) => item.id === subject.id)
      return {
        ...previous,
        subjects: exists
          ? previous.subjects.map((item) =>
              item.id === subject.id ? subject : item,
            )
          : [...previous.subjects, subject],
      }
    })
    setTimer((previous) =>
      previous.subjectId ? previous : { ...previous, subjectId: subject.id },
    )
  }

  const deleteSubject = (subjectId: string) => {
    const remaining = data.subjects.filter(
      (subject) => subject.id !== subjectId,
    )
    setData((previous) => ({
      ...previous,
      subjects: previous.subjects.filter(
        (subject) => subject.id !== subjectId,
      ),
      sessions: previous.sessions.filter(
        (session) => session.subjectId !== subjectId,
      ),
    }))
    setTimer((previous) => {
      if (previous.subjectId !== subjectId) return previous
      return {
        ...createDefaultTimer(remaining[0]?.id ?? null),
        mode: previous.mode,
        targetSeconds: previous.targetSeconds,
      }
    })
  }

  const addSession = (session: StudySession) => {
    setData((previous) => ({
      ...previous,
      sessions: [...previous.sessions, session],
    }))
  }

  const deleteSession = (sessionId: string) => {
    setData((previous) => ({
      ...previous,
      sessions: previous.sessions.filter(
        (session) => session.id !== sessionId,
      ),
    }))
  }

  const handleSaveSession = (
    subjectId: string,
    durationSeconds: number,
    note: string,
  ) => {
    const finishedAt = Date.now()
    const session: StudySession = {
      id: uid('session'),
      subjectId,
      startedAt: new Date(
        finishedAt - durationSeconds * 1000,
      ).toISOString(),
      durationSeconds,
      note,
    }
    setData((previous) => ({
      ...previous,
      sessions: [...previous.sessions, session],
    }))
    setTimer((previous) => ({
      ...previous,
      elapsedBefore: 0,
      runningSince: null,
      completed: false,
      note: '',
    }))
  }

  const updateSettings = (patch: Partial<Settings>) => {
    setData((previous) => ({
      ...previous,
      settings: { ...previous.settings, ...patch },
    }))
  }

  const importData = (imported: AppData) => {
    setData(imported)
    setTimer(createDefaultTimer(imported.subjects[0]?.id ?? null))
  }

  const resetData = () => {
    const fresh = createDefaultData()
    setData(fresh)
    setTimer(createDefaultTimer(fresh.subjects[0]?.id ?? null))
    setView('dashboard')
  }

  const pageTitle: Record<ViewName, string> = {
    dashboard: 'Dashboard',
    focus: 'Focus',
    subjects: 'Subjects',
    history: 'History',
    settings: 'Settings',
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="book" size={21} />
          </span>
          <div className="brand-text">
            <strong>Study Tracker</strong>
            <span>Focus, one session at a time</span>
          </div>
        </div>

        <nav className="nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.view}
              type="button"
              className={`nav-item${view === item.view ? ' is-active' : ''}`}
              aria-current={view === item.view ? 'page' : undefined}
              onClick={() => setView(item.view)}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.view === 'focus' && timerActive && (
                <span className="nav-timer">
                  {formatClock(timerDisplaySeconds)}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-goal">
          <div className="sidebar-goal-head">
            <span>Today&apos;s goal</span>
            <strong>{formatDuration(todaySeconds)}</strong>
          </div>
          <div className="progress-track sidebar-progress">
            <div
              className="progress-fill"
              style={{ width: `${dailyGoalProgress * 100}%` }}
            />
          </div>
          <p>
            {todaySeconds >= dailyGoalSeconds
              ? 'Daily goal reached — lovely work.'
              : `${formatDuration(
                  Math.max(0, dailyGoalSeconds - todaySeconds),
                )} to go`}
            {streak > 0 ? ` · ${streak} day streak` : ''}
          </p>
        </div>

        <button
          type="button"
          className={`nav-item nav-settings${
            view === 'settings' ? ' is-active' : ''
          }`}
          aria-current={view === 'settings' ? 'page' : undefined}
          onClick={() => setView('settings')}
        >
          <Icon name="settings" size={19} />
          <span>Settings</span>
        </button>
      </aside>

      <main className="main">
        <header className="topbar">
          <span className="topbar-label">
            <Icon name="check" size={14} />
            Local &amp; private
          </span>
          {timerActive && view !== 'focus' && (
            <button
              type="button"
              className="running-pill"
              onClick={() => setView('focus')}
            >
              <span
                className={`pulse-dot${
                  timer.runningSince !== null ? ' is-running' : ''
                }`}
              />
              <span className="running-pill-label">
                {timerSubject?.name ?? 'Timer'}
              </span>
              <strong>{formatClock(timerDisplaySeconds)}</strong>
            </button>
          )}
        </header>

        <div className="content">
          {view === 'dashboard' && (
            <Dashboard
              data={data}
              now={nowDate}
              onNavigate={setView}
            />
          )}
          {view === 'focus' && (
            <Focus
              subjects={data.subjects}
              sessions={data.sessions}
              timer={timer}
              elapsedSeconds={elapsedSeconds}
              now={nowDate}
              onUpdateTimer={updateTimer}
              onSaveSession={handleSaveSession}
              onNavigate={setView}
            />
          )}
          {view === 'subjects' && (
            <Subjects
              subjects={data.subjects}
              sessions={data.sessions}
              now={nowDate}
              onSaveSubject={saveSubject}
              onDeleteSubject={deleteSubject}
            />
          )}
          {view === 'history' && (
            <History
              sessions={data.sessions}
              subjects={data.subjects}
              now={nowDate}
              onAddSession={addSession}
              onDeleteSession={deleteSession}
              onNavigate={setView}
            />
          )}
          {view === 'settings' && (
            <SettingsView
              data={data}
              onUpdateSettings={updateSettings}
              onImportData={importData}
              onResetData={resetData}
            />
          )}
        </div>
      </main>

      <span className="sr-only" aria-live="polite">
        {pageTitle[view]}
      </span>
    </div>
  )
}
