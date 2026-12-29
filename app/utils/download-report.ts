// Downloads a file from the API through the browser, with the session cookie.
export async function downloadFile(path: string, filename: string): Promise<void> {
  const res = await fetch(path, { credentials: 'include' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

// Downloads one report of an event as a CSV file.
export async function downloadReportCsv(eventId: string, type: string): Promise<void> {
  await downloadFile(
    `/api/admin/events/${eventId}/reports?type=${encodeURIComponent(type)}&format=csv`,
    `${type}-${new Date().toISOString().slice(0, 10)}.csv`,
  )
}
