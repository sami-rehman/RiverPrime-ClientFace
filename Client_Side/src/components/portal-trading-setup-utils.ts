import {
  portalOfferAllowsCreateTradingAccount,
  type PortalClientStatusSnapshot,
  type PortalStatusOfferDetail,
} from './appropriateness-api';

export function deriveTradingAccountReadiness(status: PortalClientStatusSnapshot | null): {
  offerAndLeverageOk: boolean;
  firstDepositOk: boolean;
  canCreate: boolean;
  minFirstDeposit: number | null;
  needsOfferSelection: boolean;
} {
  if (!status) {
    return {
      offerAndLeverageOk: false,
      firstDepositOk: false,
      canCreate: false,
      minFirstDeposit: null,
      needsOfferSelection: true,
    };
  }
  const o = status.offer ?? null;
  const hasSelectedOffer = o != null;
  const offerAccepted =
    o?.accepted === true ||
    (status.offer_accepted !== false && (status.offer_accepted === true || hasSelectedOffer));
  const leverageAccepted =
    o?.accepted === true ||
    (status.leverage_accepted !== false && (status.leverage_accepted === true || hasSelectedOffer));
  const offerAndLeverageOk = offerAccepted && leverageAccepted;
  const firstDepositOk =
    o != null && (o.first_deposit_required !== true || o.first_deposit_met === true);
  let minFirstDeposit: number | null = null;
  if (typeof status.min_first_deposit === 'number') {
    minFirstDeposit = status.min_first_deposit;
  } else if (o?.min_first_deposit != null) {
    const n = Number(o.min_first_deposit);
    if (!Number.isNaN(n)) minFirstDeposit = n;
  }
  const legalOk = status.accept_legal_agreements !== false;
  const canCreate = legalOk && portalOfferAllowsCreateTradingAccount(status.offer);

  return {
    offerAndLeverageOk,
    firstDepositOk,
    canCreate,
    minFirstDeposit,
    needsOfferSelection: !hasSelectedOffer,
  };
}

export function formatOfferAcceptedAt(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function offerSummaryShows(offer: PortalStatusOfferDetail | null | undefined): boolean {
  if (!offer) return false;
  return (
    offer.title != null ||
    offer.offer_id != null ||
    offer.file_path != null ||
    offer.description != null
  );
}
