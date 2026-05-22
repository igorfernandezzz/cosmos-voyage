// Cenários debug — cada um produz um RoundResult que é uma POSSIBILIDADE REAL DO JOGO.
//
// Estratégia: rejection sampling.
//   • Roda spins reais (RNG genuíno + reel strips + features) em loop
//   • Aceita o primeiro que cai na categoria desejada
//   • Aborta após N tentativas (fallback) se categoria muito rara
//
// Resultado: cada force gera um grid DIFERENTE (variedade natural), com win amount
// dentro da categoria, refletindo o que o jogador realmente veria.

import { Color } from 'cc';
import { MathEngine, ScenarioApplier } from '../math/MathEngine';
import { RoundResult } from '../math/MathTypes';

export interface DebugScenario {
    id: string;
    label: string;
    color: Color;
    description: string;
    apply: ScenarioApplier;
}

// ── Cores ──────────────────────────────────────────────────────────────────
const C_NEUTRAL = new Color(80, 80, 100, 220);
const C_SMALL   = new Color(60, 110, 80, 220);
const C_BIG     = new Color(180, 120, 30, 220);
const C_MEGA    = new Color(140, 60, 160, 220);
const C_SUPER   = new Color(200, 60, 100, 220);
const C_COSMIC  = new Color(40, 120, 200, 230);
const C_FEATURE = new Color(150, 80, 200, 220);
const C_RESET   = new Color(60, 60, 70, 220);

// ── Limites de tentativas por categoria ────────────────────────────────────
// Valores conservadores pra garantir latência < 20ms (imperceptível ao usuário).
// Se em N tentativas não achou, mostra warning e retorna último spin (raro).
const MAX_ATTEMPTS_COMMON = 500;       // BIG (hit ~2%) e MEGA (hit ~0.5%): 99%+ ok
const MAX_ATTEMPTS_RARE   = 5_000;     // SUPER, COSMIC, FS 4-scatter: pode ocasionalmente falhar
const MAX_ATTEMPTS_SMALL  = 50;        // small win, no_win, near_miss (hit > 12%)

// ── Helpers de rejection sampling ──────────────────────────────────────────

/**
 * Roda spins reais até o win cair entre [min, max). Retorna o primeiro match.
 * Se não achar em maxAttempts, retorna o último spin com warning.
 */
function rollUntilWin(
    e: MathEngine,
    minMult: number,
    maxMult: number,
    maxAttempts: number,
): RoundResult {
    let last: RoundResult | null = null;
    for (let i = 0; i < maxAttempts; i++) {
        const r = e.playRoundReal();
        last = r;
        if (r.win >= minMult && r.win < maxMult) {
            return r;
        }
    }
    console.warn(`[Debug] Não encontrou win em [${minMult}, ${maxMult}) após ${maxAttempts} tentativas. Retornando último spin (win=${last?.win.toFixed(2)}x).`);
    return last!;
}

/** Roda spins reais até disparar exatamente N scatters. */
function rollUntilScatters(e: MathEngine, target: number, maxAttempts: number): RoundResult {
    let last: RoundResult | null = null;
    for (let i = 0; i < maxAttempts; i++) {
        const r = e.playRoundReal();
        last = r;
        if (r.scatters === target) return r;
    }
    console.warn(`[Debug] Não conseguiu ${target} scatters após ${maxAttempts} tentativas.`);
    return last!;
}

/** Roda 1 spin com Cosmic Pull probability = 100% (garante trigger). */
function rollWithGuaranteedCosmicPull(e: MathEngine): RoundResult {
    e.setCosmicPullProbabilityOverride(1.0);
    try {
        return e.playRoundReal();
    } finally {
        e.setCosmicPullProbabilityOverride(null);
    }
}

/** Roda spins reais até dar 0 win. */
function rollUntilNoWin(e: MathEngine, maxAttempts: number): RoundResult {
    let last: RoundResult | null = null;
    for (let i = 0; i < maxAttempts; i++) {
        const r = e.playRoundReal();
        last = r;
        if (r.win === 0) return r;
    }
    return last!;
}

/**
 * Near-miss DE VERDADE: roda até achar um spin sem win onde tem o MESMO premium
 * (H1, H2 ou H3) em 3 reels consecutivos a partir do reel 0, e QUEBRA no último.
 *
 * Isso é o "ahh, perdi por 1 símbolo" — visualmente impactante.
 */
function rollNearMiss(e: MathEngine, maxAttempts: number): RoundResult {
    let last: RoundResult | null = null;
    const rows = 3;
    const reels = 4;
    for (let i = 0; i < maxAttempts; i++) {
        const r = e.playRoundReal();
        last = r;
        if (r.win !== 0) continue;

        // Pra cada premium top: conta em quantos reels (esquerda → direita) aparece consecutivo
        for (const sym of ['h1', 'h2', 'h3'] as const) {
            let consecutive = 0;
            for (let c = 0; c < reels; c++) {
                let hasInCol = false;
                for (let row = 0; row < rows; row++) {
                    if (r.grid[c * rows + row] === sym) { hasInCol = true; break; }
                }
                if (hasInCol) consecutive++;
                else break;
            }
            // 3 reels consecutivos + falhou no último = near-miss clássico
            if (consecutive === 3 && reels === 4) {
                return r;
            }
        }
    }
    console.warn('[Debug] Não achou near-miss clássico, retornando último spin sem win');
    return last!;
}

// ── Cenários ───────────────────────────────────────────────────────────────

export const DEBUG_SCENARIOS: DebugScenario[] = [
    {
        id: 'NO_WIN',
        label: '⬜ No Win',
        color: C_NEUTRAL,
        description: 'Spin real sem combinação',
        apply: (e) => rollUntilNoWin(e, MAX_ATTEMPTS_SMALL),
    },

    {
        id: 'SMALL_WIN',
        label: '🟢 Small Win (<10x)',
        color: C_SMALL,
        description: 'Spin real com win pequeno (0 < win < 10x bet)',
        apply: (e) => rollUntilWin(e, 0.01, 10, MAX_ATTEMPTS_SMALL),
    },

    {
        id: 'BIG_WIN',
        label: '✨ Big Win (10-20x)',
        color: C_BIG,
        description: 'Spin real na categoria BIG_WIN',
        apply: (e) => rollUntilWin(e, 10, 20, MAX_ATTEMPTS_COMMON),
    },

    {
        id: 'MEGA_WIN',
        label: '💜 Mega Win (20-50x)',
        color: C_MEGA,
        description: 'Spin real na categoria MEGA_WIN',
        apply: (e) => rollUntilWin(e, 20, 50, MAX_ATTEMPTS_COMMON),
    },

    {
        id: 'SUPER_WIN',
        label: '🌟 Super Win (50-150x)',
        color: C_SUPER,
        description: 'Spin real na categoria SUPER_WIN',
        apply: (e) => rollUntilWin(e, 50, 150, MAX_ATTEMPTS_RARE),
    },

    {
        id: 'COSMIC_WIN',
        label: '🌌 Cosmic Win (150x+)',
        color: C_COSMIC,
        description: 'Spin real na categoria COSMIC_WIN (super raro: 1 em ~1450 spins)',
        apply: (e) => rollUntilWin(e, 150, Infinity, MAX_ATTEMPTS_RARE),
    },

    {
        id: 'COSMIC_PULL',
        label: '🌠 Cosmic Pull (garantido)',
        color: C_FEATURE,
        description: 'Próximo spin com CP probability = 100% — resultado natural com CP ativado',
        apply: (e) => rollWithGuaranteedCosmicPull(e),
    },

    {
        id: 'FS_3_SCATTER',
        label: '🚀 Free Spins (3 scatter)',
        color: C_FEATURE,
        description: 'Spin real até cair exatos 3 scatters (1 em ~270 spins)',
        apply: (e) => rollUntilScatters(e, 3, MAX_ATTEMPTS_COMMON),
    },

    {
        id: 'FS_4_SCATTER',
        label: '🚀 Free Spins (4 scatter)',
        color: C_FEATURE,
        description: 'Spin real até cair exatos 4 scatters (1 em ~10000 spins — pode falhar)',
        apply: (e) => rollUntilScatters(e, 4, MAX_ATTEMPTS_RARE),
    },

    {
        id: 'NEAR_MISS',
        label: '😬 Near-Miss (3 premium + miss)',
        color: C_NEUTRAL,
        description: 'Spin real: H1/H2/H3 nos 3 primeiros reels + falha no 4º. Hit rate ~0.5%',
        apply: (e) => rollNearMiss(e, MAX_ATTEMPTS_RARE),
    },

    {
        id: 'RESET',
        label: '↩ Voltar ao RNG normal',
        color: C_RESET,
        description: 'Cancela cenário forçado',
        // Não usado como apply — o DebugPanel intercepta o RESET pra chamar forceNext(null).
        apply: (e) => e.playRoundReal(),
    },
];
