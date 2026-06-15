import React from 'react';
import { useNavigate } from 'react-router-dom';

const PrivacyPolicy: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen w-full bg-white p-0 m-0">
      <div className="max-w-6xl mx-auto py-4 px-8 w-full">
        <div className="bg-white rounded-lg p-10">
          <div className="mb-4">
            <h1 className="text-4xl font-bold mb-2 text-gray-900">
              Privacy Policy
            </h1>
            <p className="text-base text-gray-600 mb-8">
              Last updated: October 22, 2025
            </p>
          </div>

          <section className="mb-4">
            <h3 className="text-2xl font-semibold mb-4 text-gray-900">
              1. Introduction
            </h3>
            <p className="text-base leading-relaxed text-gray-700 mb-4">
              This Privacy Policy explains how we collect, use, disclose, and safeguard your
              personal data when you use our CRM platform. It describes your data protection
              rights and how to exercise them.
            </p>
          </section>

          <section className="mb-4">
            <h3 className="text-2xl font-semibold mb-4 text-gray-900">
              2. Data We Collect
            </h3>
            <ul className="text-base leading-loose text-gray-700 pl-6 list-disc">
              <li>Account and contact information (name, email, phone)</li>
              <li>Identification documents submitted for KYC</li>
              <li>Transaction and trading data</li>
              <li>Support and communication logs</li>
              <li>Cookies and usage analytics</li>
            </ul>
          </section>

          <section className="mb-4">
            <h3 className="text-2xl font-semibold mb-4 text-gray-900">
              3. How We Use Data
            </h3>
            <p className="text-base leading-relaxed text-gray-700 mb-4">
              We use personal data to operate the service, comply with legal obligations (KYC/AML),
              process payments, and provide customer support. We may also use data for legitimate
              business interests like fraud prevention and improving the service.
            </p>
          </section>

          <section className="mb-4">
            <h3 className="text-2xl font-semibold mb-4 text-gray-900">
              4. Your Rights
            </h3>
            <p className="text-base leading-relaxed text-gray-700 mb-4">
              You have the right to access, rectify, export, restrict or erase your personal data.
              To exercise these rights, contact our Data Protection Team through the support channels
              provided in the application or your account settings.
            </p>
          </section>

          <section className="mb-8">
            <h3 className="text-2xl font-semibold mb-4 text-gray-900">
              5. Data Retention
            </h3>
            <p className="text-base leading-relaxed text-gray-700 mb-4">
              We retain data only as long as necessary for the purposes described and in line with
              legal requirements. Some operational logs and financial records may be retained longer
              to meet regulatory obligations.
            </p>
          </section>

          <section className="mb-4">
            <h3 className="text-2xl font-semibold mb-4 text-gray-900">
              6. Cookies & Analytics
            </h3>
            <p className="text-base leading-relaxed text-gray-700 mb-4">
              We use cookies and analytics to provide and improve our services. You can manage cookie
              preferences using the cookie banner or your account settings.
            </p>
          </section>

            <section className="mb-4">
            <h3 className="text-2xl font-semibold mb-4 text-gray-900">
              7. Contact
            </h3>
            <p className="text-base leading-relaxed text-gray-700 mb-4">
              If you have questions about this policy or wish to exercise your rights, please contact us via
              the support channels in the application.
            </p>
          </section>

          <div className="mb-4 pt-4 border-t border-gray-200">
            <button 
              onClick={() => navigate(-1)}
              className="px-6 py-3 text-base font-medium text-white bg-gray-600 border-none rounded-md cursor-pointer transition-colors duration-200 hover:bg-gray-700"
            >
              ← Return
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
