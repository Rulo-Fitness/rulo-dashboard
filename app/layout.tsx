import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { Providers } from '@/components/providers'
import './globals.css'

// Solo para Android y Windows: en Apple se usa San Francisco, la del sistema (ver --font-sans). Sin preload para no bajarla de más.
const appFont = Geist({ subsets: ['latin'], variable: '--font-app', preload: false })

export const metadata: Metadata = {
  title: 'Dashboard | Rulo Fitness',
  description: 'Track your gym training sessions and meals with macros.',
  icons: {
    icon: '/app-icon.png',
    // Favoritos y pantalla de inicio del iPhone: cuadrado y sin transparencia, iOS redondea las esquinas.
    apple: { url: '/rulo-touch-icon.png', sizes: '180x180' },
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e8eefb' },
    { media: '(prefers-color-scheme: dark)', color: '#05070f' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${appFont.variable} font-sans antialiased bg-background`}>
        <Providers>
          {children}
        </Providers>
        <Analytics />
      </body>
    </html>
  )
}
