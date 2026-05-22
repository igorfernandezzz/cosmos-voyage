import { _decorator, Component, Node, SpriteFrame, Label, resources, find } from 'cc';
import { Reel } from './Reel';
import { SymbolId } from './SlotConfig';
import { MathConfig } from './math/MathConfig';
import { MathEngine } from './math/MathEngine';
import { MathRNG } from './math/MathRNG';
import { RoundResult } from './math/MathTypes';
import { EventBus, classifyWin } from './EventBus';
import { installFeatureStubs } from './stubs/FeatureStubs';

const { ccclass } = _decorator;

enum SlotState { LOADING, IDLE, SPINNING, PAYOUT }

@ccclass('SlotEngine')
export class SlotEngine extends Component {
    private reels: Reel[] = [];
    private spriteMap: Map<SymbolId, SpriteFrame> = new Map();
    private state: SlotState = SlotState.LOADING;

    private math!: MathEngine;
    private balance: number = 1000;
    private bet: number = 1.00;
    private lastWin: number = 0;

    private labels: { balance?: Label; bet?: Label; win?: Label; message?: Label } = {};

    async onLoad() {
        // ── 1. Descobre reels ───────────────────────────────────────────────
        const reelArea = this.node.parent?.getChildByName('ReelArea');
        if (reelArea) {
            for (let i = 0; i < 4; i++) {
                const rn = reelArea.getChildByName('Reel' + i);
                const r = rn?.getComponent(Reel);
                if (r) this.reels.push(r);
            }
        }
        if (this.reels.length !== 4) console.warn('[SlotEngine] reels encontrados:', this.reels.length, '/ 4');

        // ── 2. Labels: busca robusta (qualquer Label dentro do Slot_X) ──────
        this.labels.balance = this.findLabelInSlot('Canvas/Footer/Slot_Balance');
        this.labels.bet     = this.findLabelInSlot('Canvas/Footer/Slot_Bet');
        this.labels.win     = this.findLabelInSlot('Canvas/Footer/Slot_Win');
        const msgN = find('Canvas/InfoBar/Label_message');
        if (msgN) this.labels.message = msgN.getComponent(Label) || undefined;

        // ── 3. Botões — Canvas/Buttons/ ─────────────────────────────────────
        const spinBtn = find('Canvas/Buttons/SpinBtn');
        const betMinus = find('Canvas/Buttons/BetMinus');
        const betPlus  = find('Canvas/Buttons/BetPlus');
        if (spinBtn)  spinBtn.on(Node.EventType.TOUCH_END,  () => this.spin(), this);
        else console.error('[SlotEngine] SpinBtn não encontrado em Canvas/Buttons/SpinBtn');
        if (betMinus) betMinus.on(Node.EventType.TOUCH_END, () => this.decreaseBet(), this);
        if (betPlus)  betPlus.on(Node.EventType.TOUCH_END,  () => this.increaseBet(), this);
    }

    /**
     * Procura o Label de VALOR dentro de Slot_X (Balance/Bet/Win).
     * Estratégia robusta a renomeações inconsistentes:
     *   1º ignora qualquer label com 'title' no nome (são os títulos amarelos)
     *   2º prefere a label cujo conteúdo inicial parseia como número ("100.00", "1.00", "0.00")
     *   3º fallback: primeiro Label não-título
     */
    private findLabelInSlot(parentPath: string): Label | undefined {
        const parent = find(parentPath);
        if (!parent) { console.warn('[SlotEngine] nó não encontrado:', parentPath); return undefined; }
        let numeric: Label | undefined;
        let fallback: Label | undefined;
        let pickedName = '';
        for (const child of parent.children) {
            const lbl = child.getComponent(Label);
            if (!lbl) continue;
            if (child.name.toLowerCase().includes('title')) continue;
            const text = (lbl.string || '').trim();
            const n = parseFloat(text);
            const isNumber = text !== '' && !isNaN(n) && isFinite(n);
            if (isNumber && !numeric) { numeric = lbl; pickedName = child.name; }
            if (!fallback) fallback = lbl;
        }
        const found = numeric || fallback;
        if (!found) console.warn('[SlotEngine] nenhum Label encontrado em', parentPath);
        else console.log(`[SlotEngine] ${parentPath} → label "${pickedName || '(fallback)'}"`);
        return found;
    }

    async start() {
        installFeatureStubs();
        this.setMessage('Carregando...');

        // ── 2. Carrega config matemático ────────────────────────────────────
        try {
            await MathConfig.loadProfile('cosmos-voyage');
        } catch (e) {
            console.error('[SlotEngine] falha ao carregar config:', e);
            this.setMessage('Erro: math config não carregou');
            return;
        }
        console.log('[SlotEngine]', MathConfig.summary());

        // ── 3. Inicializa math engine ───────────────────────────────────────
        this.math = new MathEngine(MathConfig.get(), new MathRNG());
        this.bet = MathConfig.get().bet.default;

        // Hot reload: se o config trocar (admin panel no futuro), re-inicializa
        MathConfig.onConfigChange(newCfg => {
            this.math.reloadConfig(newCfg);
            EventBus.emit({ type: 'CONFIG_RELOADED', config: newCfg });
            console.log('[SlotEngine] config reloaded:', MathConfig.summary());
        });

        // ── 4. Carrega sprites dos símbolos ─────────────────────────────────
        await new Promise<void>((resolve, reject) => {
            resources.loadDir('symbols', SpriteFrame, (err, sprites) => {
                if (err) { reject(err); return; }
                for (const sf of sprites) {
                    const m = /symbol_(.+)/.exec(sf.name || '');
                    if (m) this.spriteMap.set(m[1] as SymbolId, sf);
                }
                resolve();
            });
        }).catch(e => {
            console.error('[SlotEngine] falha ao carregar sprites:', e);
            this.setMessage('Erro: sprites não carregaram');
        });

        this.state = SlotState.IDLE;
        this.updateUI();
        this.setMessage('Spin to win!');

        console.log('[SlotEngine] Pronto. DebugPanel (na cena) vai se conectar via getMathEngine()');
    }

    /** Acesso público ao engine pra ferramentas tipo DebugPanel. */
    getMathEngine(): MathEngine | null {
        return this.math ?? null;
    }

    async spin() {
        if (this.state !== SlotState.IDLE) return;
        if (this.balance < this.bet) {
            this.setMessage('Saldo insuficiente');
            return;
        }

        // Limpa highlights do spin anterior (se houver)
        this.clearAllHighlights();

        // ── DEBITA APOSTA ───────────────────────────────────────────────────
        this.balance -= this.bet;
        this.lastWin = 0;
        this.updateUI();
        EventBus.emit({ type: 'SPIN_REQUESTED', bet: this.bet });
        EventBus.emit({ type: 'BALANCE_CHANGED', balance: this.balance, delta: -this.bet });
        this.setMessage('Spinning...');
        this.state = SlotState.SPINNING;

        // ── RESULTADO MATEMÁTICO (acontece antes da animação) ───────────────
        const result: RoundResult = this.math.playRound();
        const winCash = result.win * this.bet;

        // ── ANIMAÇÃO DOS REELS (Reel/SymbolCell já existentes) ──────────────
        const allSymbols = MathConfig.get().symbols as SymbolId[];
        for (let i = 0; i < this.reels.length; i++) {
            this.reels[i].startSpin(allSymbols, this.spriteMap);
            if (i < this.reels.length - 1) await this.delay(110);
        }
        await this.delay(1100);

        // Constrói a coluna COMPLETA por reel:
        //   • Células VISÍVEIS vêm de result.grid (fonte da verdade — respeita Cosmic Pull
        //     e cenários forçados que possam ter alterado o grid após o spin da strip).
        //   • Células BUFFER (escondidas pelo design) vêm da reel strip via startPositions
        //     — preserva o near-miss visual (símbolo "quase parando").
        const config = MathConfig.get();
        const visibleRows = config.grid.rows;
        for (let r = 0; r < this.reels.length; r++) {
            const strip = config.reel_strips.base[r];
            const stripLen = strip.length;
            const start = result.startPositions[r];
            const cellCount = this.reels[r].cellCount;
            const bufferTop = Math.floor((cellCount - visibleRows) / 2);

            const finalCol: SymbolId[] = new Array(cellCount);
            for (let i = 0; i < cellCount; i++) {
                const visibleIdx = i - bufferTop;
                if (visibleIdx >= 0 && visibleIdx < visibleRows) {
                    // VISÍVEL — sempre da math (respeita Cosmic Pull e forced scenarios)
                    finalCol[i] = result.grid[r * visibleRows + visibleIdx];
                } else {
                    // BUFFER — da strip via startPositions (near-miss authentic)
                    const idx = ((start + visibleIdx) % stripLen + stripLen) % stripLen;
                    finalCol[i] = strip[idx];
                }
            }
            this.reels[r].stopSpin(finalCol, this.spriteMap);
            if (r < this.reels.length - 1) await this.delay(350);
        }
        await this.delay(1050);

        // ── PAYOUT ─────────────────────────────────────────────────────────
        this.state = SlotState.PAYOUT;

        if (result.cosmicPullTriggered && result.cosmicPullInfo) {
            EventBus.emit({
                type: 'COSMIC_PULL_TRIGGERED',
                symbolId: result.cosmicPullInfo.symbol,
                positions: result.cosmicPullInfo.positions,
            });
        }

        EventBus.emit({
            type: 'ROUND_RESULT',
            result,
            bet: this.bet,
            winInCash: winCash,
        });

        if (result.freespins) {
            EventBus.emit({
                type: 'FREESPINS_TRIGGERED',
                scatters: result.freespins.triggeredBy,
                freespinsCount: result.freespins.initialSpins,
            });
            EventBus.emit({
                type: 'FREESPINS_COMPLETED',
                result: result.freespins,
                cash: result.freespins.totalWin * this.bet,
            });
        }

        if (winCash > 0) {
            this.lastWin = winCash;
            this.balance += winCash;
            EventBus.emit({ type: 'BALANCE_CHANGED', balance: this.balance, delta: winCash });

            // Anima as células vencedoras (zoom + brilho em loop)
            this.highlightWinningCells(result.winningPositions);

            const category = classifyWin(result.win);
            EventBus.emit({
                type: 'WIN_PRESENTED',
                category,
                multiplierOfBet: result.win,
                cash: winCash,
            });

            this.setMessage(`WIN R$ ${winCash.toFixed(2)}`);
        } else {
            this.setMessage('Tente novamente');
        }

        this.updateUI();
        this.state = SlotState.IDLE;
    }

    increaseBet() {
        if (this.state !== SlotState.IDLE) return;
        const steps = MathConfig.get().bet.steps;
        const idx = steps.indexOf(this.bet);
        if (idx >= 0 && idx < steps.length - 1) {
            this.bet = steps[idx + 1];
            this.updateUI();
        }
    }

    decreaseBet() {
        if (this.state !== SlotState.IDLE) return;
        const steps = MathConfig.get().bet.steps;
        const idx = steps.indexOf(this.bet);
        if (idx > 0) {
            this.bet = steps[idx - 1];
            this.updateUI();
        }
    }

    private updateUI() {
        if (this.labels.balance) this.labels.balance.string = this.balance.toFixed(2);
        if (this.labels.bet)     this.labels.bet.string     = this.bet.toFixed(2);
        if (this.labels.win)     this.labels.win.string     = this.lastWin.toFixed(2);
    }
    private setMessage(msg: string) {
        if (this.labels.message) this.labels.message.string = msg;
    }
    private delay(ms: number): Promise<void> {
        return new Promise(r => setTimeout(r, ms));
    }

    /** Ativa zoom+brilho nas cells vencedoras (sine loop até o próximo spin). */
    private highlightWinningCells(positions: number[]): void {
        if (positions.length === 0) return;
        const rows = MathConfig.get().grid.rows;
        for (const pos of positions) {
            const reelIdx = Math.floor(pos / rows);
            const rowIdx = pos % rows;
            const cell = this.reels[reelIdx]?.getCellAtVisible(rowIdx, rows);
            if (cell) cell.highlight();
        }
    }

    /** Para qualquer highlight ativo (chamado no início de cada spin). */
    private clearAllHighlights(): void {
        const rows = MathConfig.get()?.grid.rows ?? 3;
        for (const reel of this.reels) {
            for (let row = 0; row < rows; row++) {
                const cell = reel.getCellAtVisible(row, rows);
                if (cell) cell.unhighlight();
            }
        }
    }
}
