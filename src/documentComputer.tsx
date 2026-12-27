import { createRoot } from 'react-dom/client';
import DocumentComputerApp from './DocumentComputerApp.tsx';
import './index.css';
import { initSqlDatabaseSync } from './utils/sqlSync';

async function bootstrapDocumentComputer() {
  try {
    await initSqlDatabaseSync();
  } catch (err) {
    console.error('Document Computer sync init error:', err);
  }
  const container = document.getElementById('document-computer-root');
  if (container) {
    const root = createRoot(container);
    root.render(<DocumentComputerApp />);
  }
}

bootstrapDocumentComputer();
