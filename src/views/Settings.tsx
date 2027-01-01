import { useRef, useState, type ChangeEvent } from 'react'
import { Icon, type IconName } from '../components/Icon'
import {
  formatDuration,
  formatMinutes,
  sumSeconds,
  todayKey,
} from '../lib'
import { exportBackup, parseBackup } from '../storage'
import type { AppData, Settings, ThemeMode } from '../types'

interface SettingsProps {
  data: AppData
  onUpdateSettings: (patch: Partial<Settings>) => void
  onImportData: (data: AppData) => void
  onResetData: () => void
}

const THEME_OPTIONS: {
  value: ThemeMode
  label: string
  description: string
  icon: IconName
}[] = [
  {
    value: 'system',
    label: 'System',
    description: 'Follow your desktop',
    icon: 'monitor',
  },
  {
    value: 'light',
    label: 'Light',
    description: 'Bright and airy',
    icon: 'sun',
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Easy on the eyes',
    icon: 'moon',
  },
]

const GOAL_PRESETS = [30, 60, 120, 180, 240, 360]

export function SettingsView({
  data,
  onUpdateSettings,
  onImportData,
  onResetData,
}: SettingsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<{
    kind: 'success' | 'error'
    message: string
  } | null>(null)

  const handleExport = () => {
    const blob = new Blob([exportBackup(data)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `study-tracker-backup-${todayKey()}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setStatus({ kind: 'success', message: 'Backup downloaded.' })
  }

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const imported = parseBackup(text)
      onImportData(imported)
      setStatus({
        kind: 'success',
        message: `Imported ${imported.sessions.length} sessions and ${imported.subjects.length} subjects.`,
      })
    } catch (error) {
      setStatus({
        kind: 'error',
        message:
          error instanceof Error ? error.message : 'Could not import backup.',
      })
    }
  }

  const handleReset = () => {
    const confirmed = window.confirm(
      'Reset Study Tracker? All subjects, sessions and settings on this computer will be removed.',
    )
    if (!confirmed) return
    onResetData()
    setStatus({ kind: 'success', message: 'All data has been reset.' })
  }

  return (
    <div className="view-stack settings-stack">
      <header className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Make Study Tracker feel right for the way you study.</p>
        </div>
      </header>

      <section className="card settings-card">
        <div className="settings-head">
          <div>
            <h2>Appearance</h2>
            <p className="card-sub">Choose a theme for the whole app.</p>
          </div>
        </div>
        <div className="theme-options" role="group" aria-label="Theme">
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`theme-option${
                data.settings.theme === option.value ? ' is-active' : ''
              }`}
              aria-pressed={data.settings.theme === option.value}
              onClick={() =>
                onUpdateSettings({ theme: option.value })
              }
            >
              <span className="theme-option-icon">
                <Icon name={option.icon} size={20} />
              </span>
              <span className="theme-option-text">
                <strong>{option.label}</strong>
                <span>{option.description}</span>
              </span>
              {data.settings.theme === option.value && (
                <span className="theme-check">
                  <Icon name="check" size={14} />
                </span>
              )}
            </button>
          ))}
        </div>
      </section>

      <section className="card settings-card">
        <div className="settings-head">
          <div>
            <h2>Daily study goal</h2>
            <p className="card-sub">
              A gentle target for each day. Progress shows on your dashboard.
            </p>
          </div>
          <span className="goal-value">
            {formatMinutes(data.settings.dailyGoalMinutes)}
          </span>
        </div>
        <input
          type="range"
          className="range"
          min="15"
          max="360"
          step="15"
          value={data.settings.dailyGoalMinutes}
          aria-label="Daily study goal in minutes"
          onChange={(event) =>
            onUpdateSettings({
              dailyGoalMinutes: Number(event.target.value),
            })
          }
        />
        <div className="goal-presets">
          {GOAL_PRESETS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              className={`preset-chip${
                data.settings.dailyGoalMinutes === minutes ? ' is-active' : ''
              }`}
              onClick={() => onUpdateSettings({ dailyGoalMinutes: minutes })}
            >
              {formatMinutes(minutes)}
            </button>
          ))}
        </div>
      </section>

      <section className="card settings-card">
        <div className="settings-head">
          <div>
            <h2>Your data</h2>
            <p className="card-sub">
              {data.subjects.length}{' '}
              {data.subjects.length === 1 ? 'subject' : 'subjects'} ·{' '}
              {data.sessions.length}{' '}
              {data.sessions.length === 1 ? 'session' : 'sessions'} ·{' '}
              {formatDuration(sumSeconds(data.sessions))} studied
            </p>
          </div>
          <span className="local-badge">
            <Icon name="check" size={14} />
            Stored locally
          </span>
        </div>
        <p className="settings-note">
          Everything stays on this computer in local app storage. Export a
          backup before moving to another computer or before resetting.
        </p>
        <div className="data-actions">
          <button
            type="button"
            className="btn btn-soft"
            onClick={handleExport}
          >
            <Icon name="download" size={17} />
            Export backup
          </button>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => fileInputRef.current?.click()}
          >
            <Icon name="upload" size={17} />
            Import backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            tabIndex={-1}
            onChange={handleImport}
          />
          <button
            type="button"
            className="btn btn-danger-soft"
            onClick={handleReset}
          >
            <Icon name="trash" size={17} />
            Reset all data
          </button>
        </div>
        {status && (
          <p
            className={`form-status ${
              status.kind === 'error' ? 'is-error' : 'is-success'
            }`}
            role="status"
          >
            {status.message}
          </p>
        )}
      </section>

      <section className="card settings-card about-card">
        <div className="about-brand">
          <span className="brand-mark">
            <Icon name="book" size={22} />
          </span>
          <div>
            <h2>Study Tracker</h2>
            <p className="card-sub">
              Version 0.1.0 · A calm, local-first study companion.
            </p>
          </div>
        </div>
        <p className="settings-note">
          No account, no cloud, no distractions. Your subjects, sessions and
          goals live only on this computer.
        </p>
      </section>
    </div>
  )
}
