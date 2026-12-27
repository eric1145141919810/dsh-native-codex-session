"use strict";
;
window.__ModuleLoader__.load({
    id: 'dsh-native-codex-session',
    factory(require) {
        const R = require('react'), h = R.createElement, ns = 'native-codex-session', native = 'native-codex';
        const key = 'dsh-native-codex.appearance.v1';
        const initial = { nativeName: 'Native Codex', dshName: 'DSH', badge: 'model', button: 'short', accent: '#15836c' };
        let view = { ...initial };
        try {
            Object.assign(view, JSON.parse(localStorage.getItem(key) || '{}'));
        }
        catch { }
        const listeners = new Set();
        const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
        const get = () => view;
        function chip(text, active) {
            return h('span', { title: text, style: { display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start', width: 'fit-content', maxWidth: '100%', gap: 5,
                    fontSize: 11, lineHeight: '18px', padding: '1px 7px', borderRadius: 6, fontWeight: 500, overflow: 'hidden', whiteSpace: 'nowrap',
                    color: active ? view.accent : 'inherit', background: active ? view.accent + '19' : 'rgba(128,128,128,.10)' } }, h('span', { style: { width: 5, height: 5, borderRadius: '50%', background: 'currentColor' } }), text);
        }
        const css = String.raw `
  dialog#nc-prefs{--ink:#1e2b31;--muted:#617078;--line:#e1e7e6;--tile:#f4f7f6;--paper:#fff;--brand:#107760;
    width:min(600px,94vw);height:min(600px,93vh);max-height:93vh;box-sizing:border-box;border:1px solid var(--line);border-radius:18px;
    background:var(--paper);color:var(--ink);padding:0;margin:auto;box-shadow:0 20px 80px #0b252930;font:13px/1.55 system-ui,"Microsoft YaHei",sans-serif}
  #nc-prefs[open]{display:flex;flex-direction:column}
  #nc-prefs::backdrop{background:#10222155;backdrop-filter:blur(3px)}
  #nc-prefs *{box-sizing:border-box;color:inherit;font:inherit}
  #nc-prefs header,#nc-prefs footer,#nc-prefs nav,#nc-prefs .row{display:flex;align-items:center;gap:10px;justify-content:space-between}
  #nc-prefs header{padding:18px 22px 10px;font-size:17px;font-weight:650}
  #nc-prefs footer{padding:12px 22px;border-top:1px solid var(--line)}
  #nc-prefs button{cursor:pointer;border:0;border-radius:8px;padding:7px 12px;background:transparent;white-space:nowrap}
  #nc-prefs button:hover,#nc-prefs button[aria-selected=true]{background:var(--tile);color:var(--brand)}
  #nc-prefs button[aria-selected=true]{font-weight:650;box-shadow:inset 0 -2px var(--brand)}
  #nc-prefs button.primary{color:white;background:#11785f;padding:8px 20px;font-weight:600}
  #nc-prefs button:disabled{opacity:.48;cursor:default}
  #nc-prefs output[data-dirty=true]{color:var(--brand);font-weight:600}
  #nc-prefs .notice{background:var(--tile);border-left:3px solid var(--brand);border-radius:4px;padding:7px 10px;color:var(--ink)}
  @media(max-width:480px){#nc-prefs footer{flex-wrap:wrap;gap:4px;padding:10px}#nc-prefs footer output{min-width:100%}}
  #nc-prefs nav{padding:0 20px 12px;gap:4px;border-bottom:1px solid var(--line);overflow:auto}
  #nc-prefs nav button{flex:1;padding:7px}
  #nc-prefs main{display:block;padding:14px 22px;overflow:auto;flex:1;min-height:0}
  #nc-prefs .row{min-height:42px;padding:5px 0}
  #nc-prefs select,#nc-prefs input:not([type=checkbox]),#nc-prefs textarea{background:var(--tile);border:1px solid var(--line);border-radius:8px;padding:7px 10px;width:60%;min-width:0}
  #nc-prefs textarea{width:100%;height:145px;resize:vertical}
  #nc-prefs input[type=checkbox]{appearance:auto;width:17px;height:17px;accent-color:#107760;cursor:pointer}
  #nc-prefs p,#nc-prefs output{font-size:12px;color:var(--muted);margin:4px 0 8px;overflow-wrap:anywhere}
  #nc-prefs output{flex:1;margin:0}
  #nc-prefs h3{font-weight:650;color:var(--brand);margin:12px 0 5px}
  #nc-prefs h3:first-child{margin-top:0}
  #nc-prefs :focus-visible{outline:2px solid var(--brand);outline-offset:2px}
  #nc-prefs .matches{max-height:150px;overflow:auto;border-left:2px solid var(--brand);margin:4px 0 8px}
  #nc-prefs .matches button{display:block;text-align:left;width:100%;white-space:normal;overflow-wrap:anywhere}
  #nc-prefs .matches small{display:block;color:var(--muted);font-size:11px}
  #nc-prefs .actions{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
  #nc-prefs .auto{border-radius:10px;background:var(--tile);padding:9px 12px;margin:2px 0 10px}
  #nc-prefs .auto p{margin:0}
  #nc-prefs .tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:6px 12px;margin-bottom:8px}
  #nc-prefs .tools .row{min-height:36px;padding:6px 10px;border-radius:8px;background:var(--tile);cursor:pointer}
  #nc-prefs .samples{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
  #nc-prefs .samples span{font-size:12px;max-width:100%;overflow-wrap:anywhere;padding:3px 8px;border-radius:6px;background:var(--tile)}
  #nc-prefs [aria-invalid=true]{outline:2px solid #ca7041}
  #nc-prefs input[type=color]{height:34px;cursor:pointer}
  @media(prefers-color-scheme:dark){dialog#nc-prefs{color-scheme:dark;--ink:#e9f1ef;--paper:#202526;--tile:#2b3233;--line:#3c4646;--muted:#a5b5b4;--brand:#79d9c0}}
  `;
        function el(tag, text = '', parent) {
            const e = document.createElement(tag);
            e.textContent = text;
            parent?.appendChild(e);
            return e;
        }
        async function open(ctx, sessionId) {
            if (document.getElementById('nc-prefs'))
                return;
            const box = el('dialog');
            box.id = 'nc-prefs';
            box.setAttribute('aria-label', 'Native Codex 设置');
            el('style', css, box);
            const header = el('header', 'Native Codex 设置', box);
            const close = el('button', '×', header);
            close.setAttribute('aria-label', '关闭设置');
            close.onclick = () => box.close();
            const nav = el('nav', '', box), body = el('main', '', box), bar = el('footer', '', box);
            const status = el('output', '正在读取 DSH 设置…', bar), undo = el('button', '撤销修改', bar), cancel = el('button', '取消', bar), save = el('button', '保存', bar);
            undo.disabled = true;
            cancel.onclick = () => box.close();
            save.className = 'primary';
            save.disabled = true;
            box.onclose = () => box.remove();
            document.body.appendChild(box);
            box.showModal();
            try {
                let directory;
                const catalog = async () => {
                    try {
                        directory = ctx.modelDirectories.directoryFor(sessionId);
                        return await directory.load();
                    }
                    catch {
                        return null;
                    }
                };
                const [snap, res] = await Promise.all([catalog(), ctx.remote.settings.describe()]);
                if (!res.ok)
                    throw Error(res.error.message);
                const row = res.value.namespaces.find((n) => n.ns === ns) ?? res.value.namespaces.find((n) => n.value?.autoFallbackOnQuotaError !== undefined && n.value?.permissionCap !== undefined);
                if (!row)
                    throw Error('DSH 未加载 Native Codex 设置。请确认插件目录有效并重启 DSH。');
                if (!res.value.writable)
                    throw Error('当前 DSH 设置只读');
                const original = { ...row.value }, v = { ...original }, ui = { ...view }, groups = (snap?.groups ?? []).filter((g) => g.models?.length);
                const current = snap?.current ?? snap?.routable ?? {};
                const choice = { provider: current.provider ?? native, model: current.model ?? '', reasoningEffort: current.reasoningEffort ?? '' };
                const backup = { provider: v.fallbackProvider === 'dsh' ? v.fallbackRoute : v.fallbackProvider, model: v.fallbackModel };
                if (backup.provider === 'deepseek-account' && backup.model === 'deepseek-v4.1-flash') {
                    const models = groups.find((g) => g.id === backup.provider)?.models ?? [];
                    if (!models.some((m) => m.id === backup.model) &&
                        models.some((m) => m.id === 'deepseek-flash' && m.name?.toLowerCase() === backup.model))
                        backup.model = 'deepseek-flash';
                }
                const baseline = { ...choice }, priorBackup = { ...backup };
                const timing = { seconds: v.turnTimeoutMs / 1000 };
                const available = (p) => groups.some((g) => g.id === p.provider && g.models.some((m) => m.id === p.model));
                const routeChanged = () => choice.provider !== baseline.provider || choice.model !== baseline.model || choice.reasoningEffort !== baseline.reasoningEffort;
                const backupChanged = () => priorBackup.provider !== backup.provider || priorBackup.model !== backup.model;
                function refresh() {
                    const count = Number(routeChanged()) + Number(backupChanged()) + Number(timing.seconds !== original.turnTimeoutMs / 1000)
                        + Object.keys(original).filter(k => v[k] !== original[k]).length
                        + Object.keys(view).filter(k => ui[k] !== view[k]).length;
                    undo.disabled = count === 0;
                    status.setAttribute('data-dirty', String(count > 0));
                    status.textContent = count ? '有 ' + count + ' 项未保存 · Ctrl + Enter 保存' : '下轮生效 · Ctrl + Enter 保存';
                }
                const pages = ['模型', '回退与上下文', '附加指令', '权限与工具', '界面'];
                let tab = 0, revision = row.revision;
                const title = (s) => el('h3', s, body);
                const hint = (s) => el('p', s, body);
                function line(s, parent = body) { const label = el('label', '', parent); label.className = 'row'; el('span', s, label); return label; }
                function select(s, obj, k, options, onchange) {
                    const input = el('select', '', line(s));
                    input.name = k;
                    if (!options.some(o => o[0] === obj[k]) && obj[k])
                        options.unshift([obj[k], obj[k] + '（未列出）']);
                    for (const [id, name] of options)
                        el('option', name, input).value = id;
                    input.value = obj[k] ?? '';
                    input.onchange = () => { obj[k] = input.value; onchange?.(); refresh(); };
                }
                function field(s, obj, k, type = 'text', range = [1, 200], cb, parent = body) {
                    const input = el('input', '', line(s, parent));
                    input.type = type;
                    input.name = k;
                    if (type === 'checkbox')
                        input.checked = obj[k];
                    else if (type === 'number') {
                        input.min = String(range[0]);
                        input.max = String(range[1]);
                        input.value = String(obj[k]);
                    }
                    else {
                        input.value = obj[k];
                        input.maxLength = 24;
                    }
                    input.oninput = () => { obj[k] = type === 'checkbox' ? input.checked : type === 'number' ? input.valueAsNumber : input.value; cb?.(); refresh(); };
                }
                function route(obj, fall) {
                    const all = groups.filter((g) => !fall || g.id !== native);
                    if (!all.length) {
                        hint('当前没有可选的' + (fall ? '回退' : '') + '模型。已保留原选择，你仍可修改其他设置。重新打开面板可重试。').className = 'notice';
                        return;
                    }
                    if (obj.model && !available(obj))
                        hint('当前选择未在目录中列出。请核对提供方和模型。').className = 'notice';
                    const search = el('input', '', line('快速查找'));
                    search.type = 'search';
                    search.autocomplete = 'off';
                    search.placeholder = '搜索提供方、模型名称或 ID';
                    const results = el('div', '', body);
                    results.className = 'matches';
                    results.hidden = true;
                    search.oninput = () => {
                        const query = search.value.trim().toLowerCase();
                        results.replaceChildren();
                        results.hidden = !query;
                        if (!query)
                            return;
                        const words = query.split(/\s+/);
                        for (const g of all)
                            for (const m of g.models) {
                                const text = [g.name, g.id, m.name, m.id].join(' ').toLowerCase();
                                if (!words.every(w => text.includes(w)))
                                    continue;
                                const b = el('button', (m.name || m.id) + ' · ' + (g.name || g.id), results);
                                el('small', g.id + ' / ' + m.id, b);
                                b.onclick = () => {
                                    if (obj.provider !== g.id || obj.model !== m.id)
                                        obj.reasoningEffort = '';
                                    obj.provider = g.id;
                                    obj.model = m.id;
                                    draw();
                                    refresh();
                                    body.querySelector('select')?.focus();
                                };
                            }
                        if (!results.children.length)
                            el('p', '没有匹配项，当前选择保持不变。', results);
                    };
                    search.onkeydown = e => {
                        if (e.isComposing || e.ctrlKey || e.metaKey)
                            return;
                        if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            results.querySelector('button')?.focus();
                        }
                        if (e.key === 'Enter' && results.children.length === 1)
                            results.querySelector('button')?.click();
                    };
                    const group = () => all.find((g) => g.id === obj.provider);
                    select('提供方', obj, 'provider', all.map((g) => [g.id, g.name + ' · ' + g.id]), () => {
                        obj.model = group()?.models[0]?.id ?? '';
                        obj.reasoningEffort = '';
                        draw();
                    });
                    const list = group()?.models ?? [];
                    select('模型', obj, 'model', list.map((m) => [m.id, m.name || m.id]), () => { obj.reasoningEffort = ''; draw(); });
                    const efforts = list.find((m) => m.id === obj.model)?.reasoning?.efforts;
                    if (!fall && efforts?.length)
                        select('推理强度', obj, 'reasoningEffort', [['', '模型默认'], ...efforts.map((e) => [e.id, e.name])]);
                }
                function draw() {
                    body.replaceChildren();
                    Array.from(nav.children).forEach((b, i) => b.setAttribute('aria-selected', String(i === tab)));
                    if (tab === 0) {
                        title('当前会话');
                        route(choice, false);
                        hint('使用 DSH 的模型目录。切换后，从下一轮开始使用新选择。DSH 也会记住新会话的默认模型。');
                        title('Native Codex 执行');
                        field('回合超时（秒）', timing, 'seconds', 'number', [1, 86400]);
                        hint('模型选择针对当前会话。回退、上下文、指令、工具和超时应用于此 DSH 配置下的所有 Native Codex 会话。');
                    }
                    else if (tab === 1) {
                        field('额度不足时自动回退', v, 'autoFallbackOnQuotaError', 'checkbox', [], draw);
                        if (v.autoFallbackOnQuotaError) {
                            route(backup, true);
                            hint('回退会把当前对话发给所选提供方，可能消耗额度。已输出内容或启动工具后不会自动重放。');
                        }
                        title('切回 Native Codex 时');
                        select('上下文范围', v, 'syncMode', [['recent', '最近 N 轮'], ['full', '完整历史摘要']], () => {
                            if (v.syncMode === 'full' && (!Number.isInteger(v.recentTurns) || v.recentTurns < 1 || v.recentTurns > 200))
                                v.recentTurns = original.recentTurns;
                            draw();
                        });
                        if (v.syncMode === 'recent')
                            field('最近轮数（1–200）', v, 'recentTurns', 'number');
                        hint('仅在使用 Native Codex 时带入当前会话的可见历史。长消息会截取摘要，既有工具调用不会重新执行。');
                    }
                    else if (tab === 2) {
                        title('附加指令');
                        const area = el('textarea', '', body);
                        area.maxLength = 4000;
                        area.value = v.userInstructions || '';
                        area.placeholder = '例如：默认用简体中文回答。修改文件前先给出简短说明。';
                        area.setAttribute('aria-label', '附加指令');
                        const count = hint(area.value.length + ' / 4000');
                        area.oninput = () => { v.userInstructions = area.value; count.textContent = area.value.length + ' / 4000'; refresh(); };
                        hint('以用户偏好附在每次原生请求前，最多 4000 字。明文保存，请勿填写口令或密钥。');
                    }
                    else if (tab === 3) {
                        title('权限上限');
                        select('文件权限', v, 'permissionCap', [['inherit', '继承当前 DSH 会话'], ['read-only', '只读'], ['workspace-write', '最多写入工作区']]);
                        select('原生审批请求', v, 'approvalMode', [['inherit', '交给 DSH 审批'], ['reject', '一律拒绝']]);
                        hint('不会提高会话权限。若本机 Codex 不支持所选限制，将阻止本轮执行。拒绝审批不影响原本就允许的操作。');
                        title('原生工具');
                        const tools = el('div', '', body);
                        tools.className = 'tools';
                        for (const [k, n] of Object.entries({ shell: 'Shell 命令', webSearch: '联网搜索', browser: '浏览器', viewImage: '查看图片', imageGeneration: '生成图片', apps: '应用连接器' }))
                            field(n, v, k, 'checkbox', [], undefined, tools);
                        hint('勾选表示沿用 Codex 配置，取消勾选会关闭相应原生功能。此处无法限制其他 MCP 工具或 DSH 后端。');
                        select('工具记录', v, 'toolDisplay', [['details', '显示详情'], ['compact', '仅名称与状态'], ['silent', '隐藏工具摘要']]);
                    }
                    else if (tab === 4) {
                        title('本机显示');
                        function preview() {
                            samples.replaceChildren();
                            function sample(name, mode, model, accent = '', prefix = '') {
                                if (mode === 'hide')
                                    return;
                                const label = el('span', prefix + '● ' + name + (mode === 'model' ? ' · ' + model : ''), samples);
                                if (accent) {
                                    label.style.color = accent;
                                    label.style.background = accent + '19';
                                }
                            }
                            const model = groups.find((g) => g.id === native)?.models[0]?.id || 'Codex';
                            sample(ui.nativeName, ui.button, model, ui.accent);
                            sample(ui.dshName, ui.button, backup.model || 'DSH');
                            sample(ui.nativeName, ui.badge, model, ui.accent, '回复  ');
                            if (!samples.children.length)
                                el('p', '已隐藏按钮和标签，仍可通过滑杆图标打开设置。', samples);
                        }
                        field('Codex 按钮名称', ui, 'nativeName', 'text', [], preview);
                        field('DSH 按钮名称', ui, 'dshName', 'text', [], preview);
                        select('输入框按钮', ui, 'button', [['short', '后端名称'], ['model', '后端与模型'], ['hide', '只留设置按钮']], preview);
                        select('回复来源标签', ui, 'badge', [['model', '后端与模型'], ['short', '仅后端'], ['hide', '隐藏']], preview);
                        field('Codex 强调色', ui, 'accent', 'color', [], preview);
                        title('效果预览 · 示例模型');
                        const samples = el('div', '', body);
                        samples.className = 'samples';
                        preview();
                        const reset = el('button', '恢复界面默认值', body);
                        reset.onclick = () => { Object.assign(ui, initial); draw(); refresh(); };
                        hint('外观保存在当前设备。更改名称不会改变实际执行后端。');
                    }
                }
                undo.onclick = () => {
                    Object.assign(ui, view);
                    Object.assign(v, original);
                    Object.assign(choice, baseline);
                    Object.assign(backup, priorBackup);
                    timing.seconds = original.turnTimeoutMs / 1000;
                    draw();
                    refresh();
                };
                pages.forEach((t, i) => { el('button', t, nav).onclick = () => { tab = i; draw(); body.scrollTop = 0; }; });
                function invalid(page, msg, key) {
                    tab = page;
                    draw();
                    const input = body.querySelector('[name="' + key + '"]') ?? body.querySelector('select');
                    input?.setAttribute('aria-invalid', 'true');
                    input?.focus();
                    throw Error(msg);
                }
                body.addEventListener('input', e => e.target.removeAttribute('aria-invalid'));
                box.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing) {
                    e.preventDefault();
                    save.click();
                } };
                draw();
                refresh();
                save.disabled = false;
                save.onclick = async () => {
                    save.disabled = true;
                    status.textContent = '保存中…';
                    try {
                        if (timing.seconds !== original.turnTimeoutMs / 1000 && (!Number.isInteger(timing.seconds) || timing.seconds < 1 || timing.seconds > 86400))
                            invalid(0, '超时应为 1–86400 秒的整数', 'seconds');
                        if (!Number.isInteger(v.recentTurns) || v.recentTurns < 1 || v.recentTurns > 200)
                            invalid(1, '最近轮数应为 1–200 的整数', 'recentTurns');
                        if (!ui.nativeName.trim() || !ui.dshName.trim())
                            invalid(4, '按钮名称不能为空', ui.nativeName.trim() ? 'dshName' : 'nativeName');
                        const changed = routeChanged();
                        if (changed && !available(choice))
                            invalid(0, '请选择可用模型', 'provider');
                        if (v.autoFallbackOnQuotaError && (backupChanged() || !original.autoFallbackOnQuotaError) && (!available(backup) || backup.provider === native))
                            invalid(1, '请选择可用的 DSH 回退模型', 'provider');
                        body.inert = true;
                        nav.inert = true;
                        close.disabled = cancel.disabled = true;
                        box.oncancel = e => e.preventDefault();
                        undo.disabled = true;
                        const draft = { ...v, turnTimeoutMs: Math.round(timing.seconds * 1000) };
                        if (backupChanged()) {
                            draft.fallbackProvider = 'dsh';
                            draft.fallbackRoute = backup.provider;
                            draft.fallbackModel = backup.model;
                        }
                        const diff = Object.fromEntries(Object.entries(draft).filter(([k, value]) => original[k] !== value));
                        if (Object.keys(diff).length) {
                            const result = await ctx.remote.settings.update(row.ns, diff, revision);
                            if (!result.ok)
                                throw Error(result.error.message);
                            revision = result.value?.revision ?? revision;
                            Object.assign(original, diff);
                            Object.assign(v, diff);
                            Object.assign(priorBackup, backup);
                        }
                        if (JSON.stringify(ui) !== JSON.stringify(view)) {
                            try {
                                localStorage.setItem(key, JSON.stringify(ui));
                            }
                            catch {
                                throw Error('外观无法写入本机，已提交的 DSH 设置仍然生效');
                            }
                            view = { ...ui };
                            listeners.forEach(f => f());
                        }
                        if (changed) {
                            const result = await directory.select({ provider: choice.provider, model: choice.model, ...choice.reasoningEffort ? { reasoningEffort: choice.reasoningEffort } : {} });
                            if (!result.ok)
                                throw Error('其他设置已保存，模型切换失败：' + result.error.message);
                        }
                        box.close();
                    }
                    catch (e) {
                        refresh();
                        status.textContent = e.message;
                        save.disabled = body.inert = nav.inert = close.disabled = cancel.disabled = false;
                        box.oncancel = null;
                    }
                };
            }
            catch (e) {
                status.textContent = e.message;
            }
        }
        return { inject: ['slots', 'modelDirectories', 'sessions', 'remote', 'remote.settings'], apply(ctx) {
                function slot(name, component) {
                    ctx.slots.inject(name, () => ctx.slots.register({ name, id: ns, order: 95, label: () => 'Native Codex', inject: (sessionId) => ({ sessionId }) }, component));
                }
                slot('conversation.input.right', ({ useProjection, sessionId }) => {
                    const p = useProjection('modelSelection')?.next;
                    const ui = R.useSyncExternalStore(subscribe, get);
                    const active = p?.provider === native;
                    const title = p ? (active ? ui.nativeName : ui.dshName + ' / ' + p.provider) + ' · ' + p.model : 'Native Codex';
                    const style = { border: 0, background: 'transparent', padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center' };
                    return h('span', { title, style: { display: 'inline-flex', alignItems: 'center', gap: 3 } }, p && ui.button !== 'hide' ? h('button', { type: 'button', title, 'aria-label': title, style, onClick: () => {
                            const nodes = Array.from(document.querySelectorAll('button[aria-haspopup=menu] span[data-provider-id][data-model-id]'));
                            const trigger = nodes.find(n => n.dataset.providerId === p.provider && n.dataset.modelId === p.model && n.closest('button')?.getClientRects().length);
                            if (trigger)
                                trigger.closest('button')?.click();
                            else
                                void open(ctx, sessionId);
                        } }, chip(ui.button === 'model' ? title : active ? ui.nativeName : ui.dshName, active)) : null, h('button', { type: 'button', title: 'Native Codex 设置', 'aria-label': 'Native Codex 设置', style: { ...style, padding: 4 }, onClick: () => void open(ctx, sessionId) }, h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', stroke: 'currentColor', fill: 'none', strokeWidth: 1.7, strokeLinecap: 'round' }, h('path', { d: 'M3 7h3m6 0h9M3 17h9m6 0h3' }), h('circle', { cx: 9, cy: 7, r: 3 }), h('circle', { cx: 15, cy: 17, r: 3 }))));
                });
                slot('conversation.chat.turnTail', ({ useProjection, turn }) => {
                    const raw = useProjection('nativeCodexRoutes')?.turns?.[turn?.turn ?? turn];
                    const ui = R.useSyncExternalStore(subscribe, get);
                    if (!raw || ui.badge === 'hide')
                        return null;
                    const active = raw.startsWith('Native Codex');
                    const text = raw.startsWith('自动回退') ? raw : ui.badge === 'short' ? (active ? ui.nativeName : ui.dshName) : raw.replace(/^Native Codex|^DSH/, () => active ? ui.nativeName : ui.dshName);
                    return chip(text, active);
                });
            } };
    }
});
