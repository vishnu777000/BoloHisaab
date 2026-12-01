package services

import "testing"

func TestDetectWorkAnomalies(t *testing.T) {
	entries := []WorkEntrySnapshot{
		{ID: "1", WorkDate: "2026-11-28", WorkingHours: 8, AgreedWage: 600},
		{ID: "2", WorkDate: "2026-11-28", WorkingHours: 8, AgreedWage: 600}, // duplicate
		{ID: "3", WorkDate: "2026-11-29", WorkingHours: 16, AgreedWage: 1800}, // unusual hours + variance
	}
	payments := []PaymentSnapshot{
		{ID: "p1", PaymentDate: "2026-11-28", Amount: 500},
		{ID: "p2", PaymentDate: "2026-11-28", Amount: 500}, // duplicate payment
	}

	anomalies := DetectWorkAnomalies(entries, payments)
	if len(anomalies) < 3 {
		t.Fatalf("expected at least 3 anomalies, got %d: %+v", len(anomalies), anomalies)
	}
}

func TestComputeEarningsForecast(t *testing.T) {
	entries := []WorkEntrySnapshot{
		{ID: "1", WorkDate: "2026-11-25", AgreedWage: 600},
		{ID: "2", WorkDate: "2026-11-26", AgreedWage: 700},
		{ID: "3", WorkDate: "2026-11-27", AgreedWage: 800},
	}
	f := ComputeEarningsForecast(entries, 30)
	if !f.IsEstimate || f.AvgDailyWage != 700 || f.EstimatedNext30Days <= 0 {
		t.Fatalf("unexpected forecast: %+v", f)
	}
}

func TestExtractDocumentDetails(t *testing.T) {
	res := ExtractDocumentDetails("Payment Receipt\nEmployer: Sri Sai Builders\nDate: 2026-11-28\nTotal Paid: Rs. 1,200", "")
	if res.DocType != "payment_receipt" || res.ExtractedDate != "2026-11-28" || res.ExtractedAmount != 1200 || res.EmployerName != "Sri Sai Builders" {
		t.Fatalf("unexpected extraction: %+v", res)
	}
}
