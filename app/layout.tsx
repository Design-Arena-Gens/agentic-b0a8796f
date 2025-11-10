import type { Metadata } from 'next';
import './globals.css';
import { clsx } from 'clsx';

export const metadata: Metadata = {
  title: 'Email Writing Agent',
  description: 'Generate professional emails with AI or smart templates.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={clsx('min-h-screen bg-gray-50 text-gray-900 antialiased')}>
        <div className="mx-auto max-w-6xl px-4 py-8">
          <header className="mb-8">
            <h1 className="text-3xl font-bold tracking-tight">Email Writing Agent</h1>
            <p className="text-gray-600 mt-1">Craft clear, tailored emails in seconds.</p>
          </header>
          {children}
          <footer className="mt-12 text-sm text-gray-500">
            <p>Built for fast deploys on Vercel. Falls back to local templates if AI is unavailable.</p>
          </footer>
        </div>
      </body>
    </html>
  );
}
