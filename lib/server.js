import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join, delimiter, isAbsolute } from 'node:path';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
export const hash = (s) => createHash('sha256').update(s).digest('hex');
export function clean(s) {
    return s.replace(/(bearer[ \t]+)[^\s"',}]+/gi, '$1[redacted]').replace(/(bearer\s+|(?:access_token|refresh_token|id_token|api[_-]?key|authorization)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1[redacted]')
        .replace(/\b(?:sk-[\w-]{12,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, '[redacted]');
}
export class Fault extends Error {
    code;
    constructor(code, msg) {
        super(clean(msg).slice(0, 1400));
        this.code = code;
    }
}
export function failure(e) {
    if (e instanceof Fault)
        return e;
    const info = e?.codexErrorInfo ?? e?.data?.codexErrorInfo ?? e?.data?.error?.code ?? e?.data?.code ?? (typeof e?.code === 'string' ? e.code : undefined);
    const code = typeof info === 'string' ? info : Object.keys(info ?? {})[0] ?? 'RPC';
    return new Fault(code, String(e?.message ?? 'Codex App Server 协议错误'));
}
export function executable() {
    const win = process.platform === 'win32';
    const name = win ? 'codex.exe' : 'codex';
    const base = join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'OpenAI', 'Codex', 'bin');
    const choices = [];
    if (win && existsSync(base)) {
        const bins = readdirSync(base).map(d => join(base, d, name)).filter(existsSync);
        choices.push(...bins.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs));
    }
    for (const dir of (process.env.PATH ?? '').split(delimiter))
        if (isAbsolute(dir))
            choices.push(join(dir, name));
    const file = choices.find(p => existsSync(p) && statSync(p).isFile());
    if (!file)
        throw new Fault('NO_CLI', '未找到官方 codex 可执行文件');
    return file;
}
export class Server {
    child;
    seq = 0;
    dead = false;
    pending = new Map();
    event;
    ask;
    lost;
    constructor(file = executable(), args = ['app-server', '--stdio', '--forced-login-method', 'chatgpt']) {
        const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/(TOKEN|SECRET|PASSWORD|API_KEY|^CODEX_(?!HOME$)|NODE_OPTIONS|ELECTRON_RUN_AS_NODE)/i.test(k)));
        const child = this.child = spawn(file, args, { cwd: homedir(), windowsHide: true, env, stdio: 'pipe' });
        child.stderr.resume();
        child.once('error', () => this.close(new Fault('SPAWN', '无法启动 Codex')));
        child.stdin.on('error', () => this.close());
        child.once('exit', code => this.close(new Fault('EXIT', 'Codex 进程退出 ' + code)));
        createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', line => {
            try {
                const m = JSON.parse(line);
                if (!m.method)
                    this.pending.get(m.id)?.(m.error ? failure(m.error) : undefined, m.result);
                else if (m.id == null)
                    this.event?.(m.method, m.params);
                else
                    void this.reply(m);
            }
            catch {
                this.close(new Fault('PROTOCOL', '无效的 App Server 事件'));
            }
        }).on('error', () => this.close());
    }
    async reply(m) {
        try {
            const result = await this.ask?.(m.method, m.params);
            if (result == null)
                throw Error();
            this.send({ id: m.id, result });
        }
        catch {
            this.send({ id: m.id, error: { code: -32601, message: 'Unsupported request or approval unavailable' } });
        }
    }
    send(msg) { if (!this.dead)
        this.child.stdin.write(JSON.stringify(msg) + '\n'); }
    request(method, params = {}, ms = 30000) {
        if (this.dead)
            return Promise.reject(new Fault('EXIT', 'Codex 已退出'));
        const id = ++this.seq;
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => this.close(new Fault('TIMEOUT', method + ' 超时')), ms);
            this.pending.set(id, (err, result) => {
                clearTimeout(timeout);
                this.pending.delete(id);
                if (err)
                    reject(err);
                else
                    resolve(result);
            });
            this.send({ id, method, params });
        });
    }
    async init() {
        await this.request('initialize', { clientInfo: { name: 'dsh_native_codex', title: 'DSH Native Codex', version: '1.0.0' }, capabilities: { experimentalApi: true } });
        this.send({ method: 'initialized' });
    }
    async account() {
        const { account, userId } = await this.request('account/read', { refreshToken: false });
        if (account?.type !== 'chatgpt' || !(userId || account.email))
            throw new Fault('AUTH', '请先使用官方 Codex 登录 ChatGPT');
        return hash(JSON.stringify([userId ?? account.email, account.workspaceName]));
    }
    close(err = new Fault('EXIT', 'Codex 连接已关闭')) {
        if (this.dead)
            return;
        this.dead = true;
        this.pending.forEach(done => done(err));
        this.lost?.(err);
        this.child.stdin.end();
        this.child.stdout.destroy();
        this.child.stderr.destroy();
        setTimeout(() => { if (this.child.exitCode === null)
            this.child.kill(); }, 1500).unref();
    }
}
