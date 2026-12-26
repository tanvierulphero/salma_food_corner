import { createRoot } from 'react-dom/client';
import TelecomApp from './TelecomApp.tsx';
import './index.css';
import { initSqlDatabaseSync } from './utils/sqlSync';

async function bootstrapTelecom() {
  try {
    await initSqlDatabaseSync();
  } catch (err) {
    console.error('Telecom sync init error:', err);
  }
  const container = document.getElementById('telecom-root');
  if (container) {
    const root = createRoot(container);
    root.render(<TelecomApp />);
  }
}

bootstrapTelecom();
