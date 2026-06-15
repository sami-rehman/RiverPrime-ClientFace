import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation } from 'react-router-dom';
import useSettings from '../hooks/useSettings';
import { getCompanyLogo, getCompanyName } from '../common/constants';
import { PortalSidebarNotifications } from './PortalNotificationsViews';
import type { PortalNotification } from '../utils/clientPortalNotificationsApi';

interface ClientStatus {
  kyc_status: string;
  portal_access: boolean;
  can_trade: boolean;
  can_deposit: boolean;
  can_view_transactions: boolean;
  requires_kyc: boolean;
  kyc_message?: string;
}

export interface SidebarNotificationsConfig {
  actionCenter: PortalNotification[];
  totalPending: number;
  backendBaseUrl: string;
  busyId: number | null;
  markAllBusy?: boolean;
  onItemAction: (n: PortalNotification) => Promise<void>;
  onMarkAsRead?: (n: PortalNotification) => Promise<void>;
  onMarkAllRead?: () => Promise<void>;
  panelBlocked?: boolean;
}

interface SidebarProps {
  clientAppropriatenessStatus: string;
  clientStatus: ClientStatus | null;
  isNavItemRestricted: (navItem: string) => boolean;
  /** When true, primary nav links are disabled (e.g. blocking compliance notice). */
  navigationLocked?: boolean;
  notifications?: SidebarNotificationsConfig | null;
  clientName?: string;
  companyName?: string;
  clientFirstName?: string;
  clientLastName?: string;
  /** Signed or absolute URL from GET /clients/portal/profile/photo */
  profilePhotoUrl?: string | null;
  onLogout?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  clientAppropriatenessStatus,
  clientStatus,
  isNavItemRestricted,
  navigationLocked = false,
  notifications = null,
  clientName = 'Client',
  companyName,
  clientFirstName,
  clientLastName,
  profilePhotoUrl = null,
  onLogout
}) => {
  const { t, i18n } = useTranslation('sidebar');
  const isRtl = i18n.dir() === 'rtl';
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarAvatarImgFailed, setSidebarAvatarImgFailed] = useState(false);

  useEffect(() => {
    setSidebarAvatarImgFailed(false);
  }, [profilePhotoUrl]);

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    // Initialize from localStorage so sidebar width is stable across reloads
    if (typeof window === 'undefined') return false;
    try {
      const stored = localStorage.getItem('sidebar_collapsed');
      return stored === 'true';
    } catch {
      return false;
    }
  });
  const managerData = JSON.parse(localStorage.getItem('account_manager') || '{}');

  const { settings } = useSettings();

  // Helper function to check if current route is active
  const isActive = (path: string) => location.pathname === path;

  // Navigate handler
  const handleNavigate = (path: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    if (navigationLocked) return;
    navigate(path);
  };

  // Toggle sidebar collapse
  const toggleSidebar = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sidebar_collapsed', String(next));
      } catch {
        // Ignore storage errors and just toggle UI state
      }
      return next;
    });
  };

  // Handle logout
  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    } else {
      localStorage.removeItem('client_token');
      localStorage.removeItem('client_data');
      localStorage.removeItem('account_manager');
      navigate('/login');
    }
  };

  // Helper to get client initials
  const getClientInitials = () => {
    const firstInitial = clientFirstName?.charAt(0)?.toUpperCase() || '';
    const lastInitial = clientLastName?.charAt(0)?.toUpperCase() || '';
    return firstInitial && lastInitial ? firstInitial + lastInitial : 'U';
  };

  // When company name is available, show its initial and name; otherwise client initials and client name
  const effectiveCompanyName = companyName || clientFirstName + ' ' + clientLastName || '';
  const displayName = effectiveCompanyName || clientFirstName + ' ' + clientLastName;
  const getDisplayInitial = () =>
    effectiveCompanyName ? effectiveCompanyName.charAt(0).toUpperCase() : getClientInitials();

  const sidebarAvatarFace =
    profilePhotoUrl && !sidebarAvatarImgFailed ? (
      <img
        src={profilePhotoUrl}
        alt=""
        className="h-full w-full object-cover"
        onError={() => setSidebarAvatarImgFailed(true)}
      />
    ) : (
      getDisplayInitial()
    );

  const navLinkBase =
    'flex items-center rounded-md mb-0.5 text-sm whitespace-nowrap no-underline transition-all duration-200';
  const navLinkPadding = isCollapsed ? 'py-2.5 px-3 justify-center' : 'py-2.5 px-3 justify-start';

  // Nav item component
  const NavItem = ({
    path,
    icon,
    label,
    badge
  }: {
    path: string;
    icon: string;
    label: string;
    badge?: React.ReactNode;
  }) => {
    const active = isActive(path);
    return (
      <li className="list-none">
        <a
          href={path}
          onClick={handleNavigate(path)}
          className={[
            navLinkBase,
            navLinkPadding,
            active ? 'bg-indigo-500 font-medium text-white' : 'font-normal text-gray-800',
            !active && !navigationLocked ? 'hover:bg-gray-100' : '',
            navigationLocked ? 'pointer-events-none cursor-not-allowed opacity-45' : ''
          ]
            .filter(Boolean)
            .join(' ')}
          title={isCollapsed ? label : navigationLocked ? t('completeNoticesNav') : ''}
          aria-disabled={navigationLocked}
        >
          <i className={`fas ${icon} w-[18px] shrink-0 text-center ${!isCollapsed ? 'me-3' : ''}`} />
          {!isCollapsed && (
            <span className="flex grow items-center justify-between">
              <span>{label}</span>
              {badge}
            </span>
          )}
        </a>
      </li>
    );
  };

  // Restricted nav item component
  const RestrictedNavItem = ({
    path,
    icon,
    label,
    restriction
  }: {
    path: string;
    icon: string;
    label: string;
    restriction: string;
  }) => {
    if (navigationLocked) {
      return (
        <li className="list-none">
          <span
            className="flex items-center justify-between rounded-md mb-0.5 text-sm whitespace-nowrap text-gray-500 cursor-not-allowed py-2 px-3 opacity-45"
            title={t('completeNoticesUse')}
          >
            <span className="flex items-center">
              <i className={`fas ${icon} w-[18px] shrink-0 text-center ${!isCollapsed ? 'me-3' : ''}`} />
              {!isCollapsed && label}
            </span>
            {!isCollapsed && <i className="fas fa-lock text-xs" />}
          </span>
        </li>
      );
    }
    if (isNavItemRestricted(restriction)) {
      return (
        <li className="list-none">
          <span
            className="flex items-center justify-between rounded-md mb-0.5 text-sm whitespace-nowrap text-gray-500 cursor-not-allowed py-2 px-3 justify-between opacity-45"
            title={t('completeKyc', { item: label })}
          >
            <span className="flex items-center">
              <i className={`fas ${icon} w-[18px] shrink-0 text-center ${!isCollapsed ? 'me-3' : ''}`} />
              {!isCollapsed && label}
            </span>
            {!isCollapsed && <i className="fas fa-lock text-xs" />}
          </span>
        </li>
      );
    }
    return <NavItem path={path} icon={icon} label={label} />;
  };

  const shellWidth = isCollapsed ? 'w-20 min-w-[80px] max-w-[80px]' : 'w-[300px] min-w-[300px] max-w-[300px]';

  return (
    <nav
      className={`flex shrink-0 flex-col overflow-x-hidden overflow-y-auto border-e border-gray-200 bg-white shadow-sm transition-[width] duration-300 ease-in-out ${shellWidth} sticky top-0 h-screen`}
    >
      <div className="flex grow flex-col">
        {/* Header Section - keep same height as top navbar */}
        <div className="flex h-[82px] items-center border-b border-gray-200 px-4">
          <div className="relative flex w-full items-center justify-center">
            {!isCollapsed && (
              <div className="flex min-w-0 flex-1 items-center justify-center text-center">
                {getCompanyLogo(settings) ? (
                  <img
                    src={getCompanyLogo(settings)}
                    alt={getCompanyName(settings)}
                    className="block h-auto max-h-14 w-auto max-w-full object-contain"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.src = '/static/img/logo.png';
                    }}
                  />
                ) : null}
              </div>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              className={`z-10 flex shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100 ${
                isCollapsed ? 'relative h-9 w-9' : 'absolute end-[5px] top-1/2 -translate-y-1/2 px-2 py-1'
              }`}
            >
              <i
                className={`fas fa-chevron-${
                  isCollapsed ? (isRtl ? 'left' : 'right') : isRtl ? 'right' : 'left'
                } text-xs`}
              />
            </button>
          </div>
        </div>

        {/* Navigation Items */}
        <div className="grow p-2">
          <ul className="m-0 mb-auto flex list-none flex-col gap-2 p-0">
            <NavItem path="/dashboard" icon="fa-home" label={t('nav.dashboard')} />
            {clientAppropriatenessStatus === 'approved' && (
              <RestrictedNavItem
                path="/trading"
                icon="fa-chart-line"
                label={t('nav.trading')}
                restriction="trading"
              />
            )}
            <RestrictedNavItem
              path="/transactions"
              icon="fa-exchange-alt"
              label={t('nav.transactions')}
              restriction="transactions"
            />
            <RestrictedNavItem
              path="/internal-transfers"
              icon="fa-arrows-alt-h"
              label={t('nav.internalTransfers')}
              restriction="transfers"
            />
            <NavItem path="/documents" icon="fa-file-alt" label={t('nav.documents')} />
            <RestrictedNavItem
              path="/deposits"
              icon="fa-credit-card"
              label={t('nav.deposits')}
              restriction="deposits"
            />
            <NavItem path="/support" icon="fa-headset" label={t('nav.support')} />
          </ul>
        </div>
      </div>
      {/* Manager Info Section */}
      {!isCollapsed && managerData ? (
        <div className="px-3 pb-3">
          <div className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5">
            <div className="mb-2 flex items-center">
              <i className="fas fa-user-tie me-2 text-sm text-indigo-500" />
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('accountManager')}</span>
            </div>
            {managerData?.name && (
              <div className="flex items-center">
                <i className="fas fa-user me-2 w-4 text-xs text-gray-400" />
                <span className="text-sm font-medium text-gray-800">{managerData.name}</span>
              </div>
            )}
            {managerData?.email && (
              <div className="flex items-center">
                <i className="fas fa-envelope me-2 w-4 text-xs text-gray-400" />
                <span className="break-words text-xs text-gray-500">{managerData.email}</span>
              </div>
            )}
            {managerData?.phone_number && (
              <div className="flex items-center">
                <i className="fas fa-phone me-2 w-4 text-xs text-gray-400" />
                <span className="text-xs text-gray-500">{managerData.phone_number}</span>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Footer: divider → notifications bell → name + logout */}
      <div className="mt-auto border-t border-gray-200">
        <div className="p-3">
          {notifications ? (
            <PortalSidebarNotifications
              actionCenter={notifications.actionCenter}
              totalPending={notifications.totalPending}
              backendBaseUrl={notifications.backendBaseUrl}
              busyId={notifications.busyId}
              markAllBusy={notifications.markAllBusy ?? false}
              onItemAction={notifications.onItemAction}
              onMarkAsRead={notifications.onMarkAsRead}
              onMarkAllRead={notifications.onMarkAllRead}
              panelBlocked={notifications.panelBlocked ?? false}
              compact={isCollapsed}
            />
          ) : null}

          {!isCollapsed ? (
            <>
              {notifications ? <hr className="my-2 border-0 border-t border-gray-200 opacity-25" /> : null}
              <div className="flex items-stretch gap-2.5 rounded-xl bg-violet-100 p-2 shadow-[inset_0_0_0_1px_rgba(99,102,241,0.08)]">
                <button
                  type="button"
                  onClick={navigationLocked ? undefined : handleNavigate('/profile')}
                  disabled={navigationLocked}
                  className={`shrink-0 border-0 bg-transparent p-0 ${
                    navigationLocked ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
                  }`}
                  title={navigationLocked ? t('completeNoticesFirst') : t('goToProfile')}
                >
                  <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-[10px] bg-gradient-to-br from-blue-600 to-violet-600 text-sm font-bold text-white">
                    {sidebarAvatarFace}
                  </div>
                </button>

                <div className="flex min-w-0 grow flex-col justify-center gap-1 overflow-hidden">
                  <button
                    type="button"
                    onClick={handleNavigate('/profile')}
                    className="max-w-full overflow-hidden border-0 bg-transparent p-0 text-start"
                    title={displayName}
                  >
                    <div className="max-w-full truncate text-sm font-medium leading-tight text-gray-800">{displayName}</div>
                  </button>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex w-fit items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-600"
                    title={t('logout')}
                  >
                    <i className="fas fa-sign-out-alt" />
                    {t('logout')}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={navigationLocked ? undefined : handleNavigate('/profile')}
                disabled={navigationLocked}
                className={`border-0 bg-transparent p-0 ${
                  navigationLocked ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
                }`}
                title={navigationLocked ? t('completeNoticesFirst') : t('goToProfile')}
              >
                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-[10px] bg-gradient-to-br from-blue-600 to-violet-600 text-xs font-bold text-white">
                  {sidebarAvatarFace}
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Sidebar;
