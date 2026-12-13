import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './styles.css';
import { App } from './app.js';
import { RendererErrorBoundary } from './renderer-error-boundary.js';

const root = document.getElementById('root');
if (root === null) throw new Error('Renderer root element is missing');

createRoot(root).render(
  <StrictMode>
    <RendererErrorBoundary>
      <App />
    </RendererErrorBoundary>
  </StrictMode>,
);
