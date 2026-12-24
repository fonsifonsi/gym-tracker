import { toDay } from '../logic/dates'
import { BackupError } from '../logic/backup'
import { clearAll, exportText, patchSettings, readBackup, restore } from '../store'
import { saveFile } from '../ui/device'
import { ask, toast } from '../ui/kit'

export async function exportNow() {
  if (!(await saveFile(`gym-tracker-${toDay(Date.now())}.json`, exportText()))) return
  patchSettings({ lastBackupAt: Date.now(), backupSnoozedAt: null })
  toast('Backup saved')
}
export async function importFile(file: File) {
  try {
    const { data } = readBackup(await file.text())
    const n = (x: number, w: string) => `${x} ${w}${x === 1 ? '' : 's'}`
    const ok = await ask({
      title: 'Replace everything with this backup?',
      body: `It has ${n(data.sessions.length, 'workout')}, ${n(data.routines.length, 'routine')} and ${n(data.sleep.length, 'night')} of sleep. What is on this phone now is overwritten.`,
      yes: 'Replace with the backup',
    })
    if (!ok) return
    toast((await restore(data)) ? 'Backup restored' : 'Could not save. Nothing was changed.')
  } catch (e) {
    toast(e instanceof BackupError ? e.message : 'This file could not be read. Nothing was changed.')
  }
}
export async function wipe() {
  if (!(await ask({ title: 'Clear all data?', body: 'Workouts, routines, sleep and settings are deleted from this phone. Export a backup first if you want to keep them.', yes: 'Continue' }))) return
  if (!(await ask({ title: 'This cannot be undone', body: 'Only a backup file can bring your data back.', yes: 'Delete everything' }))) return
  await clearAll()
  toast('All data cleared')
}
