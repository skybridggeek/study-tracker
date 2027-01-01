export type ThemeMode = 'system' | 'light' | 'dark'

export type ViewName =
  | 'dashboard'
  | 'focus'
  | 'subjects'
  | 'history'
  | 'settings'

export interface Subject {
  id: string
  name: string
  color: string
  weeklyGoalMinutes: number
  createdAt: number
}

export interface StudySession {
  id: string
  subjectId: string
  startedAt: string
  durationSeconds: number
  note: string
}

export interface Settings {
  dailyGoalMinutes: number
  theme: ThemeMode
}

export interface AppData {
  version: 1
  subjects: Subject[]
  sessions: StudySession[]
  settings: Settings
}

export type TimerMode = 'stopwatch' | 'countdown'

export interface TimerState {
  subjectId: string | null
  mode: TimerMode
  targetSeconds: number
  elapsedBefore: number
  runningSince: number | null
  completed: boolean
  note: string
}
