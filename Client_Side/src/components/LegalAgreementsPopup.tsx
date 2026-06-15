import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { acceptLegalAgreements } from "./appropriateness-api";
import useSettings from "../hooks/useSettings";
import { api, endpoints } from "../api";
import toast from "react-hot-toast";

export interface LegalAgreementsPopupProps {
  open: boolean;
  onConfirm?: () => void;
  onClose?: () => void;
}

const LegalAgreementsPopup: React.FC<LegalAgreementsPopupProps> = ({
  open,
  onConfirm,
  onClose,
}) => {
  const { t } = useTranslation("portal");
  const [legalAgreementAccepted, setLegalAgreementAccepted] = useState(false);
  const [legalAgreementError, setLegalAgreementError] = useState<string>("");
  const [isAcceptingAgreements, setIsAcceptingAgreements] = useState(false);
  const [kycAgreementsEn, setKycAgreementsEn] = useState<
    { id: string; displayName: string; url: string }[]
  >([]);
  const [kycAgreementsAr, setKycAgreementsAr] = useState<
    { id: string; displayName: string; url: string }[]
  >([]);
  const [agreementsLoading, setAgreementsLoading] = useState(false);

  const { settings } = useSettings();
  const clientType =
    JSON.parse(localStorage.getItem("client_data") || "{}")?.client_type ||
    "individual";

  const handleConfirm = async () => {
    if (!legalAgreementAccepted) {
      const msg = t("legalAgreements.mustAccept");
      setLegalAgreementError(msg);
      toast.error(msg);
      return;
    }
    setLegalAgreementError("");
    try {
      setIsAcceptingAgreements(true);
      await acceptLegalAgreements();
      setLegalAgreementAccepted(false);
      onConfirm?.();
    } catch (error) {
      console.error("Failed to accept legal agreements:", error);
      const message =
        error instanceof Error
          ? error.message
          : t("legalAgreements.acceptFailed");
      setLegalAgreementError(message);
      toast.error(message);
    } finally {
      setIsAcceptingAgreements(false);
    }
  };

  useEffect(() => {
    if (!open || !settings?.general?.backendUrl) return;
    const baseUrl = settings.general.backendUrl;
    const transform = (files: any[], lang: string) =>
      (files || []).map((file: any) => ({
        id: `${lang}-${(file.id || file.filename || "")
          .replace(".pdf", "")
          .replace(/_|-/g, "")
          .toLowerCase()}`,
        displayName:
          file.displayName ||
          file.filename
            ?.replace(".pdf", "")
            .replace(/_/g, " ")
            .replace(/-/g, " ") ||
          t("legalAgreements.documentFallback"),
        url: `${baseUrl}${file.url}`,
      }));

    const fetchAgreements = async () => {
      try {
        setAgreementsLoading(true);
        const [enRes, arRes] = await Promise.all([
          api.get(
            endpoints.kycAgreements.public(clientType, "en"),
          ),
          api.get(
            endpoints.kycAgreements.public(clientType, "ar"),
          ),
        ]);
        
        setKycAgreementsEn(transform(enRes?.files || [], "en"));
        setKycAgreementsAr(transform(arRes?.files || [], "ar"));
      } catch (error) {
        console.error("Error fetching KYC agreements:", error);
      } finally {
        setAgreementsLoading(false);
      }
    };
    fetchAgreements();
  }, [open, settings?.general?.backendUrl, clientType, t]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl shadow-2xl bg-white p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-agreements-title"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2
            id="legal-agreements-title"
            className="min-w-0 flex-1 text-xl font-bold text-gray-900"
          >
            {t("legalAgreements.title")}
          </h2>
          <button
            type="button"
            className="btn btn-link p-0 ms-2 text-danger lh-1 border-0 flex-shrink-0"
            onClick={() => onClose?.()}
            aria-label={t("legalAgreements.closeAria")}
          >
            <i className="fas fa-times text-lg" aria-hidden />
          </button>
        </div>
        <p className="text-gray-700 text-sm mb-4">
          {t("legalAgreements.riskIntro")}
        </p>

        {agreementsLoading ? (
          <div className="text-center py-6 mb-4">
            <div className="inline-block animate-spin rounded-full border-4 border-gray-300 border-t-blue-600 w-8 h-8 mb-2" />
            <p className="text-gray-600 text-sm">{t("legalAgreements.loading")}</p>
          </div>
        ) : (
          <div
            className={`rounded-lg p-3 border border-gray-200 mb-4 transition-colors ${
              legalAgreementAccepted ? "bg-green-50" : "bg-gray-50"
            }`}
          >
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={legalAgreementAccepted}
                onChange={(e) => {
                  setLegalAgreementAccepted(e.target.checked);
                  if (legalAgreementError) setLegalAgreementError("");
                }}
                className="mt-0.5 w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-blue-500 flex-shrink-0"
                aria-label={t("legalAgreements.checkboxAria")}
              />
              <span className="text-sm text-gray-700">
                {t("legalAgreements.checkboxEn")}
                <span className="text-red-500"> *</span>
                <span className="block mt-0.5 text-gray-600">
                  {t("legalAgreements.checkboxAr")}
                </span>
                {(kycAgreementsEn.length > 0 || kycAgreementsAr.length > 0) && (
                  <div>
                    {kycAgreementsEn.length > 0 && (
                      <div>
                        <span className="font-medium text-gray-700">
                          {t("legalAgreements.englishLinks")}{" "}
                        </span>
                        {kycAgreementsEn.map((agreement, index) => (
                          <span key={agreement.id}>
                            <a
                              href={agreement.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:text-blue-800 underline"
                            >
                              {agreement.displayName}
                            </a>
                            {index < kycAgreementsEn.length - 1 && ", "}
                          </span>
                        ))}
                      </div>
                    )}
                    {kycAgreementsAr.length > 0 && (
                      <div>
                        <span className="font-medium text-gray-700">
                          {t("legalAgreements.arabicLinks")}{" "}
                        </span>
                        {kycAgreementsAr.map((agreement, index) => (
                          <span key={agreement.id}>
                            <a
                              href={agreement.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:text-blue-800 underline"
                            >
                              {agreement.displayName}
                            </a>
                            {index < kycAgreementsAr.length - 1 && ", "}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </span>
            </label>
          </div>
        )}

        {legalAgreementError && (
          <div className="bg-red-50 border-l-4 border-red-400 rounded-lg px-2 py-1.5 mb-4">
            <span className="text-red-800 text-sm">
              {legalAgreementError}
            </span>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isAcceptingAgreements || agreementsLoading}
            className="px-4 py-2 bg-blue-600  border-0 text-white rounded-lg font-semibold text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isAcceptingAgreements && (
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
            )}
            {isAcceptingAgreements ? t("legalAgreements.submitting") : t("legalAgreements.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default LegalAgreementsPopup;
