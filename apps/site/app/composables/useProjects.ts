// SPDX-License-Identifier: Apache-2.0

import de from '../../data/cv/projects.de.json'
import en from '../../data/cv/projects.en.json'
import { isProjectsResponse, type ProjectsResponse } from '../../shared/cv'

const bundled = { de: de as ProjectsResponse, en: en as ProjectsResponse }
const useProjectFeed = defineSiteFeed<ProjectsResponse>('projects', bundled, isProjectsResponse)

// Without any release in the build data, a missing release says nothing about the project.
const releasesBundled = bundled.en.items.some((project) => project.latest_release !== null)

/** The projects in the current language, and whether a project without a release really has none. */
export function useProjects() {
  const { data, isFresh } = useProjectFeed()
  return {
    items: computed(() => data.value.items),
    releasesKnown: computed(() => isFresh.value || releasesBundled),
  }
}
