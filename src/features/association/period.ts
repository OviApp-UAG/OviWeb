const periodFormat = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', timeZone: 'America/Mexico_City',
})

export function getSummaryPeriod(date = new Date()) {
  return periodFormat.format(date)
}
