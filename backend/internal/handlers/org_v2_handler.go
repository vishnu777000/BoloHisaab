package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
)

type OrgV2Handler struct {
	Pool *pgxpool.Pool
}

func (h *OrgV2Handler) getOrgRole(ctx context.Context, orgID, userID string) (string, bool) {
	var ownerID string
	if err := h.Pool.QueryRow(ctx, `SELECT owner_id FROM organizations WHERE id = $1`, orgID).Scan(&ownerID); err != nil {
		return "", false
	}
	if ownerID == userID {
		return "company_admin", true
	}
	var role string
	if err := h.Pool.QueryRow(ctx, `
		SELECT role FROM organization_members
		WHERE organization_id = $1 AND user_id = $2 AND status = 'active'
	`, orgID, userID).Scan(&role); err == nil {
		return role, true
	}
	return "", false
}

func isManagerOrgRole(role string) bool {
	return role == "company_admin" || role == "employer" || role == "contractor" || role == "supervisor"
}

func (h *OrgV2Handler) ListOrganizations(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT o.id, o.name, o.org_type, COALESCE(o.location, ''),
		       CASE WHEN o.owner_id = $1 THEN 'company_admin' ELSE om.role END AS my_role,
		       (SELECT COUNT(*) FROM organization_members m WHERE m.organization_id = o.id AND m.status = 'active') AS member_count
		FROM organizations o
		LEFT JOIN organization_members om ON om.organization_id = o.id AND om.user_id = $1
		WHERE o.owner_id = $1 OR (om.user_id = $1 AND om.status = 'active')
		ORDER BY o.created_at DESC
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load organizations")
		return
	}
	defer rows.Close()

	orgs := []map[string]interface{}{}
	for rows.Next() {
		var id, name, orgType, loc, myRole string
		var members int64
		if rows.Scan(&id, &name, &orgType, &loc, &myRole, &members) == nil {
			orgs = append(orgs, map[string]interface{}{
				"id":           id,
				"name":         name,
				"org_type":     orgType,
				"location":     loc,
				"my_role":      myRole,
				"member_count": members,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"organizations": orgs})
}

func (h *OrgV2Handler) CreateOrganization(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		Name     string `json:"name"`
		OrgType  string `json:"org_type"`
		Location string `json:"location"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Organization name is required")
		return
	}
	if req.OrgType != "employer" && req.OrgType != "contractor" && req.OrgType != "company" {
		req.OrgType = "employer"
	}

	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Database error")
		return
	}
	defer tx.Rollback(r.Context())

	var id string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO organizations (owner_id, name, org_type, location)
		VALUES ($1, $2, $3, $4)
		RETURNING id
	`, userID, strings.TrimSpace(req.Name), req.OrgType, strings.TrimSpace(req.Location)).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to create organization")
		return
	}

	memberRole := "employer"
	if req.OrgType == "company" {
		memberRole = "company_admin"
	} else if req.OrgType == "contractor" {
		memberRole = "contractor"
	}
	if _, err := tx.Exec(r.Context(), `
		INSERT INTO organization_members (organization_id, user_id, role, status)
		VALUES ($1, $2, $3, 'active')
		ON CONFLICT (organization_id, user_id) DO NOTHING
	`, id, userID, memberRole); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to register owner membership")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not commit organization")
		return
	}

	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{
		"id":       id,
		"name":     strings.TrimSpace(req.Name),
		"org_type": req.OrgType,
		"location": strings.TrimSpace(req.Location),
		"my_role":  memberRole,
	}, "Organization created")
}

func (h *OrgV2Handler) ListMembers(w http.ResponseWriter, r *http.Request) {
	orgID := chi.URLParam(r, "id")
	if _, ok := h.getOrgRole(r.Context(), orgID, middleware.GetUserID(r)); !ok {
		middleware.WriteError(w, http.StatusForbidden, "Access denied for this organization")
		return
	}

	rows, err := h.Pool.Query(r.Context(), `
		SELECT om.id, om.user_id, u.name, u.phone, om.role, om.status, om.daily_wage
		FROM organization_members om
		JOIN users u ON u.id = om.user_id
		WHERE om.organization_id = $1
		ORDER BY om.created_at DESC
	`, orgID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load members")
		return
	}
	defer rows.Close()

	members := []map[string]interface{}{}
	for rows.Next() {
		var id, uid, name, phone, role, status string
		var wage int64
		if rows.Scan(&id, &uid, &name, &phone, &role, &status, &wage) == nil {
			members = append(members, map[string]interface{}{
				"id":         id,
				"user_id":    uid,
				"name":       name,
				"phone":      phone,
				"role":       role,
				"status":     status,
				"daily_wage": wage,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"members": members})
}

func (h *OrgV2Handler) InviteMember(w http.ResponseWriter, r *http.Request) {
	orgID := chi.URLParam(r, "id")
	callerRole, ok := h.getOrgRole(r.Context(), orgID, middleware.GetUserID(r))
	if !ok || !isManagerOrgRole(callerRole) {
		middleware.WriteError(w, http.StatusForbidden, "Only organization managers can invite members")
		return
	}

	var req struct {
		Phone     string `json:"phone"`
		Role      string `json:"role"`
		DailyWage int64  `json:"daily_wage"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Phone) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Valid member phone is required")
		return
	}
	if req.Role != "worker" && req.Role != "supervisor" && req.Role != "contractor" && req.Role != "employer" && req.Role != "company_admin" {
		req.Role = "worker"
	}
	if req.DailyWage <= 0 {
		req.DailyWage = 600
	}

	var targetUserID, targetName string
	err := h.Pool.QueryRow(r.Context(), `
		SELECT id, name FROM users WHERE phone = $1 AND is_active = TRUE
	`, strings.TrimSpace(req.Phone)).Scan(&targetUserID, &targetName)
	if err != nil {
		middleware.WriteError(w, http.StatusNotFound, "No active BoloHisaab user found with that phone")
		return
	}

	_, err = h.Pool.Exec(r.Context(), `
		INSERT INTO organization_members (organization_id, user_id, role, status, daily_wage)
		VALUES ($1, $2, $3, 'active', $4)
		ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role, daily_wage = EXCLUDED.daily_wage, status = 'active'
	`, orgID, targetUserID, req.Role, req.DailyWage)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to add member")
		return
	}

	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{
		"user_id":    targetUserID,
		"name":       targetName,
		"role":       req.Role,
		"daily_wage": req.DailyWage,
	}, "Member added to organization")
}

func (h *OrgV2Handler) ListWorksites(w http.ResponseWriter, r *http.Request) {
	orgID := chi.URLParam(r, "id")
	if _, ok := h.getOrgRole(r.Context(), orgID, middleware.GetUserID(r)); !ok {
		middleware.WriteError(w, http.StatusForbidden, "Access denied")
		return
	}
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, name, COALESCE(location, ''), status, created_at
		FROM worksites WHERE organization_id = $1 ORDER BY created_at DESC
	`, orgID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load worksites")
		return
	}
	defer rows.Close()

	sites := []map[string]interface{}{}
	for rows.Next() {
		var id, name, loc, status string
		var createdAt interface{}
		if rows.Scan(&id, &name, &loc, &status, &createdAt) == nil {
			sites = append(sites, map[string]interface{}{
				"id":       id,
				"name":     name,
				"location": loc,
				"status":   status,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"worksites": sites})
}

func (h *OrgV2Handler) CreateWorksite(w http.ResponseWriter, r *http.Request) {
	orgID := chi.URLParam(r, "id")
	callerRole, ok := h.getOrgRole(r.Context(), orgID, middleware.GetUserID(r))
	if !ok || !isManagerOrgRole(callerRole) {
		middleware.WriteError(w, http.StatusForbidden, "Access denied")
		return
	}
	var req struct {
		Name      string  `json:"name"`
		Location  string  `json:"location"`
		ProjectID *string `json:"project_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Worksite name is required")
		return
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO worksites (organization_id, project_id, name, location)
		VALUES ($1, $2, $3, $4)
		RETURNING id
	`, orgID, req.ProjectID, strings.TrimSpace(req.Name), strings.TrimSpace(req.Location)).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to create worksite")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{
		"id":       id,
		"name":     strings.TrimSpace(req.Name),
		"location": strings.TrimSpace(req.Location),
		"status":   "active",
	}, "Worksite created")
}

func (h *OrgV2Handler) ListWageAgreements(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	orgID := strings.TrimSpace(r.URL.Query().Get("organization_id"))
	var query string
	var arg string
	if orgID != "" {
		if _, ok := h.getOrgRole(r.Context(), orgID, userID); !ok {
			middleware.WriteError(w, http.StatusForbidden, "Access denied")
			return
		}
		query = `
			SELECT wa.id, wa.organization_id, o.name, wa.worker_id, u.name, wa.wage_type, wa.rate_amount, wa.currency, to_char(wa.effective_from,'YYYY-MM-DD'), wa.status
			FROM wage_agreements wa
			JOIN organizations o ON o.id = wa.organization_id
			JOIN users u ON u.id = wa.worker_id
			WHERE wa.organization_id = $1
			ORDER BY wa.created_at DESC
		`
		arg = orgID
	} else {
		query = `
			SELECT wa.id, wa.organization_id, o.name, wa.worker_id, u.name, wa.wage_type, wa.rate_amount, wa.currency, to_char(wa.effective_from,'YYYY-MM-DD'), wa.status
			FROM wage_agreements wa
			JOIN organizations o ON o.id = wa.organization_id
			JOIN users u ON u.id = wa.worker_id
			WHERE wa.worker_id = $1 OR o.owner_id = $1
			ORDER BY wa.created_at DESC
		`
		arg = userID
	}

	rows, err := h.Pool.Query(r.Context(), query, arg)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load wage agreements")
		return
	}
	defer rows.Close()

	list := []map[string]interface{}{}
	for rows.Next() {
		var id, oid, oname, wid, wname, wtype, curr, eff, status string
		var rate int64
		if rows.Scan(&id, &oid, &oname, &wid, &wname, &wtype, &rate, &curr, &eff, &status) == nil {
			list = append(list, map[string]interface{}{
				"id":                id,
				"organization_id":   oid,
				"organization_name": oname,
				"worker_id":         wid,
				"worker_name":       wname,
				"wage_type":         wtype,
				"rate_amount":       rate,
				"currency":          curr,
				"effective_from":    eff,
				"status":            status,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"agreements": list})
}

func (h *OrgV2Handler) CreateWageAgreement(w http.ResponseWriter, r *http.Request) {
	var req struct {
		OrganizationID string `json:"organization_id"`
		WorkerPhone    string `json:"worker_phone"`
		WageType       string `json:"wage_type"`
		RateAmount     int64  `json:"rate_amount"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.OrganizationID == "" || req.RateAmount <= 0 {
		middleware.WriteError(w, http.StatusBadRequest, "organization_id, worker_phone, and positive rate_amount required")
		return
	}
	callerRole, ok := h.getOrgRole(r.Context(), req.OrganizationID, middleware.GetUserID(r))
	if !ok || !isManagerOrgRole(callerRole) {
		middleware.WriteError(w, http.StatusForbidden, "Only organization managers can create wage agreements")
		return
	}
	if req.WageType != "daily" && req.WageType != "hourly" && req.WageType != "piece" && req.WageType != "task" {
		req.WageType = "daily"
	}

	var workerID string
	if err := h.Pool.QueryRow(r.Context(), `SELECT id FROM users WHERE phone = $1 AND is_active = TRUE`, strings.TrimSpace(req.WorkerPhone)).Scan(&workerID); err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Worker phone not found")
		return
	}

	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO wage_agreements (organization_id, worker_id, wage_type, rate_amount)
		VALUES ($1, $2, $3, $4)
		RETURNING id
	`, req.OrganizationID, workerID, req.WageType, req.RateAmount).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to create wage agreement")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{
		"id":          id,
		"wage_type":   req.WageType,
		"rate_amount": req.RateAmount,
		"currency":    "INR",
		"status":      "active",
	}, "Wage agreement created")
}

func (h *OrgV2Handler) OrgAnalytics(w http.ResponseWriter, r *http.Request) {
	orgID := chi.URLParam(r, "id")
	if _, ok := h.getOrgRole(r.Context(), orgID, middleware.GetUserID(r)); !ok {
		middleware.WriteError(w, http.StatusForbidden, "Access denied")
		return
	}

	var workers, worksites, agreements, pendingVerifications int64
	var confirmedWages, recordedPayments int64
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM organization_members WHERE organization_id = $1 AND status = 'active'`, orgID).Scan(&workers)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM worksites WHERE organization_id = $1 AND status = 'active'`, orgID).Scan(&worksites)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM wage_agreements WHERE organization_id = $1 AND status = 'active'`, orgID).Scan(&agreements)
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COUNT(*) FROM work_entries we
		JOIN organization_members om ON om.user_id = we.user_id AND om.organization_id = $1
		WHERE we.is_deleted = FALSE AND we.verification_status = 'worker_reported'
	`, orgID).Scan(&pendingVerifications)
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(amount), 0) FROM financial_events
		WHERE organization_id = $1 AND event_type = 'wage_accrual'
	`, orgID).Scan(&confirmedWages)
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(amount), 0) FROM financial_events
		WHERE organization_id = $1 AND event_type = 'payment'
	`, orgID).Scan(&recordedPayments)

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"total_workers":         workers,
		"active_worksites":      worksites,
		"active_agreements":     agreements,
		"pending_verifications": pendingVerifications,
		"confirmed_wages":       confirmedWages,
		"recorded_payments":     recordedPayments,
		"outstanding_balance":   maxInt64(0, confirmedWages-recordedPayments),
	})
}

func maxInt64(a, b int64) int64 {
	if a > b {
		return a
	}
	return b
}
