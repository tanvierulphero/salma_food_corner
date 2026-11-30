import { createRoot } from 'react-dom/client';
import PersonalApp from './PersonalApp.tsx';
import './index.css';
import { initSqlDatabaseSync } from './utils/sqlSync';

async function bootstrapPersonal() {
  await initSqlDatabaseSync();
  const container = document.getElementById('personal-root');
  if (container) {
    const root = createRoot(container);
    root.render(<PersonalApp />);
  }
}

bootstrapPersonal();
