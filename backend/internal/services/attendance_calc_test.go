package services

import (
	"testing"
	"time"
)

func TestCalculateShiftHours(t *testing.T) {
	base := time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC)

	t.Run("standard 8 hour shift has zero overtime", func(t *testing.T) {
		total, ot := CalculateShiftHours(base, base.Add(8*time.Hour))
		if total != 8.0 || ot != 0.0 {
			t.Fatalf("expected 8.0 / 0.0, got %.2f / %.2f", total, ot)
		}
	})

	t.Run("10.5 hour shift yields 2.5 overtime hours", func(t *testing.T) {
		total, ot := CalculateShiftHours(base, base.Add(10*time.Hour+30*time.Minute))
		if total != 10.5 || ot != 2.5 {
			t.Fatalf("expected 10.5 / 2.5, got %.2f / %.2f", total, ot)
		}
	})

	t.Run("checkout before checkin returns zeros", func(t *testing.T) {
		total, ot := CalculateShiftHours(base, base.Add(-1*time.Hour))
		if total != 0 || ot != 0 {
			t.Fatalf("expected 0 / 0, got %.2f / %.2f", total, ot)
		}
	})
}
