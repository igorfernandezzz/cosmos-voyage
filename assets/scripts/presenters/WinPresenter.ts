// WinPresenter — controller GENÉRICO de animação de win.
//
// 1 componente, 1 prefab por categoria. Reutilizável entre jogos:
//   • Copia scripts/ + prefabs/wins/ + resources/numbers/ + resources/titles/
//   • Troca os PNGs (números e títulos)
//   • Conecta ao SlotEngine que dispara EventBus.emit({type:'WIN_PRESENTED', category, cash})
//   • Done — plug-and-play.
//
// SETUP NA PREFAB:
//   Estrutura sugerida:
//     PrefabRoot (com WinPresenter)
//     ├─ TitleSprite (Sprite — opcional, usa quando @property titleSprite tiver SpriteFrame)
//     └─ ValueContainer (Node com SpriteNumber)
//   Arraste no Inspector:
//     • category: BIG_WIN (ou outra)
//     • titleSpriteNode: o nó TitleSprite
//     • titleSprite: SpriteFrame do título
//     • valueDisplay: o SpriteNumber dentro de ValueContainer

import {
    _decorator, Component, Node, Vec3, Sprite, SpriteFrame,
    tween, Tween, Enum,
} from 'cc';
import { EventBus, GameEvent, WinCategory } from '../EventBus';
import { SpriteNumber } from '../ui/SpriteNumber';

const { ccclass, property } = _decorator;

// Enum proxy pra dropdown no Inspector (Cocos exige string union → enum).
enum WinCategoryEnum {
    BIG_WIN    = 0,
    MEGA_WIN   = 1,
    SUPER_WIN  = 2,
    COSMIC_WIN = 3,
}
const ENUM_TO_CATEGORY: Record<number, WinCategory> = {
    [WinCategoryEnum.BIG_WIN]:    'BIG_WIN',
    [WinCategoryEnum.MEGA_WIN]:   'MEGA_WIN',
    [WinCategoryEnum.SUPER_WIN]:  'SUPER_WIN',
    [WinCategoryEnum.COSMIC_WIN]: 'COSMIC_WIN',
};

@ccclass('WinPresenter')
export class WinPresenter extends Component {

    // ════════════════════════════════════════════════════════════════════════
    // CONFIGURAÇÃO PRINCIPAL (Inspector)
    // ════════════════════════════════════════════════════════════════════════

    @property({ type: Enum(WinCategoryEnum), tooltip: 'Qual categoria de WIN_PRESENTED essa prefab anima.' })
    category: WinCategoryEnum = WinCategoryEnum.BIG_WIN;

    // ── Título gráfico ────────────────────────────────────────────────────

    @property({ type: SpriteFrame, tooltip: 'PNG do título (ex: bigwin_title.png). Usa apenas titleSprite.' })
    titleSprite: SpriteFrame | null = null;

    @property({ type: Node, tooltip: 'Nó filho com cc.Sprite — onde aplicar o titleSprite.' })
    titleSpriteNode: Node | null = null;

    // ── Display do valor (rollup) ──────────────────────────────────────────

    @property({ type: SpriteNumber, tooltip: 'O SpriteNumber dentro da prefab que mostra o R$ X,XXX.XX.' })
    valueDisplay: SpriteNumber | null = null;

    // ── Animação ───────────────────────────────────────────────────────────

    @property({ tooltip: 'Duração da animação de entrada (segundos).' })
    entranceDuration: number = 0.6;

    @property({ tooltip: 'Duração do rollup do valor (segundos).' })
    rollupDuration: number = 1.5;

    @property({ tooltip: 'Tempo que fica visível depois do rollup (segundos).' })
    holdDuration: number = 1.5;

    @property({ tooltip: 'Duração do fade out (segundos).' })
    fadeOutDuration: number = 0.4;

    @property({ tooltip: 'Scale máximo no pico do bounce de entrada.' })
    entrancePeakScale: number = 1.2;

    @property({ tooltip: 'Amplitude do wobble idle (1.03 = 3% maior).' })
    idleWobbleScale: number = 1.03;

    @property({ tooltip: 'Esconder no início (true) ou começar visível (false — útil pra preview).' })
    hideOnLoad: boolean = true;

    // ════════════════════════════════════════════════════════════════════════
    // ESTADO INTERNO
    // ════════════════════════════════════════════════════════════════════════

    private unsubscribe: (() => void) | null = null;
    private wobbleTween: Tween<Node> | null = null;

    onLoad() {
        // Configura visibilidade inicial
        if (this.hideOnLoad) this.node.active = false;

        // Configura título gráfico
        this.applyTitleConfig();

        // Subscribe no EventBus
        this.unsubscribe = EventBus.on((e: GameEvent) => {
            if (e.type !== 'WIN_PRESENTED') return;
            if (e.category !== ENUM_TO_CATEGORY[this.category]) return;
            this.show(e.cash);
        });
    }

    onDestroy() {
        if (this.unsubscribe) this.unsubscribe();
        this.killWobble();
    }

    // ════════════════════════════════════════════════════════════════════════
    // SHOW — anima a prefab
    // ════════════════════════════════════════════════════════════════════════

    show(cashValue: number): void {
        Tween.stopAllByTarget(this.node);
        this.killWobble();

        this.node.active = true;
        this.node.setScale(0.1, 0.1, 1);

        // Reset value display pra 0
        if (this.valueDisplay) this.valueDisplay.setValue(0);

        // Entrada: bounce
        tween(this.node)
            .to(this.entranceDuration * 0.7, {
                scale: new Vec3(this.entrancePeakScale, this.entrancePeakScale, 1),
            }, { easing: 'backOut' })
            .to(this.entranceDuration * 0.3, {
                scale: new Vec3(1.0, 1.0, 1),
            }, { easing: 'quadOut' })
            .call(() => {
                this.startWobble();
                this.runRollup(cashValue);
            })
            .start();
    }

    private runRollup(cashValue: number): void {
        const proxy = { v: 0 };
        tween(proxy)
            .to(this.rollupDuration, { v: cashValue }, {
                easing: 'quartOut',
                onUpdate: () => { if (this.valueDisplay) this.valueDisplay.setValue(proxy.v); },
            })
            .call(() => {
                if (this.valueDisplay) this.valueDisplay.setValue(cashValue);

                // Snap final + hold + fade out
                tween(this.node)
                    .to(0.08, { scale: new Vec3(1.15, 1.15, 1) })
                    .to(0.08, { scale: new Vec3(1.0, 1.0, 1) })
                    .delay(this.holdDuration)
                    .call(() => this.fadeOut())
                    .start();
            })
            .start();
    }

    private fadeOut(): void {
        this.killWobble();

        // Fade out: shrink.
        tween(this.node)
            .to(this.fadeOutDuration, {
                scale: new Vec3(0, 0, 1),
            }, { easing: 'cubicIn' })
            .call(() => {
                this.node.active = false;
            })
            .start();
    }

    // ════════════════════════════════════════════════════════════════════════
    // HELPERS
    // ════════════════════════════════════════════════════════════════════════

    private applyTitleConfig(): void {
        if (this.titleSprite && this.titleSpriteNode) {
            const sp = this.titleSpriteNode.getComponent(Sprite);
            if (sp) sp.spriteFrame = this.titleSprite;
            this.titleSpriteNode.active = true;
        } else if (this.titleSpriteNode) {
            this.titleSpriteNode.active = false;
        }
    }

    private startWobble(): void {
        this.killWobble();
        this.wobbleTween = tween(this.node)
            .to(0.5, { scale: new Vec3(this.idleWobbleScale, this.idleWobbleScale, 1) }, { easing: 'sineInOut' })
            .to(0.5, { scale: new Vec3(1.0, 1.0, 1) }, { easing: 'sineInOut' })
            .union()
            .repeatForever()
            .start();
    }

    private killWobble(): void {
        if (this.wobbleTween) {
            this.wobbleTween.stop();
            this.wobbleTween = null;
        }
    }
}
