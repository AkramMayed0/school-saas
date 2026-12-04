import type { Metadata } from 'next';
import './globals.css';
import { ToastViewport } from '@/components/ui/Toast';

export const metadata: Metadata = {
  title: 'School ERP — Modern Academic Minimalism',
  description: 'Enterprise Academic Operations & School Communication Platform',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-academic-bg text-academic-text font-sans antialiased">
        {children}
        <ToastViewport />
      </body>
    </html>
  );
}
