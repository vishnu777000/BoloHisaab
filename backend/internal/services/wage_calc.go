package services

import (
	"fmt"
	"math"
	"strconv"
	"strings"
)

// CalculateWorkingHours computes net working hours from HH:MM start/end and break minutes.
func CalculateWorkingHours(startTime, endTime string, breakMins int) (float64, error) {
	sm, err := parseHHMM(startTime)
	if err != nil {
		return 0, err
	}
	em, err := parseHHMM(endTime)
	if err != nil {
		return 0, err
	}
	if breakMins < 0 {
		return 0, fmt.Errorf("break duration cannot be negative")
	}
	diff := em - sm
	if diff <= 0 {
		diff += 24 * 60 // overnight shift
	}
	netMins := diff - breakMins
	if netMins <= 0 {
		return 0, fmt.Errorf("working duration must be positive after subtracting break")
	}
	hours := math.Round((float64(netMins)/60.0)*100) / 100
	return hours, nil
}

func parseHHMM(s string) (int, error) {
	parts := strings.Split(strings.TrimSpace(s), ":")
	if len(parts) != 2 {
		return 0, fmt.Errorf("invalid time format %q, expected HH:MM", s)
	}
	h, err := strconv.Atoi(parts[0])
	if err != nil || h < 0 || h > 23 {
		return 0, fmt.Errorf("invalid hour in %q", s)
	}
	m, err := strconv.Atoi(parts[1])
	if err != nil || m < 0 || m > 59 {
		return 0, fmt.Errorf("invalid minute in %q", s)
	}
	return h*60 + m, nil
}

// CalculateOutstanding returns remaining balance >= 0.
func CalculateOutstanding(agreedWage, allocatedPaid int64) int64 {
	if agreedWage <= allocatedPaid {
		return 0
	}
	return agreedWage - allocatedPaid
}

// DetermineEntryStatus returns pending, partial, or paid.
func DetermineEntryStatus(agreedWage, allocatedPaid int64) string {
	if allocatedPaid <= 0 {
		return "pending"
	}
	if allocatedPaid >= agreedWage {
		return "paid"
	}
	return "partial"
}

// CalculateHourlyWage computes rounded whole-rupee wage from hours and hourly rate.
func CalculateHourlyWage(hours float64, hourlyRate int64) int64 {
	if hours <= 0 || hourlyRate <= 0 {
		return 0
	}
	return int64(math.Round(hours * float64(hourlyRate)))
}
