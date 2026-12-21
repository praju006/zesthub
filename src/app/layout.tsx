import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ToastProvider } from '@/components/toast'
import { ZeeDefs } from '@/components/zee'

export const metadata: Metadata = {
  title: { default: 'ZestHub', template: '%s | ZestHub' },
  description: 'The Zest Sketchpad team workspace.',
  icons: { icon: '/zest-logo.jpg' },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#ffffff' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <ZeeDefs />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  )
}
