// MathEngine — orquestra um round completo (spin base + eventual FS round).
// Pura lógica matemática. Não conhece Cocos, não conhece UI.
// Retorna RoundResult que o GameController/SlotEngine usa pra renderizar.

import { GameConfig, RoundResult, FreeSpinsResult, FreeSpinDetail, SymbolId } from './MathTypes';
import { MathRNG } from './MathRNG';
import { MathEvaluator, SymbolIndex, buildSymbolIndex } from './MathEvaluator';
import { MathFeatures } from './MathFeatures';

interface SessionState {
    drySpins: number;  // counter pro anti-frust do Cosmic Pull
}

/**
 * Função que constrói um RoundResult forjado. Recebe o engine pra ter acesso
 * a playRoundReal() e setCosmicPullProbabilityOverride() — usados pelo
 * rejection sampling do DebugScenarios.
 */
export type ScenarioApplier = (engine: MathEngine) => RoundResult;

export class MathEngine {
    private config: GameConfig;
    private idx: SymbolIndex;
    private evaluator: MathEvaluator;
    private features: MathFeatures;
    private rng: MathRNG;
    private state: SessionState;

    private reels: number;
    private rows: number;
    private gridSize: number;
    private maxWinCap: number;

    private forcedApplier: ScenarioApplier | null = null;
    private forceIsPersistent: boolean = false;
    private cpProbOverride: number | null = null;

    constructor(config: GameConfig, rng?: MathRNG) {
        this.config = config;
        this.idx = buildSymbolIndex(config);
        this.evaluator = new MathEvaluator(config, this.idx);
        this.features = new MathFeatures(config, this.idx);
        this.rng = rng || new MathRNG();
        this.state = { drySpins: 0 };

        this.reels = config.grid.reels;
        this.rows = config.grid.rows;
        this.gridSize = this.reels * this.rows;
        this.maxWinCap = config.limits.max_win_x_bet;
    }

    /** Permite trocar o config em runtime (futuro admin panel). Reseta estado. */
    reloadConfig(newConfig: GameConfig): void {
        this.config = newConfig;
        this.idx = buildSymbolIndex(newConfig);
        this.evaluator = new MathEvaluator(newConfig, this.idx);
        this.features = new MathFeatures(newConfig, this.idx);
        this.maxWinCap = newConfig.limits.max_win_x_bet;
        this.state = { drySpins: 0 };
    }

    /**
     * Registra um cenário forjado para o próximo playRound.
     * @param applier função que monta o resultado, ou null pra cancelar
     * @param persistent se true, NÃO é consumido — repete em TODOS os spins até forceNext(null)
     */
    forceNext(applier: ScenarioApplier | null, persistent: boolean = false): void {
        this.forcedApplier = applier;
        this.forceIsPersistent = persistent;
    }

    /** Override temporário da probabilidade do Cosmic Pull (usado por debug pra forçar trigger). */
    setCosmicPullProbabilityOverride(p: number | null): void {
        this.cpProbOverride = p;
    }

    /** Spin completo. Chama playRoundReal a menos que tenha cenário forjado. */
    playRound(): RoundResult {
        if (this.forcedApplier) {
            const applier = this.forcedApplier;
            if (!this.forceIsPersistent) this.forcedApplier = null;
            return applier(this);
        }
        return this.playRoundReal();
    }

    /**
     * Rodada REAL — usa RNG verdadeiro, sem nenhum override de cenário.
     * Os cenários de debug (rejection sampling) chamam ESSA pra obter
     * resultados que são genuinamente possíveis no jogo real.
     */
    playRoundReal(): RoundResult {
        const { grid, startPositions } = this.spinReelsAsArray(this.idx.baseReels);

        const baseCpProb = this.state.drySpins >= this.config.cosmic_pull.anti_frust_dry_spins_trigger
            ? this.config.cosmic_pull.probability_anti_frust
            : this.config.cosmic_pull.probability_base;
        const cpProb = this.cpProbOverride !== null ? this.cpProbOverride : baseCpProb;
        const cpResult = this.features.tryCosmicPull(grid, this.rng, cpProb);

        const wayWin = this.evaluator.evaluateWays(grid);
        const scatters = this.evaluator.countScatters(grid, this.idx.scatterIdx);

        // Scatter pay
        let scatterWin = 0;
        if (scatters >= 3) {
            const entry = this.config.scatter_pays[String(scatters)];
            if (entry) scatterWin = entry.pay;
        }

        const baseWin = wayWin + scatterWin;

        // Atualiza dry counter
        if (baseWin > 0 || cpResult !== null) this.state.drySpins = 0;
        else this.state.drySpins++;

        let totalWin = baseWin;
        let freespins: FreeSpinsResult | undefined;

        if (scatters >= 3) {
            const entry = this.config.scatter_pays[String(scatters)];
            if (entry && entry.freespins > 0) {
                freespins = this.playFreeSpinsRound(entry.freespins, scatters);
                totalWin += freespins.totalWin;
            }
        }

        if (totalWin > this.maxWinCap) totalWin = this.maxWinCap;

        const winningPositions = baseWin > 0
            ? this.evaluator.getWinningPositions(grid, this.idx.scatterIdx)
            : [];

        return {
            win: totalWin,
            baseWin,
            scatters,
            cosmicPullTriggered: cpResult !== null,
            cosmicPullInfo: cpResult ? {
                symbol: this.idx.indexToSymbol[cpResult.symbolIdx],
                positions: cpResult.positions.slice(),
            } : undefined,
            freespins,
            grid: this.indicesToSymbols(grid),
            startPositions,
            winningPositions,
        };
    }

    /** Roda uma rodada completa de FS. Multipliers per-spin (somam dentro do spin). */
    private playFreeSpinsRound(initialSpins: number, triggeredBy: number): FreeSpinsResult {
        const maxFS = this.config.freespins.max_freespins_per_session;
        let remaining = initialSpins;
        let totalSpinsPlayed = 0;
        let totalWin = 0;
        const spins: FreeSpinDetail[] = [];

        while (remaining > 0 && totalSpinsPlayed < maxFS) {
            remaining--;
            totalSpinsPlayed++;

            const { grid } = this.spinReelsAsArray(this.idx.fsReels);
            const wayWin = this.evaluator.evaluateWays(grid);
            const wildCount = this.evaluator.countWilds(grid);

            // Soma de multiplicadores dos wilds (per-spin). Sem wilds → multiplicador 1.
            let multSum = 0;
            for (let i = 0; i < wildCount; i++) multSum += this.features.rollFSMultiplier(this.rng);
            const effectiveMult = multSum > 0 ? multSum : 1;
            let spinWin = wayWin * effectiveMult;

            const scatters = this.evaluator.countScatters(grid, this.idx.scatterIdx);
            let retriggered = false;
            if (scatters >= 3) {
                const entry = this.config.scatter_pays[String(scatters)];
                if (entry) spinWin += entry.pay;
                if (scatters >= 4) {
                    remaining += this.config.freespins.retrigger_4_scatter;
                    retriggered = true;
                } else {
                    remaining += this.config.freespins.retrigger_3_scatter;
                    retriggered = true;
                }
            }

            totalWin += spinWin;
            spins.push({
                grid: this.indicesToSymbols(grid),
                win: spinWin,
                wildMultiplierSum: multSum,
                scatters,
                triggeredRetrigger: retriggered,
            });

            if (totalWin >= this.maxWinCap) {
                totalWin = this.maxWinCap;
                break;
            }
        }

        return { triggeredBy, initialSpins, totalSpinsPlayed, totalWin, spins };
    }

    /**
     * Spin de um conjunto de reels.
     * Retorna o grid de índices + a posição inicial de cada reel na strip.
     * O startPositions é exposto pra que o renderizador possa pegar símbolos
     * vizinhos autênticos pros buffers (near-miss visual).
     */
    private spinReelsAsArray(reels: number[][]): { grid: number[]; startPositions: number[] } {
        const grid = new Array<number>(this.gridSize);
        const startPositions = new Array<number>(reels.length);
        for (let r = 0; r < reels.length; r++) {
            const strip = reels[r];
            const stripLen = strip.length;
            const start = this.rng.nextInt(stripLen);
            startPositions[r] = start;
            const base = r * this.rows;
            for (let row = 0; row < this.rows; row++) {
                grid[base + row] = strip[(start + row) % stripLen];
            }
        }
        return { grid, startPositions };
    }

    private indicesToSymbols(grid: number[]): SymbolId[] {
        const out: SymbolId[] = new Array(grid.length);
        for (let i = 0; i < grid.length; i++) out[i] = this.idx.indexToSymbol[grid[i]];
        return out;
    }
}
