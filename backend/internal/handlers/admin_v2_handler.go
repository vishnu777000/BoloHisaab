package handlers

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/repository"
)

type AdminV2Handler struct {
	Pool *pgxpool.Pool
	Repo *repository.AdminRepository
}

func ValidatePermanentDeleteInput(targetID, confirmID, reason, adminPassword string) bool {
	return strings.TrimSpace(targetID) != "" &&
		strings.TrimSpace(confirmID) == strings.TrimSpace(targetID) &&
		len(strings.TrimSpace(reason)) >= 5 &&
		adminPassword != ""
}

func (h *AdminV2Handler) Overview(w http.ResponseWriter, r *http.Request) {
	var totalUsers, workers, employers, contractors, activeUsers, suspendedUsers, deletedUsers, newReg7d int64
	var totalWorksites, totalWorkRecords, totalWages, totalPaid, openDisputes, openTickets int64

	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users`).Scan(&totalUsers)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users WHERE role = 'worker' AND account_status != 'deleted'`).Scan(&workers)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users WHERE role = 'employer' AND account_status != 'deleted'`).Scan(&employers)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users WHERE role = 'contractor' AND account_status != 'deleted'`).Scan(&contractors)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users WHERE is_active = TRUE AND account_status = 'active'`).Scan(&activeUsers)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users WHERE account_status = 'suspended'`).Scan(&suspendedUsers)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users WHERE account_status = 'deleted'`).Scan(&deletedUsers)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM users WHERE created_at >= NOW() - INTERVAL '7 days' AND account_status != 'deleted'`).Scan(&newReg7d)

	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM worksites`).Scan(&totalWorksites)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*), COALESCE(SUM(agreed_wage), 0) FROM work_entries WHERE is_deleted = FALSE`).Scan(&totalWorkRecords, &totalWages)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(amount), 0) FROM payments`).Scan(&totalPaid)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM disputes WHERE status IN ('open','under_review','awaiting_employer_response','awaiting_worker_response')`).Scan(&openDisputes)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM support_tickets WHERE status IN ('open','in_progress')`).Scan(&openTickets)

	pendingWages := totalWages - totalPaid
	if pendingWages < 0 {
		pendingWages = 0
	}

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"total_users":           totalUsers,
		"total_workers":         workers,
		"total_employers":       employers,
		"total_contractors":     contractors,
		"active_users":          activeUsers,
		"suspended_accounts":    suspendedUsers,
		"deleted_accounts":      deletedUsers,
		"new_registrations_7d":  newReg7d,
		"total_worksites":       totalWorksites,
		"total_work_records":    totalWorkRecords,
		"total_recorded_wages":  totalWages,
		"pending_wage_payments": pendingWages,
		"open_disputes":         openDisputes,
		"open_support_tickets":  openTickets,
	})
}

func (h *AdminV2Handler) Analytics(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Pool.Query(r.Context(), `
		SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
		       COALESCE((SELECT COUNT(*) FROM users u WHERE u.created_at::date = d::date), 0) AS registrations,
		       COALESCE((SELECT COUNT(*) FROM work_entries w WHERE w.work_date = d::date AND w.is_deleted = FALSE), 0) AS work_records
		FROM generate_series(CURRENT_DATE - INTERVAL '13 days', CURRENT_DATE, INTERVAL '1 day') AS d
		ORDER BY d ASC
	`)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to compute analytics")
		return
	}
	defer rows.Close()

	series := []map[string]interface{}{}
	for rows.Next() {
		var day string
		var regs, works int64
		if rows.Scan(&day, &regs, &works) == nil {
			series = append(series, map[string]interface{}{
				"day":           day,
				"registrations": regs,
				"work_records":  works,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"daily_activity": series})
}

func (h *AdminV2Handler) ListUsers(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	role := strings.TrimSpace(r.URL.Query().Get("role"))
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	if page < 1 {
		page = 1
	}
	limit := 25
	offset := (page - 1) * limit

	like := "%" + strings.ToLower(q) + "%"
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, name, phone, COALESCE(email, ''), role, account_status, is_active,
		       COALESCE(location, ''), created_at, last_login_at
		FROM users
		WHERE ($1 = '' OR LOWER(name) LIKE $2 OR LOWER(phone) LIKE $2 OR LOWER(COALESCE(email,'')) LIKE $2 OR id::text LIKE $2)
		  AND ($3 = '' OR role = $3)
		  AND ($4 = '' OR account_status = $4)
		ORDER BY created_at DESC
		LIMIT $5 OFFSET $6
	`, q, like, role, status, limit, offset)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load users")
		return
	}
	defer rows.Close()

	users := []map[string]interface{}{}
	for rows.Next() {
		var id, name, phone, email, urole, astatus, loc string
		var active bool
		var createdAt, lastLogin interface{}
		if rows.Scan(&id, &name, &phone, &email, &urole, &astatus, &active, &loc, &createdAt, &lastLogin) == nil {
			users = append(users, map[string]interface{}{
				"id":             id,
				"name":           name,
				"phone":          phone,
				"email":          email,
				"role":           urole,
				"account_status": astatus,
				"is_active":      active,
				"location":       loc,
				"created_at":     createdAt,
				"last_login_at":  lastLogin,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"users": users, "page": page})
}

func (h *AdminV2Handler) GetUserDetail(w http.ResponseWriter, r *http.Request) {
	uid := chi.URLParam(r, "id")
	var name, phone, email, role, astatus, lang, workType, loc string
	var active bool
	var defaultWage int64
	var createdAt, lastLogin, deletedAt interface{}

	err := h.Pool.QueryRow(r.Context(), `
		SELECT name, phone, COALESCE(email,''), role, account_status, is_active,
		       preferred_language, COALESCE(work_type,''), COALESCE(location,''), default_daily_wage,
		       created_at, last_login_at, deleted_at
		FROM users WHERE id = $1
	`, uid).Scan(&name, &phone, &email, &role, &astatus, &active, &lang, &workType, &loc, &defaultWage, &createdAt, &lastLogin, &deletedAt)
	if err != nil {
		middleware.WriteError(w, http.StatusNotFound, "User not found")
		return
	}

	var workCount, totalAgreed, totalPaid, attCount, empCount int64
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*), COALESCE(SUM(agreed_wage),0) FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE`, uid).Scan(&workCount, &totalAgreed)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COALESCE(SUM(amount),0) FROM payments WHERE user_id = $1`, uid).Scan(&totalPaid)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM worker_attendance_logs WHERE user_id = $1`, uid).Scan(&attCount)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM employers WHERE user_id = $1`, uid).Scan(&empCount)

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"user": map[string]interface{}{
			"id":                 uid,
			"name":               name,
			"phone":              phone,
			"email":              email,
			"role":               role,
			"account_status":     astatus,
			"is_active":          active,
			"preferred_language": lang,
			"work_type":          workType,
			"location":           loc,
			"default_daily_wage": defaultWage,
			"created_at":         createdAt,
			"last_login_at":      lastLogin,
			"deleted_at":         deletedAt,
		},
		"summary": map[string]int64{
			"work_entries":     workCount,
			"total_agreed":     totalAgreed,
			"total_paid":       totalPaid,
			"attendance_logs":  attCount,
			"employer_records": empCount,
		},
	})
}

func (h *AdminV2Handler) UpdateUser(w http.ResponseWriter, r *http.Request) {
	uid := chi.URLParam(r, "id")
	adminID := middleware.GetAdminID(r)
	var req struct {
		Name     *string `json:"name"`
		Phone    *string `json:"phone"`
		Email    *string `json:"email"`
		Role     *string `json:"role"`
		Location *string `json:"location"`
		Reason   string  `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	_, err := h.Pool.Exec(r.Context(), `
		UPDATE users SET
			name = COALESCE($2, name),
			phone = COALESCE($3, phone),
			email = COALESCE($4, email),
			role = COALESCE($5, role),
			location = COALESCE($6, location),
			updated_at = NOW()
		WHERE id = $1 AND account_status != 'deleted'
	`, uid, req.Name, req.Phone, req.Email, req.Role, req.Location)
	if err != nil {
		middleware.WriteError(w, http.StatusConflict, "Could not update user (duplicate phone/email or invalid role)")
		return
	}
	h.Repo.LogAction(r.Context(), adminID, "admin_update_user", "user", uid, req.Reason, "success")
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": uid}, "User updated")
}

func (h *AdminV2Handler) UpdateUserStatus(w http.ResponseWriter, r *http.Request) {
	uid := chi.URLParam(r, "id")
	adminID := middleware.GetAdminID(r)
	var req struct {
		Status string `json:"status"`
		Reason string `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || (req.Status != "active" && req.Status != "suspended") {
		middleware.WriteError(w, http.StatusBadRequest, "status must be 'active' or 'suspended'")
		return
	}
	active := req.Status == "active"
	_, err := h.Pool.Exec(r.Context(), `
		UPDATE users SET account_status = $2, is_active = $3, updated_at = NOW()
		WHERE id = $1 AND account_status != 'deleted'
	`, uid, req.Status, active)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to update account status")
		return
	}
	if !active {
		_, _ = h.Pool.Exec(r.Context(), `UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, uid)
	}
	action := "user_reactivate"
	if !active {
		action = "user_suspend"
	}
	h.Repo.LogAction(r.Context(), adminID, action, "user", uid, req.Reason, "success")
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"id": uid, "status": req.Status}, "Account status updated")
}

// PermanentDeleteUser requires super_admin role, explicit user ID confirmation, reason, and fresh password re-verification.
func (h *AdminV2Handler) PermanentDeleteUser(w http.ResponseWriter, r *http.Request) {
	targetID := chi.URLParam(r, "id")
	superAdminID := middleware.GetAdminID(r)
	var req struct {
		ConfirmIdentifier string `json:"confirm_identifier"`
		Reason            string `json:"reason"`
		AdminPassword     string `json:"admin_password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !ValidatePermanentDeleteInput(targetID, req.ConfirmIdentifier, req.Reason, req.AdminPassword) {
		middleware.WriteError(w, http.StatusBadRequest, "confirm_identifier matching user id, reason (min 5 chars), and admin_password are required")
		return
	}

	var hash string
	if err := h.Pool.QueryRow(r.Context(), `SELECT password_hash FROM admin_users WHERE id = $1 AND role = 'super_admin' AND is_active = TRUE`, superAdminID).Scan(&hash); err != nil {
		middleware.WriteError(w, http.StatusForbidden, "Only active Super Admins can execute permanent deletions")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.AdminPassword)) != nil {
		h.Repo.LogAction(r.Context(), superAdminID, "permanent_user_delete", "user", targetID, "invalid re-auth password", "failed")
		middleware.WriteError(w, http.StatusUnauthorized, "Admin password verification failed")
		return
	}

	already, err := h.Repo.PermanentDeleteUser(r.Context(), superAdminID, targetID, strings.TrimSpace(req.Reason))
	if err != nil {
		h.Repo.LogAction(r.Context(), superAdminID, "permanent_user_delete", "user", targetID, err.Error(), "failed")
		middleware.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"id":              targetID,
		"deleted":         true,
		"already_deleted": already,
	}, "User personal data permanently deleted and financial records anonymized")
}

func (h *AdminV2Handler) ListWorkRecords(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Pool.Query(r.Context(), `
		SELECT we.id, u.name, to_char(we.work_date,'YYYY-MM-DD'), we.working_hours::float8,
		       we.agreed_wage, we.status, we.verification_status
		FROM work_entries we
		JOIN users u ON u.id = we.user_id
		WHERE we.is_deleted = FALSE
		ORDER BY we.work_date DESC, we.created_at DESC
		LIMIT 100
	`)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load work records")
		return
	}
	defer rows.Close()
	items := []map[string]interface{}{}
	for rows.Next() {
		var id, wname, wdate, status, vstatus string
		var hrs float64
		var wage int64
		if rows.Scan(&id, &wname, &wdate, &hrs, &wage, &status, &vstatus) == nil {
			items = append(items, map[string]interface{}{
				"id": id, "worker_name": wname, "work_date": wdate, "working_hours": hrs,
				"agreed_wage": wage, "status": status, "verification_status": vstatus,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"work_records": items})
}

func (h *AdminV2Handler) ListDisputes(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Pool.Query(r.Context(), `
		SELECT d.id, u.name, d.dispute_type, d.expected_amount, d.recorded_amount, d.description, d.status, d.created_at
		FROM disputes d
		JOIN users u ON u.id = d.worker_id
		ORDER BY d.created_at DESC LIMIT 100
	`)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load disputes")
		return
	}
	defer rows.Close()
	items := []map[string]interface{}{}
	for rows.Next() {
		var id, wname, dtype, desc, status string
		var exp, rec int64
		var ts interface{}
		if rows.Scan(&id, &wname, &dtype, &exp, &rec, &desc, &status, &ts) == nil {
			items = append(items, map[string]interface{}{
				"id": id, "worker_name": wname, "dispute_type": dtype, "expected_amount": exp,
				"recorded_amount": rec, "description": desc, "status": status, "created_at": ts,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"disputes": items})
}

func (h *AdminV2Handler) UpdateDispute(w http.ResponseWriter, r *http.Request) {
	did := chi.URLParam(r, "id")
	adminID := middleware.GetAdminID(r)
	var req struct {
		Status string `json:"status"`
		Note   string `json:"note"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !IsValidDisputeStatus(req.Status) {
		middleware.WriteError(w, http.StatusBadRequest, "Valid dispute status required")
		return
	}
	_, err := h.Pool.Exec(r.Context(), `UPDATE disputes SET status = $2, updated_at = NOW() WHERE id = $1`, did, req.Status)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to update dispute")
		return
	}
	h.Repo.LogAction(r.Context(), adminID, "admin_update_dispute", "dispute", did, req.Note, "success")
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": did, "status": req.Status})
}

func (h *AdminV2Handler) ListSupportTickets(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Pool.Query(r.Context(), `
		SELECT st.id, COALESCE(u.name, 'System'), st.category, st.priority, st.subject, st.description, st.status, st.internal_notes, st.created_at
		FROM support_tickets st
		LEFT JOIN users u ON u.id = st.user_id
		ORDER BY st.created_at DESC LIMIT 100
	`)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load support tickets")
		return
	}
	defer rows.Close()
	tickets := []map[string]interface{}{}
	for rows.Next() {
		var id, uname, cat, prio, subj, desc, status, notes string
		var ts interface{}
		if rows.Scan(&id, &uname, &cat, &prio, &subj, &desc, &status, &notes, &ts) == nil {
			tickets = append(tickets, map[string]interface{}{
				"id": id, "user_name": uname, "category": cat, "priority": prio,
				"subject": subj, "description": desc, "status": status, "internal_notes": notes, "created_at": ts,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"tickets": tickets})
}

func (h *AdminV2Handler) UpdateSupportTicket(w http.ResponseWriter, r *http.Request) {
	tid := chi.URLParam(r, "id")
	adminID := middleware.GetAdminID(r)
	var req struct {
		Status        string `json:"status"`
		InternalNotes string `json:"internal_notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid payload")
		return
	}
	_, err := h.Pool.Exec(r.Context(), `
		UPDATE support_tickets SET status = COALESCE(NULLIF($2,''), status), internal_notes = $3, assigned_admin_id = $4, updated_at = NOW()
		WHERE id = $1
	`, tid, req.Status, req.InternalNotes, adminID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to update ticket")
		return
	}
	h.Repo.LogAction(r.Context(), adminID, "admin_update_ticket", "support_ticket", tid, req.Status, "success")
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": tid})
}

func (h *AdminV2Handler) ListAuditLogs(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Pool.Query(r.Context(), `
		SELECT l.id, COALESCE(a.email, 'system'), l.action_type, l.target_type, l.target_id, l.reason, l.result, l.created_at
		FROM admin_audit_logs l
		LEFT JOIN admin_users a ON a.id = l.admin_id
		ORDER BY l.created_at DESC LIMIT 150
	`)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load audit logs")
		return
	}
	defer rows.Close()
	logs := []map[string]interface{}{}
	for rows.Next() {
		var id, adminEmail, action, ttype, tid, reason, res string
		var ts interface{}
		if rows.Scan(&id, &adminEmail, &action, &ttype, &tid, &reason, &res, &ts) == nil {
			logs = append(logs, map[string]interface{}{
				"id": id, "admin_email": adminEmail, "action_type": action,
				"target_type": ttype, "target_id": tid, "reason": reason, "result": res, "created_at": ts,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"audit_logs": logs})
}
