import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: {
    template: '%s | Nexus',
    default: 'Nexus — Project Manager',
  },
  description:
    'A real-time, AI-powered Kanban board for high-performance teams. Built with Next.js 15, Prisma, Pusher, and Gemini.',
  openGraph: {
    title: 'Nexus Project Manager',
    description: 'Real-time Kanban + AI project management.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased bg-[#0E0E11]`}>
        {children}

        {/* Sonner toast container — receives events from anywhere in the app */}
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            classNames: {
              toast: 'bg-zinc-900 border border-zinc-800 text-zinc-100',
              title: 'text-zinc-100 font-medium text-sm',
              description: 'text-zinc-400 text-xs',
              actionButton: 'bg-indigo-600 text-white text-xs px-3 py-1 rounded-md',
              cancelButton: 'bg-zinc-800 text-zinc-400 text-xs px-3 py-1 rounded-md',
            },
          }}
        />
      </body>
    </html>
  );
}
