package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"github.com/bolohisaab/backend/internal/config"
	"github.com/bolohisaab/backend/internal/db"
	"github.com/bolohisaab/backend/internal/handlers"
	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/repository"
	"github.com/bolohisaab/backend/internal/services"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	cfg := config.Load()

	ctx := context.Background()
	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	if err := db.RunMigrations(ctx, pool, "./migrations"); err != nil {
		slog.Error("migrations failed", "error", err)
		os.Exit(1)
	}
	slog.Info("database connected and migrations applied")

	authRepo := &repository.AuthRepository{Pool: pool}
	adminRepo := &repository.AdminRepository{Pool: pool}
	_ = adminRepo.EnsureBootstrapSuperAdmin(ctx)
	adminAuthH := &handlers.AdminAuthHandler{Pool: pool, Cfg: cfg, Repo: adminRepo}
	adminV2H := &handlers.AdminV2Handler{Pool: pool, Repo: adminRepo}
	authH := &handlers.AuthHandler{Pool: pool, Cfg: cfg, AuthRepo: authRepo}
	attV2H := &handlers.AttendanceV2Handler{Pool: pool}
	orgV2H := &handlers.OrgV2Handler{Pool: pool}
	verifV2H := &handlers.VerificationV2Handler{Pool: pool}
	aiV2H := &handlers.AIV2Handler{Pool: pool}
	disputeV2H := &handlers.DisputeV2Handler{Pool: pool}
	workH := &handlers.WorkHandler{Pool: pool}
	payH := &handlers.PaymentHandler{Pool: pool}
	contractorH := &handlers.ContractorHandler{Pool: pool}
	mktExpH := &handlers.MarketplaceExpenseHandler{Pool: pool}
	opsH := &handlers.OperationsHandler{Pool: pool}
	profExpH := &handlers.ProfileExportHandler{Pool: pool}
	avH := &handlers.AnalyticsVoiceHandler{
		Pool:  pool,
		Voice: services.NewVoiceService(cfg.GeminiAPIKey, cfg.GeminiModel),
	}

	r := chi.NewRouter()
	r.Use(chimw.Recoverer)
	r.Use(middleware.StructuredLogger)
	r.Use(middleware.NewRateLimiter(cfg.RateLimitRPS).Middleware)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.CORSAllowedOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Get("/api/health", func(w http.ResponseWriter, r *http.Request) {
		middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
			"service":   "BoloHisaab Go API",
			"status":    "healthy",
			"timestamp": time.Now().UTC().Format(time.RFC3339),
		})
	})

	// Dedicated Admin Control Center routes (completely separated from worker/employer auth)
	r.Post("/api/admin/auth/login", adminAuthH.Login)
	r.Post("/api/admin/auth/refresh", adminAuthH.Refresh)
	r.Group(func(ar chi.Router) {
		ar.Use(middleware.AdminAuthJWT(cfg.JWTSecret, pool))

		ar.Post("/api/admin/auth/logout", adminAuthH.Logout)
		ar.Get("/api/admin/auth/me", adminAuthH.Me)

		ar.Get("/api/admin/dashboard/overview", adminV2H.Overview)
		ar.Get("/api/admin/dashboard/analytics", adminV2H.Analytics)
		ar.Get("/api/admin/users", adminV2H.ListUsers)
		ar.Get("/api/admin/users/{id}", adminV2H.GetUserDetail)
		ar.With(middleware.RequireAdminRole("super_admin", "admin")).Patch("/api/admin/users/{id}", adminV2H.UpdateUser)
		ar.With(middleware.RequireAdminRole("super_admin", "admin")).Patch("/api/admin/users/{id}/status", adminV2H.UpdateUserStatus)
		ar.With(middleware.RequireAdminRole("super_admin")).Delete("/api/admin/users/{id}", adminV2H.PermanentDeleteUser)

		ar.Get("/api/admin/work-records", adminV2H.ListWorkRecords)
		ar.Get("/api/admin/disputes", adminV2H.ListDisputes)
		ar.With(middleware.RequireAdminRole("super_admin", "admin", "support_admin")).Patch("/api/admin/disputes/{id}", adminV2H.UpdateDispute)
		ar.Get("/api/admin/support/tickets", adminV2H.ListSupportTickets)
		ar.With(middleware.RequireAdminRole("super_admin", "admin", "support_admin")).Patch("/api/admin/support/tickets/{id}", adminV2H.UpdateSupportTicket)
		ar.Get("/api/admin/audit-logs", adminV2H.ListAuditLogs)
	})

	// Public Auth routes (mounted on both /api and /api/v1 for compatibility)
	for _, prefix := range []string{"/api", "/api/v1"} {
		r.Post(prefix+"/auth/register", authH.Register)
		r.Post(prefix+"/auth/login", authH.Login)
		r.Post(prefix+"/auth/pin-login", authH.LoginWithPIN)
		r.Post(prefix+"/auth/google", authH.GoogleSignIn)
		r.Post(prefix+"/auth/refresh", authH.RefreshToken)
		if cfg.EnableDemoMode {
			r.Post(prefix+"/auth/demo", authH.DemoLogin)
		}
	}

	// Protected routes
	r.Group(func(pr chi.Router) {
		pr.Use(middleware.AuthJWT(cfg.JWTSecret, pool))

		pr.Post("/api/auth/logout", authH.Logout)
		pr.Post("/api/v1/auth/logout", authH.Logout)
		pr.Delete("/api/users/me", authH.DeleteAccount)
		pr.Delete("/api/v1/users/me", authH.DeleteAccount)
		pr.Get("/api/users/me/export", authH.ExportMyData)
		pr.Get("/api/v1/users/me/export", authH.ExportMyData)

		// Worker daily check-in/out & attendance history (v1 + legacy compatibility)
		pr.Post("/api/v1/attendance/check-in", attV2H.CheckIn)
		pr.Post("/api/v1/attendance/check-out", attV2H.CheckOut)
		pr.Get("/api/v1/attendance/history", attV2H.History)
		pr.Post("/api/attendance/check-in", attV2H.CheckIn)
		pr.Post("/api/attendance/check-out", attV2H.CheckOut)
		pr.Get("/api/attendance/history", attV2H.History)

		// Organizations, Worksites, Wage Agreements & Mutual Verification (v1)
		pr.Get("/api/v1/organizations", orgV2H.ListOrganizations)
		pr.Post("/api/v1/organizations", orgV2H.CreateOrganization)
		pr.Get("/api/v1/organizations/{id}/members", orgV2H.ListMembers)
		pr.Post("/api/v1/organizations/{id}/invite", orgV2H.InviteMember)
		pr.Get("/api/v1/organizations/{id}/worksites", orgV2H.ListWorksites)
		pr.Post("/api/v1/organizations/{id}/worksites", orgV2H.CreateWorksite)
		pr.Get("/api/v1/organizations/{id}/analytics", orgV2H.OrgAnalytics)
		pr.Get("/api/v1/wage-agreements", orgV2H.ListWageAgreements)
		pr.Post("/api/v1/wage-agreements", orgV2H.CreateWageAgreement)

		pr.Get("/api/v1/verifications/pending", verifV2H.ListPending)
		pr.Post("/api/v1/work-entries/{id}/confirm", verifV2H.ConfirmEntry)
		pr.Post("/api/v1/work-entries/{id}/dispute", verifV2H.DisputeEntry)
		pr.Post("/api/v1/work-entries/{id}/correct", verifV2H.CorrectEntry)
		pr.Get("/api/v1/work-entries/{id}/history", verifV2H.EntryHistory)

		// AI Intelligence Suite (v1)
		pr.Post("/api/v1/ai/assistant", aiV2H.Assistant)
		pr.Post("/api/v1/ai/documents", aiV2H.ExtractDocument)
		pr.Get("/api/v1/ai/documents", aiV2H.ListDocuments)
		pr.Get("/api/v1/ai/anomalies", aiV2H.Anomalies)
		pr.Get("/api/v1/ai/forecast", aiV2H.Forecast)
		pr.Get("/api/v1/ai/usage", aiV2H.Usage)

		// Wage Dispute Centre & Worker Portability/Consent (v1)
		pr.Get("/api/v1/disputes", disputeV2H.ListDisputes)
		pr.Post("/api/v1/disputes", disputeV2H.CreateDispute)
		pr.Post("/api/v1/disputes/{id}/evidence", disputeV2H.AddEvidence)
		pr.Put("/api/v1/disputes/{id}/status", disputeV2H.UpdateStatus)
		pr.Get("/api/v1/workers/me/consent", disputeV2H.GetConsent)
		pr.Put("/api/v1/workers/me/consent", disputeV2H.UpdateConsent)
		pr.Get("/api/v1/workers/me/skills", disputeV2H.ListSkills)
		pr.Post("/api/v1/workers/me/skills", disputeV2H.AddSkill)
		pr.Post("/api/auth/pin", authH.SetPIN)
		pr.Get("/api/auth/me", authH.GetProfile)
		pr.Get("/api/users/profile", authH.GetProfile)
		pr.Put("/api/users/profile", authH.UpdateProfile)
		pr.Put("/api/users/role", authH.UpdateRole)
		pr.Put("/api/users/language", authH.UpdateLanguage)

		// Contractor & Supervisor Workforce Core
		pr.With(middleware.RequireRole("contractor", "admin")).Get("/api/contractor/dashboard", contractorH.Dashboard)
		pr.Get("/api/projects", contractorH.ListProjects)
		pr.With(middleware.RequireRole("contractor", "admin")).Post("/api/projects", contractorH.CreateProject)
		pr.With(middleware.RequireRole("contractor", "admin")).Post("/api/projects/{id}/members", contractorH.AddProjectMember)
		pr.Get("/api/projects/{id}/members", contractorH.ListProjectMembers)
		pr.With(middleware.RequireRole("contractor", "supervisor", "admin")).Post("/api/attendance", contractorH.MarkAttendance)
		pr.Get("/api/worker/attendance", contractorH.WorkerAttendance)

		// Personal Expenses (separate from contractor wage accounting)
		pr.Get("/api/expenses", mktExpH.ListExpenses)
		pr.Post("/api/expenses", mktExpH.CreateExpense)
		pr.Delete("/api/expenses/{id}", mktExpH.DeleteExpense)

		// Job Marketplace
		pr.Get("/api/jobs", mktExpH.ListJobs)
		pr.With(middleware.RequireRole("contractor", "admin")).Post("/api/jobs", mktExpH.CreateJob)
		pr.Post("/api/jobs/{id}/apply", mktExpH.ApplyJob)
		pr.Get("/api/jobs/my-applications", mktExpH.MyApplications)

		// Operational Features: Tasks, Project Communication, Safety & SOS
		pr.Get("/api/tasks", opsH.ListTasks)
		pr.With(middleware.RequireRole("contractor", "supervisor", "admin")).Post("/api/tasks", opsH.CreateTask)
		pr.Put("/api/tasks/{id}", opsH.UpdateTaskStatus)
		pr.Get("/api/projects/{id}/messages", opsH.ListProjectMessages)
		pr.Post("/api/projects/{id}/messages", opsH.SendProjectMessage)
		pr.Get("/api/safety/incidents", opsH.ListSafetyIncidents)
		pr.Post("/api/safety/incidents", opsH.ReportSafetyIncident)

		// Digital Worker Card, CSV Statement Export, & Admin Overview
		pr.Get("/api/worker/digital-card", profExpH.DigitalWorkerCard)
		pr.Get("/api/reports/wage-statement.csv", profExpH.ExportWageStatementCSV)
		pr.With(middleware.RequireRole("admin")).Get("/api/admin/overview", profExpH.AdminOverview)

		pr.Get("/api/work-entries", workH.List)
		pr.Post("/api/work-entries", workH.Create)
		pr.Get("/api/work-entries/{id}", workH.GetOne)
		pr.Put("/api/work-entries/{id}", workH.Update)
		pr.Delete("/api/work-entries/{id}", workH.Delete)

		pr.Get("/api/payments", payH.ListPayments)
		pr.Post("/api/payments", payH.CreatePayment)
		pr.Get("/api/payments/{id}", payH.GetPayment)

		pr.Get("/api/advances", payH.ListAdvances)
		pr.Post("/api/advances", payH.CreateAdvance)
		pr.Put("/api/advances/{id}", payH.UpdateAdvance)

		pr.Get("/api/employers", payH.ListEmployers)
		pr.Post("/api/employers", payH.CreateEmployer)

		pr.Get("/api/analytics/summary", avH.Summary)
		pr.Get("/api/analytics/weekly", avH.Weekly)
		pr.Get("/api/analytics/monthly", avH.Monthly)
		pr.Get("/api/analytics/earnings-chart", avH.EarningsChart)

		pr.Post("/api/voice/process", avH.ProcessVoice)

		pr.Get("/api/acknowledgements", avH.ListAcknowledgements)
		pr.Post("/api/acknowledgements", avH.CreateAcknowledgement)
		pr.Put("/api/acknowledgements/{id}", avH.UpdateAcknowledgement)

		pr.Get("/api/notifications", avH.ListNotifications)
		pr.Put("/api/notifications/read-all", avH.MarkAllNotificationsRead)
		pr.Put("/api/notifications/{id}/read", avH.MarkNotificationRead)

		pr.Post("/api/demo/reset", avH.ResetDemo)
	})

	srv := &http.Server{
		Addr:         ":" + cfg.Port,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
	}

	go func() {
		slog.Info("starting BoloHisaab Go server", "port", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("server error", "error", err)
			os.Exit(1)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
}
