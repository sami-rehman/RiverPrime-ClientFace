import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useSettings from '../hooks/useSettings';
import { api, endpoints } from '../api';
import i18n from '../i18n/i18n';

interface Document {
  id: number;
  section: string;
  label: string;
  filename: string;
  url: string;
  status: string;
  created_at: string;
  verified_at?: string;
  expiry_date?: string;
  published: boolean;
  source?: string;
}

const DOCUMENTS_ENDPOINT = endpoints.portal.auth.documents.list();
const UPLOAD_ENDPOINT = endpoints.portal.auth.documents.upload();

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'application/msword',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
];

export const PORTAL_DOCUMENT_UPLOAD_ENDPOINT = UPLOAD_ENDPOINT;
export const PORTAL_MAX_DOCUMENT_FILE_SIZE = MAX_FILE_SIZE;
export const PORTAL_ALLOWED_DOCUMENT_FILE_TYPES = ALLOWED_FILE_TYPES;


const STATUS_BADGE_SUCCESS = new Set(['verified', 'approved', 'approve', 'accepted', 'accept']);
const STATUS_BADGE_RETURNED = new Set(['returned', 'return']);
const STATUS_BADGE_REJECTED = new Set(['rejected', 'reject']);

function statusBadgeTailwindClass(status: string): string {
  const key = status.trim().toLowerCase();
  if (STATUS_BADGE_SUCCESS.has(key)) return 'bg-green-600 text-white';
  if (STATUS_BADGE_RETURNED.has(key)) return 'bg-amber-600 text-white';
  if (STATUS_BADGE_REJECTED.has(key)) return 'bg-red-600 text-white';
  return 'bg-gray-500 text-white';
}

const SECTION_MAP: Record<string, { icon: string; color: string }> = {
  'Proof of Residence': { icon: 'fas fa-home', color: 'text-info' },
  'Deposit Verification': { icon: 'fas fa-credit-card', color: 'text-success' },
  'Additional Documents': { icon: 'fas fa-file-alt', color: 'text-secondary' },
};

/** Canonical document types for uploads; `id` is the API `document_type` value. */
export const DOCUMENT_TYPE_DEFS: { id: string; i18nKey: string; mandatory: boolean }[] = [
  { id: 'Proof of Residence', i18nKey: 'proofOfResidence', mandatory: false },
  { id: 'Deposit Verification', i18nKey: 'depositVerification', mandatory: false },
  { id: 'Bank Statement', i18nKey: 'bankStatement', mandatory: false },
  { id: 'Additional Documents', i18nKey: 'additionalDocuments', mandatory: false },
];

/** API `document.label` values that should map to `documents:apiDocumentLabels.*` */
const DOCUMENT_API_LABEL_TO_I18N: Record<string, string> = {
  'KYC Assessment': 'kycAssessment',
  'Identity Document': 'identityDocument',
  'Identity Document (Back)': 'identityDocumentBack',
};

function isAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /401|auth|login|unauthorized/i.test(msg);
}

function redirectToLogin(): void {
  localStorage.removeItem('account_manager');
  window.location.href = '/login';
}

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];

function getFileExtension(source: string | null | undefined): string {
  if (source == null || source === '') return '';
  // Strip query string / hash so URLs like "/file.png?token=abc" still resolve.
  const clean = source.split(/[?#]/)[0];
  const base = clean.split('/').pop() || clean;
  if (!base.includes('.')) return '';
  return base.split('.').pop()?.toLowerCase() || '';
}

/** Prefer filename, fall back to URL — backend sometimes returns `filename: null`. */
function getDocumentExtension(doc: Pick<Document, 'filename' | 'url'> | null | undefined): string {
  if (!doc) return '';
  return getFileExtension(doc.filename) || getFileExtension(doc.url);
}

function isExpired(dateString: string): boolean {
  return new Date(dateString) < new Date();
}

function isImageDocument(doc: Pick<Document, 'filename' | 'url'> | null | undefined): boolean {
  return IMAGE_EXTENSIONS.includes(getDocumentExtension(doc));
}

function isPdfDocument(doc: Pick<Document, 'filename' | 'url'> | null | undefined): boolean {
  return getDocumentExtension(doc) === 'pdf';
}

export function normalizeSectionKey(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

export type PortalDocumentCatalogEntry = {
  id: string;
  name: string;
  description: string;
  mandatory: boolean;
  /** UI label; `name` is sent to the API as document_type */
  label?: string;
};

/** Map API `action_payload.sections` to catalog rows; unknown labels become generic rows. Empty → full catalog (safe default). */
export function catalogEntriesForNotificationSections(sections: unknown): PortalDocumentCatalogEntry[] {
  const raw = Array.isArray(sections)
    ? (sections as unknown[]).map((s) => String(s).trim()).filter(Boolean)
    : [];
  if (raw.length === 0) {
    return DOCUMENT_TYPE_DEFS.map((d) => ({
      id: d.id,
      name: d.id,
      description: i18n.t(`documents:types.${d.i18nKey}.description`),
      mandatory: d.mandatory,
      label: i18n.t(`documents:types.${d.i18nKey}.name`),
    }));
  }

  const result: PortalDocumentCatalogEntry[] = [];
  const used = new Set<string>();

  for (const s of raw) {
    const match = DOCUMENT_TYPE_DEFS.find(
      (dt) => normalizeSectionKey(dt.id) === normalizeSectionKey(s),
    );
    if (match) {
      const key = normalizeSectionKey(match.id);
      if (!used.has(key)) {
        used.add(key);
        result.push({
          id: match.id,
          name: match.id,
          description: i18n.t(`documents:types.${match.i18nKey}.description`),
          mandatory: match.mandatory,
          label: i18n.t(`documents:types.${match.i18nKey}.name`),
        });
      }
    } else {
      const key = normalizeSectionKey(s);
      if (!used.has(key)) {
        used.add(key);
        result.push({
          id: s,
          name: s,
          description: i18n.t('documents:unknownTypeDescription'),
          mandatory: false,
        });
      }
    }
  }
  return result.length > 0
    ? result
    : DOCUMENT_TYPE_DEFS.map((d) => ({
        id: d.id,
        name: d.id,
        description: i18n.t(`documents:types.${d.i18nKey}.description`),
        mandatory: d.mandatory,
        label: i18n.t(`documents:types.${d.i18nKey}.name`),
      }));
}

const Documents: React.FC = () => {
  const { t, i18n } = useTranslation('documents');
  const { settings } = useSettings();
  const backendUrl = settings?.general?.backendUrl;
  const [searchParams] = useSearchParams();

  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSection, setSelectedSection] = useState('all');
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewDocument, setPreviewDocument] = useState<Document | null>(null);
  
  // Upload states
  const [uploadModalVisible, setUploadModalVisible] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState<string>('');
  const [uploadStep, setUploadStep] = useState<1 | 2 | 3>(1); // 1 = select type, 2 = choose file, 3 = confirm

  const fetchDocuments = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = (await api.get(DOCUMENTS_ENDPOINT)) as { success: boolean; documents?: Document[]; message?: string };
      if (data.success) {
        setDocuments(data.documents || []);
      } else {
        setError(data.message || t('errors.fetchFailed'));
      }
    } catch (err) {
      if (isAuthError(err)) {
        redirectToLogin();
        return;
      }
      setError(err instanceof Error ? err.message : t('errors.network'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const formatDateTime = (dateString: string) =>
    new Date(dateString).toLocaleString(i18n.language);

  const sectionSlug = (section: string) => normalizeSectionKey(section).replace(/\s+/g, '_');

  const translateSection = (section: string) =>
    t(`sections.${sectionSlug(section)}`, { defaultValue: section });

  const translateDocStatus = (status: string) => {
    const key = status.trim().toLowerCase().replace(/\s+/g, '_');
    return t(`statusLabels.${key}`, { defaultValue: status });
  };

  const labelForApiDocumentType = (apiId: string) => {
    const def = DOCUMENT_TYPE_DEFS.find((d) => d.id === apiId);
    return def ? t(`types.${def.i18nKey}.name`) : apiId;
  };

  const translateDocumentLabel = useCallback(
    (label: string) => {
      const i18nKey = DOCUMENT_API_LABEL_TO_I18N[label.trim()];
      return i18nKey ? t(`apiDocumentLabels.${i18nKey}`) : label;
    },
    [t],
  );

  const getStatusBadge = (status: string) => {
    const badgeClass = statusBadgeTailwindClass(status);
    return (
      <span className={`inline-flex items-center rounded px-2 py-1 text-xs font-semibold ${badgeClass}`}>
        {translateDocStatus(status)}
      </span>
    );
  };

  const getSectionIcon = (section: string) => SECTION_MAP[section]?.icon ?? 'fas fa-file';
  const getSectionColor = (section: string) => SECTION_MAP[section]?.color ?? 'text-muted';

  const handlePreviewDocument = (doc: Document) => {
    if (doc.url && backendUrl) {
      setPreviewDocument({ ...doc, url: `${backendUrl}${doc.url}` });
      setShowPreviewModal(true);
    }
  };

  const closePreviewModal = () => {
    setShowPreviewModal(false);
    setPreviewDocument(null);
  };

  const uniqueSections = useMemo(
    () => ['all', ...Array.from(new Set(documents.map(doc => doc.section)))],
    [documents]
  );

  const requestedSectionsFromUrl = useMemo(() => {
    const raw =
      searchParams.get('sections')?.trim() ||
      searchParams.get('section')?.trim() ||
      '';
    if (!raw) return [] as string[];
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }, [searchParams]);

  useEffect(() => {
    if (requestedSectionsFromUrl.length === 0) return;
    const available = uniqueSections.filter((s) => s !== 'all');
    if (available.length === 0) return;
    const hit = requestedSectionsFromUrl.find((req) =>
      available.some((a) => normalizeSectionKey(a) === normalizeSectionKey(req))
    );
    if (!hit) return;
    const match = available.find((a) => normalizeSectionKey(a) === normalizeSectionKey(hit));
    if (match) setSelectedSection(match);
  }, [requestedSectionsFromUrl, uniqueSections]);

  const filteredDocuments = useMemo(
    () => (selectedSection === 'all' ? documents : documents.filter(doc => doc.section === selectedSection)),
    [documents, selectedSection]
  );

  const stats = useMemo(
    () => ({
      total: documents.length,
      verified: documents.filter(doc => doc.status === 'verified').length,
      pending: documents.filter(doc => doc.status === 'pending').length,
      missing: documents.filter(doc => doc.status === 'missing').length,
      expired: documents.filter(doc => doc.status === 'expired').length,
    }),
    [documents]
  );

  const openUploadModal = () => {
    setUploadStep(1);
    setDocumentType('');
    setSelectedFile(null);
    setUploadModalVisible(true);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > MAX_FILE_SIZE) {
        alert(t('alerts.fileTooLarge'));
        return;
      }
      if (!ALLOWED_FILE_TYPES.includes(file.type)) {
        alert(t('alerts.invalidType'));
        return;
      }
      setSelectedFile(file);
      setUploadStep(3);
    }
    e.target.value = '';
  };

  const selectDocumentType = (docType: (typeof DOCUMENT_TYPE_DEFS)[number]) => {
    setDocumentType(docType.id);
    setUploadStep(2);
  };

  const confirmUpload = () => {
    if (selectedFile && documentType) {
      uploadDocument(selectedFile, documentType);
      setUploadModalVisible(false);
      setUploadStep(1);
      setSelectedFile(null);
      setDocumentType('');
    }
  };

  const cancelUpload = () => {
    setUploadStep(1);
    setSelectedFile(null);
    setDocumentType('');
    setUploadModalVisible(false);
  };

  const backToTypeSelection = () => {
    setDocumentType('');
    setUploadStep(1);
  };

  const backToFileSelection = () => {
    setSelectedFile(null);
    setUploadStep(2);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return `0 ${t('fileSize.bytes')}`;
    const units = [t('fileSize.bytes'), t('fileSize.kb'), t('fileSize.mb'), t('fileSize.gb')] as const;
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const idx = Math.min(i, units.length - 1);
    return `${Math.round((bytes / Math.pow(1024, idx)) * 100) / 100} ${units[idx]}`;
  };

  const uploadDocument = async (file: File, docType: string) => {
    try {
      setUploading(true);
      const formData = new FormData();
      formData.append('document', file);
      formData.append('document_type', docType);
      formData.append('description', `${docType}: ${file.name}`);

      const data = await api.upload<{ success: boolean; message?: string }>(UPLOAD_ENDPOINT, formData);

      if (data.success) {
        alert(t('alerts.uploadSuccess'));
        setUploadModalVisible(false);
        setUploadStep(1);
        setSelectedFile(null);
        setDocumentType('');
        await fetchDocuments();
      } else {
        throw new Error(data.message || t('alerts.uploadFailed'));
      }
    } catch (error) {
      if (isAuthError(error)) {
        redirectToLogin();
        return;
      }
      alert(error instanceof Error ? error.message : t('alerts.uploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  const isRtl = i18n.dir() === 'rtl';

  if (loading) {
    return (
      <div className="container-fluid py-4">
        <div className="text-center">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">{t('loading.aria')}</span>
          </div>
          <p className="mt-2">{t('loading.message')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container-fluid py-4">
        <div className="alert alert-danger" role="alert">
          <i className="fas fa-exclamation-triangle me-2"></i>
          {error}
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Page Header */}
      <div className="row mb-4">
        <div className="col-12">
          <div className="d-flex justify-content-between align-items-center">
            <div>
            <h2 className="text-3xl font-semibold mb-1">
                <i className="fas fa-file-alt me-2 text-primary" aria-hidden="true"></i>
                {t('header.title')}
              </h2>
              <span className="text-muted text-md">{t('header.subtitle')}</span>
            </div>
            <div className="text-end">
              <div className="text-muted small">{t('header.totalLabel')}</div>
              <div className="h4 mb-0">{stats.total}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Status Overview */}
      <div className="row mb-4">
        <div className="col-md-3">
          <div className="card bg-success text-white h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <h6 className="card-title">{t('stats.verified')}</h6>
                  <h3 className="mb-0">{stats.verified}</h3>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-check-circle fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card bg-warning text-dark h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <h6 className="card-title">{t('stats.pending')}</h6>
                  <h3 className="mb-0">{stats.pending}</h3>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-clock fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card bg-secondary text-white h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <h6 className="card-title">{t('stats.missing')}</h6>
                  <h3 className="mb-0">{stats.missing}</h3>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-times-circle fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card bg-danger text-white h-100">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <h6 className="card-title">{t('stats.expired')}</h6>
                  <h3 className="mb-0">{stats.expired}</h3>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-exclamation-triangle fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Section */}
      <div className="row mb-3">
        <div className="col-md-6">
          <div className="card">
            <div className="card-body">
              <div className="d-flex align-items-center">
                <div className="form-label me-2 mb-0 w-48">
                  <i className="fas fa-filter me-1" aria-hidden="true"></i>
                  {t('filter.label')}
                </div>
                <select
                  id="sectionFilter"
                  className="form-select"
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                >
                  {uniqueSections.map((section) => (
                    <option key={section} value={section}>
                      {section === 'all' ? t('filter.allSections') : translateSection(section)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-6 d-flex justify-content-end align-items-center">
          <button
            className="btn btn-primary"
            onClick={openUploadModal}
          >
            <i className="fas fa-upload me-2" aria-hidden="true"></i>
            {t('upload.button')}
          </button>
        </div>
      </div>

      {/* Documents Table */}
      <div className="row">
        <div className="col-12">
          <div className="card">
            <div className="card-header">
              <div className="d-flex justify-content-between align-items-center">
                <h5 className="mb-0">
                  <i className="fas fa-list me-2" aria-hidden="true"></i>
                  {t('table.title')}
                  {selectedSection !== 'all' && (
                    <span className="badge bg-primary ms-2">{translateSection(selectedSection)}</span>
                  )}
                </h5>
                <div className="text-muted small">
                  {t('table.showing', { filtered: filteredDocuments.length, total: documents.length })}
                </div>
              </div>
            </div>
            <div className="card-body">
              {filteredDocuments.length === 0 ? (
                <div className="text-center py-5">
                  <i className="fas fa-file-alt fa-4x text-muted mb-4"></i>
                  <h4 className="text-muted">{t('empty.title')}</h4>
                  <p className="text-muted">
                    {selectedSection === 'all'
                      ? t('empty.none')
                      : t('empty.section', { section: translateSection(selectedSection) })}
                  </p>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover">
                    <thead>
                      <tr>
                        <th>{t('table.section')}</th>
                        <th>{t('table.documentType')}</th>
                        <th>{t('table.status')}</th>
                        <th>{t('table.uploadDate')}</th>
                        <th>{t('table.verifiedDate')}</th>
                        <th>{t('table.expiryDate')}</th>
                        <th>{t('table.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocuments.map((document) => (
                        <tr key={document.id}>
                          <td>
                            <div className="d-flex align-items-center">
                              <i className={`${getSectionIcon(document.section)} ${getSectionColor(document.section)} me-2`}></i>
                              <span className="fw-medium">{translateSection(document.section)}</span>
                            </div>
                          </td>
                          <td>
                            <div className="d-flex flex-column">
                              <span className="fw-medium">{translateDocumentLabel(document.label)}</span>
                              {document.filename && (
                                <small className="text-muted" dir="ltr">
                                  {document.filename}
                                </small>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="d-flex align-items-center">
                              {getStatusBadge(document.status)}
                            </div>
                          </td>
                          <td>
                            <span className="small">
                              {formatDateTime(document.created_at)}
                            </span>
                          </td>
                          <td>
                            {document.verified_at ? (
                              <span className="small text-success">
                                {formatDateTime(document.verified_at)}
                              </span>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td>
                            {document.expiry_date ? (
                              <span className={`small ${isExpired(document.expiry_date) ? 'text-danger' : 'text-muted'}`}>
                                {new Date(document.expiry_date).toLocaleDateString(i18n.language)}
                              </span>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td>
                            <div className="btn-group" role="group">
                              {document.url && (
                                <button
                                  className="btn btn-outline-primary btn-sm"
                                  onClick={() => handlePreviewDocument(document)}
                                  title={t('table.preview')}
                                  aria-label={t('table.preview')}
                                >
                                  <i className="fas fa-eye"></i>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Document Preview Modal */}
      {showPreviewModal && previewDocument && (
        <div 
          className="modal fade show" 
          style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }}
          onClick={closePreviewModal}
        >
          <div className="modal-dialog modal-xl" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content">
              <div className="modal-header" style={{ position: 'relative' }}>
                <h5 className="modal-title">
                  <i className="fas fa-file-alt me-2"></i>
                  {translateDocumentLabel(previewDocument?.label)}
                </h5>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={closePreviewModal}
                  aria-label={t('preview.close')}
                  title={t('preview.close')}
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
              <div className="modal-body p-0">
                <div className="row g-0">
                  <div className="col-md-8">
                    {/* Document Preview Area */}
                    <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '500px', backgroundColor: '#f8f9fa' }}>
                      {isPdfDocument(previewDocument) ? (
                        <iframe
                          src={previewDocument?.url}
                          width="100%"
                          height="500px"
                          title={translateDocumentLabel(previewDocument?.label)}
                          className="border-0"
                        />
                      ) : isImageDocument(previewDocument) ? (
                        <img
                          src={previewDocument?.url}
                          alt={translateDocumentLabel(previewDocument?.label)}
                          className="img-fluid"
                          style={{ maxHeight: '500px', maxWidth: '100%' }}
                        />
                      ) : (
                        <div className="text-center">
                          <i className="fas fa-file fa-4x text-muted mb-3"></i>
                          <h5 className="text-muted">{t('preview.notAvailable')}</h5>
                          <p className="text-muted">{t('preview.notAvailableHint')}</p>
                          <a
                            href={previewDocument?.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-primary"
                          >
                            <i className="fas fa-download me-2" aria-hidden="true"></i>
                            {t('preview.download')}
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="col-md-4 border-start">
                    {/* Document Details */}
                    <div className="p-4">
                      <h6 className="text-muted mb-3">{t('preview.infoTitle')}</h6>
                      
                      <div className="mb-3">
                        <label className="form-label fw-bold small">{t('preview.section')}</label>
                        <div className="d-flex align-items-center">
                          <i className={`${getSectionIcon(previewDocument?.section)} ${getSectionColor(previewDocument?.section)} me-2`} aria-hidden="true"></i>
                          <span>{translateSection(previewDocument?.section)}</span>
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-bold small">{t('preview.status')}</label>
                        <div>
                          {getStatusBadge(previewDocument?.status)}
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-bold small">{t('preview.filename')}</label>
                        <div className="text-break small" dir="ltr">
                          {previewDocument?.filename}
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-bold small">{t('preview.uploadDate')}</label>
                        <div className="small">{formatDateTime(previewDocument?.created_at)}</div>
                      </div>

                      {previewDocument?.verified_at && (
                        <div className="mb-3">
                          <label className="form-label fw-bold small">{t('preview.verifiedDate')}</label>
                          <div className="small text-success">{formatDateTime(previewDocument?.verified_at)}</div>
                        </div>
                      )}

                      {previewDocument?.expiry_date && (
                        <div className="mb-3">
                          <label className="form-label fw-bold small">{t('preview.expiryDate')}</label>
                          <div className={`small ${isExpired(previewDocument?.expiry_date) ? 'text-danger' : 'text-muted'}`}>
                            {new Date(previewDocument?.expiry_date).toLocaleDateString(i18n.language)}
                          </div>
                        </div>
                      )}

                      <div className="d-grid gap-2 mt-4">
                        <a
                          href={previewDocument?.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-primary btn-sm"
                        >
                          <i className="fas fa-external-link-alt me-2" aria-hidden="true"></i>
                          {t('preview.openTab')}
                        </a>
                        <a
                          href={previewDocument?.url}
                          download={previewDocument?.filename}
                          className="btn btn-outline-secondary btn-sm"
                        >
                          <i className="fas fa-download me-2" aria-hidden="true"></i>
                          {t('preview.download')}
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal – Step 1: Select type, Step 2: Choose file, Step 3: Confirm */}
      {uploadModalVisible && (
        <div 
          className="modal fade show" 
          style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }}
          onClick={() => !uploading && cancelUpload()}
        >
          <div className={`modal-dialog ${uploadStep === 1 ? 'modal-lg' : ''}`} onClick={(e) => e.stopPropagation()}>
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className="fas fa-upload me-2"></i>
                  {uploadStep === 1 && t('uploadModal.step1Title')}
                  {uploadStep === 2 && t('uploadModal.step2Title')}
                  {uploadStep === 3 && t('uploadModal.step3Title')}
                </h5>
                <i className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600" onClick={() => !uploading && cancelUpload()}></i>
              </div>
              <div className="modal-body">
                {uploadStep === 1 && (
                  <>
                    <p className="text-gray-500 mb-3">
                      {t('uploadModal.step1Intro')}
                    </p>
                    <div className="space-y-2">
                      {DOCUMENT_TYPE_DEFS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="w-full text-start px-4 py-3 rounded border border-gray-200 border-s-4 border-s-blue-600 bg-white hover:bg-gray-50 transition-colors"
                          onClick={() => selectDocumentType(item)}
                        >
                          <div className="flex w-full justify-between items-center">
                            <div>
                              <h6 className="mb-1 flex items-center gap-2 flex-wrap">
                                {t(`types.${item.i18nKey}.name`)}
                                <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${item.mandatory ? 'bg-blue-600 text-white' : 'bg-gray-400 text-white'}`}>
                                  {item.mandatory ? t('badges.mandatory') : t('badges.optional')}
                                </span>
                              </h6>
                              <small className="text-gray-500">{t(`types.${item.i18nKey}.description`)}</small>
                            </div>
                            <i className={`fas fa-chevron-${isRtl ? 'left' : 'right'} text-gray-500`} aria-hidden="true"></i>
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {uploadStep === 2 && (
                  <>
                    <p className="text-muted mb-2">
                      {t('uploadModal.step2TypeLine')}{' '}
                      <strong dir="ltr" className="text-start d-inline-block">
                        {labelForApiDocumentType(documentType)}
                      </strong>
                    </p>
                    <p className="text-muted small mb-3">
                      {t('uploadModal.acceptedTypes')}
                    </p>
                    <input
                      type="file"
                      id="file-upload-input"
                      style={{ display: 'none' }}
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.txt"
                      onChange={handleFileSelect}
                      disabled={uploading}
                    />
                    <button
                      className={`btn btn-primary w-100 ${uploading ? 'disabled' : ''}`}
                      onClick={() => document.getElementById('file-upload-input')?.click()}
                      disabled={uploading}
                    >
                      <i className="fas fa-file me-2" aria-hidden="true"></i>
                      {t('uploadModal.chooseFile')}
                    </button>
                    <p className="text-muted small mt-2 mb-0">
                      {selectedFile ? selectedFile.name : t('uploadModal.noFileChosen')}
                    </p>
                  </>
                )}

                {uploadStep === 3 && (
                  <>
                    <p className="text-muted mb-3">{t('uploadModal.reviewIntro')}</p>
                    <div className="card bg-light">
                      <div className="card-body">
                        <div className="row mb-2">
                          <div className="col-4"><strong>{t('uploadModal.fileLabel')}</strong></div>
                          <div className="col-8 text-break" dir="ltr">{selectedFile?.name}</div>
                        </div>
                        <div className="row mb-2">
                          <div className="col-4"><strong>{t('uploadModal.typeLabel')}</strong></div>
                          <div className="col-8">{labelForApiDocumentType(documentType)}</div>
                        </div>
                        <div className="row">
                          <div className="col-4"><strong>{t('uploadModal.sizeLabel')}</strong></div>
                          <div className="col-8">{selectedFile ? formatFileSize(selectedFile.size) : ''}</div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
              <div className="modal-footer justify-content-between">
                <div>
                  {uploadStep === 2 && (
                    <button type="button" className="btn btn-outline-secondary me-2" onClick={backToTypeSelection} disabled={uploading}>
                      <i className={`fas fa-arrow-${isRtl ? 'right' : 'left'} me-1`} aria-hidden="true"></i> {t('uploadModal.back')}
                    </button>
                  )}
                  {uploadStep === 3 && (
                    <button type="button" className="btn btn-outline-secondary me-2" onClick={backToFileSelection} disabled={uploading}>
                      <i className={`fas fa-arrow-${isRtl ? 'right' : 'left'} me-1`} aria-hidden="true"></i> {t('uploadModal.back')}
                    </button>
                  )}
                </div>
                <div className="d-flex gap-2">
                  {uploadStep === 3 ? (
                    <>
                      <button type="button" className="btn btn-success" onClick={confirmUpload} disabled={uploading}>
                        {uploading ? (
                          <><span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>{t('uploadModal.uploading')}</>
                        ) : (
                          <><i className="fas fa-upload me-2" aria-hidden="true"></i>{t('uploadModal.uploadConfirm')}</>
                        )}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={cancelUpload} disabled={uploading}>{t('uploadModal.cancel')}</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-secondary" onClick={cancelUpload} disabled={uploading}>{t('uploadModal.cancel')}</button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Documents;
