import { API_PREFIX } from '../api';

// Inactivity timeout settings
export const DEFAULT_TIMEOUT = 10 * 60 * 1000; // 10 minutes
export const DEFAULT_WARNING_TIME = 2 * 60 * 1000; // 2 minutes 

export const MT5_PASSWORD_MIN_LENGTH = 8;
export const ACTION_OTP_PURPOSE = 'mt5_password_change';
export const CODE_EXPIRY_SECONDS = 600;
export const MT5_MODAL_TOAST_ID = 'mt5-password-modal';
interface Settings {
  general?: {
    companyName?: string;
    logoUrl?: string;
    backendUrl?: string;
  };
}

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
};

export const FALLBACK_SETTINGS = {
  general: {
    companyName: 'Forex CRM',
    logoUrl: '',
    faviconUrl: '',
    siteTitle: 'Forex CRM',
  },
};

/** Set after login when API indicates the client must change password before using the portal. */
export const FORCE_PASSWORD_CHANGE_KEY = 'force_password_change';

/** True if a forced password change must happen before any other portal onboarding (e.g. appropriateness questionnaire). */
export function isForcePasswordChangePending(): boolean {
  if (localStorage.getItem(FORCE_PASSWORD_CHANGE_KEY) === '1') {
    return true;
  }
  try {
    const raw = localStorage.getItem('client_data');
    if (!raw) return false;
    const client = JSON.parse(raw) as { force_password_change?: boolean };
    if (client?.force_password_change === true) {
      localStorage.setItem(FORCE_PASSWORD_CHANGE_KEY, '1');
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function clearForcePasswordChangeFromStorage(): void {
  localStorage.removeItem(FORCE_PASSWORD_CHANGE_KEY);
  const raw = localStorage.getItem('client_data');
  if (!raw) return;
  try {
    const client = JSON.parse(raw) as Record<string, unknown>;
    if (client && typeof client === 'object') {
      delete client.force_password_change;
      localStorage.setItem('client_data', JSON.stringify(client));
    }
  } catch {
    // ignore corrupt client_data
  }
}

export const getCompanyName = (settings: Settings | null | undefined): string => {
  return settings?.general?.companyName || 'Forex CRM';
};

export const getCompanyLogo = (settings: Settings | null | undefined): string => {
  if (settings?.general?.logoUrl) {
    if (settings.general.logoUrl.startsWith('/')) {
      const backendUrl = settings.general.backendUrl;
      const fullUrl = `${backendUrl}${API_PREFIX}/${settings.general.logoUrl}`;
      return fullUrl;
    }
    return settings.general.logoUrl;
  }
  return '/static/img/logo.png';
};


export const ERROR_BOUNDARY = {
  logPrefix: 'ErrorBoundary caught an error:',
  fallbackTitle: 'Something went wrong',
  fallbackDescription: "This component encountered an error and couldn't load properly.",
} as const;

export const COUNTRIES = [
  { "country": "Afghanistan", "phoneCode": "+93" },
  { "country": "Albania", "phoneCode": "+355" },
  { "country": "Algeria", "phoneCode": "+213" },
  { "country": "American Samoa", "phoneCode": "+1684" },
  { "country": "Andorra", "phoneCode": "+376" },
  { "country": "Angola", "phoneCode": "+244" },
  { "country": "Anguilla", "phoneCode": "+1264" },
  { "country": "Antarctica", "phoneCode": "+672" },
  { "country": "Antigua and Barbuda", "phoneCode": "+1268" },
  { "country": "Argentina", "phoneCode": "+54" },
  { "country": "Armenia", "phoneCode": "+374" },
  { "country": "Aruba", "phoneCode": "+297" },
  { "country": "Ascension Island", "phoneCode": "+247" },
  { "country": "Australia", "phoneCode": "+61" },
  { "country": "Austria", "phoneCode": "+43" },
  { "country": "Azerbaijan", "phoneCode": "+994" },
  { "country": "Bahamas", "phoneCode": "+1242" },
  { "country": "Bahrain", "phoneCode": "+973" },
  { "country": "Bangladesh", "phoneCode": "+880" },
  { "country": "Barbados", "phoneCode": "+1246" },
  { "country": "Belarus", "phoneCode": "+375" },
  { "country": "Belgium", "phoneCode": "+32" },
  { "country": "Belize", "phoneCode": "+501" },
  { "country": "Benin", "phoneCode": "+229" },
  { "country": "Bermuda", "phoneCode": "+1441" },
  { "country": "Bhutan", "phoneCode": "+975" },
  { "country": "Bolivia", "phoneCode": "+591" },
  { "country": "Bonaire", "phoneCode": "+599" },
  { "country": "Bosnia and Herzegovina", "phoneCode": "+387" },
  { "country": "Botswana", "phoneCode": "+267" },
  { "country": "Brazil", "phoneCode": "+55" },
  { "country": "British Indian Ocean Territory", "phoneCode": "+246" },
  { "country": "Brunei Darussalam", "phoneCode": "+673" },
  { "country": "Bulgaria", "phoneCode": "+359" },
  { "country": "Burkina Faso", "phoneCode": "+226" },
  { "country": "Burundi", "phoneCode": "+257" },
  { "country": "Cambodia", "phoneCode": "+855" },
  { "country": "Cameroon", "phoneCode": "+237" },
  { "country": "Cape Verde", "phoneCode": "+238" },
  { "country": "Cayman Islands", "phoneCode": "+1345" },
  { "country": "Central African Republic", "phoneCode": "+236" },
  { "country": "Chad", "phoneCode": "+235" },
  { "country": "Channel Islands", "phoneCode": "+44" },
  { "country": "Chile", "phoneCode": "+56" },
  { "country": "China", "phoneCode": "+86" },
  { "country": "Christmas Island", "phoneCode": "+61" },
  { "country": "Cocos (Keeling) Islands", "phoneCode": "+61" },
  { "country": "Colombia", "phoneCode": "+57" },
  { "country": "Comoros", "phoneCode": "+269" },
  { "country": "Congo", "phoneCode": "+242" },
  { "country": "Cook Islands", "phoneCode": "+682" },
  { "country": "Costa Rica", "phoneCode": "+506" },
  { "country": "Croatia", "phoneCode": "+385" },
  { "country": "Cuba", "phoneCode": "+53" },
  { "country": "Cyprus", "phoneCode": "+357" },
  { "country": "Czech Republic", "phoneCode": "+420" },
  { "country": "Denmark", "phoneCode": "+45" },
  { "country": "Djibouti", "phoneCode": "+253" },
  { "country": "Dominica", "phoneCode": "+1767" },
  { "country": "Dominican Republic", "phoneCode": "+1809" },
  { "country": "East Timor (Timor-Leste)", "phoneCode": "+670" },
  { "country": "Ecuador", "phoneCode": "+593" },
  { "country": "Egypt", "phoneCode": "+20" },
  { "country": "El Salvador", "phoneCode": "+503" },
  { "country": "Equatorial Guinea", "phoneCode": "+240" },
  { "country": "Eritrea", "phoneCode": "+291" },
  { "country": "Estonia", "phoneCode": "+372" },
  { "country": "Ethiopia", "phoneCode": "+251" },
  { "country": "Falkland Islands", "phoneCode": "+500" },
  { "country": "Faroe Islands", "phoneCode": "+298" },
  { "country": "Federal States of Micronesia", "phoneCode": "+691" },
  { "country": "Fiji", "phoneCode": "+679" },
  { "country": "Finland", "phoneCode": "+358" },
  { "country": "France", "phoneCode": "+33" },
  { "country": "French Guiana", "phoneCode": "+594" },
  { "country": "French Polynesia", "phoneCode": "+689" },
  { "country": "French Southern Territories", "phoneCode": "+262" },
  { "country": "Gabon", "phoneCode": "+241" },
  { "country": "Gambia", "phoneCode": "+220" },
  { "country": "Georgia", "phoneCode": "+995" },
  { "country": "Germany", "phoneCode": "+49" },
  { "country": "Ghana", "phoneCode": "+233" },
  { "country": "Gibraltar", "phoneCode": "+350" },
  { "country": "Greece", "phoneCode": "+30" },
  { "country": "Greenland", "phoneCode": "+299" },
  { "country": "Grenada", "phoneCode": "+1473" },
  { "country": "Guadeloupe", "phoneCode": "+590" },
  { "country": "Guam", "phoneCode": "+1671" },
  { "country": "Guatemala", "phoneCode": "+502" },
  { "country": "Guernsey", "phoneCode": "+44" },
  { "country": "Guinea", "phoneCode": "+224" },
  { "country": "Guinea-Bissau", "phoneCode": "+245" },
  { "country": "Guyana", "phoneCode": "+592" },
  { "country": "Haiti", "phoneCode": "+509" },
  { "country": "Heard and McDonald Islands", "phoneCode": "+672" },
  { "country": "Honduras", "phoneCode": "+504" },
  { "country": "Hong Kong", "phoneCode": "+852" },
  { "country": "Hungary", "phoneCode": "+36" },
  { "country": "Iceland", "phoneCode": "+354" },
  { "country": "India", "phoneCode": "+91" },
  { "country": "Indonesia", "phoneCode": "+62" },
  { "country": "Iraq", "phoneCode": "+964" },
  { "country": "Ireland", "phoneCode": "+353" },
  { "country": "Isle of Man", "phoneCode": "+44" },
  { "country": "Israel", "phoneCode": "+972" },
  { "country": "Italy", "phoneCode": "+39" },
  { "country": "Ivory Coast", "phoneCode": "+225" },
  { "country": "Jamaica", "phoneCode": "+1876" },
  { "country": "Jersey", "phoneCode": "+44" },
  { "country": "Jordan", "phoneCode": "+962" },
  { "country": "Kazakhstan", "phoneCode": "+7" },
  { "country": "Kenya", "phoneCode": "+254" },
  { "country": "Kiribati", "phoneCode": "+686" },
  { "country": "Korea (South)", "phoneCode": "+82" },
  { "country": "Kosovo", "phoneCode": "+383" },
  { "country": "Kuwait", "phoneCode": "+965" },
  { "country": "Kyrgyzstan", "phoneCode": "+996" },
  { "country": "Laos", "phoneCode": "+856" },
  { "country": "Latvia", "phoneCode": "+371" },
  { "country": "Lebanon", "phoneCode": "+961" },
  { "country": "Lesotho", "phoneCode": "+266" },
  { "country": "Liberia", "phoneCode": "+231" },
  { "country": "Libya", "phoneCode": "+218" },
  { "country": "Liechtenstein", "phoneCode": "+423" },
  { "country": "Lithuania", "phoneCode": "+370" },
  { "country": "Luxembourg", "phoneCode": "+352" },
  { "country": "Macao", "phoneCode": "+853" },
  { "country": "Madagascar", "phoneCode": "+261" },
  { "country": "Malawi", "phoneCode": "+265" },
  { "country": "Malaysia", "phoneCode": "+60" },
  { "country": "Maldives", "phoneCode": "+960" },
  { "country": "Mali", "phoneCode": "+223" },
  { "country": "Malta", "phoneCode": "+356" },
  { "country": "Marshall Islands", "phoneCode": "+692" },
  { "country": "Martinique", "phoneCode": "+596" },
  { "country": "Mauritania", "phoneCode": "+222" },
  { "country": "Mauritius", "phoneCode": "+230" },
  { "country": "Mayotte", "phoneCode": "+262" },
  { "country": "Mexico", "phoneCode": "+52" },
  { "country": "Moldova", "phoneCode": "+373" },
  { "country": "Monaco", "phoneCode": "+377" },
  { "country": "Mongolia", "phoneCode": "+976" },
  { "country": "Montenegro", "phoneCode": "+382" },
  { "country": "Montserrat", "phoneCode": "+1664" },
  { "country": "Morocco", "phoneCode": "+212" },
  { "country": "Mozambique", "phoneCode": "+258" },
  { "country": "Namibia", "phoneCode": "+264" },
  { "country": "Nauru", "phoneCode": "+674" },
  { "country": "Nepal", "phoneCode": "+977" },
  { "country": "Netherlands", "phoneCode": "+31" },
  { "country": "Netherlands Antilles", "phoneCode": "+599" },
  { "country": "New Caledonia", "phoneCode": "+687" },
  { "country": "New Zealand", "phoneCode": "+64" },
  { "country": "Nicaragua", "phoneCode": "+505" },
  { "country": "Niger", "phoneCode": "+227" },
  { "country": "Nigeria", "phoneCode": "+234" },
  { "country": "Niue", "phoneCode": "+683" },
  { "country": "Norfolk Island", "phoneCode": "+672" },
  { "country": "North Macedonia", "phoneCode": "+389" },
  { "country": "Northern Mariana Islands", "phoneCode": "+1670" },
  { "country": "Norway", "phoneCode": "+47" },
  { "country": "Oman", "phoneCode": "+968" },
  { "country": "Pakistan", "phoneCode": "+92" },
  { "country": "Palau", "phoneCode": "+680" },
  { "country": "Panama", "phoneCode": "+507" },
  { "country": "Papua New Guinea", "phoneCode": "+675" },
  { "country": "Paraguay", "phoneCode": "+595" },
  { "country": "Peru", "phoneCode": "+51" },
  { "country": "Philippines", "phoneCode": "+63" },
  { "country": "Pitcairn Islands", "phoneCode": "+64" },
  { "country": "Poland", "phoneCode": "+48" },
  { "country": "Portugal", "phoneCode": "+351" },
  { "country": "Puerto Rico", "phoneCode": "+1787" },
  { "country": "Qatar", "phoneCode": "+974" },
  { "country": "Reunion Island", "phoneCode": "+262" },
  { "country": "Romania", "phoneCode": "+40" },
  { "country": "Russian Federation", "phoneCode": "+7" },
  { "country": "Rwanda", "phoneCode": "+250" },
  { "country": "Saint Helena", "phoneCode": "+290" },
  { "country": "Saint Kitts and Nevis", "phoneCode": "+1869" },
  { "country": "Saint Lucia", "phoneCode": "+1758" },
  { "country": "Saint Martin", "phoneCode": "+590" },
  { "country": "Saint Vincent and The Grenadines", "phoneCode": "+1784" },
  { "country": "San Marino", "phoneCode": "+378" },
  { "country": "Sao Tome and Principe", "phoneCode": "+239" },
  { "country": "Saudi Arabia", "phoneCode": "+966" },
  { "country": "Senegal", "phoneCode": "+221" },
  { "country": "Serbia", "phoneCode": "+381" },
  { "country": "Seychelles", "phoneCode": "+248" },
  { "country": "Sierra Leone", "phoneCode": "+232" },
  { "country": "Singapore", "phoneCode": "+65" },
  { "country": "Slovakia", "phoneCode": "+421" },
  { "country": "Slovenia", "phoneCode": "+386" },
  { "country": "Solomon Islands", "phoneCode": "+677" },
  { "country": "Somalia", "phoneCode": "+252" },
  { "country": "South Africa", "phoneCode": "+27" },
  { "country": "South Georgia and South Sandwich Islands", "phoneCode": "+500" },
  { "country": "Spain", "phoneCode": "+34" },
  { "country": "Sri Lanka", "phoneCode": "+94" },
  { "country": "State of Palestine", "phoneCode": "+970" },
  { "country": "Sudan", "phoneCode": "+249" },
  { "country": "Suriname", "phoneCode": "+597" },
  { "country": "Svalbard and Jan Mayen Islands", "phoneCode": "+47" },
  { "country": "Swaziland", "phoneCode": "+268" },
  { "country": "Sweden", "phoneCode": "+46" },
  { "country": "Switzerland", "phoneCode": "+41" },
  { "country": "Syrian Arab Republic", "phoneCode": "+963" },
  { "country": "Taiwan", "phoneCode": "+886" },
  { "country": "Tajikistan", "phoneCode": "+992" },
  { "country": "Tanzania", "phoneCode": "+255" },
  { "country": "Thailand", "phoneCode": "+66" },
  { "country": "Togo", "phoneCode": "+228" },
  { "country": "Tokelau", "phoneCode": "+690" },
  { "country": "Tonga", "phoneCode": "+676" },
  { "country": "Trinidad and Tobago", "phoneCode": "+1868" },
  { "country": "Tunisia", "phoneCode": "+216" },
  { "country": "Turkey", "phoneCode": "+90" },
  { "country": "Turkmenistan", "phoneCode": "+993" },
  { "country": "Turks and Caicos Islands", "phoneCode": "+1649" },
  { "country": "Tuvalu", "phoneCode": "+688" },
  { "country": "U.S. Minor Outlying Islands", "phoneCode": "+1" },
  { "country": "Uganda", "phoneCode": "+256" },
  { "country": "Ukraine", "phoneCode": "+380" },
  { "country": "United Arab Emirates", "phoneCode": "+971" },
  { "country": "United Kingdom", "phoneCode": "+44" },
  { "country": "Uruguay", "phoneCode": "+598" },
  { "country": "Uzbekistan", "phoneCode": "+998" },
  { "country": "Vanuatu", "phoneCode": "+678" },
  { "country": "Vatican City State", "phoneCode": "+379" },
  { "country": "Venezuela", "phoneCode": "+58" },
  { "country": "Vietnam", "phoneCode": "+84" },
  { "country": "Virgin Islands (British)", "phoneCode": "+1284" },
  { "country": "Virgin Islands (U.S.)", "phoneCode": "+1340" },
  { "country": "Wallis and Futuna Islands", "phoneCode": "+681" },
  { "country": "Western Sahara", "phoneCode": "+212" },
  { "country": "Yemen", "phoneCode": "+967" },
  { "country": "Zambia", "phoneCode": "+260" },
  { "country": "Zimbabwe", "phoneCode": "+263" }
];

export const TRADING_SYMBOLS = [
    { value: 'OANDA:XAUUSD', label: 'Gold (XAU/USD)' },
    { value: 'OANDA:EURUSD', label: 'EUR/USD' },
    { value: 'OANDA:GBPUSD', label: 'GBP/USD' },
    { value: 'OANDA:USDJPY', label: 'USD/JPY' },
    { value: 'OANDA:USDCHF', label: 'USD/CHF' },
    { value: 'OANDA:AUDUSD', label: 'AUD/USD' },
    { value: 'OANDA:USDCAD', label: 'USD/CAD' },
    { value: 'OANDA:NZDUSD', label: 'NZD/USD' },
    
    { value: 'OANDA:EURGBP', label: 'EUR/GBP' },
    { value: 'OANDA:EURJPY', label: 'EUR/JPY' },
    { value: 'OANDA:EURAUD', label: 'EUR/AUD' },
    { value: 'OANDA:EURCHF', label: 'EUR/CHF' },
    { value: 'OANDA:EURCAD', label: 'EUR/CAD' },
    { value: 'OANDA:EURNZD', label: 'EUR/NZD' },
    { value: 'OANDA:GBPJPY', label: 'GBP/JPY' },
    { value: 'OANDA:GBPCHF', label: 'GBP/CHF' },
    { value: 'OANDA:GBPAUD', label: 'GBP/AUD' },
    { value: 'OANDA:GBPCAD', label: 'GBP/CAD' },
    { value: 'OANDA:AUDJPY', label: 'AUD/JPY' },
    { value: 'OANDA:AUDCHF', label: 'AUD/CHF' },
    { value: 'OANDA:AUDCAD', label: 'AUD/CAD' },
    { value: 'OANDA:AUDNZD', label: 'AUD/NZD' },
    { value: 'OANDA:CADJPY', label: 'CAD/JPY' },
    { value: 'OANDA:CADCHF', label: 'CAD/CHF' },
    { value: 'OANDA:CHFJPY', label: 'CHF/JPY' },
    { value: 'OANDA:NZDJPY', label: 'NZD/JPY' },
    { value: 'OANDA:NZDCHF', label: 'NZD/CHF' },
    
    { value: 'OANDA:USDZAR', label: 'USD/ZAR' },
    { value: 'OANDA:USDMXN', label: 'USD/MXN' },
    { value: 'OANDA:USDSGD', label: 'USD/SGD' },
    { value: 'OANDA:USDHKD', label: 'USD/HKD' },
    { value: 'OANDA:USDTRY', label: 'USD/TRY' },
    { value: 'OANDA:USDCNH', label: 'USD/CNH' },
    { value: 'OANDA:USDSEK', label: 'USD/SEK' },
    { value: 'OANDA:USDNOK', label: 'USD/NOK' },
    { value: 'OANDA:USDDKK', label: 'USD/DKK' },
    { value: 'OANDA:USDPLN', label: 'USD/PLN' },
    
    { value: 'OANDA:NATGASUSD', label: 'Natural Gas' },
];