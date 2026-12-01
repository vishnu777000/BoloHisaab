package handlers

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/services"
)

type AttendanceV2Handler struct {
	Pool *pgxpool.Pool
}

// CheckIn records a worker's daily shift check-in with optional client_sync_id idempotency.
func (h *AttendanceV2Handler) CheckIn(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		WorksiteName string  `json:"worksite_name"`
		ProjectID    *string `json:"project_id"`
		ClientSyncID *string `json:"client_sync_id"`
		Notes        string  `json:"notes"`
		CheckInAt    string  `json:"check_in_at"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)

	checkInTime := time.Now().UTC()
	if req.CheckInAt != "" {
		if parsed, err := time.Parse(time.RFC3339, req.CheckInAt); err == nil {
			checkInTime = parsed.UTC()
		}
	}

	if req.ClientSyncID != nil && *req.ClientSyncID != "" {
		var existingID string
		if err := h.Pool.QueryRow(r.Context(), `
			SELECT id FROM worker_attendance_logs WHERE user_id = $1 AND client_sync_id = $2
		`, userID, *req.ClientSyncID).Scan(&existingID); err == nil {
			middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
				"id":                existingID,
				"duplicate_skipped": true,
			})
			return
		}
	}

	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO worker_attendance_logs (user_id, project_id, worksite_name, work_date, check_in_at, status, client_sync_id, notes)
		VALUES ($1, $2, $3, $4::date, $5, 'checked_in', $6, $7)
		RETURNING id
	`, userID, req.ProjectID, strings.TrimSpace(req.WorksiteName), checkInTime.Format("2006-01-02"), checkInTime, req.ClientSyncID, strings.TrimSpace(req.Notes)).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to record check-in")
		return
	}

	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{
		"id":          id,
		"status":      "checked_in",
		"check_in_at": checkInTime.Format(time.RFC3339),
	}, "Checked in successfully")
}

// CheckOut closes the latest open check-in (or specified attendance_id) and calculates shift & overtime hours.
func (h *AttendanceV2Handler) CheckOut(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		AttendanceID string `json:"attendance_id"`
		CheckOutAt   string `json:"check_out_at"`
		Notes        string `json:"notes"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)

	checkOutTime := time.Now().UTC()
	if req.CheckOutAt != "" {
		if parsed, err := time.Parse(time.RFC3339, req.CheckOutAt); err == nil {
			checkOutTime = parsed.UTC()
		}
	}

	var id string
	var checkInTime time.Time
	var err error
	if req.AttendanceID != "" {
		err = h.Pool.QueryRow(r.Context(), `
			SELECT id, check_in_at FROM worker_attendance_logs
			WHERE id = $1 AND user_id = $2 AND status = 'checked_in'
		`, req.AttendanceID, userID).Scan(&id, &checkInTime)
	} else {
		err = h.Pool.QueryRow(r.Context(), `
			SELECT id, check_in_at FROM worker_attendance_logs
			WHERE user_id = $1 AND status = 'checked_in'
			ORDER BY check_in_at DESC LIMIT 1
		`, userID).Scan(&id, &checkInTime)
	}
	if err != nil {
		middleware.WriteError(w, http.StatusNotFound, "No active check-in found")
		return
	}

	totalHours, overtimeHours := services.CalculateShiftHours(checkInTime, checkOutTime)
	if _, err := h.Pool.Exec(r.Context(), `
		UPDATE worker_attendance_logs
		SET check_out_at = $1, working_hours = $2, overtime_hours = $3,
		    status = 'checked_out',
		    notes = CASE WHEN $4 != '' THEN $4 ELSE notes END,
		    updated_at = NOW()
		WHERE id = $5 AND user_id = $6
	`, checkOutTime, totalHours, overtimeHours, strings.TrimSpace(req.Notes), id, userID); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to record check-out")
		return
	}

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"id":             id,
		"status":         "checked_out",
		"check_in_at":    checkInTime.Format(time.RFC3339),
		"check_out_at":   checkOutTime.Format(time.RFC3339),
		"working_hours":  totalHours,
		"overtime_hours": overtimeHours,
	}, "Checked out successfully")
}

// History returns the worker's check-in/check-out logs and active shift state.
func (h *AttendanceV2Handler) History(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, COALESCE(worksite_name, ''), to_char(work_date, 'YYYY-MM-DD'),
		       check_in_at, check_out_at, working_hours::float8, overtime_hours::float8,
		       status, verification_status, COALESCE(notes, '')
		FROM worker_attendance_logs
		WHERE user_id = $1
		ORDER BY check_in_at DESC
		LIMIT 90
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load attendance history")
		return
	}
	defer rows.Close()

	logs := []map[string]interface{}{}
	var totalDays, totalHours, totalOvertime float64
	var activeShift map[string]interface{}

	for rows.Next() {
		var id, site, workDate, status, verStatus, notes string
		var checkIn time.Time
		var checkOut *time.Time
		var hours, ot float64
		if rows.Scan(&id, &site, &workDate, &checkIn, &checkOut, &hours, &ot, &status, &verStatus, &notes) == nil {
			item := map[string]interface{}{
				"id":                  id,
				"worksite_name":       site,
				"work_date":           workDate,
				"check_in_at":         checkIn.Format(time.RFC3339),
				"working_hours":       hours,
				"overtime_hours":      ot,
				"status":              status,
				"verification_status": verStatus,
				"notes":               notes,
			}
			if checkOut != nil {
				item["check_out_at"] = checkOut.Format(time.RFC3339)
			}
			if status == "checked_in" && activeShift == nil {
				activeShift = item
			}
			totalDays++
			totalHours += hours
			totalOvertime += ot
			logs = append(logs, item)
		}
	}

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"logs":           logs,
		"active_shift":   activeShift,
		"total_days":     int64(totalDays),
		"total_hours":    totalHours,
		"total_overtime": totalOvertime,
	})
}
