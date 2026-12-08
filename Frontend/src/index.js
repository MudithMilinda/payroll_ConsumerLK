import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
// Starts the global session heartbeat and 401 handler.  Keep this filename's
// casing in sync with SessionGuard.jsx so it also works on Linux deployments.
import "./SessionGuard";
import { AuthProvider } from './context/AuthContext'; // <-- ✅ Import
import { installCompanyDateFormat } from './utils/dateFormat';
import { installCompanyExcelDateFormat } from './utils/dateFormat';
import * as XLSX from "xlsx";
import * as XLSXStyle from "xlsx-js-style";

installCompanyDateFormat();
installCompanyExcelDateFormat(XLSX, XLSXStyle);


// Fix for ResizeObserver loop limit exceeded/completed errors
window.addEventListener('error', e => {
  if (e.message === 'ResizeObserver loop completed with undelivered notifications.' || e.message === 'ResizeObserver loop limit exceeded') {
    const resizeObserverErrDiv = document.getElementById('webpack-dev-server-client-overlay-div');
    const resizeObserverErr = document.getElementById('webpack-dev-server-client-overlay');
    if (resizeObserverErr) resizeObserverErr.setAttribute('style', 'display: none');
    if (resizeObserverErrDiv) resizeObserverErrDiv.setAttribute('style', 'display: none');
    e.stopImmediatePropagation();
  }
});

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <AuthProvider> {/* ✅ Wrap App with AuthProvider */}
      <App />
    </AuthProvider>
  </React.StrictMode>
);

reportWebVitals();
