import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { api, endpoints } from '../api';

interface Ticket {
  id: number;
  subject: string;
  description: string;
  priority: string;
  status: string;
  category: string;
  created_at: string;
  updated_at?: string;
  resolved_at?: string;
  assigned_to?: string;
  notes?: TicketNote[];
  attachments?: TicketAttachment[];
  attachment_count?: number;
}

interface TicketNote {
  id: number;
  content: string;
  created_at: string;
  created_by: string;
}

interface TicketAttachment {
  id: number;
  original_filename: string;
  stored_filename: string;
  file_size: number;
  file_size_formatted: string;
  mime_type: string;
  created_at: string;
  is_visible_to_client: boolean;
}

interface Category {
  value: string;
  label: string;
}

interface Stats {
  total: number;
  open: number;
  closed: number;
  pending: number;
}

/** API category labels → `support:ticketCategories.*` */
const TICKET_CATEGORY_I18N_KEYS: Record<string, string> = {
  'General Support': 'generalSupport',
  'Technical Issue': 'technicalIssue',
  'Account Related': 'accountRelated',
  'Trading Support': 'tradingSupport',
  'Billing & Payments': 'billingPayments',
  'Document Verification': 'documentVerification',
  Other: 'other',
};

const Support: React.FC = () => {
  const { t, i18n } = useTranslation('support');
  const translateTicketCategory = useCallback(
    (category: string) => {
      const trimmed = category.trim();
      const leaf = TICKET_CATEGORY_I18N_KEYS[trimmed];
      return leaf ? t(`ticketCategories.${leaf}`) : category;
    },
    [t],
  );
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, open: 0, closed: 0, pending: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  
  // Form states
  const [newTicket, setNewTicket] = useState({
    subject: '',
    description: '',
    priority: 'Medium',
    category: 'Support'
  });
  const [newNote, setNewNote] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  
  // Filter and pagination
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    loadTickets();
    loadCategories();
  }, [currentPage, statusFilter]);

  const loadTickets = async () => {
    setLoading(true);
    setError(null);

    try {
      const queryParams = new URLSearchParams({
        page: currentPage.toString(),
        per_page: '10',
        ...(statusFilter !== 'all' && { status: statusFilter })
      });

      const data = await api.get<{
        tickets?: Ticket[];
        stats?: Stats;
        pagination?: { pages?: number };
      }>(endpoints.portal.support.tickets(queryParams.toString()));
      setTickets(data.tickets || []);
      setStats(data.stats || { total: 0, open: 0, closed: 0, pending: 0 });
      setTotalPages(data.pagination?.pages || 1);
    } catch (err: any) {
      setError(err.message || t('errors.loadTickets'));
    } finally {
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      try {
        const data = await api.get<{ categories?: Category[] }>(
          endpoints.portal.support.categories()
        );
        setCategories(data.categories || []);
      } catch {
        /* optional */
      }
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  };

  const downloadAttachment = async (attachmentId: number, filename: string) => {
    try {
      const blob = await api.download(
        endpoints.portal.support.attachmentDownload(
          String(selectedTicket?.id ?? ''),
          attachmentId
        )
      );
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setError(err.message || t('errors.downloadAttachment'));
    }
  };

  const deleteAttachment = async (attachmentId: number) => {
    if (!confirm(t('confirm.deleteAttachment'))) {
      return;
    }

    try {
      try {
        await api.del(endpoints.portal.support.attachment(
          String(selectedTicket?.id ?? ''),
          attachmentId
        ));
      } catch (delErr: unknown) {
        const msg =
          delErr instanceof Error ? delErr.message : t('errors.deleteAttachment');
        throw new Error(msg);
      }

      setSuccess(t('success.attachmentDeleted'));
      // Refresh ticket details to update attachments list
      if (selectedTicket) {
        handleViewTicket(selectedTicket);
      }
    } catch (err: any) {
      setError(err.message || t('errors.deleteAttachment'));
    }
  };

  const getFileIcon = (filename: string) => {
    const ext = filename.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'pdf':
        return 'bi-file-earmark-pdf';
      case 'png':
      case 'jpg':
      case 'jpeg':
      case 'gif':
        return 'bi-file-earmark-image';
      case 'doc':
      case 'docx':
        return 'bi-file-earmark-word';
      case 'xls':
      case 'xlsx':
        return 'bi-file-earmark-excel';
      case 'zip':
      case 'rar':
      case '7z':
        return 'bi-file-earmark-zip';
      case 'txt':
        return 'bi-file-earmark-text';
      case 'csv':
        return 'bi-file-earmark-spreadsheet';
      default:
        return 'bi-file-earmark';
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!newTicket.subject.trim() || !newTicket.description.trim()) {
      setError(t('errors.requiredFields'));
      return;
    }

    setLoading(true);

    try {
      let data: { uploaded_files?: unknown[] };
      if (selectedFiles && selectedFiles.length > 0) {
        const formData = new FormData();
        formData.append('subject', newTicket.subject);
        formData.append('description', newTicket.description);
        formData.append('priority', newTicket.priority);
        formData.append('category', newTicket.category);
        selectedFiles.forEach((file) => {
          formData.append('files', file);
        });
        data = await api.post(endpoints.portal.support.ticketsRoot(), formData);
      } else {
        data = await api.post(endpoints.portal.support.ticketsRoot(), {
          subject: newTicket.subject,
          description: newTicket.description,
          priority: newTicket.priority,
          category: newTicket.category,
        });
      }
      setSuccess(
        data.uploaded_files?.length
          ? t('success.ticketCreatedWithFiles', { count: data.uploaded_files.length })
          : t('success.ticketCreated'),
      );
      setShowCreateModal(false);
      setNewTicket({
        subject: '',
        description: '',
        priority: 'Medium',
        category: 'Support'
      });
      setSelectedFiles([]);
      loadTickets();
    } catch (err: any) {
      setError(err.message || t('errors.createTicket'));
    } finally {
      setLoading(false);
    }
  };

  const handleViewTicket = async (ticket: Ticket) => {
    setError(null);
    setLoading(true);

    try {
      const token = localStorage.getItem('client_token');
      if (!token) {
        throw new Error(t('errors.noToken'));
      }

      const data = await api.get<{ ticket: Ticket }>(
        endpoints.portal.support.ticketById(ticket.id)
      );
      setSelectedTicket(data.ticket);
      setShowDetailsModal(true);
    } catch (err: any) {
      setError(err.message || t('errors.loadDetails'));
    } finally {
      setLoading(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !newNote.trim()) return;

    setError(null);
    setLoading(true);

    try {
      const data = await api.post<{ note: TicketNote }>(
        endpoints.portal.support.ticketNotes(selectedTicket.id),
        { content: newNote }
      );
      
      // Update selected ticket with new note
      if (selectedTicket.notes) {
        selectedTicket.notes.push(data.note);
      } else {
        selectedTicket.notes = [data.note];
      }
      
      setSelectedTicket({ ...selectedTicket });
      setNewNote('');
      setSuccess(t('success.noteAdded'));
    } catch (err: any) {
      setError(err.message || t('errors.addNote'));
    } finally {
      setLoading(false);
    }
  };

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString(i18n.language, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const ticketStatusLabel = (s: string) =>
    t(`ticketStatus.${(s || '').toLowerCase()}`, { defaultValue: s });

  const ticketPriorityLabel = (p: string) =>
    t(`ticketPriority.${(p || '').toLowerCase()}`, { defaultValue: p });

  const getPriorityColor = (priority: string) => {
    switch (priority?.toLowerCase()) {
      case 'critical': return 'danger';
      case 'high': return 'warning';
      case 'medium': return 'info';
      case 'low': return 'secondary';
      default: return 'info';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'open': return 'success';
      case 'pending': return 'warning';
      case 'closed': return 'secondary';
      default: return 'primary';
    }
  };

  return (
    <div className="support-page">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="text-3xl font-semibold mb-1">
          <i className="fas fa-headset me-2 text-primary" aria-hidden="true"></i>
          {t('header.title')}
        </h2>
        <button
          className="btn btn-primary"
          onClick={() => setShowCreateModal(true)}
        >
          <i className="fas fa-plus me-2" aria-hidden="true"></i>
          {t('header.createTicket')}
        </button>
      </div>

      {/* Error/Success Messages */}
      {error && (
        <div className="alert alert-danger alert-dismissible fade show" role="alert">
          {error}
          <button 
            type="button" 
            className="btn-close" 
            onClick={() => setError(null)}
          ></button>
        </div>
      )}

      {success && (
        <div className="alert alert-success alert-dismissible fade show" role="alert">
          {success}
          <button 
            type="button" 
            className="btn-close" 
            onClick={() => setSuccess(null)}
          ></button>
        </div>
      )}

      {/* Statistics Cards */}
      <div className="row mb-4">
        <div className="col-md-3">
          <div className="card bg-primary text-white">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <h5 className="card-title">{t('stats.total')}</h5>
                  <h2 className="mb-0">{stats.total}</h2>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-ticket-alt fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card bg-success text-white">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <h5 className="card-title">{t('stats.open')}</h5>
                  <h2 className="mb-0">{stats.open}</h2>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-folder-open fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card bg-warning text-white">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <h5 className="card-title">{t('stats.pending')}</h5>
                  <h2 className="mb-0">{stats.pending}</h2>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-clock fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card bg-secondary text-white">
            <div className="card-body">
              <div className="d-flex justify-content-between">
                <div>
                  <h5 className="card-title">{t('stats.closed')}</h5>
                  <h2 className="mb-0">{stats.closed}</h2>
                </div>
                <div className="align-self-center">
                  <i className="fas fa-check-circle fa-2x"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card mb-4">
        <div className="card-body">
          <div className="row">
            <div className="col-md-4">
              <label className="form-label">{t('filters.statusLabel')}</label>
              <select
                className="form-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="all">{t('filters.all')}</option>
                <option value="Open">{t('filters.open')}</option>
                <option value="Pending">{t('filters.pending')}</option>
                <option value="Closed">{t('filters.closed')}</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Tickets Table */}
      <div className="card">
        <div className="card-body">
          {loading ? (
            <div className="text-center py-4">
              <div className="spinner-border" role="status">
                <span className="visually-hidden">{t('loading.aria')}</span>
              </div>
            </div>
          ) : tickets.length === 0 ? (
            <div className="text-center py-4">
              <i className="fas fa-inbox fa-3x text-muted mb-3"></i>
              <h5>{t('empty.title')}</h5>
              <p className="text-muted">{t('empty.hint')}</p>
              <button
                className="btn btn-primary"
                onClick={() => setShowCreateModal(true)}
              >
                {t('empty.cta')}
              </button>
            </div>
          ) : (
            <>
              <div className="table-responsive">
                <table className="table table-hover">
                  <thead>
                    <tr>
                      <th>{t('table.id')}</th>
                      <th>{t('table.subject')}</th>
                      <th>{t('table.category')}</th>
                      <th>{t('table.priority')}</th>
                      <th>{t('table.status')}</th>
                      <th>{t('table.created')}</th>
                      <th>{t('table.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map((ticket) => (
                      <tr key={ticket.id}>
                        <td>#{ticket.id}</td>
                        <td>
                          <div>
                            <strong>{ticket.subject}</strong>
                            <div className="text-muted small">
                              {ticket.description.length > 50 
                                ? ticket.description.substring(0, 50) + '...'
                                : ticket.description}
                            </div>
                          </div>
                        </td>
                        <td>{translateTicketCategory(ticket?.category ?? '')}</td>
                        <td>
                          <span className={`badge bg-${getPriorityColor(ticket.priority)}`}>
                            {ticketPriorityLabel(ticket?.priority)}
                          </span>
                        </td>
                        <td>
                          <span className={`badge bg-${getStatusColor(ticket.status)}`}>
                            {ticketStatusLabel(ticket?.status)}
                          </span>
                        </td>
                        <td>
                          <div className="small">
                            {formatDateTime(ticket?.created_at)}
                          </div>
                        </td>
                        <td>
                          <button
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => handleViewTicket(ticket)}
                            title={t('table.viewDetails')}
                            aria-label={t('table.viewDetails')}
                          >
                            <i className="fas fa-eye"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <nav className="mt-3">
                  <ul className="pagination pagination-sm justify-content-center">
                    <li className={`page-item ${currentPage === 1 ? 'disabled' : ''}`}>
                      <button
                        className="page-link"
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}
                      >
                        {t('pagination.previous')}
                      </button>
                    </li>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      const pageNum = Math.max(1, Math.min(totalPages - 4, currentPage - 2)) + i;
                      return (
                        <li key={pageNum} className={`page-item ${currentPage === pageNum ? 'active' : ''}`}>
                          <button
                            className="page-link"
                            onClick={() => setCurrentPage(pageNum)}
                          >
                            {pageNum}
                          </button>
                        </li>
                      );
                    })}
                    <li className={`page-item ${currentPage === totalPages ? 'disabled' : ''}`}>
                      <button
                        className="page-link"
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        disabled={currentPage === totalPages}
                      >
                        {t('pagination.next')}
                      </button>
                    </li>
                  </ul>
                </nav>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Ticket Modal */}
      {showCreateModal && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className="fas fa-plus me-2" aria-hidden="true"></i>
                  {t('createModal.title')}
                </h5>
                <i className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600" onClick={() => setShowCreateModal(false)}></i>
              </div>
              <form onSubmit={handleCreateTicket}>
                <div className="modal-body">
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label">{t('createModal.category')} *</label>
                      <select
                        className="form-select"
                        value={newTicket.category}
                        onChange={(e) => setNewTicket(prev => ({ ...prev, category: e.target.value }))}
                        required
                      >
                        {categories.map(cat => (
                          <option key={cat.value} value={cat.value}>
                            {translateTicketCategory(cat.label || cat.value)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label">{t('createModal.priority')}</label>
                      <select
                        className="form-select"
                        value={newTicket.priority}
                        onChange={(e) => setNewTicket(prev => ({ ...prev, priority: e.target.value }))}
                      >
                        <option value="Low">{t('ticketPriority.low')}</option>
                        <option value="Medium">{t('ticketPriority.medium')}</option>
                        <option value="High">{t('ticketPriority.high')}</option>
                        <option value="Critical">{t('ticketPriority.critical')}</option>
                      </select>
                    </div>
                    <div className="col-12">
                      <label className="form-label">{t('createModal.subject')} *</label>
                      <input
                        type="text"
                        className="form-control"
                        value={newTicket.subject}
                        onChange={(e) => setNewTicket(prev => ({ ...prev, subject: e.target.value }))}
                        placeholder={t('createModal.subjectPlaceholder')}
                        required
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label">{t('createModal.description')} *</label>
                      <textarea
                        className="form-control"
                        rows={5}
                        value={newTicket.description}
                        onChange={(e) => setNewTicket(prev => ({ ...prev, description: e.target.value }))}
                        placeholder={t('createModal.descriptionPlaceholder')}
                        required
                      />
                    </div>
                    <div className="col-12">
                      <label htmlFor="attachments" className="form-label">{t('createModal.attachments')}</label>
                      <input
                        type="file"
                        className="form-control"
                        id="attachments"
                        accept=".txt,.pdf,.png,.jpg,.jpeg,.gif,.doc,.docx,.xls,.xlsx,.zip,.rar,.7z,.csv,.rtf"
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            // Only allow one file
                            setSelectedFiles([e.target.files[0]]);
                          }
                        }}
                      />
                      {selectedFiles && selectedFiles.length > 0 && (
                        <div className="mt-2">
                          <small className="text-muted">{t('createModal.selectedFiles')}</small>
                          <ul className="list-unstyled mt-1">
                            {selectedFiles.map((file, index) => (
                              <li key={index} className="d-flex align-items-center justify-content-between p-2 border rounded mb-2">
                                <div className="d-flex align-items-center">
                                  <i className="bi bi-paperclip me-2"></i>
                                  <span className="text-sm" dir="ltr">
                                    {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger"
                                  onClick={() => {
                                    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
                                  }}
                                  title={t('createModal.removeFile')}
                                  aria-label={t('createModal.removeFile')}
                                >
                                  <i className="fas fa-trash"></i>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div className="form-text">
                        {t('createModal.attachmentHint')}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowCreateModal(false)}
                  >
                    {t('createModal.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
                        {t('createModal.creating')}
                      </>
                    ) : (
                      <>
                        <i className="fas fa-save me-2" aria-hidden="true"></i>
                        {t('createModal.submit')}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Ticket Details Modal */}
      {showDetailsModal && selectedTicket && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-xl">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className="fas fa-ticket-alt me-2" aria-hidden="true"></i>
                  {t('detailsModal.title', { id: selectedTicket.id, subject: selectedTicket.subject })}
                </h5>
                <i className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600" onClick={() => setShowDetailsModal(false)}></i>
              </div>
              <div className="modal-body">
                <div className="row">
                  <div className="col-md-8">
                    <div className="card mb-3">
                      <div className="card-header">
                        <h6 className="mb-0">{t('detailsModal.sectionTitle')}</h6>
                      </div>
                      <div className="card-body">
                        <table className="table table-borderless table-sm">
                          <tbody>
                            <tr>
                              <td><strong>{t('detailsModal.subject')}</strong></td>
                              <td>{selectedTicket.subject}</td>
                            </tr>
                            <tr>
                              <td><strong>{t('detailsModal.category')}</strong></td>
                              <td>{translateTicketCategory(selectedTicket?.category ?? '')}</td>
                            </tr>
                            <tr>
                              <td><strong>{t('detailsModal.priority')}</strong></td>
                              <td>
                                <span className={`badge bg-${getPriorityColor(selectedTicket.priority)}`}>
                                  {ticketPriorityLabel(selectedTicket.priority)}
                                </span>
                              </td>
                            </tr>
                            <tr>
                              <td><strong>{t('detailsModal.status')}</strong></td>
                              <td>
                                <span className={`badge bg-${getStatusColor(selectedTicket.status)}`}>
                                  {ticketStatusLabel(selectedTicket.status)}
                                </span>
                              </td>
                            </tr>
                            <tr>
                              <td><strong>{t('detailsModal.created')}</strong></td>
                              <td>{formatDateTime(selectedTicket.created_at)}</td>
                            </tr>
                            {selectedTicket.updated_at && (
                              <tr>
                                <td><strong>{t('detailsModal.lastUpdated')}</strong></td>
                                <td>{formatDateTime(selectedTicket.updated_at)}</td>
                              </tr>
                            )}
                            {selectedTicket.assigned_to && (
                              <tr>
                                <td><strong>{t('detailsModal.assignedTo')}</strong></td>
                                <td dir="ltr">{selectedTicket.assigned_to}</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                        <div className="mt-3">
                          <strong>{t('detailsModal.description')}</strong>
                          <div className="mt-2 p-3 bg-light rounded">
                            {selectedTicket.description}
                          </div>
                        </div>

                        {/* Attachments Section */}
                        {selectedTicket.attachments && selectedTicket.attachments.length > 0 && (
                          <div className="mt-3">
                            <strong>{t('detailsModal.attachments')}</strong>
                            <div className="mt-2">
                              {selectedTicket.attachments.map((attachment) => (
                                <div key={attachment.id} className="d-flex align-items-center justify-content-between p-2 border rounded mb-2">
                                  <div className="d-flex align-items-center">
                                    <i className={`${getFileIcon(attachment.original_filename)} me-2 text-primary`}></i>
                                    <div>
                                      <div className="fw-medium" dir="ltr">{attachment.original_filename}</div>
                                      <small className="text-muted">
                                        {attachment.file_size_formatted} • {formatDateTime(attachment.created_at)}
                                      </small>
                                    </div>
                                  </div>
                                  <div className="d-flex gap-2">
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-outline-primary"
                                      onClick={() => downloadAttachment(attachment.id, attachment.original_filename)}
                                      title={t('detailsModal.download')}
                                      aria-label={t('detailsModal.download')}
                                    >
                                      <i className="bi bi-download"></i>
                                    </button>
                                    {attachment.is_visible_to_client && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-danger"
                                        onClick={() => deleteAttachment(attachment.id)}
                                        title={t('detailsModal.delete')}
                                        aria-label={t('detailsModal.delete')}
                                      >
                                        <i className="bi bi-trash"></i>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Notes Section */}
                    <div className="card">
                      <div className="card-header">
                        <h6 className="mb-0">{t('detailsModal.notesTitle')}</h6>
                      </div>
                      <div className="card-body">
                        {selectedTicket.notes && selectedTicket.notes.length > 0 ? (
                          <div className="notes-list mb-3" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                            {selectedTicket.notes.map((note) => (
                              <div key={note.id} className="note-item mb-3 p-3 border rounded">
                                <div className="d-flex justify-content-between mb-2">
                                  <strong dir="ltr">{note.created_by}</strong>
                                  <small className="text-muted">
                                    {formatDateTime(note.created_at)}
                                  </small>
                                </div>
                                <div>{note.content}</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-muted">{t('detailsModal.noNotes')}</p>
                        )}

                        {/* Add Note Form */}
                        {selectedTicket.status !== 'Closed' && (
                          <form onSubmit={handleAddNote}>
                            <div className="mb-3">
                              <label className="form-label">{t('detailsModal.addNoteLabel')}</label>
                              <textarea
                                className="form-control"
                                rows={3}
                                value={newNote}
                                onChange={(e) => setNewNote(e.target.value)}
                                placeholder={t('detailsModal.addNotePlaceholder')}
                              />
                            </div>
                            <button
                              type="submit"
                              className="btn btn-primary btn-sm"
                              disabled={loading || !newNote.trim()}
                            >
                              {loading ? (
                                <>
                                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
                                  {t('detailsModal.adding')}
                                </>
                              ) : (
                                <>
                                  <i className="fas fa-plus me-2" aria-hidden="true"></i>
                                  {t('detailsModal.addNote')}
                                </>
                              )}
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowDetailsModal(false)}
                >
                  {t('detailsModal.close')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Support;
