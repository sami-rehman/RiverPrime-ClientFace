import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, endpoints } from '../api';
import ChangePasswordModal from './ChangePasswordModal';
import { usePortalProfilePhoto } from '../hooks/usePortalProfilePhoto';

interface ClientProfile {
  id: string;
  first_name: string;
  middle_name?: string;
  last_name: string;
  email: string;
  phone_number?: string;
  phone_verified?: boolean;
  date_of_birth?: string;
  country?: string;
  state_province?: string;
  city?: string;
  address?: string;
  postal_code?: string;
  nationality?: string;
  company_name?: string;
  account_type: string;
  registration_type?: string;
  balance?: number;
  status: string;
  kyc_status: string;
  assigned_to?: string;
  registered_at: string;
  last_login?: string;
}

const Profile: React.FC = () => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation('profile');
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { photoUrl, photoLoading, uploading, uploadPhoto } = usePortalProfilePhoto();
  const [profilePhotoImgFailed, setProfilePhotoImgFailed] = useState(false);
  const [photoUploadMessage, setPhotoUploadMessage] = useState('');

  useEffect(() => {
    setProfilePhotoImgFailed(false);
  }, [photoUrl]);

  const fetchProfile = useCallback(async () => {
    try {
      const response = await api.get(endpoints.portal.auth.profile());

      if (response.success) {
        setProfile(response.client);
      } else {
        setError(response.error || t('errors.fetchFailed'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.network'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const formatDate = (dateString: string): string => {
    const lng = i18n.language?.split('-')[0] === 'ar' ? 'ar' : 'en-US';
    return new Date(dateString).toLocaleDateString(lng, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const badgeBase =
    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide';

  const getStatusBadge = (status: string) => {
    const tone =
      status === 'active'
        ? 'bg-emerald-100 text-emerald-800'
        : status === 'inactive'
          ? 'bg-red-100 text-red-800'
          : status === 'pending'
            ? 'bg-amber-100 text-amber-800'
            : 'bg-slate-200 text-slate-700';
    const label = t(`accountStatus.${status}`, { defaultValue: status });
    return <span className={`${badgeBase} ${tone}`}>{label}</span>;
  };

  const getKycStatusBadge = (kycStatus: string) => {
    const tone =
      kycStatus === 'verified'
        ? 'bg-emerald-100 text-emerald-800'
        : kycStatus === 'rejected'
          ? 'bg-red-100 text-red-800'
          : kycStatus === 'pending'
            ? 'bg-amber-100 text-amber-800'
            : 'bg-slate-200 text-slate-700';
    const label = t(`kycStatus.${kycStatus}`, { defaultValue: kycStatus });
    return <span className={`${badgeBase} ${tone}`}>{label}</span>;
  };

  const getPhoneVerifiedBadge = (verified: boolean | undefined) => {
    if (verified === true) {
      return <span className={`${badgeBase} ms-2 bg-emerald-100 text-emerald-800`}>{t('phone.verified')}</span>;
    }
    return <span className={`${badgeBase} ms-2 bg-slate-200 text-slate-700`}>{t('phone.notVerified')}</span>;
  };

  const getProfilePhotoFallbackInitials = (p: ClientProfile): string => {
    if (p.company_name?.trim()) {
      return p.company_name.trim().charAt(0).toUpperCase();
    }
    const a = p.first_name?.charAt(0)?.toUpperCase() || '';
    const b = p.last_name?.charAt(0)?.toUpperCase() || '';
    const s = `${a}${b}`;
    return s || 'U';
  };

  const handleProfilePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploadMessage('');
    const res = await uploadPhoto(file);
    if (res.ok === false) {
      setPhotoUploadMessage(res.error);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div
          className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent"
          role="status"
          aria-label={t('loading.aria')}
        />
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800"
        role="alert"
      >
        <i className="fas fa-exclamation-triangle mt-0.5 shrink-0" aria-hidden="true"></i>
        <span>{error}</span>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="space-y-2">
      <div>
        <h2 className="mb-1 flex flex-wrap items-center gap-2 text-3xl font-semibold text-slate-900">
          <i className="fas fa-user-circle text-blue-600" aria-hidden="true"></i>
          <span>{t('title')}</span>
        </h2>
        <p className="mb-0 text-sm text-slate-500">{t('subtitle')}</p>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-blue-500/20 bg-blue-600 px-3 py-2">
          <div className="mb-0 flex items-center text-lg font-semibold text-white">
            <i className="fas fa-id-card text-xl text-white me-3" aria-hidden="true"></i>
            {t('sections.accountOverview')}
          </div>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <div className="flex h-full flex-col items-center gap-2 rounded-xl border border-gray-200 bg-slate-50 p-3 text-center lg:items-center">
                <div
                  className="flex w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500"
                  style={{ letterSpacing: '0.02em' }}
                >
                  <i className="fas fa-camera text-blue-600" aria-hidden="true"></i>
                  <span>{t('photo.label')}</span>
                </div>
                <div className="relative flex h-[120px] w-[120px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-blue-200 bg-white text-4xl font-bold text-blue-600">
                  {photoLoading ? (
                    <div
                      className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent"
                      role="status"
                      aria-label={t('loading.photo')}
                    />
                  ) : photoUrl && !profilePhotoImgFailed ? (
                    <img src={photoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    getProfilePhotoFallbackInitials(profile)
                  )}
                </div>
                <div className="flex flex-col items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept="image/jpeg,image/png,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp"
                    onChange={handleProfilePhotoChange}
                  />
                  <button
                    type="button"
                    className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-3 py-1 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
                    disabled={uploading || photoLoading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploading ? (
                      <>
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent me-2" aria-hidden />
                        {t('photo.uploading')}
                      </>
                    ) : (
                      <>
                        <i className="fas fa-upload me-2" aria-hidden="true"></i>
                        {t('photo.uploadButton')}
                      </>
                    )}
                  </button>
                  <p className="mb-0 text-center text-xs text-slate-500">
                    {t('photo.hint')}
                  </p>
                  {photoUploadMessage ? (
                    <div className="w-full text-start text-xs text-red-600" role="alert">
                      {photoUploadMessage}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="lg:col-span-9">
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-hashtag" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.clientId')}</div>
                    <div className="font-semibold text-slate-900">{profile.id}</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-user" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.name')}</div>
                    <div className="font-semibold text-slate-900">
                      {profile.company_name
                        ? profile.company_name
                        : `${profile.first_name} ${profile.middle_name ? profile.middle_name + ' ' : ''}${profile.last_name}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-envelope" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.email')}</div>
                    <div className="break-words font-semibold text-slate-900 text-start" dir="ltr">
                      {profile.email}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-flag" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.nationality')}</div>
                    <div className="font-semibold text-slate-900">
                      {profile.nationality || t('fields.notSpecified')}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-birthday-cake" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.dateOfBirth')}</div>
                    <div className="font-semibold text-slate-900">
                      {profile.date_of_birth ? formatDate(profile.date_of_birth) : t('fields.notSpecified')}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-briefcase" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.accountType')}</div>
                    <div className="font-semibold text-slate-900">{profile.account_type.toUpperCase()}</div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-clipboard-list" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.registrationType')}</div>
                    <div className="font-semibold text-slate-900">
                      {profile.registration_type || t('liveRegistration')}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-toggle-on" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.status')}</div>
                    <div className="mt-0.5 font-semibold text-slate-900">{getStatusBadge(profile.status)}</div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-shield-alt" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.ekycStatus')}</div>
                    <div className="mt-0.5 font-semibold text-slate-900">{getKycStatusBadge(profile.kyc_status)}</div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                    <i className="fas fa-user-tie" aria-hidden="true"></i>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{t('fields.assignedTo')}</div>
                    <div className="font-semibold text-slate-900">{profile.assigned_to || t('fields.unassigned')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <div className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 bg-white px-3 py-2">
            <div className="mb-0 flex items-center text-lg font-semibold text-slate-900">
              <i className="fas fa-address-book text-xl text-blue-600 me-3" aria-hidden="true"></i>
              {t('sections.contact')}
            </div>
          </div>
          <div className="flex flex-1 flex-col p-4">
            <div className="mb-2 flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                <i className="fas fa-phone" aria-hidden="true"></i>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500">{t('fields.phone')}</div>
                <div className="flex flex-wrap items-center gap-1 font-semibold text-slate-900" dir="ltr">
                  <span>{profile.phone_number || t('fields.notProvided')}</span>
                  {getPhoneVerifiedBadge(profile.phone_verified)}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                <i className="fas fa-map-marker-alt" aria-hidden="true"></i>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500">{t('fields.address')}</div>
                <div className="mt-0.5 whitespace-pre-line text-start font-semibold text-slate-900">
                  {[
                    profile.address?.trim(),
                    [profile.city?.trim(), profile.state_province?.trim()].filter(Boolean).join(', ') || '',
                    [profile.postal_code?.trim(), profile.country?.trim()].filter(Boolean).join(' ') || '',
                  ]
                    .filter(Boolean)
                    .join('\n') || t('fields.notProvided')}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 bg-white px-3 py-2">
            <div className="mb-0 flex items-center text-lg font-semibold text-slate-900">
              <i className="fas fa-calendar me-3 text-xl text-blue-600" aria-hidden="true"></i>
              {t('sections.timeline')}
            </div>
          </div>
          <div className="p-4">
            <div className="mb-2 flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                <i className="fas fa-user-plus" aria-hidden="true"></i>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500">{t('fields.registrationDate')}</div>
                <div className="font-semibold text-slate-900">{formatDate(profile.registered_at)}</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-600">
                <i className="fas fa-sign-in-alt" aria-hidden="true"></i>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500">{t('fields.lastLogin')}</div>
                <div className="font-semibold text-slate-900">
                  {profile.last_login ? formatDate(profile.last_login) : t('fields.never')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border-0 bg-gradient-to-br from-indigo-500 to-purple-800 shadow-sm">
        <div className="px-6 py-10 text-center text-white">
          <h3 className="mb-3 text-xl font-bold">{t('sections.actions')}</h3>
          <p className="mb-6 text-sm text-white/90">
            {t('actions.blurb')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-lg bg-white px-6 py-3 text-base font-medium text-indigo-700 shadow-sm transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-purple-800"
              onClick={() => setShowPasswordModal(true)}
            >
              <i className="fas fa-key me-2" aria-hidden="true"></i>
              {t('actions.changePassword')}
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-lg border-2 border-white bg-transparent px-6 py-3 text-base font-medium text-white transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-purple-800"
              onClick={() => navigate('/support')}
            >
              <i className="fas fa-headset me-2" aria-hidden="true"></i>
              {t('actions.contactSupport')}
            </button>
          </div>
        </div>
      </div>

      <ChangePasswordModal
        open={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
    </div>
  );
};

export default Profile;
