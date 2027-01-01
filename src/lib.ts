import type { StudySession, Subject } from './types'

export const SUBJECT_COLORS = [
  '#6558f5',
  '#3b82f6',
  '#0ea5e9',
  '#10b981',
  '#84cc16',
  '#f59e0b',
  '#f97316',
  '#ef4444',
  '#ec4899',
  '#a855f7',
]

export const COUNTDOWN_PRESETS = [15, 25, 50]

export function uid(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${random}`
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(date: Date, amount: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function todayKey(now = new Date()): string {
  return dayKey(now)
}

export function startOfWeek(date: Date): Date {
  const day = startOfDay(date)
  const offset = (day.getDay() + 6) % 7 // Monday = 0
  return addDays(day, -offset)
}

export function getWeekDays(date: Date): Date[] {
  const start = startOfWeek(date)
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}

export function sessionDayKey(session: StudySession): string {
  return dayKey(new Date(session.startedAt))
}

export function sessionsOnDay(
  sessions: StudySession[],
  date: Date,
): StudySession[] {
  const key = dayKey(date)
  return sessions.filter((session) => sessionDayKey(session) === key)
}

export function sessionsInWeek(
  sessions: StudySession[],
  date: Date,
): StudySession[] {
  const start = startOfWeek(date).getTime()
  const end = addDays(startOfWeek(date), 7).getTime()
  return sessions.filter((session) => {
    const time = new Date(session.startedAt).getTime()
    return time >= start && time < end
  })
}

export function sumSeconds(sessions: StudySession[]): number {
  return sessions.reduce((total, session) => total + session.durationSeconds, 0)
}

export function subjectWeekSeconds(
  sessions: StudySession[],
  subjectId: string,
  date: Date,
): number {
  return sumSeconds(
    sessionsInWeek(sessions, date).filter(
      (session) => session.subjectId === subjectId,
    ),
  )
}

export function subjectTotalSeconds(
  sessions: StudySession[],
  subjectId: string,
): number {
  return sumSeconds(
    sessions.filter((session) => session.subjectId === subjectId),
  )
}

export function currentStreak(
  sessions: StudySession[],
  now = new Date(),
): number {
  if (sessions.length === 0) return 0
  const studiedDays = new Set(sessions.map(sessionDayKey))
  let cursor = startOfDay(now)
  if (!studiedDays.has(dayKey(cursor))) {
    cursor = addDays(cursor, -1)
  }
  let streak = 0
  while (studiedDays.has(dayKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function formatDuration(seconds: number): string {
  const rounded = Math.round(seconds / 60)
  if (rounded < 1) return seconds > 0 ? '<1m' : '0m'
  const hours = Math.floor(rounded / 60)
  const minutes = rounded % 60
  if (hours === 0) return `${minutes}m`
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`
}

export function formatMinutes(minutes: number): string {
  return formatDuration(minutes * 60)
}

export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const secs = whole % 60
  if (hours > 0) return `${hours}:${pad2(minutes)}:${pad2(secs)}`
  return `${pad2(minutes)}:${pad2(secs)}`
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatDateLong(date: Date): string {
  return date.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
}

export function formatDateShort(date: Date): string {
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export function formatWeekdayShort(date: Date): string {
  return date.toLocaleDateString([], { weekday: 'short' })
}

export function relativeDayLabel(date: Date, now = new Date()): string {
  const target = startOfDay(date).getTime()
  const today = startOfDay(now).getTime()
  const dayMs = 86_400_000
  if (target === today) return 'Today'
  if (target === today - dayMs) return 'Yesterday'
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  })
}

export function greeting(now = new Date()): string {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function subjectById(
  subjects: Subject[],
  id: string | null,
): Subject | undefined {
  if (!id) return undefined
  return subjects.find((subject) => subject.id === id)
}

export function sortedSessions(sessions: StudySession[]): StudySession[] {
  return [...sessions].sort(
    (a, b) =>
      new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
  )
}

export function dateFromInputs(dateValue: string, timeValue: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return null
  if (!/^\d{2}:\d{2}$/.test(timeValue)) return null
  const [year, month, day] = dateValue.split('-').map(Number)
  const [hour, minute] = timeValue.split(':').map(Number)
  if (hour > 23 || minute > 59) return null
  const date = new Date(year, month - 1, day, hour, minute, 0, 0)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

export function colorWithAlpha(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return `rgba(101, 88, 245, ${alpha})`
  }
  const red = parseInt(normalized.slice(0, 2), 16)
  const green = parseInt(normalized.slice(2, 4), 16)
  const blue = parseInt(normalized.slice(4, 6), 16)
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}
