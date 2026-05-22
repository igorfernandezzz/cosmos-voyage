// DebugPanel — controles de debug expostos no Inspector do Cocos.
//
// NÃO desenha nada na tela. Tudo acontece via Inspector:
//   • Dropdown "Force Scenario" → TODOS os spins seguintes ficam forçados na categoria
//   • Campo "Status" (read-only) → mostra qual cenário está ativo
//
// COMO USAR:
//   1. Clica no nó DebugPanel (ou qualquer outro com este script) no Hierarchy
//   2. Inspector mostra o componente DebugPanel
//   3. Mexe no dropdown "Force Scenario" → todos os SPINs seguintes ficam no cenário
//      (cada spin = resultado real DIFERENTE dentro da categoria, via rejection sampling)
//   4. Pra cancelar: escolhe "ResetToRNG" no dropdown → volta pro RNG aleatório normal
//
// Pra adicionar novos cenários: edita DebugScenarios.ts E adiciona um valor no enum abaixo.

import { _decorator, Component, Enum, find, director } from 'cc';
import { SlotEngine } from '../SlotEngine';
import { MathEngine } from '../math/MathEngine';
import { DEBUG_SCENARIOS } from './DebugScenarios';

// Não confiar em EDITOR/PREVIEW do `cc/env` — em PreviewInEditor os 2 podem dar valores
// estranhos. Detectamos "estamos rodando" verificando se há uma scene ativa com nós.
function isGameRunning(): boolean {
    try {
        const scene = director.getScene();
        return !!scene && !!scene.children && scene.children.length > 0;
    } catch { return false; }
}

const { ccclass, property } = _decorator;

// ── Enum dos cenários (precisa ser estático pro Inspector renderizar como dropdown) ──
enum ForceScenario {
    None = 0,
    NoWin = 1,
    SmallWin = 2,
    BigWin = 3,
    MegaWin = 4,
    SuperWin = 5,
    CosmicWin = 6,
    CosmicPull = 7,
    FreeSpins_3Scatter = 8,
    FreeSpins_4Scatter = 9,
    NearMiss = 10,
    ResetToRNG = 11,
}

// Map enum → scenario.id (em DebugScenarios.ts)
const ENUM_TO_SCENARIO_ID: Record<number, string> = {
    [ForceScenario.NoWin]:               'NO_WIN',
    [ForceScenario.SmallWin]:            'SMALL_WIN',
    [ForceScenario.BigWin]:              'BIG_WIN',
    [ForceScenario.MegaWin]:             'MEGA_WIN',
    [ForceScenario.SuperWin]:            'SUPER_WIN',
    [ForceScenario.CosmicWin]:           'COSMIC_WIN',
    [ForceScenario.CosmicPull]:          'COSMIC_PULL',
    [ForceScenario.FreeSpins_3Scatter]:  'FS_3_SCATTER',
    [ForceScenario.FreeSpins_4Scatter]:  'FS_4_SCATTER',
    [ForceScenario.NearMiss]:            'NEAR_MISS',
    [ForceScenario.ResetToRNG]:          'RESET',
};

@ccclass('DebugPanel')
export class DebugPanel extends Component {

    // ════════════════════════════════════════════════════════════════════════
    // INSPECTOR
    // ════════════════════════════════════════════════════════════════════════

    @property({
        type: Enum(ForceScenario),
        tooltip: 'Cenário aplicado em TODOS os spins. Cada spin é um resultado real diferente dentro da categoria. Use ResetToRNG pra cancelar.',
    })
    get forceScenario(): ForceScenario { return this._forceScenario; }
    set forceScenario(value: ForceScenario) {
        this._forceScenario = value;
        console.log('[DebugPanel] setter forceScenario:', ForceScenario[value],
                    'engine?', !!this.engine, 'gameRunning?', isGameRunning());
        // None = no-op (não chega aqui se user nunca selecionou)
        if (value === ForceScenario.None) return;
        if (!this.engine) {
            const slot = this.node.getComponent(SlotEngine)
                       ?? find('Canvas/GameController')?.getComponent(SlotEngine)
                       ?? null;
            const math = slot?.getMathEngine();
            if (math) this.engine = math;
        }
        this.applyScenario(value);
        // Mantém o dropdown no valor escolhido — cenário PERSISTE até user trocar
        // ou escolher ResetToRNG. Sem auto-reset.
    }

    @property({ readonly: true, tooltip: 'Último cenário disparado / conexão com engine.' })
    get status(): string { return this._status; }
    set status(_v: string) { /* read-only */ }

    @property({ visible: false })
    private _forceScenario: ForceScenario = ForceScenario.None;

    @property({ visible: false })
    private _status: string = '⏳ Aguardando engine...';

    // ════════════════════════════════════════════════════════════════════════
    // LIFECYCLE
    // ════════════════════════════════════════════════════════════════════════

    private engine: MathEngine | null = null;

    onLoad() {
        this.connectEngine();
    }

    private async connectEngine(): Promise<void> {
        for (let attempt = 0; attempt < 120; attempt++) {  // até 2s
            // Estratégia 1: SlotEngine no MESMO nó (caso o DebugPanel esteja no GameController)
            // Estratégia 2: Procurar por path conhecido (caso esteja em nó separado)
            const slot = this.node.getComponent(SlotEngine)
                       ?? find('Canvas/GameController')?.getComponent(SlotEngine)
                       ?? null;
            const math = slot?.getMathEngine();
            if (math) {
                this.engine = math;
                this._status = '🛠 Pronto. Use o dropdown acima.';
                console.log('[DebugPanel] engine conectado, ' + DEBUG_SCENARIOS.length + ' cenários disponíveis');
                return;
            }
            await new Promise(r => setTimeout(r, 16));
        }
        this._status = '⚠ MathEngine não encontrado';
        console.warn('[DebugPanel] timeout esperando engine');
    }

    // ════════════════════════════════════════════════════════════════════════
    // APLICAÇÃO DE CENÁRIO
    // ════════════════════════════════════════════════════════════════════════

    private applyScenario(value: ForceScenario): void {
        if (!this.engine) {
            this._status = '⚠ Engine ainda não pronto';
            console.warn('[DebugPanel] engine não conectado');
            return;
        }
        const id = ENUM_TO_SCENARIO_ID[value];
        if (!id) {
            console.warn('[DebugPanel] enum sem mapeamento:', value);
            return;
        }
        const scenario = DEBUG_SCENARIOS.find(s => s.id === id);
        if (!scenario) {
            console.warn('[DebugPanel] cenário não encontrado em DebugScenarios:', id);
            return;
        }
        if (id === 'RESET') {
            this.engine.forceNext(null, false);
            this._status = '↩ RNG normal restaurado';
            console.log('[DebugPanel] RNG normal restaurado');
            return;
        }
        // persistent=true → repete em TODOS os spins até user mudar dropdown
        // Cada spin = um spin REAL diferente (rejection sampling na categoria)
        this.engine.forceNext(scenario.apply, true);
        this._status = `▶ Todos os SPINs: ${scenario.label}`;
        console.log(`[DebugPanel] forçado PERSISTENTE: ${id} — ${scenario.description}`);
    }
}
