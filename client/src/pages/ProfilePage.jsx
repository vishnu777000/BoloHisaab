import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Globe,
  Mic,
  Database,
  HelpCircle,
  Info,
  LogOut,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import Avatar from '../components/common/Avatar';
import Button from '../components/common/Button';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';
import authService from '../services/authService';

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { language, showToast } = useApp();
  const [showSignOut, setShowSignOut] = useState(false);
  const [resetting, setResetting] = useState(false);

  const langLabel = language === 'te' ? 'Telugu' : language === 'hi' ? 'Hindi' : 'English';
  const isDemo = user?.phone === '9999999999';

  const menuItems = [
    { icon: User, label: 'My Profile', sub: user?.phone || '', to: '/profile/edit' },
    { icon: Globe, label: 'Language', sub: langLabel, to: '/language' },
    { icon: Mic, label: 'Voice Settings', sub: 'On', to: '/settings' },
    { icon: Database, label: 'Data & Backup', sub: 'Local & Cloud Sync', to: '/settings' },
    { icon: HelpCircle, label: 'Help & Support', sub: 'Voice commands guide', to: '/settings' },
    { icon: Info, label: 'About BoloHisaab', sub: 'v1.0.0', to: '/settings' },
  ];

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await authService.resetDemo();
      showToast('Demo data reset to defaults!', 'success');
    } catch (err) {
      showToast(err?.message || 'Could not reset demo data', 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <PageContainer noPadding>
      <Header title="Profile & Settings" showBack />

      <div className="p-4 space-y-5">
        {/* User Card */}
        <Card className="flex items-center gap-4" padding="p-4">
          <Avatar name={user?.name || 'Worker'} src={user?.profile_photo} size="lg" />
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-text-primary truncate">
              {user?.name || 'Worker'}
            </h2>
            <p className="text-sm text-text-secondary truncate">
              {user?.work_type || 'Labour Worker'}
              {user?.location ? ` • ${user.location}` : ''}
            </p>
          </div>
        </Card>

        {/* Menu */}
        <Card padding="p-0" className="divide-y divide-gray-100 overflow-hidden">
          {menuItems.map(({ icon: Icon, label, sub, to }) => (
            <button
              key={label}
              onClick={() => navigate(to)}
              className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-gray-50 active:bg-gray-100 text-left transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-gray-100 text-text-secondary flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-text-primary">{label}</p>
                  {sub && <p className="text-xs text-text-muted">{sub}</p>}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted" />
            </button>
          ))}
        </Card>

        {isDemo && (
          <Button
            variant="secondary"
            fullWidth
            icon={RotateCcw}
            loading={resetting}
            onClick={handleResetDemo}
          >
            Reset Demo Data
          </Button>
        )}

        <Button
          variant="danger"
          fullWidth
          icon={LogOut}
          onClick={() => setShowSignOut(true)}
        >
          Sign Out
        </Button>
      </div>

      <ConfirmDialog
        isOpen={showSignOut}
        onClose={() => setShowSignOut(false)}
        onConfirm={handleLogout}
        title="Sign Out?"
        message="Are you sure you want to sign out of BoloHisaab?"
        confirmText="Sign Out"
        variant="danger"
      />
    </PageContainer>
  );
}
