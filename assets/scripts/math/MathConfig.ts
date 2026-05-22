// MathConfig — fonte única de verdade para a matemática do jogo.
//
// CONTROLE DE RTP/VOLATILIDADE:
//   • DEV:   troque o profile via MathConfig.loadProfile('cosmos-voyage')
//            ou crie variantes em assets/resources/configs/ (ex: cosmos-voyage-88.json
//            para uma versão regulada de 88% RTP) e carregue por nome.
//   • PROD:  o admin panel chamará MathConfig.setConfig(novoConfig) recebido
//            do backend. Subscribers (engine, UI) reagem via onConfigChange().
//
// O config carregado pode ser substituído em runtime — o MathEngine deve
// re-inicializar via reloadConfig() ao receber o evento de mudança.

import { resources, JsonAsset } from 'cc';
import { GameConfig } from './MathTypes';

type ConfigListener = (config: GameConfig) => void;

class MathConfigService {
    private current: GameConfig | null = null;
    private listeners: ConfigListener[] = [];

    /** Carrega um profile de config de assets/resources/configs/<name>.json */
    loadProfile(name: string): Promise<GameConfig> {
        return new Promise((resolve, reject) => {
            resources.load(`configs/${name}`, JsonAsset, (err, asset) => {
                if (err) { reject(err); return; }
                const cfg = (asset.json as GameConfig);
                this.setConfig(cfg);
                resolve(cfg);
            });
        });
    }

    /** Define o config atual e notifica listeners. Usado pelo admin panel em prod. */
    setConfig(config: GameConfig): void {
        this.current = config;
        for (const cb of this.listeners) cb(config);
    }

    /** Retorna o config atual. Throw se ainda não foi carregado. */
    get(): GameConfig {
        if (!this.current) throw new Error('[MathConfig] config not loaded yet — chame loadProfile() primeiro');
        return this.current;
    }

    isLoaded(): boolean { return this.current !== null; }

    /** Inscreve callback para mudanças de config (hot reload do admin panel). */
    onConfigChange(cb: ConfigListener): () => void {
        this.listeners.push(cb);
        return () => {
            const i = this.listeners.indexOf(cb);
            if (i >= 0) this.listeners.splice(i, 1);
        };
    }

    /** Sumário pra debug/log. */
    summary(): string {
        if (!this.current) return '<not loaded>';
        const c = this.current;
        const rtp = c.rtp_validated ?? c.rtp_target;
        return `${c.name} v${c.version} | RTP ${(rtp * 100).toFixed(2)}% | Vol ${c.volatility_label ?? '?'}`;
    }
}

// Singleton — todo o jogo consome dessa instância.
export const MathConfig = new MathConfigService();
