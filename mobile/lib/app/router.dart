import 'package:go_router/go_router.dart';
import '../screens/splash_screen.dart';
import '../screens/welcome_screen.dart';
import '../screens/language_screen.dart';
import '../screens/login_screen.dart';
import '../screens/register_screen.dart';
import '../screens/onboarding_screen.dart';
import '../screens/main_shell.dart';
import '../screens/home_screen.dart';
import '../screens/voice_assistant_screen.dart';
import '../screens/work_ledger_screen.dart';
import '../screens/reports_screen.dart';
import '../screens/profile_screen.dart';
import '../screens/work_entry_detail_screen.dart';
import '../screens/work_entry_form_screen.dart';
import '../screens/payments_screen.dart';
import '../screens/add_payment_screen.dart';
import '../screens/payment_detail_screen.dart';
import '../screens/advances_screen.dart';
import '../screens/add_advance_screen.dart';
import '../screens/acknowledgements_screen.dart';
import '../screens/notifications_screen.dart';
import '../screens/edit_profile_screen.dart';
import '../screens/settings_screen.dart';
import '../screens/role_selection_screen.dart';
import '../screens/contractor_dashboard_screen.dart';
import '../screens/attendance_screen.dart';
import '../screens/expenses_screen.dart';
import '../screens/jobs_screen.dart';
import '../screens/tasks_screen.dart';
import '../screens/safety_screen.dart';
import '../screens/worker_card_screen.dart';
import '../screens/ai_insights_screen.dart';
import '../screens/disputes_screen.dart';

final appRouter = GoRouter(
  initialLocation: '/',
  routes: [
    GoRoute(path: '/', builder: (_, _) => const SplashScreen()),
    GoRoute(path: '/welcome', builder: (_, _) => const WelcomeScreen()),
    GoRoute(
      path: '/language',
      builder: (_, state) => LanguageScreen(fromSettings: state.uri.queryParameters['settings'] == '1'),
    ),
    GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
    GoRoute(path: '/register', builder: (_, _) => const RegisterScreen()),
    GoRoute(path: '/onboarding', builder: (_, _) => const OnboardingScreen()),
    GoRoute(
      path: '/role',
      builder: (_, state) => RoleSelectionScreen(fromProfile: state.uri.queryParameters['profile'] == '1'),
    ),
    GoRoute(path: '/contractor', builder: (_, _) => const ContractorDashboardScreen()),
    GoRoute(
      path: '/attendance',
      builder: (_, state) => AttendanceScreen(project: state.extra as Map<String, dynamic>?),
    ),
    GoRoute(path: '/expenses', builder: (_, _) => const ExpensesScreen()),
    GoRoute(path: '/jobs', builder: (_, _) => const JobsScreen()),
    GoRoute(path: '/tasks', builder: (_, _) => const TasksScreen()),
    GoRoute(path: '/safety', builder: (_, _) => const SafetyScreen()),
    GoRoute(path: '/worker-card', builder: (_, _) => const WorkerCardScreen()),

    // 5-tab StatefulShellRoute preserving navigation state
    StatefulShellRoute.indexedStack(
      builder: (_, _, navigationShell) => MainShell(navigationShell: navigationShell),
      branches: [
        StatefulShellBranch(routes: [
          GoRoute(path: '/home', builder: (_, _) => const HomeScreen()),
        ]),
        StatefulShellBranch(routes: [
          GoRoute(path: '/voice', builder: (_, _) => const VoiceAssistantScreen()),
        ]),
        StatefulShellBranch(routes: [
          GoRoute(path: '/ledger', builder: (_, _) => const WorkLedgerScreen()),
        ]),
        StatefulShellBranch(routes: [
          GoRoute(path: '/insights', builder: (_, _) => const ReportsScreen()),
        ]),
        StatefulShellBranch(routes: [
          GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
        ]),
      ],
    ),

    // Feature sub-routes
    GoRoute(
      path: '/work/add',
      builder: (_, state) => WorkEntryFormScreen(prefill: state.extra as Map<String, dynamic>?),
    ),
    GoRoute(
      path: '/work/edit',
      builder: (_, state) => WorkEntryFormScreen(existing: state.extra as Map<String, dynamic>?),
    ),
    GoRoute(
      path: '/ledger/:id',
      builder: (_, state) => WorkEntryDetailScreen(entryId: state.pathParameters['id']!),
    ),
    GoRoute(path: '/payments', builder: (_, _) => const PaymentsScreen()),
    GoRoute(path: '/payments/add', builder: (_, _) => const AddPaymentScreen()),
    GoRoute(
      path: '/payments/:id',
      builder: (_, state) => PaymentDetailScreen(paymentId: state.pathParameters['id']!),
    ),
    GoRoute(path: '/advances', builder: (_, _) => const AdvancesScreen()),
    GoRoute(path: '/advances/add', builder: (_, _) => const AddAdvanceScreen()),
    GoRoute(path: '/acknowledgements', builder: (_, _) => const AcknowledgementsScreen()),
    GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen()),
    GoRoute(path: '/profile/edit', builder: (_, _) => const EditProfileScreen()),
    GoRoute(path: '/settings', builder: (_, _) => const SettingsScreen()),
    GoRoute(path: '/ai-insights', builder: (_, _) => const AIInsightsScreen()),
    GoRoute(path: '/disputes', builder: (_, _) => const DisputesScreen()),
  ],
);
