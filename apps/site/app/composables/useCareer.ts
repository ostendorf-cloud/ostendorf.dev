// SPDX-License-Identifier: Apache-2.0
import { byId, newestFirst, type Position } from '../../shared/cv'
import { career } from '../../shared/layers'

export function useCareer() {
  const cv = useCv()
  const positions = computed(() => {
    const cancom = newestFirst(cv.value.experience.filter(({ id }) =>
      ['cancom-working-student', 'cancom-internship-semester', 'cancom-working-student-2022'].includes(id),
    ))
    const latestCancom = cancom[0]
    const firstCancom = cancom.at(-1)
    const relevant = cv.value.experience.filter(({ id }) =>
      id !== 'self-employed-event-technician' && !id.startsWith('fh-tutor-') && !byId(cancom, id),
    )
    const tutoring = newestFirst(cv.value.experience.filter(({ id }) => id.startsWith('fh-tutor-')))
    const firstTutor = tutoring.at(-1)
    const lastTutor = tutoring[0]
    const merged: (Position & { titleKey?: string; sourceIds: string[] })[] =
      relevant.map((entry) => ({ ...entry, sourceIds: [entry.id] }))
    if (latestCancom && firstCancom) {
      merged.push({
        ...latestCancom,
        sourceIds: cancom.map(({ id }) => id),
        start: firstCancom.start,
        titleKey: cancom.length > 1 ? 'career.cancom' : undefined,
      })
    }
    if (firstTutor && lastTutor) {
      merged.push({ ...lastTutor, start: firstTutor.start, titleKey: 'career.tutor', sourceIds: tutoring.map(({ id }) => id) })
    }
    return newestFirst(merged)
  })
  const education = computed(() => newestFirst(cv.value.education))
  const timeline = computed(() => {
    const entries = [
      ...positions.value.map((entry) => ({ ...entry, place: entry.employer })),
      ...education.value.map((entry) => ({ ...entry, title: entry.degree, place: entry.institution, titleKey: undefined })),
    ]
    return career.flatMap((id) => {
      const entry = byId(entries, id)
      return entry ? [entry] : []
    })
  })
  return { positions, education, timeline }
}
