import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  checkProfileReadiness,
  checkProfileStatus,
  getClientCards,
  PSPProfileInfo,
  PSPCard
} from './pspApi';
import { PSPDepositModal } from './PSPDepositModal';
import { PSPWithdrawalModal } from './PSPWithdrawalModal';

interface PSPCardManagementProps {
  clientId: string;
  selectedWalletCurrency: string;
  onTransactionComplete: () => void;
}

export const PSPCardManagement: React.FC<PSPCardManagementProps> = ({
  clientId,
  selectedWalletCurrency,
  onTransactionComplete
}) => {
  const { t } = useTranslation('deposits');
  const [loading, setLoading] = useState(true);
  const [profileInfo, setProfileInfo] = useState<PSPProfileInfo | null>(null);
  const [profileActive, setProfileActive] = useState(false);
  const [cards, setCards] = useState<PSPCard[]>([]);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    loadPSPData();
  }, [clientId]);

  const loadPSPData = async () => {
    try {
      setLoading(true);
      
      // Check profile readiness
      const info = await checkProfileReadiness(clientId);
      setProfileInfo(info);
      
      if (info?.has_profile) {
        try {
          const status = await checkProfileStatus(clientId);
          setProfileActive(status?.active);

          if (status.active) {
            const cardsData = await getClientCards(clientId);
            setCards(cardsData?.cards || []);
          } else {
            setCards([]);
          }
        } catch (error) {
          console.error('Failed to check profile status:', error);
        }
      } else {
        setProfileActive(false);
        setCards([]);
      }
    }
    catch (error) {
      console.error('Failed to load PSP data:', error);
      setMessage({ type: 'error', text: t('gate2pay.psp.loadFailed') });
    }
    finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 me-3"></div>
          <span className="text-gray-600">{t('gate2pay.psp.loading')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-2xl border-0 shadow-sm">
      <div className="p-2">
        {/* Status Messages */}
        {message && (
          <div className={`p-4 rounded-2xl mb-4 ${
            message.type === 'success' ? 'bg-green-50 border border-green-200 text-green-700' :
            message.type === 'error' ? 'bg-red-50 border border-red-200 text-red-700' :
            'bg-blue-50 border border-blue-200 text-blue-700'
          }`}>
            <i className={`fas ${
              message.type === 'success' ? 'fa-check-circle' :
              message.type === 'error' ? 'fa-exclamation-triangle' :
              'fa-info-circle'
            } me-2`}></i>
            {message.text}
          </div>
        )}

        {/* Registered Cards section - profile status, cards, and actions inside */}
        {profileInfo && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 p-2">
              <div></div>
              <button
                type="button"
                className="inline-flex items-center rounded-xl border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-purple-600 shadow-sm transition-colors hover:bg-purple-50 hover:border-purple-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none"
                onClick={loadPSPData}
                disabled={actionLoading}
                aria-label={profileInfo.has_profile ? t('gate2pay.psp.refreshCardsAria') : t('gate2pay.psp.refreshProfileAria')}
              >
                <i className={`fas fa-sync-alt me-2 ${actionLoading ? 'fa-spin' : ''}`} aria-hidden />
                {t('gate2pay.psp.refresh')}
              </button>
            </div>

            {/* Two-column layout: card(s) left, status + actions right */}
            {profileActive && cards && cards.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start p-2">
                {/* Left: card visual + Card ID */}
                <div className="flex flex-col gap-3">
                  {cards.map((card) => (
                    <div key={card.id} className="flex flex-col">
                      <div
                        className="relative flex max-w-[340px] min-h-[200px] flex-col justify-between overflow-hidden rounded-2xl p-5 text-white/95 shadow-[0_12px_48px_rgba(0,0,0,0.2),0_0_0_1px_rgba(255,255,255,0.06)_inset] aspect-[1.586] bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950"
                        dir="ltr"
                      >
                        <div className="absolute left-0 right-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-60" aria-hidden />
                        <div>
                          <div
                            className="h-[32px] w-11 shrink-0 rounded-lg bg-gradient-to-br from-amber-500 via-amber-400 to-yellow-600 shadow-[0_2px_4px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.5)]"
                            aria-hidden
                          />
                          <div className="mt-4 mb-2 font-mono text-[1.05rem] font-semibold">
                            {card.cardNumber}
                          </div>
                        </div>
                        <div className="flex items-end justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="mb-0.5 text-[0.6rem] font-medium uppercase tracking-[0.18em] opacity-85">
                              {t('gate2pay.psp.validThru')}
                            </div>
                            <div className="text-xs tracking-wider">••/••</div>
                          </div>
                          <div className="relative h-7 w-11 shrink-0" aria-label={t('gate2pay.psp.mastercardAria')}>
                            <div className="absolute left-0 top-0 h-7 w-7 rounded-full bg-[#eb001b]" />
                            <div className="absolute left-4 top-0 h-7 w-7 rounded-full bg-[#f79e1b]" />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              
                <div className="flex flex-col gap-5 md:pt-1 px-6">
                  <div className="rounded-xl border border-gray-100 bg-gray-50/80 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">{t('gate2pay.psp.profileStatus')}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      {profileInfo.has_profile ? (
                        <>
                          <span className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
                            profileActive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                          }`}>
                            <i className={`fas ${profileActive ? 'fa-check-circle' : 'fa-times-circle'} text-base`} aria-hidden />
                            {profileActive ? t('gate2pay.psp.active') : t('gate2pay.psp.inactive')}
                          </span>
                          {profileInfo.customer_id && (
                            <span className="text-sm text-gray-600 font-medium">
                              {t('gate2pay.psp.customerId', { id: profileInfo.customer_id })}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700">
                          <i className="fas fa-user-slash text-gray-500" aria-hidden />
                          {t('gate2pay.psp.noProfile')}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      className="flex-1 min-w-0 border-0 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-emerald-700 hover:shadow focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-sm"
                      onClick={() => setShowDepositModal(true)}
                      disabled={cards?.length === 0}
                    >
                      <i className="fas fa-arrow-down text-sm" aria-hidden />
                      {t('gate2pay.psp.depositFunds')}
                    </button>
                    <button
                      type="button"
                      className="flex-1 min-w-0 border-0 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-amber-600 hover:shadow focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-sm"
                      onClick={() => setShowWithdrawalModal(true)}
                      disabled={cards?.length === 0}
                    >
                      <i className="fas fa-arrow-up text-sm" aria-hidden />
                      {t('gate2pay.psp.withdrawFunds')}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid items-start px-2">
                {/* No cards or inactive: stacked layout with status bar */}
                {profileInfo.has_profile && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/80 px-4 py-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">{t('gate2pay.psp.profileStatus')}</span>
                      {profileActive ? (
                        <>
                          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700">
                            <i className="fas fa-check-circle" aria-hidden />{t('gate2pay.psp.active')}
                          </span>
                          {profileInfo.customer_id && (
                            <span className="text-sm text-gray-600">{t('gate2pay.psp.customerId', { id: profileInfo.customer_id })}</span>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-2 rounded-full bg-red-50 px-4 py-2 text-sm font-medium text-red-700">
                          <i className="fas fa-times-circle" aria-hidden />{t('gate2pay.psp.inactive')}
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {!profileInfo.has_profile && (
                  <div className="mb-2 rounded-2xl border border-gray-100 bg-white px-3 py-2 shadow-sm">
                    <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                      {t('gate2pay.psp.pspProfileShort')}
                    </div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                      <i className="fas fa-user-slash text-gray-500" aria-hidden />
                      {t('gate2pay.psp.noProfile')}
                    </div>
                    <div className="text-xs text-gray-600">
                      {t('gate2pay.psp.noProfileFound')}
                    </div>
                  </div>
                )}
                {profileActive && cards?.length === 0 && (
                  <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/50 py-12 text-center">
                    <span className="flex justify-center mb-3">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                        <i className="fas fa-credit-card text-xl" aria-hidden />
                      </span>
                    </span>
                    <p className="text-base font-medium text-gray-600">{t('gate2pay.psp.noCardsTitle')}</p>
                    <p className="mt-1 text-sm text-gray-400">{t('gate2pay.psp.noCardsHint')}</p>
                  </div>
                )}
                {!profileActive && profileInfo?.has_profile && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 py-6 text-center">
                    <p className="text-sm font-medium text-amber-800">{t('gate2pay.psp.activateProfileTitle')}</p>
                  </div>
                )}
                {profileActive && cards?.length === 0 && (
                  <div className="mt-5 flex flex-col sm:flex-row gap-3">
                    <button type="button" className="flex-1 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white opacity-50 cursor-not-allowed" disabled>
                      <i className="fas fa-arrow-down me-2" aria-hidden />{t('gate2pay.psp.depositFunds')}
                    </button>
                    <button type="button" className="flex-1 rounded-xl bg-amber-500 px-5 py-3.5 text-sm font-semibold text-white opacity-50 cursor-not-allowed" disabled>
                      <i className="fas fa-arrow-up me-2" aria-hidden />{t('gate2pay.psp.withdrawFunds')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!profileActive && profileInfo?.has_profile && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-4 text-center">
            <i className="fas fa-exclamation-triangle text-yellow-600 text-2xl mb-2"></i>
            <p className="text-yellow-800 font-medium">{t('gate2pay.psp.profileInactiveTitle')}</p>
            <p className="text-yellow-600 text-sm mt-1">
              {t('gate2pay.psp.profileInactiveBody')}
            </p>
          </div>
        )}
      </div>

      {/* Modals */}
      {showDepositModal && (
        <PSPDepositModal
          clientId={clientId}
          cards={cards}
          currency={selectedWalletCurrency}
          onClose={() => setShowDepositModal(false)}
          onSuccess={() => {
            setShowDepositModal(false);
            onTransactionComplete();
            setMessage({ type: 'success', text: t('gate2pay.psp.depositSuccess') });
          }}
        />
      )}

      {showWithdrawalModal && (
        <PSPWithdrawalModal
          clientId={clientId}
          cards={cards}
          currency={selectedWalletCurrency}
          onClose={() => setShowWithdrawalModal(false)}
          onSuccess={() => {
            setShowWithdrawalModal(false);
            onTransactionComplete();
            setMessage({ type: 'success', text: t('gate2pay.psp.withdrawalSuccess') });
          }}
        />
      )}
    </div>
  );
};
