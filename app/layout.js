import '../styles/core.css';
import '../styles/modules/scoreentry.css';
import '../styles/modules/reports.css';
import '../styles/modules/attendance.css';
import '../styles/modules/pupilattendance.css';
import '../styles/modules/settings.css';
import '../styles/modules/finance.css';
import '../styles/modules/procurement.css';
import '../styles/modules/assetmanagement.css';
import '../styles/modules/inventory.css';
import '../styles/modules/secretarial.css';
import '../styles/modules/comms.css';
import '../styles/splash.css';
import '../styles/cards.css';

export const metadata = { title: 'École Songwe — School Management System' };
export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
