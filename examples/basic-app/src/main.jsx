import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { PaymentProvider } from '@payments/react';
import '@payments/react/styles.css';
import './app.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PaymentProvider
      apiBaseUrl="http://localhost:4000"
      theme={{ color: '#0f172a' }}
      branding={{ name: 'Acme Insurance', logo: 'https://placehold.co/64x64/0f172a/white?text=A' }}
    >
      <App />
    </PaymentProvider>
  </React.StrictMode>
);
