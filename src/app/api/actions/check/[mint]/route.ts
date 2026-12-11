import { NextResponse } from "next/server";
import {
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { getSolanaTokenMarket } from "@/lib/coingecko";
import { getOnChainTokenSecurity, getSolanaConnection, isValidSolanaAddress } from "@/lib/solana";
import { evaluateTokenSafety, formatUsdCompact } from "@/lib/safety";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

const ACTION_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_HEADERS });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const { mint } = await context.params;
  const cleanMint = decodeURIComponent(mint).trim();

  if (!isValidSolanaAddress(cleanMint)) {
    return NextResponse.json(
      { message: "Invalid Solana token mint address." },
      { status: 400, headers: ACTION_HEADERS }
    );
  }

  const [market, security] = await Promise.all([
    getSolanaTokenMarket(cleanMint),
    getOnChainTokenSecurity(cleanMint),
  ]);

  const safety = evaluateTokenSafety(market, security);
  const origin = new URL(req.url).origin;
  const symbol = market?.symbol || cleanMint.slice(0, 6);
  const liqText = formatUsdCompact(market?.totalReserveUsd ?? 0);
  const priceText = market?.priceUsd ? `$${market.priceUsd < 0.01 ? market.priceUsd.toFixed(6) : market.priceUsd.toFixed(4)}` : "N/A";

  const payload = {
    type: "action",
    icon: market?.imageUrl || `${origin}/icon.svg`,
    title: `Vero Check: ${symbol} (${safety.score}/100, ${safety.trafficLight.replace("_", " ")})`,
    description: `${safety.headline}. Price: ${priceText} | Pool liquidity: ${liqText} | Mint: ${security.mintAuthority ? "Active" : "Revoked"} | Freeze: ${security.freezeAuthority ? "Enabled" : "Disabled"}. Data powered by CoinGecko API and Solana RPC.`,
    label: "Log Safety Check On-Chain",
    links: {
      actions: [
        {
          label: `Stamp ${symbol} Check (${safety.score}/100) On-Chain`,
          href: `${origin}/api/actions/check/${cleanMint}`,
        },
      ],
    },
  };

  return NextResponse.json(payload, { headers: ACTION_HEADERS });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ mint: string }> }
) {
  const { mint } = await context.params;
  const cleanMint = decodeURIComponent(mint).trim();

  if (!isValidSolanaAddress(cleanMint)) {
    return NextResponse.json(
      { message: "Invalid Solana token mint address." },
      { status: 400, headers: ACTION_HEADERS }
    );
  }

  let body: { account?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { message: "Missing JSON body with account public key." },
      { status: 400, headers: ACTION_HEADERS }
    );
  }

  if (!body.account || !isValidSolanaAddress(body.account)) {
    return NextResponse.json(
      { message: "Invalid payer account public key." },
      { status: 400, headers: ACTION_HEADERS }
    );
  }

  const [market, security] = await Promise.all([
    getSolanaTokenMarket(cleanMint),
    getOnChainTokenSecurity(cleanMint),
  ]);
  const safety = evaluateTokenSafety(market, security);
  const symbol = market?.symbol || cleanMint.slice(0, 6);

  const payer = new PublicKey(body.account);
  const conn = getSolanaConnection();
  const { blockhash } = await conn.getLatestBlockhash("confirmed");

  const memoText = `Vero Pre-Swap Check | ${symbol} (${cleanMint.slice(0, 8)}...) | Score: ${safety.score}/100 | Verdict: ${safety.trafficLight} | Powered by CoinGecko API`;

  const tx = new Transaction({
    feePayer: payer,
    recentBlockhash: blockhash,
  });

  tx.add(
    new TransactionInstruction({
      keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoText, "utf-8"),
    })
  );

  const serialized = tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });

  return NextResponse.json(
    {
      type: "transaction",
      transaction: serialized.toString("base64"),
      message: `Verified ${symbol} (${safety.score}/100, ${safety.trafficLight.replace("_", " ")}). Sign to record this pre-swap safety receipt on Solana.`,
    },
    { headers: ACTION_HEADERS }
  );
}
