'use strict';

const fs = require('fs');

const keys = [
  'REACT_APP_REGION',
  'REACT_APP_API_URL',
  'REACT_APP_ENVIRONMENT',
  'REACT_APP_SHUFTIPRO_CLIENT_ID',
  'REACT_APP_SHUFTIPRO_SECRET_KEY',
  'REACT_APP_SHUFTIPRO_BASE_URL',
  'REACT_APP_SHUFTIPRO_CALLBACK_URL',
];

const out = {};
for (const k of keys) {
  out[k] = process.env[k] != null ? String(process.env[k]) : '';
}

const target = '/usr/share/nginx/html/env-config.js';
fs.writeFileSync(target, `window.__ENV__ = ${JSON.stringify(out)};\n`, 'utf8');
