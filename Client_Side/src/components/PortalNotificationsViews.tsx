import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import ReactDOM from 'react-dom';
import toast from 'react-hot-toast';
import type {
  PortalNotification,
  PortalNotificationActionPayload,
} from '../utils/clientPortalNotificationsApi';
import {
  acknowledgePortalNotification,
  resolvePortalAssetUrl,
} from '../utils/clientPortalNotificationsApi';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { api } from '../api';
import {
  PORTAL_DOCUMENT_UPLOAD_ENDPOINT,
  PORTAL_MAX_DOCUMENT_FILE_SIZE,
  PORTAL_ALLOWED_DOCUMENT_FILE_TYPES,
  catalogEntriesForNotificationSections,
  type PortalDocumentCatalogEntry,
} from './Documents';

function kycExpiryUrgencyStyle(
  payload: PortalNotificationActionPayload,
  t: TFunction<'portal'>
): {
  barColor: string;
  chipBg: string;
  chipColor: string;
  chipText: string;
} {
  const expired = payload.is_expired === true || (typeof payload.days_left === 'number' && payload.days_left < 0);
  if (expired) {
    return {
      barColor: '#dc2626',
      chipBg: '#dc2626',
      chipColor: '#fff',
      chipText: t('notifications.kycChip.expired'),
    };
  }
  const d = payload.days_left;
  const daysLeftChip = (n: number) =>
    n === 1 ? t('notifications.kycChip.oneDayLeft') : t('notifications.kycChip.daysLeft', { count: n });
  if (typeof d === 'number') {
    if (d <= 7) {
      return {
        barColor: '#d97706',
        chipBg: '#f59e0b',
        chipColor: '#1f2937',
        chipText: d === 0 ? t('notifications.kycChip.dueToday') : daysLeftChip(d),
      };
    }
    if (d <= 30) {
      return {
        barColor: '#ca8a04',
        chipBg: '#facc15',
        chipColor: '#1f2937',
        chipText: daysLeftChip(d),
      };
    }
  }
  return {
    barColor: '#6b7280',
    chipBg: '#6b7280',
    chipColor: '#fff',
    chipText: typeof d === 'number' ? daysLeftChip(d) : t('notifications.kycChip.reminder'),
  };
}

function TwSpinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-solid border-current border-r-transparent opacity-80 ${className}`}
      role="status"
      aria-hidden
    />
  );
}

const HAS_TZ_SUFFIX = /[zZ]$|[+-]\d{2}:?\d{2}$/;

/** Show `created_at` in the visitor's local timezone. Naive ISO strings (no Z/offset) are treated as UTC. */
function formatPortalNotificationLocalTime(createdAt: string): string {
  const raw = createdAt.trim();
  if (!raw) return '';
  let normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  if (!HAS_TZ_SUFFIX.test(normalized)) {
    normalized += 'Z';
  }
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) {
    return raw;
  }
  return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
}

function notificationBodyText(n: PortalNotification, t: TFunction<'portal'>): string {
  const m = n.message?.trim();
  if (m) return m;
  const p = n.action_payload || {};
  if (n.type === 'kyc_expiry') {
    const parts: string[] = [];
    if (p.doc_label) parts.push(p.doc_label);
    if (p.expiry_date) parts.push(t('notifications.bodyFallback.expires', { date: p.expiry_date }));
    if (typeof p.days_left === 'number') {
      parts.push(
        p.days_left < 0
          ? t('notifications.bodyFallback.documentExpired')
          : p.days_left === 1
            ? t('notifications.bodyFallback.oneDayRemaining')
            : t('notifications.bodyFallback.daysRemaining', { count: p.days_left })
      );
    }
    return parts.join(' · ') || t('notifications.bodyFallback.defaultExpiry');
  }
  return '';
}

export interface PortalSidebarNotificationsProps {
  actionCenter: PortalNotification[];
  /** API v1.1: badge count on the bell */
  totalPending: number;
  backendBaseUrl: string;
  busyId: number | null;
  /** True while acknowledging every item (mark all as read). */
  markAllBusy?: boolean;
  onItemAction: (n: PortalNotification) => Promise<void>;
  /** Acknowledge only — removes from list without navigating (e.g. upload / URL flows). */
  onMarkAsRead?: (n: PortalNotification) => Promise<void>;
  onMarkAllRead?: () => Promise<void>;
  /** When true (e.g. blocking modal open), panel cannot open */
  panelBlocked?: boolean;
  /** Collapsed sidebar: compact bell only */
  compact?: boolean;
}

export const PortalSidebarNotifications: React.FC<PortalSidebarNotificationsProps> = ({
  actionCenter,
  totalPending,
  backendBaseUrl,
  busyId,
  markAllBusy = false,
  onItemAction,
  onMarkAsRead,
  onMarkAllRead,
  panelBlocked = false,
  compact = false,
}) => {
  const { t } = useTranslation('portal');
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({});
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const updatePanelPosition = () => {
    const btn = btnRef.current;
    const panelEl = panelRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const panelW = Math.min(360, window.innerWidth - 16);
    const gap = 10;
    let left = r.right + gap;
    if (left + panelW > window.innerWidth - 8) {
      left = r.left - panelW - gap;
    }
    if (left < 8) left = 8;

    const maxH = Math.min(420, window.innerHeight - 16);
    const measuredH = panelEl
      ? Math.min(Math.ceil(panelEl.getBoundingClientRect().height) || panelEl.scrollHeight, maxH)
      : maxH;
    const panelH = Math.max(Math.min(measuredH, maxH), 120);

    const bellMidY = r.top + r.height / 2;
    let top = bellMidY - panelH / 2;
    if (top < 8) top = 8;
    if (top + panelH > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - 8 - panelH);
    }

    setPanelStyle({
      position: 'fixed',
      left,
      top,
      width: panelW,
      maxHeight: maxH,
      zIndex: 10050,
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePanelPosition();
    const id = window.requestAnimationFrame(() => updatePanelPosition());
    const onWin = () => updatePanelPosition();
    window.addEventListener('resize', onWin);
    window.addEventListener('scroll', onWin, true);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener('resize', onWin);
      window.removeEventListener('scroll', onWin, true);
    };
  }, [open, actionCenter.length, totalPending]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [open]);

  const badgeCount = totalPending;

  const toggleOpen = () => {
    if (panelBlocked) return;
    setOpen((v) => !v);
  };

  const bellButton = (
    <button
      type="button"
      ref={btnRef}
      className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200/60 bg-gradient-to-br from-blue-500/10 to-purple-600/10 text-[length:var(--sidebar-icon-size)] text-[var(--sidebar-text-secondary)] shadow-[var(--sidebar-shadow-sm)] transition-all duration-300 ease-out motion-reduce:transition-none hover:-translate-y-0.5 hover:border-blue-500/30 hover:bg-gradient-to-br hover:from-blue-500/15 hover:to-purple-600/15 hover:text-blue-600 hover:shadow-[var(--sidebar-shadow-md)] active:translate-y-0 active:shadow-[var(--sidebar-shadow-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      disabled={panelBlocked}
      title={panelBlocked ? t('notifications.actionCenter.bellTitleBlocked') : t('notifications.actionCenter.bellTitle')}
      onClick={toggleOpen}
      aria-label={t('notifications.actionCenter.bellAria')}
      aria-expanded={open}
    >
      <i className="far fa-bell" />
      {badgeCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-red-600 text-[8px] font-bold text-white shadow-sm motion-reduce:animate-none animate-pulse">
          {badgeCount > 99 ? '99+' : badgeCount.toString()}
        </span>
      )}
    </button>
  );

  const itemListBusy = markAllBusy || busyId !== null;

  const panel = open && !panelBlocked && (
    <div
      ref={panelRef}
      className="rounded-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-200/50"
      style={panelStyle}
      role="dialog"
      aria-label={t('notifications.actionCenter.ariaDialog')}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
        <div className="mb-0 text-xs font-semibold text-slate-500">
          {t('notifications.actionCenter.title')}
          {totalPending > 0 && (
            <span className="ms-1 font-normal text-slate-600">
              {t('notifications.actionCenter.pending', { count: totalPending })}
            </span>
          )}
        </div>
        {actionCenter.length > 0 && onMarkAllRead ? (
          <button
            type="button"
            className="whitespace-nowrap p-0 border-0 text-xs text-slate-700 bg-transparent
             font-semibold hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={itemListBusy}
            onClick={() => void onMarkAllRead()}
          >
            {markAllBusy ? (
              <span className="inline-flex items-center gap-1">
                <TwSpinner className="size-3" />
                {t('notifications.actionCenter.markAllWorking')}
              </span>
            ) : (
              t('notifications.actionCenter.markAllRead')
            )}
          </button>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
      {actionCenter.length === 0 ? (
        <div className="px-3 py-4 text-center text-xs text-slate-500">
          {t('notifications.actionCenter.empty')}
        </div>
      ) : (
        actionCenter.map((n) => {
          const payload = n.action_payload || {};
          const docPaths =
            payload.doc_urls && payload.doc_urls.length > 0
              ? payload.doc_urls
              : payload.doc_url
                ? [payload.doc_url]
                : [];
          const doc0 = docPaths[0] ? resolvePortalAssetUrl(backendBaseUrl, docPaths[0]) : '';
          const itemBusy = busyId === n.recipient_id;
          const actionTypeLc = (n.action_type || 'none').toLowerCase();
          /** Backend may set requires_acknowledgment: false while still expecting upload/verify flows. */
          const canAct =
            n.requires_acknowledgment !== false ||
            actionTypeLc === 'upload' ||
            actionTypeLc === 'card_verify' ||
            actionTypeLc === 'card_verification' ||
            actionTypeLc === 'kyc_verification' ||
            actionTypeLc === 'url';
          const body = notificationBodyText(n, t);
          const kyc = n.type === 'kyc_expiry' ? kycExpiryUrgencyStyle(payload, t) : null;

          return (
            <div
              key={n.recipient_id}
              className="border-b border-slate-100 px-2 py-1 last:border-b-0"
              style={
                kyc
                  ? { borderLeft: `4px solid ${kyc.barColor}` }
                  : { borderLeft: '4px solid transparent' }
              }
            >
              <div className="mb-0 flex items-start justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                {kyc && (
                  <span
                    className="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: kyc.chipBg,
                      color: kyc.chipColor,
                    }}
                  >
                    {kyc.chipText}
                  </span>
                )}
              </div>
              {body ? (
                <div className="mb-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{body}</div>
              ) : null}
              {n.type === 'legal_update' && doc0 && (
                <a
                  href={doc0}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mb-0 inline-block text-xs font-medium text-green-600 hover:text-green-800 hover:underline"
                >
                  {t('notifications.actionCenter.viewDocument')}
                </a>
              )}
              {(canAct || onMarkAsRead) && (
                <div className="mb-0 flex flex-wrap items-center gap-2">
                  {canAct ? (
                    <button
                      type="button"
                      className="inline-flex items-center border-0 gap-1.5 rounded-lg bg-green-600 px-2 py-0.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={itemBusy || markAllBusy}
                      onClick={() => void onItemAction(n)}
                    >
                      {itemBusy && <TwSpinner className="border-white/80 border-r-transparent" />}
                      {n.action_label?.trim() || t('notifications.actionCenter.openFallback')}
                    </button>
                  ) : null}
                  {onMarkAsRead ? (
                    <button
                      type="button"
                      className="inline-flex items-center border-0 gap-1.5 rounded-lg bg-white px-2 py-0.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={itemBusy || markAllBusy}
                      title={t('notifications.actionCenter.markAsReadTitle')}
                      onClick={() => void onMarkAsRead(n)}
                    >
                      {itemBusy ? (
                        <TwSpinner />
                      ) : (
                        <i className="fas fa-check text-xs" aria-hidden />
                      )}
                      {t('notifications.actionCenter.markAsRead')}
                    </button>
                  ) : null}
                </div>
              )}
              {n.created_at ? (
                <div className="pt-1 text-[0.65rem] text-slate-400">
                  {formatPortalNotificationLocalTime(n.created_at)}
                </div>
              ) : null}
            </div>
          );
        })
      )}
      </div>
    </div>
  );

  return (
    <>
      {compact ? (
        <div className="mb-2 flex w-full justify-center">{bellButton}</div>
      ) : (
        <div className="mb-2 flex items-center">{bellButton}</div>
      )}
      {typeof document !== 'undefined' && panel ? ReactDOM.createPortal(panel, document.body) : null}
    </>
  );
};

export interface PortalDocumentRequestUploadModalProps {
  notification: PortalNotification | null;
  onClose: () => void;
  /** Refresh notifications / status after successful upload + acknowledge. */
  onCompleted: () => Promise<void>;
}

export const PortalDocumentRequestUploadModal: React.FC<PortalDocumentRequestUploadModalProps> = ({
  notification,
  onClose,
  onCompleted,
}) => {
  const { t, i18n } = useTranslation('documents');
  const isRtl = i18n.dir() === 'rtl';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [documentType, setDocumentType] = useState('');
  const [documentTypeLabel, setDocumentTypeLabel] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [working, setWorking] = useState(false);

  const formatFs = (bytes: number) => {
    if (bytes === 0) return `0 ${t('fileSize.bytes')}`;
    const units = [t('fileSize.bytes'), t('fileSize.kb'), t('fileSize.mb'), t('fileSize.gb')];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const idx = Math.min(i, units.length - 1);
    return `${Math.round((bytes / Math.pow(1024, idx)) * 100) / 100} ${units[idx]}`;
  };

  useEffect(() => {
    if (!notification) return;
    setStep(1);
    setDocumentType('');
    setDocumentTypeLabel('');
    setSelectedFile(null);
    setWorking(false);
  }, [notification?.recipient_id]);

  if (!notification) return null;

  const catalog = catalogEntriesForNotificationSections(notification.action_payload?.sections);
  const intro = notification.message?.trim() || t('uploadModal.step1Intro');

  const selectType = (item: PortalDocumentCatalogEntry) => {
    setDocumentType(item.name);
    setDocumentTypeLabel(item.label ?? item.name);
    setStep(2);
  };

  const onFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > PORTAL_MAX_DOCUMENT_FILE_SIZE) {
      toast.error(t('alerts.fileTooLarge'));
      return;
    }
    if (!PORTAL_ALLOWED_DOCUMENT_FILE_TYPES.includes(file.type)) {
      toast.error(t('alerts.invalidType'));
      return;
    }
    setSelectedFile(file);
    setStep(3);
  };

  const runUploadThenAcknowledge = async () => {
    if (!selectedFile || !documentType) return;
    setWorking(true);
    try {
      const formData = new FormData();
      formData.append('document', selectedFile);
      formData.append('document_type', documentType);
      formData.append('description', `${documentType}: ${selectedFile.name}`);

      const data = await api.upload<{ success: boolean; message?: string }>(
        PORTAL_DOCUMENT_UPLOAD_ENDPOINT,
        formData
      );

      if (!data.success) {
        throw new Error(data.message || t('alerts.uploadFailedGeneric'));
      }

      const ack = await acknowledgePortalNotification(notification.recipient_id);
      if (ack.ok === false) {
        if (ack.expired) {
          toast.error(t('alerts.requestExpired'));
          await onCompleted();
          onClose();
          return;
        }
        toast.error(ack.message || t('alerts.ackPartialFail'));
        await onCompleted();
        onClose();
        return;
      }

      toast.success(t('alerts.uploadSuccess'));
      await onCompleted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('alerts.uploadFailed'));
    } finally {
      setWorking(false);
    }
  };

  const close = () => {
    if (working) return;
    onClose();
  };

  const modal = (
    <div
      className="fixed inset-0 z-[10060] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-doc-request-title"
      onClick={close}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col rounded-xl shadow-2xl bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 bg-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <i className="fas fa-upload text-slate-600" aria-hidden />
            <div id="portal-doc-request-title" className="mb-0 truncate text-lg font-bold text-slate-900">
              {step === 1 ? t('uploadModal.step1Title') : step === 2 ? t('uploadModal.step2Title') : t('uploadModal.step3Title')}
            </div>
          </div>
            <i className="fas fa-times text-base leading-none text-red-500 hover:text-red-600 cursor-pointer" onClick={close} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {step === 1 && (
            <>
              <p className="mb-3 text-sm leading-relaxed text-slate-600">{intro}</p>
              <div className="flex flex-col gap-2">
                {catalog.map((item) => (
                  <button
                    key={`${item.id}-${item.name}`}
                    type="button"
                    className="w-full rounded-lg border border-slate-200 border-s-4 border-s-indigo-600 bg-white px-3 py-3 text-start transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => selectType(item)}
                    disabled={working}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="mb-0 flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{item.label ?? item.name}</span>
                        </div>
                        <p className="text-xs text-slate-500">{item.description}</p>
                      </div>
                      <i className={`fas fa-chevron-${isRtl ? 'left' : 'right'} shrink-0 text-slate-400`} aria-hidden />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <p className="mb-0 text-xs text-slate-600">
                {t('uploadModal.step2TypeLine')}{' '}
                <strong className="text-slate-800" dir="auto">
                  {documentTypeLabel}
                </strong>
              </p>
              <p className="mb-3 text-xs text-slate-500">{t('uploadModal.acceptedTypes')}</p>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif"
                onChange={onFileSelected}
                disabled={working}
              />
              <button
                type="button"
                className="inline-flex w-full border-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={working}
                onClick={() => fileInputRef.current?.click()}
              >
                <i className="fas fa-file" aria-hidden />
                {t('uploadModal.chooseFile')}
              </button>
            </>
          )}  

          {step === 3 && selectedFile && (
            <>
              <p className="mb-3 text-xs text-slate-600">{t('uploadModal.reviewIntro')}</p>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                <div className="mb-2 grid grid-cols-[minmax(0,5.5rem)_1fr] gap-x-2 gap-y-1">
                  <span className="font-semibold text-slate-800">{t('uploadModal.fileLabel')}</span>
                  <span className="break-all" dir="ltr">{selectedFile.name}</span>
                  <span className="font-semibold text-slate-800">{t('uploadModal.typeLabel')}</span>
                  <span>{documentTypeLabel}</span>
                  <span className="font-semibold text-slate-800">{t('uploadModal.sizeLabel')}</span>
                  <span>{formatFs(selectedFile.size)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-5 py-3">
          <div>
            {step === 2 && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={working}
                onClick={() => {
                  setDocumentType('');
                  setDocumentTypeLabel('');
                  setStep(1);
                }}
              >
                <i className={`fas fa-arrow-${isRtl ? 'right' : 'left'} text-xs`} aria-hidden />
                {t('uploadModal.back')}
              </button>
            )}
            {step === 3 && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={working}
                onClick={() => {
                  setSelectedFile(null);
                  setStep(2);
                }}
              >
                <i className={`fas fa-arrow-${isRtl ? 'right' : 'left'} text-xs`} aria-hidden />
                {t('uploadModal.back')}
              </button>
            )}
          </div>
          <div className="ms-auto flex gap-2">
            {step === 3 ? (
              <button
                type="button"
                className="inline-flex items-center gap-2 border-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={working}
                onClick={() => void runUploadThenAcknowledge()}
              >
                {working ? (
                  <>
                    <TwSpinner className="size-3.5 border-white/80 border-r-transparent" />
                    {t('uploadModal.uploading')}
                  </>
                ) : (
                  <>
                    <i className="fas fa-upload" aria-hidden />
                    {t('uploadModal.uploadConfirm')}
                  </>
                )}
              </button>
            ) : null}
            <button
              type="button"
              className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={working}
              onClick={close}
            >
              {t('uploadModal.cancel')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? ReactDOM.createPortal(modal, document.body) : null;
};

