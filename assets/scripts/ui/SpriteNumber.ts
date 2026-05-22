// SpriteNumber — renderiza valores numéricos usando sprites 3D individuais.
//
// SETUP NO EDITOR:
//   1. Adicione SpriteNumber a um nó
//   2. No Inspector, arraste cada PNG dos números pros slots correspondentes
//      (digit0..digit9, dot, comma) — pega no Asset Browser e dropa
//   3. O preview aparece imediatamente
//
// FUNCIONA NO EDITOR E NO RUNTIME (assets vêm via @property, sem resources.load).
//
// EM RUNTIME: chame `spriteNumber.setValue(1234.56)` — atualiza imediatamente.

import {
    _decorator, Component, Node, Sprite, SpriteFrame, UITransform,
    Layers, CCFloat, CCBoolean,
} from 'cc';

const { ccclass, property, executeInEditMode, disallowMultiple } = _decorator;

@ccclass('SpriteNumber')
@executeInEditMode
@disallowMultiple
export class SpriteNumber extends Component {

    // ────────────────────────────────────────────────────────────────────────
    // SPRITES (arraste no Inspector)
    // ────────────────────────────────────────────────────────────────────────

    @property({ type: SpriteFrame, tooltip: 'Arraste 0.png' })
    digit0: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit1: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit2: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit3: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit4: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit5: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit6: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit7: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit8: SpriteFrame | null = null;
    @property({ type: SpriteFrame }) digit9: SpriteFrame | null = null;
    @property({ type: SpriteFrame, tooltip: 'Arraste dot.png' })
    dot: SpriteFrame | null = null;
    @property({ type: SpriteFrame, tooltip: 'Arraste comma.png' })
    comma: SpriteFrame | null = null;

    // ────────────────────────────────────────────────────────────────────────
    // TAMANHO (live preview no editor)
    // ────────────────────────────────────────────────────────────────────────

    @property({ type: CCFloat, tooltip: 'Altura base (px) usada como referência.' })
    get targetHeight(): number { return this._targetHeight; }
    set targetHeight(v: number) { this._targetHeight = v; this.refresh(); }
    @property({ visible: false }) private _targetHeight: number = 180;

    @property({ type: CCFloat, tooltip: 'Multiplicador dos dígitos (0-9). Default 1.0.' })
    get digitScale(): number { return this._digitScale; }
    set digitScale(v: number) { this._digitScale = v; this.refresh(); }
    @property({ visible: false }) private _digitScale: number = 1.0;

    @property({ type: CCFloat, tooltip: 'Multiplicador EXTRA da pontuação ("." e ","). 1.0 = natural.' })
    get punctuationScale(): number { return this._punctuationScale; }
    set punctuationScale(v: number) { this._punctuationScale = v; this.refresh(); }
    @property({ visible: false }) private _punctuationScale: number = 1.0;

    // ────────────────────────────────────────────────────────────────────────
    // ESPAÇAMENTO
    // ────────────────────────────────────────────────────────────────────────

    @property({ type: CCFloat, tooltip: 'Espaço entre dígitos (px).' })
    get digitSpacing(): number { return this._digitSpacing; }
    set digitSpacing(v: number) { this._digitSpacing = v; this.refresh(); }
    @property({ visible: false }) private _digitSpacing: number = 4;

    @property({ type: CCFloat, tooltip: 'Espaço ao redor de "." e "," (px).' })
    get punctuationSpacing(): number { return this._punctuationSpacing; }
    set punctuationSpacing(v: number) { this._punctuationSpacing = v; this.refresh(); }
    @property({ visible: false }) private _punctuationSpacing: number = -8;
    @property({ type: CCFloat, tooltip: 'Offset X da VÍRGULA "," (px). 0=baseline. Positivo vai para a direita.' })
    get commaPan(): number { return this._commaPan; }
    set commaPan(v: number) { this._commaPan = v; this.refresh(); }
    @property({ visible: false }) private _commaPan: number = 0;

    @property({ type: CCFloat, tooltip: 'Offset Y da VÍRGULA "," (px). 0=baseline. Negativo=desce (típico, vírgula tem descender).' })
    get commaBaseline(): number { return this._commaBaseline; }
    set commaBaseline(v: number) { this._commaBaseline = v; this.refresh(); }
    @property({ visible: false }) private _commaBaseline: number = 0;

    @property({ type: CCFloat, tooltip: 'Offset X do PONTO "." (px). 0=baseline. Positivo vai para a direita.' })
    get dotPan(): number { return this._dotPan; }
    set dotPan(v: number) { this._dotPan = v; this.refresh(); }
    @property({ visible: false }) private _dotPan: number = 0;

    @property({ type: CCFloat, tooltip: 'Offset Y do PONTO "." (px). 0=baseline. Positivo=sobe, negativo=desce.' })
    get dotBaseline(): number { return this._dotBaseline; }
    set dotBaseline(v: number) { this._dotBaseline = v; this.refresh(); }
    @property({ visible: false }) private _dotBaseline: number = 0;

    // ────────────────────────────────────────────────────────────────────────
    // PREVIEW (só editor)
    // ────────────────────────────────────────────────────────────────────────

    @property({ type: CCFloat, tooltip: 'Valor mostrado APENAS no editor.' })
    get previewValue(): number { return this._previewValue; }
    set previewValue(v: number) { this._previewValue = v; this.refresh(); }
    @property({ visible: false }) private _previewValue: number = 1234.56;

    @property({ type: CCBoolean, tooltip: 'Liga preview no editor.' })
    get previewEnabled(): boolean { return this._previewEnabled; }
    set previewEnabled(v: boolean) { this._previewEnabled = v; this.refresh(); }
    @property({ visible: false }) private _previewEnabled: boolean = true;

    // ────────────────────────────────────────────────────────────────────────
    // ESTADO INTERNO
    // ────────────────────────────────────────────────────────────────────────

    private _runtimeOverride: boolean = false;

    onLoad() {
        // Garantir que o preview do editor use o estado atual após stop/start.
        this._runtimeOverride = false;
        this.refresh();
    }

    onEnable() {
        if (!this._runtimeOverride) {
            this.refresh();
        }
    }

    // ────────────────────────────────────────────────────────────────────────
    // API PÚBLICA (runtime)
    // ────────────────────────────────────────────────────────────────────────

    /** Define o valor numérico em runtime. */
    setValue(value: number): void {
        this._runtimeOverride = true;
        this.render(this.formatValue(value));
    }

    clear(): void {
        this._runtimeOverride = false;
        this.node.removeAllChildren();
    }

    // ────────────────────────────────────────────────────────────────────────
    // HELPERS
    // ────────────────────────────────────────────────────────────────────────

    /** Retorna a SpriteFrame correspondente ao char, ou null se não atribuída. */
    private getSpriteFor(ch: string): SpriteFrame | null {
        switch (ch) {
            case '0': return this.digit0;
            case '1': return this.digit1;
            case '2': return this.digit2;
            case '3': return this.digit3;
            case '4': return this.digit4;
            case '5': return this.digit5;
            case '6': return this.digit6;
            case '7': return this.digit7;
            case '8': return this.digit8;
            case '9': return this.digit9;
            case '.': return this.dot;
            case ',': return this.comma;
        }
        return null;
    }

    /** Altura nativa do dígito "0" (referência tipográfica). */
    private getReferenceDigitHeight(): number {
        return this.digit0 ? this.digit0.originalSize.height : 330;
    }

    /** Re-renderiza usando previewValue. */
    private refresh(): void {
        if (this._runtimeOverride) return;
        if (!this._previewEnabled) {
            this.node.removeAllChildren();
            return;
        }
        this.render(this.formatValue(this._previewValue));
    }

    /** Formata como "1,234.56". */
    private formatValue(value: number): string {
        const fixed = value.toFixed(2);
        const [intPart, decPart] = fixed.split('.');
        const intWithSep = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return `${intWithSep}.${decPart}`;
    }

    /** Limpa filhos e cria um Sprite por caractere. */
    private render(text: string): void {
        this.node.removeAllChildren();

        const refH = this.getReferenceDigitHeight();
        if (refH === 0) return;

        const digitDisplayH = this._targetHeight * this._digitScale;
        const baseScale = digitDisplayH / refH;

        // 1ª passada: medir
        const chars: Array<{ ch: string; sf: SpriteFrame; w: number; h: number; isPunct: boolean }> = [];
        let totalWidth = 0;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            const sf = this.getSpriteFor(ch);
            if (!sf) continue;

            const isPunct = ch === '.' || ch === ',';
            const scale = baseScale * (isPunct ? this._punctuationScale : 1.0);
            const w = sf.originalSize.width * scale;
            const h = sf.originalSize.height * scale;
            chars.push({ ch, sf, w, h, isPunct });
            totalWidth += w;
            if (i > 0) {
                totalWidth += isPunct ? this._punctuationSpacing : this._digitSpacing;
            }
        }

        // 2ª passada: posicionar
        let cursorX = -totalWidth / 2;
        const digitBottom = -digitDisplayH / 2;
        for (let i = 0; i < chars.length; i++) {
            const { ch, sf, w, h, isPunct } = chars[i];

            const charNode = new Node('char_' + ch);
            charNode.layer = Layers.Enum.UI_2D;
            const ut = charNode.addComponent(UITransform);
            ut.setContentSize(w, h);
            ut.setAnchorPoint(0, 0.5);

            const sprite = charNode.addComponent(Sprite);
            sprite.type = Sprite.Type.SIMPLE;
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            sprite.spriteFrame = sf;

            charNode.parent = this.node;

            let yPos = 0;
            let xPos = cursorX;
            if (isPunct) {
                const baselineYOffset = ch === ',' ? this._commaBaseline : this._dotBaseline;
                const baselineXOffset = ch === ',' ? this._commaPan : this._dotPan;
                yPos = digitBottom + h / 2 + baselineYOffset;
                xPos += baselineXOffset;
            }
            charNode.setPosition(xPos, yPos, 0);

            cursorX += w;
            if (i < chars.length - 1) {
                cursorX += isPunct ? this._punctuationSpacing : this._digitSpacing;
            }
        }

        const containerUT = this.node.getComponent(UITransform);
        if (containerUT) containerUT.setContentSize(totalWidth, digitDisplayH);
    }
}
