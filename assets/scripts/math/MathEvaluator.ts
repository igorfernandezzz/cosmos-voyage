// 81-Ways evaluator.
// Para cada símbolo pagável: caminha esquerda→direita, conta (símbolo+wild) por reel.
// Para se contagem=0. Se reels casados >= 3 E há ao menos 1 não-wild → paga.
// A regra "ao menos 1 não-wild" evita exploit clássico de pure-wild line pagar todos os símbolos.

import { GameConfig, SymbolId } from './MathTypes';

export interface SymbolIndex {
    symbolToIndex: Record<SymbolId, number>;
    indexToSymbol: SymbolId[];
    wildIdx: number;
    scatterIdx: number;
    baseReels: number[][];
    fsReels: number[][];
}

export function buildSymbolIndex(config: GameConfig): SymbolIndex {
    const indexToSymbol = config.symbols.slice();
    const symbolToIndex: Record<SymbolId, number> = {};
    for (let i = 0; i < indexToSymbol.length; i++) {
        symbolToIndex[indexToSymbol[i]] = i;
    }
    const mapStrips = (strips: SymbolId[][]) =>
        strips.map(reel => reel.map(s => symbolToIndex[s]));

    return {
        symbolToIndex,
        indexToSymbol,
        wildIdx: symbolToIndex[config.wild_symbol],
        scatterIdx: symbolToIndex[config.scatter_symbol],
        baseReels: mapStrips(config.reel_strips.base),
        fsReels: mapStrips(config.reel_strips.freespins),
    };
}

export class MathEvaluator {
    private wildIdx: number;
    private reels: number;
    private rows: number;
    private paySymbols: number[];     // índices dos símbolos com paytable
    private payTable: number[][];     // payTable[symIdx][reelsMatched] = multiplicador

    constructor(config: GameConfig, idx: SymbolIndex) {
        this.wildIdx = idx.wildIdx;
        this.reels = config.grid.reels;
        this.rows = config.grid.rows;
        this.paySymbols = [];
        this.payTable = new Array(idx.indexToSymbol.length);
        for (let i = 0; i < idx.indexToSymbol.length; i++) this.payTable[i] = [0, 0, 0, 0, 0, 0];

        for (const symKey of Object.keys(config.paytable)) {
            const i = idx.symbolToIndex[symKey];
            this.paySymbols.push(i);
            const entry = config.paytable[symKey];
            for (const reelsKey of Object.keys(entry)) {
                this.payTable[i][parseInt(reelsKey, 10)] = (entry as any)[reelsKey];
            }
        }
    }

    /** Avalia ways num grid. Retorna win total (× bet). */
    evaluateWays(grid: number[]): number {
        let totalWin = 0;
        const rows = this.rows;
        const wildIdx = this.wildIdx;

        for (let s = 0; s < this.paySymbols.length; s++) {
            const sym = this.paySymbols[s];
            let ways = 1;
            let reelsMatched = 0;
            let hasRealSymbol = false;

            for (let r = 0; r < this.reels; r++) {
                let countSymOrWild = 0;
                let countRealSym = 0;
                const base = r * rows;
                for (let row = 0; row < rows; row++) {
                    const cell = grid[base + row];
                    if (cell === sym) {
                        countSymOrWild++;
                        countRealSym++;
                    } else if (cell === wildIdx) {
                        countSymOrWild++;
                    }
                }
                if (countSymOrWild === 0) break;
                ways *= countSymOrWild;
                reelsMatched++;
                if (countRealSym > 0) hasRealSymbol = true;
            }

            if (reelsMatched >= 3 && hasRealSymbol) {
                const mult = this.payTable[sym][reelsMatched];
                if (mult > 0) totalWin += ways * mult;
            }
        }

        return totalWin;
    }

    countScatters(grid: number[], scatterIdx: number): number {
        let count = 0;
        for (let i = 0; i < grid.length; i++) if (grid[i] === scatterIdx) count++;
        return count;
    }

    countWilds(grid: number[]): number {
        let count = 0;
        for (let i = 0; i < grid.length; i++) if (grid[i] === this.wildIdx) count++;
        return count;
    }

    /**
     * Re-percorre o grid e retorna as posições (índice no grid = reel*rows+row)
     * de TODAS as células que participaram de algum win (ways + scatter).
     * Wilds participantes são incluídos. Posições são únicas (sem duplicatas).
     */
    getWinningPositions(grid: number[], scatterIdx: number): number[] {
        const positions = new Set<number>();
        const rows = this.rows;
        const wildIdx = this.wildIdx;

        // Ways wins — mesma lógica de evaluateWays, mas coletando posições
        for (let s = 0; s < this.paySymbols.length; s++) {
            const sym = this.paySymbols[s];
            let reelsMatched = 0;
            let hasRealSymbol = false;

            for (let r = 0; r < this.reels; r++) {
                let countSymOrWild = 0;
                let countRealSym = 0;
                const base = r * rows;
                for (let row = 0; row < rows; row++) {
                    const cell = grid[base + row];
                    if (cell === sym) { countSymOrWild++; countRealSym++; }
                    else if (cell === wildIdx) { countSymOrWild++; }
                }
                if (countSymOrWild === 0) break;
                reelsMatched++;
                if (countRealSym > 0) hasRealSymbol = true;
            }

            if (reelsMatched >= 3 && hasRealSymbol && this.payTable[sym][reelsMatched] > 0) {
                // Adiciona TODAS as células dos reels que casaram
                for (let r = 0; r < reelsMatched; r++) {
                    const base = r * rows;
                    for (let row = 0; row < rows; row++) {
                        const cell = grid[base + row];
                        if (cell === sym || cell === wildIdx) positions.add(base + row);
                    }
                }
            }
        }

        // Scatter wins (em qualquer posição se 3+)
        let scatterCount = 0;
        for (let i = 0; i < grid.length; i++) if (grid[i] === scatterIdx) scatterCount++;
        if (scatterCount >= 3) {
            for (let i = 0; i < grid.length; i++) {
                if (grid[i] === scatterIdx) positions.add(i);
            }
        }

        return Array.from(positions).sort((a, b) => a - b);
    }
}
