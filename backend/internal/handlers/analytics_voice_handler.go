package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/models"
	"github.com/bolohisaab/backend/internal/services"
)

type AnalyticsVoiceHandler struct {
	Pool  *pgxpool.Pool
	Voice *services.VoiceService
}

func (h *AnalyticsVoiceHandler) Summary(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var totalEarned, totalHours int64
	var totalDays int64
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(agreed_wage), 0), COALESCE(ROUND(SUM(working_hours))::bigint, 0), COUNT(*)
		FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE
	`, userID).Scan(&totalEarned, &totalHours, &totalDays)

	var totalReceived int64
	_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(amount), 0) FROM payments WHERE user_id = $1`, userID).Scan(&totalReceived)

	var advPending int64
	_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(amount - repaid_amount), 0) FROM advances WHERE user_id = $1 AND repayment_status != 'repaid'`, userID).Scan(&advPending)

	var monthEarned, monthDays int64
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(agreed_wage), 0), COUNT(*)
		FROM work_entries
		WHERE user_id = $1 AND is_deleted = FALSE AND date_trunc('month', work_date) = date_trunc('month', CURRENT_DATE)
	`, userID).Scan(&monthEarned, &monthDays)

	var weekEarned int64
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(agreed_wage), 0)
		FROM work_entries
		WHERE user_id = $1 AND is_deleted = FALSE AND work_date >= CURRENT_DATE - INTERVAL '6 days'
	`, userID).Scan(&weekEarned)

	pending := services.CalculateOutstanding(totalEarned, totalReceived)
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"total_earnings":        totalEarned,
		"total_received":        totalReceived,
		"pending_amount":        pending,
		"total_work_days":       totalDays,
		"total_working_hours":   totalHours,
		"advances_outstanding":  advPending,
		"this_month": map[string]interface{}{
			"earnings":  monthEarned,
			"work_days": monthDays,
		},
		"this_week": map[string]interface{}{
			"earnings": weekEarned,
		},
	})
}

func (h *AnalyticsVoiceHandler) Weekly(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	ref := time.Now()
	if d := r.URL.Query().Get("date"); d != "" {
		if parsed, err := time.Parse("2006-01-02", d); err == nil {
			ref = parsed
		}
	}
	offset := (int(ref.Weekday()) + 6) % 7
	start := ref.AddDate(0, 0, -offset)
	end := start.AddDate(0, 0, 6)

	var earned, received, days int64
	var hours float64
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(agreed_wage), 0), COALESCE(SUM(working_hours)::float8, 0), COUNT(*)
		FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE AND work_date BETWEEN $2 AND $3
	`, userID, start.Format("2006-01-02"), end.Format("2006-01-02")).Scan(&earned, &hours, &days)

	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(amount), 0) FROM payments WHERE user_id = $1 AND payment_date BETWEEN $2 AND $3
	`, userID, start.Format("2006-01-02"), end.Format("2006-01-02")).Scan(&received)

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"week_label":              fmt.Sprintf("%s - %s", start.Format("2 Jan"), end.Format("2 Jan 2006")),
		"total_agreed_earnings":   earned,
		"total_payments_received": received,
		"total_pending":           services.CalculateOutstanding(earned, received),
		"working_days":            days,
		"total_hours":             hours,
	})
}

func (h *AnalyticsVoiceHandler) Monthly(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	monthStr := r.URL.Query().Get("month")
	if monthStr == "" {
		monthStr = time.Now().Format("2006-01")
	}
	var earned, received, days int64
	var hours float64
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(agreed_wage), 0), COALESCE(SUM(working_hours)::float8, 0), COUNT(*)
		FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE AND to_char(work_date, 'YYYY-MM') = $2
	`, userID, monthStr).Scan(&earned, &hours, &days)

	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(amount), 0) FROM payments WHERE user_id = $1 AND to_char(payment_date, 'YYYY-MM') = $2
	`, userID, monthStr).Scan(&received)

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"month":                   monthStr,
		"total_agreed_earnings":   earned,
		"total_payments_received": received,
		"total_pending":           services.CalculateOutstanding(earned, received),
		"working_days":            days,
		"total_hours":             hours,
	})
}

func (h *AnalyticsVoiceHandler) EarningsChart(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	period := r.URL.Query().Get("period")
	daysBack := 30
	if period == "weekly" {
		daysBack = 7
	}
	rows, err := h.Pool.Query(r.Context(), `
		SELECT to_char(work_date, 'DD Mon') AS label, COALESCE(SUM(agreed_wage), 0) AS earnings
		FROM work_entries
		WHERE user_id = $1 AND is_deleted = FALSE AND work_date >= CURRENT_DATE - $2::int
		GROUP BY work_date
		ORDER BY work_date ASC
	`, userID, daysBack)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load chart")
		return
	}
	defer rows.Close()

	points := []map[string]interface{}{}
	for rows.Next() {
		var label string
		var earnings int64
		if rows.Scan(&label, &earnings) == nil {
			points = append(points, map[string]interface{}{"label": label, "earnings": earnings})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"data": points})
}

func (h *AnalyticsVoiceHandler) ProcessVoice(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		Text     string `json:"text"`
		Language string `json:"language"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Text == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Voice transcript text is required")
		return
	}

	res := h.Voice.Process(r.Context(), req.Text, req.Language, time.Now())

	// Fill real DB balances for role-aware AI tools
	role := middleware.GetUserRole(r)
	if res.Intent == "query_today_attendance" {
		if role != "contractor" && role != "supervisor" && role != "admin" {
			res.SpokenResponse = "Attendance headcount queries are available for Contractors and Supervisors."
		} else {
			var presentCount, absentCount int64
			_ = h.Pool.QueryRow(r.Context(), `
				SELECT
					COUNT(*) FILTER (WHERE a.status IN ('present', 'half_day')),
					COUNT(*) FILTER (WHERE a.status = 'absent')
				FROM attendance_records a
				JOIN projects p ON p.id = a.project_id
				WHERE (p.owner_id = $1 OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = $1))
				  AND a.attendance_date = CURRENT_DATE
			`, userID).Scan(&presentCount, &absentCount)
			res.SpokenResponse = fmt.Sprintf("Today %d workers are marked present and %d absent across your sites.", presentCount, absentCount)
		}
	} else if res.Intent == "query_wage_liability" {
		if role != "contractor" && role != "admin" {
			res.SpokenResponse = "Wage liability summaries are available for Contractors."
		} else {
			var liability int64
			_ = h.Pool.QueryRow(r.Context(), `
				SELECT COALESCE(SUM(a.wage_amount), 0)
				FROM attendance_records a
				JOIN projects p ON p.id = a.project_id
				WHERE p.owner_id = $1
			`, userID).Scan(&liability)
			res.SpokenResponse = fmt.Sprintf("Your total project wage liability is ₹%d.", liability)
		}
	} else if res.Intent == "query_pending" || res.Intent == "query_earnings" || res.Intent == "query_work_days" {
		var earned, received, days int64
		_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(agreed_wage), 0), COUNT(*) FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE`, userID).Scan(&earned, &days)
		_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(amount), 0) FROM payments WHERE user_id = $1`, userID).Scan(&received)
		pending := services.CalculateOutstanding(earned, received)
		switch res.Intent {
		case "query_pending":
			res.SpokenResponse = fmt.Sprintf("You have ₹%d pending out of ₹%d total agreed earnings.", pending, earned)
		case "query_work_days":
			res.SpokenResponse = fmt.Sprintf("You have worked %d days in total, earning ₹%d.", days, earned)
		default:
			res.SpokenResponse = fmt.Sprintf("Your total agreed earnings are ₹%d. You received ₹%d and ₹%d is pending.", earned, received, pending)
		}
	}

	entJSON, _ := json.Marshal(res.Entities)
	_, _ = h.Pool.Exec(r.Context(), `
		INSERT INTO voice_sessions (user_id, detected_language, recognized_text, extracted_intent, extracted_entities)
		VALUES ($1, $2, $3, $4, $5)
	`, userID, res.DetectedLanguage, req.Text, res.Intent, entJSON)

	middleware.WriteSuccess(w, http.StatusOK, res)
}

func (h *AnalyticsVoiceHandler) ListAcknowledgements(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT a.id, a.user_id, a.work_entry_id, a.payment_id, a.employer_id, e.name,
		       a.acknowledgement_status, a.notes, a.acknowledged_at, a.created_at
		FROM acknowledgements a
		LEFT JOIN employers e ON e.id = a.employer_id
		WHERE a.user_id = $1
		ORDER BY a.created_at DESC
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load acknowledgements")
		return
	}
	defer rows.Close()
	list := []models.Acknowledgement{}
	for rows.Next() {
		var a models.Acknowledgement
		if rows.Scan(&a.ID, &a.UserID, &a.WorkEntryID, &a.PaymentID, &a.EmployerID, &a.EmployerName,
			&a.AcknowledgementStatus, &a.Notes, &a.AcknowledgedAt, &a.CreatedAt) == nil {
			list = append(list, a)
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"acknowledgements": list})
}

func (h *AnalyticsVoiceHandler) CreateAcknowledgement(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		WorkEntryID *string `json:"work_entry_id"`
		PaymentID   *string `json:"payment_id"`
		EmployerID  *string `json:"employer_id"`
		Notes       string  `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request")
		return
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO acknowledgements (user_id, work_entry_id, payment_id, employer_id, notes)
		VALUES ($1, $2, $3, $4, $5) RETURNING id
	`, userID, req.WorkEntryID, req.PaymentID, req.EmployerID, req.Notes).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to create acknowledgement request")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]string{"id": id})
}

func (h *AnalyticsVoiceHandler) UpdateAcknowledgement(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	var req struct {
		Status string `json:"acknowledgement_status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || (req.Status != "confirmed" && req.Status != "disputed") {
		middleware.WriteError(w, http.StatusBadRequest, "Status must be confirmed or disputed")
		return
	}
	tag, err := h.Pool.Exec(r.Context(), `
		UPDATE acknowledgements SET acknowledgement_status = $3, acknowledged_at = NOW()
		WHERE id = $1 AND user_id = $2
	`, id, userID, req.Status)
	if err != nil || tag.RowsAffected() == 0 {
		middleware.WriteError(w, http.StatusNotFound, "Acknowledgement not found")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": id, "status": req.Status})
}

func (h *AnalyticsVoiceHandler) ListNotifications(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, user_id, type, title, message, is_read, created_at
		FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load notifications")
		return
	}
	defer rows.Close()
	list := []models.Notification{}
	unread := 0
	for rows.Next() {
		var n models.Notification
		if rows.Scan(&n.ID, &n.UserID, &n.Type, &n.Title, &n.Message, &n.IsRead, &n.CreatedAt) == nil {
			if !n.IsRead {
				unread++
			}
			list = append(list, n)
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"notifications": list, "unread_count": unread})
}

func (h *AnalyticsVoiceHandler) MarkNotificationRead(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	_, _ = h.Pool.Exec(r.Context(), `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2`, id, userID)
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": id})
}

func (h *AnalyticsVoiceHandler) MarkAllNotificationsRead(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	_, _ = h.Pool.Exec(r.Context(), `UPDATE notifications SET is_read = TRUE WHERE user_id = $1`, userID)
	middleware.WriteSuccess(w, http.StatusOK, map[string]bool{"all_read": true})
}

func (h *AnalyticsVoiceHandler) ResetDemo(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var phone string
	_ = h.Pool.QueryRow(r.Context(), `SELECT phone FROM users WHERE id = $1`, userID).Scan(&phone)
	if phone != services.DemoPhone {
		middleware.WriteError(w, http.StatusForbidden, "Only demo user can reset demo data")
		return
	}
	if err := services.SeedDemoData(r.Context(), h.Pool, userID); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to reset demo data")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]bool{"reset": true}, "Demo data reset successfully")
}
