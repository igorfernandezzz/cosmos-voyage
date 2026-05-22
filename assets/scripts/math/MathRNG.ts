// Mulberry32 — mesmo RNG validado no simulador Node.
// Determinístico por seed, 2^32 período, passa SmallCrush.
// NÃO usar em produção real — em prod, RNG vem do servidor certificado.

export class MathRNG {
    private a: number;

    constructor(seed: number = Date.now()) {
        this.a = (seed >>> 0) || 1;
    }

    nextUint32(): number {
        this.a |= 0;
        this.a = (this.a + 0x6D2B79F5) | 0;
        let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return (t ^ (t >>> 14)) >>> 0;
    }

    nextFloat(): number {
        return this.nextUint32() / 4294967296;
    }

    nextInt(maxExclusive: number): number {
        return this.nextUint32() % maxExclusive;
    }

    /** Pick por pesos inteiros. weights = [w0, w1, ...], total = soma. */
    weightedPick(weights: number[], total: number): number {
        let r = this.nextInt(total);
        for (let i = 0; i < weights.length; i++) {
            r -= weights[i];
            if (r < 0) return i;
        }
        return weights.length - 1;
    }
}
