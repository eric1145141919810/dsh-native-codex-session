import { Fault } from './server.js';
export const defaults = {
    autoFallbackOnQuotaError: true, fallbackProvider: 'dsh', fallbackRoute: 'deepseek-account',
    fallbackModel: 'deepseek-v4.1-flash', syncMode: 'recent', recentTurns: 8, turnTimeoutMs: 1800000,
    userInstructions: '', permissionCap: 'inherit', approvalMode: 'inherit', toolDisplay: 'details',
    shell: true, webSearch: true, browser: true, imageGeneration: true, viewImage: true, apps: true,
};
export function readSettings(input) {
    const cfg = { ...defaults };
    for (const key of Object.keys(defaults)) {
        const field = input[key];
        const v = typeof field?.get === 'function' ? field.get() : field;
        if (v === undefined)
            continue;
        if (typeof v !== typeof defaults[key])
            throw new Fault('SETTINGS', '设置类型错误 ' + key);
        Object.assign(cfg, { [key]: v });
    }
    if (!Number.isInteger(cfg.recentTurns) || cfg.recentTurns < 1 || cfg.recentTurns > 200 ||
        !Number.isInteger(cfg.turnTimeoutMs) || cfg.turnTimeoutMs < 1000 || cfg.turnTimeoutMs > 86400000 ||
        !['recent', 'full'].includes(cfg.syncMode) || !['inherit', 'reject'].includes(cfg.approvalMode) ||
        !['details', 'compact', 'silent'].includes(cfg.toolDisplay) || cfg.userInstructions.length > 4000)
        throw new Fault('SETTINGS', '请检查 Native Codex 设置');
    return cfg;
}
export function permissionMode(mode, cap) {
    const modes = ['read-only', 'workspace-write', 'danger-full-access'];
    if (!modes.includes(mode) || !(cap === 'inherit' || modes.includes(cap)))
        throw new Fault('POLICY', '无效的权限模式');
    return cap === 'inherit' ? mode : modes[Math.min(modes.indexOf(mode), modes.indexOf(cap))];
}
export function restrictions(c) {
    const disabled = [
        ...c.shell ? [] : ['shell_tool', 'unified_exec'],
        ...c.browser ? [] : ['browser_use'],
        ...c.viewImage ? [] : ['view_image'],
        ...c.apps ? [] : ['apps'],
        ...c.imageGeneration ? [] : ['image_generation']
    ];
    return { disabled, args: [...disabled.flatMap(key => ['--disable', key]), ...c.webSearch ? [] : ['-c', 'web_search="disabled"']] };
}
export function checkedTools(config, c) {
    if (restrictions(c).disabled.some(k => config.features?.[k] !== false) || (!c.webSearch && config.web_search !== 'disabled'))
        throw new Fault('TOOLS', 'Codex 未接受工具限制，已停止本轮。请检查 CLI 版本。');
}
export function prompt(text, extra) {
    return extra.trim() ? '[用户自定义偏好]\n' + extra.trim() + '\n[本轮用户消息]\n' + text : text;
}
