// Standalone preview entry: same components & engine as the Next.js app, local repository, no server.
import { createRoot } from 'react-dom/client';
import { AppProvider } from '@/lib/store/app-store';
import { LocalRepository } from '@/lib/store/local-repo';
import { AppShell } from '@/components/AppShell';
const repo = new LocalRepository();
createRoot(document.getElementById('root')!).render(<AppProvider repo={repo}><AppShell /></AppProvider>);
