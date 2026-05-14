import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Chart.js global config
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
