// SPDX-License-Identifier: Apache-2.0

// Command site-data turns the cv.<lang>.json files written by `cv render json`
// into the reduced cv.<lang>.json and projects.<lang>.json files bundled by the site.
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
	var inDir, outDir string
	fs.StringVar(&inDir, "in", "", "directory containing cv.de.json and cv.en.json")
	fs.StringVar(&outDir, "out", "", "directory where reduced JSON files are written")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() != 0 || inDir == "" || outDir == "" {
		return fmt.Errorf("usage: site-data --in <dir> --out <dir>")
	}

	outputs := make(map[string][]byte, len(languages)*2)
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
		cvBytes, err := marshalPretty(sitedata.ReduceBuildCV(doc, german))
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
