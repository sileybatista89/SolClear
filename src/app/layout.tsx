import type { Metadata } from "next";
import "./globals.css";
import { SolanaWalletProvider } from "@/components/SolanaWalletProvider";

export const metadata: Metadata = {
  title: "Vero | Solana Token Safety and Wallet Check",
  description:
    "Check any Solana token or wallet before you swap. Live mint and freeze checks on Solana mainnet paired with real CoinGecko liquidity data.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=IBM+Plex+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans min-h-screen antialiased">
        <SolanaWalletProvider>{children}</SolanaWalletProvider>
      </body>
    </html>
  );
}
