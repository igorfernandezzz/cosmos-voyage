import { _decorator, Component, Sprite, SpriteFrame, tween, Tween, Vec3, Color } from 'cc';
import { SymbolId } from './SlotConfig';
const { ccclass, property } = _decorator;

@ccclass('SymbolCell')
export class SymbolCell extends Component {
    @property({ type: Sprite })
    sprite: Sprite | null = null;

    private _symbolId: SymbolId = 'h1';
    private _highlightTweens: Tween<any>[] = [];

    // Estado-base (capturado no onLoad pra restaurar exato)
    private _baseScale: Vec3 = new Vec3(1, 1, 1);
    private _baseColor: Color = new Color(255, 255, 255, 255);

    onLoad() {
        if (!this.sprite) this.sprite = this.getComponent(Sprite);
        this._baseScale = this.node.scale.clone();
        if (this.sprite) this._baseColor = this.sprite.color.clone();
    }

    setSymbol(id: SymbolId, sf: SpriteFrame) {
        this._symbolId = id;
        if (this.sprite) this.sprite.spriteFrame = sf;
    }

    get symbolId(): SymbolId { return this._symbolId; }

    /**
     * Inicia o highlight: zoom sine-in-out + brilho (tint mais claro) em loop.
     * Idempotente — chamar de novo não duplica tweens.
     */
    highlight(): void {
        this.unhighlight();  // garante estado limpo

        // 1) ZOOM em sine loop (escala-base ↔ escala-base × 1.06)
        const zoomTarget = new Vec3(this._baseScale.x * 1.06, this._baseScale.y * 1.06, this._baseScale.z);
        const zoomTween = tween(this.node)
            .to(0.55, { scale: zoomTarget }, { easing: 'sineInOut' })
            .to(0.55, { scale: this._baseScale.clone() }, { easing: 'sineInOut' })
            .union()
            .repeatForever()
            .start();
        this._highlightTweens.push(zoomTween);

        // 2) BRILHO sutil — sprite color pulsando (mais claro ↔ normal).
        //    Aumenta levemente o "branco" do tint pra dar sensação de glow sem shader.
        if (this.sprite) {
            const bright = new Color(255, 255, 255, this._baseColor.a);
            // Se já está em (255,255,255), usamos um leve "boost" via alpha alternando.
            const isPureWhite = this._baseColor.r === 255 && this._baseColor.g === 255 && this._baseColor.b === 255;
            if (isPureWhite) {
                // Pulsa alpha entre 200 → 255 → 200 (cria efeito de glow sutil)
                const dimColor = new Color(255, 255, 255, 200);
                const fullColor = new Color(255, 255, 255, 255);
                const colorTween = tween(this.sprite)
                    .to(0.55, { color: dimColor }, { easing: 'sineInOut' })
                    .to(0.55, { color: fullColor }, { easing: 'sineInOut' })
                    .union()
                    .repeatForever()
                    .start();
                this._highlightTweens.push(colorTween);
            } else {
                // Pulsa do tint atual pro branco (efeito "iluminação")
                const colorTween = tween(this.sprite)
                    .to(0.55, { color: bright }, { easing: 'sineInOut' })
                    .to(0.55, { color: this._baseColor.clone() }, { easing: 'sineInOut' })
                    .union()
                    .repeatForever()
                    .start();
                this._highlightTweens.push(colorTween);
            }
        }
    }

    /** Para o highlight e restaura escala/cor original. */
    unhighlight(): void {
        for (const t of this._highlightTweens) t.stop();
        this._highlightTweens.length = 0;
        this.node.setScale(this._baseScale);
        if (this.sprite) this.sprite.color = this._baseColor.clone();
    }
}
