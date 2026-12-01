package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/services"
)

type AIV2Handler struct {
	Pool *pgxpool.Pool
}

func (h *AIV2Handler) logAI(r *http.Request, userID, feature, provider, prompt, resp string, start time.Time) {
	_, _ = h.Pool.Exec(r.Context(), `
		INSERT INTO ai_interactions (user_id, feature_type, provider, prompt_summary, response_summary, latency_ms)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, userID, feature, provider, prompt, resp, time.Since(start).Milliseconds())
}

// Assistant answers worker financial questions using authenticated PostgreSQL records only.
func (h *AIV2Handler) Assistant(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	userID := middleware.GetUserID(r)
	var req struct {
		Question string `json:"question"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Question) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "question is required")
		return
	}

	var thisMonthWage, lastMonthWage, totalAgreed, totalPaid, totalAdvances int64
	var thisMonthDays int64
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(agreed_wage), 0), COUNT(DISTINCT work_date)
		FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE AND work_date >= date_trunc('month', CURRENT_DATE)
	`, userID).Scan(&thisMonthWage, &thisMonthDays)
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(agreed_wage), 0)
		FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE
		  AND work_date >= date_trunc('month', CURRENT_DATE - INTERVAL '1 month')
		  AND work_date < date_trunc('month', CURRENT_DATE)
	`, userID).Scan(&lastMonthWage)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(agreed_wage), 0) FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE`, userID).Scan(&totalAgreed)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(amount), 0) FROM payments WHERE user_id = $1`, userID).Scan(&totalPaid)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(amount - deducted_amount), 0) FROM advances WHERE user_id = $1`, userID).Scan(&totalAdvances)

	var lastPayAmt int64
	var lastPayDate string
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT amount, to_char(payment_date, 'YYYY-MM-DD') FROM payments
		WHERE user_id = $1 ORDER BY payment_date DESC, created_at DESC LIMIT 1
	`, userID).Scan(&lastPayAmt, &lastPayDate)

	pending := services.CalculateOutstanding(totalAgreed, totalPaid)
	q := strings.ToLower(req.Question)
	var answer string
	switch {
	case strings.Contains(q, "pending") || strings.Contains(q, "baaki") || strings.Contains(q, "బాకీ") || strings.Contains(q, "बकाया"):
		answer = fmt.Sprintf("Your recorded pending wage balance is ₹%d (Total agreed ₹%d minus ₹%d received). Unadjusted advances: ₹%d.", pending, totalAgreed, totalPaid, totalAdvances)
	case strings.Contains(q, "compare") || strings.Contains(q, "last month"):
		diff := thisMonthWage - lastMonthWage
		dir := "more"
		if diff < 0 {
			dir = "less"
			diff = -diff
		}
		answer = fmt.Sprintf("This month you recorded ₹%d (%d days) vs ₹%d last month — ₹%d %s.", thisMonthWage, thisMonthDays, lastMonthWage, diff, dir)
	case strings.Contains(q, "last payment") || strings.Contains(q, "recent payment"):
		if lastPayAmt > 0 {
			answer = fmt.Sprintf("Your last recorded payment was ₹%d on %s.", lastPayAmt, lastPayDate)
		} else {
			answer = "No payments are recorded in your account yet."
		}
	case strings.Contains(q, "how many days") || strings.Contains(q, "days"):
		answer = fmt.Sprintf("You have worked %d distinct days so far this month, totaling ₹%d in agreed wages.", thisMonthDays, thisMonthWage)
	default:
		answer = fmt.Sprintf("This month: ₹%d across %d days. Overall agreed: ₹%d, received: ₹%d, pending: ₹%d.", thisMonthWage, thisMonthDays, totalAgreed, totalPaid, pending)
	}

	h.logAI(r, userID, "wage_assistant", "deterministic", req.Question, answer, start)
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"answer": answer,
		"facts": map[string]interface{}{
			"this_month_wage": thisMonthWage,
			"this_month_days": thisMonthDays,
			"last_month_wage": lastMonthWage,
			"total_agreed":    totalAgreed,
			"total_received":  totalPaid,
			"pending_balance": pending,
		},
	})
}

func (h *AIV2Handler) ExtractDocument(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	userID := middleware.GetUserID(r)
	var req struct {
		RawText string `json:"raw_text"`
		DocType string `json:"doc_type"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.RawText) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "raw_text is required")
		return
	}
	ext := services.ExtractDocumentDetails(req.RawText, req.DocType)
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO document_extractions (user_id, doc_type, raw_text, extracted_date, extracted_amount, employer_name, confidence_note)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id
	`, userID, ext.DocType, req.RawText, ext.ExtractedDate, ext.ExtractedAmount, ext.EmployerName, ext.ConfidenceNote).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to save document extraction")
		return
	}
	h.logAI(r, userID, "document_reader", "deterministic", ext.DocType, fmt.Sprintf("amount=%d", ext.ExtractedAmount), start)
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{
		"id":               id,
		"doc_type":         ext.DocType,
		"extracted_date":   ext.ExtractedDate,
		"extracted_amount": ext.ExtractedAmount,
		"employer_name":    ext.EmployerName,
		"confidence_note":  ext.ConfidenceNote,
	})
}

func (h *AIV2Handler) ListDocuments(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, doc_type, extracted_date, extracted_amount, employer_name, confidence_note, verification_status, created_at
		FROM document_extractions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load documents")
		return
	}
	defer rows.Close()
	docs := []map[string]interface{}{}
	for rows.Next() {
		var id, dtype, edate, emp, note, status string
		var amt int64
		var ts interface{}
		if rows.Scan(&id, &dtype, &edate, &amt, &emp, &note, &status, &ts) == nil {
			docs = append(docs, map[string]interface{}{
				"id":                  id,
				"doc_type":            dtype,
				"extracted_date":      edate,
				"extracted_amount":    amt,
				"employer_name":       emp,
				"confidence_note":     note,
				"verification_status": status,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"documents": docs})
}

func (h *AIV2Handler) Anomalies(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	userID := middleware.GetUserID(r)

	wRows, err := h.Pool.Query(r.Context(), `
		SELECT id, to_char(work_date, 'YYYY-MM-DD'), working_hours::float8, agreed_wage
		FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE ORDER BY work_date DESC LIMIT 90
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to inspect work entries")
		return
	}
	var entries []services.WorkEntrySnapshot
	for wRows.Next() {
		var s services.WorkEntrySnapshot
		if wRows.Scan(&s.ID, &s.WorkDate, &s.WorkingHours, &s.AgreedWage) == nil {
			entries = append(entries, s)
		}
	}
	wRows.Close()

	pRows, err := h.Pool.Query(r.Context(), `
		SELECT id, to_char(payment_date, 'YYYY-MM-DD'), amount
		FROM payments WHERE user_id = $1 ORDER BY payment_date DESC LIMIT 90
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to inspect payments")
		return
	}
	var payments []services.PaymentSnapshot
	for pRows.Next() {
		var p services.PaymentSnapshot
		if pRows.Scan(&p.ID, &p.PaymentDate, &p.Amount) == nil {
			payments = append(payments, p)
		}
	}
	pRows.Close()

	anomalies := services.DetectWorkAnomalies(entries, payments)
	h.logAI(r, userID, "anomaly_check", "deterministic", "scan_90d", fmt.Sprintf("found=%d", len(anomalies)), start)
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"anomalies": anomalies})
}

func (h *AIV2Handler) Forecast(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, to_char(work_date, 'YYYY-MM-DD'), working_hours::float8, agreed_wage
		FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE AND work_date >= CURRENT_DATE - INTERVAL '30 days'
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to compute forecast")
		return
	}
	defer rows.Close()

	var entries []services.WorkEntrySnapshot
	for rows.Next() {
		var s services.WorkEntrySnapshot
		if rows.Scan(&s.ID, &s.WorkDate, &s.WorkingHours, &s.AgreedWage) == nil {
			entries = append(entries, s)
		}
	}
	forecast := services.ComputeEarningsForecast(entries, 30)
	h.logAI(r, userID, "forecast", "deterministic", "30d_window", fmt.Sprintf("est30=%d", forecast.EstimatedNext30Days), start)
	middleware.WriteSuccess(w, http.StatusOK, forecast)
}

func (h *AIV2Handler) Usage(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var totalCalls, totalTokens int64
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COUNT(*), COALESCE(SUM(tokens_used), 0) FROM ai_interactions WHERE user_id = $1
	`, userID).Scan(&totalCalls, &totalTokens)
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"total_calls":  totalCalls,
		"total_tokens": totalTokens,
	})
}
