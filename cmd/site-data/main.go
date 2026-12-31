// SPDX-License-Identifier: Apache-2.0

// Command site-data turns the cv.<lang>.json files written by `cv render json`
// into the JSON and verified logos bundled by the site.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"github.com/ostendorf-cloud/cv"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/sitedata"
)

var languages = []string{"de", "en"}

func main() {
	if err := run(os.Args[1:], os.Stdout); err != nil {
		_, _ = fmt.Fprintf(os.Stderr, "site-data: %v\n", err)
		os.Exit(1)
	}
}

func run(args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("site-data", flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	var inDir, outDir, logoDir string
	fs.StringVar(&inDir, "in", "", "directory containing cv.de.json and cv.en.json")
	fs.StringVar(&outDir, "out", "", "directory where reduced JSON files are written")
	fs.StringVar(&logoDir, "logos", "", "directory of PNGs in the pinned CV module")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() != 0 || inDir == "" || outDir == "" {
		return fmt.Errorf("usage: site-data --in <dir> --out <dir> [--logos <dir>]")
	}

	outputs := make(map[string][]byte, len(languages)*2)
	logos := make(map[string][]byte)
	var german cv.CV
	for _, lang := range languages {
		src := filepath.Join(inDir, fmt.Sprintf("cv.%s.json", lang))
		raw, err := os.ReadFile(src) //nolint:gosec // Build-time input directory specified by caller.
		if err != nil {
			return fmt.Errorf("read %s: %w", src, err)
		}
		doc, err := sitedata.ParseCV(raw, lang)
		if err != nil {
			return err
		}
		if lang == "de" {
			german = doc
		}
		build := sitedata.ReduceBuildCV(doc, german)
		if err := sitedata.CollectLogos(logoDir, build.Technologies, logos); err != nil {
			return err
		}
		cvBytes, err := marshalPretty(build)
		if err != nil {
			return err
		}
		projBytes, err := marshalPretty(sitedata.ReduceProjectsFromCV(doc, nil))
		if err != nil {
			return err
		}
		outputs[fmt.Sprintf("cv.%s.json", lang)] = cvBytes
		outputs[fmt.Sprintf("projects.%s.json", lang)] = projBytes
	}

	if err := os.MkdirAll(outDir, 0o750); err != nil {
		return err
	}
	logoOut := filepath.Join(outDir, "logos")
	if err := os.RemoveAll(logoOut); err != nil {
		return err
	}
	if len(logos) > 0 {
		if err := os.MkdirAll(logoOut, 0o750); err != nil {
			return err
		}
		for name, data := range logos {
			if err := os.WriteFile(filepath.Join(logoOut, name), data, 0o644); err != nil { //nolint:gosec // Static server reads public assets as an unprivileged user.
				return err
			}
		}
	}

	for _, name := range []string{"cv.de.json", "cv.en.json", "projects.de.json", "projects.en.json"} {
		target := filepath.Join(outDir, name)
		if err := os.WriteFile(target, outputs[name], 0o600); err != nil {
			return err
		}
		if _, err := fmt.Fprintln(stdout, target); err != nil {
			return err
		}
	}
	return nil
}

func marshalPretty(v any) ([]byte, error) {
	b, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return nil, err
	}
	return append(b, '\n'), nil
}
