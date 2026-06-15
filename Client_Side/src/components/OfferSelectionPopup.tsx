import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  fetchPortalOffers,
  acceptPortalOfferLeverage,
  type PortalOffer,
} from "./appropriateness-api";
import toast from "react-hot-toast";
import { getFullUrl } from "../api";
import { getDefaultBackendOriginSync } from "../api/config";

export interface OfferSelectionPopupProps {
  open: boolean;
  onConfirm?: () => void;
  /** Close without accepting (backdrop / header). Omit to keep modal non-dismissible. */
  onClose?: () => void;
  /** Pre-select this offer when the list loads (e.g. current offer for “change offer”). */
  preferOfferId?: number | null;
  /** Post-login “no offer yet” flow title copy. */
  headerVariant?: "default" | "choose-account-type" | "create-mt5";
}

function documentUrl(baseUrl: string, filePath: string): string {
  return getFullUrl(filePath, baseUrl);
}

function leverageDocumentUrl(baseUrl: string, offer: PortalOffer): string | null {
  if (!offer.has_leverage_document) return null;
  if (offer.leverage_file_url) {
    const u = offer.leverage_file_url.trim();
    if (/^https?:\/\//i.test(u)) return u;
    return documentUrl(baseUrl, u);
  }
  return null;
}

function formatDeposit(value: number | null | undefined): string | null {
  if (value == null) return null;
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const OfferSelectionPopup: React.FC<OfferSelectionPopupProps> = ({
  open,
  onConfirm,
  onClose,
  preferOfferId = null,
  headerVariant = "default",
}) => {
  const { t } = useTranslation("trading");
  const [offers, setOffers] = useState<PortalOffer[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const baseUrl = getDefaultBackendOriginSync();

  const loadOffers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const list = await fetchPortalOffers();
      const sorted = [...list].sort((a, b) => {
        if (a.is_selected !== b.is_selected) return a.is_selected ? -1 : 1;
        return a.title.localeCompare(b.title);
      });
      setOffers(sorted);
      const preselect =
        preferOfferId != null && sorted.some((o) => o.offer_id === preferOfferId)
          ? preferOfferId
          : null;
      setSelectedId(preselect);
      setAcceptedTerms(false);
    } catch (e) {
      console.error("Failed to load offers:", e);
      const msg =
        e instanceof Error ? e.message : t("errors.loadOffers");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [preferOfferId, t]);

  useEffect(() => {
    if (!open) {
      setSelectedId(null);
      setAcceptedTerms(false);
      setError("");
      setOffers([]);
      return;
    }
    loadOffers();
  }, [open, loadOffers]);

  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const selected = useMemo(
    () => offers.find((o) => o.offer_id === selectedId) ?? null,
    [offers, selectedId]
  );

  const handlePickOffer = (id: number) => {
    setSelectedId(id);
    setAcceptedTerms(false);
    setError("");
  };

  const handleAccept = async () => {
    if (!selected) return;
    if (!acceptedTerms) {
      const msg = t("offerPopup.errors.mustAccept");
      setError(msg);
      toast.error(msg);
      return;
    }
    setError("");
    try {
      setSubmitting(true);
      await acceptPortalOfferLeverage(selected.offer_id);
      setAcceptedTerms(false);
      setSelectedId(null);
      toast.success(t("offerPopup.success.accepted"));
      onConfirm?.();
    } catch (e) {
      console.error("Failed to accept offer:", e);
      const msg =
        e instanceof Error ? e.message : t("offerPopup.errors.acceptFailed");
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const offerUrl = selected ? documentUrl(baseUrl, selected.file_path) : "";
  const levUrl = selected ? leverageDocumentUrl(baseUrl, selected) : null;
  const depositStr = selected ? formatDeposit(selected.min_first_deposit) : null;
  const isChangeOfferFlow = preferOfferId != null;
  const isChooseAccountType = headerVariant === "choose-account-type";
  const isCreateMt5Flow = headerVariant === "create-mt5";

  const headerTitleKey = isChooseAccountType
    ? "chooseAccountType"
    : isCreateMt5Flow
      ? "createMt5"
      : isChangeOfferFlow
        ? "changeOffer"
        : "default";
  const subtitleTitleKey = headerTitleKey;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-sm"
      onClick={onClose ? () => onClose() : undefined}
      role={onClose ? "presentation" : undefined}
    >
      <div
        className="flex w-full max-w-4xl max-h-[min(88vh,600px)] flex-col overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-200/90"
        role="dialog"
        aria-labelledby="offer-popup-title"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — compact strip */}
        <header className="relative flex-shrink-0 border-b border-slate-200 bg-slate-50/90 px-4 py-3 pe-14 sm:px-5 sm:py-3.5 sm:pe-28">
          <button
            type="button"
            className="absolute end-2 top-2.5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-40 sm:end-3 sm:top-3 sm:px-3 sm:text-sm"
            onClick={() => onClose?.()}
            disabled={!onClose}
            aria-label={t("aria.closeDialog")}
          >
            <span>{t("offerPopup.close")}</span>
            <i className="fas fa-times text-[11px] sm:text-xs" aria-hidden />
          </button>
          <div className="flex items-start gap-3 sm:items-center">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm"
              aria-hidden
            >
              <i className="fas fa-gift text-base" />
            </div>
            <div className="min-w-0 flex-1">
              <span
                className="text-balance text-lg font-bold leading-snug text-slate-900 sm:text-xl"
                id="offer-popup-title"
              >
                {t(`offerPopup.headers.${headerTitleKey}`)}
              </span>
              <div className="mt-0.5 text-xs leading-snug text-slate-600 sm:text-[13px] sm:leading-normal">
                {t(`offerPopup.subtitles.${subtitleTitleKey}`)}
              </div>
            </div>
          </div>
        </header>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
              <p className="mt-3 text-xs font-medium text-slate-600">
                {t("offerPopup.loadingOffers")}
              </p>
            </div>
          ) : offers.length === 0 ? (
            error ? (
              <div className="flex flex-col items-center rounded-lg border border-red-100 bg-red-50/50 py-8 text-center">
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600">
                  <i className="fas fa-triangle-exclamation text-sm" />
                </div>
                <p className="max-w-md px-3 text-xs font-medium text-red-900 sm:text-sm">{error}</p>
              </div>
            ) : (
              <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-200 bg-slate-50/80 py-10 text-center">
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-200/80 text-slate-500">
                  <i className="fas fa-inbox text-sm" />
                </div>
                <p className="max-w-sm px-2 text-xs text-slate-600 sm:text-sm">
                  {t("offerPopup.noOffersBody")}
                </p>
              </div>
            )
          ) : (
            <>
              <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-blue-600">
                {t("offerPopup.availableOffers")}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {offers.map((o) => {
                  const isActive = selectedId === o.offer_id;
                  const dep = formatDeposit(o.min_first_deposit);
                  return (
                    <button
                      key={o.offer_id}
                      type="button"
                      onClick={() => handlePickOffer(o.offer_id)}
                      className={`group box-border flex w-full flex-col rounded-lg border-2 border-solid px-3 py-2 text-left transition-colors ${
                        isActive
                          ? "border-green-600 bg-green-50/80 shadow-lg"
                          : "border-slate-200 bg-white/80 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start items-center gap-2.5">
                        
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                            isActive
                              ? "border-green-600 bg-green-600 text-white"
                              : "border-slate-300 bg-white/80"
                          }`}
                          aria-hidden
                        >
                          {isActive && <i className="fas fa-check text-base" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="text-sm font-semibold text-slate-900">{o.title}</span>
                          <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-600">
                            {o.description}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {dep && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
                            <i className="fas fa-coins text-[10px] text-red-400" />
                            {t("offerPopup.badges.min")} {dep}
                          </span>
                        )}
                        {o.has_leverage_document && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900/90 ring-1 ring-amber-200/70">
                            <i className="fas fa-scale-balanced text-[10px] text-amber-600/90" />
                            {t("offerPopup.badges.leverage")}
                          </span>
                        )}
                        {o.is_selected && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-100/90 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                            <i className="fas fa-bookmark text-[10px] text-blue-600" />
                            {t("offerPopup.badges.saved")}
                          </span>
                        )}
                        {o.is_accepted && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200/70">
                            <i className="fas fa-circle-check text-[10px] text-emerald-600" />
                            {t("offerPopup.badges.accepted")}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3">
                <div className="border-t border-slate-200 pt-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {t("offerPopup.reviewAccept")}
                  </p>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2">
                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                      {selected && offerUrl ? (
                        <a
                          href={offerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-sm transition hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-800 sm:flex-initial"
                        >
                          <i className="fas fa-file-pdf text-red-500" />
                          {t("offerPopup.offerPdf")}
                          <i className="fas fa-arrow-up-right-from-square text-[10px] text-slate-400" />
                        </a>
                      ) : (
                        <span
                          className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-md border border-dashed border-slate-200 bg-slate-100/90 px-3 py-2 text-xs font-medium text-slate-400 sm:flex-initial"
                          title={t("offerPopup.selectOfferForDocs")}
                        >
                          <i className="fas fa-file-pdf text-slate-300" />
                          {t("offerPopup.offerPdf")}
                          <i className="fas fa-lock text-[10px] text-slate-300" />
                        </span>
                      )}
                      {!selected ? (
                        <span
                          className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-md border border-dashed border-slate-200 bg-slate-100/90 px-3 py-2 text-xs font-medium text-slate-400 sm:flex-initial"
                          title={t("offerPopup.selectOfferForDocs")}
                        >
                          <i className="fas fa-file-contract text-slate-300" />
                          {t("offerPopup.leveragePdf")}
                          <i className="fas fa-lock text-[10px] text-slate-300" />
                        </span>
                      ) : (
                        selected.has_leverage_document && (
                          <>
                            {levUrl ? (
                              <a
                                href={levUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-sm transition hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-800 sm:flex-initial"
                              >
                                <i className="fas fa-file-contract text-amber-600" />
                                {t("offerPopup.leveragePdf")}
                                <i className="fas fa-arrow-up-right-from-square text-[10px] text-slate-400" />
                              </a>
                            ) : (
                              <span className="inline-flex flex-1 items-center gap-2 rounded-md border border-dashed border-slate-200 bg-white/90 px-3 py-2 text-xs text-slate-500 sm:flex-initial">
                                <i className="fas fa-file-contract text-slate-400" />
                                {t("offerPopup.leverageEmailNote", {
                                  name: selected.leverage_file_name || t("offerPopup.badges.leverage"),
                                })}
                              </span>
                            )}
                          </>
                        )
                      )}
                      {depositStr ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
                          <i className="fas fa-coins text-[10px] text-red-400" />
                          {t("offerPopup.minimumDeposit", { amount: depositStr })}
                        </span>
                      ) : (
                        !selected && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-200 bg-white/80 px-2 py-0.5 text-[11px] text-slate-400">
                            <i className="fas fa-coins text-[10px] text-slate-300" />
                            {t("offerPopup.minimumDepositSelect")}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className={`rounded-lg border p-2 transition-colors ${
                    acceptedTerms && selected
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-200 bg-white"
                  } ${!selected ? "bg-slate-50/50" : ""}`}
                >
                  <label
                    className={`flex items-start gap-2.5 ${selected ? "cursor-pointer" : "cursor-not-allowed"}`}
                  >
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      disabled={!selected}
                      onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        if (error) setError("");
                      }}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label={t("aria.acceptTerms")}
                    />
                    <span
                      className={`text-xs leading-snug sm:text-sm sm:leading-snug ${selected ? "text-slate-700" : "text-slate-400"}`}
                    >
                      {selected ? (
                        <>
                          {selected.has_leverage_document
                            ? t("offerPopup.checkboxOfferAndLeverage")
                            : t("offerPopup.checkboxOfferOnly")}
                          <span className="text-red-500"> *</span>
                        </>
                      ) : (
                        <>
                          {t("offerPopup.checkboxNone")}
                          <span className="text-red-500"> *</span>
                        </>
                      )}
                    </span>
                  </label>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!loading && offers.length > 0 && (
          <div
            className={`flex flex-shrink-0 flex-col gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-2 sm:flex-row sm:items-center sm:px-5 ${
              error ? "sm:justify-between" : "sm:justify-end"
            }`}
          >
            {error && (
              <div className="flex min-w-0 flex-1 items-start gap-2 rounded-md bg-red-50 px-2.5 py-1.5 text-xs text-red-800 ring-1 ring-red-100 sm:max-w-[60%]">
                <i className="fas fa-circle-exclamation mt-0.5 shrink-0 text-[10px]" />
                <span>{error}</span>
              </div>
            )}
            <button
              type="button"
              onClick={handleAccept}
              disabled={submitting || !selected || !acceptedTerms}
              className="inline-flex w-full border-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:shrink-0"
            >
              {submitting ? (
                <>
                  <span className="h-3.5 w-3.5  animate-spin rounded-full border-2 border-white border-t-transparent" />
                  {t("offerPopup.submitting")}
                </>
              ) : (
                <>
                  <i className="fas fa-check text-[11px]" />
                  {isCreateMt5Flow
                    ? t("offerPopup.acceptCreate")
                    : t("offerPopup.acceptContinue")}
                </>
              )}
            </button>
          </div>
        )}

      </div>
    </div>
  );
};

export default OfferSelectionPopup;
