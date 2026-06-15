import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';

import i18n from './src/i18n/i18n';
import MemberApp from './src/MemberApp';
import DocumentDirection from './src/components/DocumentDirection';
import './src/styles/tailwind.css';

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <React.StrictMode>
    <I18nextProvider i18n={i18n}>
      <BrowserRouter>
        <DocumentDirection />
        <MemberApp />
      </BrowserRouter>
    </I18nextProvider>
  </React.StrictMode>
);
