// SPDX-License-Identifier: Apache-2.0

package sitedata

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"image/png"
	"os"
	"path/filepath"

	"github.com/ostendorf-cloud/ostendorf.dev/internal/api/gen"
)

// CollectLogos verifies and collects the referenced PNGs from the pinned module.
func CollectLogos(dir string, catalog *[]gen.CvTechnology, files map[string][]byte) error {
	if catalog == nil {
		return nil
	}
	for _, tool := range *catalog {
		if tool.Logo == nil {
			continue
		}
		for _, digest := range []string{tool.Logo.Light, tool.Logo.Dark} {
			name := digest + ".png"
			if _, found := files[name]; found {
				continue
			}
			hash, err := hex.DecodeString(digest)
			if err != nil || len(hash) != sha256.Size {
				return fmt.Errorf("invalid logo digest for %s", tool.Id)
			}
			data, err := os.ReadFile(filepath.Join(dir, name)) //nolint:gosec // Only names validated as hexadecimal are used.
			if err != nil {
				return fmt.Errorf("read logo for %s: %w", tool.Id, err)
			}
			actual := sha256.Sum256(data)
			if hex.EncodeToString(actual[:]) != digest {
				return fmt.Errorf("logo digest mismatch for %s", tool.Id)
			}
			if _, err := png.DecodeConfig(bytes.NewReader(data)); err != nil {
				return fmt.Errorf("decode PNG logo for %s: %w", tool.Id, err)
			}
			files[name] = data
		}
	}
	return nil
}
