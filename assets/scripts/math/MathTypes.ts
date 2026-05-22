// Tipos compartilhados pelo módulo de matemática.
// Espelham o schema do JSON em assets/resources/configs/cosmos-voyage.json
// Toda mudança no JSON precisa refletir aqui.

export type SymbolId = string;

export interface PaytableEntry {
    '3': number;
    '4': number;
}

export interface ScatterPay {
    pay: number;
    freespins: number;
}

export interface GameConfig {
    name: string;
    version: string;
    rtp_target: number;
    rtp_validated?: number;
    volatility_label?: string;
    volatility_cv?: number;
    grid: { reels: number; rows: number };
    symbols: SymbolId[];
    wild_symbol: SymbolId;
    scatter_symbol: SymbolId;
    paytable: Record<SymbolId, PaytableEntry>;
    scatter_pays: Record<string, ScatterPay>;
    reel_strips: {
        base: SymbolId[][];
        freespins: SymbolId[][];
    };
    cosmic_pull: {
        enabled: boolean;
        probability_base: number;
        probability_anti_frust: number;
        symbol_weights: Record<SymbolId, number>;
        position_count_weights: Record<string, number>;
        anti_frust_dry_spins_trigger: number;
    };
    freespins: {
        wild_multiplier_enabled: boolean;
        wild_multiplier_weights: Record<string, number>;
        retrigger_3_scatter: number;
        retrigger_4_scatter: number;
        max_freespins_per_session: number;
    };
    bet: {
        min: number;
        max: number;
        default: number;
        steps: number[];
    };
    limits: { max_win_x_bet: number };
}

// Resultado de uma rodada completa (base + eventual FS round).
// Tudo em múltiplos do bet — o engine multiplica pelo bet real no display.
export interface RoundResult {
    win: number;                  // total da rodada (× bet)
    baseWin: number;              // só base game (sem FS)
    scatters: number;             // scatters no spin base
    cosmicPullTriggered: boolean;
    cosmicPullInfo?: { symbol: SymbolId; positions: number[] };  // dados quando CP disparou
    freespins?: FreeSpinsResult;
    grid: SymbolId[];             // grid final do base game (reel*rows + row)
    startPositions: number[];     // posição inicial de cada reel na sua strip (pra near-miss visual)
    winningPositions: number[];   // índices no grid das células vencedoras (pra animar)
}

export interface FreeSpinsResult {
    triggeredBy: number;          // 3 ou 4 scatters
    initialSpins: number;
    totalSpinsPlayed: number;
    totalWin: number;             // × bet
    spins: FreeSpinDetail[];
}

export interface FreeSpinDetail {
    grid: SymbolId[];
    win: number;                  // já com multiplicador aplicado
    wildMultiplierSum: number;    // 0 se nenhum wild (pago 1x), N se houve wilds
    scatters: number;
    triggeredRetrigger: boolean;
}
