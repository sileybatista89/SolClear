import { Connection, PublicKey } from "@solana/web3.js";

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

export interface OnChainTokenSecurity {
  validMint: boolean;
  decimals: number;
  totalSupplyUi: number;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isToken2022: boolean;
  top5HolderPct: number | null;
  top10HolderPct: number | null;
  largestAccountsCount: number;
}

export interface WalletTokenBalance {
  mint: string;
  amount: number;
  decimals: number;
}

export interface WalletSnapshot {
  address: string;
  solBalance: number;
  tokens: WalletTokenBalance[];
}

export function getSolanaConnection(): Connection {
  const rpcUrl = process.env.SOLANA_RPC_URL?.trim() || DEFAULT_RPC;
  return new Connection(rpcUrl, "confirmed");
}

export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address.trim());
    return true;
  } catch {
    return false;
  }
}

export async function getOnChainTokenSecurity(mintAddress: string): Promise<OnChainTokenSecurity> {
  const fallback: OnChainTokenSecurity = {
    validMint: false,
    decimals: 0,
    totalSupplyUi: 0,
    mintAuthority: null,
    freezeAuthority: null,
    isToken2022: false,
    top5HolderPct: null,
    top10HolderPct: null,
    largestAccountsCount: 0,
  };

  if (!isValidSolanaAddress(mintAddress)) return fallback;

  const conn = getSolanaConnection();
  const mintPubkey = new PublicKey(mintAddress.trim());

  try {
    const [parsedAcc, largestAccs] = await Promise.all([
      conn.getParsedAccountInfo(mintPubkey),
      conn.getTokenLargestAccounts(mintPubkey).catch(() => null),
    ]);

    const value = parsedAcc.value;
    if (!value) return fallback;

    const ownerStr = value.owner.toBase58();
    const isToken2022 = ownerStr === TOKEN_2022_PROGRAM_ID.toBase58();
    const data: any = value.data;
    const info = data?.parsed?.info;

    if (!info) return fallback;

    const decimals = Number(info.decimals ?? 0);
    const rawSupply = Number(info.supply ?? 0);
    const totalSupplyUi = decimals > 0 ? rawSupply / Math.pow(10, decimals) : rawSupply;

    let top5HolderPct: number | null = null;
    let top10HolderPct: number | null = null;
    let largestAccountsCount = 0;

    if (largestAccs?.value && totalSupplyUi > 0) {
      largestAccountsCount = largestAccs.value.length;
      const top5Sum = largestAccs.value
        .slice(0, 5)
        .reduce((acc, item) => acc + Number(item.uiAmount || 0), 0);
      const top10Sum = largestAccs.value
        .slice(0, 10)
        .reduce((acc, item) => acc + Number(item.uiAmount || 0), 0);

      top5HolderPct = Math.min(100, (top5Sum / totalSupplyUi) * 100);
      top10HolderPct = Math.min(100, (top10Sum / totalSupplyUi) * 100);
    }

    return {
      validMint: true,
      decimals,
      totalSupplyUi,
      mintAuthority: info.mintAuthority ?? null,
      freezeAuthority: info.freezeAuthority ?? null,
      isToken2022,
      top5HolderPct,
      top10HolderPct,
      largestAccountsCount,
    };
  } catch {
    return fallback;
  }
}

export async function getWalletSnapshot(walletAddress: string): Promise<WalletSnapshot | null> {
  if (!isValidSolanaAddress(walletAddress)) return null;
  const conn = getSolanaConnection();
  const owner = new PublicKey(walletAddress.trim());

  try {
    const [lamports, splTokens, token2022] = await Promise.all([
      conn.getBalance(owner),
      conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
      conn
        .getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID })
        .catch(() => ({ value: [] })),
    ]);

    const allAccounts = [...splTokens.value, ...token2022.value];
    const tokenMap = new Map<string, WalletTokenBalance>();

    for (const acc of allAccounts) {
      const info = acc.account.data?.parsed?.info;
      const mint = info?.mint as string | undefined;
      const tokenAmount = info?.tokenAmount;
      const uiAmount = Number(tokenAmount?.uiAmount ?? 0);
      const decimals = Number(tokenAmount?.decimals ?? 0);
      if (!mint || uiAmount <= 0) continue;

      const existing = tokenMap.get(mint);
      if (existing) {
        existing.amount += uiAmount;
      } else {
        tokenMap.set(mint, { mint, amount: uiAmount, decimals });
      }
    }

    return {
      address: owner.toBase58(),
      solBalance: lamports / 1e9,
      tokens: Array.from(tokenMap.values()),
    };
  } catch {
    return null;
  }
}
