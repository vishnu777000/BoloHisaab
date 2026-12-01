package services

import (
	"math"
	"time"
)

const standardShiftHours = 8.0

// CalculateShiftHours computes total working hours and overtime (> 8.0h) between check-in and check-out.
func CalculateShiftHours(checkIn, checkOut time.Time) (totalHours, overtimeHours float64) {
	if !checkOut.After(checkIn) {
		return 0, 0
	}
	raw := checkOut.Sub(checkIn).Hours()
	total := math.Round(raw*100) / 100
	overtime := 0.0
	if total > standardShiftHours {
		overtime = math.Round((total-standardShiftHours)*100) / 100
	}
	return total, overtime
}
