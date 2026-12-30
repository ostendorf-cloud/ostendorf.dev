// SPDX-License-Identifier: Apache-2.0
import { monthOf, yearOf, type Period } from '../../shared/cv'

export function usePeriodLabel(precision: 'year' | 'month') {
  const { t, n, locale } = useI18n()
  const month = computed(() => new Intl.DateTimeFormat(locale.value, {
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }))
  const format = (date: string) => precision === 'year' ? n(yearOf(date), { useGrouping: false }) : month.value.format(monthOf(date))
  return ({ start, end }: Pick<Period, 'start' | 'end'>) => {
    const from = format(start)
    if (end === null) return t('dates.since', { date: from })
    const to = format(end)
    return from === to ? from : t('dates.range', { from, to })
  }
}
