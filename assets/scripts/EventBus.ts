// EventBus — pub/sub global do jogo.
//
// Por que existe: desacoplar a LÓGICA (math, state) das ANIMAÇÕES/UI.
// O SlotEngine emite eventos quando algo acontece; quem quiser anima ouve.
// Enquanto não temos os prefabs reais, os stubs ouvem e fazem console.log.
// Quando os prefabs existirem, é só substituir o stub pelo prefab handler — zero refactor.
//
// Eventos do jogo Cosmos Voyage:

import { GameConfig, RoundResult, FreeSpinsResult } from './math/MathTypes';

export type GameEvent =
    | { type: 'SPIN_REQUESTED'; bet: number }
    | { type: 'BALANCE_CHANGED'; balance: number; delta: number }
    | { type: 'COSMIC_PULL_TRIGGERED'; symbolId: string; positions: number[] }
    | { type: 'ROUND_RESULT'; result: RoundResult; bet: number; winInCash: number }
    | { type: 'WIN_PRESENTED'; category: WinCategory; multiplierOfBet: number; cash: number }
    | { type: 'FREESPINS_TRIGGERED'; scatters: number; freespinsCount: number }
    | { type: 'FREESPINS_COMPLETED'; result: FreeSpinsResult; cash: number }
    | { type: 'CONFIG_RELOADED'; config: GameConfig };

export type WinCategory = 'NONE' | 'NORMAL' | 'BIG_WIN' | 'MEGA_WIN' | 'SUPER_WIN' | 'COSMIC_WIN';

/** Classifica um win pelos thresholds do spec (PAYTABLE.md §7).
 *  Padrão industria iGaming: BIG começa em 10x. */
export function classifyWin(multiplierOfBet: number): WinCategory {
    if (multiplierOfBet <= 0) return 'NONE';
    if (multiplierOfBet < 10)  return 'NORMAL';
    if (multiplierOfBet < 20)  return 'BIG_WIN';
    if (multiplierOfBet < 50)  return 'MEGA_WIN';
    if (multiplierOfBet < 150) return 'SUPER_WIN';
    return 'COSMIC_WIN';
}

type Handler = (event: GameEvent) => void;

class EventBusImpl {
    private handlers: Handler[] = [];

    on(handler: Handler): () => void {
        this.handlers.push(handler);
        return () => {
            const i = this.handlers.indexOf(handler);
            if (i >= 0) this.handlers.splice(i, 1);
        };
    }

    emit(event: GameEvent): void {
        for (const h of this.handlers) {
            try { h(event); }
            catch (e) { console.error('[EventBus] handler threw:', e); }
        }
    }
}

export const EventBus = new EventBusImpl();
