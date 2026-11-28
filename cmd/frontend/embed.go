package main

import "embed"

// distFS is Vite's build with the prerender output written into it: the
// assets, the pages per language, the 404 page per language, sitemap.xml and
// the three favicon files. "task web:build" and "task prerender" write it,
// and the pattern matches no file before they ran, which fails the build.
// It sits under cmd/frontend because go:embed resolves relative to the file
// holding the directive.
//
//go:embed dist
var distFS embed.FS
