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
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('school_saas_theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen bg-academic-bg text-academic-text font-sans antialiased">
        {children}
        <ToastViewport />
      </body>
    </html>
  );
}
