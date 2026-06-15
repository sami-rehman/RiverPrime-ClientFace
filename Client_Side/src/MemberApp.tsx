import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Dashboard from './components/Dashboard/Dashboard';
import Profile from './components/Profile';
import Trading from './components/Trading';
import Transactions from './components/Transactions';
import Documents from './components/Documents';
import Support from './components/Support';
import DepositsAndWithdrawal from './components/DepositsAndWithdrawal';
import InternalTransfers from './components/InternalTransfers';
import TransferHistory from './components/TransferHistory';
import Login from './components/Login';
import ResetPassword from './components/ResetPassword';
import Registration from './components/Registration';
import RegistrationSuccess from './components/RegistrationSuccess';
import EmailVerification from './components/EmailVerification';
import KYCUpload from './components/KYCUpload';
import Layout from './components/Layout';
import ChangePasswordModal from './components/ChangePasswordModal';
import PrivacyPolicy from './components/PrivacyPolicy';
import CorporateRegistration from './components/CorporateRegistration';
import CorporateRegistrationSuccess from './components/CorporateRegistrationSuccess';

const MemberApp: React.FC = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/change-password" element={<ChangePasswordModal fullPageMandatory />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/registration" element={<Registration />} />
      <Route path="/registration-success" element={<RegistrationSuccess />} />
      <Route path="/corporate-registration" element={<CorporateRegistration />} />
      <Route path="/corporate-registration-success" element={<CorporateRegistrationSuccess />} />
      <Route path="/verify-email" element={<EmailVerification />} />
      <Route path="/kyc-upload" element={<KYCUpload />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="profile" element={<Profile />} />
        <Route path="trading" element={<Trading />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="internal-transfers" element={<InternalTransfers />} />
        <Route path="transfer-history" element={<TransferHistory />} />
        <Route path="deposits" element={<DepositsAndWithdrawal />} />
        <Route path="documents" element={<Documents />} />
        <Route path="support" element={<Support />} />
        {/* Add more member routes here */}
      </Route>
    </Routes>
  );
};

export default MemberApp;
