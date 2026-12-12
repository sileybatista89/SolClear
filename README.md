# Vero

**Plain-English Pre-Swap Token Safety & Wallet Health Check on Solana.**

**Live App:** https://vero-solana.netlify.app  
**Demo Video (4K 60fps):** https://youtu.be/N_kbSSiYdU8  
**Live Solana Action (Blink) Endpoint:** `https://vero-solana.netlify.app/api/actions/check/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`

Built for the **Long Tail Hackathon (Consumer Apps with CoinGecko Data)**.

Vero translates complex Solana on-chain permissions and live CoinGecko DEX liquidity data into a 5-second traffic-light safety verdict (`SAFE TO TRADE`, `PROCEED WITH CAUTION`, or `HIGH RISK`) that someone completely new to crypto can understand without help.

---

## Why Vero?

Most Solana token explorers dump raw charts, pool hashes, and DeFi jargon on everyday users. Before swapping a token or connecting to a new meme coin, regular users only want clear answers to 5 simple questions:

1. Can the creator print unlimited tokens (`Mint Authority`)?
2. Can the creator lock my wallet from selling (`Freeze Authority`)?
3. Is there enough real DEX liquidity to exit without getting crushed by slippage?
4. Do a handful of top wallets hold most of the supply?
5. How old is the primary trading pool, and are people buying or dumping?

Vero answers all of these in plain English in one clean screen, lets users scan their entire Solana wallet for illiquid or unverified dust tokens, and exposes a live **Solana Action (Blink)** endpoint so anyone can share a safety check card or stamp a safety receipt on Solana mainnet.

---

## How CoinGecko API is Used

Vero uses the CoinGecko API (automatically upgrading from public/GeckoTerminal fallback to **CoinGecko Analyst / Pro API** when `COINGECKO_PRO_API_KEY` is configured) across four live workflows:

- **Token Market & Top DEX Pools (`/onchain/networks/solana/tokens/{address}?include=top_pools`)**: Fetches live token price, 24h change, market cap/FDV, total liquidity reserve in USD, 24h trading volume, buy/sell transaction counts across Raydium, Orca, Meteora, and PumpSwap, pool launch age, and CoinGecko directory verification status.
- **7-Day Price Trend (`/onchain/networks/solana/pools/{pool_address}/ohlcv/hour`)**: Pulls 4-hour OHLCV candles from the deepest Solana liquidity pool to render a clean 7-day sparkline chart.
- **Live Trending Solana Pools (`/onchain/networks/solana/trending_pools?include=base_token`)**: Powers the 1-click "Trending on Solana Right Now" discovery grid so users can inspect trending tokens immediately.
- **Multi-Token Wallet Enrichment (`/onchain/networks/solana/tokens/multi/{addresses}` + `/simple/price?ids=solana`)**: Batch-prices SOL and up to 30 SPL tokens in a user's wallet to calculate total USD value, liquidity health percentage, and illiquid dust alerts.

All market data surfaces visible CoinGecko API attribution.

---

## How Solana is Used

- **Live On-Chain Mint & Freeze Authority Audits (`@solana/web3.js`)**: Calls `getParsedAccountInfo` directly on Solana Mainnet RPC to inspect both SPL Token and Token-2022 mints for active `mintAuthority` and `freezeAuthority`.
- **Top Holder Concentration**: Calls `getTokenLargestAccounts` on Solana Mainnet to compute Top 5 and Top 10 holder concentration against total on-chain supply.
- **Solana Wallet Connect (Wallet Standard)**: Integrates `@solana/wallet-adapter-react` so users can connect Phantom, Solflare, or Backpack in one click to scan their real SOL + SPL holdings (`getBalance` and `getParsedTokenAccountsByOwner`).
- **Live Solana Actions / Blinks (`/api/actions/check/[mint]` + `/actions.json`)**: Implements the Solana Actions spec (`GET` returns live CoinGecko safety verdict metadata; `POST` builds a real Solana Memo Program transaction so users can sign and stamp a verified pre-swap safety receipt on Solana mainnet).

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install --legacy-peer-deps
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and optionally add your CoinGecko Analyst API key:
   ```bash
   cp .env.example .env.local
   ```

   ```env
   COINGECKO_PRO_API_KEY=your_coingecko_analyst_key
   SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
   NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
   ```
   *(Vero also works out of the box without an API key via CoinGecko's public/GeckoTerminal fallback endpoints, and automatically upgrades to the Analyst tier when `COINGECKO_PRO_API_KEY` is provided.)*

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Test the Solana Action (Blink) endpoint directly:**
   ```bash
   curl http://localhost:3000/api/actions/check/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN
   ```

---

## Screenshots

### 1. Live Token Safety Check & Interactive 7-Day Chart
![Vero Token Safety Dashboard](docs/screenshots/01-token-safety-dashboard.png)

### 2. Real-Time Swap Impact Simulator, On-Chain Authority Audit & DEX Order Flow
![Vero Swap Impact Simulator and Pools](docs/screenshots/02-swap-simulator-and-pools.png)

### 3. Solana Wallet Health & Illiquid Dust Detector
![Vero Wallet Health Audit](docs/screenshots/03-wallet-health-audit.png)

---

## Attribution

Market prices, DEX pool liquidity, buy/sell counts, and 7-day OHLCV charts are powered by the [CoinGecko API](https://www.coingecko.com/en/api).
