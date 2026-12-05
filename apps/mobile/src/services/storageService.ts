import type { ScanRecord, BeachReport } from '../types/detection'

const STORAGE_KEY = 'vastumterra_scans'
const REPORTS_KEY = 'vastumterra_reports'

export function saveRecord(record: ScanRecord): void {
  const records = loadRecords()
  records.unshift(record)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 100)))
}

export function loadRecords(): ScanRecord[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
  } catch {
    return []
  }
}

export function deleteRecord(id: string): void {
  const records = loadRecords().filter(r => r.id !== id)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function saveReport(report: BeachReport): void {
  const reports = loadReports()
  reports.unshift(report)
  localStorage.setItem(REPORTS_KEY, JSON.stringify(reports.slice(0, 100)))
}

export function loadReports(): BeachReport[] {
  try {
    return JSON.parse(localStorage.getItem(REPORTS_KEY) ?? '[]')
  } catch {
    return []
  }
}

export function deleteReport(id: string): void {
  const reports = loadReports().filter(r => r.id !== id)
  localStorage.setItem(REPORTS_KEY, JSON.stringify(reports))
}
