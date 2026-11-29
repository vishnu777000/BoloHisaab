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

	authH := &handlers.AuthHandler{Pool: pool, Cfg: cfg}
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

	// Public Auth routes
	r.Post("/api/auth/register", authH.Register)
	r.Post("/api/auth/login", authH.Login)
	r.Post("/api/auth/pin-login", authH.LoginWithPIN)
	r.Post("/api/auth/google", authH.GoogleSignIn)
	if cfg.EnableDemoMode {
		r.Post("/api/auth/demo", authH.DemoLogin)
	}

	// Protected routes
	r.Group(func(pr chi.Router) {
		pr.Use(middleware.AuthJWT(cfg.JWTSecret, pool))

		pr.Post("/api/auth/logout", func(w http.ResponseWriter, r *http.Request) {
			middleware.WriteSuccess(w, http.StatusOK, map[string]bool{"logged_out": true})
		})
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
