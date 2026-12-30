# Contributing

## Set up

```sh
mise install
git config core.hooksPath hooks/git
task install:web
```

`task dev` serves the site with reload on port 3000. `task up` builds the image and runs it through Compose.

The commit hook needs `python3` on the path. You need a container engine for `check:image` and `check:chart-install`. The default is Podman. Set `ENGINE=docker` to use Docker for the chart install.

The repository holds the site (`apps/site`), the image (`build/site`), the Helm chart (`charts/ostendorf-dev`) and the scripts of the checks (`scripts`, with tests in `tests`).

## Checks

```sh
task check --concurrency 4
```

The full run builds an image, starts a k3s cluster and runs a browser. A lower concurrency keeps the builds from timing out on a small machine.

Each check is its own task named `check:<name>`. CI runs one job per check, named like the check.

- `check:site-lint`, `check:site-typecheck`, `check:site-test` and `check:site-i18n` cover the site. The last one fails when the two languages differ in their keys.
- `check:site-build` prerenders the site and checks the files. `check:site-e2e` runs a browser against the real server, with an accessibility scan.
- `check:seo` builds the site as the image builds it, serves it in two layouts (the root of a host, and below a path) and checks the search engine data of every page the sitemap lists. In both layouts it also checks that the images on each localized home page load.
- `check:image` builds the site and API images, runs each read-only, without capabilities and without network, and reads real answers.
- `check:go-lint`, `check:go-fmt` and `check:go-test` cover the Go code of the API. The tests run with the race detector, which needs cgo and so a C compiler. `check:generate` runs oapi-codegen on `api/openapi.yaml` and fails when a generated file changes. `task generate` writes them.
- `check:chart-lint`, `check:chart-unittest`, `check:chart-kubeconform`, `check:chart-docs` and `check:chart-install` cover the chart. The last one installs it into a k3s cluster that enforces NetworkPolicy, in four layouts (the root of a host, below a path, the API with `cvd` only, and the API with `cvd` and the contact form), and requests the page and the API. The container engine must be able to run a privileged container. Rootless podman may not, and then `ENGINE=docker task check:chart-install` works.
- `check:lint` and `check:test` cover the Python scripts. `check:spelling`, `check:wording`, `check:license-headers` and `check:license-spdx` cover the text and the files.
- `check:commit-subjects` and `check:commit-signoff` check the commit messages of the range from `origin/main`. `check:commit-signatures` asks GitHub whether every commit of the pull request is verified. It has nothing to do outside a pull request run, and a pull request run that cannot check fails.
- `check:gitignore` fails when the `.gitignore` differs from the stacks in its managed region. `task gitignore:sync` renders the region again after a tool update. Add own lines below the region, with a comment that says why.

## CV data

The pages read stations, degrees, client projects, skills and projects from [cv](https://github.com/ostendorf-cloud/cv). `go.mod` pins its version once, for the data of the build and for the client of the API.

`task generate:cv` renders the data of that version, keeps the fields that the site shows and writes them to `apps/site/data/cv`. Git ignores the folder, and every task that needs it runs the generator first. The image build does the same in a Go stage. Never edit the files by hand: change the data in `cv` and release it.

Renovate raises the version. New stations, degrees and projects then appear by themselves. These need a change here:

- A client project needs its texts in `work.results` of both message files and its id in `apps/site/shared/layers.ts`.
- A tool tile needs an entry in `apps/site/shared/tools.ts`, and a logo needs the check described in `apps/site/logos.md`.
- A station that stays off the page goes into the hidden ids in `apps/site/shared/layers.ts`.
- A new status or license kind needs a label in `projects` of both message files. `check:site-test` fails without it.

Run `task site:pictures` after a change that the pictures of the README show.

The portrait is `assets/portrait.jpg` of `cv`, copied unchanged to `apps/site/app/assets/portrait.jpg`. `task site:pictures` takes the pictures of the README again. After a change of the headline, set the line breaks in `apps/site/scripts/og-image.ts` and run `task site:og-images`.

## Commits and pull requests

- Conventional Commit: `type(scope): subject`, at most 72 characters.
- Every commit is signed and has a `Signed-off-by` line: `git commit -s`.
- One feature per pull request, with its tests.
- Pull requests are squash merged.

## Releases

Releases are cut with `release-me`. It keeps one release pull request open with the next version and the changelog. Merging that pull request tags the commit and creates the release as a draft. The workflow `release` then builds the image `ghcr.io/<owner>/ostendorf-dev-site` for `linux/amd64` and `linux/arm64`, pushes it with an SBOM and a provenance attestation, and signs it with keyless `cosign`. After the image it pushes the chart as `oci://ghcr.io/<owner>/charts/ostendorf-dev` and signs it. The version of the chart and its `appVersion` is the release version. When everything is there, the workflow makes the release public.

The image has one tag, its full version. No tag moves, and a published version is never overwritten. To repeat a failed publish for an existing tag, run the workflow by hand on `main` with the tag.

Releases start once the variable `GH_APP_RELEASE_CLIENT_ID` and the secret `GH_APP_RELEASE_PRIVATE_KEY` of a GitHub App with write access to contents, pull requests and issues exist. Until then the release job is skipped. After the first release the owner makes the packages `ostendorf-dev-site` and `charts/ostendorf-dev` public in the package settings.
