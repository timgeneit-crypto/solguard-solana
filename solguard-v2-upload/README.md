# SolGuard — Solana Wallet Health & Pre-Buy Token Guard

**SolGuard** is an everyday consumer web app for Solana users that turns raw onchain holdings and **CoinGecko API** market, liquidity, and volatility metrics into a simple **0–100 traffic-light health score** (`Healthy` / `Caution` / `High Risk`).

Built for the **CoinGecko × Superteam Long Tail Hackathon** (*Consumer Apps with Coingecko Data* track).

- **Live Demo:** https://solguard-solana.vercel.app/
- **Repository:** https://github.com/timgeneit-crypto/solguard-solana

> **Disclaimer:** SolGuard is a strictly read-only informational and educational tool. It does not provide financial advice, custody funds, or request transaction signatures.

---

## Key Features

- **1-Click Wallet Health Scan:** Connect a Solana browser wallet (Phantom, Solflare, Backpack — read-only) or paste any public Solana address to inspect native SOL and all fungible SPL / Token-2022 holdings.
- **Smart Safety Insights & Dust Filtering:** Automatically flags unsolicited spam/dust tokens and high portfolio concentration, with 1-click filters (`Healthy` / `Caution` / `Risk`), `Hide Dust (< $1)`, and instant symbol search.
- **Traffic-Light Risk Diagnostics:** Every token receives a transparent, data-driven 0–100 score explaining liquidity depth, 24h volume-to-liquidity ratio, 24h volatility, FDV-to-liquidity ratio, and CoinGecko catalog verification.
- **Pre-Buy Token Guard & On-Chain Security:** Paste any Solana SPL token mint address before buying to inspect live CoinGecko price, 24h hourly OHLCV sparkline chart, top Solana DEX liquidity pools, **live Mint & Freeze Authority verification**, and **Top-10 holder concentration** directly from Solana Mainnet RPC.
- **Head-to-Head Token Comparison:** Compare any two Solana tokens side by side (`JUP vs RAY`, `BONK vs WIF`, or custom mints) across Guard Score, DEX liquidity, 24h volume, volatility, and 24h OHLCV sparklines.
- **Shareable PNG Report Card:** Export a crisp 1200×630 dark-mode Wallet Health Report Card PNG (or text summary) in one click.
- **Trending Solana Pools Radar:** Browse live trending Solana pools from CoinGecko Onchain API and run a 1-click Guard Check on any token.

---

## How Coingecko API is used

All CoinGecko requests are routed through server-side Next.js API routes (`/api/wallet`, `/api/token`, `/api/trending`) so API keys are **never exposed to the client**.

1. **Multi-Token Solana Enrichment (`/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools`):**
   - Fetches live USD prices, 24h price change, 24h trading volume, total DEX reserve liquidity, FDV/market cap, logos, and top pools for up to 30 SPL tokens in a wallet in a single batched call.
2. **Deep Pre-Buy Token Guard (`/onchain/networks/solana/tokens/{address}?include=top_pools`):**
   - Powers the standalone Token Guard check with full pool liquidity breakdowns across Solana DEXs (Raydium, Orca, Meteora, PumpSwap, etc.).
3. **24h Hourly Price Sparkline (`/onchain/networks/solana/pools/{pool_address}/ohlcv/hour?aggregate=1&limit=24`):**
   - Renders a live 24-hour hourly closing-price sparkline for any inspected token's top liquidity pool.
4. **Trending Solana Pools (`/onchain/networks/solana/trending_pools`):**
   - Surfaces currently trending Solana pools on the home screen with instant traffic-light badges and 1-click inspection.

Crypto market & onchain liquidity data is **Powered by [CoinGecko API](https://www.coingecko.com/en/api)**.

---

## How Solana is used

- **Live Onchain Wallet Inspection (`@solana/web3.js`):**
  - Connects to Solana Mainnet RPC (`getBalance` and `getParsedTokenAccountsByOwner` for both the standard SPL Token Program and Token-2022 Program) to read real-time SOL and SPL token balances.
- **Read-Only Solana Wallet Connection:**
  - Supports Phantom, Solflare, and compatible injected Solana wallets (`connect()` only — never asks for transaction signing) so users can scan their own wallet in one click.
- **Solana Explorer Integration:**
  - Links directly to Solscan for wallet verification and supports inspecting any valid Base58 Solana wallet or SPL mint address.

---

## Local Setup

### Prerequisites
- Node.js 18+ (LTS recommended)
- A CoinGecko Analyst / Pro API key (or Demo API key)

### Installation

```bash
git clone https://github.com/timgeneit-crypto/solguard-solana.git
cd solguard-solana
npm install
```

Create a `.env.local` file based on `.env.example`:

```bash
cp .env.example .env.local
```

Add your CoinGecko API key in `.env.local` (never commit `.env.local` to Git):

```env
COINGECKO_API_KEY=your_coingecko_analyst_api_key_here
COINGECKO_API_TIER=pro
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Screenshots

### 1. Wallet Health Dashboard & Smart Safety Insights
![SolGuard Wallet Health Dashboard](docs/screenshot-wallet-health.png)

### 2. Pre-Buy Token Guard & 24h CoinGecko OHLCV Sparkline
![SolGuard Pre-Buy Token Guard](docs/screenshot-token-guard.png)

### 3. Head-to-Head Token Comparison
![SolGuard Token Compare](docs/screenshot-compare.png)

### 4. Live Trending Solana Pools Radar
![SolGuard Trending Solana Pools](docs/screenshot-trending.png)

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS + Lucide Icons
- **Blockchain:** `@solana/web3.js` (Solana Mainnet RPC + Browser Wallet Connect)
- **Market & Onchain Data:** CoinGecko API (Analyst/Pro Onchain & OHLCV endpoints)

