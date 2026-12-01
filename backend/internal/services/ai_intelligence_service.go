package services

import (
	"fmt"
	"math"
	"regexp"
	"sort"
	"strings"
)

type WorkAnomaly struct {
	Type        string `json:"type"`
	Severity    string `json:"severity"`
	WorkDate    string `json:"work_date"`
	Description string `json:"description"`
	EntryID     string `json:"entry_id,omitempty"`
}

type WorkEntrySnapshot struct {
	ID           string
	WorkDate     string
	WorkingHours float64
	AgreedWage   int64
}

type PaymentSnapshot struct {
	ID          string
	PaymentDate string
	Amount      int64
}

type EarningsForecast struct {
	HistoricalDays      int     `json:"historical_days"`
	AvgDailyWage        int64   `json:"avg_daily_wage"`
	AvgDaysPerWeek      float64 `json:"avg_days_per_week"`
	EstimatedNext7Days  int64   `json:"estimated_next_7_days"`
	EstimatedNext30Days int64   `json:"estimated_next_30_days"`
	IsEstimate          bool    `json:"is_estimate"`
	Label               string  `json:"label"`
}

// DetectWorkAnomalies flags potential duplicates, unusual hours, and wage outliers for review without accusing fraud.
func DetectWorkAnomalies(entries []WorkEntrySnapshot, payments []PaymentSnapshot) []WorkAnomaly {
	anomalies := []WorkAnomaly{}

	// 1. Duplicate work entries (same date + same agreed wage)
	seenWork := map[string]string{}
	var wages []int64
	for _, e := range entries {
		wages = append(wages, e.AgreedWage)
		key := fmt.Sprintf("%s:%d", e.WorkDate, e.AgreedWage)
		if _, exists := seenWork[key]; exists {
			anomalies = append(anomalies, WorkAnomaly{
				Type:        "duplicate_work_entry",
				Severity:    "medium",
				WorkDate:    e.WorkDate,
				EntryID:     e.ID,
				Description: fmt.Sprintf("Multiple work entries found on %s with ₹%d wage. Please review.", e.WorkDate, e.AgreedWage),
			})
		} else {
			seenWork[key] = e.ID
		}
		if e.WorkingHours > 14 || (e.WorkingHours > 0 && e.WorkingHours < 1) {
			anomalies = append(anomalies, WorkAnomaly{
				Type:        "unusual_working_hours",
				Severity:    "low",
				WorkDate:    e.WorkDate,
				EntryID:     e.ID,
				Description: fmt.Sprintf("Unusual shift duration (%.1f hrs) recorded on %s. Please verify.", e.WorkingHours, e.WorkDate),
			})
		}
	}

	// 2. Wage outlier check against median wage
	if len(wages) >= 3 {
		sorted := append([]int64{}, wages...)
		sort.Slice(sorted, func(i, j int) bool { return sorted[i] < sorted[j] })
		median := sorted[len(sorted)/2]
		if median > 0 {
			for _, e := range entries {
				if e.AgreedWage > median*2 || (e.AgreedWage > 0 && e.AgreedWage*2 < median) {
					anomalies = append(anomalies, WorkAnomaly{
						Type:        "wage_variance",
						Severity:    "low",
						WorkDate:    e.WorkDate,
						EntryID:     e.ID,
						Description: fmt.Sprintf("Wage ₹%d on %s differs noticeably from your usual ₹%d.", e.AgreedWage, e.WorkDate, median),
					})
				}
			}
		}
	}

	// 3. Duplicate payment submissions
	seenPay := map[string]bool{}
	for _, p := range payments {
		key := fmt.Sprintf("%s:%d", p.PaymentDate, p.Amount)
		if seenPay[key] {
			anomalies = append(anomalies, WorkAnomaly{
				Type:        "duplicate_payment",
				Severity:    "medium",
				WorkDate:    p.PaymentDate,
				EntryID:     p.ID,
				Description: fmt.Sprintf("Repeated payment of ₹%d on %s. Verify it was not entered twice.", p.Amount, p.PaymentDate),
			})
		}
		seenPay[key] = true
	}

	return anomalies
}

// ComputeEarningsForecast calculates historical averages and clearly labeled projections.
func ComputeEarningsForecast(entries []WorkEntrySnapshot, windowDays int) EarningsForecast {
	if windowDays <= 0 {
		windowDays = 30
	}
	if len(entries) == 0 {
		return EarningsForecast{
			IsEstimate: true,
			Label:      "Estimate unavailable: record a few workdays first.",
		}
	}
	var sum int64
	uniqueDates := map[string]bool{}
	for _, e := range entries {
		sum += e.AgreedWage
		uniqueDates[e.WorkDate] = true
	}
	daysWorked := len(uniqueDates)
	avgWage := sum / int64(len(entries))
	weeks := float64(windowDays) / 7.0
	avgDaysPerWeek := math.Round((float64(daysWorked)/weeks)*10) / 10
	if avgDaysPerWeek > 7 {
		avgDaysPerWeek = 7
	}
	est7 := int64(math.Round(avgDaysPerWeek * float64(avgWage)))
	est30 := int64(math.Round((avgDaysPerWeek / 7.0) * 30.0 * float64(avgWage)))

	return EarningsForecast{
		HistoricalDays:      daysWorked,
		AvgDailyWage:        avgWage,
		AvgDaysPerWeek:      avgDaysPerWeek,
		EstimatedNext7Days:  est7,
		EstimatedNext30Days: est30,
		IsEstimate:          true,
		Label:               fmt.Sprintf("Estimate based on %d recent workdays (avg ₹%d/day). Actual earnings depend on work availability.", daysWorked, avgWage),
	}
}

var (
	reDocDate   = regexp.MustCompile(`\b(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})\b`)
	reDocAmount = regexp.MustCompile(`(?i)(?:₹|rs\.?|inr|total|paid|wage|amount)\s*[:\-]?\s*(\d[\d,]*)`)
	reDocEmp    = regexp.MustCompile(`(?i)(?:employer|contractor|company|from|site)\s*[:\-]\s*([A-Za-z0-9 .&-]{2,60})`)
)

type DocumentExtractionResult struct {
	DocType         string `json:"doc_type"`
	ExtractedDate   string `json:"extracted_date"`
	ExtractedAmount int64  `json:"extracted_amount"`
	EmployerName    string `json:"employer_name"`
	ConfidenceNote  string `json:"confidence_note"`
}

// ExtractDocumentDetails parses uploaded receipt/slip text into structured fields for worker confirmation.
func ExtractDocumentDetails(rawText, hintType string) DocumentExtractionResult {
	lower := strings.ToLower(rawText)
	docType := hintType
	if docType == "" {
		switch {
		case strings.Contains(lower, "agreement") || strings.Contains(lower, "contract"):
			docType = "work_agreement"
		case strings.Contains(lower, "slip") || strings.Contains(lower, "payslip"):
			docType = "wage_slip"
		default:
			docType = "payment_receipt"
		}
	}

	var dateStr string
	if m := reDocDate.FindStringSubmatch(rawText); len(m) > 1 {
		dateStr = m[1]
	}

	var amount int64
	if m := reDocAmount.FindStringSubmatch(rawText); len(m) > 1 {
		amount = parseMoney(m[1])
	} else {
		amount = findFirstMoney(rawText)
	}

	var emp string
	if m := reDocEmp.FindStringSubmatch(rawText); len(m) > 1 {
		emp = strings.TrimSpace(m[1])
	}

	return DocumentExtractionResult{
		DocType:         docType,
		ExtractedDate:   dateStr,
		ExtractedAmount: amount,
		EmployerName:    emp,
		ConfidenceNote:  "Extracted automatically — please review and confirm before saving.",
	}
}
