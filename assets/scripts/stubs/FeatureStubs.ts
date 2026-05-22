// STUBS — substitutos temporários para prefabs/animações ainda não criadas.
//
// Cada handler aqui SERÁ trocado por um prefab/animação real conforme o design avança.
// Ex: quando o prefab "BigWinPresenter" existir, ele se inscreve no mesmo evento
// 'WIN_PRESENTED' e este stub pode ser removido sem mexer em nada da lógica.
//
// Para ativar: importe `installFeatureStubs` uma vez no SlotEngine.start().

import { EventBus, GameEvent } from '../EventBus';

let installed = false;

export function installFeatureStubs(): void {
    if (installed) return;
    installed = true;

    EventBus.on((e: GameEvent) => {
        switch (e.type) {
            case 'COSMIC_PULL_TRIGGERED':
                console.log(`[STUB] 🌌 Cosmic Pull → símbolo "${e.symbolId}" plopado em ${e.positions.length} posições`);
                break;

            case 'FREESPINS_TRIGGERED':
                console.log(`[STUB] 🚀 FREE SPINS! ${e.scatters} scatters → ${e.freespinsCount} free spins`);
                break;

            case 'FREESPINS_COMPLETED':
                console.log(
                    `[STUB] 🎉 FS terminou: ${e.result.totalSpinsPlayed} spins jogados, ` +
                    `total ${e.result.totalWin.toFixed(2)}x bet (R$ ${e.cash.toFixed(2)})`
                );
                break;

            case 'WIN_PRESENTED':
                if (e.category === 'NONE' || e.category === 'NORMAL') break;
                if (e.category === 'BIG_WIN') break;  // tem BigWinPresenter agora
                const emoji = ({
                    MEGA_WIN:   '💜 MEGA WIN',
                    SUPER_WIN:  '🌟 SUPER WIN',
                    COSMIC_WIN: '🌌 COSMIC WIN',
                } as Record<string, string>)[e.category];
                if (emoji) {
                    console.log(`[STUB] ${emoji}: ${e.multiplierOfBet.toFixed(2)}x bet → R$ ${e.cash.toFixed(2)}`);
                }
                break;

            case 'ROUND_RESULT':
                if (e.result.win === 0) {
                    console.log(`[STUB] spin: 0 win`);
                } else {
                    console.log(
                        `[STUB] spin: win ${e.result.win.toFixed(2)}x bet ` +
                        `(R$ ${e.winInCash.toFixed(2)}) — ` +
                        `base ${e.result.baseWin.toFixed(2)}x` +
                        (e.result.freespins ? ` + FS ${e.result.freespins.totalWin.toFixed(2)}x` : '')
                    );
                }
                break;
        }
    });

    console.log('[Stubs] FeatureStubs instalados — substitua por prefabs reais conforme forem criados.');
}
