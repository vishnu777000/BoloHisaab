package handlers

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
)

type ContractorHandler struct {
	Pool *pgxpool.Pool
}

func (h *ContractorHandler) Dashboard(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var activeProjects, totalWorkers, todayPresent int64
	var totalLiability int64

	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM projects WHERE owner_id = $1 AND status = 'active'`, userID).Scan(&activeProjects)
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COUNT(DISTINCT pm.user_id)
		FROM project_members pm
		JOIN projects p ON p.id = pm.project_id
		WHERE p.owner_id = $1
	`, userID).Scan(&totalWorkers)
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COUNT(*)
		FROM attendance_records a
		JOIN projects p ON p.id = a.project_id
		WHERE p.owner_id = $1 AND a.attendance_date = CURRENT_DATE AND a.status IN ('present', 'half_day')
	`, userID).Scan(&todayPresent)
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT COALESCE(SUM(a.wage_amount), 0)
		FROM attendance_records a
		JOIN projects p ON p.id = a.project_id
		WHERE p.owner_id = $1
	`, userID).Scan(&totalLiability)

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"active_projects": activeProjects,
		"total_workers":   totalWorkers,
		"today_present":   todayPresent,
		"total_liability": totalLiability,
	})
}

func (h *ContractorHandler) ListProjects(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	role := middleware.GetUserRole(r)

	var query string
	if role == "contractor" || role == "admin" {
		query = `
			SELECT p.id, p.name, p.location, p.description, p.status, p.budget, to_char(p.start_date, 'YYYY-MM-DD'),
			       (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id) AS member_count
			FROM projects p
			WHERE p.owner_id = $1
			ORDER BY p.created_at DESC
		`
	} else {
		query = `
			SELECT p.id, p.name, p.location, p.description, p.status, p.budget, to_char(p.start_date, 'YYYY-MM-DD'),
			       (SELECT COUNT(*) FROM project_members pm2 WHERE pm2.project_id = p.id) AS member_count
			FROM projects p
			JOIN project_members pm ON pm.project_id = p.id
			WHERE pm.user_id = $1
			ORDER BY p.created_at DESC
		`
	}

	rows, err := h.Pool.Query(r.Context(), query, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load projects")
		return
	}
	defer rows.Close()

	list := []map[string]interface{}{}
	for rows.Next() {
		var id, name, loc, desc, status, startDate string
		var budget, members int64
		if rows.Scan(&id, &name, &loc, &desc, &status, &budget, &startDate, &members) == nil {
			list = append(list, map[string]interface{}{
				"id":           id,
				"name":         name,
				"location":     loc,
				"description":  desc,
				"status":       status,
				"budget":       budget,
				"start_date":   startDate,
				"member_count": members,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"projects": list})
}

func (h *ContractorHandler) CreateProject(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		Name        string `json:"name"`
		Location    string `json:"location"`
		Description string `json:"description"`
		Budget      int64  `json:"budget"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Project name is required")
		return
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO projects (owner_id, name, location, description, budget)
		VALUES ($1, $2, $3, $4, $5) RETURNING id
	`, userID, strings.TrimSpace(req.Name), req.Location, req.Description, req.Budget).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not create project")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"id": id, "name": req.Name}, "Project created")
}

func (h *ContractorHandler) AddProjectMember(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	projectID := chi.URLParam(r, "id")

	var ownerID string
	if err := h.Pool.QueryRow(r.Context(), `SELECT owner_id FROM projects WHERE id = $1`, projectID).Scan(&ownerID); err != nil || ownerID != userID {
		middleware.WriteError(w, http.StatusForbidden, "Only project owner can add members")
		return
	}

	var req struct {
		Phone         string `json:"phone"`
		RoleInProject string `json:"role_in_project"`
		DailyWage     int64  `json:"daily_wage"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Phone) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Worker phone number is required")
		return
	}
	if req.RoleInProject != "supervisor" {
		req.RoleInProject = "worker"
	}
	if req.DailyWage <= 0 {
		req.DailyWage = 600
	}

	var memberID string
	if err := h.Pool.QueryRow(r.Context(), `SELECT id FROM users WHERE phone = $1 AND is_active = TRUE`, strings.TrimSpace(req.Phone)).Scan(&memberID); err != nil {
		middleware.WriteError(w, http.StatusNotFound, "No registered user found with that phone number")
		return
	}

	_, err := h.Pool.Exec(r.Context(), `
		INSERT INTO project_members (project_id, user_id, role_in_project, daily_wage)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (project_id, user_id) DO UPDATE SET role_in_project = EXCLUDED.role_in_project, daily_wage = EXCLUDED.daily_wage
	`, projectID, memberID, req.RoleInProject, req.DailyWage)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to add member")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"project_id": projectID, "user_id": memberID}, "Member added to project")
}

func (h *ContractorHandler) ListProjectMembers(w http.ResponseWriter, r *http.Request) {
	projectID := chi.URLParam(r, "id")
	rows, err := h.Pool.Query(r.Context(), `
		SELECT u.id, u.name, u.phone, pm.role_in_project, pm.daily_wage
		FROM project_members pm
		JOIN users u ON u.id = pm.user_id
		WHERE pm.project_id = $1
		ORDER BY u.name
	`, projectID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load members")
		return
	}
	defer rows.Close()
	members := []map[string]interface{}{}
	for rows.Next() {
		var uid, name, phone, role string
		var wage int64
		if rows.Scan(&uid, &name, &phone, &role, &wage) == nil {
			members = append(members, map[string]interface{}{
				"user_id":         uid,
				"name":            name,
				"phone":           phone,
				"role_in_project": role,
				"daily_wage":      wage,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"members": members})
}

func (h *ContractorHandler) MarkAttendance(w http.ResponseWriter, r *http.Request) {
	markerID := middleware.GetUserID(r)
	var req struct {
		ProjectID      string  `json:"project_id"`
		WorkerID       string  `json:"worker_id"`
		AttendanceDate string  `json:"attendance_date"`
		Status         string  `json:"status"`
		OvertimeHours  float64 `json:"overtime_hours"`
		WageAmount     int64   `json:"wage_amount"`
		Notes          string  `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.ProjectID == "" || req.WorkerID == "" {
		middleware.WriteError(w, http.StatusBadRequest, "project_id and worker_id are required")
		return
	}
	if req.Status != "present" && req.Status != "half_day" && req.Status != "absent" && req.Status != "leave" {
		req.Status = "present"
	}

	// Verify marker is project owner or assigned supervisor
	var allowed bool
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT EXISTS (
			SELECT 1 FROM projects WHERE id = $1 AND owner_id = $2
			UNION ALL
			SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2 AND role_in_project = 'supervisor'
		)
	`, req.ProjectID, markerID).Scan(&allowed)
	if !allowed {
		middleware.WriteError(w, http.StatusForbidden, "Not authorized to mark attendance for this project")
		return
	}

	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO attendance_records (project_id, worker_id, marked_by, attendance_date, status, overtime_hours, wage_amount, notes)
		VALUES ($1, $2, $3, COALESCE(NULLIF($4, '')::date, CURRENT_DATE), $5, $6, $7, $8)
		ON CONFLICT (project_id, worker_id, attendance_date)
		DO UPDATE SET status = EXCLUDED.status, overtime_hours = EXCLUDED.overtime_hours, wage_amount = EXCLUDED.wage_amount, notes = EXCLUDED.notes, marked_by = EXCLUDED.marked_by
		RETURNING id
	`, req.ProjectID, req.WorkerID, markerID, req.AttendanceDate, req.Status, req.OvertimeHours, req.WageAmount, req.Notes).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to record attendance")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"id": id, "status": req.Status}, "Attendance saved")
}

func (h *ContractorHandler) WorkerAttendance(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT a.id, p.name, to_char(a.attendance_date, 'YYYY-MM-DD'), a.status, a.overtime_hours::float8, a.wage_amount, a.notes
		FROM attendance_records a
		JOIN projects p ON p.id = a.project_id
		WHERE a.worker_id = $1
		ORDER BY a.attendance_date DESC
		LIMIT 60
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load attendance")
		return
	}
	defer rows.Close()
	records := []map[string]interface{}{}
	for rows.Next() {
		var id, projName, dt, status, notes string
		var ot float64
		var wage int64
		if rows.Scan(&id, &projName, &dt, &status, &ot, &wage, &notes) == nil {
			records = append(records, map[string]interface{}{
				"id":              id,
				"project_name":    projName,
				"attendance_date": dt,
				"status":          status,
				"overtime_hours":  ot,
				"wage_amount":     wage,
				"notes":           notes,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"attendance": records})
}
