package embedfs

import (
	"errors"
	"io/fs"
	"testing"
	"testing/fstest"
)

func TestSubtree(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		fsys    fs.FS
		dir     string
		wantErr bool
	}{
		{
			name:    "directory missing",
			fsys:    fstest.MapFS{"other/en/index.html": &fstest.MapFile{Data: []byte("<html></html>")}},
			dir:     "dist",
			wantErr: true,
		},
		{
			name:    "empty filesystem",
			fsys:    fstest.MapFS{},
			dir:     "dist",
			wantErr: true,
		},
		{
			name: "directory present",
			fsys: fstest.MapFS{"dist/assets/app.js": &fstest.MapFile{Data: []byte("console.log(1)")}},
			dir:  "dist",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			sub, err := Subtree(tc.fsys, tc.dir)
			if tc.wantErr {
				if !errors.Is(err, fs.ErrNotExist) {
					t.Fatalf("Subtree() error = %v, want fs.ErrNotExist", err)
				}
				return
			}
			if err != nil {
				t.Fatalf("Subtree() error = %v, want nil", err)
			}
			if _, err := fs.Stat(sub, "assets/app.js"); err != nil {
				t.Errorf("fs.Stat(sub, assets/app.js) error = %v, want nil", err)
			}
		})
	}
}
