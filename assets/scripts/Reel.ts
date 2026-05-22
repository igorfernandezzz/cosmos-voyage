import { _decorator, Component, Vec3, tween, SpriteFrame } from 'cc';
import { SymbolCell } from './SymbolCell';
import { SymbolId } from './SlotConfig';
const { ccclass } = _decorator;

@ccclass('Reel')
export class Reel extends Component {
    private symbolCells: SymbolCell[] = [];
    private gridYs: number[] = [];
    private cellHeight: number = 327;
    private wrapBottom: number = 0;

    private spinning: boolean = false;
    private allSymbols: SymbolId[] = [];
    private spriteMap: Map<SymbolId, SpriteFrame> | null = null;

    private currentSpeed: number = 0;
    private maxSpeed: number = 5500;
    private acceleration: number = 14000;

    onLoad() {
        const cells: SymbolCell[] = [];
        for (const child of this.node.children) {
            const c = child.getComponent(SymbolCell);
            if (c) cells.push(c);
        }
        cells.sort((a, b) => (b as any).node.position.y - (a as any).node.position.y);
        this.symbolCells = cells;
        this.gridYs = cells.map(c => (c as any).node.position.y);

        if (this.gridYs.length >= 2) {
            this.cellHeight = Math.abs(this.gridYs[0] - this.gridYs[1]);
        }
        if (this.gridYs.length > 0) {
            this.wrapBottom = this.gridYs[this.gridYs.length - 1] - this.cellHeight * 0.5;
        }
    }

    startSpin(allSymbols: SymbolId[], spriteMap: Map<SymbolId, SpriteFrame>) {
        this.allSymbols = allSymbols;
        this.spriteMap = spriteMap;
        this.spinning = true;
        this.currentSpeed = 0;
    }

    update(dt: number) {
        if (!this.spinning || !this.spriteMap) return;

        if (this.currentSpeed < this.maxSpeed) {
            this.currentSpeed = Math.min(this.maxSpeed, this.currentSpeed + this.acceleration * dt);
        }

        const dy = -this.currentSpeed * dt;
        const cycle = this.cellHeight * this.symbolCells.length;

        for (const cell of this.symbolCells) {
            if (!cell) continue;
            const node = (cell as any).node;
            let newY = node.position.y + dy;

            if (newY < this.wrapBottom - this.cellHeight * 0.5) {
                newY += cycle;
                const rand = this.allSymbols[Math.floor(Math.random() * this.allSymbols.length)];
                const sf = this.spriteMap.get(rand);
                if (sf) cell.setSymbol(rand, sf);
            }

            node.setPosition(node.position.x, newY, node.position.z);
        }
    }

    /**
     * Quantas células esse reel tem (topo + visíveis + base).
     * O SlotEngine usa pra saber quantos símbolos mandar no stopSpin.
     */
    get cellCount(): number { return this.symbolCells.length; }

    /**
     * Retorna a SymbolCell que está atualmente posicionada na linha visível X (0-indexed, topo→base).
     * Ordena por position.y DESCENDENTE no momento da chamada, então deve ser chamado
     * APÓS o tween de stopSpin terminar (caso contrário a posição é instável).
     */
    getCellAtVisible(visibleRow: number, visibleCount: number): SymbolCell | null {
        const sorted = [...this.symbolCells].sort((a, b) => (b as any).node.position.y - (a as any).node.position.y);
        const bufferTop = Math.floor((sorted.length - visibleCount) / 2);
        return sorted[bufferTop + visibleRow] || null;
    }

    /**
     * Para o reel. `fullColumnSymbols` deve ter EXATAMENTE `cellCount` símbolos,
     * ordenados do topo (índice 0) pra base. O caller (SlotEngine) é responsável
     * por incluir os símbolos do buffer (escondidos pelo design) — eles devem vir
     * da MESMA reel strip da matemática para preservar o near-miss visual.
     */
    stopSpin(fullColumnSymbols: SymbolId[], spriteMap: Map<SymbolId, SpriteFrame>) {
        this.spinning = false;

        const sorted = [...this.symbolCells].sort((a, b) => b.node.position.y - a.node.position.y);
        const n = Math.min(sorted.length, fullColumnSymbols.length);
        if (fullColumnSymbols.length !== sorted.length) {
            console.warn(`[Reel] esperava ${sorted.length} símbolos, recebeu ${fullColumnSymbols.length}`);
        }

        for (let i = 0; i < n; i++) {
            const cell = sorted[i];
            if (!cell) continue;
            const sf = spriteMap.get(fullColumnSymbols[i]);
            if (sf) cell.setSymbol(fullColumnSymbols[i], sf);

            const targetY = this.gridYs[i];
            const node = (cell as any).node;
            tween(node)
                .to(1.0, { position: new Vec3(node.position.x, targetY, node.position.z) },
                    { easing: 'quintOut' })
                .start();
        }
    }
}
