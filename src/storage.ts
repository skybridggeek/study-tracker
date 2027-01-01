import { SUBJECT_COLORS, uid } from './lib'
import type {
  AppData,
  Settings,
  StudySession,
  Subject,
  ThemeMode,
  TimerState,
} from './types'

const DATA_KEY = 'study-tracker:v1:data'
const TIMER_KEY = 'study-tracker:v1:timer'

export const DEFAULT_SETTINGS: Settings = {
  dailyGoalMinutes: 120,
  theme: 'system',
}

export function createDefaultData(): AppData {
  return {
    version: 1,
    subjects: [
      {
        id: 'subject-general',
        name: 'General Study',
        color: SUBJECT_COLORS[0],
        weeklyGoalMinutes: 0,
        createdAt: Date.now(),
      },
    ],
    sessions: [],
    settings: { ...DEFAULT_SETTINGS },
  }
}

export function createDefaultTimer(subjectId: string | null): TimerState {
  return {
    subjectId,
    mode: 'stopwatch',
    targetSeconds: 25 * 60,
    elapsedBefore: 0,
    runningSince: null,
    completed: false,
    note: '',
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseTheme(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system'
    ? value
    : DEFAULT_SETTINGS.theme
}

function parseSettings(value: unknown): Settings {
  if (!isRecord(value)) return { ...DEFAULT_SETTINGS }
  const goal = Number(value.dailyGoalMinutes)
  return {
    dailyGoalMinutes:
      Number.isFinite(goal) && goal >= 15 && goal <= 720
        ? Math.round(goal)
        : DEFAULT_SETTINGS.dailyGoalMinutes,
    theme: parseTheme(value.theme),
  }
}

export function validateAppData(raw: unknown): AppData | null {
  if (!isRecord(raw)) return null
  if (!Array.isArray(raw.subjects) || !Array.isArray(raw.sessions)) return null

  const subjects: Subject[] = []
  const seenSubjects = new Set<string>()
  raw.subjects.forEach((item, index) => {
    if (!isRecord(item)) return
    const id = typeof item.id === 'string' ? item.id : ''
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    if (!id || !name || seenSubjects.has(id)) return
    seenSubjects.add(id)
    const color =
      typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color)
        ? item.color
        : SUBJECT_COLORS[index % SUBJECT_COLORS.length]
    const goal = Number(item.weeklyGoalMinutes)
    subjects.push({
      id,
      name: name.slice(0, 40),
      color,
      weeklyGoalMinutes:
        Number.isFinite(goal) && goal > 0 ? Math.round(goal) : 0,
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : Date.now(),
    })
  })

  const subjectIds = new Set(subjects.map((subject) => subject.id))
  const sessions: StudySession[] = []
  const seenSessions = new Set<string>()
  raw.sessions.forEach((item) => {
    if (!isRecord(item)) return
    const subjectId = typeof item.subjectId === 'string' ? item.subjectId : ''
    const startedAt = typeof item.startedAt === 'string' ? item.startedAt : ''
    const duration = Number(item.durationSeconds)
    if (!subjectIds.has(subjectId)) return
    if (!startedAt || !Number.isFinite(new Date(startedAt).getTime())) return
    if (!Number.isFinite(duration) || duration <= 0) return
    const id =
      typeof item.id === 'string' && item.id && !seenSessions.has(item.id)
        ? item.id
        : uid('session')
    seenSessions.add(id)
    sessions.push({
      id,
      subjectId,
      startedAt,
      durationSeconds: Math.round(Math.min(duration, 24 * 3600)),
      note: typeof item.note === 'string' ? item.note.slice(0, 500) : '',
    })
  })

  return {
    version: 1,
    subjects,
    sessions,
    settings: parseSettings(raw.settings),
  }
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(DATA_KEY)
    if (!raw) return createDefaultData()
    const parsed = validateAppData(JSON.parse(raw))
    return parsed ?? createDefaultData()
  } catch {
    return createDefaultData()
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data))
  } catch {
    // Storage may be unavailable or full; the in-memory state still works.
  }
}

export function loadTimer(subjectId: string | null): TimerState {
  const fallback = createDefaultTimer(subjectId)
  try {
    const raw = localStorage.getItem(TIMER_KEY)
    if (!raw) return fallback
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return fallback
    const mode = parsed.mode === 'countdown' ? 'countdown' : 'stopwatch'
    const target = Number(parsed.targetSeconds)
    const elapsed = Number(parsed.elapsedBefore)
    const runningSince =
      typeof parsed.runningSince === 'number' &&
      Number.isFinite(parsed.runningSince)
        ? parsed.runningSince
        : null
    const completed = mode === 'countdown' && parsed.completed === true
    const chosenSubject =
      parsed.subjectId === null
        ? null
        : typeof parsed.subjectId === 'string'
          ? parsed.subjectId
          : subjectId
    return {
      subjectId: chosenSubject,
      mode,
      targetSeconds:
        Number.isFinite(target) && target >= 60 && target <= 4 * 3600
          ? Math.round(target)
          : fallback.targetSeconds,
      elapsedBefore:
        Number.isFinite(elapsed) && elapsed >= 0
          ? Math.min(elapsed, 24 * 3600)
          : 0,
      runningSince: completed ? null : runningSince,
      completed,
      note: typeof parsed.note === 'string' ? parsed.note.slice(0, 200) : '',
    }
  } catch {
    return fallback
  }
}

export function saveTimer(timer: TimerState): void {
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify(timer))
  } catch {
    // Ignore storage failures.
  }
}

export function exportBackup(data: AppData): string {
  return JSON.stringify(
    {
      app: 'study-tracker',
      schema: 1,
      exportedAt: new Date().toISOString(),
      subjects: data.subjects,
      sessions: data.sessions,
      settings: data.settings,
    },
    null,
    2,
  )
}

export function parseBackup(text: string): AppData {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  if (!isRecord(parsed) || parsed.app !== 'study-tracker') {
    throw new Error('That file is not a Study Tracker backup.')
  }
  const data = validateAppData(parsed)
  if (!data) throw new Error('The backup file is missing or has invalid data.')
  return data
}
