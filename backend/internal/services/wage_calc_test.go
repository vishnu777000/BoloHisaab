package services

import "testing"

func TestCalculateWorkingHours(t *testing.T) {
	tests := []struct {
		name      string
		start     string
		end       string
		breakMins int
		want      float64
		wantErr   bool
	}{
		{"standard 8am-5pm with 1h break", "08:00", "17:00", 60, 8.0, false},
		{"no break 9am-6pm", "09:00", "18:00", 0, 9.0, false},
		{"overnight shift", "22:00", "06:00", 30, 7.5, false},
		{"negative break error", "08:00", "17:00", -10, 0, true},
		{"invalid time format", "8am", "17:00", 0, 0, true},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := CalculateWorkingHours(tc.start, tc.end, tc.breakMins)
			if (err != nil) != tc.wantErr {
				t.Fatalf("err = %v, wantErr = %v", err, tc.wantErr)
			}
			if !tc.wantErr && got != tc.want {
				t.Fatalf("got %.2f, want %.2f", got, tc.want)
			}
		})
	}
}

func TestOutstandingAndStatus(t *testing.T) {
	if got := CalculateOutstanding(600, 400); got != 200 {
		t.Fatalf("expected 200, got %d", got)
	}
	if got := CalculateOutstanding(600, 700); got != 0 {
		t.Fatalf("overpayment should clamp outstanding to 0, got %d", got)
	}
	if got := DetermineEntryStatus(600, 0); got != "pending" {
		t.Fatalf("expected pending, got %s", got)
	}
	if got := DetermineEntryStatus(600, 400); got != "partial" {
		t.Fatalf("expected partial, got %s", got)
	}
	if got := DetermineEntryStatus(600, 600); got != "paid" {
		t.Fatalf("expected paid, got %s", got)
	}
	if got := CalculateHourlyWage(7.5, 100); got != 750 {
		t.Fatalf("expected 750, got %d", got)
	}
}
