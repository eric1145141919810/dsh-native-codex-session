import { Fault, failure, clean } from './server.js';
import { resolve } from 'node:path';
export const modes = { 'workspace-write': 'workspaceWrite', 'read-only': 'readOnly', 'danger-full-access': 'dangerFullAccess' };
export async function bind(s, cwd, mode, model, id) {
    if (!Object.hasOwn(modes, mode))
        throw new Fault('POLICY', '未知 DSH 权限');
    const args = { cwd, sandbox: mode, approvalPolicy: 'on-request', approvalsReviewer: 'user', model };
    let r;
    try {
        r = id ? await s.request('thread/resume', { threadId: id, ...args, excludeTurns: true })
            : await s.request('thread/start', { ...args, ephemeral: false });
    }
    catch (e) {
        if (id && /no rollout found|thread not found|no saved thread/i.test(e.message))
            return bind(s, cwd, mode, model);
        throw e;
    }
    if (!r.thread?.id || r.thread.ephemeral || r.thread.status?.type === 'active' || (id && id !== r.thread.id))
        throw new Fault('BUSY', '线程不可用或仍在执行');
    if (r.sandbox?.type !== modes[mode] || r.approvalPolicy !== 'on-request' || r.approvalsReviewer !== 'user' || resolve(r.cwd) !== resolve(cwd))
        throw new Fault('POLICY', 'Codex 返回的权限或目录与 DSH 不符。申请 ' + mode + '，实际 ' + r.sandbox?.type + '。已阻止执行，请核对 Codex 权限策略。');
    return String(r.thread.id);
}
export const quota = (code) => ['usageLimitExceeded', 'subscriptionLimitExceeded', 'accountCapacityExceeded', 'usage_limit_reached', 'insufficient_quota'].includes(code);
const passive = new Set(['agentMessage', 'userMessage', 'reasoning', 'plan', 'contextCompaction', 'hookPrompt']);
export function summary(i) {
    const paths = i.changes?.map((x) => x.path).join('、');
    const label = paths || [i.server, i.tool, i.name, i.path].filter(Boolean).join('/') || i.command;
    const result = [i.type, label, i.status, i.exitCode != null ? 'exit ' + i.exitCode : '', i.error?.message].filter(Boolean).join(' · ');
    return '\n\n> ' + clean(result).replace(/[\r\n]+/g, ' ').replace(/([<>[\]*_~\\\x60])/g, '\\$1').slice(0, 750) + '\n\n';
}
export async function* run(s, o) {
    const { threadId } = o;
    const controller = new AbortController();
    const signal = AbortSignal.any([o.signal, controller.signal, AbortSignal.timeout(o.timeout)]);
    const queue = [], seen = new Map(), completed = new Set(), items = new Map();
    let terminal;
    let done = false, error, turnId, wake;
    const finish = (e) => { if (!done) {
        done = true;
        error = e;
        wake?.();
    } };
    const push = (t) => { if (!done && t) {
        queue.push(t);
        wake?.();
    } };
    const belongs = (p) => p.threadId === threadId && (!turnId || !p.turnId || p.turnId === turnId);
    const early = [];
    s.lost = finish;
    s.ask = async (m, p) => {
        if (!belongs(p) || done || signal.aborted)
            return;
        o.tools = true;
        // Approval may block turn/start itself. Look up its item without publishing early events.
        const i = items.get(p.itemId) ?? (!turnId && p.itemId ? early.findLast(([method, event]) => method === 'item/started' && event.item?.id === p.itemId && (!p.turnId || p.turnId === event.turnId))?.[1].item : undefined);
        const describe = [p.command ?? i?.command, p.cwd, p.reason, p.grantRoot, i?.changes?.map((c) => c.path).join(', '), p.networkApprovalContext?.host].filter(Boolean).join('\n');
        const ask = (reason) => o.approve('Codex ' + m.split('/')[1], clean(reason), signal);
        if (m === 'item/permissions/requestApproval') {
            const ok = p.permissions && await ask(JSON.stringify(p.permissions));
            return { permissions: ok ? p.permissions : {}, scope: 'turn' };
        }
        if (m === 'item/commandExecution/requestApproval' || m === 'item/fileChange/requestApproval') {
            const ok = describe && await ask(describe);
            return { decision: ok ? 'accept' : 'decline' };
        }
        if (m === 'item/tool/requestUserInput')
            return { answers: {} };
        if (m === 'mcpServer/elicitation/request')
            return { action: 'decline', content: null, _meta: null };
    };
    const deliver = (m, p) => {
        if (done || !p || !belongs(p))
            return;
        if (m === 'error' && p.willRetry === false && p.error)
            terminal = failure(p.error);
        if (m === 'item/agentMessage/delta' && !completed.has(p.itemId)) {
            seen.set(p.itemId, (seen.get(p.itemId) ?? '') + p.delta);
            push(p.delta);
        }
        if (m === 'thread/tokenUsage/updated')
            o.usage = p.tokenUsage?.last;
        if (m === 'item/started' || m === 'item/completed') {
            const i = p.item;
            if (i.id && completed.has(i.id))
                return;
            if (i.id && m === 'item/completed')
                completed.add(i.id);
            if (!passive.has(i.type)) {
                o.tools = true;
                if (m === 'item/started') {
                    items.set(i.id, i);
                    if (o.display !== 'silent')
                        push('\n\n> Codex · ' + i.type + ' …\n\n');
                }
                else {
                    items.delete(i.id);
                    if (o.display !== 'silent')
                        push(summary(o.display === 'compact' ? { type: i.type, status: i.status, exitCode: i.exitCode } : i));
                }
            }
            else if (i.type === 'agentMessage' && m === 'item/completed') {
                const delivered = seen.get(i.id) ?? '';
                if (i.text?.startsWith(delivered))
                    push(i.text.slice(delivered.length));
                if (delivered || i.text)
                    push('\n\n');
                seen.delete(i.id);
            }
        }
        if (m === 'turn/completed' && (!turnId || turnId === p.turn.id)) {
            if (p.turn.status === 'completed')
                finish();
            else if (p.turn.status === 'interrupted')
                finish(new Fault('INTERRUPTED', 'Codex 已中断'));
            else
                finish(p.turn.error?.codexErrorInfo ? failure(p.turn.error) : terminal ?? failure(p.turn.error));
        }
    };
    // A resumed thread may still deliver late notifications from an earlier turn.
    s.event = (m, p) => {
        if (done || !p || p.threadId !== threadId)
            return;
        if (!turnId) {
            early.push([m, p]);
            return;
        }
        deliver(m, p);
    };
    const abort = () => {
        if (done)
            return;
        finish(new Fault(o.signal.aborted ? 'CANCELLED' : 'TIMEOUT', o.signal.aborted ? '用户已停止' : 'Codex 回合超时'));
        if (turnId)
            void s.request('turn/interrupt', { threadId, turnId }, 3000).catch(() => { }).finally(() => s.close());
        else
            s.close();
    };
    signal.addEventListener('abort', abort, { once: true });
    try {
        signal.throwIfAborted();
        const r = await s.request('turn/start', { threadId, model: o.model, effort: o.effort, input: [{ type: 'text', text: o.input, text_elements: [] }] }).catch(e => { throw error ?? e; });
        turnId = o.turnId = r.turn.id;
        for (const [m, p] of early)
            deliver(m, p);
        early.length = 0;
        while (!done || queue.length) {
            if (queue.length)
                yield queue.splice(0, 64).join('');
            else
                await new Promise(resolve => { wake = resolve; });
        }
        if (error)
            throw error;
    }
    finally {
        signal.removeEventListener('abort', abort);
        if (!done)
            abort();
        controller.abort();
        s.lost = s.ask = s.event = undefined;
    }
}
