import './globals.css'

export const metadata = { title: 'Licitações', description: 'Busca de oportunidades em licitações' }

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  )
}
