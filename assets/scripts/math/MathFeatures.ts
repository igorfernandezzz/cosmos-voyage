// Features: Cosmic Pull (base game) e Wild Multipliers (free spins).
// Pré-computa pesos no construtor pra evitar trabalho a cada spin.

import { GameConfig } from './MathTypes';
import { MathRNG } from './MathRNG';
import { SymbolIndex } from './MathEvaluator';

export class MathFeatures {
    // Cosmic Pull
    private cpSymbolIndices: number[];
    private cpSymbolWeights: number[];
    private cpSymbolTotal: number;
    private cpPosCounts: number[];
    private cpPosWeights: number[];
    private cpPosTotal: number;

    // FS multipliers
    private fsMultValues: number[];
    private fsMultWeights: number[];
    private fsMultTotal: number;

    constructor(config: GameConfig, idx: SymbolIndex) {
        const cp = config.cosmic_pull;
        this.cpSymbolIndices = [];
        this.cpSymbolWeights = [];
        this.cpSymbolTotal = 0;
        for (const sym of Object.keys(cp.symbol_weights)) {
            const w = cp.symbol_weights[sym];
            this.cpSymbolIndices.push(idx.symbolToIndex[sym]);
            this.cpSymbolWeights.push(w);
            this.cpSymbolTotal += w;
        }

        this.cpPosCounts = [];
        this.cpPosWeights = [];
        this.cpPosTotal = 0;
        for (const k of Object.keys(cp.position_count_weights)) {
            const w = cp.position_count_weights[k];
            this.cpPosCounts.push(parseInt(k, 10));
            this.cpPosWeights.push(w);
            this.cpPosTotal += w;
        }

        const fs = config.freespins;
        this.fsMultValues = [];
        this.fsMultWeights = [];
        this.fsMultTotal = 0;
        for (const k of Object.keys(fs.wild_multiplier_weights)) {
            const w = fs.wild_multiplier_weights[k];
            this.fsMultValues.push(parseInt(k, 10));
            this.fsMultWeights.push(w);
            this.fsMultTotal += w;
        }
    }

    /** Aplica Cosmic Pull IN PLACE no grid. Retorna o symbol/count se aplicou, ou null. */
    tryCosmicPull(grid: number[], rng: MathRNG, probability: number): { symbolIdx: number; positions: number[] } | null {
        if (rng.nextFloat() >= probability) return null;

        const symbolIdx = this.cpSymbolIndices[rng.weightedPick(this.cpSymbolWeights, this.cpSymbolTotal)];
        const positionCount = this.cpPosCounts[rng.weightedPick(this.cpPosWeights, this.cpPosTotal)];

        const gridLen = grid.length;
        const positions: number[] = [];
        const taken = new Set<number>();
        let safety = 0;
        while (positions.length < positionCount && safety < 50) {
            const p = rng.nextInt(gridLen);
            if (!taken.has(p)) {
                taken.add(p);
                positions.push(p);
            }
            safety++;
        }
        for (const p of positions) grid[p] = symbolIdx;
        return { symbolIdx, positions };
    }

    rollFSMultiplier(rng: MathRNG): number {
        return this.fsMultValues[rng.weightedPick(this.fsMultWeights, this.fsMultTotal)];
    }
}
