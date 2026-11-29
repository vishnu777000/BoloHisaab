package handlers

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
)

type OperationsHandler struct {
	Pool *pgxpool.Pool
}

func (h *OperationsHandler) ListTasks(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT t.id, COALESCE(p.name, 'General'), t.title, t.description, t.status,
		       COALESCE(to_char(t.due_date, 'YYYY-MM-DD'), ''), COALESCE(u.name, 'Unassigned')
		FROM tasks t
		LEFT JOIN projects p ON p.id = t.project_id
		LEFT JOIN users u ON u.id = t.assigned_to
		WHERE t.created_by = $1 OR t.assigned_to = $1
		ORDER BY t.created_at DESC
		LIMIT 100
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load tasks")
		return
	}
	defer rows.Close()

	list := []map[string]interface{}{}
	for rows.Next() {
		var id, proj, title, desc, status, due, assignee string
		if rows.Scan(&id, &proj, &title, &desc, &status, &due, &assignee) == nil {
			list = append(list, map[string]interface{}{
				"id":          id,
				"project":     proj,
				"title":       title,
				"description": desc,
				"status":      status,
				"due_date":    due,
				"assignee":    assignee,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"tasks": list})
}

func (h *OperationsHandler) CreateTask(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		ProjectID   *string `json:"project_id"`
		AssignedTo  *string `json:"assigned_to"`
		Title       string  `json:"title"`
		Description string  `json:"description"`
		DueDate     *string `json:"due_date"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Title) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Task title is required")
		return
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO tasks (project_id, assigned_to, created_by, title, description, due_date)
		VALUES ($1, $2, $3, $4, $5, NULLIF($6, '')::date)
		RETURNING id
	`, req.ProjectID, req.AssignedTo, userID, strings.TrimSpace(req.Title), req.Description, req.DueDate).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not create task")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]string{"id": id}, "Task created")
}

func (h *OperationsHandler) UpdateTaskStatus(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil ||
		(req.Status != "todo" && req.Status != "in_progress" && req.Status != "done") {
		middleware.WriteError(w, http.StatusBadRequest, "Status must be todo, in_progress, or done")
		return
	}
	tag, err := h.Pool.Exec(r.Context(), `
		UPDATE tasks SET status = $3 WHERE id = $1 AND (created_by = $2 OR assigned_to = $2)
	`, id, userID, req.Status)
	if err != nil || tag.RowsAffected() == 0 {
		middleware.WriteError(w, http.StatusNotFound, "Task not found or unauthorized")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": id, "status": req.Status})
}

func (h *OperationsHandler) ListProjectMessages(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	projID := chi.URLParam(r, "id")
	var allowed bool
	_ = h.Pool.QueryRow(r.Context(), `
		SELECT EXISTS (
			SELECT 1 FROM projects WHERE id = $1 AND owner_id = $2
			UNION ALL
			SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2
		)
	`, projID, userID).Scan(&allowed)
	if !allowed {
		middleware.WriteError(w, http.StatusForbidden, "Not a member of this project")
		return
	}

	rows, err := h.Pool.Query(r.Context(), `
		SELECT m.id, u.name, m.message_type, m.content, to_char(m.created_at, 'YYYY-MM-DD HH24:MI')
		FROM project_messages m
		JOIN users u ON u.id = m.sender_id
		WHERE m.project_id = $1
		ORDER BY m.created_at DESC
		LIMIT 100
	`, projID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load messages")
		return
	}
	defer rows.Close()
	msgs := []map[string]interface{}{}
	for rows.Next() {
		var id, sender, mType, content, ts string
		if rows.Scan(&id, &sender, &mType, &content, &ts) == nil {
			msgs = append(msgs, map[string]interface{}{
				"id":           id,
				"sender_name":  sender,
				"message_type": mType,
				"content":      content,
				"created_at":   ts,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"messages": msgs})
}

func (h *OperationsHandler) SendProjectMessage(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	projID := chi.URLParam(r, "id")
	var req struct {
		MessageType string `json:"message_type"`
		Content     string `json:"content"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Content) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Message content is required")
		return
	}
	if req.MessageType != "announcement" {
		req.MessageType = "text"
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO project_messages (project_id, sender_id, message_type, content)
		VALUES ($1, $2, $3, $4) RETURNING id
	`, projID, userID, req.MessageType, strings.TrimSpace(req.Content)).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not send message")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]string{"id": id})
}

func (h *OperationsHandler) ListSafetyIncidents(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, incident_type, severity, location_note, description, status, to_char(created_at, 'YYYY-MM-DD HH24:MI')
		FROM safety_incidents
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 50
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load safety incidents")
		return
	}
	defer rows.Close()
	list := []map[string]interface{}{}
	for rows.Next() {
		var id, iType, sev, loc, desc, status, ts string
		if rows.Scan(&id, &iType, &sev, &loc, &desc, &status, &ts) == nil {
			list = append(list, map[string]interface{}{
				"id":            id,
				"incident_type": iType,
				"severity":      sev,
				"location_note": loc,
				"description":   desc,
				"status":        status,
				"created_at":    ts,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"incidents": list})
}

func (h *OperationsHandler) ReportSafetyIncident(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		ProjectID    *string `json:"project_id"`
		IncidentType string  `json:"incident_type"`
		Severity     string  `json:"severity"`
		LocationNote string  `json:"location_note"`
		Description  string  `json:"description"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Description) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Incident description is required")
		return
	}
	switch req.IncidentType {
	case "sos", "injury", "hazard", "near_miss":
	default:
		req.IncidentType = "hazard"
	}
	switch req.Severity {
	case "low", "medium", "high", "critical":
	default:
		req.Severity = "medium"
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO safety_incidents (user_id, project_id, incident_type, severity, location_note, description)
		VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
	`, userID, req.ProjectID, req.IncidentType, req.Severity, req.LocationNote, strings.TrimSpace(req.Description)).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to report incident")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]string{"id": id, "incident_type": req.IncidentType}, "Safety report logged")
}
