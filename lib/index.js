import { Server, Fault } from './server.js';
import { Sessions, defaults, provider, schema } from './session.js';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join } from 'node:path';
function configSchema() {
    let z;
    // External directory links resolve modules from their own real path, outside the profile.
    // Prefer the host's own settings dependency so volatile fields use the same library.
    const entry = process.argv[1];
    const roots = [import.meta.url];
    if (entry && isAbsolute(entry) && /[\\/]@deepseek-ai[\\/]dsh-desktop-host[\\/]lib[\\/]index\.[cm]?js$/i.test(entry))
        roots.unshift(entry);
    if (/[\\/]DeepSeek Harness\.exe$/i.test(process.execPath))
        roots.push(join(dirname(process.execPath), 'resources', 'app', 'dsh', 'package.json'));
    for (const root of roots) {
        const req = createRequire(root);
        try {
            z = createRequire(req.resolve('@deepseek-ai/dsh-settings'))('@deepseek-ai/schemastery');
            break;
        }
        catch {
            try {
                z = req('@deepseek-ai/schemastery');
                break;
            }
            catch {
                continue;
            }
        }
    }
    if (!z)
        return undefined;
    const fields = {};
    for (const [key, v] of Object.entries(defaults)) {
        const type = typeof v === 'boolean' ? z.boolean() : typeof v === 'number' ? z.number() : z.string();
        fields[key] = type.default(v).volatile();
    }
    return z.object(fields);
}
export const Config = configSchema();
export const name = 'native-codex-session';
export const inject = ['agents', 'llm', 'approval', 'workingDirectory', 'sandboxPolicy', 'storageDomain', 'sessionProjections'];
class NativeAdapter {
    service;
    models = [];
    expires = 0;
    loading;
    constructor(service) {
        this.service = service;
    }
    providerInfo() { return { id: provider, name: 'Native Codex' }; }
    providerRetryPolicy() { return { mode: 'normal', maxRetries: 0, retryableCodes: [], initialDelayMs: 500, maxDelayMs: 10000, jitterRatio: 0 }; }
    imageRequestPricing() { return undefined; }
    imageRequestTarget(_p, _m, i) { return { width: i.width, height: i.height, maxImageBytes: i.bytes, imageTargetBytes: i.bytes }; }
    async fetch() {
        const s = new Server();
        try {
            await s.init();
            const models = [];
            let cursor;
            do {
                const r = await s.request('model/list', { cursor });
                for (const m of r.data)
                    if (!m.hidden)
                        models.push(m);
                cursor = r.nextCursor;
            } while (cursor);
            this.models = models;
            this.expires = Date.now() + 300000;
            return models;
        }
        finally {
            s.close();
        }
    }
    async catalog() {
        if (Date.now() < this.expires)
            return this.models;
        return this.loading ??= this.fetch().catch(() => { this.expires = Date.now() + 30000; return this.models; }).finally(() => this.loading = undefined);
    }
    info(m) { return { provider, id: m.model, name: m.displayName || m.model, inputModalities: ['text'] }; }
    async listModels() {
        return (await this.catalog()).map(m => ({ ...this.info(m), badge: { text: 'Native Codex', tone: 'info' } }));
    }
    async resolveModel(_p, id) {
        const m = (await this.catalog()).find(m => m.model === id);
        if (!m)
            throw new Fault('CATALOG', 'Codex 未列出模型 ' + id + '，请检查本机 CLI 与登录状态');
        const efforts = m.supportedReasoningEfforts.map((v) => ({ id: v.reasoningEffort, name: v.reasoningEffort, description: v.description }));
        return { ...this.info(m), ...(efforts.length ? { reasoning: { efforts, defaultEffort: m.defaultReasoningEffort } } : {}) };
    }
    async prepareCall(p, id) { return { model: await this.resolveModel(p, id), stream: (o) => this.service.stream(o) }; }
    stream(o) { return this.service.stream(o); }
}
const labels = { parse(v) {
        if (!v || !v.turns || typeof v.turns !== 'object' || Object.values(v.turns).some(x => typeof x !== 'string'))
            throw Error('Invalid route labels');
        return v;
    } };
export const projection = {
    key: 'nativeCodexRoutes', stateVersion: 1, stateSchema: labels,
    init: () => ({ turns: {}, route: null }),
    apply(state, e) {
        if (e.type === 'request/header')
            return { ...state, route: e.data.header.config };
        if (e.type !== 'assistant/message')
            return state;
        const m = e.data.message;
        const source = m.source ?? state.route;
        if (!source?.provider)
            return state;
        const fallback = state.turns[e.data.turn]?.startsWith('自动回退') ||
            (source.provider === provider && m.content?.some((b) => b.type === 'text' && b.text.startsWith('**[自动回退]**')));
        const title = fallback ? '自动回退 · DSH' : source.provider === provider ? 'Native Codex' : 'DSH / ' + source.provider;
        return { ...state, turns: { ...state.turns, [e.data.turn]: title + (fallback ? '' : ' · ' + source.model) } };
    },
    wire: { summary: false, viewSchema: labels, view: (s) => ({ turns: s.turns }) }
};
export async function apply(ctx, options = {}) {
    const c = { ...defaults, ...options };
    // Volatile values are read once at the start of each turn.
    const domain = await ctx.storageDomain.open({ name: 'native_codex_session', version: 1, tables: { threads: { valueSchema: schema } } });
    const service = new Sessions(ctx, domain.table('threads'), c);
    ctx.effect(() => () => { service.close(); return domain.close(); }, 'native-codex.close');
    await ctx.sessionProjections.register(projection);
    const adapter = new NativeAdapter(service);
    ctx.effect(() => ctx.llm.registerAdapter([provider], adapter), 'native-codex.adapter');
    // Keep a newly picked route pending until the running DSH tool loop settles.
    const turns = new WeakMap();
    ctx.on('session/event', (session, e) => {
        if (e.type === 'turn/start') {
            turns.delete(session);
            const start = ctx.agents.get(session.id)?.model.current();
            if (start)
                turns.set(session, { start });
            return;
        }
        const t = turns.get(session);
        if (!t || t.restoring)
            return;
        if (t.ended) {
            if (e.type === 'model/selection')
                turns.delete(session);
            return;
        }
        if (e.type === 'model/selection' && t.start.provider !== provider && (e.data.provider === provider || t.next)) {
            const a = ctx.agents.get(session.id);
            if (e.data.provider === t.start.provider && e.data.model === t.start.model && e.data.reasoningEffort === t.start.reasoningEffort) {
                t.next = undefined;
                return;
            }
            t.next = e.data;
            if (t.queued)
                return;
            t.queued = true;
            queueMicrotask(() => {
                t.queued = false;
                if (t.ended || !t.next || turns.get(session) !== t || ctx.agents.get(session.id) !== a)
                    return;
                t.restoring = true;
                try {
                    a?.model.select(t.start);
                }
                finally {
                    t.restoring = false;
                }
            });
        }
        if (e.type === 'turn/end') {
            if (!t.next) {
                turns.delete(session);
                return;
            }
            t.ended = true;
            const a = ctx.agents.get(session.id), next = t.next;
            queueMicrotask(() => {
                if (turns.get(session) !== t)
                    return;
                turns.delete(session);
                if (ctx.agents.get(session.id) === a)
                    a?.model.select(next);
            });
        }
    });
    ctx.on('session/disposed', (s) => { turns.delete(s); service.release(s.id); });
    ctx.logger.info('Native Codex session adapter ready');
}
