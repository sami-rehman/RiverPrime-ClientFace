
import React, { useState, useEffect, useRef, Suspense, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import useSettings from '../hooks/useSettings';
import TradingViewTicker from './TradingViewTicker';
import TradingViewErrorBoundary from './TradingViewErrorBoundary';
import Sidebar from './Sidebar';
import { api, endpoints } from '../api';
import { useInactivityTimeout } from '../hooks/useInactivityTimeout';
import { isForcePasswordChangePending } from '../common/constants';
import InactivityWarningModal from './InactivityWarningModal';
import QuestionaireFirstLogin from './QuestionaireFirstLogin';
import LegalAgreementsPopup from './LegalAgreementsPopup';
import ReactDOM from 'react-dom';
import {
  checkAssessmentStatus,
  startAssessment,
  fetchClientAssessments,
  buildPrefillFromAssessmentAnswers,
  selectAssessmentForPrefill,
  type CheckStatusResponse,
  type PortalStatusOfferDetail,
  createPortalTradingAccount,
  portalOfferAllowsCreateTradingAccount,
} from './appropriateness-api';
import type { Question, FormData } from './types';
import toast, { Toaster } from 'react-hot-toast';
import { useShuftiProVerification } from './ShuftiProVerification';
import ShuftiProVerificationPopup from './ShuftiProVerificationPopup';
import { getClientId } from '../hooks/useClientId';
import { usePortalProfilePhoto } from '../hooks/usePortalProfilePhoto';
import PhoneVerificationPopup from './PhoneVerificationPopup';
import {
  fetchPortalNotifications,
  acknowledgePortalNotification,
  applyNotificationRedirect,
  isDocumentRequestUploadNotification,
  isCardVerificationPortalNotification,
  isKycVerificationPortalNotification,
  type PortalNotification,
} from '../utils/clientPortalNotificationsApi';
import { PortalDocumentRequestUploadModal } from './PortalNotificationsViews';
import LanguageSwitcher from './LanguageSwitcher';
import { PortalCardVerificationModal } from './PortalCardVerificationModal';

interface ClientData {
  company_name: string;
  first_name: string;
  last_name: string;
  email: string;
  phone_number?: string;
  phone?: string;
  /** From login response; merged with GET /portal/status until status is authoritative. */
  offer?: PortalStatusOfferDetail | null;
}

interface ClientStatus {
  accept_legal_agreements: boolean;
  /** When false, user must verify phone (e.g. after mandatory password change). */
  phone_verified?: boolean;
  kyc_status: string;
  portal_access: boolean;
  can_trade: boolean;
  can_deposit: boolean;
  can_view_transactions: boolean;
  requires_kyc: boolean;
  kyc_provider_status: string;
  kyc_manual_status: string;
  kyc_message?: string;
  offer?: PortalStatusOfferDetail | null;
  offer_accepted?: boolean;
  leverage_accepted?: boolean;
  first_deposit_met?: boolean;
  min_first_deposit?: number;
}

/** Onboarding: questionnaire only after phone + (if required) Shufti provider approval. */
function portalAllowsQuestionnaireStep(portalStatus: ClientStatus | null): boolean {
  if (!portalStatus) return false;
  if (portalStatus.phone_verified === false) return false;
  if (portalStatus.requires_kyc && portalStatus.kyc_provider_status !== 'approved') return false;
  return true;
}

/** Legal step is after questionnaire: block popup while assessment still needs to be filled. */
function assessmentRequiresQuestionnaireFill(s: CheckStatusResponse): boolean {
  if (s.status === 'returned') return true;
  const qs = s.template?.questions;
  if ((s.required || s.canResubmit) && Array.isArray(qs) && qs.length > 0) return true;
  return false;
}

/** First blocking item that uses an in-app modal (merge order: blocking[] then action_center[]). */
function firstBlockingPortalModalNotification(
  items: PortalNotification[]
): PortalNotification | undefined {
  return items.find(
    (n) =>
      !!n.is_blocking &&
      (isDocumentRequestUploadNotification(n) ||
        isCardVerificationPortalNotification(n) ||
        isKycVerificationPortalNotification(n))
  );
}

const Layout: React.FC = () => {
  const { t, i18n } = useTranslation('layout');
  const [clientData, setClientData] = useState<ClientData | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [clientStatus, setClientStatus] = useState<ClientStatus | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);

  const { settings, loading: settingsLoading } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const { photoUrl: portalProfilePhotoUrl } = usePortalProfilePhoto();
  const [headerAvatarImgFailed, setHeaderAvatarImgFailed] = useState(false);

  useEffect(() => {
    setHeaderAvatarImgFailed(false);
  }, [portalProfilePhotoUrl]);

  // Assessment questionnaire states
  const [showQuestionnaire, setShowQuestionnaire] = useState(false);
  const [assessmentQuestions, setAssessmentQuestions] = useState<Question[]>([]);
  const [assessmentId, setAssessmentId] = useState<number | null>(null);
  const [assessmentStatus, setAssessmentStatus] = useState<CheckStatusResponse | null>(null);
  const [assessmentInitialPrefill, setAssessmentInitialPrefill] = useState<FormData | undefined>(undefined);
  const [returnReasonByQuestionKey, setReturnReasonByQuestionKey] = useState<Record<string, string>>({});
  /** When status is returned: question ids copied from prior assessment (non-returned) are read-only */
  const [readOnlyPrefilledQuestionIds, setReadOnlyPrefilledQuestionIds] = useState<string[]>([]);
  const hasInitializedRef = useRef(false);
  const [loginOfferSnapshot, setLoginOfferSnapshot] = useState<
    PortalStatusOfferDetail | null | undefined
  >(undefined);
  const [creatingTradingAccount, setCreatingTradingAccount] = useState(false);
  /** User closed the phone verification modal without verifying (session-only). */
  const [phoneVerificationDismissed, setPhoneVerificationDismissed] = useState(false);
  const [legalAgreementsDismissed, setLegalAgreementsDismissed] = useState(false);
  /** User closed the Shufti KYC prompt without verifying (session-only). */
  const [shuftiProVerificationDismissed, setShuftiProVerificationDismissed] =
    useState(false);

  const [portalNotifications, setPortalNotifications] = useState<{
    blocking: PortalNotification[];
    action_center: PortalNotification[];
    total_pending: number;
  } | null>(null);
  const [notificationActionBusyId, setNotificationActionBusyId] = useState<number | null>(null);
  const [notificationMarkAllBusy, setNotificationMarkAllBusy] = useState(false);
  const [documentRequestModal, setDocumentRequestModal] = useState<PortalNotification | null>(null);
  const [cardVerificationModal, setCardVerificationModal] = useState<PortalNotification | null>(null);
  const [kycVerificationPortalModal, setKycVerificationPortalModal] =
    useState<PortalNotification | null>(null);
  const recipientPendingShuftiAckRef = useRef<number | null>(null);
  const shuftiSessionForPortalNotificationRef = useRef<number | null>(null);

  const refreshPortalNotifications = useCallback(async () => {
    const data = await fetchPortalNotifications();
    if (data) {
      setPortalNotifications({
        blocking: data.blocking ?? [],
        action_center: data.action_center ?? [],
        total_pending: data.total_pending ?? 0,
      });
    } else {
      setPortalNotifications((prev) => prev ?? { blocking: [], action_center: [], total_pending: 0 });
    }
  }, []);

  const mergedPortalActionCenter = useMemo((): PortalNotification[] => {
    if (!portalNotifications) return [];
    const blocking = portalNotifications.blocking ?? [];
    const center = portalNotifications.action_center ?? [];
    const seen = new Set<number>();
    const out: PortalNotification[] = [];
    for (const n of [...blocking, ...center]) {
      if (seen.has(n.recipient_id)) continue;
      seen.add(n.recipient_id);
      out.push(n);
    }
    return out;
  }, [portalNotifications]);

  useEffect(() => {
    const first = firstBlockingPortalModalNotification(mergedPortalActionCenter);
    if (!first) return;

    const openRecipient =
      documentRequestModal?.recipient_id ??
      cardVerificationModal?.recipient_id ??
      kycVerificationPortalModal?.recipient_id ??
      null;

    if (openRecipient === first.recipient_id) return;

    setDocumentRequestModal(null);
    setCardVerificationModal(null);
    setKycVerificationPortalModal(null);

    if (isDocumentRequestUploadNotification(first)) {
      setDocumentRequestModal(first);
    } else if (isCardVerificationPortalNotification(first)) {
      setCardVerificationModal(first);
    } else {
      setKycVerificationPortalModal(first);
    }
  }, [
    mergedPortalActionCenter,
    documentRequestModal,
    cardVerificationModal,
    kycVerificationPortalModal,
  ]);

  const fetchClientStatus = useCallback(async (): Promise<ClientStatus | null> => {
    try {
      const response = await api.get(endpoints.portal.status());

      if (response.success) {
        const st = response.status as ClientStatus;
        const next: ClientStatus =
          st && response.offer != null && st.offer == null ? { ...st, offer: response.offer } : st;
        setClientStatus(next);
        return next;
      }
      console.error('Error fetching client status:', response.message);
      return null;
    } catch (err) {
      console.error('Error fetching client status:', err);
      return null;
    }
  }, []);

  const handlePortalNotificationAction = useCallback(
    async (n: PortalNotification) => {
      if (isDocumentRequestUploadNotification(n)) {
        setDocumentRequestModal(n);
        return;
      }
      if (isCardVerificationPortalNotification(n)) {
        setCardVerificationModal(n);
        return;
      }
      if (isKycVerificationPortalNotification(n)) {
        setKycVerificationPortalModal(n);
        return;
      }

      const payload = n.action_payload ?? {};
      const actionType = (n.action_type || 'none').toLowerCase();

      setNotificationActionBusyId(n.recipient_id);

      const finishRefresh = async () => {
        await refreshPortalNotifications();
        await fetchClientStatus();
      };

      try {
        if (actionType === 'upload') {
          const res = await acknowledgePortalNotification(n.recipient_id);
          if (res.ok === false) {
            if (res.expired) {
              await refreshPortalNotifications();
              return;
            }
            toast.error(res.message || 'Something went wrong.');
            await refreshPortalNotifications();
            return;
          }
          await finishRefresh();
          const sections = (payload.sections ?? []).join(',');
          navigate(
            sections
              ? `/documents?sections=${encodeURIComponent(sections)}`
              : '/documents'
          );
          return;
        }

        if (actionType === 'card_verify' || actionType === 'card_verification' || actionType === 'url') {
          const res = await acknowledgePortalNotification(n.recipient_id);
          if (res.ok === false) {
            if (res.expired) {
              await refreshPortalNotifications();
              return;
            }
            toast.error(res.message || 'Something went wrong.');
            await refreshPortalNotifications();
            return;
          }
          await finishRefresh();
          const target =
            res.data.redirect_url
              ? res.data.redirect_url
              : actionType === 'url'
                ? payload.url
                : payload.shufti_journey_url ?? payload.url;
          applyNotificationRedirect(target, navigate);
          return;
        }

        const res = await acknowledgePortalNotification(n.recipient_id);
        if (res.ok === false) {
          if (res.expired) {
            await refreshPortalNotifications();
            return;
          }
          toast.error(res.message || 'Something went wrong.');
          await refreshPortalNotifications();
          return;
        }
        await finishRefresh();
        if (res.data.redirect_url) {
          applyNotificationRedirect(res.data.redirect_url, navigate);
        }
      } finally {
        setNotificationActionBusyId(null);
      }
    },
    [fetchClientStatus, navigate, refreshPortalNotifications]
  );

  const handlePortalNotificationMarkAsRead = useCallback(
    async (n: PortalNotification) => {
      setNotificationActionBusyId(n.recipient_id);
      try {
        const res = await acknowledgePortalNotification(n.recipient_id);
        if (res.ok === false) {
          if (res.expired) {
            await refreshPortalNotifications();
            return;
          }
          toast.error(res.message || 'Could not mark as read.');
          await refreshPortalNotifications();
          return;
        }
        await refreshPortalNotifications();
        await fetchClientStatus();
      } finally {
        setNotificationActionBusyId(null);
      }
    },
    [fetchClientStatus, refreshPortalNotifications]
  );

  const handlePortalNotificationMarkAllRead = useCallback(async () => {
    const all = mergedPortalActionCenter;
    const list = all.filter(
      (n) =>
        !isDocumentRequestUploadNotification(n) &&
        !isCardVerificationPortalNotification(n) &&
        !isKycVerificationPortalNotification(n)
    );
    if (list.length === 0) {
      if (all.length > 0) {
        toast(
          'Complete document uploads, card verification, or KYC (Shufti) from each item, or dismiss them individually.'
        );
      }
      return;
    }
    setNotificationMarkAllBusy(true);
    try {
      for (const n of list) {
        const res = await acknowledgePortalNotification(n.recipient_id);
        if (res.ok === false && !res.expired) {
          toast.error(res.message || 'Could not mark all as read.');
          await refreshPortalNotifications();
          await fetchClientStatus();
          return;
        }
      }
      await refreshPortalNotifications();
      await fetchClientStatus();
    } finally {
      setNotificationMarkAllBusy(false);
    }
  }, [fetchClientStatus, mergedPortalActionCenter, refreshPortalNotifications]);

  const effectiveOffer = useMemo((): PortalStatusOfferDetail | null | undefined => {
    if (!clientStatus) {
      if (loginOfferSnapshot === undefined) return undefined;
      return loginOfferSnapshot ?? null;
    }
    if (clientStatus.offer === null) return null;
    if (clientStatus.offer) return clientStatus.offer;
    if (loginOfferSnapshot !== undefined) return loginOfferSnapshot ?? null;
    return undefined;
  }, [clientStatus, loginOfferSnapshot]);

  const offerGatesActive =
    !isInitializing &&
    !!clientStatus &&
    clientStatus.accept_legal_agreements !== false;

  const showFirstDepositBanner =
    offerGatesActive &&
    effectiveOffer != null &&
    effectiveOffer.first_deposit_required === true &&
    effectiveOffer.first_deposit_met === false;

  // const showCreateTradingAccountBar =
  //   offerGatesActive && portalOfferAllowsCreateTradingAccount(effectiveOffer);

  const showPhoneVerification =
    !isInitializing &&
    !!clientStatus &&
    clientStatus.phone_verified === false &&
    !!getClientId() &&
    !phoneVerificationDismissed &&
    !isForcePasswordChangePending();

  /** Legal agreements only after phone → Shufti (if required) → appropriateness questionnaire when applicable. */
  const showLegalAgreementsPopup =
    !!clientStatus &&
    clientStatus.accept_legal_agreements === false &&
    !legalAgreementsDismissed &&
    !isForcePasswordChangePending() &&
    portalAllowsQuestionnaireStep(clientStatus) &&
    !!assessmentStatus &&
    !assessmentRequiresQuestionnaireFill(assessmentStatus);

  const showShuftiProVerificationPopup =
    !kycVerificationPortalModal &&
    !isInitializing &&
    !!clientStatus &&
    clientStatus.requires_kyc &&
    clientStatus.phone_verified !== false &&
    clientStatus.kyc_provider_status !== 'approved' &&
    !shuftiProVerificationDismissed;

  useEffect(() => {
    if (!showFirstDepositBanner) return;
    const t = window.setInterval(() => {
      void fetchClientStatus();
    }, 60000);
    return () => window.clearInterval(t);
  }, [showFirstDepositBanner, fetchClientStatus]);

  useEffect(() => {
    if (clientStatus?.phone_verified === true) {
      setPhoneVerificationDismissed(false);
    }
  }, [clientStatus?.phone_verified]);

  useEffect(() => {
    if (clientStatus?.accept_legal_agreements === true) {
      setLegalAgreementsDismissed(false);
    }
  }, [clientStatus?.accept_legal_agreements]);

  useEffect(() => {
    if (clientStatus?.kyc_provider_status === 'approved') {
      setShuftiProVerificationDismissed(false);
    }
  }, [clientStatus?.kyc_provider_status]);

  const handleCreateTradingAccountFromLayout = useCallback(async () => {
    try {
      setCreatingTradingAccount(true);
      const result = await createPortalTradingAccount();
      if (result.success === false) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.message || 'Trading account created. Check your email for login credentials.'
      );
      await fetchClientStatus();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to create trading account');
    } finally {
      setCreatingTradingAccount(false);
    }
  }, [fetchClientStatus]);

  const initializeAssessment = async (portalStatus: ClientStatus | null) => {
    if (isForcePasswordChangePending()) {
      setShowQuestionnaire(false);
      navigate('/change-password', { replace: true });
      return;
    }
    const allowQuestionnaireUI = portalAllowsQuestionnaireStep(portalStatus);
    try {
      const statusResponse = await checkAssessmentStatus();
      setAssessmentStatus(statusResponse);

      const runQuestionnairePath = allowQuestionnaireUI;
      const notifyAssessmentOutcome = allowQuestionnaireUI;

      if (statusResponse.status === 'completed') {
        if (notifyAssessmentOutcome) {
          toast.success(
            'KYC Assessment already completed and under review by the compliance team, you will be notified once the review is completed via email',
            { duration: 10000 }
          );
        }
        setShowQuestionnaire(false);
        return;
      }

      if (statusResponse.status === 'declined') {
        if (notifyAssessmentOutcome) {
          toast.error('Your KYC assessment was rejected. Please contact support to resubmit.', {
            duration: 10000,
          });
        }
        setShowQuestionnaire(false);
        return;
      }

      if (statusResponse.status === 'pending') {
        if (notifyAssessmentOutcome) {
          toast(
            'Your KYC assessment is being reviewed by the compliance team. You will be notified once the review is complete.',
            {
              icon: 'ℹ️',
              style: {
                background: '#3b82f6',
                color: '#fff',
              },
            }
          );
        }
        setShowQuestionnaire(false);
        return;
      }

      if (statusResponse.status === 'limited') {
        if (notifyAssessmentOutcome) {
          const resubmitDate = statusResponse.resubmitDate
            ? new Date(statusResponse.resubmitDate).toLocaleDateString()
            : 'after the waiting period';
          toast(`Your KYC assessment has limited status. You may resubmit on ${resubmitDate}.`, {
            icon: '⚠️',
            style: {
              background: '#f59e0b',
              color: '#fff',
            },
          });
        }
        setShowQuestionnaire(false);
        return;
      }

      if (statusResponse.status === 'returned') {
        if (!runQuestionnairePath) {
          setShowQuestionnaire(false);
          return;
        }
        const returnMsg =
          statusResponse.message?.trim() ||
          'Some questions were returned for correction. Please review the highlighted items and update your answers.';
        toast(returnMsg, {
          icon: '⚠️',
          style: {
            background: '#f97316',
            color: '#fff',
          },
          duration: 10000,
        });

        if (!statusResponse.template?.questions?.length) {
          toast.error('No assessment template received from server');
          setReadOnlyPrefilledQuestionIds([]);
          setShowQuestionnaire(false);
          return;
        }

        const Questions = statusResponse.template.questions as unknown as Question[];
        setAssessmentQuestions(Questions);

        const meta: Record<string, string> = {};
        for (const r of statusResponse.returned_questions ?? []) {
          if (r.returned_question_key) {
            meta[r.returned_question_key] = r.return_reason ?? '';
          }
        }
        setReturnReasonByQuestionKey(meta);

        const startResponse = await startAssessment();
        setAssessmentId(startResponse.assessmentId);

        const excludeKeys = new Set(Object.keys(meta));
        let prefill: FormData = {};
        try {
          const assessmentsRes = await fetchClientAssessments();
          const prev = selectAssessmentForPrefill(
            assessmentsRes,
            statusResponse.previous_assessment_id,
            statusResponse.template.id
          );
          prefill = buildPrefillFromAssessmentAnswers(Questions, prev?.answers, excludeKeys);
          if (startResponse.existingAnswers && Object.keys(startResponse.existingAnswers).length > 0) {
            for (const [k, v] of Object.entries(startResponse.existingAnswers)) {
              const q = Questions.find((qq) => qq.id === k || qq.questionKey === k);
              if (q && !excludeKeys.has(q.questionKey ?? '') && typeof v === 'string') {
                prefill[q.id] = v;
              }
            }
          }
        } catch (e) {
          console.error('Failed to load previous assessment for prefill:', e);
        }
        setAssessmentInitialPrefill(prefill);
        setReadOnlyPrefilledQuestionIds([]);
        setShowQuestionnaire(true);
        return;
      }

      if (statusResponse.required || statusResponse.canResubmit) {
        if (!runQuestionnairePath) {
          setShowQuestionnaire(false);
          return;
        }
        setReturnReasonByQuestionKey({});
        setAssessmentInitialPrefill(undefined);
        setReadOnlyPrefilledQuestionIds([]);
        if (statusResponse.template && statusResponse.template.questions) {
          const Questions = statusResponse.template.questions;

          setAssessmentQuestions(Questions as unknown as Question[]);
          const startResponse = await startAssessment();
          setAssessmentId(startResponse.assessmentId);
          setShowQuestionnaire(true);
        } else {
          toast.error('No assessment template received from server');
        }
      } else {
        setShowQuestionnaire(false);
      }
      if (
        notifyAssessmentOutcome &&
        statusResponse.required === false &&
        statusResponse.message?.includes('No active assessment')
      ) {
        toast.error('No active assessment, Please contact support', { duration: 10000 });
      }
    } catch (error) {
      console.error('Failed to initialize assessment:', error);
      setShowQuestionnaire(false);
    }
  };

  const { startVerification: startShuftiProVerification, loading: shuftiProLoading } =
    useShuftiProVerification({
      onVerificationSessionStarted: () => {
        const pending = recipientPendingShuftiAckRef.current;
        if (pending != null) {
          shuftiSessionForPortalNotificationRef.current = pending;
          recipientPendingShuftiAckRef.current = null;
        }
      },
      onVerificationSessionAborted: () => {
        recipientPendingShuftiAckRef.current = null;
      },
      onVerificationComplete: async () => {
        const st = await fetchClientStatus();
        await refreshPortalNotifications();
        await initializeAssessment(st);
        const rid = shuftiSessionForPortalNotificationRef.current;
        if (rid == null) return;
        shuftiSessionForPortalNotificationRef.current = null;
        const res = await acknowledgePortalNotification(rid);
        await refreshPortalNotifications();
        await fetchClientStatus();
        setCardVerificationModal(null);
        setKycVerificationPortalModal(null);
        if (res.ok === false) {
          if (!res.expired) {
            toast.error(res.message || 'Could not clear this verification request.');
          }
        } else {
          toast.success('Verification session finished.');
          if (res.data.redirect_url) {
            applyNotificationRedirect(res.data.redirect_url, navigate);
          }
        }
      },
    });

  useEffect(() => {
    setIsNavigating(true);
    const timer = setTimeout(() => {
      setIsNavigating(false);
    }, 100);
    
    return () => clearTimeout(timer);
  }, [location.pathname]);

  useEffect(() => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;
    
    const initializeClientData = async () => {
      const token = localStorage.getItem('client_token');
      if (!token) {
        navigate('/login');
        return;
      }

      if (isForcePasswordChangePending()) {
        navigate('/change-password', { replace: true });
        return;
      }

      const storedClientData = localStorage.getItem('client_data');
      if (storedClientData) {
        try {
          const parsed = JSON.parse(storedClientData) as ClientData;
          setClientData(parsed);
          if ('offer' in parsed) {
            setLoginOfferSnapshot(parsed.offer);
          }
        } catch (e) {
          console.error('Error parsing stored client data:', e);
        }
      }

      const [portalSt, notifPayload] = await Promise.all([
        fetchClientStatus(),
        fetchPortalNotifications(),
      ]);
      if (notifPayload) {
        setPortalNotifications({
          blocking: notifPayload.blocking ?? [],
          action_center: notifPayload.action_center ?? [],
          total_pending: notifPayload.total_pending ?? 0,
        });
      } else {
        setPortalNotifications({ blocking: [], action_center: [], total_pending: 0 });
      }
      await initializeAssessment(portalSt);
      setIsInitializing(false);
    };

    initializeClientData();
  }, []);

  // Keep forced password change ahead of any in-layout flows (e.g. appropriateness questionnaire).
  useEffect(() => {
    if (isInitializing) return;
    if (!localStorage.getItem('client_token')) return;
    if (!isForcePasswordChangePending()) return;
    navigate('/change-password', { replace: true });
  }, [location.pathname, isInitializing, navigate]);

  const notificationsBackendBase = settings?.general?.backendUrl?.trim() || '';

  useEffect(() => {
    if (isInitializing) return;
    if (!localStorage.getItem('client_token')) return;
    const p = location.pathname.replace(/\/$/, '') || '/';
    if (p === '/' || p === '/dashboard') {
      void refreshPortalNotifications();
    }
  }, [location.pathname, isInitializing, refreshPortalNotifications]);

  const getClientInitials = () => {
    const firstInitial = clientData?.first_name?.charAt(0)?.toUpperCase() || '';
    const lastInitial = clientData?.last_name?.charAt(0)?.toUpperCase() || '';
    return firstInitial && lastInitial ? firstInitial + lastInitial : 'U';
  };

  // When company name is available, show its initial and name in header; otherwise client initials and client name
  const effectiveCompanyName = (clientData?.company_name || clientData?.first_name + ' ' + clientData?.last_name || '').trim();
  const getHeaderDisplayInitial = () =>
    effectiveCompanyName ? effectiveCompanyName.charAt(0).toUpperCase() : getClientInitials();

  const handleLogout = async () => {
    console.log('🔐 Logging out user...');
    await api.clearAuth();
    navigate('/login');
  };

  const inactivityState = useInactivityTimeout({
    
    onTimeout: handleLogout,
    onWarning: () => {
      console.log('⚠️ Showing inactivity warning modal');
    },
    onActivity: () => {
      console.log('✅ User activity detected - session extended');
    },
  });

  const handleContinueSession = () => {
    inactivityState.resetTimer();
  };

  // Helper function to check if a navigation item should be disabled
  const isNavItemRestricted = (navItem: string): boolean => {
    // Restrict all nav items until legal agreements are accepted
    if (clientStatus && clientStatus.accept_legal_agreements === false) return true;
    // Check if appropriateness status is approved or waived
    const appropriatenessApproved = assessmentStatus?.status === 'approved' || assessmentStatus?.status === 'waived'; 
    if (!appropriatenessApproved) return true;
    
    if (!clientStatus || !clientStatus.requires_kyc) return false;
    
    switch (navItem) {
      case 'trading':
        return !clientStatus.can_trade;
      case 'transactions':
        return !clientStatus.can_view_transactions;
      case 'transfers':
        return !clientStatus.can_trade;
      case 'deposits':
        return !clientStatus.can_deposit;
      default:
        return false;
    }
  };

  // Get display name from stored client data (used when no company name)
  const getClientDisplayName = (): string => {
    if (clientData) {
      return `${clientData.first_name} ${clientData.last_name}`;
    }
    return t('navbar.loadingName');
  };

  // Header display name: company name when available, otherwise client name
  const headerDisplayName = effectiveCompanyName || getClientDisplayName();

  // Show full-page loading spinner ONLY during initial setup
  if (isInitializing) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh' }}>
        <div className="text-center">
          <div className="spinner-border text-primary mb-3" role="status">
            <span className="visually-hidden">{t('loading.aria')}</span>
          </div>
          <p className="text-muted">{t('loading.initializing')}</p>
        </div>
      </div>
    );
  }

  // Content loading component
  const ContentLoader = () => (
    <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
      <div className="text-center">
        <div className="spinner-border text-primary mb-3" role="status">
          <span className="visually-hidden">{t('loading.aria')}</span>
        </div>
        <p className="text-muted">{t('loading.content')}</p>
      </div>
    </div>
  );

  return (
    <>
      <Toaster
        position={i18n.dir() === 'rtl' ? 'top-left' : 'top-right'}
        containerStyle={{ zIndex: 9999999 }}
        toastOptions={{
          duration: 4000,
          style: {
            background: '#363636',
            color: '#fff',
          },
          success: {
            duration: 3000,
            iconTheme: {
              primary: '#4ade80',
              secondary: '#fff',
            },
          },
          error: {
            duration: 4000,
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fff',
            },
          },
        }}
      />
      <div className="d-flex" style={{ backgroundColor: '#ffffff' }}>
        <Sidebar
          companyName={clientData?.company_name}
        clientAppropriatenessStatus={assessmentStatus?.status || 'pending'}    
          clientStatus={clientStatus}
          isNavItemRestricted={isNavItemRestricted}
          notifications={
            portalNotifications && notificationsBackendBase
              ? {
                  actionCenter: mergedPortalActionCenter,
                  totalPending: portalNotifications.total_pending,
                  backendBaseUrl: notificationsBackendBase,
                  busyId: notificationActionBusyId,
                  markAllBusy: notificationMarkAllBusy,
                  onItemAction: handlePortalNotificationAction,
                  onMarkAsRead: handlePortalNotificationMarkAsRead,
                  onMarkAllRead: handlePortalNotificationMarkAllRead,
                }
              : null
          }
          clientName={getClientDisplayName()}
          clientFirstName={clientData?.first_name}
          clientLastName={clientData?.last_name}
          profilePhotoUrl={portalProfilePhotoUrl}
          onLogout={handleLogout}
        />

        {/* Main Content */}
        <main className="flex-grow-1" style={{ height: '100vh', overflow: 'auto', backgroundColor: '#f8f9fa' }}>
          {/* Top Navigation */}
          <nav className="navbar navbar-expand-lg navbar-light bg-white shadow-sm" style={{ borderBottom: '2px solid #e9ecef', minHeight: '60px' }}>
            <div className="container-fluid d-flex align-items-center" style={{ padding: '0.54rem 1.5rem' }}>
              <div className="navbar-brand mb-0 d-flex align-items-center" style={{ lineHeight: 'normal', height: '100%' }}>
                <span className="fw-bold d-flex align-items-center" style={{ fontSize: '1.25rem', color: '#495057', height: '100%' }}>
                  {settingsLoading
                    ? t('navbar.loadingSettings')
                    : t('navbar.portalTitle', {
                        company: settings?.general?.companyName || 'River Prime',
                      })}
                </span>
              </div>
              <div className="navbar-nav ms-auto d-flex flex-row align-items-center gap-2" style={{ height: '100%' }}>
                <LanguageSwitcher />
                <div className="nav-item dropdown">
                  <a
                    className="nav-link dropdown-toggle d-flex align-items-center"
                    href="#"
                    role="button"
                    data-bs-toggle="dropdown"
                    style={{ 
                      padding: '8px 16px', 
                      borderRadius: '8px',
                      transition: 'background-color 0.2s',
                      fontWeight: '500'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8f9fa'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    <div className="d-flex align-items-center">
                      <div
                        className="bg-primary text-white rounded-circle d-flex align-items-center justify-content-center me-2 overflow-hidden flex-shrink-0"
                        style={{ width: '32px', height: '32px', fontSize: '0.875rem', fontWeight: '600' }}
                      >
                        {portalProfilePhotoUrl && !headerAvatarImgFailed ? (
                          <img
                            src={portalProfilePhotoUrl}
                            alt=""
                            className="w-100 h-100"
                            style={{ objectFit: 'cover' }}
                            onError={() => setHeaderAvatarImgFailed(true)}
                          />
                        ) : (
                          getHeaderDisplayInitial()
                        )}
                      </div>
                      <span>{headerDisplayName}</span>
                    </div>
                  </a>
                  <ul className="dropdown-menu dropdown-menu-end shadow-sm" style={{ borderRadius: '8px', border: '1px solid #e9ecef', minWidth: '200px' }}>
                    <li>
                      <a className="dropdown-item" href="/profile" style={{ padding: '10px 16px', borderRadius: '4px', margin: '4px' }}>
                        <i className="fas fa-user me-2 text-primary" aria-hidden="true"></i>
                        {t('navbar.profile')}
                      </a>
                    </li>
                    {/* <li>
                      <a className="dropdown-item" href="#" style={{ padding: '10px 16px', borderRadius: '4px', margin: '4px' }}>
                        <i className="fas fa-cog me-2 text-primary"></i>
                        Settings
                      </a>
                    </li> */}
                    <li><hr className="dropdown-divider" style={{ margin: '8px 0' }} /></li>
                    <li>
                      <button 
                        className="dropdown-item text-danger" 
                        onClick={handleLogout}
                        type="button"
                        style={{ padding: '10px 16px', borderRadius: '4px', margin: '4px' }}
                      >
                        <i className="fas fa-sign-out-alt me-2" aria-hidden="true"></i>
                        {t('navbar.logout')}
                      </button>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </nav>

          {/* TradingView Ticker */}
          <TradingViewErrorBoundary componentName="Market Ticker">
            <TradingViewTicker />
          </TradingViewErrorBoundary>

          {/* Page Content */}
          <div className="container-fluid p-4" style={{ backgroundColor: '#f8f9fa' }}>
            {clientStatus && clientStatus.kyc_manual_status && clientStatus.kyc_manual_status !== 'approved' && (
              (() => {
                const status = clientStatus.kyc_manual_status;
                let alertType = 'alert-warning';
                let iconClass = 'fas fa-exclamation-triangle text-warning';
                let bgClass = 'bg-warning bg-opacity-25';
                let heading = '';
                let message = '';

                switch (status) {
                  case 'pending':
                    alertType = 'alert-warning';
                    iconClass = 'fas fa-clock text-warning';
                    bgClass = 'bg-warning bg-opacity-25';
                    heading = t('kyc.pendingHeading');
                    message = t('kyc.pendingMessage');
                    break;
                  case 'rejected':
                    alertType = 'alert-danger';
                    iconClass = 'fas fa-times-circle text-danger';
                    bgClass = 'bg-danger bg-opacity-25';
                    heading = t('kyc.rejectedHeading');
                    message = t('kyc.rejectedMessage');
                    break;
                  default:
                    alertType = 'alert-warning';
                    iconClass = 'fas fa-exclamation-triangle text-warning';
                    bgClass = 'bg-warning bg-opacity-25';
                    heading = t('kyc.defaultHeading');
                    message = t('kyc.defaultMessage');
                }

                return (
                  <div className={`alert ${alertType} d-flex align-items-center mb-4 shadow-sm border-0`} role="alert" style={{ borderRadius: '12px', padding: '1.25rem 1.5rem' }}>
                    <div className="flex-shrink-0 me-3">
                      <div className={`${bgClass} rounded-circle d-flex align-items-center justify-content-center`} style={{ width: '48px', height: '48px' }}>
                        <i className={iconClass} style={{ fontSize: '1.5rem' }} aria-hidden="true"></i>
                      </div>
                    </div>
                    <div className="flex-grow-1">
                      <h6 className="alert-heading fw-bold mb-1">{heading}</h6>
                      <p className="mb-0" style={{ fontSize: '0.9rem' }}>
                        {message}
                      </p>
                    </div>
                  </div>
                );
              })()
            )}
            {showFirstDepositBanner && effectiveOffer && (
              <div
                className="alert alert-primary d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 shadow-sm border-0"
                role="status"
                style={{ borderRadius: '12px', padding: '1rem 1.25rem' }}
              >
                <div className="d-flex align-items-start gap-3">
                  <div
                    className="bg-primary bg-opacity-25 rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="fas fa-piggy-bank text-primary" style={{ fontSize: '1.25rem' }} />
                  </div>
                  <div>
                    <h6 className="alert-heading fw-bold mb-1">{t('firstDeposit.heading')}</h6>
                    <p className="mb-0" style={{ fontSize: '0.9rem' }}>
                      {t('firstDeposit.fundPrefix')}{' '}
                      <strong>
                        {effectiveOffer.min_first_deposit != null
                          ? new Intl.NumberFormat(i18n.language, {
                              style: 'currency',
                              currency: 'USD',
                            }).format(Number(effectiveOffer.min_first_deposit))
                          : t('firstDeposit.minimum')}
                      </strong>{' '}
                      {t('firstDeposit.fundSuffix')}
                    </p>
                    <a href="/deposits" className="btn btn-sm btn-primary mt-2">
                      <i className="fas fa-arrow-right me-1" aria-hidden="true" />
                      {t('firstDeposit.cta')}
                    </a>
                  </div>
                </div>
                <small className="text-muted">{t('firstDeposit.autoCheck')}</small>
              </div>
            )}
            {/* {showCreateTradingAccountBar && (
              <div
                className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 p-4 shadow-sm border-0 text-white"
                style={{
                  borderRadius: '16px',
                  background: 'linear-gradient(135deg, #5b8def 0%, #3d7aed 100%)',
                }}
              >
                <div className="d-flex align-items-center gap-3">
                  <span
                    className="rounded-circle d-flex align-items-center justify-content-center bg-white bg-opacity-25 flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="fas fa-chart-line" style={{ fontSize: '1.2rem' }} />
                  </span>
                  <div>
                    <div className="fw-bold" style={{ fontSize: '1.05rem' }}>
                      Create your MT5 trading account
                    </div>
                    <div className="small opacity-90">
                      Your offer and deposit requirements are satisfied. Credentials will be emailed
                      to you.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-light fw-semibold px-4 py-2 d-inline-flex align-items-center gap-2"
                  style={{ borderRadius: '12px', color: '#2563eb' }}
                  disabled={creatingTradingAccount}
                  onClick={() => void handleCreateTradingAccountFromLayout()}
                >
                  {creatingTradingAccount ? (
                    <>
                      <span
                        className="spinner-border spinner-border-sm"
                        role="status"
                        aria-hidden
                      />
                      Creating…
                    </>
                  ) : (
                    <>
                      <span
                        className="d-inline-flex align-items-center justify-content-center rounded-circle border border-2 border-primary text-primary"
                        style={{ width: '22px', height: '22px', fontSize: '12px' }}
                      >
                        +
                      </span>
                      Create MT5 trading account
                    </>
                  )}
                </button>
              </div>
            )} */}
            {/* Content area with loading state */}
            <Suspense fallback={<ContentLoader />}>
              {settingsLoading || isNavigating ? <ContentLoader /> : <Outlet />}
            </Suspense>
          </div>
        </main>
      </div>

{showQuestionnaire &&
  assessmentQuestions.length > 0 &&
  assessmentId &&
  !isForcePasswordChangePending() &&
  clientStatus &&
  portalAllowsQuestionnaireStep(clientStatus) &&
  ReactDOM.createPortal(
    <QuestionaireFirstLogin
      key={assessmentId}
      questions={assessmentQuestions}
      assessmentId={assessmentId}
      initialFormPrefill={assessmentInitialPrefill}
      returnReasonByQuestionKey={returnReasonByQuestionKey}
      readOnlyPrefilledQuestionIds={readOnlyPrefilledQuestionIds}
      returnResubmitVisibleKeys={
        Object.keys(returnReasonByQuestionKey).length > 0
          ? Object.keys(returnReasonByQuestionKey)
          : undefined
      }
      onClose={() => {
        setShowQuestionnaire(false);
        void (async () => {
          const st = await fetchClientStatus();
          await refreshPortalNotifications();
          await initializeAssessment(st);
        })();
      }}
    />,
    document.body
  )
}

      {/* Legal Agreements Popup - show when user has not accepted */}
      <LegalAgreementsPopup
        open={showLegalAgreementsPopup}
        onConfirm={async () => {
          await fetchClientStatus();
          await refreshPortalNotifications();
        }}
        onClose={() => setLegalAgreementsDismissed(true)}
      />

      <PhoneVerificationPopup
        open={showPhoneVerification}
        clientId={getClientId()}
        phoneDisplay={clientData?.phone_number?.trim() || clientData?.phone?.trim()}
        onVerified={async () => {
          const st = await fetchClientStatus();
          await refreshPortalNotifications();
          await initializeAssessment(st);
        }}
        onClose={() => setPhoneVerificationDismissed(true)}
        onPhoneUpdated={(phone) => {
          setClientData((prev) => (prev ? { ...prev, phone_number: phone } : null));
        }}
      />

      <ShuftiProVerificationPopup
        open={showShuftiProVerificationPopup}
        kycMessage={clientStatus?.kyc_message}
        onStartVerification={() => void startShuftiProVerification()}
        loading={shuftiProLoading}
        onClose={() => setShuftiProVerificationDismissed(true)}
      />

      <ShuftiProVerificationPopup
        open={!!kycVerificationPortalModal}
        title={kycVerificationPortalModal?.title?.trim() || undefined}
        kycMessage={
          kycVerificationPortalModal?.message?.trim() ||
          clientStatus?.kyc_message ||
          undefined
        }
        onStartVerification={() => {
          if (!kycVerificationPortalModal) return;
          recipientPendingShuftiAckRef.current = kycVerificationPortalModal.recipient_id;
          void startShuftiProVerification();
        }}
        loading={shuftiProLoading}
        onClose={() => setKycVerificationPortalModal(null)}
        overlayZIndexClass="z-[10060]"
      />

      <PortalCardVerificationModal
        notification={cardVerificationModal}
        onClose={() => setCardVerificationModal(null)}
        onCompleted={async () => {
          await refreshPortalNotifications();
          await fetchClientStatus();
        }}
        accountBillingDefaults={
          clientData
            ? {
                email: clientData.email?.trim() || undefined,
                phone:
                  clientData.phone_number?.trim() ||
                  clientData.phone?.trim() ||
                  undefined,
              }
            : undefined
        }
      />

      {/* Inactivity Warning Modal */}
      <InactivityWarningModal
        show={inactivityState.showWarning}
        secondsRemaining={inactivityState.secondsRemaining}
        onContinue={handleContinueSession}
        onLogout={handleLogout}
      />

      <PortalDocumentRequestUploadModal
        notification={documentRequestModal}
        onClose={() => setDocumentRequestModal(null)}
        onCompleted={async () => {
          await refreshPortalNotifications();
          await fetchClientStatus();
        }}
      />

    </>
  );
};

export default Layout;