/* eslint-disable @typescript-eslint/no-explicit-any */
// Local, browser/Tauri-friendly persistence layer that implements the same
// database API the Windows Electron build exposed through window.electronAPI.

export interface Subject {
  id: number
  name: string
  color: string
  examDate: string | null
  priority: number
  createdAt: string
}

export interface PlannedSession {
  id: number
  subjectId: number
  date: string
  startTime: string
  plannedDuration: number
  topic: string | null
  notes: string | null
  createdAt: string
}

export interface LoggedSession {
  id: number
  plannedSessionId: number | null
  subjectId: number
  startTime: string
  endTime: string | null
  actualDuration: number | null
  notes: string | null
  createdAt: string
}

export interface AppSettings {
  id: number
  dailyStudyGoal: number
  weekStartDay: number
  pomodoroWorkMin: number
  pomodoroShortBreakMin: number
  pomodoroLongBreakMin: number
  pomodoroSessionsUntilLongBreak: number
  createdAt: string
  updatedAt: string
}

export interface Timetable {
  id: number
  title: string
  startHour: number
  endHour: number
  slotMinutes: number
  createdAt: string
}

export interface TimetableCategory {
  id: number
  name: string
  color: string
  createdAt: string
}

export interface TimetableBlock {
  id: number
  timetableId: number
  categoryId: number
  subjectId: number | null
  dayOfWeek: number
  title: string
  startTime: string
  durationMin: number
  room: string | null
  notes: string | null
  createdAt: string
}

export interface GradeYear {
  id: number
  name: string
  createdAt: string
}

export interface GradeModule {
  id: number
  yearId: number
  semester: number
  subjectName: string
  subjectColor: string
  coef: number
  hasExam: number
  contType: string
  examWeight: number
  examGrade: number | null
  contGrade: number | null
  createdAt: string
}

interface Database {
  subjects: Subject[]
  plannedSessions: PlannedSession[]
  loggedSessions: LoggedSession[]
  settings: AppSettings[]
  timetables: Timetable[]
  timetableCategories: TimetableCategory[]
  timetableBlocks: TimetableBlock[]
  gradeYears: GradeYear[]
  gradeModules: GradeModule[]
}

const DB_KEY = 'study-tracker:v1:db'
const LEGACY_KEY = 'study-tracker:v1:data'
const APP_VERSION = '0.2.0'

function emptyDb(): Database {
  return {
    subjects: [],
    plannedSessions: [],
    loggedSessions: [],
    settings: [],
    timetables: [],
    timetableCategories: [],
    timetableBlocks: [],
    gradeYears: [],
    gradeModules: [],
  }
}

function nowIso(): string {
  return new Date().toISOString()
}

function nextId(rows: { id: number }[]): number {
  return rows.reduce((max, row) => Math.max(max, row.id), 0) + 1
}

function normalizeDatabase(raw: Partial<Database> | null): Database {
  const base = emptyDb()
  if (!raw || typeof raw !== 'object') return base
  return {
    subjects: Array.isArray(raw.subjects) ? raw.subjects : base.subjects,
    plannedSessions: Array.isArray(raw.plannedSessions)
      ? raw.plannedSessions
      : base.plannedSessions,
    loggedSessions: Array.isArray(raw.loggedSessions)
      ? raw.loggedSessions
      : base.loggedSessions,
    settings: Array.isArray(raw.settings) ? raw.settings : base.settings,
    timetables: Array.isArray(raw.timetables) ? raw.timetables : base.timetables,
    timetableCategories: Array.isArray(raw.timetableCategories)
      ? raw.timetableCategories
      : base.timetableCategories,
    timetableBlocks: Array.isArray(raw.timetableBlocks)
      ? raw.timetableBlocks
      : base.timetableBlocks,
    gradeYears: Array.isArray(raw.gradeYears) ? raw.gradeYears : base.gradeYears,
    gradeModules: Array.isArray(raw.gradeModules)
      ? raw.gradeModules
      : base.gradeModules,
  }
}

function migrateLegacyData(): Database | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY)
    if (!raw) return null
    const old = JSON.parse(raw) as {
      subjects?: {
        id?: string
        name?: string
        color?: string
        createdAt?: number | string
      }[]
      sessions?: {
        id?: string
        subjectId?: string
        startedAt?: string
        durationSeconds?: number
        note?: string
      }[]
      settings?: { dailyGoalMinutes?: number }
    }
    const data = emptyDb()
    const idMap = new Map<string, number>()
    for (const subject of old.subjects ?? []) {
      const id = nextId(data.subjects)
      if (subject.id) idMap.set(subject.id, id)
      data.subjects.push({
        id,
        name: subject.name || 'Subject',
        color: subject.color || '#3b82f6',
        examDate: null,
        priority: 1,
        createdAt: subject.createdAt
          ? new Date(subject.createdAt).toISOString()
          : nowIso(),
      })
    }
    for (const session of old.sessions ?? []) {
      const subjectId = session.subjectId
        ? idMap.get(session.subjectId)
        : undefined
      if (!subjectId) continue
      const durationSeconds = Math.max(0, session.durationSeconds ?? 0)
      const startedAt = session.startedAt
        ? new Date(session.startedAt)
        : new Date()
      const endedAt = new Date(startedAt.getTime() + durationSeconds * 1000)
      data.loggedSessions.push({
        id: nextId(data.loggedSessions),
        plannedSessionId: null,
        subjectId,
        startTime: startedAt.toISOString(),
        endTime: endedAt.toISOString(),
        actualDuration: Math.max(1, Math.round(durationSeconds / 60)),
        notes: session.note || null,
        createdAt: startedAt.toISOString(),
      })
    }
    data.settings.push(defaultSettings(old.settings?.dailyGoalMinutes))
    return data
  } catch {
    return null
  }
}

function defaultSettings(dailyGoal = 120): AppSettings {
  return {
    id: 1,
    dailyStudyGoal: dailyGoal,
    weekStartDay: 1,
    pomodoroWorkMin: 25,
    pomodoroShortBreakMin: 5,
    pomodoroLongBreakMin: 15,
    pomodoroSessionsUntilLongBreak: 4,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  }
}

function loadDatabase(): Database {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return normalizeDatabase(JSON.parse(raw) as Partial<Database>)
    const migrated = migrateLegacyData()
    if (migrated) {
      persistDatabase(migrated)
      return migrated
    }
  } catch {
    // Corrupted or unavailable storage starts a fresh local database.
  }
  return emptyDb()
}

function persistDatabase(next: Database): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(next))
  } catch {
    // Storage can be unavailable in private browsing; keep the in-memory copy.
  }
}

let state: Database = loadDatabase()

function save(): void {
  persistDatabase(state)
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function startOfDay(date = new Date()): Date {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  return result
}

function buildBackup() {
  return {
    exportedAt: nowIso(),
    appVersion: APP_VERSION,
    subjects: state.subjects,
    plannedSessions: state.plannedSessions,
    loggedSessions: state.loggedSessions,
    settings: state.settings,
    timetables: state.timetables,
    timetableCategories: state.timetableCategories,
    timetableBlocks: state.timetableBlocks,
    gradeYears: state.gradeYears,
    gradeModules: state.gradeModules,
  }
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

async function saveTextFile(
  contents: string,
  defaultName: string,
): Promise<{ success: boolean; canceled?: boolean; path?: string; error?: string }> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      const { save } = await import('@tauri-apps/plugin-dialog')
      const path = await save({
        title: 'Export Study Tracker Data',
        defaultPath: defaultName,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      })
      if (!path) return { success: false, canceled: true }
      await invoke('write_text_file', { path, contents })
      return { success: true, path }
    } catch (error) {
      return {
        success: false,
        canceled: false,
        error: error instanceof Error ? error.message : 'Could not save backup.',
      }
    }
  }

  try {
    const blob = new Blob([contents], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = defaultName
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    return { success: true, path: defaultName }
  } catch (error) {
    return {
      success: false,
      canceled: false,
      error: error instanceof Error ? error.message : 'Export failed.',
    }
  }
}

function pickBrowserFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    input.style.display = 'none'
    let settled = false
    const finish = (value: string | null) => {
      if (settled) return
      settled = true
      input.remove()
      resolve(value)
    }
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) {
        finish(null)
        return
      }
      file
        .text()
        .then(finish)
        .catch(() => finish(null))
    })
    input.addEventListener('cancel', () => finish(null))
    document.body.appendChild(input)
    input.click()
  })
}

async function readBackupText(): Promise<{
  canceled?: boolean
  text?: string
  error?: string
}> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({
        title: 'Import Study Tracker Backup',
        multiple: false,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      })
      if (!selected || Array.isArray(selected)) return { canceled: true }
      const text = await invoke<string>('read_text_file', { path: selected })
      return { text }
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : 'Could not read backup.',
      }
    }
  }
  const text = await pickBrowserFile()
  if (text === null) return { canceled: true }
  return { text }
}

function importBackup(raw: Record<string, any>) {
  if (!Array.isArray(raw.subjects) || !Array.isArray(raw.loggedSessions)) {
    return {
      success: false,
      canceled: false,
      error: 'This file does not look like a Study Tracker backup.',
    }
  }

  const next = emptyDb()
  const toIso = (value: unknown, fallback = nowIso()): string => {
    if (!value) return fallback
    const date = new Date(value as string | number | Date)
    return Number.isNaN(date.getTime()) ? fallback : date.toISOString()
  }

  next.subjects = raw.subjects.map((subject: any, index: number) => ({
    id: Number(subject.id) || index + 1,
    name: String(subject.name ?? 'Subject'),
    color: subject.color || '#3b82f6',
    examDate: subject.examDate ? toIso(subject.examDate) : null,
    priority: Number(subject.priority) || 1,
    createdAt: toIso(subject.createdAt),
  }))

  next.timetables = (raw.timetables ?? []).map((item: any, index: number) => {
    const multiplier = Number(item.endHour) <= 24 ? 60 : 1
    return {
      id: Number(item.id) || index + 1,
      title: String(item.title ?? 'Timetable'),
      startHour: Number(item.startHour ?? 8) * multiplier,
      endHour: Number(item.endHour ?? 20) * multiplier,
      slotMinutes: Number(item.slotMinutes) || 60,
      createdAt: toIso(item.createdAt),
    }
  })

  next.timetableCategories = (raw.timetableCategories ?? []).map(
    (item: any, index: number) => ({
      id: Number(item.id) || index + 1,
      name: String(item.name ?? 'Category'),
      color: item.color || '#3b82f6',
      createdAt: toIso(item.createdAt),
    }),
  )

  next.plannedSessions = (raw.plannedSessions ?? []).map(
    (item: any, index: number) => ({
      id: Number(item.id) || index + 1,
      subjectId: Number(item.subjectId),
      date: toIso(item.date),
      startTime: item.startTime || '09:00',
      plannedDuration: Number(item.plannedDuration) || 60,
      topic: item.topic ?? null,
      notes: item.notes ?? null,
      createdAt: toIso(item.createdAt),
    }),
  )

  next.loggedSessions = raw.loggedSessions.map((item: any, index: number) => ({
    id: Number(item.id) || index + 1,
    plannedSessionId: item.plannedSessionId ?? null,
    subjectId: Number(item.subjectId),
    startTime: toIso(item.startTime),
    endTime: item.endTime ? toIso(item.endTime) : null,
    actualDuration:
      item.actualDuration === null || item.actualDuration === undefined
        ? null
        : Number(item.actualDuration),
    notes: item.notes ?? null,
    createdAt: toIso(item.createdAt),
  }))

  next.timetableBlocks = (raw.timetableBlocks ?? []).map(
    (item: any, index: number) => ({
      id: Number(item.id) || index + 1,
      timetableId: Number(item.timetableId),
      categoryId: Number(item.categoryId),
      subjectId: item.subjectId ?? null,
      dayOfWeek: Number(item.dayOfWeek) || 0,
      title: String(item.title ?? ''),
      startTime: item.startTime || '09:00',
      durationMin: Number(item.durationMin) || 60,
      room: item.room ?? null,
      notes: item.notes ?? null,
      createdAt: toIso(item.createdAt),
    }),
  )

  const importedSettings = Array.isArray(raw.settings) ? raw.settings : []
  next.settings = importedSettings.map((item: any, index: number) => ({
    id: Number(item.id) || index + 1,
    dailyStudyGoal: Number(item.dailyStudyGoal) || 120,
    weekStartDay: Number(item.weekStartDay) || 1,
    pomodoroWorkMin: Number(item.pomodoroWorkMin) || 25,
    pomodoroShortBreakMin: Number(item.pomodoroShortBreakMin) || 5,
    pomodoroLongBreakMin: Number(item.pomodoroLongBreakMin) || 15,
    pomodoroSessionsUntilLongBreak:
      Number(item.pomodoroSessionsUntilLongBreak) || 4,
    createdAt: toIso(item.createdAt),
    updatedAt: toIso(item.updatedAt),
  }))
  if (next.settings.length === 0) next.settings.push(defaultSettings())

  next.gradeYears = (raw.gradeYears ?? []).map((item: any, index: number) => ({
    id: Number(item.id) || index + 1,
    name: String(item.name ?? 'Year'),
    createdAt: toIso(item.createdAt),
  }))

  const units: any[] = Array.isArray(raw.gradeUnits) ? raw.gradeUnits : []
  next.gradeModules = (raw.gradeModules ?? []).map(
    (item: any, index: number) => {
      const unit = units.find((entry) => entry.id === item.unitId)
      return {
        id: Number(item.id) || index + 1,
        yearId: Number(item.yearId ?? unit?.yearId),
        semester: Number(item.semester ?? unit?.semester) || 1,
        subjectName: String(item.subjectName ?? 'Module'),
        subjectColor: item.subjectColor || '#3b82f6',
        coef: Number(item.coef) || 1,
        hasExam: Number(item.hasExam) ? 1 : 0,
        contType: item.contType || 'none',
        examWeight: Number(item.examWeight) || 60,
        examGrade:
          item.examGrade === null || item.examGrade === undefined
            ? null
            : Number(item.examGrade),
        contGrade:
          item.contGrade === null || item.contGrade === undefined
            ? null
            : Number(item.contGrade),
        createdAt: toIso(item.createdAt),
      }
    },
  )

  state = next
  save()
  return {
    success: true,
    canceled: false,
    counts: {
      subjects: next.subjects.length,
      plannedSessions: next.plannedSessions.length,
      loggedSessions: next.loggedSessions.length,
      timetables: next.timetables.length,
      timetableBlocks: next.timetableBlocks.length,
    },
  }
}

export const db = {
  async getSubjects(): Promise<Subject[]> {
    return [...state.subjects].sort((a, b) => a.id - b.id)
  },

  async createSubject(data: {
    name: string
    color?: string
    priority?: number
  }): Promise<Subject> {
    const subject: Subject = {
      id: nextId(state.subjects),
      name: data.name,
      color: data.color ?? '#3b82f6',
      examDate: null,
      priority: data.priority ?? 1,
      createdAt: nowIso(),
    }
    state.subjects.push(subject)
    save()
    return subject
  },

  async deleteSubject(id: number): Promise<{ success: boolean }> {
    state.subjects = state.subjects.filter((subject) => subject.id !== id)
    state.plannedSessions = state.plannedSessions.filter(
      (plan) => plan.subjectId !== id,
    )
    state.loggedSessions = state.loggedSessions.filter(
      (session) => session.subjectId !== id,
    )
    state.timetableBlocks = state.timetableBlocks.map((block) =>
      block.subjectId === id ? { ...block, subjectId: null } : block,
    )
    save()
    return { success: true }
  },

  async updateSubjectColor(data: {
    id: number
    color: string
  }): Promise<{ success: boolean }> {
    const subject = state.subjects.find((entry) => entry.id === data.id)
    if (subject) {
      subject.color = data.color
      save()
    }
    return { success: true }
  },

  async startSession(data: {
    subjectId: number
    startTime: Date
  }): Promise<LoggedSession> {
    const session: LoggedSession = {
      id: nextId(state.loggedSessions),
      plannedSessionId: null,
      subjectId: data.subjectId,
      startTime: new Date(data.startTime).toISOString(),
      endTime: null,
      actualDuration: null,
      notes: null,
      createdAt: nowIso(),
    }
    state.loggedSessions.push(session)
    save()
    return session
  },

  async stopSession(data: {
    id: number
    endTime: Date
    actualDuration: number
    notes?: string
  }): Promise<LoggedSession | undefined> {
    const session = state.loggedSessions.find((entry) => entry.id === data.id)
    if (!session) return undefined
    session.endTime = new Date(data.endTime).toISOString()
    session.actualDuration = data.actualDuration
    if (data.notes !== undefined) session.notes = data.notes
    save()
    return session
  },

  async getTodaysSessions(): Promise<LoggedSession[]> {
    const today = startOfDay()
    return state.loggedSessions
      .filter((session) => sameLocalDay(new Date(session.startTime), today))
      .sort((a, b) => a.id - b.id)
  },

  async getOrphanedSessions(): Promise<LoggedSession[]> {
    return state.loggedSessions
      .filter((session) => session.endTime === null)
      .sort((a, b) => a.id - b.id)
  },

  async discardSession(id: number): Promise<{ success: boolean }> {
    state.loggedSessions = state.loggedSessions.filter(
      (session) => session.id !== id,
    )
    save()
    return { success: true }
  },

  async resolveOrphanedSession(data: {
    id: number
    actualDuration: number
  }): Promise<LoggedSession | null> {
    const session = state.loggedSessions.find((entry) => entry.id === data.id)
    if (!session) return null
    const start = new Date(session.startTime).getTime()
    session.endTime = new Date(start + data.actualDuration * 60000).toISOString()
    session.actualDuration = data.actualDuration
    save()
    return session
  },

  async getTodaysPlanned(): Promise<PlannedSession[]> {
    const today = startOfDay()
    return state.plannedSessions
      .filter((plan) => sameLocalDay(new Date(plan.date), today))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  },

  async getPlannedSessions(range: {
    startDate: string
    endDate: string
  }): Promise<PlannedSession[]> {
    const start = new Date(range.startDate).getTime()
    const end = new Date(range.endDate).getTime()
    return state.plannedSessions.filter((plan) => {
      const time = new Date(plan.date).getTime()
      return time >= start && time < end
    })
  },

  async createPlannedSession(data: {
    subjectId: number
    date: string
    startTime: string
    plannedDuration: number
    topic?: string
  }): Promise<PlannedSession> {
    const plan: PlannedSession = {
      id: nextId(state.plannedSessions),
      subjectId: data.subjectId,
      date: new Date(data.date).toISOString(),
      startTime: data.startTime,
      plannedDuration: data.plannedDuration,
      topic: data.topic ?? null,
      notes: null,
      createdAt: nowIso(),
    }
    state.plannedSessions.push(plan)
    save()
    return plan
  },

  async deletePlannedSession(id: number): Promise<{ success: boolean }> {
    state.plannedSessions = state.plannedSessions.filter(
      (plan) => plan.id !== id,
    )
    state.loggedSessions = state.loggedSessions.map((session) =>
      session.plannedSessionId === id
        ? { ...session, plannedSessionId: null }
        : session,
    )
    save()
    return { success: true }
  },

  async getSettings(): Promise<AppSettings> {
    if (state.settings.length === 0) {
      state.settings.push(defaultSettings())
      save()
    }
    return { ...state.settings[0] }
  },

  async updateSettings(
    data: Partial<
      Pick<
        AppSettings,
        | 'dailyStudyGoal'
        | 'weekStartDay'
        | 'pomodoroWorkMin'
        | 'pomodoroShortBreakMin'
        | 'pomodoroLongBreakMin'
        | 'pomodoroSessionsUntilLongBreak'
      >
    >,
  ): Promise<AppSettings> {
    if (state.settings.length === 0) {
      state.settings.push(defaultSettings())
    }
    state.settings[0] = {
      ...state.settings[0],
      ...data,
      updatedAt: nowIso(),
    }
    save()
    return { ...state.settings[0] }
  },

  async getWeeklyStats(): Promise<{ day: string; total: number }[]> {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
    const totals = new Map<string, number>()
    for (const session of state.loggedSessions) {
      if (session.actualDuration === null) continue
      const startedAt = new Date(session.startTime)
      if (startedAt.getTime() < cutoff) continue
      const key = localDayKey(startedAt)
      totals.set(key, (totals.get(key) ?? 0) + session.actualDuration)
    }
    return [...totals.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, total]) => ({ day, total }))
  },

  async getSubjectStats(): Promise<
    { subject_id: number; total: number; count: number }[]
  > {
    const totals = new Map<number, { total: number; count: number }>()
    for (const session of state.loggedSessions) {
      if (session.actualDuration === null) continue
      const current = totals.get(session.subjectId) ?? { total: 0, count: 0 }
      current.total += session.actualDuration
      current.count += 1
      totals.set(session.subjectId, current)
    }
    return [...totals.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .map(([subject_id, value]) => ({ subject_id, ...value }))
  },

  async getStreak(): Promise<number> {
    const days = new Set<string>()
    for (const session of state.loggedSessions) {
      if (session.actualDuration === null) continue
      days.add(localDayKey(new Date(session.startTime)))
    }
    if (days.size === 0) return 0
    const cursor = startOfDay()
    if (!days.has(localDayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1)
      if (!days.has(localDayKey(cursor))) return 0
    }
    let streak = 0
    while (days.has(localDayKey(cursor))) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    }
    return streak
  },

  async exportData(): Promise<{
    success: boolean
    canceled?: boolean
    path?: string
    error?: string
  }> {
    const payload = buildBackup()
    const defaultName = `study-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`
    return saveTextFile(JSON.stringify(payload, null, 2), defaultName)
  },

  async importData(): Promise<{
    success: boolean
    canceled?: boolean
    counts?: {
      subjects: number
      plannedSessions: number
      loggedSessions: number
      timetables: number
      timetableBlocks: number
    }
    error?: string
  }> {
    const chosen = await readBackupText()
    if (chosen.canceled) return { success: false, canceled: true }
    if (chosen.error || chosen.text === undefined) {
      return {
        success: false,
        canceled: false,
        error: chosen.error || 'Could not read that file.',
      }
    }
    try {
      const parsed = JSON.parse(chosen.text) as Record<string, any>
      return importBackup(parsed) as {
        success: boolean
        canceled?: boolean
        counts?: {
          subjects: number
          plannedSessions: number
          loggedSessions: number
          timetables: number
          timetableBlocks: number
        }
        error?: string
      }
    } catch {
      return {
        success: false,
        canceled: false,
        error: 'Could not read that file.',
      }
    }
  },

  async getTimetables(): Promise<Timetable[]> {
    return [...state.timetables].sort((a, b) => a.id - b.id)
  },

  async createTimetable(data: {
    title: string
    startHour: number
    endHour: number
    slotMinutes: number
  }): Promise<Timetable> {
    const timetable: Timetable = {
      id: nextId(state.timetables),
      ...data,
      createdAt: nowIso(),
    }
    state.timetables.push(timetable)
    save()
    return timetable
  },

  async updateTimetable(data: {
    id: number
    title?: string
    startHour?: number
    endHour?: number
    slotMinutes?: number
  }): Promise<Timetable | undefined> {
    const timetable = state.timetables.find((entry) => entry.id === data.id)
    if (!timetable) return undefined
    if (data.title !== undefined) timetable.title = data.title
    if (data.startHour !== undefined) timetable.startHour = data.startHour
    if (data.endHour !== undefined) timetable.endHour = data.endHour
    if (data.slotMinutes !== undefined) timetable.slotMinutes = data.slotMinutes
    save()
    return timetable
  },

  async deleteTimetable(id: number): Promise<{ success: boolean }> {
    state.timetables = state.timetables.filter(
      (timetable) => timetable.id !== id,
    )
    state.timetableBlocks = state.timetableBlocks.filter(
      (block) => block.timetableId !== id,
    )
    save()
    return { success: true }
  },

  async getTimetableCategories(): Promise<TimetableCategory[]> {
    return [...state.timetableCategories].sort((a, b) => a.id - b.id)
  },

  async createTimetableCategory(data: {
    name: string
    color: string
  }): Promise<TimetableCategory> {
    const category: TimetableCategory = {
      id: nextId(state.timetableCategories),
      name: data.name,
      color: data.color,
      createdAt: nowIso(),
    }
    state.timetableCategories.push(category)
    save()
    return category
  },

  async updateTimetableCategory(data: {
    id: number
    name?: string
    color?: string
  }): Promise<TimetableCategory | undefined> {
    const category = state.timetableCategories.find(
      (entry) => entry.id === data.id,
    )
    if (!category) return undefined
    if (data.name !== undefined) category.name = data.name
    if (data.color !== undefined) category.color = data.color
    save()
    return category
  },

  async deleteTimetableCategory(id: number): Promise<{ success: boolean }> {
    state.timetableCategories = state.timetableCategories.filter(
      (category) => category.id !== id,
    )
    state.timetableBlocks = state.timetableBlocks.filter(
      (block) => block.categoryId !== id,
    )
    save()
    return { success: true }
  },

  async getTimetableBlocks(timetableId: number): Promise<TimetableBlock[]> {
    return state.timetableBlocks
      .filter((block) => block.timetableId === timetableId)
      .sort((a, b) => a.id - b.id)
  },

  async createTimetableBlock(
    data: Omit<TimetableBlock, 'id' | 'createdAt'>,
  ): Promise<TimetableBlock> {
    const block: TimetableBlock = {
      id: nextId(state.timetableBlocks),
      ...data,
      createdAt: nowIso(),
    }
    state.timetableBlocks.push(block)
    save()
    return block
  },

  async updateTimetableBlock(
    data: Partial<TimetableBlock> & { id: number },
  ): Promise<TimetableBlock | undefined> {
    const block = state.timetableBlocks.find((entry) => entry.id === data.id)
    if (!block) return undefined
    Object.assign(block, data)
    save()
    return block
  },

  async deleteTimetableBlock(id: number): Promise<{ success: boolean }> {
    state.timetableBlocks = state.timetableBlocks.filter(
      (block) => block.id !== id,
    )
    save()
    return { success: true }
  },

  async createGradeYear(data: { name: string }): Promise<GradeYear> {
    const year: GradeYear = {
      id: nextId(state.gradeYears),
      name: data.name,
      createdAt: nowIso(),
    }
    state.gradeYears.push(year)
    save()
    return year
  },

  async deleteGradeYear(id: number): Promise<{ success: boolean }> {
    state.gradeYears = state.gradeYears.filter((year) => year.id !== id)
    state.gradeModules = state.gradeModules.filter(
      (module) => module.yearId !== id,
    )
    save()
    return { success: true }
  },

  async getGrades(): Promise<{
    years: GradeYear[]
    modules: GradeModule[]
  }> {
    return {
      years: [...state.gradeYears].sort((a, b) => a.id - b.id),
      modules: [...state.gradeModules].sort((a, b) => a.id - b.id),
    }
  },

  async createGradeModule(
    data: Omit<GradeModule, 'id' | 'createdAt'>,
  ): Promise<GradeModule> {
    const module: GradeModule = {
      id: nextId(state.gradeModules),
      ...data,
      createdAt: nowIso(),
    }
    state.gradeModules.push(module)
    save()
    return module
  },

  async updateGradeModuleGrades(data: {
    id: number
    examGrade?: number | null
    contGrade?: number | null
  }): Promise<{ success: boolean }> {
    const module = state.gradeModules.find((entry) => entry.id === data.id)
    if (module) {
      if (data.examGrade !== undefined) module.examGrade = data.examGrade
      if (data.contGrade !== undefined) module.contGrade = data.contGrade
      save()
    }
    return { success: true }
  },

  async deleteGradeModule(id: number): Promise<{ success: boolean }> {
    state.gradeModules = state.gradeModules.filter(
      (module) => module.id !== id,
    )
    save()
    return { success: true }
  },
}
