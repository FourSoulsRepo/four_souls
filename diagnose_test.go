package main

import (
	"testing"

	"github.com/wailsapp/wails/v2/pkg/options/linux"
)

// TestLinuxOptions: the webview's GPU policy is always on unless
// FOURSOULS_GPU_POLICY asks for ondemand or never; an unknown value is
// always on too (ADR 036; GR-76).
func TestLinuxOptions(t *testing.T) {
	for value, want := range map[string]linux.WebviewGpuPolicy{
		"":          linux.WebviewGpuPolicyAlways,
		"always":    linux.WebviewGpuPolicyAlways,
		"ondemand":  linux.WebviewGpuPolicyOnDemand,
		" Never ":   linux.WebviewGpuPolicyNever,
		"sometimes": linux.WebviewGpuPolicyAlways,
	} {
		if got := linuxOptions(value); got == nil || got.WebviewGpuPolicy != want {
			t.Errorf("linuxOptions(%q) = %+v, want policy %v", value, got, want)
		}
	}
}
