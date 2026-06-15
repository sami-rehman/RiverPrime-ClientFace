import React from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/i18n';
import type { CliqAlias } from '../../utils/cliqAliasService';
import { getCliqAliasStatusBadge } from './statusBadges';

export interface CliqAliasListBlockProps {
  cliqAliases: CliqAlias[];
  onEdit: (row: CliqAlias) => void;
  onDelete: (row: CliqAlias) => void;
}

const CliqAliasListBlock: React.FC<CliqAliasListBlockProps> = ({
  cliqAliases,
  onEdit,
  onDelete,
}) => {
  const { t } = useTranslation('deposits');

  if (cliqAliases.length === 0) {
    return null;
  }

  return (
    <div className="cliq-aliases-list mb-4">
      <h6 className="text-muted mb-2">
        <i className="fas fa-mobile-alt me-2" />
        {t('cliqList.title')}
        <span className="text-muted small fw-normal ms-2">
          {t('cliqList.subtitle')}
        </span>
      </h6>
      {cliqAliases.map((row) => {
        const isPending = row.approvalStatus === 'pending';
        const canEdit = isPending;
        const aliasTypeLabel = row.aliasType === 'mobile' ? t('cliqList.mobile') : t('cliqList.alias');
        return (
          <div
            key={row.id}
            className={`bank-account-card mb-2 ${row.approvalStatus === 'rejected' || row.approvalStatus === 'pending' ? 'opacity-80' : ''}`}
          >
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 p-2">
              <div className="min-w-0">
                <div className="d-flex align-items-center flex-wrap gap-1">
                  <i className="fas fa-bolt text-primary" aria-hidden />
                  <strong dir="ltr">
                    {t('cliqList.aliasValue', { type: aliasTypeLabel, value: row.aliasValue })}
                  </strong>
                  {getCliqAliasStatusBadge(row)}
                </div>
                {row.approvalStatus === 'rejected' && row.approvalReason && (
                  <small className="text-danger d-block mt-1">
                    <i className="fas fa-exclamation-triangle me-1" />
                    {row.approvalReason}
                  </small>
                )}
                {row.approvedBy && row.approvedAt && row.approvalStatus === 'approved' && (
                  <small className="text-muted d-block mt-1">
                    {t('cliqList.approvedBy', {
                      name: row.approvedBy,
                      date: new Date(row.approvedAt).toLocaleString(i18n.language),
                    })}
                  </small>
                )}
                <small className="text-muted d-block">
                  {t('cliqList.added', { date: new Date(row.createdAt).toLocaleDateString(i18n.language) })}
                </small>
              </div>
              <div className="d-flex flex-shrink-0 gap-1">
                {canEdit && (
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => onEdit(row)}
                  >
                    {t('cliqList.edit')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm"
                  onClick={() => onDelete(row)}
                >
                  {t('cliqList.remove')}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default CliqAliasListBlock;
