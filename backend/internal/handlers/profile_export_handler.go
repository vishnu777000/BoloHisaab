package handlers

import (
	"bytes"
	"encoding/csv"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/services"
)

type ProfileExportHandler struct {
	Pool *pgxpool.Pool
}

func (h *ProfileExportHandler) DigitalWorkerCard(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var name, phone, role, lang, workType, location string
	var dailyWage int64
	if err := h.Pool.QueryRow(r.Context(), `
		SELECT name, phone, role, preferred_language, COALESCE(work_type,'Construction'), COALESCE(location,''), default_daily_wage
		FROM users WHERE id = $1
	`, userID).Scan(&name, &phone, &role, &lang, &workType, &location, &dailyWage); err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Worker not found")
		return
	}

	var verifiedDays, totalDays int64
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COUNT(*), COUNT(*) FILTER (WHERE verification_status = 'employer_confirmed')
		FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE
	`, userID).Scan(&totalDays, &verifiedDays)

	shortID := userID
	if len(shortID) > 8 {
		shortID = "BH-" + shortID[:8]
	}

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"worker_code":   shortID,
		"name":          name,
		"phone":         phone,
		"role":          role,
		"language":      lang,
		"work_type":     workType,
		"location":      location,
		"daily_wage":    dailyWage,
		"total_days":    totalDays,
		"verified_days": verifiedDays,
	})
}

func (h *ProfileExportHandler) ExportWageStatementCSV(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT to_char(w.work_date, 'YYYY-MM-DD'), COALESCE(e.name, 'Self / Site'),
		       w.wage_type, w.working_hours::float8, w.agreed_wage,
		       COALESCE(SUM(pa.allocated_amount), 0) AS paid_amount, w.verification_status
		FROM work_entries w
		LEFT JOIN employers e ON e.id = w.employer_id
		LEFT JOIN payment_allocations pa ON pa.work_entry_id = w.id
		WHERE w.user_id = $1 AND w.is_deleted = FALSE
		GROUP BY w.id, e.name
		ORDER BY w.work_date DESC
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to generate statement")
		return
	}
	defer rows.Close()

	var buf bytes.Buffer
	cw := csv.NewWriter(&buf)
	_ = cw.Write([]string{"Date", "Employer", "Wage Type", "Hours", "Agreed (INR)", "Received (INR)", "Pending (INR)", "Status", "Verification"})

	for rows.Next() {
		var dt, emp, wType, verif string
		var hrs float64
		var agreed, paid int64
		if rows.Scan(&dt, &emp, &wType, &hrs, &agreed, &paid, &verif) == nil {
			pending := services.CalculateOutstanding(agreed, paid)
			status := services.DetermineEntryStatus(agreed, paid)
			_ = cw.Write([]string{
				dt, emp, wType, fmt.Sprintf("%.2f", hrs),
				fmt.Sprintf("%d", agreed), fmt.Sprintf("%d", paid), fmt.Sprintf("%d", pending),
				status, verif,
			})
		}
	}
	cw.Flush()

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", "attachment; filename=bolohisaab-wage-statement.csv")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(buf.Bytes())
}

func (h *ProfileExportHandler) AdminOverview(w http.ResponseWriter, r *http.Request) {
	var users, projects, jobs, incidents int64
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users WHERE is_active = TRUE`).Scan(&users)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM projects WHERE status = 'active'`).Scan(&projects)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM job_listings WHERE status = 'open'`).Scan(&jobs)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM safety_incidents WHERE status = 'open'`).Scan(&incidents)

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"active_users":    users,
		"active_projects": projects,
		"open_jobs":       jobs,
		"open_incidents":  incidents,
	})
}
